
const { neon } = require("@neondatabase/serverless");
const crypto = require("crypto");
const progression = require("../../assets/js/progression");
const mjProfile = require("../../assets/js/mj-profile");
const { places, regions, siteParents, origins, regionalFog, requiredRegions, discoveryKey: atlasKey } = require("../../assets/js/atlas-lieux");

let _npSqlClient = null;
function _getDatabaseUrl() {
  return process.env.NETLIFY_DATABASE_URL || process.env.DATABASE_URL || process.env.NETLIFY_DATABASE_URL_UNPOOLED || "";
}
function _isDbConfigured() {
  return !!_getDatabaseUrl();
}
function _getSqlClient() {
  const url = _getDatabaseUrl();
  if (!url) {
    const err = new Error("DATABASE_URL_MISSING");
    err.statusCode = 503;
    throw err;
  }
  if (!_npSqlClient) _npSqlClient = neon(url);
  return _npSqlClient;
}
function sql(strings, ...values) {
  return _getSqlClient()(strings, ...values);
}
function _dbUnavailableResponse(headers) {
  return {
    statusCode: 503,
    headers,
    body: JSON.stringify({ ok: false, error: "Base de données non configurée ou indisponible", offline: true })
  };
}
function _isDbUnavailableError(err) {
  return !!err && (err.statusCode === 503 || err.message === "DATABASE_URL_MISSING" || /database connection string/i.test(String(err.message || "")));
}
const SECRET = process.env.NP_JWT_SECRET;
if (!SECRET || SECRET.length < 32) {
  console.error("FATAL: NP_JWT_SECRET manquant ou trop court (32 chars min).");
}

const ALLOWED_ORIGIN = process.env.NP_SITE_URL || null;
function normalizeOrigin(url) {
  try { return url ? new URL(url).origin : null; } catch { return null; }
}
const SITE_ORIGIN = normalizeOrigin(ALLOWED_ORIGIN);
function getCorsHeaders(event) {
  const origin = (event.headers && (event.headers.origin || event.headers.Origin)) || "";
  const allowOrigin = SITE_ORIGIN && origin === SITE_ORIGIN ? SITE_ORIGIN : "";
  const headers = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Credentials": "true",
    "Vary": "Origin",
    "Cache-Control": "no-store, no-cache, must-revalidate",
    "Pragma": "no-cache",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "same-origin"
  };
  if (allowOrigin) headers["Access-Control-Allow-Origin"] = allowOrigin;
  return headers;
}
function isTrustedOrigin(event) {
  if (!SITE_ORIGIN) return true;
  const origin = (event.headers && (event.headers.origin || event.headers.Origin)) || "";
  const referer = (event.headers && (event.headers.referer || event.headers.Referer)) || "";
  if (origin) return origin === SITE_ORIGIN;
  if (referer) return referer.startsWith(SITE_ORIGIN + "/") || referer === SITE_ORIGIN;
  return false;
}

const COOKIE_NAME = "np_session";
// Only these stores may be read without a session. New/internal keys stay private.
const PUBLIC_KEYS = new Set([
  "beasts", "serments_custom", "events", "lieux", "event_themes",
  "theme_visibility", "theme_catalog", "serment_catalog", "page_content"
]);
const CRITICAL_COLLECTION_KEYS = new Set(["accounts", "players", ...PUBLIC_KEYS, "spawn_lab_staff", "np_syslog", "np_syslog_archive"]);
const AUDIT_KEY = "np_audit_log";
// État commun de la campagne, inaccessible aux lectures et écritures génériques.
const ATLAS_CENTRAL = regionalFog ? Object.keys(regions).filter(id => id !== "foret") : [];
const ATLAS_ZONES = ["z1", "z2", "z3", "z4", "z5"];
const ATLAS_SITES = Object.keys(siteParents).sort();
const ATLAS_TARGETS = [...ATLAS_ZONES, ...ATLAS_SITES];
// Les terres centrales ont un état et une cinématique, sans script de décor privé.
const ATLAS_EXPEDITIONS = ["nord", ...ATLAS_TARGETS];
const ATLAS_SCENES = [...ATLAS_CENTRAL, ...ATLAS_EXPEDITIONS];
const ATLAS_BY_KEY = new Map(ATLAS_SCENES.map(zone => [atlasKey(zone), zone]));
const ATLAS_KEYS = [...ATLAS_BY_KEY.keys()];
const ATLAS_PROGRESS_KEY = atlasKey("progress");
const ATLAS_START = Object.fromEntries(Object.entries({ ...origins, ...siteParents })
  .filter(([, parent]) => Object.hasOwn(regions, parent)));
const ATLAS_REQUIRED = Object.fromEntries(ATLAS_SCENES.map(zone => [zone, requiredRegions(zone).map(atlasKey)]));
const atlasReady = (open, zone = "nord") => ATLAS_REQUIRED[zone].every(key => open.has(key));
const MAX_REQUEST_BODY = 1024 * 1024;
const MAX_VALUE_SIZE = 4 * 1024 * 1024;
const MAX_ARRAY_ITEMS = 5000;
const MAX_OBJECT_KEYS = 5000;
const MAX_STRING_LENGTH = 25000;
const MAX_IMAGE_DATA_URL_LENGTH = 350000;
const MAX_DEPTH = 24;

const EXACT_WRITE_RULES = {
  admin: new Set([
    "players", "beasts", "serments_custom", "events", "np_syslog", "np_syslog_archive",
    "lieux", "event_themes", "theme_visibility", "theme_catalog",
    "serment_catalog", "page_content", "spawn_lab_staff"
  ]),
  mj: new Set(["players", "events", "beasts", "np_syslog", "spawn_lab_staff"]),
  designer: new Set(["beasts", "serments_custom", "events", "event_themes", "theme_catalog", "serment_catalog", "page_content", "spawn_lab_staff"])
};
const PREFIX_WRITE_RULES = {
  admin: ["combat_arc_"],
  mj: ["combat_arc_"],
  designer: []
};
const BLOCKED_CLIENT_KEYS = new Set(["np_audit_log", "np_rate_auth", "themes_admin_store"]);

