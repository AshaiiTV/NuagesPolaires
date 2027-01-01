'use strict';

const { companion } = require('../db');
const { run, StudioError, MAX_REQUEST } = require('./horibot');
const { stagePart, takeVideo } = require('./horibot-video');
const planning = require('./horibot-planning');
const forums = require('./np-forums');

exports.handler = async (event, openStore, getStore) => {
  const headers = { ...companion.getCorsHeaders(event), 'Cache-Control': 'no-store' };
  const reply = (statusCode, body) => ({ statusCode, headers, body: JSON.stringify(body) });
  const deny = (status, error) => reply(status, { ok: false, error });
  if (event.httpMethod !== 'POST') return deny(405, 'Méthode non autorisée.');
  if (!URL.canParse(process.env.NP_SITE_URL || '') || !companion.isTrustedOrigin(event)) {
    return deny(403, 'Origine non autorisée.');
  }
  const type = event.headers?.['content-type'] || event.headers?.['Content-Type'] || '';
  if (type.split(';')[0].trim().toLowerCase() !== 'application/json') return deny(415, 'Format JSON requis.');
  if (typeof event.body !== 'string' || event.isBase64Encoded) return deny(400, 'Requête invalide.');
  if (Buffer.byteLength(event.body) > MAX_REQUEST) return deny(413, 'Annonce trop volumineuse.');
  try {
    const caller = await companion.resolveCaller(event);
    if (!caller) return deny(401, 'Connecte-toi au Compagnon.');
    if (caller.role !== 'admin') return deny(403, 'Publication réservée aux administrateurs du Compagnon.');
    let body;
    try { body = JSON.parse(event.body); } catch { return deny(400, 'Requête invalide.'); }
    if (body?.action === 'access') return reply(200, { ok: true });
    if (['forums-status', 'forums-step'].includes(body?.action)) {
      if (!getStore) return deny(403, 'Les forums sont réservés au studio de production.');
      const store = getStore({ name: 'np-atlas-forums', consistency: 'strong' });
      return reply(200, await forums.run(body, { store }));
    }
    if (getStore && ['schedule', 'schedule-status', 'schedule-cancel', 'schedule-mention'].includes(body?.action)) {
      return reply(200, await planning.manage(planning.open(getStore), body));
    }
    if (body?.action === 'video-part') {
      await stagePart(openStore(), caller.sub, body);
      return reply(200, { ok: true });
    }
    const result = await run(body, {
      readVideo: video => takeVideo(openStore(), caller.sub, video)
    });
    if (body.action === 'channels') result.videoUpload = true;
    if (body.action === 'channels' && getStore && Date.now() < planning.at) {
      result.slot = new Date(planning.at).toISOString();
    }
    return reply(200, result);
  } catch (error) {
    if (error instanceof StudioError && error.status === 429 && error.retryMs) {
      return reply(429, {ok:false, error:error.message, retryMs:error.retryMs});
    }
    if (error instanceof StudioError) return deny(error.status, error.message);
    return deny(503, 'Studio temporairement indisponible.');
  }
};
