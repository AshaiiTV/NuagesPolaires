'use strict';

const { randomUUID } = require('node:crypto');
const { isSnowflake } = require('./mj-discord');
const { withStatusEffects } = require('./mj-status-store');
const { createResonanceStore } = require('./mj-resonance-store');
const { isPresence } = require('./mj-presence');
const atlas = require('../../../assets/js/atlas-lieux');

const labels = {
  appearance: 'Apparence', ability: 'Capacité', knowledge: 'Connaissance', speech: 'Parole rapportée',
  thought: 'Pensée', emotion: 'Émotion', relationship: 'Lien', action: 'Action', other: 'Note'
};
const kinds = new Set(Object.keys(labels));
const pageSize = 30;
const validId = id => typeof id === 'string' && /^[1-9]\d{0,18}$/.test(id) && BigInt(id) <= 9223372036854775807n;
const content = (s, max) => typeof s === 'string' && s.length <= max && !s.includes('\0') && s.trim();

function asFact({ kind, body, ...record }) {
  const text = labels[kind] + ' — ' + body;
  return { ...record, fact: text.length > 320 ? text.slice(0, 319).toWellFormed() + '…' : text };
}

function avatarOf(player) {
  const url = typeof player?.avatar === 'string' ? player.avatar.trim() : '';
  if (!url || url.length > 350000 || /[<>"'\x60\\\x00-\x20\x7f]/.test(url)) return '';
  if (/^data:image\/(?:png|jpe?g|gif|webp|avif);base64,[A-Za-z0-9+/]+={0,2}$/i.test(url)) return url;
  if (/^https:\/\/i\.imgur\.com\//i.test(url)) return url;
  // Resolve dot segments (including encoded ones) before accepting a local asset.
  if (/^\/?assets\//.test(url) && new URL(url, 'https://local.invalid/').pathname.startsWith('/assets/')) return url;
  return '';
}

function createDossierStore({
  sql = require('../db').companion.sql, guild = () => process.env.DISCORD_GUILD_ID || '',
  readPlayers = () => require('../db').companion.readStore('players', []),
  problem = (panelStatus, message) => Object.assign(new Error(message), { panelStatus })
} = {}) {
  let ready;
  const resonance = createResonanceStore({ sql, guild, readPlayers, problem, ensureSchema });
  async function createSchema() {
    const [existing] = await sql`SELECT 1 WHERE to_regclass('np_mj_dossier_queue') IS NOT NULL
      AND to_regclass('np_mj_status_clock') IS NOT NULL
      AND to_regclass('np_mj_dossier_position') IS NOT NULL
      AND to_regclass('np_mj_scene_pending') IS NOT NULL
      AND EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid=to_regclass('np_mj_channels')
        AND attname='trial' AND NOT attisdropped)
      AND to_regclass('np_mj_resonance_due') IS NOT NULL`;
    if (existing) return;
    await sql`CREATE TABLE IF NOT EXISTS np_mj_bindings (
      binding_id BIGSERIAL UNIQUE NOT NULL,
      guild_id TEXT NOT NULL, player_id TEXT NOT NULL, discord_id TEXT NOT NULL,
      linked_at TIMESTAMPTZ NOT NULL DEFAULT date_trunc('milliseconds', now()),
      PRIMARY KEY (guild_id, player_id), UNIQUE (guild_id, discord_id)
    )`;
    await sql`CREATE TABLE IF NOT EXISTS np_mj_channels (
      watch_id BIGSERIAL UNIQUE NOT NULL,
      guild_id TEXT NOT NULL, channel_id TEXT NOT NULL, channel_name TEXT NOT NULL,
      active BOOLEAN NOT NULL DEFAULT true, cursor_id TEXT NOT NULL, last_sync TIMESTAMPTZ, error TEXT,
      next_poll TIMESTAMPTZ NOT NULL DEFAULT now(), lease TEXT, expires TIMESTAMPTZ,
      PRIMARY KEY (guild_id, channel_id)
    )`;
    // Existing channels keep their cursor, schedule and outstanding lease.
    await sql`ALTER TABLE np_mj_channels ADD COLUMN IF NOT EXISTS place_key TEXT`;
    await sql`ALTER TABLE np_mj_channels ADD COLUMN IF NOT EXISTS trial JSONB`;
    // Keep the ordering marker even after healing removes the visible status.
    await sql`CREATE TABLE IF NOT EXISTS np_mj_status_clock (
      guild_id TEXT NOT NULL, player_id TEXT NOT NULL, status_id TEXT NOT NULL,
      last_message NUMERIC(20,0) NOT NULL, PRIMARY KEY (guild_id, player_id, status_id)
    )`;
    // Keep the original text once. An annotation points at its immutable source
    // and is removed with it. Manual notes have neither source nor Discord IDs.
    // A job requires both grants. Replacing either invalidates the corresponding
    // pending rows atomically, even for an in-flight batch or immediate re-link.
    await sql`CREATE TABLE IF NOT EXISTS np_mj_dossiers (
      id BIGSERIAL PRIMARY KEY, guild_id TEXT NOT NULL, player_id TEXT NOT NULL,
      kind TEXT NOT NULL, body TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(), quote TEXT,
      source_id BIGINT REFERENCES np_mj_dossiers(id) ON DELETE CASCADE,
      channel_id TEXT, channel_name TEXT, message_id TEXT, UNIQUE (guild_id, message_id),
      binding_id BIGINT REFERENCES np_mj_bindings(binding_id) ON UPDATE SET NULL ON DELETE SET NULL,
      watch_id BIGINT REFERENCES np_mj_channels(watch_id) ON UPDATE SET NULL ON DELETE SET NULL,
      pending BOOLEAN GENERATED ALWAYS AS (binding_id IS NOT NULL AND watch_id IS NOT NULL) STORED,
      lease TEXT, available_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
    // Completing analysis clears watch_id. Keep a separate proof of presence
    // tied to the exact watch generation, never inferred from old text.
    await sql`ALTER TABLE np_mj_dossiers ADD COLUMN IF NOT EXISTS position_watch_id BIGINT`;
    await sql`CREATE INDEX IF NOT EXISTS np_mj_dossier_player ON np_mj_dossiers (guild_id, player_id, created_at DESC, id DESC)`;
    await sql`CREATE INDEX IF NOT EXISTS np_mj_dossier_source ON np_mj_dossiers (source_id) WHERE source_id IS NOT NULL`;
    await sql`CREATE INDEX IF NOT EXISTS np_mj_dossier_binding ON np_mj_dossiers (binding_id) WHERE binding_id IS NOT NULL`;
    await sql`CREATE INDEX IF NOT EXISTS np_mj_dossier_watch ON np_mj_dossiers (watch_id) WHERE watch_id IS NOT NULL`;
    await sql`CREATE INDEX IF NOT EXISTS np_mj_dossier_queue ON np_mj_dossiers (guild_id, available_at, id) WHERE pending`;
    await sql`CREATE INDEX IF NOT EXISTS np_mj_dossier_position
      ON np_mj_dossiers (guild_id, player_id, binding_id, position_watch_id, (message_id::numeric) DESC)
      WHERE kind = 'rp' AND position_watch_id IS NOT NULL AND message_id IS NOT NULL`;
    await resonance.createSchema();
    // Historical RP never becomes a trigger during a migration. The watch
    // reference survives classification and is revoked on stop or re-link.
    await sql`ALTER TABLE np_mj_dossiers ADD COLUMN IF NOT EXISTS scene_due TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS scene_handled BOOLEAN NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS scene_reply TEXT`;
    await sql`CREATE INDEX IF NOT EXISTS np_mj_scene_context ON np_mj_dossiers
      (guild_id, resonance_watch, (message_id::numeric) DESC) WHERE scene_due IS NOT NULL AND binding_id IS NOT NULL`;
    await sql`CREATE INDEX IF NOT EXISTS np_mj_scene_pending ON np_mj_dossiers
      (guild_id, resonance_watch, scene_due) WHERE scene_due IS NOT NULL AND NOT scene_handled
        AND binding_id IS NOT NULL AND resonance_watch IS NOT NULL`;
  }
  function ensureSchema() {
    ready ??= createSchema().catch(err => { ready = undefined; throw err; });
    return ready;
  }

  // Le registre vérifie les deux sens avant la première écriture. Ne pas
  // retourner les notes du dossier ni l'identité d'un éventuel autre joueur.
  async function checkLink(g, playerId, discordId) {
    if (!isSnowflake(g) || !isSnowflake(discordId)) {
      throw problem(400, 'Vérifie les identifiants Discord du serveur et du joueur.');
    }
    const matches = await sql`SELECT player_id, discord_id FROM np_mj_bindings
      WHERE guild_id = ${g} AND (player_id = ${playerId} OR discord_id = ${discordId})`;
    if (matches.some(row => row.player_id !== playerId)) {
      throw problem(409, 'Ce compte Discord est déjà lié à un autre personnage.');
    }
    if (matches.some(row => row.discord_id !== discordId)) {
      throw problem(409, 'Cette fiche MJ est déjà liée à un autre compte Discord.');
    }
    return { admin:true, playerId, discordId:matches.length ? discordId : '', linkChecked:true };
  }

  async function link(g, playerId, discordId, onlyIfFree) {
    if (!isSnowflake(g) || (discordId !== '' && !isSnowflake(discordId))) {
      throw problem(400, 'Vérifie les identifiants Discord du serveur et du joueur.');
    }
    if (onlyIfFree) {
      if (!discordId) throw problem(400, 'Identifiant Discord requis.');
      // Une liaison concurrente ne doit jamais être remplacée. Une reprise
      // identique conserve le binding_id et la date de début du suivi.
      const saved = await sql`INSERT INTO np_mj_bindings (guild_id, player_id, discord_id)
        VALUES (${g}, ${playerId}, ${discordId}) ON CONFLICT DO NOTHING RETURNING discord_id`;
      if (!saved.length && !(await checkLink(g, playerId, discordId)).discordId) {
        throw problem(409, 'La liaison Discord a changé. Vérifie les comptes.');
      }
      return;
    }
    if (!discordId) {
      await sql`DELETE FROM np_mj_bindings WHERE guild_id = ${g} AND player_id = ${playerId}`;
      return;
    }
    try {
      await sql`INSERT INTO np_mj_bindings (guild_id, player_id, discord_id)
        VALUES (${g}, ${playerId}, ${discordId})
        ON CONFLICT (guild_id, player_id) DO UPDATE SET discord_id = excluded.discord_id,
          binding_id = excluded.binding_id, linked_at = excluded.linked_at
        WHERE np_mj_bindings.discord_id <> excluded.discord_id`;
    } catch (error) {
      if (error.code !== '23505') throw error;
      throw problem(409, 'Ce compte Discord est déjà lié à un autre personnage.');
    }
  }

  async function watch(g, { channelId, enabled, channelName, cursor, trialAuthor, playerId, autonomousTrial }) {
    if (!isSnowflake(g) || !isSnowflake(channelId) || typeof enabled !== 'boolean') {
      throw problem(400, 'Vérifie le serveur et le salon Discord.');
    }
    // Never rewind, even after disabling a channel. This also prevents a
    // retried job from recreating a contribution deliberately deleted by a MJ.
    if (!enabled) {
      await sql`UPDATE np_mj_channels SET active = false, lease = NULL, expires = NULL, watch_id = DEFAULT, trial = NULL
        WHERE guild_id = ${g} AND channel_id = ${channelId} AND active`;
      return;
    }
    if (!isSnowflake(cursor) || !content(channelName, 200)) throw problem(400, 'Salon Discord introuvable.');
    // An isolated rehearsal can only target the sheet linked to NP. Freeze
    // both grants, never change the speaker's campaign binding or an active room.
    let trial = null;
    if (trialAuthor !== undefined) {
      const bot = process.env.DISCORD_APPLICATION_ID;
      if (!isSnowflake(trialAuthor) || !isSnowflake(bot) || trialAuthor === bot || !/^np-test-/.test(channelName)) {
        throw problem(400, 'Choisis un auteur lié et un salon privé np-test-.');
      }
      const [pair] = await sql`SELECT a.binding_id::text AS speaker, b.binding_id::text AS actor
        FROM np_mj_bindings a JOIN np_mj_bindings b USING (guild_id)
        WHERE a.guild_id=${g} AND a.discord_id=${trialAuthor} AND b.discord_id=${bot} AND b.player_id=${playerId}`;
      if (!pair) throw problem(409, 'Vérifie le lien du joueur et la fiche fictive de NP.');
      trial = JSON.stringify({...pair, autonomous:autonomousTrial===true, until: new Date(Date.now() + 15 * 60_000).toISOString()});
    }
    const saved = await sql`INSERT INTO np_mj_channels (guild_id, channel_id, channel_name, cursor_id, trial)
      VALUES (${g}, ${channelId}, ${channelName}, ${cursor}, ${trial}::jsonb)
      ON CONFLICT (guild_id, channel_id) DO UPDATE SET active = true,
        channel_name = excluded.channel_name, next_poll = now(), last_sync = NULL, error = NULL, trial = excluded.trial,
        cursor_id = greatest(np_mj_channels.cursor_id::numeric, excluded.cursor_id::numeric)::text
      WHERE NOT np_mj_channels.active RETURNING channel_id`;
    if (trial && !saved.length) throw problem(409, 'Ce salon est déjà suivi.');
  }

  async function setPlace(g, { channelId, placeKey }) {
    if (!isSnowflake(g) || !isSnowflake(channelId) || (placeKey !== null && !atlas.valid(placeKey))) {
      throw problem(400, 'Choisis un lieu de la carte ou la détection automatique.');
    }
    const [active] = await sql`UPDATE np_mj_channels SET place_key = ${placeKey}
      WHERE guild_id = ${g} AND channel_id = ${channelId} AND active RETURNING channel_id`;
    if (!active) throw problem(404, 'Ce salon ne fait pas partie des salons RP suivis.');
  }

  async function change(g, { action, playerId, entryId, revision, type, text }) {
    if (action !== 'dossier_delete' && (!kinds.has(type) || !content(text, 2000))) {
      throw problem(400, 'Choisis une rubrique et saisis une note de 1 à 2 000 caractères.');
    }
    if (action === 'dossier_add') {
      await sql`INSERT INTO np_mj_dossiers (guild_id, player_id, kind, body)
        VALUES (${g}, ${playerId}, ${type}, ${text.trim()})`;
      return;
    }
    if (!validId(entryId) || !Number.isSafeInteger(revision) || revision < 1 || revision > 2147483647) {
      throw problem(400, 'Identifiant ou version de la note invalide.');
    }
    const result = action === 'dossier_delete'
      ? await resonance.deleteEntry(g, playerId, entryId, revision)
      : await sql`UPDATE np_mj_dossiers SET kind = ${type}, body = ${text.trim()}, revision = revision + 1
          WHERE guild_id = ${g} AND player_id = ${playerId} AND id = ${entryId}
          AND revision = ${revision} AND kind <> 'rp' RETURNING id`;
    if (!result.length) throw problem(409, 'Cette entrée a changé ou ne peut pas être modifiée. Actualise le dossier.');
  }

  async function manage(body, role) {
    const admin = role === 'admin';
    const { action, category = '', search = '', before = null } = body;
    const settings = ['dossier_link', 'dossier_watch', 'dossier_place'].includes(action);
    if (!admin && (role !== 'mj' || settings)) throw problem(403, 'Accès au dossier refusé.');
    if (!settings && !['dossier', 'dossier_add', 'dossier_edit', 'dossier_delete'].includes(action)) {
      throw problem(400, 'Action inconnue.');
    }
    if ((category !== '' && category !== 'rp' && !kinds.has(category)) || typeof search !== 'string' ||
        search.length > 100 || search.includes('\0') || (before !== null && !validId(before))) {
      throw problem(400, 'Filtres du dossier invalides.');
    }
    const g = guild();
    const players = (await readPlayers()).filter(p => p?.id && p.name);
    const characters = players.map(p => ({id: String(p.id), name: String(p.name)}))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    const playerId = body.playerId ?? characters[0]?.id ?? null;
    const player = players.find(p => String(p.id) === playerId);
    if ((playerId !== null && !player) || (!['dossier', 'dossier_watch', 'dossier_place'].includes(action) && !body.playerId)) {
      throw problem(404, 'Personnage introuvable.');
    }
    await ensureSchema();
    if (action === 'dossier' && body.checkLink !== undefined) {
      if (!admin) throw problem(403, 'Accès réservé aux administrateurs.');
      if (!body.playerId) throw problem(400, 'Personnage requis.');
      return checkLink(g, playerId, body.checkLink);
    }
    if (action === 'dossier_link') {
      await link(g, playerId, body.discordId, body.onlyIfFree);
      if (body.onlyIfFree) return { admin:true, playerId, discordId:body.discordId };
    }
    else if (action === 'dossier_watch') await watch(g, body);
    else if (action === 'dossier_place') await setPlace(g, body);
    else if (action !== 'dossier') await change(g, body);

    const [channels, links, totals, entries] = await Promise.all([
      sql`SELECT channel_id AS "channelId", channel_name AS "channelName", place_key AS "placeKey", last_sync AS "lastSync", error,
          trial->>'until' AS "trialUntil"
        FROM np_mj_channels WHERE guild_id = ${g} AND active ORDER BY channel_name, channel_id`,
      admin && player ? sql`SELECT discord_id FROM np_mj_bindings WHERE guild_id = ${g} AND player_id = ${playerId}` : [],
      player ? sql`SELECT kind, count(*)::int AS total, (count(*) FILTER (WHERE pending))::int AS pending
        FROM np_mj_dossiers WHERE guild_id = ${g} AND player_id = ${playerId} GROUP BY kind` : [],
      player ? sql`SELECT d.id::text AS id, d.kind AS type, d.body AS text, d.revision, d.quote, d.created_at AS "createdAt",
          COALESCE(s.message_id, d.message_id) AS "messageId", COALESCE(s.channel_id, d.channel_id) AS "channelId",
          COALESCE(s.channel_name, d.channel_name) AS "channelName"
        FROM np_mj_dossiers d LEFT JOIN np_mj_dossiers s ON d.source_id = s.id
          AND s.guild_id = d.guild_id AND s.player_id = d.player_id
        WHERE d.guild_id = ${g} AND d.player_id = ${playerId} AND (${category}::text = '' OR d.kind = ${category})
          AND (${before}::bigint IS NULL OR (d.created_at, d.id) < (
            SELECT created_at, id FROM np_mj_dossiers
            WHERE guild_id = ${g} AND player_id = ${playerId} AND id = ${before}
          ))
          AND strpos(lower(concat_ws(' ', d.body, d.quote, d.channel_name, s.channel_name)), lower(${search.trim()})) > 0
        ORDER BY d.created_at DESC, d.id DESC LIMIT ${pageSize + 1}` : []
    ]);
    return {
      admin, guildId: g, characters, playerId, profile: player?.mjProfile ?? null, avatar: avatarOf(player),
      ...(admin ? { discordId: links[0]?.discord_id || '',
        ...(links[0]?.discord_id && links[0].discord_id === process.env.DISCORD_APPLICATION_ID ? {standIn:true} : {}) } : {}),
      channels: channels.map(c => ({ ...c, autoPlaceKey: atlas.resolve(c.channelName) })),
      entries: entries.slice(0, pageSize), hasMore: entries.length > pageSize,
      counts: Object.fromEntries(totals.map(t => [t.kind, t.total])),
      pending: totals.find(t => t.kind === 'rp')?.pending ?? 0
    };
  }

  async function bindings(snapshot) {
    const g = guild();
    if (!isSnowflake(g)) return [];
    await ensureSchema();
    const links = await sql`SELECT binding_id::text AS "bindingId", discord_id AS "discordId",
        player_id AS "playerId", linked_at AS "linkedAt"
      FROM np_mj_bindings WHERE guild_id = ${g}`;
    if (!links.length) return [];
    const players = new Map((snapshot ?? await readPlayers()).filter(p => p?.id && p.name).map(p => [String(p.id), String(p.name)]));
    return links.filter(l => players.has(l.playerId)).map(l => ({
      ...l, linkedAt: new Date(l.linkedAt).toISOString(), name: players.get(l.playerId)
    }));
  }

  async function watchId(channelId) {
    const g = guild();
    if (!isSnowflake(g) || !isSnowflake(channelId)) return null;
    await ensureSchema();
    const [watch] = await sql`SELECT watch_id::text AS id FROM np_mj_channels
      WHERE guild_id = ${g} AND channel_id = ${channelId} AND active`;
    return watch?.id ?? null;
  }

  async function isWatched(channelId) {
    return (await watchId(channelId)) !== null;
  }

  async function claimChannels(limit) {
    const g = guild();
    if (!isSnowflake(g)) return [];
    await ensureSchema();
    return sql`WITH expired AS (
        UPDATE np_mj_channels SET active=false, watch_id=DEFAULT, trial=NULL, lease=NULL, expires=NULL
        WHERE guild_id=${g} AND active AND trial IS NOT NULL AND (trial->>'until')::timestamptz<=now()
      ), candidate AS (
        SELECT channel_id FROM np_mj_channels WHERE guild_id = ${g} AND active AND next_poll <= now()
          AND (trial IS NULL OR (trial->>'until')::timestamptz > now())
          AND (lease IS NULL OR expires < now()) ORDER BY next_poll, channel_id LIMIT ${limit} FOR UPDATE SKIP LOCKED
      )
      UPDATE np_mj_channels SET lease = ${randomUUID()}, expires = now() + interval '2 minutes',
        next_poll = now() + interval '8 seconds'
      WHERE guild_id = ${g} AND channel_id IN (SELECT channel_id FROM candidate)
      RETURNING channel_id AS "channelId", channel_name AS "channelName", place_key AS "placeKey", cursor_id AS cursor, lease, trial`;
  }

  async function claimChannel() {
    return (await claimChannels(1))[0] || null;
  }

  async function dueSoon() {
    const [row] = await sql`SELECT 1 FROM np_mj_channels WHERE guild_id=${guild()} AND active
      AND next_poll<=now()+interval '12 seconds' LIMIT 1`;
    return Boolean(row);
  }

  // Only release unprocessed or unchanged channels from this same claim.
  // A skipped read must never count as a successful check of a quiet scene.
  async function finishClaims(lease, idle) {
    await sql`UPDATE np_mj_channels SET lease=NULL, expires=NULL,
      last_sync=CASE WHEN ${JSON.stringify(idle)}::jsonb ? channel_id THEN now() ELSE last_sync END,
      error=CASE WHEN ${JSON.stringify(idle)}::jsonb ? channel_id THEN NULL ELSE error END
      WHERE guild_id=${guild()} AND active AND lease=${lease} AND expires>now()`;
  }

  async function failChannel({channelId, lease}, error, retryAfter = 0) {
    const g = guild();
    const delay = Number.isFinite(retryAfter) && retryAfter > 0 ? Math.ceil(retryAfter) : 0;
    await ensureSchema();
    // A rate limit may apply to all routes. Only the current lease holder
    // can defer its siblings, without dropping other workers' own leases.
    await sql`WITH failed AS (
        UPDATE np_mj_channels SET lease = NULL, expires = NULL, error = ${String(error).slice(0, 400)},
          next_poll = greatest(next_poll, now() + ${delay}::int * interval '1 second')
        WHERE guild_id = ${g} AND channel_id = ${channelId} AND lease = ${lease} AND active AND expires > now()
        RETURNING channel_id
      )
      UPDATE np_mj_channels SET next_poll = greatest(next_poll, now() + ${delay}::int * interval '1 second')
      WHERE ${delay}::int > 0 AND guild_id = ${g} AND active AND channel_id <> ${channelId}
        AND EXISTS (SELECT 1 FROM failed)`;
  }

  async function ingest(claim, { cursor, messages }, effects = [], bindings = []) {
    const g = guild();
    if (!isSnowflake(cursor) || !isSnowflake(claim.cursor) || BigInt(cursor) < BigInt(claim.cursor) ||
        !Array.isArray(messages)) throw problem(400, 'Repère de lecture Discord invalide.');
    const names = new Map(bindings.map(b => [b.playerId, b.name]));
    const place = claim.placeKey ?? atlas.resolve(claim.channelName);
    const batch = messages.map(m => {
      if (!isSnowflake(m.messageId) || !isSnowflake(m.discordId) || !content(m.text, 4000) ||
          !Number.isFinite(Date.parse(m.createdAt)) || BigInt(m.messageId) > BigInt(cursor)) {
        throw problem(400, 'Contribution Discord invalide.');
      }
      return { player: m.playerId, author: m.discordId, message: m.messageId, body: m.text, sent: m.createdAt,
        reply: isSnowflake(m.replyTo) ? m.replyTo : null, present: isPresence(m.text, names.get(m.playerId), place) };
    });
    await ensureSchema();
    // A single statement advances the high-water mark with all matching sources.
    // Recheck the linkage under a row lock after the Discord request returned.
    const [result] = await withStatusEffects(sql, 'rp', effects)`WITH accepted AS (
        UPDATE np_mj_channels SET cursor_id = ${cursor}, lease = NULL, expires = NULL, last_sync = now(), error = NULL
        WHERE guild_id = ${g} AND channel_id = ${claim.channelId} AND cursor_id = ${claim.cursor}
          AND active AND lease = ${claim.lease} AND expires > now()
          AND (trial IS NULL OR ((trial->>'until')::timestamptz > now() AND EXISTS (
            SELECT 1 FROM np_mj_bindings b WHERE b.guild_id=${g} AND b.binding_id=(trial->>'speaker')::bigint FOR SHARE)))
          RETURNING *
      ), linked AS (
        SELECT m.*, b.binding_id FROM jsonb_to_recordset(${JSON.stringify(batch)}::jsonb)
          AS m(player text, author text, message text, body text, sent timestamptz, reply text, present boolean)
        JOIN np_mj_bindings b ON b.guild_id = ${g} AND b.player_id = m.player AND b.discord_id = m.author
          AND b.linked_at <= m.sent
        WHERE m.message::numeric > ${claim.cursor}::numeric FOR SHARE OF b
      ), inserted AS (
        INSERT INTO np_mj_dossiers (guild_id, player_id, kind, body, created_at, channel_id, channel_name, message_id,
          binding_id, watch_id, position_watch_id, resonance_watch, resonance_due, scene_due, scene_reply)
        SELECT a.guild_id, m.player, 'rp', m.body, m.sent, a.channel_id, a.channel_name, m.message, m.binding_id,
          a.watch_id, CASE WHEN m.present AND a.trial IS NULL THEN a.watch_id END, a.watch_id, now(), now() + interval '8 seconds', m.reply
        FROM accepted a CROSS JOIN linked m
        WHERE a.trial IS NULL OR m.binding_id=(a.trial->>'actor')::bigint
        ORDER BY m.message::numeric
        ON CONFLICT (guild_id, message_id) DO NOTHING RETURNING guild_id, player_id, message_id, created_at
      ), invalidated AS (
        INSERT INTO np_mj_resonance_state (guild_id, player_id)
        SELECT DISTINCT guild_id, player_id FROM inserted ORDER BY guild_id, player_id
        ON CONFLICT (guild_id, player_id) DO UPDATE
          SET revision = np_mj_resonance_state.revision + 1, updated_at = now()
      ), result AS (SELECT count(*)::int AS total FROM inserted)`;
    return result.total;
  }

  async function claimAnalysis() {
    const g = guild();
    if (!isSnowflake(g)) return null;
    await ensureSchema();
    // Most scheduled passes have an empty queue. Avoid loading the entire
    // character collection then. Only the locked UPDATE below reserves work.
    const [due] = await sql`SELECT 1 FROM np_mj_dossiers
      WHERE guild_id = ${g} AND pending AND available_at <= now() LIMIT 1`;
    if (!due) return null;
    const lease = randomUUID();
    const players = (await readPlayers()).filter(p => p?.id && p.name)
      .map(p => ({pid: String(p.id), name: String(p.name)}));
    const messages = await sql`WITH batch AS (
        SELECT d.id, p.name FROM np_mj_dossiers d
        JOIN jsonb_to_recordset(${JSON.stringify(players)}::jsonb) AS p(pid text, name text) ON p.pid = d.player_id
        WHERE d.guild_id = ${g} AND d.pending AND d.available_at <= now()
        ORDER BY d.available_at, d.id LIMIT 6 FOR UPDATE OF d SKIP LOCKED
      )
      UPDATE np_mj_dossiers d SET lease = ${lease}, available_at = now() + interval '2 minutes'
      FROM batch b WHERE d.id = b.id
      RETURNING d.id::text AS id, d.player_id AS "playerId", b.name, d.body AS text`;
    return messages.length ? { lease, messages } : null;
  }

  async function finishAnalysis({lease, messages}, observations) {
    const g = guild();
    await ensureSchema();
    if (observations === null) {
      await sql`UPDATE np_mj_dossiers SET lease = NULL, available_at = now() + interval '2 minutes'
        WHERE guild_id = ${g} AND pending AND lease = ${lease}`;
      return;
    }
    const inputs = new Set(messages.map(m => m.id));
    const facts = observations.filter(o => inputs.has(o?.id) && kinds.has(o.type) &&
      content(o.text, 2000) && content(o.quote, 4000))
      .map(o => ({ source: o.id, kind: o.type, body: o.text.trim(), quote: o.quote }));
    // The source row supplies the guild, the character, the time and the exact
    // quotation check. A late worker cannot recreate deleted or completed data.
    await sql`WITH sources AS (
        UPDATE np_mj_dossiers SET watch_id = NULL, lease = NULL
        WHERE guild_id = ${g} AND pending AND lease = ${lease} AND available_at > now() RETURNING *
      )
      INSERT INTO np_mj_dossiers (guild_id, player_id, source_id, kind, body, quote, created_at, binding_id)
      SELECT DISTINCT s.guild_id, s.player_id, s.id, f.kind, f.body, f.quote, s.created_at, s.binding_id
      FROM sources s JOIN jsonb_to_recordset(${JSON.stringify(facts)}::jsonb)
        AS f(source bigint, kind text, body text, quote text) ON f.source = s.id
      WHERE strpos(s.body, f.quote) > 0`;
  }

  async function recall(playerIds) {
    if (!playerIds.length || !isSnowflake(guild())) return [];
    await ensureSchema();
    const rows = await sql`SELECT d.id::text AS id, d.player_id AS "playerId", d.kind, d.body, d.revision
      FROM jsonb_array_elements_text(${JSON.stringify([...new Set(playerIds)])}::jsonb) AS p(pid)
      CROSS JOIN LATERAL (
        SELECT id, player_id, kind, body, revision, created_at FROM np_mj_dossiers
        WHERE guild_id = ${guild()} AND player_id = p.pid AND kind NOT IN ('rp', 'thought', 'emotion')
          AND (source_id IS NULL OR binding_id IS NOT NULL)
        ORDER BY created_at DESC, id DESC LIMIT 3
      ) d ORDER BY d.player_id, d.created_at DESC, d.id DESC`;
    return rows.map(asFact);
  }

  async function resolve(ids) {
    const safeIds = ids.filter(validId);
    if (!safeIds.length || !isSnowflake(guild())) return [];
    await ensureSchema();
    const rows = await sql`SELECT id::text AS id, player_id AS "playerId", kind, body, revision FROM np_mj_dossiers
      WHERE guild_id = ${guild()} AND kind NOT IN ('rp', 'thought', 'emotion')
        AND (source_id IS NULL OR binding_id IS NOT NULL)
        AND id IN (SELECT value::bigint FROM jsonb_array_elements_text(${JSON.stringify(safeIds)}::jsonb))`;
    return rows.map(asFact);
  }

  return { ensureSchema, manage, bindings, watchId, isWatched, claimChannel, claimChannels, dueSoon, finishClaims, failChannel, ingest, claimAnalysis, finishAnalysis, recall, resolve, resonance };
}

module.exports = { createDossierStore };
