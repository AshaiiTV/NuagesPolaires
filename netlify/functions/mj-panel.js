'use strict';

const { companion } = require('./db');
const store = require('./_shared/mj-store');
const { aiConfigured, modelLabels, rewriteDraft } = require('./_shared/mj-ai');
const { isSnowflake, registerGuildCommand } = require('./_shared/mj-discord');
const { inspectChannel } = require('./_shared/mj-collector');

async function dossier(body, role) {
  const { action, enabled, channelId } = body;
  if (['dossier_watch', 'dossier_link', 'dossier_place'].includes(action) && role !== 'admin') {
    throw store.problem(403, 'Seul un administrateur peut gérer les salons et les liaisons.');
  }
  const guildId = process.env.DISCORD_GUILD_ID;
  const configured = Boolean(isSnowflake(guildId) && process.env.DISCORD_BOT_TOKEN?.trim());
  if (action === 'dossier_watch' && enabled === true) {
    if (!isSnowflake(channelId)) throw store.problem(400, 'Identifiant de salon invalide.');
    if (!configured) throw store.problem(503, 'Configure le serveur et le bot Discord avant de suivre un salon.');
    // The browser cannot choose a starting point or override the channel name.
    try {
      body = { ...body, ...await inspectChannel({ guildId, channelId, trial: body.trialAuthor !== undefined }) };
    } catch (error) {
      throw store.problem(502, error.panelMessage || 'Impossible de vérifier le salon Discord.');
    }
  }
  return { ok: true, configured, ai: aiConfigured(), autonomous:await store.autonomous(),
    ...await store.dossiers.manage(body, role) };
}

function configurationFor(role) {
  const env = process.env;
  const checks = {
    DISCORD_APPLICATION_ID: isSnowflake(env.DISCORD_APPLICATION_ID),
    DISCORD_GUILD_ID: isSnowflake(env.DISCORD_GUILD_ID),
    DISCORD_PUBLIC_KEY: /^[0-9a-f]{64}$/i.test(env.DISCORD_PUBLIC_KEY || ''),
    DISCORD_BOT_TOKEN: Boolean(env.DISCORD_BOT_TOKEN?.trim())
  };
  const missing = Object.keys(checks).filter(key => !checks[key]);
  const configuration = { discord: !missing.length, ai: aiConfigured() };
  if (role === 'admin') {
    if (!configuration.ai) missing.push('NP_MJ_OPENAI_API_KEY');
    configuration.missing = missing;
    configuration.models = modelLabels();
  }
  return configuration;
}

async function suggestRewrite(body) {
  if (typeof body.text !== 'string' || !body.text.trim() || body.text.length > 2000 ||
      typeof body.direction !== 'string' || !body.direction.trim() || body.direction.length > 500) {
    throw store.problem(400, 'Indique une réponse et une consigne de réécriture de 500 caractères maximum.');
  }
  if (!aiConfigured()) throw store.problem(503, 'La clé OpenAI du panel reste à configurer.');
  const draft = await store.get(body.id);
  if (draft.revision !== body.revision || draft.status !== 'ready' || draft.outdated) {
    throw store.problem(409, 'Cette scène a évolué. Recharge le brouillon pour voir la dernière version.');
  }
  // Only saved references are trusted. A proposal never changes the reviewed text.
  try {
    return await rewriteDraft({
      text: body.text, direction: body.direction, sources: draft.sources, instruction: draft.instruction, world: draft.world
    });
  } catch (error) {
    throw store.problem(502, error.panelMessage || 'Réécriture indisponible. Ton texte a été conservé.');
  }
}

