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

// Each scheduled minute covers five evenly spaced sweeps. Claim the rooms
// together and acknowledge unchanged cursors in one query. A Discord
// throttle stops the queue, including subsequent sweeps of this invocation.
const interval = 12_000;
async function collect(dossiers) {
  const guildId = process.env.DISCORD_GUILD_ID;
  const claims = await dossiers.claimChannels(20);
  if (!claims.length) return dossiers.dueSoon();
  const lease = claims[0].lease;
  const idle = [];
  let stopped = false;
  try {
    const players = await require('../db').companion.readStore('players', []);
    const bindings = await dossiers.bindings(players);
    if (!bindings.length) {
      await dossiers.failChannel(claims[0], 'Aucun personnage lié. Lecture en pause.');
      return false;
    }
    const until = Date.now() + interval - 1000;
    async function readNext() {
      while (!stopped && Date.now() < until) {
        const claim = claims.shift();
        if (!claim) return;
        try {
          const batch = await collector.readBatch({guildId, channelId:claim.channelId,
            cursor:claim.cursor, bindings, trial:claim.trial, skipUnchanged:true});
          if (batch.cursor === claim.cursor && !batch.messages.length) {
            idle.push(claim.channelId);
            continue;
          }
          const effects = playerEffects(batch.messages, bindings, players);
          await dossiers.ingest(claim, batch, effects, bindings);
        } catch (error) {
          if (error.status === 401 || error.status === 429) stopped = true;
          await dossiers.failChannel(claim, error.panelMessage || 'Lecture interrompue. Reprise au prochain passage.', error.retryAfter);
        }
      }
    }
    const results = await Promise.allSettled(Array.from({length:Math.min(claims.length,4)}, readNext));
    const failed = results.find(r => r.status === 'rejected');
    if (failed) throw failed.reason;
    return !stopped;
  } finally {
    await dossiers.finishClaims(lease, idle);
  }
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
  // Slow model calls must not hold up the next collection or a player's
  // explicit physical status. Never run two scene loops in this worker.
  let preparing;
  function prepare() {
    if (!aiConfigured() || preparing) return;
    preparing = store.syncScenes()
      .catch(() => console.error('Préparation des scènes interrompue. Vérifie la file du panel MJ.'))
      .finally(() => { preparing = null; });
  }
  async function sweep() {
    prepare();
    if (active) {
      for (let n = 1; n < 5; n++) {
        const due = start + n * interval;
        if (Date.now() >= start + 55_000) break;
        await wait(Math.min(interval, Math.max(0, due - Date.now())));
        const again = await collect(dossiers);
        prepare();
        if (!again) break;
      }
    }
    await Promise.all([preparing, resonate(dossiers.resonance)]);
  }
  await Promise.all([classify(dossiers), sweep()]);
  if (active) {
    try {
      await store.syncRecognitions();
    } catch {
      console.error('Résonance du Serment indisponible. Reprise à la prochaine collecte.');
    }
  }
}

module.exports = { dispatch, handle, validJob };
