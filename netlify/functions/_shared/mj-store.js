'use strict';

const { createHmac, timingSafeEqual } = require('node:crypto');
const { companion } = require('../db');
const discord = require('./mj-discord');
const ai = require('./mj-ai');
const groups = require('./mj-groups');
const { publishedEffects } = require('./mj-effects');
const { labels: statusLabels } = require('./mj-status-store');
const { createMemoryStore, prepareMemory, approvedMemories } = require('./mj-memory');
const { createDossierStore } = require('./mj-dossiers');
const { createRecognitions } = require('./mj-recognitions');
const { createScenes, expired } = require('./mj-scenes');
const { createWorldStore, createWorldSchema, digest, stale: stalePlace } = require('./mj-world');
const { createWorldReview, worldInput } = require('./mj-world-review');
const { createGameReview } = require('./mj-game-review');
const {createAutonomySchema,createAutonomy,suitable} = require('./mj-autonomy');
const {discoveryPlan} = require('./mj-atlas');
const { createNpcStore, createNpcSchema } = require('./mj-npcs');
const { createNpcScenes } = require('./mj-npc-scenes');
const { createNpcReview } = require('./mj-npc-review');
const outdatedMessage = 'Une autre réponse a déjà été publiée ou reste à vérifier pour cette scène. Vérifie Discord avant de relancer /mj.';
const changedLink = 'La liaison d’un personnage a changé. Vérifie les participants et relance /mj.';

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

function actorLinks(row) {
  const links = new Set(Object.keys(row.scene || {}).sort().map(key => row.scene[key].binding).filter(Boolean));
  for (const s of row.sources || []) {
    if (s.kind === 'message' && s.bindingId) links.add(s.bindingId);
  }
  return links;
}

function present(row) {
  const result = {
    id: row.id, guildId: row.guild_id, channelId: row.channel_id, channelName: row.channel_name,
    status: row.status, revision: row.revision, createdAt: row.created_at,
    updatedAt: row.updated_at, messageId: row.message_id, error: row.error, outdated: Boolean(row.outdated)
  };
  if (Object.keys(row.scene || {}).length) result.group = groups.groupLabels(row.scene);
  if (row.world) {
    result.world = row.world;
    if (row.world.stale) result.outdated = true;
  }
  if (row.automatic) {
    const { ids, lastAt, participants, reason } = row.automatic;
    result.automatic = { messageCount: ids.length, lastAt, participants, ...(reason ? { reason } : {}) };
    if (row.reviewed_by==='np:autonomous' && row.status==='sent') result.automatic.autonomous=true;
  }
  if (row.recognition) {
    const { playerId, displayName, kind, title, from, style } = row.recognition;
    result.recognition = { playerId, displayName, kind, title, from, style };
    if (row.reviewed_by==='np:autonomous' && row.status==='sent') result.recognition.autonomous=true;
  }
  if (row.draft_text != null) {
    if (row.status === 'ready' && actorLinks(row).size) result.hasLinkedActors = true;
    result.text = row.draft_text;
    result.sources = row.sources.map(source => {
      if (source.kind !== 'message') return source;
      const { bindingId, ...visible } = source;
      return visible;
    });
    result.instruction = row.instruction;
  }
  return result;
}

