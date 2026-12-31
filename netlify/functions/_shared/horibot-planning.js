'use strict';
const { run, StudioError } = require('./horibot');

// Un seul créneau, daté pour que le cron annuel ne republie jamais les vœux.
const slot = '2026-12-31T23:00:00.000Z';
const at = Date.parse(slot);
const due = now => now >= at && now < at + 180000;
const open = getStore => getStore({ name: 'np-annonces-planning', consistency: 'strong' });
const key = 'minuit-2027';

async function manage(store, body, { now = Date.now(), ...discord } = {}) {
  const entry = await store.getWithMetadata(key, { type: 'json' });
  const current = entry?.data;
  if (body.action === 'schedule-status') return { ok: true, slot, planned: current?.summary || null };
  if (now >= at - 30000 || body.slot !== slot || body.confirm !== true) {
    throw new StudioError(409, 'Créneau fermé ou non confirmé.');
  }
  if (body.action === 'schedule-mention') {
    if (typeof body.everyone !== 'boolean' || body.confirmEveryone !== true) {
      throw new StudioError(400, 'Confirme le changement de mention pour cette annonce.');
    }
    if (!entry?.etag || current?.slot !== slot || current.summary?.state !== 'pending' ||
        current.summary.nonce !== body.nonce || current.summary.channelId !== body.channelId ||
        current.message?.nonce !== body.nonce || current.message.channelId !== body.channelId ||
        current.message.action !== 'publish' || current.message.userIds.length !== 0) {
      throw new StudioError(409, 'Annonce modifiée ou déjà traitée. Actualise la programmation.');
    }
    // Seule la mention varie. Ne jamais annuler l'envoi initial, ni reprendre
    // un texte, une pièce jointe ou une destination fournis par le navigateur.
    const message = { ...current.message, everyone:body.everyone };
    if (body.everyone) {
      const target = await run(message, { ...discord, inspectOnly:true });
      if (target.guildId !== current.target.guildId || target.appId !== current.target.appId ||
          target.channelName !== current.target.channelName) {
        throw new StudioError(409, 'La destination de l’annonce a changé.');
      }
    }
    const summary = { ...current.summary, everyone:body.everyone };
    const saved = await store.setJSON(key, { ...current, message, summary }, { onlyIfMatch:entry.etag });
    if (!saved.modified) throw new StudioError(409, 'Annonce modifiée. Actualise la programmation.');
    const check = (await store.getWithMetadata(key, { type:'json' }))?.data;
    if (check?.summary?.nonce !== body.nonce || check.summary.everyone !== body.everyone ||
        check.message?.everyone !== body.everyone || check.message.file.data !== message.file.data ||
        check.message.embed.description !== message.embed.description) {
      throw new StudioError(503, 'Vérifie la programmation avant de réessayer.');
    }
    return { ok:true, slot, planned:check.summary };
  }
  if (body.action === 'schedule-cancel') {
    if (!entry?.etag || current?.summary?.state !== 'pending' || current.summary.nonce !== body.nonce) {
      throw new StudioError(409, 'Annonce modifiée ou déjà traitée.');
    }
    const result = await store.setJSON(key, {}, { onlyIfMatch: entry.etag });
    if (!result.modified) throw new StudioError(409, 'Annonce modifiée. Actualise le studio.');
    return { ok: true, planned: null };
  }
  if (body.action !== 'schedule' || body.everyone !== false || body.userIds?.length !== 0 ||
      !Array.isArray(body.userIds) || body.video !== undefined || !body.file) {
    throw new StudioError(400, 'Pour minuit, choisis une image sans vidéo ni mention.');
  }
  if (current?.summary) throw new StudioError(409, 'Une annonce est déjà prévue à minuit. Consulte la connexion Discord.');
  const { channelId, embed, file, nonce } = body;
  const message = { action:'publish', confirm:true, channelId, nonce, embed, file, everyone:false, userIds:[] };
  const target = await run(message, { ...discord, inspectOnly: true });
  const summary = { state:'pending', channelId, channelName:target.channelName, title:embed.title, nonce };
  const saved = await store.setJSON(key, { slot, message, target, summary },
    entry ? { onlyIfMatch: entry.etag } : { onlyIfNew: true });
  if (!saved.modified) throw new StudioError(409, 'Créneau déjà pris. Actualise le studio.');
  const check = await store.getWithMetadata(key, { type:'json' });
  if (!check?.etag || check.data?.slot !== slot || check.data.message?.nonce !== nonce ||
      check.data.message.file?.data !== file.data || check.data.message.embed?.description !== embed.description) {
    throw new StudioError(503, 'Relecture impossible. Vérifie la programmation avant de réessayer.');
  }
  return { ok:true, slot, planned:summary };
}

async function dispatch(store, { now = Date.now(), env = process.env, fetchImpl } = {}) {
  if (!due(now)) return;
  const entry = await store.getWithMetadata(key, { type:'json' });
  const job = entry?.data;
  if (!entry?.etag || job?.slot !== slot || !['pending','sending'].includes(job.summary?.state)) return;
  const { message, summary, target } = job;
  if (target.guildId !== env.DISCORD_GUILD_ID || target.appId !== env.DISCORD_APPLICATION_ID ||
      message.channelId !== summary.channelId || message.nonce !== summary.nonce ||
      message.action !== 'publish' || message.everyone !== (summary.everyone === true) || message.userIds.length !== 0) {
    throw new Error('La destination de l’annonce ne correspond plus.');
  }
  // Une seule prise par minute. Si Discord a reçu le POST mais que la réponse
  // a été perdue, enforce_nonce conserve le même identifiant lors de la reprise.
  const minute = Math.floor((now - at) / 60000);
  if (job.minute >= minute) return;
  const claim = await store.setJSON(key, { ...job, minute, summary:{ ...summary, state:'sending' } },
    { onlyIfMatch: entry.etag });
  if (!claim.modified) return;
  const result = await run(message, { env, fetchImpl });
  // Ne garder que le reçu après l'envoi.
  await store.setJSON(key, { summary:{ ...summary, state:'sent', url:result.url } });
  return result;
}

module.exports = { at, due, open, manage, dispatch };