function isPlainObject(value) {
  return !!value && Object.prototype.toString.call(value) === "[object Object]";
}
function normalizeRole(role) {
  const r = String(role || "joueur").toLowerCase();
  return ["joueur", "mj", "designer", "admin"].includes(r) ? r : "joueur";
}
function normalizeKey(key) {
  return typeof key === "string" ? key.trim() : "";
}
function isValidKey(key) {
  const k = normalizeKey(key);
  if (!k || k.length > 180) return false;
  if (BLOCKED_CLIENT_KEYS.has(k)) return false;
  if (k.startsWith("combat_arc_") || k.startsWith("combat_arc_idx_") || k.startsWith("combat_arc_rec_")) return true;
  return ["accounts", "players", "beasts", "events", "np_syslog_archive", "serments_custom", "np_syslog", "lieux", "event_themes", "theme_visibility", "theme_catalog", "serment_catalog", "page_content", "spawn_lab_staff"].includes(k);
}
function isPublicKey(key) {
  return PUBLIC_KEYS.has(normalizeKey(key));
}
function listAllowedCombatArchiveOwners(caller) {
  const out = [];
  function push(v) {
    const owner = normalizeKey(v);
    if (!owner || out.includes(owner)) return;
    out.push(owner);
  }
  if (!caller) return out;
  push(caller.sub);
  push(caller.pseudo);
  push(caller.name);
  return out;
}
function combatArchiveOwner(key) {
  const k = normalizeKey(key);
  let owner = "";
  if (k.startsWith("combat_arc_rec_")) {
    owner = k.slice("combat_arc_rec_".length).split("__")[0];
  } else if (k.startsWith("combat_arc_idx_")) {
    owner = k.slice("combat_arc_idx_".length);
  } else if (k.startsWith("combat_arc_")) {
    owner = k.slice("combat_arc_".length);
  } else {
    return "";
  }
  return owner;
}
function isOwnCombatArchiveKey(caller, key) {
  const owner = combatArchiveOwner(key);
  return !!owner && listAllowedCombatArchiveOwners(caller).includes(owner);
}
function canRead(caller, key) {
  const role = String((caller && caller.role) || "").toLowerCase();
  if (key === "accounts") return !!caller && (role === "admin" || !!caller.sub);
  if (key === "players") return !!caller && (role === "admin" || role === "mj" || !!caller.pid);
  if (key === "np_audit_log") return role === "admin";
  if (key === "spawn_lab_staff") return role === "admin" || role === "mj" || role === "designer";
  if (key === "np_syslog_archive") return role === "admin";
  if (key === "np_syslog") return role === "admin" || role === "mj";
  if (String(key || "").startsWith("combat_arc_") || String(key || "").startsWith("combat_arc_idx_") || String(key || "").startsWith("combat_arc_rec_")) return role === "admin" || role === "mj" || isOwnCombatArchiveKey(caller, key);
  return isPublicKey(key);
}
function canWrite(caller, key) {
  const role = normalizeRole(caller && caller.role);
  const k = normalizeKey(key);
  if (!caller || k === "accounts" || !isValidKey(k)) return false;
  const exact = EXACT_WRITE_RULES[role];
  const prefixes = PREFIX_WRITE_RULES[role] || [];
  if (exact && exact.has(k)) return true;
  return prefixes.some(prefix => k.startsWith(prefix));
}
async function getLinkedPlayerName(caller) {
  const pid = normalizeKey(caller && caller.pid);
  if (!pid) return "";
  try {
    const players = await readStore("players", []);
    const match = Array.isArray(players) ? players.find(p => normalizeKey(p && p.id) === pid) : null;
    return normalizeKey(match && match.name);
  } catch {
    return "";
  }
}
async function canReadResolved(caller, key) {
  if (canRead(caller, key)) return true;
  const role = normalizeRole(caller && caller.role);
  const k = normalizeKey(key);
  if (!caller || role !== "joueur" || !k.startsWith("combat_arc_")) return false;
  const owner = combatArchiveOwner(k);
  if (!owner) return false;
  const linkedPlayerName = await getLinkedPlayerName(caller);
  return !!linkedPlayerName && owner === linkedPlayerName;
}
function validateSize(value) {
  if (value === null || value === undefined) return false;
  try {
    return JSON.stringify(value).length <= MAX_VALUE_SIZE;
  } catch {
    return false;
  }
}
function stripControlChars(str) {
  return str.replace(/\r\n/g, "\n").replace(/\r/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
}
function isSafeDataImageUrl(str) {
  return /^data:image\/(?:png|jpe?g|webp|gif);base64,[a-z0-9+/=]+$/i.test(String(str || "").trim());
}
function sanitizeText(str) {
  let out = stripControlChars(String(str));
  const trimmed = out.trim();
  if (isSafeDataImageUrl(trimmed)) {
    if (trimmed.length > MAX_IMAGE_DATA_URL_LENGTH) throw new Error("Image trop volumineuse.");
    return trimmed;
  }
  out = out.replace(/<\s*script\b[^>]*>[\s\S]*?<\s*\/\s*script\s*>/gi, "");
  out = out.replace(/\bjavascript\s*:/gi, "");
  if (out.length > MAX_STRING_LENGTH) out = out.slice(0, MAX_STRING_LENGTH);
  return out;
}
function sanitizeDeep(value, depth = 0) {
  if (depth > MAX_DEPTH) throw new Error("Structure trop profonde");
  if (value === null || value === undefined) return value;
  if (typeof value === "string") return sanitizeText(value);
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "boolean") return value;
  if (Array.isArray(value)) {
    if (value.length > MAX_ARRAY_ITEMS) throw new Error("Tableau trop volumineux");
    return value.map(v => sanitizeDeep(v, depth + 1));
  }
  if (isPlainObject(value)) {
    const keys = Object.keys(value);
    if (keys.length > MAX_OBJECT_KEYS) throw new Error("Objet trop volumineux");
    const out = {};
    for (const key of keys) {
      if (key === "__proto__" || key === "prototype" || key === "constructor") continue;
      out[key] = sanitizeDeep(value[key], depth + 1);
    }
    return out;
  }
  return null;
}
function enforceShape(key, value) {
  if (key === "accounts" || key === "players" || key === "beasts" || key === "np_syslog_archive") {
    if (!Array.isArray(value)) throw new Error("La valeur doit être une liste.");
    return value;
  }
  if (key === "theme_visibility" || key === "page_content" || key === "spawn_lab_staff") {
    if (!isPlainObject(value)) throw new Error("La valeur doit être un objet.");
    return value;
  }
  if (key === "theme_catalog" || key === "serment_catalog" || key === "event_themes" || key === "serments_custom" || key === "events" || key === "lieux" || key === "np_syslog") {
    if (!Array.isArray(value) && !isPlainObject(value)) throw new Error("La valeur doit être un objet ou une liste.");
    return value;
  }
  if (key.startsWith("combat_arc_rec_")) {
    if (!isPlainObject(value)) throw new Error("Une archive de combat doit être un objet.");
    return value;
  }
  if (key.startsWith("combat_arc_")) {
    if (!Array.isArray(value)) throw new Error("Les archives de combat doivent être une liste.");
    return value;
  }
  return value;
}
function normalizeStoreValue(key, value, serments = {}) {
  if (key === "accounts") {
    const seen = new Set();
    return (Array.isArray(value) ? value : []).map((entry, idx) => {
      const out = entry && typeof entry === "object" && !Array.isArray(entry) ? { ...entry } : {};
      out.id = String(out.id || ("a_" + idx));
      out.pseudo = sanitizeText(out.pseudo || out.name || ("Joueur " + (idx + 1))).slice(0, 32);
      out.role = normalizeRole(out.role);
      out.pid = out.pid ? sanitizeText(out.pid).slice(0, 128) : null;
      out.createdAt = Number.isFinite(Number(out.createdAt)) ? Number(out.createdAt) : Date.now();
      out.lastSeen = Number.isFinite(Number(out.lastSeen)) ? Number(out.lastSeen) : out.createdAt;
      return out;
    }).filter(item => { if (seen.has(item.id)) return false; seen.add(item.id); return true; });
  }
  if (key === "players") {
    const seen = new Set();
    return (Array.isArray(value) ? value : []).map((entry, idx) => {
      const out = entry && typeof entry === "object" && !Array.isArray(entry) ? { ...entry } : {};
      out.id = String(out.id || ("p_" + idx));
      out.name = sanitizeText(out.name || ("Joueur " + (idx + 1))).slice(0, 80);
      out.classe = sanitizeText(out.classe || out.class || "").slice(0, 80);
      out.level = Math.max(1, Math.floor(Number.isFinite(Number(out.level)) ? Number(out.level) : 1));
      out.inventory = Array.isArray(out.inventory) ? out.inventory.slice(0, 500) : [];
      out.history = Array.isArray(out.history) ? out.history.slice(-200) : [];
      out.statuts = Array.isArray(out.statuts) ? out.statuts.slice(0, 64) : [];
      out.equipment = progression.normalizeEquipment(out.equipment);
      const player = progression.normalizePlayer(out, progression.effectiveDefinition(out.classe, serments));
      // Rebuild on every authoritative read and save, including legacy imports.
      // Never trust a profile submitted by the browser.
      player.mjProfile = mjProfile.build(player, serments);
      return player;
    }).filter(item => { if (seen.has(item.id)) return false; seen.add(item.id); return true; });
  }
  if (key === "beasts") {
    const seen = new Set();
    return (Array.isArray(value) ? value : []).map((entry, idx) => {
      const out = entry && typeof entry === "object" && !Array.isArray(entry) ? { ...entry } : {};
      out.id = String(out.id || ("b_" + idx));
      out.name = sanitizeText(out.name || ("Créature " + (idx + 1))).slice(0, 80);
      out.level = Math.max(1, Math.floor(Number.isFinite(Number(out.level)) ? Number(out.level) : 1));
      out.statuts = Array.isArray(out.statuts) ? out.statuts.slice(0, 64) : [];
      return out;
    }).filter(item => { if (seen.has(item.id)) return false; seen.add(item.id); return true; });
  }
  if (key === "spawn_lab_staff") {
    const out = value && typeof value === "object" && !Array.isArray(value) ? { ...value } : {};
    out.schemaVersion = 2;
    out.lastDbSyncAt = Number.isFinite(Number(out.lastDbSyncAt)) ? Number(out.lastDbSyncAt) : Date.now();
    return out;
  }
  if (key === "theme_visibility") {
    const raw = value && typeof value === "object" && !Array.isArray(value) ? value : {};
    const map = {};
    Object.keys(raw).forEach(themeId => { map[String(themeId).trim().toLowerCase().replace(/^theme-/, "")] = !!raw[themeId]; });
    return map;
  }
  if (key === "np_syslog") return (Array.isArray(value) ? value : []).slice(0, 500);
  if (key === "np_syslog_archive") return (Array.isArray(value) ? value : []).slice(0, 50);
  if (String(key || "").startsWith("combat_arc_rec_")) return isPlainObject(value) ? value : {};
  if (String(key || "").startsWith("combat_arc_idx_")) return (Array.isArray(value) ? value : []).slice(0, 5000);
  if (String(key || "").startsWith("combat_arc_")) return (Array.isArray(value) ? value : []).slice(0, 500);
  return value;
}
// A compact write uses null only for an existing portrait on this exact revision.
// Empty strings still remove portraits, and old clients keep sending full sheets.
function restorePlayerAvatars(players, current) {
  if (!Array.isArray(players)) throw new Error("Liste de personnages attendue.");
  const saved = new Map(current.map(player => [player.id, player.avatar]));
  const retained = new Map();
  for (const player of players) {
    if (player?.avatar !== null) continue;
    const id = player.id;
    const avatar = saved.get(id);
    if (typeof id !== "string" || !id || sanitizeText(id) !== id || !avatar || retained.has(id)) {
      throw new Error("Portrait introuvable. Recharge les personnages avant de réessayer.");
    }
    player.avatar = avatar;
    retained.set(id, avatar);
  }
  return retained;
}
function sanitizeForKey(key, value, serments = {}) {
  if (key.startsWith("combat_arc_") && !key.startsWith("combat_arc_rec_") && Array.isArray(value)) {
    value = value.slice(0, key.startsWith("combat_arc_idx_") ? 5000 : 500);
  }
  if (key === "players" && Array.isArray(value)) {
    value.forEach(player => {
      if (player && Object.prototype.hasOwnProperty.call(player, "avatar")) validateAvatar(player.avatar);
    });
  }
  const cleaned = sanitizeDeep(value, 0);
  const shaped = enforceShape(key, cleaned);
  const normalized = normalizeStoreValue(key, shaped, serments);
  if (!validateSize(normalized)) throw new Error("Valeur trop volumineuse.");
  return normalized;
}
function isStaff(caller) {
  return !!caller && ["admin", "mj", "designer"].includes(caller.role);
}
function stripInternalNotes(value) {
  if (Array.isArray(value)) return value.map(stripInternalNotes);
  if (!isPlainObject(value)) return value;
  const out = {};
  for (const [key, child] of Object.entries(value)) {
    if (/^(?:adminNotes?|noteAdmin|staffNotes?|mjNotes?)$/i.test(key)) continue;
    if (["__proto__", "prototype", "constructor"].includes(key)) continue;
    out[key] = stripInternalNotes(child);
  }
  return out;
}
function validateAvatar(value) {
  if (typeof value !== "string") throw new Error("L'avatar doit être une URL d'image.");
  const url = value.trim();
  if (!url) return "";
  if (url.length > MAX_IMAGE_DATA_URL_LENGTH || /[<>"'`\\\x00-\x20\x7f]/.test(url)) {
    throw new Error("URL d'avatar invalide.");
  }
  if (isSafeDataImageUrl(url)) return url;
  if (/^https?:\/\//i.test(url)) {
    try {
      const parsed = new URL(url);
      if (parsed.hostname && !parsed.username && !parsed.password) return url;
    } catch {}
  } else if (!/^[a-z][a-z0-9+.-]*:/i.test(url) && !url.startsWith("//") && !url.includes("&")) {
    return url;
  }
  throw new Error("URL d'avatar invalide : image HTTPS, HTTP, locale ou raster intégrée attendue.");
}
const MJ_PLAYER_FIELDS = new Set([
  "xp", "xpMax", "level",
  "pvCur", "pvMax", "epCur", "epMax", "emCur", "emMax",
  "inventory", "history", "equipment", "statuts"
]);
function stableValue(value) {
  if (Array.isArray(value)) return value.map(stableValue);
  if (!isPlainObject(value)) return value;
  return Object.fromEntries(Object.keys(value).sort().map(key => [key, stableValue(value[key])]));
}
function playerPermissionValue(player, field) {
  const value = player[field];
  if (["avatar", "journal", "arme"].includes(field)) return value || "";
  if (field === "branch") return value || "Aucune";
  if (["unlockedThemes", "blockedThemes"].includes(field)) return value || [];
  return value;
}
function validatePlayerWrite(caller, previous, next) {
  if (caller.role !== "mj") return;
  const incoming = new Map(next.map(player => [player.id, player]));
  for (const oldPlayer of previous) {
    const newPlayer = incoming.get(oldPlayer.id);
    if (!newPlayer) throw new Error("La suppression d'un personnage est réservée à l'admin.");
    // Une arme portée explicite ne doit pas contourner les droits du champ « arme ».
    if (JSON.stringify(stableValue(oldPlayer.equipment?.weapon)) !== JSON.stringify(stableValue(newPlayer.equipment?.weapon))) {
      throw new Error("Modification réservée à l'admin : arme.");
    }
    for (const field of new Set([...Object.keys(oldPlayer), ...Object.keys(newPlayer)])) {
      if (field === "mjProfile" || MJ_PLAYER_FIELDS.has(field)) continue;
      if (oldPlayer.id === caller.pid && ["avatar", "journal"].includes(field)) continue;
      if (JSON.stringify(stableValue(playerPermissionValue(oldPlayer, field))) !== JSON.stringify(stableValue(playerPermissionValue(newPlayer, field)))) {
        throw new Error("Modification réservée à l'admin : " + field + ".");
      }
    }
  }
  // New characters remain available to MJ. Progression and combat currently share
  // the fields above; their server-side business actions are a separate migration.
}
function hasExpectedVersion(body) {
  return Object.prototype.hasOwnProperty.call(body, "expectedVersion") &&
    (body.expectedVersion === null || (typeof body.expectedVersion === "string" && /^[a-f0-9]{32}$/.test(body.expectedVersion)));
}
function versionRequiredResponse(headers) {
  return { statusCode: 428, headers, body: JSON.stringify({ ok: false, code: "VERSION_REQUIRED", error: "Recharge les données avant de les modifier (version attendue requise)." }) };
}
function conflictResponse(headers, key) {
  return { statusCode: 409, headers, body: JSON.stringify({ ok: false, code: "VERSION_CONFLICT", key, error: "Ces données ont été modifiées par une autre session. Recharge-les avant de réessayer." }) };
}
function playerActionError(headers, statusCode, error, code) {
  return { statusCode, headers, body: JSON.stringify({ ok: false, error, ...(code ? { code } : {}) }) };
}
function validActionId(value) {
  return typeof value === "string" && value.length > 0 && value.length <= 180 && value.trim() === value && !/[\u0000-\u001f\u007f]/.test(value);
}
function hasOnlyActionFields(body, fields) {
  return Object.keys(body).every(field => ["action", "expectedVersion", ...fields].includes(field));
}
function isEventHidden(event) {
  return event.hidden === undefined ? event.published === false : !!event.hidden;
}
function eventDate(event) {
  const value = Number(event.date != null ? event.date : event.dateTs);
  return Number.isFinite(value) && value > 0 ? value : null;
}
function summarizeValue(value) {
  if (Array.isArray(value)) {
    return {
      kind: "array",
      length: value.length,
      sampleIds: value.slice(0, 5).map(item => {
        if (!item || typeof item !== "object") return null;
        return item.id || item.key || item.name || item.title || null;
      }).filter(Boolean)
    };
  }
  if (isPlainObject(value)) {
    const keys = Object.keys(value);
    return {
      kind: "object",
      keys: keys.slice(0, 20),
      keyCount: keys.length
    };
  }
  return { kind: typeof value };
}
function getRequestMeta(event) {
  const headers = event && event.headers ? event.headers : {};
  return {
    ip: String(headers["x-forwarded-for"] || headers["client-ip"] || "unknown").split(",")[0].trim(),
    origin: String(headers.origin || headers.Origin || ""),
    ua: String(headers["user-agent"] || headers["User-Agent"] || "").slice(0, 240)
  };
}
function b64url(buf) {
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function verifyToken(token) {
  if (!SECRET || SECRET.length < 32) return null;
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    if (!header || !body || !sig) return null;
    const expected = b64url(crypto.createHmac("sha256", SECRET).update(header + "." + body).digest());
    const sigBuf = Buffer.from(sig, "utf8");
    const expectedBuf = Buffer.from(expected, "utf8");
    if (sigBuf.length !== expectedBuf.length) return null;
    if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;
    const payload = JSON.parse(Buffer.from(body, "base64").toString());
    if (!Number.isFinite(payload.exp) || Date.now() >= payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}
function getTokenFromCookie(event) {
  const cookieHeader = (event.headers && (event.headers.cookie || event.headers.Cookie)) || "";
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${COOKIE_NAME}=([^;]+)`));
  return match ? match[1] : null;
}
async function ensureTable() {
  await sql`
    CREATE TABLE IF NOT EXISTS np_store (
      key        TEXT PRIMARY KEY,
      value      JSONB NOT NULL,
      updated_at TIMESTAMPTZ DEFAULT now()
    )
  `;
}
async function readStore(key, fallback) {
  const rows = await sql`SELECT value FROM np_store WHERE key = ${key}`;
  const serments = key === "players" && rows.length ? await readStore("serments_custom", {}) : {};
  return rows.length ? normalizeStoreValue(key, rows[0].value, serments) : fallback;
}
// Une clé par découverte, sans migration ni réécriture du booléen historique.
// Un seul instantané pour les régions, les sites et les pistes d’exploration.
async function readAtlasSnapshot(forUpdate = false) {
  const rows = await sql`
    SELECT key, CASE WHEN ${forUpdate}::boolean THEN value ELSE value->'routes' END AS report
    FROM np_store WHERE (key = ANY(${ATLAS_KEYS}::text[]) AND value = 'true'::jsonb)
      OR key = ${ATLAS_PROGRESS_KEY}
  `;
  const open = new Set(rows.map(row => row.key));
  const visible = zone => open.has(atlasKey(zone)) && atlasReady(open, zone);
  const central = regionalFog ? {central: ["foret", ...ATLAS_CENTRAL.filter(visible)]} : {};
  const discovered = visible("nord");
  const zones = ATLAS_ZONES.filter(visible);
  const sites = ATLAS_SITES.filter(visible);
  const report = rows.find(row => row.key === ATLAS_PROGRESS_KEY)?.report;
  const routes = forUpdate ? report?.routes : report;
  const progress = {}, pending = [];
  for (const zone of ATLAS_EXPEDITIONS) {
    if (open.has(atlasKey(zone)) || !atlasReady(open, zone)) continue;
    const route = routes?.[zone];
    if (![0, 1, 2].includes(route?.stage)) continue;
    if (route.stage) progress[zone] = route.stage;
    if (ATLAS_START[zone] && route.pending === true) pending.push(zone);
  }
  return { state: { ...central, discovered, zones, ...(sites.length ? {sites} : {}), progress, pending }, report, open };
}
async function readAtlasDiscovery() {
  return (await readAtlasSnapshot()).state;
}
async function atlasDiscovered(zone) {
  if (zone !== undefined && !ATLAS_TARGETS.includes(zone)) return false;
  const { open } = await readAtlasSnapshot();
  return open.has(atlasKey(zone)) && atlasReady(open, zone);
}
function canRevealAtlas(caller) {
  return caller?.role === "admin" || caller?.role === "mj";
}
function atlasResponse(headers, caller, state) {
  return { statusCode: 200, headers, body: JSON.stringify({ ok: true, ...state, canManage: canRevealAtlas(caller) }) };
}
// Une ligne privée par compte, indépendante du personnage et des clés de campagne.
function atlasViewerKey(caller) {
  return atlasKey("seen_" + crypto.createHmac("sha256", SECRET).update("atlas-seen:" + caller.sub).digest("hex"));
}
async function atlasPremieres(headers, caller) {
  const rows = await sql`
    SELECT scene.key, md5(scene.key || ':' || COALESCE(EXTRACT(EPOCH FROM scene.updated_at)::text, '')) AS revision,
      viewer.value->>scene.key AS viewed
    FROM np_store scene
    LEFT JOIN np_store viewer ON viewer.key = ${caller ? atlasViewerKey(caller) : null}
    WHERE scene.key = ANY(${ATLAS_KEYS}::text[]) AND scene.value = 'true'::jsonb
    ORDER BY scene.updated_at NULLS FIRST, scene.key
  `;
  // Un site importé avant ses parents n'apparaît qu'à leur suite.
  const order = new Map(rows.map(({ key }, i) => [key, i]));
  const scenes = rows.flatMap(({key, revision, viewed}) => {
    const zone = ATLAS_BY_KEY.get(key);
    if (!atlasReady(order, zone)) return [];
    const parents = ATLAS_REQUIRED[zone] || [];
    const rank = Math.max(order.get(key), ...parents.map(parent => order.get(parent)));
    return [{ rank, depth: parents.length, scene: { zone, revision, seen: viewed === revision } }];
  }).sort((a,b) => a.rank - b.rank || a.depth - b.depth).map(item => item.scene);
  return { statusCode: 200, headers, body: JSON.stringify({ ok: true, signedIn: !!caller, scenes }) };
}
async function markAtlasSeen(headers, caller, body) {
  const { zone, revision } = body;
  if (Object.keys(body).some(k => !["action", "zone", "revision"].includes(k)) ||
      !ATLAS_SCENES.includes(zone) || typeof revision !== "string" || !/^[a-f0-9]{32}$/.test(revision)) {
    return playerActionError(headers, 400, "Paramètres inattendus.");
  }
  // Vérifier l'ouverture et sa révision dans la même requête que le reçu.
  // Une seconde lecture identique ne réécrit ni le reçu ni la date de découverte.
  const key = atlasKey(zone);
  const required = ATLAS_REQUIRED[zone] || [];
  const available = await sql`
    WITH opened AS (
      SELECT key FROM np_store WHERE key = ${key} AND value = 'true'::jsonb
        AND md5(key || ':' || COALESCE(EXTRACT(EPOCH FROM updated_at)::text, '')) = ${revision}
        AND (SELECT count(*) FROM np_store WHERE key = ANY(${required}::text[]) AND value = 'true'::jsonb) = ${required.length}
    ), receipt AS (
      INSERT INTO np_store (key, value)
      SELECT ${atlasViewerKey(caller)}, jsonb_build_object(key, ${revision}::text) FROM opened
      ON CONFLICT (key) DO UPDATE SET value = np_store.value || EXCLUDED.value, updated_at = now()
      WHERE np_store.value->>${key} IS DISTINCT FROM ${revision}
    )
    SELECT key FROM opened
  `;
  if (!available.length) return playerActionError(headers, 409, "Découverte indisponible.");
  return { statusCode: 200, headers, body: JSON.stringify({ ok: true }) };
}
async function updateAtlasProgress(event, headers, caller, body, explore) {
  const { zone, stage, decision } = body;
  const fields = explore ? ["action", "zone", "stage"] : ["action", "zone", "stage", "decision"];
  if (explore ? caller.role !== "joueur" || !caller.pid : !canRevealAtlas(caller)) {
    return playerActionError(headers, 403, explore ? "Un personnage joueur lié est requis." : "Décision réservée aux MJ et administrateurs.", "ATLAS_FORBIDDEN");
  }
  if (Object.keys(body).some(field => !fields.includes(field)) || !ATLAS_EXPEDITIONS.includes(zone) ||
      ![0, 1, 2].includes(stage) || (!explore && !["advance", "dismiss"].includes(decision))) {
    return playerActionError(headers, 400, "Paramètres inattendus.");
  }
  let actor, position;
  if (explore) {
    if (!ATLAS_START[zone]) return playerActionError(headers, 403, "Expédition réservée aux MJ.", "ATLAS_FORBIDDEN");
    const { ownPosition } = require("./_shared/mj-position");
    position = await ownPosition(sql, caller.pid, process.env.DISCORD_GUILD_ID);
    if (!position || places.find(place => place.key === position.key)?.region !== ATLAS_START[zone]) {
      return playerActionError(headers, 403, "Ta position RP doit être confirmée dans la région de départ.", "ATLAS_POSITION");
    }
    // Un dernier passage par personnage, partagé entre tous les itinéraires.
    actor = crypto.createHmac("sha256", SECRET).update("atlas:" + caller.pid).digest("hex");
  }
  const conflict = message => playerActionError(headers, 409, message, "ATLAS_CONFLICT");
  const required = ATLAS_REQUIRED[zone] || [];
  // Demande et activité sont enregistrées ensemble. Si un autre itinéraire a
  // changé entre-temps, relire et revalider au lieu d'écraser sa progression.
  for (let attempt = 0; attempt < 6; attempt++) {
    const { state, report, open } = await readAtlasSnapshot(true);
    if (!atlasReady(open, zone)) return conflict("La région de départ doit d’abord être découverte.");
    if (open.has(atlasKey(zone))) return conflict("Cette zone est déjà découverte.");
    if (stage !== (state.progress[zone] ?? 0)) return conflict("L’étape de cette expédition a changé.");
    const pending = state.pending.includes(zone);
    if (explore && pending) return playerActionError(headers, 409, "Un signalement est déjà en attente.", "ATLAS_PENDING");
    if (explore && report?.used?.[actor] >= position.at) {
      return playerActionError(headers, 409, "Une nouvelle activité RP est nécessaire.", "ATLAS_ACTIVITY_USED");
    }
    if (decision === "dismiss" && !pending) return conflict("Aucun signalement en attente.");
    if (decision === "advance" && stage === 2) return conflict("Confirme la découverte pour ouvrir cette zone.");
    const next = {
      routes: { ...report?.routes, [zone]: { stage: decision === "advance" ? stage + 1 : stage, pending: explore } },
      used: { ...report?.used }
    };
    if (explore) next.used[actor] = position.at;
    const changed = await sql`
      INSERT INTO np_store (key, value)
      SELECT ${ATLAS_PROGRESS_KEY}, ${JSON.stringify(next)}::jsonb
      WHERE NOT EXISTS (SELECT 1 FROM np_store WHERE key = ${atlasKey(zone)} AND value = 'true'::jsonb)
        AND (SELECT count(*) FROM np_store WHERE key = ANY(${required}::text[]) AND value = 'true'::jsonb) = ${required.length}
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()
      WHERE np_store.value = ${report === undefined ? null : JSON.stringify(report)}::jsonb
      RETURNING key
    `;
    if (!changed.length) continue;
    if (!explore) await auditDb(event, caller, "atlas_progress", { zone, stage, decision });
    return atlasResponse(headers, caller, await readAtlasDiscovery());
  }
  return conflict("L’expédition a changé. Réessaie.");
}
async function readVersionedStore(key, fallback) {
  const rows = await sql`SELECT value, md5(value::text) AS version FROM np_store WHERE key = ${key}`;
  const serments = key === "players" && rows.length ? await readStore("serments_custom", {}) : {};
  // Normalize the response only: optimistic versions must still describe stored JSON.
  return { value: rows.length ? normalizeStoreValue(key, rows[0].value, serments) : fallback, rawValue: rows.length ? rows[0].value : fallback, version: rows.length ? rows[0].version : null, serments };
}
async function compareAndSetStore(key, value, expectedVersion) {
  // The predicate lives in the write statement: a read/check/write sequence alone
  // would still allow two clients to overwrite each other's changes.
  if (expectedVersion === null) {
    return sql`
      INSERT INTO np_store (key, value, updated_at)
      VALUES (${key}, ${JSON.stringify(value)}::jsonb, now())
      ON CONFLICT (key) DO NOTHING
      RETURNING updated_at, md5(value::text) AS version
    `;
  }
  return sql`
    UPDATE np_store SET value = ${JSON.stringify(value)}::jsonb, updated_at = now()
    WHERE key = ${key} AND md5(value::text) = ${expectedVersion}
    RETURNING updated_at, md5(value::text) AS version
  `;
}
async function appendAuditLog(entry) {
  await sql`
    INSERT INTO np_store (key, value, updated_at)
    VALUES (${AUDIT_KEY}, jsonb_build_array(${JSON.stringify(entry)}::jsonb), now())
    ON CONFLICT (key) DO UPDATE SET value = (
      SELECT COALESCE(jsonb_agg(item.entry ORDER BY item.position), '[]'::jsonb)
      FROM (
        SELECT entry, position
        FROM jsonb_array_elements(EXCLUDED.value ||
          CASE WHEN jsonb_typeof(np_store.value) = 'array' THEN np_store.value ELSE '[]'::jsonb END
        ) WITH ORDINALITY AS entries(entry, position)
        ORDER BY position LIMIT 1000
      ) AS item
    ), updated_at = now()
  `;
}
async function auditDb(event, caller, action, details = {}) {
  const req = getRequestMeta(event);
  await appendAuditLog({
    ts: Date.now(),
    source: "db",
    action,
    actorId: caller && caller.sub ? caller.sub : null,
    actorPseudo: caller && caller.pseudo ? caller.pseudo : null,
    actorRole: caller && caller.role ? normalizeRole(caller.role) : null,
    ip: req.ip,
    origin: req.origin,
    ua: req.ua,
    details
  });
}
async function resolveCaller(event) {
  const token = getTokenFromCookie(event);
  if (!token) return null;
  const payload = verifyToken(token);
  if (!payload || !payload.sub) return null;

  const accounts = await readStore("accounts", []);
  if (!Array.isArray(accounts)) return null;
  const account = accounts.find(a => a && a.id === payload.sub);
  if (!account) return null;
  const accountVersion = Number.isSafeInteger(account.sessionVersion) ? account.sessionVersion : 0;
  const tokenVersion = Number.isSafeInteger(payload.sessionVersion) ? payload.sessionVersion : 0;
  if (accountVersion !== tokenVersion || account.forcePasswordReset || payload.forcePasswordReset) return null;

  return {
    sub: account.id,
    pid: account.pid || null,
    role: normalizeRole(account.role),
    pseudo: account.pseudo || payload.name || "Joueur",
    name: payload.name || account.pseudo || "Joueur"
  };
}
function stripAccountSensitive(account) {
  if (!account || typeof account !== "object") return account;
  const copy = { ...account };
  delete copy.pass;
  delete copy.sessionVersion;
  delete copy.resetExpiresAt;
  return copy;
}
function filterValueForCaller(caller, key, value) {
  if (value === null || value === undefined) return value;
  if (isPublicKey(key) && !isStaff(caller)) {
    const publicValue = key === "beasts"
      ? (Array.isArray(value) ? value : []).filter(beast => beast && !beast.hidden && !beast.archived)
      : key === "events" ? (Array.isArray(value) ? value : []).filter(event => event && !isEventHidden(event)) : value;
    return stripInternalNotes(publicValue);
  }
  if (key === "accounts") {
    if (!caller) return undefined;
    const accounts = Array.isArray(value) ? value : [];
    const own = accounts.filter(a => a && a.id === caller.sub).map(stripAccountSensitive);
    const role = String(caller.role || "").toLowerCase();
    if (role === "admin") return accounts.map(stripAccountSensitive);
    return own;
  }
  if (key === "players") {
    if (!caller) return undefined;
    // The derived portrait belongs to the staff panel, not generic exports.
    const players = Array.isArray(value) ? value.map(({ mjProfile, ...sheet }) => sheet) : [];
    const role = String(caller.role || "").toLowerCase();
    if (role === "admin" || role === "mj") return players;
    if (caller.pid) return players.filter(p => p && p.id === caller.pid).map(mjProfile.earnedSheet);
    return [];
  }
  return value;
}

function countKilledCreaturesFromArchive(arc) {
  if (!arc || typeof arc !== "object") return 0;
  if (arc._draft || arc._inProgress || arc.active) return 0;
  if (String(arc.phase || "idle") !== "idle") return 0;
  const fighters = Array.isArray(arc.fighters) ? arc.fighters : [];
  return fighters.filter(f => f && f.type === "beast" && (Number(f.pvCur) || 0) <= 0).length;
}
function countKilledCreaturesFromArchives(archives) {
  return (Array.isArray(archives) ? archives : []).reduce((total, arc) => total + countKilledCreaturesFromArchive(arc), 0);
}

exports.handler = async (event) => {
  const headers = getCorsHeaders(event);
  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers, body: "" };
  if (!SECRET || SECRET.length < 32) return { statusCode: 503, headers, body: JSON.stringify({ ok: false, error: "Service non configuré" }) };
  if (!_isDbConfigured()) return _dbUnavailableResponse(headers);
  if (!isTrustedOrigin(event)) return { statusCode: 403, headers, body: JSON.stringify({ error: "Origine non autorisée" }) };

  try {
    if (event.httpMethod !== "POST") return { statusCode: 405, headers, body: JSON.stringify({ error: "Méthode non autorisée" }) };
    const contentType = String((event.headers && (event.headers["content-type"] || event.headers["Content-Type"])) || "");
    if (!contentType.includes("application/json")) return { statusCode: 415, headers, body: JSON.stringify({ error: "Content-Type invalide" }) };
    if (event.body && event.body.length > MAX_REQUEST_BODY) return { statusCode: 413, headers, body: JSON.stringify({ error: "Requête trop volumineuse" }) };

    let body;
    try { body = event.body ? JSON.parse(event.body) : {}; }
    catch { return { statusCode: 400, headers, body: JSON.stringify({ ok: false, error: "JSON invalide" }) }; }
    if (!isPlainObject(body)) return { statusCode: 400, headers, body: JSON.stringify({ ok: false, error: "Objet JSON attendu" }) };
    const action = typeof body.action === "string" ? body.action.trim() : "";
    const key = normalizeKey(body.key);
    if (action !== "atlas_discovery" && action !== "atlas_premieres") await ensureTable();
    const caller = await resolveCaller(event);

    if (action === "ping") {
      return { statusCode: 200, headers, body: JSON.stringify({ ok: true, source: "db", now: Date.now() }) };
    }

    if (action === "atlas_discovery") {
      if (Object.keys(body).length !== 1) return playerActionError(headers, 400, "Paramètres inattendus.");
      return atlasResponse(headers, caller, await readAtlasDiscovery());
    }

    if (action === "atlas_premieres") {
      if (Object.keys(body).length !== 1) return playerActionError(headers, 400, "Paramètres inattendus.");
      return await atlasPremieres(headers, caller);
    }

    if (action === "get") {
      if (!key) return { statusCode: 400, headers, body: JSON.stringify({ error: "key requis" }) };
      if (!(await canReadResolved(caller, key))) return { statusCode: 401, headers, body: JSON.stringify({ error: "Authentification requise" }) };
      if (key === "players" && body.journalAccount !== undefined && body.journalAccount !== caller.sub) {
        return { statusCode: 403, headers, body: JSON.stringify({ error: "Le compte actif a changé." }) };
      }
      const snapshot = await readVersionedStore(key, null);
      const filtered = filterValueForCaller(caller, key, snapshot.value);
      return { statusCode: 200, headers, body: JSON.stringify({ value: filtered === undefined ? null : filtered, key, version: snapshot.version }) };
    }

    if (action === "get_public_bundle") {
      const rows = await sql`SELECT key, value, md5(value::text) AS version FROM np_store`;
      const result = {};
      const versions = {};
      const rowMap = {};
      const warnings = [];
      rows.forEach(r => {
        try {
          rowMap[r.key] = r.value;
          if (!isPublicKey(r.key)) return;
          result[r.key] = filterValueForCaller(caller, r.key, r.value);
          versions[r.key] = r.version;
        } catch (err) {
          warnings.push({ key: String((r && r.key) || "unknown"), error: String((err && err.message) || err) });
        }
      });

      const accounts = Array.isArray(rowMap.accounts) ? rowMap.accounts : [];
      const players = Array.isArray(rowMap.players) ? rowMap.players : [];
      let linkedPlayers = 0;
      let activeWeek = 0;
      let gemmesStock = 0;
      let gemmesFusionnees = 0;
      let creatureKills = 0;
      try {
        linkedPlayers = accounts.filter(a => a && a.pid).length;
        activeWeek = accounts.filter(a => a && a.lastSeen && a.lastSeen > (Date.now() - 7 * 24 * 60 * 60 * 1000)).length;
        gemmesStock = players.reduce((acc, p) => {
          const inv = Array.isArray(p && p.inventory) ? p.inventory : [];
          return acc + inv
            .filter(i => i && i.category === "Gemme")
            .reduce((s, i) => s + Math.max(0, Number(i.qty) || 0), 0);
        }, 0);
        gemmesFusionnees = players.reduce((acc, p) => {
          const hist = Array.isArray(p && p.history) ? p.history : [];
          return acc + hist.filter(h => h && h.type === "gemme").length;
        }, 0);
      } catch (err) {
        warnings.push({ key: "public_stats", error: String((err && err.message) || err) });
      }
      try {
        const permanentOwners = new Set();
        rows.forEach(row => {
          const rowKey = String((row && row.key) || "");
          if (rowKey.startsWith("combat_arc_idx_")) permanentOwners.add(rowKey.slice("combat_arc_idx_".length));
          else if (rowKey.startsWith("combat_arc_rec_")) permanentOwners.add(rowKey.slice("combat_arc_rec_".length).split("__")[0]);
        });
        creatureKills = rows.reduce((acc, row) => {
          try {
            const rowKey = String((row && row.key) || "");
            if (rowKey.startsWith("combat_arc_rec_")) return acc + countKilledCreaturesFromArchive(row.value);
            if (rowKey.startsWith("combat_arc_idx_")) return acc;
            if (rowKey.startsWith("combat_arc_")) {
              const owner = rowKey.slice("combat_arc_".length);
              if (permanentOwners.has(owner)) return acc;
              return acc + countKilledCreaturesFromArchives(row.value);
            }
          } catch (err) {
            warnings.push({ key: String((row && row.key) || "combat_archive"), error: String((err && err.message) || err) });
          }
          return acc;
        }, 0);
      } catch (err) {
        warnings.push({ key: "combat_archives", error: String((err && err.message) || err) });
      }

      result.public_stats = {
        players: players.length,
        linkedPlayers: Math.max(linkedPlayers, players.length, 0),
        activeWeek: Math.max(activeWeek, 0),
        totalGemmes: Math.max(gemmesStock, gemmesFusionnees, 0),
        creatureKills: Math.max(creatureKills, 0)
      };

      return { statusCode: 200, headers, body: JSON.stringify({ ok: true, data: result, versions, source: "db", warnings }) };
    }

    if (action === "get_audit_log") {
      const role = String((caller && caller.role) || "").toLowerCase();
      if (role !== "admin") return { statusCode: 403, headers, body: JSON.stringify({ error: "Admin uniquement" }) };
      const logs = await readStore(AUDIT_KEY, []);
      return { statusCode: 200, headers, body: JSON.stringify({ logs: Array.isArray(logs) ? logs : [] }) };
    }

    if (action === "get_all") {
      const role = String((caller && caller.role) || "").toLowerCase();
      if (!caller || !["admin", "mj", "designer"].includes(role)) {
        return { statusCode: 403, headers, body: JSON.stringify({ error: "Action non autorisée" }) };
      }
      const rows = await sql`SELECT key, value, md5(value::text) AS version FROM np_store`;
      const result = {};
      const versions = {};
      const custom = rows.find(row => row.key === "serments_custom");
      rows.forEach(r => {
        if (!canRead(caller, r.key)) return;
        const value = r.key === "players" ? normalizeStoreValue(r.key, r.value, custom && custom.value || {}) : r.value;
        const filtered = filterValueForCaller(caller, r.key, value);
        if (filtered !== undefined) {
          result[r.key] = filtered;
          versions[r.key] = r.version;
        }
      });
      return { statusCode: 200, headers, body: JSON.stringify({ data: result, versions, source: "db" }) };
    }

    if (!caller) return { statusCode: 401, headers, body: JSON.stringify({ error: "Non authentifié" }) };

    if (action === "player_position" || action === "player_status") {
      if (!caller.pid) return playerActionError(headers, 403, "Aucun personnage lié.");
      if (Object.keys(body).some(field => field !== "action")) {
        return playerActionError(headers, 400, "Cette lecture concerne uniquement ton personnage.");
      }
      if (action === "player_position") {
        const { ownPosition } = require("./_shared/mj-position");
        const position = await ownPosition(sql, caller.pid, process.env.DISCORD_GUILD_ID);
        if (position === undefined) return playerActionError(headers, 404, "Personnage introuvable.");
        return { statusCode: 200, headers, body: JSON.stringify({ ok: true, playerId: caller.pid, position }) };
      }
      // Read the statuses and the version of the same snapshot without loading
      // every character, inventory, journal and private profile into the function.
      const [sheet] = await sql`
        SELECT p.item->'statuts' AS statuts, md5(s.value::text) AS version
        FROM np_store s CROSS JOIN LATERAL jsonb_array_elements(
          CASE WHEN jsonb_typeof(s.value) = 'array' THEN s.value ELSE '[]'::jsonb END
        ) AS p(item)
        WHERE s.key = 'players' AND p.item->>'id' = ${caller.pid} LIMIT 1`;
      if (!sheet) return playerActionError(headers, 404, "Personnage introuvable.");
      const statuts = (Array.isArray(sheet.statuts) ? sheet.statuts.slice(0, 64) : [])
        .filter(item => item && typeof item.id === "string")
        .map(({ id, desc, posedBy, posedAt, source }) => ({
          id, desc: typeof desc === "string" ? desc : "", posedBy: typeof posedBy === "string" ? posedBy : "",
          posedAt: Number.isSafeInteger(posedAt) ? posedAt : null,
          ...(source === "mj" || source === "rp" ? { source } : {})
        }));
      return { statusCode: 200, headers, body: JSON.stringify({ ok: true, playerId: caller.pid, statuts, version: sheet.version }) };
    }

    // Older tabs can still submit a declaration from a linked staff account.
    // Inventory changes belong to the MJ tools, never to the personal sheet.
    if (action === "consume_own_item") {
      return playerActionError(headers, 403, "L’inventaire de la fiche est en lecture seule.", "PLAYER_READ_ONLY");
    }

    if (action === "atlas_seen") return await markAtlasSeen(headers, caller, body);

    if (action === "atlas_explore" || action === "atlas_progress") {
      return await updateAtlasProgress(event, headers, caller, body, action === "atlas_explore");
    }

    // Only staff can reach the remaining game mutations, even
    // with an existing archive, a valid version or a cookie issued before a role change.
    if (!isStaff(caller)) {
      // Preserve the server's audit trail for refused generic writes.
      if (key && (action === "set" || action === "delete")) {
        await auditDb(event, caller, "db_" + action + "_denied", { key });
      }
      return playerActionError(headers, 403, "Le jeu est en lecture seule pour les joueurs.", "PLAYER_READ_ONLY");
    }

    if (action === "atlas_conceal") {
      if (caller.role !== "admin") return playerActionError(headers, 403, "Seul un administrateur peut remettre la brume.");
      const { zone } = body;
      if (Object.keys(body).length !== 2 || !ATLAS_SCENES.includes(zone)) {
        return playerActionError(headers, 400, "Une seule destination explicite est requise.");
      }
      // Une région masquée suffit à protéger ses dépendances. Conserver leurs
      // validations et les pistes RP, même si une autre carte est restée ouverte.
      const required = ATLAS_REQUIRED[zone] || [];
      const changed = await sql`
        UPDATE np_store SET value = 'false'::jsonb, updated_at = now()
        WHERE key = ${atlasKey(zone)} AND value = 'true'::jsonb
          AND (SELECT count(*) FROM np_store WHERE key = ANY(${required}::text[]) AND value = 'true'::jsonb) = ${required.length}
        RETURNING key
      `;
      if (changed.length) await auditDb(event, caller, "atlas_conceal", { zone });
      const { state, open } = await readAtlasSnapshot();
      if (!atlasReady(open, zone) || open.has(atlasKey(zone))) {
        return playerActionError(headers, 409, "La carte a changé. Vérifie la région avant de réessayer.", "ATLAS_CONFLICT");
      }
      return atlasResponse(headers, caller, state);
    }

    if (action === "atlas_reveal") {
      if (!canRevealAtlas(caller)) return playerActionError(headers, 403, "Découverte réservée aux MJ et administrateurs.");
      const { zone = "nord" } = body;
      if (Object.keys(body).some(field => field !== "action" && field !== "zone") ||
          body.zone === "nord" || !ATLAS_SCENES.includes(zone)) {
        return playerActionError(headers, 400, "Paramètres inattendus.");
      }
      if (ATLAS_CENTRAL.includes(zone) && caller.role !== "admin") {
        return playerActionError(headers, 403, "Seul un administrateur peut ouvrir manuellement une région centrale.");
      }
      // Un paquet absent ou une clé de livraison erronée ne doivent jamais
      // enregistrer une découverte dont le décor ne peut pas être servi.
      if (ATLAS_EXPEDITIONS.includes(zone)) {
        try {
          require("./_shared/atlas-content").readScene(zone);
        } catch {
          return playerActionError(headers, 503, "Décor indisponible. La découverte n’a pas été enregistrée.", "ATLAS_SCENE_UNAVAILABLE");
        }
      }
      // Vérifier le prérequis dans l'écriture. Deux confirmations concurrentes
      // d'une même découverte ne produisent qu'une seule entrée d'audit.
      const required = ATLAS_REQUIRED[zone] || [];
      const changed = await sql`
        INSERT INTO np_store (key, value)
        SELECT ${atlasKey(zone)}, 'true'::jsonb
        WHERE (SELECT count(*) FROM np_store WHERE key = ANY(${required}::text[]) AND value = 'true'::jsonb) = ${required.length}
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()
        WHERE np_store.value IS DISTINCT FROM EXCLUDED.value
        RETURNING key
      `;
      if (changed.length) await auditDb(event, caller, "atlas_reveal", zone === "nord" ? {} : { zone });
      const {state, open} = await readAtlasSnapshot();
      if (!atlasReady(open, zone) || !open.has(atlasKey(zone))) {
        return playerActionError(headers, 409, "La région de départ doit d’abord être découverte.");
      }
      return atlasResponse(headers, caller, state);
    }

    if (action === "dismiss_notifications" || action === "set_event_participation") {
      if (!caller.pid) return playerActionError(headers, 403, "Aucun personnage lié.");
      if (!hasExpectedVersion(body)) return versionRequiredResponse(headers);
      const isParticipation = action === "set_event_participation";
      const actionKey = isParticipation ? "events" : "players";
      const fields = isParticipation ? ["eventId", "participating"] : ["timestamp", "all"];
      if (!hasOnlyActionFields(body, fields)) return playerActionError(headers, 400, "Paramètres non autorisés pour cette action.");
      if (isParticipation && (!validActionId(body.eventId) || typeof body.participating !== "boolean")) {
        return playerActionError(headers, 400, "Événement ou participation invalide.");
      }
      if (action === "dismiss_notifications") {
        const single = Number.isSafeInteger(body.timestamp) && body.timestamp > 0 && !Object.prototype.hasOwnProperty.call(body, "all");
        const all = body.all === true && !Object.prototype.hasOwnProperty.call(body, "timestamp");
        if (!single && !all) return playerActionError(headers, 400, "Choisis une notification ou toutes les notifications.");
      }
      const snapshot = await readVersionedStore(actionKey, []);
      if (snapshot.version !== body.expectedVersion) return conflictResponse(headers, actionKey);
      const players = isParticipation ? await readStore("players", []) : snapshot.rawValue;
      const playerIndex = Array.isArray(players) ? players.findIndex(player => player && player.id === caller.pid) : -1;
      if (playerIndex < 0) return playerActionError(headers, 404, "Personnage introuvable.");
      const player = players[playerIndex];
      let nextValue = snapshot.rawValue;
      let details = { pid: caller.pid };
      if (!isParticipation) {
        const timestamps = new Set((Array.isArray(player.history) ? player.history : []).map(entry => entry && entry.ts).filter(ts => Number.isSafeInteger(ts) && ts > 0));
        if (body.all !== true && !timestamps.has(body.timestamp)) return playerActionError(headers, 404, "Notification introuvable.");
        const deleted = new Set((Array.isArray(player.notifDeleted) ? player.notifDeleted : []).filter(ts => timestamps.has(ts)));
        if (body.all === true) timestamps.forEach(ts => deleted.add(ts));
        else deleted.add(body.timestamp);
        nextValue[playerIndex] = { ...player, notifDeleted: [...deleted] };
        details.all = body.all === true;
      } else {
        const events = Array.isArray(snapshot.rawValue) ? snapshot.rawValue : [];
        const eventIndex = events.findIndex(entry => entry && entry.id === body.eventId);
        if (eventIndex < 0) return playerActionError(headers, 404, "Événement introuvable.");
        const selectedEvent = events[eventIndex];
        const name = typeof player.name === "string" ? player.name : "";
        if (!name.trim()) return playerActionError(headers, 400, "Ton personnage doit avoir un nom pour participer.");
        // The legacy participant list contains names, not character IDs. Refuse
        // ambiguous updates until staff has distinguished homonymous characters.
        if (players.filter(entry => entry && entry.name === name).length > 1) return playerActionError(headers, 409, "Plusieurs personnages portent ton nom : demande à l'équipe de les distinguer avant de modifier ta participation.", "EVENT_UNAVAILABLE");
        if (selectedEvent.inscrits != null && !Array.isArray(selectedEvent.inscrits)) return playerActionError(headers, 409, "La liste des participants doit être corrigée par l'équipe.", "EVENT_UNAVAILABLE");
        const participants = Array.isArray(selectedEvent.inscrits) ? selectedEvent.inscrits.slice() : [];
        if (body.participating) {
          if (isEventHidden(selectedEvent)) return playerActionError(headers, 404, "Événement introuvable.");
          const date = eventDate(selectedEvent);
          if (!date || date < Date.now()) return playerActionError(headers, 409, "Les inscriptions à cet événement sont fermées.", "EVENT_CLOSED");
          if (!participants.includes(name)) {
            const maximum = selectedEvent.max === undefined || selectedEvent.max === null ? 0 : Number(selectedEvent.max);
            if (!Number.isSafeInteger(maximum) || maximum < 0) return playerActionError(headers, 409, "La capacité de cet événement doit être corrigée par l'équipe.", "EVENT_UNAVAILABLE");
            if (maximum > 0 && participants.length >= maximum) return playerActionError(headers, 409, "Événement complet.", "EVENT_FULL");
            participants.push(name);
          }
        }
        events[eventIndex] = { ...selectedEvent, inscrits: body.participating ? participants : participants.filter(participant => participant !== name) };
        nextValue = events;
        details = { ...details, eventId: body.eventId, participating: body.participating };
      }
      if (!validateSize(nextValue)) return playerActionError(headers, 400, "Valeur trop volumineuse.");
      const savedRows = await compareAndSetStore(actionKey, nextValue, body.expectedVersion);
      if (!savedRows.length) return conflictResponse(headers, actionKey);
      await auditDb(event, caller, action, details);
      return { statusCode: 200, headers, body: JSON.stringify({ ok: true, key: actionKey, value: filterValueForCaller(caller, actionKey, actionKey === "players" ? normalizeStoreValue("players", nextValue, snapshot.serments) : nextValue), version: savedRows[0].version, updatedAt: savedRows[0].updated_at }) };
    }

    if (action === "set") {
      if (!key || !Object.prototype.hasOwnProperty.call(body, "value")) return { statusCode: 400, headers, body: JSON.stringify({ error: "key et value requis" }) };
      if (!canWrite(caller, key)) {
        await auditDb(event, caller, "db_set_denied", { key });
        return { statusCode: 403, headers, body: JSON.stringify({ error: "Permission refusée" }) };
      }
      if (!hasExpectedVersion(body)) return versionRequiredResponse(headers);
      const current = key === "players" ? await readVersionedStore(key, []) : null;
      if (current && current.version !== body.expectedVersion) return conflictResponse(headers, key);
      let sanitized, retainedAvatars;
      try {
        if (current && body.retainPlayerAvatars === true) {
          retainedAvatars = restorePlayerAvatars(body.value, current.value);
        }
        sanitized = sanitizeForKey(key, body.value, current?.serments || {});
      } catch (e) {
        await auditDb(event, caller, "db_set_rejected", { key, reason: e.message || "validation_error" });
        return { statusCode: 400, headers, body: JSON.stringify({ error: e.message || "Valeur invalide" }) };
      }

      if (current) {
        try { validatePlayerWrite(caller, current.value, sanitized); }
        catch (err) {
          await auditDb(event, caller, "db_set_denied", { key, reason: err.message });
          return { statusCode: 403, headers, body: JSON.stringify({ ok: false, error: err.message }) };
        }
        // Keep legacy sheets untouched during unrelated party saves. Their profile
        // is available on read, and materialized when their progression changes.
        const stored = new Set((Array.isArray(current.rawValue) ? current.rawValue : [])
          .filter(p => p?.mjProfile).map(p => String(p.id)));
        const before = new Map(current.value.map(p => [p.id, p.mjProfile]));
        for (const player of sanitized) {
          if (!stored.has(player.id) && before.has(player.id) &&
              JSON.stringify(before.get(player.id)) === JSON.stringify(player.mjProfile)) delete player.mjProfile;
        }
      }
      const savedRows = await compareAndSetStore(key, sanitized, body.expectedVersion);
      if (!savedRows.length) return conflictResponse(headers, key);
      await auditDb(event, caller, "db_set", { key, summary: summarizeValue(sanitized) });
      const filtered = filterValueForCaller(caller, key, sanitized);
      if (retainedAvatars && Array.isArray(filtered)) {
        for (const player of filtered) {
          if (player.avatar && retainedAvatars.get(player.id) === player.avatar) player.avatar = null;
        }
      }
      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({
          ok: true,
          key,
          value: filtered === undefined ? null : filtered,
          version: savedRows[0].version,
          updatedAt: savedRows[0] && savedRows[0].updated_at ? savedRows[0].updated_at : null
        })
      };
    }

    if (action === "patch_own_player") {
      if (caller.role !== "admin" && caller.role !== "mj") {
        return playerActionError(headers, 403, "La fiche est en lecture seule.", "PLAYER_READ_ONLY");
      }
      if (!isPlainObject(body.patch) || !Object.keys(body.patch).length || Object.keys(body.patch).some(field => !["journal", "avatar"].includes(field))) {
        return { statusCode: 400, headers, body: JSON.stringify({ error: "Seuls le journal et l'avatar peuvent être modifiés." }) };
      }
      // Cookies are shared across tabs. A draft belongs to the account and
      // character that opened the editor, even if another tab has since signed in.
      let targetPid = caller.pid;
      if (body.journalAccount !== undefined || body.journalPid !== undefined) {
        if (body.journalAccount !== caller.sub || typeof body.journalPid !== "string" ||
            (body.journalPid !== caller.pid && caller.role !== "admin") ||
            Object.keys(body.patch).length !== 1 || typeof body.patch.journal !== "string") {
          return { statusCode: 403, headers, body: JSON.stringify({ error: "Ce journal ne correspond plus au compte actif." }) };
        }
        targetPid = body.journalPid;
      }
      if (!targetPid) return { statusCode: 403, headers, body: JSON.stringify({ error: "Aucun personnage lié." }) };
      if (!hasExpectedVersion(body)) return versionRequiredResponse(headers);
      const patch = {};
      try {
        if (Object.prototype.hasOwnProperty.call(body.patch, "journal")) {
          if (typeof body.patch.journal !== "string" || body.patch.journal.length > MAX_STRING_LENGTH) throw new Error("Journal invalide ou trop long.");
          patch.journal = sanitizeText(body.patch.journal);
        }
        if (Object.prototype.hasOwnProperty.call(body.patch, "avatar")) patch.avatar = validateAvatar(body.patch.avatar);
      } catch (err) {
        return { statusCode: 400, headers, body: JSON.stringify({ error: err.message }) };
      }
      const snapshot = await readVersionedStore("players", []);
      if (snapshot.version !== body.expectedVersion) return conflictResponse(headers, "players");
      const players = Array.isArray(snapshot.rawValue) ? snapshot.rawValue : [];
      const playerIndex = players.findIndex(player => player && player.id === targetPid);
      if (playerIndex < 0) return { statusCode: 404, headers, body: JSON.stringify({ error: "Personnage introuvable." }) };
      players[playerIndex] = { ...players[playerIndex], ...patch };
      if (!validateSize(players)) return { statusCode: 400, headers, body: JSON.stringify({ error: "Valeur trop volumineuse." }) };
      const savedRows = await compareAndSetStore("players", players, body.expectedVersion);
      if (!savedRows.length) return conflictResponse(headers, "players");
      await auditDb(event, caller, "db_patch_own_player", { pid: targetPid, fields: Object.keys(patch) });
      const visible = filterValueForCaller(caller, "players", normalizeStoreValue("players", [players[playerIndex]], snapshot.serments));
      return { statusCode: 200, headers, body: JSON.stringify({ ok: true, key: "players", value: visible, version: savedRows[0].version, updatedAt: savedRows[0].updated_at }) };
    }

    if (action === "delete") {
      if (!key) return { statusCode: 400, headers, body: JSON.stringify({ error: "key requis" }) };
      if (CRITICAL_COLLECTION_KEYS.has(key) || !canWrite(caller, key)) {
        await auditDb(event, caller, "db_delete_denied", { key });
        return { statusCode: 403, headers, body: JSON.stringify({ error: "Permission refusée" }) };
      }
      if (!hasExpectedVersion(body)) return versionRequiredResponse(headers);
      const deletedRows = await sql`
        DELETE FROM np_store WHERE key = ${key} AND md5(value::text) = ${body.expectedVersion}
        RETURNING key
      `;
      if (!deletedRows.length) return conflictResponse(headers, key);
      await auditDb(event, caller, "db_delete", { key });
      return { statusCode: 200, headers, body: JSON.stringify({ ok: true, key, value: null, version: null }) };
    }

    return { statusCode: 400, headers, body: JSON.stringify({ error: "action inconnue" }) };
  } catch (err) {
    if (_isDbUnavailableError(err)) return _dbUnavailableResponse(headers);
    console.error("DB error:", err);
    return { statusCode: 500, headers, body: JSON.stringify({ ok: false, error: "Erreur interne" }) };
  }
};

// The private MJ panel uses the same live account, session revocation and origin
// checks as the companion. These helpers are only imported by server functions.
exports.companion = { sql, readStore, resolveCaller, getCorsHeaders, isTrustedOrigin, atlasDiscovered };
