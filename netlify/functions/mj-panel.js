'use strict';

const { companion } = require('./db');
const store = require('./_shared/mj-store');
const { aiConfigured } = require('./_shared/mj-ai');
const { registerGuildCommand } = require('./_shared/mj-discord');

exports.handler = async event => {
  const headers = companion.getCorsHeaders(event);
  const reply = (statusCode, body) => ({ statusCode, headers, body: JSON.stringify(body) });
  if (event.httpMethod !== 'POST') return reply(405, { ok: false, error: 'Méthode non autorisée.' });
  if (!process.env.NP_SITE_URL || !companion.isTrustedOrigin(event)) return reply(403, { ok: false, error: 'Origine non autorisée.' });
  const type = event.headers?.['content-type'] || event.headers?.['Content-Type'] || '';
  if (!type.includes('application/json')) return reply(415, { ok: false, error: 'Format JSON requis.' });
  if (Buffer.byteLength(event.body || '') > 20000) return reply(413, { ok: false, error: 'Requête trop volumineuse.' });
  try {
    const caller = await companion.resolveCaller(event);
    if (!caller) throw store.problem(401, 'Connecte-toi au compagnon.');
    if (!['mj', 'admin'].includes(caller.role)) throw store.problem(403, 'Accès réservé au MJ et aux administrateurs.');
    let body;
    try { body = JSON.parse(event.body); } catch { throw store.problem(400, 'Requête invalide.'); }
    if (!body || typeof body !== 'object') throw store.problem(400, 'Requête invalide.');
    if (body.action === 'register') {
      if (caller.role !== 'admin') throw store.problem(403, 'Seul un administrateur peut enregistrer la commande.');
      try { await registerGuildCommand(); }
      catch { throw store.problem(502, 'Vérifie les identifiants Discord et l’installation du bot sur le serveur.'); }
      return reply(200, { ok: true });
    }
    if (body.action === 'list') {
      const configuration = {
        ai: aiConfigured(),
        discord: ['DISCORD_PUBLIC_KEY','DISCORD_BOT_TOKEN','DISCORD_GUILD_ID','DISCORD_APPLICATION_ID'].every(k => !!process.env[k])
      };
      return reply(200, { ok: true, configuration, drafts: await store.list() });
    }
    if (typeof body.id !== 'string' || !/^\d{17,20}$/.test(body.id)) throw store.problem(400, 'Identifiant de brouillon invalide.');
    const draft = body.action === 'get' ? await store.get(body.id) : await store.review(body, caller.sub);
    return reply(200, { ok: true, draft });
  } catch (err) {
    return reply(err.panelStatus || 503, { ok: false, error: err.panelStatus ? err.message : 'Panel MJ temporairement indisponible.' });
  }
};