function createStore({
  sql = companion.sql, readPlayers = () => companion.readStore('players', []),
  readScene = discord.readScene, sendApproved = discord.sendApproved,
  readBatch = require('./mj-collector').readBatch,
  generateDraft = ai.generateDraft, extractMemories = ai.extractMemories, previewWorld = ai.previewWorld, dispatch = startWorker,
  guild = () => process.env.DISCORD_GUILD_ID || ''
} = {}) {
  let schemaReady;
  const dossiers = createDossierStore({ sql, guild, readPlayers, problem });
  const memory = createMemoryStore({ sql, guild, readPlayers, problem, dossiers });
  const recognitions = createRecognitions({ sql, guild, readPlayers, dossiers, ensureSchema, problem, review });
  const scenes = createScenes({ sql, guild, dossiers, ensureSchema, generate, problem, readBatch });
  const world = createWorldStore({ sql, guild, readPlayers, problem, ensureSchema });
  const registry = createNpcStore({sql,guild,problem,ensureSchema,readPlayers});
  const actors = createNpcScenes({sql,guild,registry,problem});
  const npcReview = createNpcReview({sql,guild,problem,registry,actors,dossiers});
  const consequences = createWorldReview({ sql, guild, world, problem, previewWorld, actors, npcReview });
  const gameReview = createGameReview(sql,problem);
  const autonomy = createAutonomy({sql,guild,problem,ensureSchema});

  async function memories(body) {
    if (guild()) await ensureSchema();
    return memory.manage(body);
  }

  async function resonance(body) {
    const ledger = dossiers.resonance;
    const state = body.action === 'resonance'
      ? await ledger.get(body.playerId)
      : await ledger.exclude(body.playerId, body.eventId, body.excluded);
    if (state.decision && guild()) {
      await ensureSchema();
      const [draft] = await sql`SELECT d.id FROM np_mj_drafts d
        JOIN np_mj_bindings b ON b.guild_id=d.guild_id AND b.player_id=${body.playerId}
          AND b.binding_id::text=d.recognition->>'bindingId'
        JOIN np_mj_channels c ON c.guild_id=d.guild_id AND c.channel_id=d.channel_id
          AND c.active AND c.watch_id::text=d.recognition->>'watchId'
        WHERE d.guild_id=${guild()} AND d.recognition->>'playerId'=b.player_id
          AND d.recognition->>'name'=${state.decision.name} AND d.status='ready'
          AND d.channel_id=${state.latestChannelId}
        ORDER BY d.created_at DESC LIMIT 1`;
      if (draft) state.draftId = draft.id;
    }
    return state;
  }

  async function detail(row) {
    if (row.world_context && !row.world) {
      await world.attach([row],true);
      await actors.attach([row],true);
    }
    const draft = present(row);
    draft.sources = await memory.resolve(draft.sources, row.channel_id);
    return draft;
  }

  async function createSchema() {
    await dossiers.ensureSchema();
    // On cold starts avoid taking DDL locks during another MJ's publication.
    const [existing] = await sql`SELECT 1 FROM pg_attribute
      WHERE attrelid = to_regclass('np_mj_drafts') AND attname = 'memory_plan' AND NOT attisdropped
        AND 5 = (SELECT count(*) FROM pg_attribute WHERE attrelid = to_regclass('np_mj_drafts')
          AND attname IN ('scene','recognition','automatic','world_context','world_preview') AND NOT attisdropped)
        AND to_regclass('np_mj_world_history') IS NOT NULL
        AND to_regclass('np_mj_autonomy') IS NOT NULL AND to_regclass('np_mj_reward_claims') IS NOT NULL
        AND to_regclass('np_mj_one_sender') IS NOT NULL AND to_regclass('np_mj_sent_history') IS NOT NULL
        AND to_regclass('np_mj_recognition_scan') IS NOT NULL
        AND to_regclass('np_mj_memory_recency') IS NOT NULL AND to_regclass('np_mj_memory_search') IS NOT NULL`;
    if (existing) {
      const [ready]=await sql`SELECT 1 WHERE to_regclass('np_mj_npc_history') IS NOT NULL`;
      if (!ready) await createNpcSchema(sql);
      return;
    }
    await sql`
      CREATE TABLE IF NOT EXISTS np_mj_drafts (
        id TEXT PRIMARY KEY, guild_id TEXT NOT NULL, channel_id TEXT NOT NULL,
        channel_name TEXT NOT NULL, requested_by TEXT NOT NULL, instruction TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'queued', revision INTEGER NOT NULL DEFAULT 1,
        draft_text TEXT NOT NULL DEFAULT '', sources JSONB NOT NULL DEFAULT '[]'::jsonb, memory_plan JSONB,
        reviewed_by TEXT, message_id TEXT, error TEXT, dispatch_after TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`;
    await sql`ALTER TABLE np_mj_drafts ADD COLUMN IF NOT EXISTS scene JSONB NOT NULL DEFAULT '{}'::jsonb`;
    await sql`ALTER TABLE np_mj_drafts ADD COLUMN IF NOT EXISTS recognition JSONB`;
    await sql`ALTER TABLE np_mj_drafts ADD COLUMN IF NOT EXISTS automatic JSONB`;
    await sql`CREATE TABLE IF NOT EXISTS np_mj_recognition_scan (
      guild_id TEXT NOT NULL, player_id TEXT NOT NULL, revision BIGINT NOT NULL, fingerprint JSONB NOT NULL,
      checked_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY(guild_id,player_id)
    )`;
    // Two different drafts have independent revisions. Only one of them can
    // claim a Discord channel, across all concurrent Netlify instances.
    await sql`CREATE UNIQUE INDEX IF NOT EXISTS np_mj_one_sender
      ON np_mj_drafts (guild_id, channel_id) WHERE status = 'sending'`;
    await sql`CREATE INDEX IF NOT EXISTS np_mj_sent_history
      ON np_mj_drafts (guild_id, channel_id, (message_id::numeric) DESC) WHERE status = 'sent'`;
    await memory.ensureSchema();
    await createWorldSchema(sql);
    await createNpcSchema(sql);
    await createAutonomySchema(sql);
  }

  function ensureSchema() {
    if (!schemaReady) {
      schemaReady = createSchema().catch(err => { schemaReady = undefined; throw err; });
    }
    return schemaReady;
  }

  async function autonomous() {
    if (!guild()) return false;
    await ensureSchema();
    const [mode]=await sql`SELECT enabled FROM np_mj_autonomy WHERE guild_id=${guild()}`;
    return mode?.enabled===true;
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

  async function enqueue({ id, guildId, channelId, channelName, requestedBy, instruction, group }) {
    if (!guild() || guildId !== guild()) throw problem(403, 'Serveur Discord non autorisé.');
    await ensureSchema();
    const scene = group === undefined ? {} : groups.selectGroup(group, guildId, await dossiers.bindings(), problem);
    await sql`INSERT INTO np_mj_drafts (id, guild_id, channel_id, channel_name, requested_by, instruction, scene)
      VALUES (${id}, ${guildId}, ${channelId}, ${channelName || ''}, ${requestedBy}, ${instruction || ''}, ${JSON.stringify(scene)}::jsonb)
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

  async function readDrafts(id = null, detail = false, monitor = false) {
    const rows = await sql`SELECT d.id, d.guild_id, d.channel_id, d.channel_name, d.status, d.revision, d.scene, d.recognition, d.automatic,
        d.world_context, d.reviewed_by, d.requested_by,
        d.created_at, d.updated_at, d.message_id, d.error, d.dispatch_after <= now() OR d.dispatch_after IS NULL AS due,
        CASE WHEN ${detail} THEN d.draft_text END AS draft_text,
        CASE WHEN ${detail} THEN d.sources END AS sources,
        CASE WHEN ${detail} THEN d.instruction END AS instruction,
        d.recognition IS NULL AND d.status IN ('ready', 'failed') AND EXISTS (
          SELECT 1 FROM np_mj_drafts published WHERE published.guild_id = d.guild_id
            AND published.channel_id = d.channel_id AND published.recognition IS NULL
            AND (published.scene = '{}'::jsonb OR d.scene = '{}'::jsonb
              OR published.scene ?| ARRAY(SELECT jsonb_object_keys(d.scene))) AND (
              (published.status = 'sent' AND published.message_id::numeric >= d.id::numeric
                AND published.id IS DISTINCT FROM (d.automatic->>'previous'))
              OR (published.status = 'uncertain' AND published.updated_at >= d.created_at)
            )
        ) AS outdated
      FROM np_mj_drafts d WHERE d.guild_id = ${guild()} AND (${id}::text IS NULL OR d.id = ${id})
      ORDER BY CASE WHEN ${monitor} THEN
        CASE WHEN d.status IN ('sent','uncertain','failed') OR (d.status='ready' AND d.error IS NOT NULL)
          THEN 0 ELSE 1 END ELSE 0 END,
        CASE WHEN ${monitor} THEN d.updated_at END DESC,
        d.status IN ('sent', 'archived'), d.status = 'waiting', d.created_at DESC, d.id DESC LIMIT 100`;
    await scenes.markOutdated(rows);
    await world.attach(rows,detail);
    await actors.attach(rows,detail);
    return rows;
  }

  async function get(id) {
    await ensureSchema();
    await recover(id);
    const [row] = await readDrafts(id, true);
    if (!row) throw problem(404, 'Brouillon introuvable.');
    if (row.status === 'queued' && row.due) await kick(id);
    return detail(row);
  }

  async function list(monitor = false) {
    if (!guild()) return [];
    await ensureSchema();
    await recover(null);
    const rows = await readDrafts(null,false,monitor);
    const waiting = rows.filter(row => row.status === 'queued' && row.due).slice(0, 3);
    await Promise.all(waiting.map(row => kick(row.id)));
    return rows.map(present);
  }

  async function lastPublished(row) {
    // An uncertain POST also fences drafts already open at that point. A new
    // command launched after checking Discord remains possible in this channel.
    const [previous] = await sql`SELECT id, message_id, draft_text, status, scene, world_context, automatic, reviewed_by, error FROM np_mj_drafts
      WHERE guild_id = ${row.guild_id} AND channel_id = ${row.channel_id} AND recognition IS NULL
        AND (scene = '{}'::jsonb OR ${JSON.stringify(row.scene)}::jsonb = '{}'::jsonb
          OR scene ?| ARRAY(SELECT jsonb_object_keys(${JSON.stringify(row.scene)}::jsonb))) AND (
        (status = 'sent' AND message_id IS NOT NULL) OR
        (status = 'uncertain' AND updated_at >= (SELECT created_at FROM np_mj_drafts WHERE id = ${row.id}))
      ) ORDER BY message_id::numeric DESC NULLS FIRST LIMIT 1`;
    // A reply already included in the automatic context can have been
    // published after this turn's RP, but requested before it.
    if (previous && (previous.status === 'uncertain' ||
        (BigInt(previous.message_id) >= BigInt(row.id) && previous.id !== row.automatic?.previous))) {
      throw problem(409, outdatedMessage);
    }
    return previous;
  }

  async function resumeScene(job) {
    if (Object.keys(job.scene).length) return;
    const history = await sql`SELECT scene FROM np_mj_drafts WHERE guild_id = ${job.guild_id}
      AND channel_id = ${job.channel_id} AND status = 'sent' AND recognition IS NULL ORDER BY message_id::numeric DESC LIMIT 100`;
    if (!history.length || !Object.keys(history[0].scene).length) return;
    // Look up the latest RP author without sending any unfiltered text to the model.
    const recent = await readScene({ guildId: job.guild_id, channelId: job.channel_id, before: job.id, latestAuthorOnly: true });
    const scene = groups.resumeGroup(history, job.guild_id, recent.at(-1)?.authorId);
    if (!scene) throw Object.assign(problem(422,
      'Le groupe de cette action est incertain. Relance /mj avec l’option groupe pour préciser les participants.'), { waiting: true });
    job.scene = scene;
    await sql`UPDATE np_mj_drafts SET scene = ${JSON.stringify(scene)}::jsonb
      WHERE id = ${job.id} AND status = 'generating' AND revision = ${job.revision}`;
  }

  async function generate(id) {
    await ensureSchema();
    const [job] = await sql`UPDATE np_mj_drafts SET status = 'generating', error = NULL, revision = revision + 1,
      updated_at = now() WHERE id = ${id} AND guild_id = ${guild()} AND status = 'queued' RETURNING *`;
    if (!job) return;
    let place, messages, bindings, observations, npcObservations, automaticSend;
    function keepContext(result) {
      place.ref.warnings = result.worldWarnings || [];
      place.ref.npcWarnings.push(...(result.npcWarnings || []));
      observations = result.worldObservations;
      npcObservations = result.npcObservations;
    }
    try {
      if (job.automatic) await scenes.verify(job);
      else await resumeScene(job);
      const scoped = Object.keys(job.scene).length > 0;
      const allowed = groups.permits(job.scene, job.guild_id);
      const previous = await lastPublished(job);
      const live = job.automatic ? null : await readScene({
        guildId: job.guild_id, channelId: job.channel_id, before: id, after: previous?.id,
        ...(scoped ? { allowAuthor: allowed } : {})
      });
      const players = await readPlayers();
      bindings = await dossiers.bindings(players);
      const recent = job.automatic ? await scenes.messages(job, bindings) : live;
      messages = scoped ? recent.filter(m => allowed(m.authorId)) : recent;
      if (!messages.length) throw problem(422, 'Aucun nouveau message de RP lisible dans ce salon. Vérifie le salon et les permissions du bot.');
      if (scoped && !groups.linksUnchanged(job.scene, job.guild_id, bindings)) throw problem(409, changedLink);
      const linked = new Map(bindings.map(link => [link.playerId, link.bindingId]));
      const watchId = linked.size ? await dossiers.watchId(job.channel_id) : null;
      place = await world.context(job,messages);
      const active=bindings.filter(b=>messages.some(m=>m.authorId===b.discordId));
      const sameParty=!job.automatic?.policy || !previous?.automatic ||
        (previous.automatic.policy===job.automatic.policy && previous.automatic.watch===job.automatic.watch &&
          (scoped || previous.automatic.party?.some(id=>active.some(b=>b.bindingId===id))));
      const continuity = previous && sameParty && groups.sameGroup(job.scene,previous.scene) ? previous : null;
      await actors.prepareContext(place,job,messages,bindings,players,continuity);
      const turn = job.automatic?.policy ? await autonomy.resolve(job,messages,bindings,players,continuity) : null;
      if (turn) job.automatic.party=turn.party;
      if (turn?.encounter) job.automatic.encounter=turn.encounter;
      else if (turn) delete job.automatic.encounter;
      const result = turn?.direct ? {
        text:turn.text,
        sources:messages.map(m=>({kind:'message',id:m.id,label:ai.prose(m.author,100),
          excerpt:ai.prose(m.content,4000),playerId:bindings.find(b=>b.discordId===m.authorId).playerId}))
          .concat(continuity ? [{kind:'previous',id:'previous',label:'Dernière réponse du MJ',excerpt:continuity.draft_text}] : [])
      } : await generateDraft({
        ...(place ? {world:place.view} : {}),
        messages, bindings, players, scoped: scoped || Boolean(job.automatic), automatic: Boolean(job.automatic), instruction: job.instruction,
        previous: continuity?.draft_text || '',
        autonomous:Boolean(turn),allowArrival:turn?.allowArrival,
        fresh:job.automatic?.fresh, resolved:turn?.resolved, encounter:turn?.incoming,
        readMemories: turn ? undefined : (ids, sources) => memory.recall(ids, sources, watchId ? linked : undefined),
        readResonance: !turn && watchId ? async ids => {
          // Only visible, pre-written manifestations. No scores, decisions,
          // private quotes, inferred feelings or off-scene participants.
          for (const pid of ids) {
            if (!linked.has(pid)) continue;
            const state = await dossiers.resonance.get(pid, players.find(p => String(p.id) === pid));
            if (state.cue && state.latestChannelId === job.channel_id && !state.decision) {
              return { playerId: pid, cue: state.cue };
            }
          }
        } : undefined
      });
      if (turn) {
        // A verdict is rendered from a closed choice, never model prose.
        // Only the engine can author the separate mechanical receipt.
        const verdict=turn.direct ? '' : result.text;
        if (turn.text) result.text=[turn.text,verdict].filter(Boolean).join('\n\n');
        if ((!turn.direct && result.verdict!==true) || (verdict && !suitable(verdict,bindings,players,false)) ||
            !suitable(result.text,bindings,players,Boolean(turn.text))) {
          throw Object.assign(problem(422,'Passage non publiable. Le Veilleur attend la suite du RP.'),{waiting:true,
            messages:result.sources.filter(s=>s.kind==='message')});
        }
      }
      const sources = result.sources.map(source => {
        if (source.kind === 'message' && linked.has(source.playerId)) {
          return { ...source, bindingId: linked.get(source.playerId) };
        }
        if (source.kind !== 'memory') return source;
        const { id, playerId, label, revision } = source;
        // Keep only a reference and its grant versions, never a copy of the
        // fact, the model's paraphrase of it, or a Discord user identifier.
        const ref = { kind: 'memory', id, playerId, label, revision };
        if (id.startsWith('dossier-')) {
          ref.bindingId = linked.get(playerId);
          ref.watchId = watchId;
        }
        return ref;
      });
      if (job.automatic) {
        await scenes.verify(job);
        const reason = sources.find(s => s.kind === 'message' && s.reason)?.reason;
        if (reason) job.automatic.reason = ai.prose(reason, 250);
      }
      if (place && !turn) keepContext(result);
      const [saved]=await sql`UPDATE np_mj_drafts SET status = 'ready', draft_text = ${result.text},
        world_context = ${place ? JSON.stringify(place.ref) : null}::jsonb,
        automatic = ${job.automatic ? JSON.stringify(job.automatic) : null}::jsonb,
        sources = ${JSON.stringify(sources)}::jsonb, memory_plan = ${JSON.stringify(prepareMemory(result))}::jsonb,
        revision = revision + 1, updated_at = now()
        WHERE id = ${id} AND status = 'generating' AND revision = ${job.revision} RETURNING revision`;
      if (turn && saved) automaticSend={id,revision:saved.revision,text:result.text,
        turn:{...turn,discoveries:result.discoveries}};
    } catch (err) {
      if (job.automatic && err.waiting) {
        try { await scenes.verify(job); }
        catch (changed) { err = changed; }
      }
      const message = (err.panelStatus ? err.message : err.panelMessage) ||
        'Génération impossible. Vérifie la configuration Discord et OpenAI, puis relance le brouillon.';
      const context = job.automatic && err.waiting && Array.isArray(err.messages) ? err.messages : [];
      if (place && err.waiting && !job.automatic?.policy) keepContext(err);
      await sql`UPDATE np_mj_drafts SET status = ${err.obsolete ? 'archived' : err.waiting ? 'waiting' : 'failed'}, error = ${message},
        world_context = ${place && err.waiting ? JSON.stringify(place.ref) : null}::jsonb,
        sources = ${JSON.stringify(context)}::jsonb,
        revision = revision + 1, updated_at = now() WHERE id = ${id}
        AND status = 'generating' AND revision = ${job.revision}`;
    }
    if (place && observations?.length) {
      try { await world.observe(job,place,observations,messages,bindings); }
      catch { console.warn('Mémoire du monde : propositions RP non enregistrées.'); }
    }
    if (place && npcObservations?.length) {
      try { await actors.observe(job,place,npcObservations,messages,bindings); }
      catch { console.warn('PNJ : propositions RP non enregistrées.'); }
    }
    if (automaticSend) await publishTurn(automaticSend);
  }

  // Only called with the in-memory result of this worker's own generation.
  // No request from the panel can pass the private fourth argument to review.
  async function publishTurn({id,revision,text,turn}) {
    try {
      const preview=await previewEffects({id,revision,text},'np:engine',Boolean(turn.text),true);
      const game=turn.operations.length ? {ticket:preview.game?.ticket,operations:turn.operations} : undefined;
      await review({action:'publish',id,revision,text,effects:turn.effects,game,world:worldInput(preview.world,text)},
        'np:autonomous','np:engine',turn);
    } catch (error) {
      // Never undo a concurrent edit or retry an uncertain Discord POST.
      const message=error.panelStatus ? error.message : 'Résolution automatique interrompue. Vérifie la scène.';
      await sql`UPDATE np_mj_drafts SET status='failed',error=${message},updated_at=now(),revision=revision+1
        WHERE guild_id=${guild()} AND id=${id} AND status='ready'
          AND (revision=${revision} OR (revision=${revision+2} AND reviewed_by='np:autonomous'))`;
    }
  }

  async function memoriesForPublication(row) {
    if (!row.sources.some(s => s.kind === 'message' && s.playerId)) return [];
    try {
      // Resolve corrections and deletions again, even if the draft has been open for hours.
      const players = await readPlayers();
      const sources = await memory.resolve(row.sources, row.channel_id, players);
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

  // The dialog may amend a suggestion, but cannot supply a binding, a new
  // status type or a target outside this draft. Recompute grants on send.
  async function statusPlan(row, text, edited) {
    const active = actorLinks(row);
    if (!active.size && !Object.keys(row.scene).length && edited === undefined) return { effects: [], players: [] };
    const sheets = await readPlayers();
    const bindings = await dossiers.bindings(sheets);
    const linked = new Map(bindings.map(link => [link.bindingId, link]));
    const participants = [...active].map(binding => linked.get(binding)).filter(Boolean);
    if (participants.length !== active.size || !groups.linksUnchanged(row.scene, row.guild_id, bindings)) {
      throw problem(409, changedLink);
    }
    const byId = new Map(sheets.map(s => [String(s.id), s]));
    const messages = row.sources.filter(source => source.kind === 'message');
    const players = participants.map(({playerId, bindingId, name}, index) => {
      const current = byId.get(playerId)?.statuts || [];
      const blocked = Object.keys(statusLabels).filter(id => {
        const same = current.filter(s => s?.id === id);
        if (!same.length) return current.length >= 64;
        return same.some(s => !['mj','rp'].includes(s.source) || (s.desc != null && s.desc !== statusLabels[id]));
      });
      const ambiguous = participants.some((b, i) => index !== i && ai.words(b.name) === ai.words(name));
      const line = messages.findIndex(s => s.bindingId === bindingId);
      const hint = line >= 0 ? ' · message ' + (line + 1) : ' · sans message ' + (index + 1);
      return { playerId, name: ai.prose(name, 100) + (ambiguous ? hint : ''), blocked };
    });
    const allowed = new Map(players.map((p, i) => [p.playerId, {...p, bindingId: participants[i].bindingId}]));
    const proposals = edited ?? publishedEffects(text, participants, sheets);
    const invalid = () => problem(400, 'Vérifie les personnages et les statuts à appliquer à cette scène.');
    if (edited === null || !Array.isArray(proposals) || proposals.length > players.length * Object.keys(statusLabels).length) throw invalid();
    const effects = [];
    for (const item of proposals) {
      const actor = allowed.get(item?.playerId);
      if (!actor || typeof item.id !== 'string' || !Object.hasOwn(statusLabels, item.id) || typeof item.active !== 'boolean' ||
          effects.some(e => e.id === item.id && e.playerId === item.playerId)) throw invalid();
      if (actor.blocked.includes(item.id)) {
        if (edited !== undefined) throw invalid();
        continue;
      }
      effects.push({playerId: actor.playerId, bindingId: actor.bindingId, id: item.id, active: item.active});
    }
    return {players, effects, participants, sheets};
  }

  async function previewEffects({id, revision, text},role='mj',mechanical=false,autonomous=false) {
    if (typeof text !== 'string' || !text.trim() || text.length > 2000) throw problem(400, 'Vérifie le texte de la réponse.');
    await ensureSchema();
    const [row] = await readDrafts(id, true);
    if (!row || row.status !== 'ready' || row.revision !== revision || row.outdated || row.world?.stale) {
      throw problem(409, 'Cette scène a évolué. Recharge le brouillon pour voir la dernière version.');
    }
    const plan = await statusPlan(row, text);
    const {players,effects} = plan;
    const game = await gameReview.preview(row,text,plan,role);
    const preview = await consequences.preview(row,text,mechanical,autonomous);
    return {
      ...(preview ? {world:preview} : {}),
      ...(game ? {game} : {}),
      players, statuses: Object.entries(statusLabels).map(([id,label]) => ({id, label})),
      effects: effects.map(({playerId, id, active}) => ({playerId, id, active}))
    };
  }

  async function review({ action, id, revision, text, effects: edited, world: approved, game }, reviewer, role='mj', turn=null) {
    await ensureSchema();
    if (!Number.isSafeInteger(revision) || revision < 1) throw problem(400, 'Version du brouillon requise.');
    const conflict = () => problem(409, 'Ce brouillon a changé. Actualise-le avant de continuer.');
    if (!['save', 'archive', 'retry', 'publish'].includes(action)) throw problem(400, 'Action inconnue.');
    const needsText = action === 'save' || action === 'publish' || (action === 'archive' && text !== undefined);
    if (needsText && (typeof text !== 'string' || !text.trim() || text.length > 2000)) {
      throw problem(400, 'La réponse doit contenir entre 1 et 2 000 caractères.');
    }
    if (action === 'archive') {
      const [row] = await sql`UPDATE np_mj_drafts SET status = 'archived', memory_plan = NULL, world_preview = NULL, reviewed_by = ${reviewer},
        draft_text = CASE WHEN status = 'ready' THEN COALESCE(${text ?? null}, draft_text) ELSE draft_text END,
        revision = revision + 1, updated_at = now(), error = NULL WHERE id = ${id} AND guild_id = ${guild()}
        AND revision = ${revision} AND status IN ('ready', 'failed', 'waiting') RETURNING *`;
      if (!row) throw conflict();
      return detail(row);
    }
    let staleRetry = false;
    if (action === 'retry' || action === 'publish') {
      await recover(null);
      const [current] = await readDrafts(id,true);
      if (current?.outdated) throw problem(409, current.automatic ? expired : outdatedMessage);
      if (current?.world?.stale) {
        if (action !== 'retry') throw problem(409,stalePlace);
        staleRetry = true;
      }
    }
    if (action === 'retry') {
      const [row] = await sql`UPDATE np_mj_drafts SET status = 'queued', revision = revision + 1,
        updated_at = now(), error = NULL, dispatch_after = NULL, world_context=NULL, world_preview=NULL
        WHERE id = ${id} AND guild_id = ${guild()}
        AND (status = 'failed' OR (${staleRetry} AND status='ready')) AND revision = ${revision} RETURNING *`;
      if (!row) throw conflict();
      await kick(id);
      return present(row);
    }
    const publishing = action === 'publish';
    const ticket = typeof approved?.ticket === 'string' ? approved.ticket : null;
    let row;
    try {
      [row] = await sql`UPDATE np_mj_drafts SET draft_text = ${text}, reviewed_by = ${reviewer},
        world_preview = CASE WHEN ${publishing} THEN world_preview END,
        status = ${publishing ? 'sending' : 'ready'}, updated_at = now(), error = NULL, revision = revision + 1
        WHERE id = ${id} AND guild_id = ${guild()} AND status = 'ready' AND revision = ${revision}
          AND (NOT ${publishing} OR world_context IS NULL OR (world_preview->>'ticket'=${ticket}
            AND world_preview->>'hash'=${digest(text)} AND (world_preview->>'revision')::int=revision))
        RETURNING *`;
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
    let entries, award, worldPlan, gamePlan, atlasPlan, effects = [];
    try {
      if (row.recognition) {
        if (game!==undefined) throw problem(400,'Une annonce de Serment ne modifie pas le sac.');
        award = await recognitions.check(row);
      } else {
        await lastPublished(row);
        worldPlan = await consequences.prepare(row,approved);
        const plan = await statusPlan(row,row.draft_text,edited);
        if (turn) turn.checkSheets(plan.sheets);
        effects = plan.effects;
        gamePlan = await gameReview.prepare(row,plan,game,role);
        entries = turn?.text ? approvedMemories(row) : await memoriesForPublication(row);
        await scenes.beforeSend(row);
        await consequences.reserve(row,worldPlan);
        if (turn) {
          // A model call for private memories or the final Discord read
          // can span a change to the active character.
          turn.checkSheets(await readPlayers());
          await autonomy.reserve(row,turn.rewarded);
          await autonomy.assertActive(row);
          atlasPlan = discoveryPlan(row,turn.discoveries);
        }
      }
    }
    catch (err) {
      if (turn?.rewarded.length) await autonomy.release(row);
      await consequences.release(row);
      await sql`UPDATE np_mj_drafts SET status = 'ready', revision = revision + 1, updated_at = now()
        WHERE id = ${id} AND status = 'sending' AND revision = ${row.revision}`;
      throw err;
    }

    let sent;
    try {
      sent = await sendApproved({ id, guildId: row.guild_id, channelId: row.channel_id, content: row.draft_text });
    } catch (err) {
      const status = err.definitelyNotSent === true ? 'ready' : 'uncertain';
      if (status==='ready' && turn?.rewarded.length) await autonomy.release(row);
      const error = status === 'ready' ? err.panelMessage || 'Discord a refusé le message. Vérifie les permissions du bot avant de réessayer.'
        : 'Envoi à vérifier dans le salon Discord. Le message a peut-être déjà été publié.';
      const [failed] = await sql`UPDATE np_mj_drafts SET status = ${status}, error = ${error},
        revision = revision + 1, updated_at = now() WHERE id = ${id} AND status = 'sending'
        AND revision = ${row.revision} RETURNING *`;
      await consequences.release(row);
      if (!failed) throw conflict();
      return detail(failed);
    }
    const final = award ? await recognitions.confirm(row, sent.id, award)
      : await memory.confirm(row, sent.id, entries, effects, worldPlan, gamePlan, atlasPlan);
    if (!final) throw conflict();
    return detail(final);
  }

  return { enqueue, generate, list, get, review, previewEffects, memories, dossiers, resonance, autonomous,
    world:world.manage, worldPending:world.pendingCount,
    npcs:registry.manage, npcPending:registry.pendingCount,
    setAutonomy:autonomy.set, tracking: scenes.tracking, syncScenes: scenes.sync, syncRecognitions: recognitions.sync };
}

module.exports = { ...createStore(), createStore, validJob, signedJob, problem };
