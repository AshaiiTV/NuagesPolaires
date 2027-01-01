'use strict';

const { createHmac, timingSafeEqual } = require('node:crypto');
const { isSnowflake } = require('./mj-discord');
const collector = require('./mj-collector');
const { aiConfigured } = require('./mj-ai');
const { analyseDecisions } = require('./mj-resonance');
const { playerEffects } = require('./mj-effects');

function configured() {
  return Boolean(isSnowflake(process.env.DISCORD_GUILD_ID) && process.env.DISCORD_BOT_TOKEN?.trim() &&
    process.env.NP_JWT_SECRET?.length >= 32 && process.env.NP_SITE_URL);
}

// No channel, identity, cursor or content can be supplied by a caller.
function sign(timestamp) {
  return createHmac('sha256', process.env.NP_JWT_SECRET)
    .update('np-mj-dossiers-v1/' + process.env.DISCORD_GUILD_ID + '/' + timestamp).digest('hex');
}

async function dispatch() {
  if (!configured()) return;
  const timestamp = Date.now();
  const url = new URL('/.netlify/functions/mj-collect-background', process.env.NP_SITE_URL);
  const result = await fetch(url, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(6000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ timestamp, signature: sign(timestamp) })
  });
  if (result.status !== 202) throw new Error('Démarrage du suivi indisponible.');
}

function validJob(job) {
  if (!configured() || !Number.isSafeInteger(job?.timestamp) || Math.abs(Date.now() - job.timestamp) > 90_000 ||
      typeof job.signature !== 'string' || !/^[a-f0-9]{64}$/.test(job.signature)) return false;
  return timingSafeEqual(Buffer.from(job.signature, 'hex'), Buffer.from(sign(job.timestamp), 'hex'));
}

async function collect(dossiers) {
  const guildId = process.env.DISCORD_GUILD_ID;
  const start = Date.now();
  let active = false;
  let players;
  // Sequential requests and expiring leases keep each pass bounded, including
  // when a slow channel or an unavailable model overlaps another invocation.
  for (let i = 0; i < 10 && Date.now() - start < 55_000; i++) {
    const claim = await dossiers.claimChannel();
    if (!claim) break;
    try {
      const bindings = await dossiers.bindings();
      if (!bindings.length) {
        await dossiers.failChannel(claim, 'Aucun personnage lié. Lecture en pause.');
        break;
      }
      active = true;
      const batch = await collector.readBatch({ guildId, channelId: claim.channelId, cursor: claim.cursor, bindings });
      if (batch.messages.length) players ??= await require('../db').companion.readStore('players', []);
      const effects = batch.messages.length ? playerEffects(batch.messages, bindings, players) : [];
      await dossiers.ingest(claim, batch, effects, bindings);
    } catch (error) {
      await dossiers.failChannel(claim, error.panelMessage || 'Lecture interrompue. Reprise au prochain passage.', error.retryAfter);
      if (error.status === 429 || error.status === 401) break;
    }
  }
  return active;
}

async function classify(dossiers) {
  if (!aiConfigured()) return;
  const start = Date.now();
  for (let i = 0; i < 3 && Date.now() - start < 95_000; i++) {
    const claim = await dossiers.claimAnalysis();
    if (!claim) break;
    try {
      const observations = await collector.analyseBatch(claim.messages);
      await dossiers.finishAnalysis(claim, observations);
    } catch {
      await dossiers.finishAnalysis(claim, null);
      break;
    }
  }
}

// Never post to Discord. This worker only records choices and prepares
// private recognition drafts for subsequent review by a human MJ.
async function resonate(resonance) {
  if (!aiConfigured()) return;
  const start = Date.now();
  for (let i = 0; i < 3 && Date.now() - start < 95_000; i++) {
    const claim = await resonance.claim();
    if (!claim) break;
    try {
      const decisions = await analyseDecisions(claim.messages, { player: claim.player });
      await resonance.finish(claim, decisions);
    } catch {
      await resonance.finish(claim, null);
      break;
    }
  }
}

async function handle(request, wait = ms => new Promise(resolve => setTimeout(resolve, ms))) {
  if (request.method !== 'POST' || Number(request.headers.get('content-length')) > 1024) return;
  const job = await request.json().catch(() => null);
  if (!validJob(job)) return;
  const store = require('./mj-store');
  const dossiers = store.dossiers;
  const start = Date.now();
  const active = await collect(dossiers);
  // Don't hold a worker open for an empty configuration. New status changes
  // are committed on ingest, independently of slow or unavailable AI tagging.
  const secondRead = async () => {
    if (!active || Date.now() - start >= 45_000) return;
    await wait(Math.max(0, 30_000 - (Date.now() - start)));
    await collect(dossiers);
  };
  // Give the second collection a chance to join fragments of the same
  // decision before scoring. No waiting for an inactive configuration.
  await Promise.all([classify(dossiers), secondRead().then(async () => {
    const prepare = async () => {
      if (!aiConfigured()) return;
      try { await store.syncScenes(); }
      catch { console.error('Préparation des scènes interrompue. Vérifie la file du panel MJ.'); }
    };
    await Promise.all([resonate(dossiers.resonance), prepare()]);
  })]);
  if (active) {
    try {
      await store.syncRecognitions();
    } catch {
      console.error('Résonance du Serment indisponible. Reprise à la prochaine collecte.');
    }
  }
}

module.exports = { dispatch, handle, validJob };
