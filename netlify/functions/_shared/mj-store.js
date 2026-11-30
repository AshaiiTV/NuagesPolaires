'use strict';

const { createHmac, timingSafeEqual } = require('node:crypto');
const { companion } = require('../db');
const discord = require('./mj-discord');
const ai = require('./mj-ai');

function problem(status, message) {
  return Object.assign(new Error(message), { panelStatus: status });
}

function signedJob(id, timestamp) {
  const secret = process.env.NP_JWT_SECRET;
  if (!secret || secret.length < 32) throw problem(503, 'Clé de session indisponible.');
  return createHmac('sha256', secret).update('np-mj-generation-v1/' + id + '/' + timestamp).digest('hex');
}

function validJob({ id, timestamp, signature }) {
  if (!/^\d{17,20}$/.test(id) || !Number.isSafeInteger(timestamp) ||
      Math.abs(Date.now() - timestamp) > 5 * 60_000 || !/^[a-f0-9]{64}$/.test(signature)) return false;
  return timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(signedJob(id, timestamp), 'hex'));
}

async function startWorker(id) {
  const timestamp = Date.now();
  const url = new URL('/.netlify/functions/mj-generate-background', process.env.NP_SITE_URL);
  const result = await fetch(url, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(6000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, timestamp, signature: signedJob(id, timestamp) })
  });
  if (result.status !== 202) throw new Error('Worker unavailable');
}

function present(row) {
  const result = {
    id: row.id, guildId: row.guild_id, channelId: row.channel_id, channelName: row.channel_name,
    status: row.status, revision: row.revision, createdAt: row.created_at,
    updatedAt: row.updated_at, messageId: row.message_id, error: row.error
  };
  if (Object.hasOwn(row, 'draft_text')) {
    result.text = row.draft_text;
    result.sources = row.sources;
    result.instruction = row.instruction;
  }
  return result;
}