exports.handler = async event => {
  const headers = { ...companion.getCorsHeaders(event), 'Cache-Control': 'no-store' };
  const reply = (statusCode, body) => ({ statusCode, headers, body: JSON.stringify(body) });
  if (event.httpMethod !== 'POST') return reply(405, { ok: false, error: 'Méthode non autorisée.' });
  if (!process.env.NP_SITE_URL || !companion.isTrustedOrigin(event)) return reply(403, { ok: false, error: 'Origine non autorisée.' });
  const type = event.headers?.['content-type'] || event.headers?.['Content-Type'] || '';
  if (!type.includes('application/json')) return reply(415, { ok: false, error: 'Format JSON requis.' });
  const size=Buffer.byteLength(event.body || '');
  if (size > 512000) return reply(413, { ok: false, error: 'Requête trop volumineuse.' });
  try {
    const caller = await companion.resolveCaller(event);
    if (!caller) throw store.problem(401, 'Connecte-toi au compagnon.');
    if (!['mj', 'admin'].includes(caller.role)) throw store.problem(403, 'Accès réservé au MJ et aux administrateurs.');
    let body;
    try { body = JSON.parse(event.body); } catch { throw store.problem(400, 'Requête invalide.'); }
    if (!body || typeof body !== 'object') throw store.problem(400, 'Requête invalide.');
    if (size>20000 && body.action!=='npc_save') throw store.problem(413,'Requête trop volumineuse.');
    if (body.action === 'register') {
      if (caller.role !== 'admin') throw store.problem(403, 'Seul un administrateur peut enregistrer la commande.');
      try { await registerGuildCommand(); }
      catch { throw store.problem(502, 'Vérifie les identifiants Discord et l’installation du bot sur le serveur.'); }
      return reply(200, { ok: true });
    }
    if (body.action === 'autonomy') {
      if (caller.role !== 'admin') throw store.problem(403, 'Seul un administrateur peut modifier le mode du MJ.');
      return reply(200,{ok:true,enabled:await store.setAutonomy(body.enabled)});
    }
    if (body.action === 'list') {
      const configuration = configurationFor(caller.role);
      const tracking = await store.tracking();
      const drafts = await store.list(tracking.autonomous);
      [configuration.worldPending,configuration.npcPending] = tracking.autonomous ? [0,0] :
        await Promise.all([store.worldPending(),store.npcPending()]);
      tracking.enabled = Boolean(tracking.watched && tracking.linked && configuration.ai && process.env.DISCORD_BOT_TOKEN?.trim());
      return reply(200, { ok: true, configuration: { ...configuration, tracking }, drafts });
    }
    // Older tabs cannot submit a manual decision over an autonomous scene.
    // Keep channel management, linking and privacy withdrawals operational.
    if (['world_save','world_retire','world_defer','world_dismiss','npc_save','npc_dismiss',
      'resonance_exclude','dossier_add','dossier_edit','edit_memory','pin_memory',
      'preview_effects','rewrite','save','archive','retry','publish'].includes(body.action) &&
      await store.autonomous()) {
      throw store.problem(409,'NP arbitre les scènes. Les commandes de jeu manuelles sont suspendues.');
    }
    if (['npcs','npc_save','npc_dismiss'].includes(body.action)) {
      return reply(200,{ok:true,...await store.npcs(body)});
    }
    if (['world','world_save','world_retire','world_defer','world_dismiss'].includes(body.action)) {
      return reply(200,{ok:true,...await store.world(body)});
    }
    if (body.action === 'resonance' || body.action === 'resonance_exclude') {
      if (typeof body.playerId !== 'string' || !body.playerId.trim() || body.playerId.length > 200 ||
          body.playerId.includes('\0')) throw store.problem(400, 'Personnage invalide.');
      const resonance = await store.resonance(body);
      return reply(200, { ok: true, ai: aiConfigured(), resonance });
    }
    if (['dossier', 'dossier_add', 'dossier_edit', 'dossier_delete', 'dossier_link', 'dossier_watch', 'dossier_place'].includes(body.action)) {
      return reply(200, await dossier(body, caller.role));
    }
    if (['memories', 'edit_memory', 'pin_memory', 'forget_memory'].includes(body.action)) {
      return reply(200, { ok: true, ...await store.memories(body) });
    }
    if (typeof body.id !== 'string' || !/^\d{17,20}$/.test(body.id)) throw store.problem(400, 'Identifiant de brouillon invalide.');
    if (body.action === 'preview_effects') return reply(200, { ok: true, ...await store.previewEffects(body,caller.role) });
    if (body.action === 'rewrite') {
      const { text } = await suggestRewrite(body);
      return reply(200, { ok: true, text });
    }
    const draft = body.action === 'get' ? await store.get(body.id) : await store.review(body, caller.sub,caller.role);
    return reply(200, { ok: true, draft });
  } catch (err) {
    return reply(err.panelStatus || 503, { ok: false, error: err.panelStatus ? err.message : 'Panel MJ temporairement indisponible.' });
  }
};
