'use strict';

// Manifest serveur uniquement. Aucune destination ni aucun texte venant du navigateur.
const regions = require('./np-lieux.json');
const { StudioError } = require('./horibot');
const places = regions.flatMap(f => f.lieux.map(x => ({ ...x, forum:f.name })));
const byKey = new Map(places.map(p => [p.key, p]));
const isId = s => typeof s === 'string' && /^[1-9]\d{16,19}$/.test(s);
const slug = s => (s || '').normalize('NFD').toLowerCase().replace(/\p{M}/gu,'')
  .replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const fail = (message, status = 409) => { throw new StudioError(status, message); };
const message = content => ({ content, allowed_mentions:{ parse:[] } });
function description(place, link) {
  const title = place.sorties.length > 1 ? '**Sorties**' : '**Sortie**';
  return [place.accroche, '', title, ...place.sorties.map(({ key, note }) => {
    const name = byKey.get(key).name;
    return '• ' + (link ? '[' + name + '](' + link(key) + ')' : name) + (note ? ' — ' + note : '');
  })].join('\n');
}

function checkAccess(guild, member, forum) {
  const rows = forum.permission_overwrites || [];
  const everyone = rows.find(o => o.id === guild.id && o.type === 0);
  if (!(BigInt(everyone?.deny || 0) & 1024n)) fail('Le forum ' + forum.name + ' doit rester privé.', 403);
  const roles = new Set(member.roles);
  let rights = guild.roles.filter(r => r.id === guild.id || roles.has(r.id))
    .reduce((mask, role) => mask | BigInt(role.permissions), 0n);
  if (rights & 8n) return;
  for (const match of [o => o.id === guild.id, o => o.type === 0 && roles.has(o.id), o => o.type === 1 && o.id === member.user.id]) {
    const overrides = rows.filter(match);
    const bits = k => overrides.reduce((acc, o) => acc | BigInt(o[k] || 0), 0n);
    rights = (rights & ~bits('deny')) | bits('allow');
  }
  const missing = [[1024n,'voir le salon'],[2048n,'créer des posts'],[65536n,'voir l’historique des messages']]
    .filter(([bit]) => !(rights & bit)).map(([,label]) => label);
  if (missing.length) fail('Autorisations de NP à vérifier dans ' + forum.name + ' · ' + missing.join(', ') + '.',403);
}

function resolveForums(guild, member, channels) {
  const matches = t => t.guild_id === undefined || t.guild_id === guild.id;
  const parents = channels.filter(t => t.type === 4 && matches(t) && slug(t.name) === 'salons-rp');
  if (parents.length !== 1 || !isId(parents[0].id)) fail('Catégorie Salons RP introuvable ou ambiguë.');
  return new Map(regions.map(f => {
    const found = channels.filter(t => t.type === 15 && matches(t) && t.parent_id === parents[0].id && slug(t.name) === f.slug);
    if (found.length !== 1 || !isId(found[0].id)) fail('Vérifie le forum privé « ' + f.name + ' » et son accès par NP.');
    checkAccess(guild,member,found[0]);
    return [f.name,found[0].id];
  }));
}