function createStore({
  sql = companion.sql, readPlayers = () => companion.readStore('players', []),
  readScene = discord.readScene, sendApproved = discord.sendApproved,
  generateDraft = ai.generateDraft, dispatch = startWorker,
  guild = () => process.env.DISCORD_GUILD_ID || ''
} = {}) {
  let schemaReady;
  function ensureSchema() {
    if (!schemaReady) {
      schemaReady = sql`
        CREATE TABLE IF NOT EXISTS np_mj_drafts (
          id TEXT PRIMARY KEY, guild_id TEXT NOT NULL, channel_id TEXT NOT NULL,
          channel_name TEXT NOT NULL, requested_by TEXT NOT NULL, instruction TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL DEFAULT 'queued', revision INTEGER NOT NULL DEFAULT 1,
          draft_text TEXT NOT NULL DEFAULT '', sources JSONB NOT NULL DEFAULT '[]'::jsonb,
          reviewed_by TEXT, message_id TEXT, error TEXT, dispatch_after TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )`.catch(err => { schemaReady = undefined; throw err; });
    }
    return schemaReady;
  }

  async function kick(id) {
    // A replay, a double click or another reviewer's poll can all wake a job.
    // Throttle dispatch independently of the worker's atomic generation claim.
    const rows = await sql`UPDATE np_mj_drafts SET dispatch_after = now() + interval '30 seconds'
      WHERE id = ${id} AND guild_id = ${guild()} AND status = 'queued'
      AND (dispatch_after IS NULL OR dispatch_after <= now()) RETURNING id`;
    if (rows.length) {
      try { await dispatch(id); }
      catch { /* The durable request can be awakened by the next panel visit. */ }
    }
  }

  async function enqueue({ id, guildId, channelId, channelName, requestedBy, instruction }) {
    if (!guild() || guildId !== guild()) throw problem(403, 'Serveur Discord non autorisé.');
    await ensureSchema();
    await sql`INSERT INTO np_mj_drafts (id, guild_id, channel_id, channel_name, requested_by, instruction)
      VALUES (${id}, ${guildId}, ${channelId}, ${channelName || ''}, ${requestedBy}, ${instruction || ''})
      ON CONFLICT (id) DO NOTHING`;
    await kick(id);
  }

  async function recover(id) {
    // After a process interruption, generation may be requested again by staff.
    // An ambiguous Discord delivery always needs to be checked in the channel.
    await sql`UPDATE np_mj_drafts SET
      status = CASE WHEN status = 'sending' THEN 'uncertain' ELSE 'failed' END,
      error = CASE WHEN status = 'sending'
        THEN 'Envoi à vérifier dans le salon Discord.'
        ELSE 'La génération a été interrompue. Tu peux la relancer.' END,
      revision = revision + 1, updated_at = now()
      WHERE guild_id = ${guild()} AND (${id}::text IS NULL OR id = ${id})
      AND status IN ('generating', 'sending') AND updated_at < now() - interval '3 minutes'`;
  }

  async function get(id) {
    await ensureSchema();
    await recover(id);
    const [row] = await sql`SELECT * FROM np_mj_drafts WHERE id = ${id} AND guild_id = ${guild()}`;
    if (!row) throw problem(404, 'Brouillon introuvable.');
    if (row.status === 'queued') await kick(id);
    return present(row);
  }

  async function list() {
    if (!guild()) return [];
    await ensureSchema();
    await recover(null);
    const rows = await sql`SELECT id, guild_id, channel_id, channel_name, status, revision,
      created_at, updated_at, message_id, error FROM np_mj_drafts WHERE guild_id = ${guild()}
      ORDER BY created_at DESC, id DESC LIMIT 100`;
    const waiting = rows.filter(row => row.status === 'queued').slice(0, 3);
    await Promise.all(waiting.map(row => kick(row.id)));
    return rows.map(present);
  }

  async function generate(id) {
    await ensureSchema();
    const [job] = await sql`UPDATE np_mj_drafts SET status = 'generating', revision = revision + 1,
      updated_at = now() WHERE id = ${id} AND guild_id = ${guild()} AND status = 'queued' RETURNING *`;
    if (!job) return;
    try {
      const [previous] = await sql`SELECT id, draft_text FROM np_mj_drafts WHERE guild_id = ${job.guild_id}
        AND channel_id = ${job.channel_id} AND status = 'sent' AND message_id::numeric < ${id}::numeric
        ORDER BY message_id::numeric DESC LIMIT 1`;
      const messages = await readScene({
        guildId: job.guild_id, channelId: job.channel_id, before: id, after: previous?.id
      });
      if (!messages.length) throw problem(422, 'Aucun nouveau message de RP lisible dans ce salon. Vérifie le salon et les permissions du bot.');
      const result = await generateDraft({
        messages, players: await readPlayers(), instruction: job.instruction, previous: previous?.draft_text || ''
      });
      await sql`UPDATE np_mj_drafts SET status = 'ready', draft_text = ${result.text},
        sources = ${JSON.stringify(result.sources)}::jsonb, revision = revision + 1, updated_at = now()
        WHERE id = ${id} AND status = 'generating' AND revision = ${job.revision}`;
    } catch (err) {
      const message = (err.panelStatus ? err.message : err.panelMessage) ||
        'Génération impossible. Vérifie la configuration Discord et OpenAI, puis relance le brouillon.';
      await sql`UPDATE np_mj_drafts SET status = 'failed', error = ${message},
        revision = revision + 1, updated_at = now() WHERE id = ${id}
        AND status = 'generating' AND revision = ${job.revision}`;
    }
  }

  async function review({ action, id, revision, text }, reviewer) {
    await ensureSchema();
    if (!Number.isSafeInteger(revision) || revision < 1) throw problem(400, 'Version du brouillon requise.');
    const conflict = () => problem(409, 'Ce brouillon a changé. Actualise-le avant de continuer.');
    if (action === 'retry') {
      const [row] = await sql`UPDATE np_mj_drafts SET status = 'queued', revision = revision + 1,
        updated_at = now(), error = NULL, dispatch_after = NULL WHERE id = ${id} AND guild_id = ${guild()}
        AND status = 'failed' AND revision = ${revision} RETURNING *`;
      if (!row) throw conflict();
      await kick(id);
      return present(row);
    }
    if (!['save', 'publish'].includes(action)) throw problem(400, 'Action inconnue.');
    if (typeof text !== 'string' || !text.trim() || text.length > 2000) throw problem(400, 'La réponse doit contenir entre 1 et 2 000 caractères.');
    const publishing = action === 'publish';
    const [row] = await sql`UPDATE np_mj_drafts SET draft_text = ${text}, reviewed_by = ${reviewer},
      status = ${publishing ? 'sending' : 'ready'}, updated_at = now(), error = NULL, revision = revision + 1
      WHERE id = ${id} AND guild_id = ${guild()} AND status = 'ready' AND revision = ${revision} RETURNING *`;
    if (!row) throw conflict();
    if (!publishing) return present(row);

    let status, error = null, messageId = null;
    try {
      const sent = await sendApproved({ id, guildId: row.guild_id, channelId: row.channel_id, content: row.draft_text });
      messageId = sent.id;
      status = 'sent';
    } catch (err) {
      status = err.definitelyNotSent === true ? 'ready' : 'uncertain';
      error = status === 'ready' ? 'Discord a refusé le message. Vérifie les permissions du bot avant de réessayer.'
        : 'Envoi à vérifier dans le salon Discord. Le message a peut-être déjà été publié.';
    }
    const [final] = await sql`UPDATE np_mj_drafts SET status = ${status}, error = ${error}, message_id = ${messageId},
      revision = revision + 1, updated_at = now() WHERE id = ${id} AND status = 'sending'
      AND revision = ${row.revision} RETURNING *`;
    if (!final) throw conflict();
    return present(final);
  }

  return { enqueue, generate, list, get, review };
}

module.exports = { ...createStore(), createStore, validJob, signedJob, problem };
