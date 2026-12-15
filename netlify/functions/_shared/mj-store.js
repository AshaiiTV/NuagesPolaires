'use strict';

const { createHmac, timingSafeEqual } = require('node:crypto');
const { companion } = require('../db');
const discord = require('./mj-discord');
const ai = require('./mj-ai');
const { createMemoryStore, prepareMemory, approvedMemories } = require('./mj-memory');
const outdatedMessage = 'Une autre réponse a déjà été publiée ou reste à vérifier dans ce salon. Vérifie Discord avant de relancer /mj.';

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
    updatedAt: row.updated_at, messageId: row.message_id, error: row.error, outdated: Boolean(row.outdated)
  };
  if (row.draft_text != null) {
    result.text = row.draft_text;
    result.sources = row.sources;
    result.instruction = row.instruction;
  }
  return result;
}

function createStore({
  sql = companion.sql, readPlayers = () => companion.readStore('players', []),
  readScene = discord.readScene, sendApproved = discord.sendApproved,
  generateDraft = ai.generateDraft, extractMemories = ai.extractMemories, dispatch = startWorker,
  guild = () => process.env.DISCORD_GUILD_ID || ''
} = {}) {
  let schemaReady;
  const memory = createMemoryStore({ sql, guild, readPlayers, problem });

  async function memories(body) {
    if (guild()) await ensureSchema();
    return memory.manage(body);
  }

  async function detail(row) {
    const draft = present(row);
    draft.sources = await memory.resolve(draft.sources);
    return draft;
  }

  async function createSchema() {
    // On cold starts avoid taking DDL locks during another MJ's publication.
    const [existing] = await sql`SELECT 1 FROM pg_attribute
      WHERE attrelid = to_regclass('np_mj_drafts') AND attname = 'memory_plan' AND NOT attisdropped
        AND to_regclass('np_mj_one_sender') IS NOT NULL AND to_regclass('np_mj_sent_history') IS NOT NULL
        AND to_regclass('np_mj_memory_recency') IS NOT NULL AND to_regclass('np_mj_memory_search') IS NOT NULL`;
    if (existing) return;
    await sql`
      CREATE TABLE IF NOT EXISTS np_mj_drafts (
        id TEXT PRIMARY KEY, guild_id TEXT NOT NULL, channel_id TEXT NOT NULL,
        channel_name TEXT NOT NULL, requested_by TEXT NOT NULL, instruction TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'queued', revision INTEGER NOT NULL DEFAULT 1,
        draft_text TEXT NOT NULL DEFAULT '', sources JSONB NOT NULL DEFAULT '[]'::jsonb, memory_plan JSONB,
        reviewed_by TEXT, message_id TEXT, error TEXT, dispatch_after TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`;
    // Two different drafts have independent revisions. Only one of them can
    // claim a Discord channel, across all concurrent Netlify instances.
    await sql`CREATE UNIQUE INDEX IF NOT EXISTS np_mj_one_sender
      ON np_mj_drafts (guild_id, channel_id) WHERE status = 'sending'`;
    await sql`CREATE INDEX IF NOT EXISTS np_mj_sent_history
      ON np_mj_drafts (guild_id, channel_id, (message_id::numeric) DESC) WHERE status = 'sent'`;
    await memory.ensureSchema();
  }

  function ensureSchema() {
    if (!schemaReady) {
      schemaReady = createSchema().catch(err => { schemaReady = undefined; throw err; });
    }
    return schemaReady;
  }

  async function kick(id) {
    // A replay, a double click or another reviewer's poll can all wake a job.
    // Throttle dispatch independently of the worker's atomic generation claim.
    const rows = await sql`UPDATE np_mj_drafts SET dispatch_after = now() + interval '30 seconds'
      WHERE id = ${id} AND guild_id = ${guild()} AND status = 'queued'
      AND (dispatch_after IS NULL OR dispatch_after <= now()) RETURNING revision`;
    if (rows.length) {
      try { await dispatch(id); }
      catch {
        await sql`UPDATE np_mj_drafts SET error = 'Le service de génération tarde à répondre. Nouvelle tentative automatique dans 30 secondes.'
          WHERE id = ${id} AND status = 'queued' AND revision = ${rows[0].revision}`;
      }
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
      AND status IN ('queued', 'generating', 'sending') AND updated_at < now() - interval '3 minutes'`;
  }

  async function readDrafts(id = null, detail = false) {
    return sql`SELECT d.id, d.guild_id, d.channel_id, d.channel_name, d.status, d.revision,
        d.created_at, d.updated_at, d.message_id, d.error, d.dispatch_after <= now() OR d.dispatch_after IS NULL AS due,
        CASE WHEN ${detail} THEN d.draft_text END AS draft_text,
        CASE WHEN ${detail} THEN d.sources END AS sources,
        CASE WHEN ${detail} THEN d.instruction END AS instruction,
        d.status IN ('ready', 'failed') AND EXISTS (
          SELECT 1 FROM np_mj_drafts published WHERE published.guild_id = d.guild_id
            AND published.channel_id = d.channel_id AND (
              (published.status = 'sent' AND published.message_id::numeric >= d.id::numeric)
              OR (published.status = 'uncertain' AND published.updated_at >= d.created_at)
            )
        ) AS outdated
      FROM np_mj_drafts d WHERE d.guild_id = ${guild()} AND (${id}::text IS NULL OR d.id = ${id})
      ORDER BY d.status IN ('sent', 'archived'), d.created_at DESC, d.id DESC LIMIT 100`;
  }

  async function get(id) {
    await ensureSchema();
    await recover(id);
    const [row] = await readDrafts(id, true);
    if (!row) throw problem(404, 'Brouillon introuvable.');
    if (row.status === 'queued' && row.due) await kick(id);
    return detail(row);
  }

  async function list() {
    if (!guild()) return [];
    await ensureSchema();
    await recover(null);
    const rows = await readDrafts();
    const waiting = rows.filter(row => row.status === 'queued' && row.due).slice(0, 3);
    await Promise.all(waiting.map(row => kick(row.id)));
    return rows.map(present);
  }

  async function lastPublished(row) {
    // An uncertain POST also fences drafts already open at that point. A new
    // command launched after checking Discord remains possible in this channel.
    const [previous] = await sql`SELECT id, message_id, draft_text, status FROM np_mj_drafts
      WHERE guild_id = ${row.guild_id} AND channel_id = ${row.channel_id} AND (
        (status = 'sent' AND message_id IS NOT NULL) OR
        (status = 'uncertain' AND updated_at >= (SELECT created_at FROM np_mj_drafts WHERE id = ${row.id}))
      ) ORDER BY message_id::numeric DESC NULLS FIRST LIMIT 1`;
    if (previous && (previous.status === 'uncertain' || BigInt(previous.message_id) >= BigInt(row.id))) {
      throw problem(409, outdatedMessage);
    }
    return previous;
  }

  async function generate(id) {
    await ensureSchema();
    const [job] = await sql`UPDATE np_mj_drafts SET status = 'generating', error = NULL, revision = revision + 1,
      updated_at = now() WHERE id = ${id} AND guild_id = ${guild()} AND status = 'queued' RETURNING *`;
    if (!job) return;
    try {
      const previous = await lastPublished(job);
      const messages = await readScene({
        guildId: job.guild_id, channelId: job.channel_id, before: id, after: previous?.id
      });
      if (!messages.length) throw problem(422, 'Aucun nouveau message de RP lisible dans ce salon. Vérifie le salon et les permissions du bot.');
      const result = await generateDraft({
        messages, players: await readPlayers(), instruction: job.instruction, previous: previous?.draft_text || '',
        readMemories: memory.recall
      });
      const sources = result.sources.map(source => source.kind === 'memory'
        ? {kind: 'memory', id: source.id, playerId: source.playerId, label: source.label, revision: source.revision}
        : source);
      await sql`UPDATE np_mj_drafts SET status = 'ready', draft_text = ${result.text},
        sources = ${JSON.stringify(sources)}::jsonb, memory_plan = ${JSON.stringify(prepareMemory(result))}::jsonb,
        revision = revision + 1, updated_at = now()
        WHERE id = ${id} AND status = 'generating' AND revision = ${job.revision}`;
    } catch (err) {
      const message = (err.panelStatus ? err.message : err.panelMessage) ||
        'Génération impossible. Vérifie la configuration Discord et OpenAI, puis relance le brouillon.';
      await sql`UPDATE np_mj_drafts SET status = 'failed', error = ${message},
        revision = revision + 1, updated_at = now() WHERE id = ${id}
        AND status = 'generating' AND revision = ${job.revision}`;
    }
  }

  async function memoriesForPublication(row) {
    if (!row.sources.some(s => s.kind === 'message' && s.playerId)) return [];
    try {
      // Resolve corrections and deletions again, even if the draft has been open for hours.
      const [sources, players] = await Promise.all([memory.resolve(row.sources), readPlayers()]);
      const text = row.draft_text;
      const memories = await extractMemories({ text, sources, players });
      return approvedMemories({ ...row, memory_plan: prepareMemory({ text, memories }) });
    } catch {
      // A failed extraction must not block an approved message. Legacy suggestions
      // are bound to their original text. Edits can use only a verbatim excerpt.
      console.warn('Panel MJ : extraction des souvenirs indisponible, vérification locale.');
      return approvedMemories(row);
    }
  }

  async function review({ action, id, revision, text }, reviewer) {
    await ensureSchema();
    if (!Number.isSafeInteger(revision) || revision < 1) throw problem(400, 'Version du brouillon requise.');
    const conflict = () => problem(409, 'Ce brouillon a changé. Actualise-le avant de continuer.');
    if (!['save', 'archive', 'retry', 'publish'].includes(action)) throw problem(400, 'Action inconnue.');
    const needsText = action === 'save' || action === 'publish' || (action === 'archive' && text !== undefined);
    if (needsText && (typeof text !== 'string' || !text.trim() || text.length > 2000)) {
      throw problem(400, 'La réponse doit contenir entre 1 et 2 000 caractères.');
    }
    if (action === 'archive') {
      const [row] = await sql`UPDATE np_mj_drafts SET status = 'archived', memory_plan = NULL, reviewed_by = ${reviewer},
        draft_text = CASE WHEN status = 'ready' THEN COALESCE(${text ?? null}, draft_text) ELSE draft_text END,
        revision = revision + 1, updated_at = now(), error = NULL WHERE id = ${id} AND guild_id = ${guild()}
        AND revision = ${revision} AND status IN ('ready', 'failed') RETURNING *`;
      if (!row) throw conflict();
      return detail(row);
    }
    if (action === 'retry' || action === 'publish') {
      await recover(null);
      const [current] = await readDrafts(id);
      if (current?.outdated) throw problem(409, outdatedMessage);
    }
    if (action === 'retry') {
      const [row] = await sql`UPDATE np_mj_drafts SET status = 'queued', revision = revision + 1,
        updated_at = now(), error = NULL, dispatch_after = NULL WHERE id = ${id} AND guild_id = ${guild()}
        AND status = 'failed' AND revision = ${revision} RETURNING *`;
      if (!row) throw conflict();
      await kick(id);
      return present(row);
    }
    const publishing = action === 'publish';
    let row;
    try {
      [row] = await sql`UPDATE np_mj_drafts SET draft_text = ${text}, reviewed_by = ${reviewer},
        status = ${publishing ? 'sending' : 'ready'}, updated_at = now(), error = NULL, revision = revision + 1
        WHERE id = ${id} AND guild_id = ${guild()} AND status = 'ready' AND revision = ${revision} RETURNING *`;
    } catch (err) {
      if (publishing && err.code === '23505') {
        throw problem(409, 'Un autre MJ envoie déjà une réponse dans ce salon. Actualise la scène avant de poursuivre.');
      }
      throw err;
    }
    if (!row) throw conflict();
    if (!publishing) return get(id);

    // A previous sender can have finished between the first read and our
    // exclusive claim. Recheck against a fresh snapshot before any Discord POST.
    let entries;
    try {
      await lastPublished(row);
      entries = await memoriesForPublication(row);
    }
    catch (err) {
      await sql`UPDATE np_mj_drafts SET status = 'ready', revision = revision + 1, updated_at = now()
        WHERE id = ${id} AND status = 'sending' AND revision = ${row.revision}`;
      throw err;
    }

    let sent;
    try {
      sent = await sendApproved({ id, guildId: row.guild_id, channelId: row.channel_id, content: row.draft_text });
    } catch (err) {
      const status = err.definitelyNotSent === true ? 'ready' : 'uncertain';
      const error = status === 'ready' ? err.panelMessage || 'Discord a refusé le message. Vérifie les permissions du bot avant de réessayer.'
        : 'Envoi à vérifier dans le salon Discord. Le message a peut-être déjà été publié.';
      const [failed] = await sql`UPDATE np_mj_drafts SET status = ${status}, error = ${error},
        revision = revision + 1, updated_at = now() WHERE id = ${id} AND status = 'sending'
        AND revision = ${row.revision} RETURNING *`;
      if (!failed) throw conflict();
      return detail(failed);
    }
    const final = await memory.confirm(row, sent.id, entries);
    if (!final) throw conflict();
    return detail(final);
  }

  return { enqueue, generate, list, get, review, memories };
}

module.exports = { ...createStore(), createStore, validJob, signedJob, problem };