async function run(body, { env = process.env, fetchImpl = globalThis.fetch, store } = {}) {
  const write = body?.action === 'forums-step';
  if ((!write && body?.action !== 'forums-status') || Object.keys(body).length !== 1) fail('Commande de forum invalide.',400);
  const { DISCORD_GUILD_ID: guildId, DISCORD_APPLICATION_ID: appId } = env;
  const token = env.DISCORD_BOT_TOKEN?.trim();
  if (!store || !isId(guildId) || !isId(appId) || !token) fail('Forums disponibles en production uniquement.',503);
  const signal = AbortSignal.timeout(18000);
  const api = async (path, method = 'GET', data) => {
    const headers = { Authorization:'Bot ' + token, 'User-Agent':'DiscordBot (https://nuages-polaires.netlify.app, 1.0)' };
    if (data) headers['Content-Type'] = 'application/json';
    try {
      const r = await fetchImpl('https://discord.com/api/v10' + path, {
        method, headers, body: data ? JSON.stringify(data) : undefined, redirect:'error', signal
      });
      if (r.status === 429) fail('Limite Discord atteinte. Attends un instant puis reprends la synchronisation.',429);
      if (r.status === 403 || r.status === 404) fail('Vérifie l’accès de NP aux forums privés, aux posts et à leur historique.',403);
      if (!r.ok) fail('Discord a refusé la demande (' + r.status + '). Vérifie les forums avant de reprendre.',502);
      return await r.json();
    } catch (e) {
      if (e instanceof StudioError) throw e;
      fail('Réponse de Discord incertaine. Contrôle les fiches avant de reprendre.',502);
    }
  };

  const guildPath = '/guilds/' + guildId;
  const key = 'atlas-v1/' + guildId + '/' + appId;
  const lock = key + '-lock';
  // Un seul appel modifie une seule fiche. Une lease expirée est remplacée par écriture conditionnelle.
  if (write) {
    const lease = store.getWithMetadata ? await store.getWithMetadata(lock,{ type:'json' }) : null;
    const expired = lease?.etag && lease.data?.until < Date.now();
    const saved = await store.setJSON(lock, { until:Date.now()+90000 }, expired ? {onlyIfMatch:lease.etag} : {onlyIfNew:true});
    if (!saved.modified) fail('Une synchronisation est déjà en cours. Actualise le bilan dans un instant.');
  }
  try {
    const [bot,guild,member,channels,active,saved] = await Promise.all([
      api('/users/@me'), api(guildPath), api(guildPath + '/members/' + appId),
      api(guildPath + '/channels'), api(guildPath + '/threads/active'), store.get(key,{ type:'json' })
    ]);
    if (!bot?.bot || bot?.id !== appId || guild?.id !== guildId || member?.user?.id !== appId ||
        !Array.isArray(channels) || !Array.isArray(active?.threads)) fail('Serveur ou identité de NP non vérifiés.',502);
    const forums = resolveForums(guild,member,channels);
    const entries = saved || {};
    const valid = (t,p) => isId(t?.id) && t.type === 11 && (!t.guild_id || t.guild_id === guildId) &&
      t.owner_id === appId && t.parent_id === forums.get(p.forum) && t.name === p.name;
    const url = k => 'https://discord.com/channels/' + guildId + '/' + entries[k].id;
    const isStarter = (m,id) => m?.author?.id === appId && m.id === id && m.channel_id === id;
    // Récupère un post créé juste avant une coupure sans toucher aux homonymes des joueurs.
    for (const p of places) {
      const owned = active.threads.filter(t => valid(t,p));
      const prev = entries[p.key];
      if (owned.length > 1 || (prev && owned.length && prev.id !== owned[0].id)) fail('Plusieurs fiches NP pour « ' + p.name + ' ». Vérifie le forum.');
      if (prev && (!isId(prev.id) || prev.parent !== forums.get(p.forum))) fail('Le forum de « ' + p.name + ' » a changé.');
      if (prev && !owned.length) {
        const original = await api('/channels/' + prev.id);
        if (!valid(original,p) || original.id !== prev.id) fail('La fiche « ' + p.name + ' » a changé.');
      }
      if (!prev && owned.length) entries[p.key] = { id:owned[0].id, parent:owned[0].parent_id, linked:false };
    }
    const todo = places.find(p => !entries[p.key]);
    const next = places.find(p => !entries[p.key]?.linked);
    if (write && todo) {
      const parent = forums.get(todo.forum);
      const content = description(todo);
      const thread = await api('/channels/' + parent + '/threads','POST',{
        name:todo.name, message:{ ...message(content), flags:4096 }
      });
      if (!valid(thread,todo) || !isStarter(thread.message,thread.id) || thread.message.content !== content) {
        fail('Création non confirmée pour « ' + todo.name + ' ». Vérifie le forum avant de reprendre.',502);
      }
      entries[todo.key] = {id:thread.id,parent,linked:false};
    } else if (write && next) {
      const entry = entries[next.key];
      const path = '/channels/' + entry.id + '/messages/' + entry.id;
      const before = await api(path);
      const content = description(next,url);
      if (!isStarter(before,entry.id) || (before.content !== description(next) && before.content !== content)) {
        fail('Le texte de « ' + next.name + ' » a changé. Il a été conservé.');
      }
      const after = before.content === content ? before : await api(path,'PATCH',message(content));
      if (!isStarter(after,entry.id) || after.content !== content) fail('Liens non confirmés pour « ' + next.name + ' ».',502);
      entry.linked = true;
    }
    if (write && next) await store.setJSON(key,entries);
    const rows = places.map(p => ({name:p.name,forum:p.forum,url:entries[p.key] ? url(p.key) : null,linked:!!entries[p.key]?.linked}));
    const linked = rows.filter(p => p.linked).length;
    return {
      ok:true, total:rows.length, created:rows.filter(p => p.url).length, linked, done:linked === rows.length,
      forums:regions.map(f => ({ name:f.name, count:f.lieux.length })), places:rows, delayMs:950
    };
  } finally {
    if (write) await store.delete(lock);
  }
}
module.exports = {run};
