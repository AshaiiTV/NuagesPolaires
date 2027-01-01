'use strict';

const { createHash } = require('node:crypto');
const { prose, words } = require('./mj-ai');
const { roleplayOnly } = require('./mj-narrator');
const { withStatusEffects } = require('./mj-status-store');
const { withDiscoveries } = require('./mj-atlas');

function fingerprint(text) {
  return createHash('sha256').update(text).digest('hex');
}

// A draft can be edited, saved and rewritten several times before publication.
// Keep its original fingerprint so a saved edit cannot validate a superseded fact.
function prepareMemory({ text, memories = [] }) {
  return { fingerprint: fingerprint(text), suggestions: memories };
}

function usableQuote(text, limit) {
  if (!text || text.length > limit || prose(text, limit) !== text || roleplayOnly(text) !== text ||
      /\[(?:lien|adresse|joueur|mention)\]|\b(?:hrp|ooc)\b|^\(\(|^\/\//iu.test(text)) return '';
  return text;
}

function addressedSentence(text, owner, sheets) {
  const name = words(owner.label);
  if (!name) return '';
  const sentences = text.trim().split(/(?<=[.!?…])\s+|\n+/u);
  const passage = sentences.find(sentence => {
    const normalized = words(sentence) + ' ';
    if (!normalized.startsWith(name + ' ')) return false;
    return !sheets.some(other => other !== owner &&
      (' ' + normalized).includes(' ' + words(other.label) + ' '));
  });
  return usableQuote(passage, 320);
}

function approvedMemories(row) {
  if (!row.memory_plan) return [];
  const sheets = row.sources.filter(source => source.kind === 'character');
  const messages = row.sources.filter(source => source.kind === 'message' && source.playerId);
  const original = row.memory_plan?.fingerprint === fingerprint(row.draft_text);
  const suggestions = original ? row.memory_plan.suggestions : [];
  const records = [];
  for (const sheet of sheets.slice(0, 8)) {
    const own = messages.filter(message => message.playerId === sheet.id);
    if (!own.length) continue;
    const facts = new Set();
    function add(fact, quote, sourceId) {
      const key = words(fact);
      if (!key || facts.has(key) || !quote || facts.size >= 2) return;
      facts.add(key);
      records.push({ player_id: sheet.id, position: facts.size, fact, quote, source_id: sourceId });
    }
    for (const item of suggestions) {
      if (item.playerId !== sheet.id) continue;
      const source = item.sourceId === 'mj' ? row.draft_text : own.find(m => m.id === item.sourceId)?.excerpt;
      if (!source || !item.quote || !source.includes(item.quote)) continue;
      add(prose(item.fact, 320), usableQuote(item.quote, 320), item.sourceId);
    }
    // An empty proposal means no durable fact was established in this scene.
    if (original) continue;
    // On manual edits, keep an exact piece of the final wording for this
    // participant. Never infer that every person witnessed a shared outcome.
    const passage = addressedSentence(row.draft_text, sheet, sheets);
    if (passage) {
      add(passage, passage, 'mj');
    } else {
      const last = own.at(-1);
      const quote = usableQuote(last.excerpt, 270);
      add('RP du personnage — « ' + quote + ' »', quote, last.id);
    }
  }
  return records;
}

// Only the character's own recent words can call an older event back into
// focus. Use plain words so RP punctuation cannot become a tsquery operator.
function searchTerms(playerId, sources) {
  const lines = sources.filter(s => s.kind === 'message' && s.playerId === playerId).slice(-3);
  const name = new Set(words(lines[0]?.label || '').split(' '));
  const terms = new Set();
  for (const { excerpt } of lines.reverse()) {
    for (const term of excerpt.normalize('NFC').toLowerCase().match(/\p{L}{4,}/gu) || []) {
      if (term.length <= 40 && !name.has(words(term))) terms.add(term);
      if (terms.size === 24) break;
    }
    if (terms.size === 24) break;
  }
  return [...terms].join(' | ');
}

function createMemoryStore({ sql, guild, readPlayers, problem, dossiers }) {
  async function ensureSchema() {
    await sql`ALTER TABLE np_mj_drafts ADD COLUMN IF NOT EXISTS memory_plan JSONB`;
    await sql`CREATE TABLE IF NOT EXISTS np_mj_memories (
      id BIGSERIAL PRIMARY KEY,
      guild_id TEXT NOT NULL, player_id TEXT NOT NULL, draft_id TEXT NOT NULL REFERENCES np_mj_drafts(id),
      position SMALLINT NOT NULL, fact TEXT NOT NULL, quote TEXT NOT NULL, message_id TEXT NOT NULL,
      pin_slot SMALLINT CHECK (pin_slot BETWEEN 1 AND 3), revision INTEGER NOT NULL DEFAULT 1,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE (guild_id, player_id, draft_id, position),
      UNIQUE (guild_id, player_id, pin_slot)
    )`;
    await sql`CREATE INDEX IF NOT EXISTS np_mj_memory_recency ON np_mj_memories (guild_id, player_id, id DESC)`;
    await sql`CREATE INDEX IF NOT EXISTS np_mj_memory_search ON np_mj_memories USING GIN (to_tsvector('french', fact))`;
  }

  // The publish receipt and every character's new entries commit together.
  // Concurrent or repeated confirmations see zero rows in the first CTE.
  async function confirm(row, messageId, entries, effects = [], world = null, game = null, discoveries = []) {
    // The location reservation spans only the Discord request. Advancing
    // state, the journal, character memories and statuses is one SQL commit.
    const worldLines = world ? row.sources.filter(s=>s.kind==='message').map(s=>s.id) : [];
    const npc=world?.npc || {scopes:[],writes:[],events:[]};
    const receipt = withStatusEffects(sql, 'mj', effects, game);
    const [sent] = await withDiscoveries(receipt, discoveries)`
      npc_locks AS (
        SELECT scope FROM np_mj_npc_scopes WHERE guild_id=${guild()} AND reserved_by=${row.id}
          AND scope IN (SELECT jsonb_array_elements_text(${JSON.stringify(npc.scopes)}::jsonb))
          ORDER BY scope FOR UPDATE
      ), location AS (
        UPDATE np_mj_world_places p SET reserved_by=NULL, reserved_until=NULL,
          current_state=current_state || ${JSON.stringify(world?.map || {})}::jsonb,
          version=version + ${world?.events.length ? 1 : 0}::int
        WHERE p.guild_id=${guild()} AND p.place_key=${world?.key ?? null} AND p.reserved_by=${row.id}
          AND p.version=${world?.version ?? null}
          AND (SELECT count(*) FROM npc_locks)=${npc.scopes.length}
          AND EXISTS (SELECT 1 FROM np_mj_drafts d WHERE d.id=${row.id} AND d.guild_id=p.guild_id
            AND d.status='sending' AND d.revision=${row.revision} FOR UPDATE)
        RETURNING p.place_key,p.version
      ), published AS (
        UPDATE np_mj_drafts SET status = 'sent', message_id = ${messageId},
          world_preview=NULL, error=nullif(concat_ws(' ',
            CASE WHEN ${Boolean(world)} AND NOT EXISTS (SELECT 1 FROM location)
              THEN 'Passage publié. Vérifie les conséquences dans Monde et PNJ après une modification concurrente.' END,
            CASE WHEN NOT (SELECT ok FROM game_ready)
              THEN 'Passage publié. Une fiche ou une liaison a changé. Aucun effet de fiche appliqué. Vérifie les personnages sans republier le message.' END
          ),''),
          memory_plan = NULL, revision = revision + 1, updated_at = now()
        WHERE id = ${row.id} AND guild_id = ${guild()} AND status = 'sending'
          AND revision = ${row.revision} RETURNING *
      ), npc_release AS (
        UPDATE np_mj_npc_scopes SET reserved_by=NULL,reserved_until=NULL,
          revision=revision+CASE WHEN ${npc.writes.length>0} AND EXISTS (SELECT 1 FROM location) THEN 1 ELSE 0 END
          WHERE guild_id=${guild()} AND reserved_by=${row.id} AND scope IN (SELECT scope FROM npc_locks)
          AND EXISTS (SELECT 1 FROM published)
      ), npc_written AS (
        INSERT INTO np_mj_npcs(id,guild_id,name_key,place_key,profile)
        SELECT v.id,p.guild_id,v.name_key,v.place_key,v.profile
          FROM published p CROSS JOIN location l CROSS JOIN jsonb_to_recordset(${JSON.stringify(npc.writes)}::jsonb)
            AS v(id text,name_key text,place_key text,profile jsonb)
        ON CONFLICT(id) DO UPDATE SET revision=np_mj_npcs.revision+1,
          place_key=excluded.place_key,profile=excluded.profile
          WHERE np_mj_npcs.guild_id=excluded.guild_id
        RETURNING id
      ), npc_events AS (
        INSERT INTO np_mj_npc_events(id,guild_id,npc_id,details)
        SELECT v.id,p.guild_id,v.npc,v.details || jsonb_build_object('messageId',p.message_id)
          FROM published p CROSS JOIN location l CROSS JOIN jsonb_to_recordset(${JSON.stringify(npc.events)}::jsonb)
            AS v(id text,npc text,details jsonb)
          WHERE (SELECT count(*) FROM npc_written)=${npc.writes.length}
        RETURNING guild_id,npc_id,details
      ), npc_settled AS (
        UPDATE np_mj_npc_proposals q SET resolved=true FROM npc_events e
        WHERE NOT q.resolved AND q.guild_id=e.guild_id AND q.place_key=e.details->>'placeKey'
          AND ${JSON.stringify(worldLines)}::jsonb ? (q.details->>'messageId')
          AND q.details->>'kind'=e.details->>'kind'
          AND ((q.details->>'npcId'=e.npc_id AND q.details->>'text'=e.details->>'summary') OR
            (q.details->>'kind'='create' AND q.details->>'name'=e.details->>'name'))
      ), events AS (
        INSERT INTO np_mj_world_events(id,guild_id,place_key,revision,subject,previous_id,visibility,details)
        SELECT v.id,p.guild_id,l.place_key,l.version,v.subject,v.previous,'visible',
          v.details || jsonb_build_object('messageId',p.message_id)
        FROM published p CROSS JOIN location l CROSS JOIN jsonb_to_recordset(${JSON.stringify(world?.events || [])}::jsonb)
          AS v(id text, subject text, previous text, details jsonb) RETURNING guild_id,place_key,details
      ), settled AS (
        UPDATE np_mj_world_proposals q SET resolved=true FROM events e
        WHERE NOT q.resolved AND q.kind='rp' AND q.guild_id=e.guild_id AND q.place_key=e.place_key
          AND ${JSON.stringify(worldLines)}::jsonb ? (q.details->>'messageId')
          AND e.details->>'topic'=q.details->>'topic' AND e.details->>'text'=q.details->>'text'
      ), recorded AS (
        INSERT INTO np_mj_memories (guild_id, player_id, draft_id, position, fact, quote, message_id)
        SELECT p.guild_id, s.player_id, p.id, s.position, s.fact, s.quote,
          CASE WHEN s.source_id = 'mj' THEN p.message_id ELSE s.source_id END
        FROM published p CROSS JOIN jsonb_to_recordset(${JSON.stringify(entries)}::jsonb)
          AS s(player_id text, position smallint, fact text, quote text, source_id text)
        ON CONFLICT (guild_id, player_id, draft_id, position) DO NOTHING
        RETURNING id
      ), result AS (SELECT * FROM published)`;
    return sent;
  }

  async function recall(playerIds, sources = [], linked = new Map()) {
    if (!playerIds.length || !guild()) return [];
    const actors = playerIds.map(pid => ({pid, terms: searchTerms(pid, sources)}));
    const rows = await sql`
      SELECT m.id::text AS id, m.player_id AS "playerId", m.fact, m.revision,
        m.pin_slot IS NOT NULL AS pinned, m.score IS NOT NULL AS related
      FROM jsonb_to_recordset(${JSON.stringify(actors)}::jsonb) AS actor(pid text, terms text)
      CROSS JOIN LATERAL (
        (SELECT id, player_id, fact, revision, pin_slot, NULL::real AS score FROM np_mj_memories
          WHERE guild_id = ${guild()} AND player_id = actor.pid AND pin_slot IS NOT NULL ORDER BY id DESC LIMIT 3)
        UNION ALL
        (SELECT id, player_id, fact, revision, pin_slot, NULL::real FROM np_mj_memories
          WHERE guild_id = ${guild()} AND player_id = actor.pid AND pin_slot IS NULL ORDER BY id DESC LIMIT 4)
        UNION ALL
        (SELECT id, player_id, fact, revision, pin_slot,
            ts_rank(to_tsvector('french', fact), to_tsquery('french', NULLIF(actor.terms, ''))) AS score
          FROM np_mj_memories WHERE guild_id = ${guild()} AND player_id = actor.pid AND pin_slot IS NULL
            AND to_tsvector('french', fact) @@ to_tsquery('french', NULLIF(actor.terms, ''))
          ORDER BY score DESC, id DESC LIMIT 4)
      ) m ORDER BY m.score DESC NULLS LAST, m.id DESC`;
    // The AI passes only active speakers here. A linked character cannot
    // enter that set by name. Do not query their dossier outside the allowlist.
    const participants = playerIds.filter(id => linked.has(id));
    const notes = participants.length ? await dossiers.recall(participants) : [];
    // Reserve room for the two latest facts, then favor topical memories
    // before filling any remaining space with recent events.
    return playerIds.flatMap(id => {
      const own = rows.filter(row => row.playerId === id);
      const pinned = own.filter(row => row.pinned);
      const recent = own.filter(row => !row.pinned && !row.related);
      const selected = [...recent.slice(0, 2), ...own.filter(row => row.related), ...recent.slice(2)];
      const unique = new Map(selected.map(row => [row.id, row]));
      const history = [...unique.values()].slice(0, 4);
      const facts = notes.filter(row => row.playerId === id).map(row => ({ ...row, id: 'dossier-' + row.id }));
      // Share the existing seven slots. Pinned memories always stay first.
      return [...pinned, ...history.slice(0, 1), ...facts.slice(0, 1), ...history.slice(1, 2),
        ...facts.slice(1), ...history.slice(2)];
    });
  }

  // A draft retains only references. A later correction or removal must also
  // apply to a rewrite of a draft that was already open when the MJ made it.
  async function resolve(sources, channelId, players) {
    const refs = sources.filter(item => item.kind === 'memory');
    if (!refs.length) return sources;
    const ids = refs.map(ref => ref.id).filter(id => /^[1-9]\d{0,18}$/.test(id) && BigInt(id) <= 9223372036854775807n);
    const rows = !ids.length ? [] : await sql`SELECT id::text AS id, player_id AS "playerId", fact, revision FROM np_mj_memories
      WHERE guild_id = ${guild()} AND id IN (
        SELECT value::bigint FROM jsonb_array_elements_text(${JSON.stringify(ids)}::jsonb)
      )`;
    const current = new Map(rows.map(row => [row.id, row]));
    const notes = refs.filter(ref => /^dossier-[1-9]\d{0,18}$/.test(ref.id));
    const watchId = notes.length ? await dossiers.watchId(channelId) : null;
    if (watchId) {
      const speakers = new Set(sources.filter(s => s.kind === 'message' && s.playerId).map(s => s.playerId));
      const linked = new Map((await dossiers.bindings(players)).map(link => [link.playerId, link.bindingId]));
      const eligible = notes.filter(ref => speakers.has(ref.playerId) && ref.watchId === watchId &&
        ref.bindingId && linked.get(ref.playerId) === ref.bindingId);
      const facts = await dossiers.resolve(eligible.map(ref => ref.id.slice('dossier-'.length)));
      for (const fact of facts) current.set('dossier-' + fact.id, fact);
    }
    const result = [];
    for (const source of sources) {
      if (source.kind !== 'memory') {
        result.push(source);
        continue;
      }
      const memory = current.get(source.id);
      if (!memory || memory.playerId !== source.playerId) continue;
      const { kind, id, playerId, label } = source;
      result.push({ kind, id, playerId, label, excerpt: memory.fact, revision: memory.revision });
    }
    return result;
  }

  async function change(body, playerId) {
    const { memoryId, revision, action } = body;
    if (typeof memoryId !== 'string' || !/^[1-9]\d{0,18}$/.test(memoryId) ||
        BigInt(memoryId) > 9223372036854775807n || !Number.isSafeInteger(revision) || revision < 1) {
      throw problem(400, 'Identifiant ou version du souvenir invalide.');
    }
    let rows;
    if (action === 'edit_memory') {
      if (typeof body.fact !== 'string' || !body.fact.trim() || body.fact.length > 320 || body.fact.includes('\0')) {
        throw problem(400, 'Le souvenir doit contenir entre 1 et 320 caractères.');
      }
      rows = await sql`UPDATE np_mj_memories SET fact = ${body.fact.trim()}, revision = revision + 1
        WHERE id = ${memoryId} AND guild_id = ${guild()} AND player_id = ${playerId}
        AND revision = ${revision} RETURNING id`;
    } else if (action === 'forget_memory') {
      rows = await sql`DELETE FROM np_mj_memories WHERE id = ${memoryId} AND guild_id = ${guild()}
        AND player_id = ${playerId} AND revision = ${revision} RETURNING id`;
    } else if (action === 'pin_memory') {
      if (typeof body.pinned !== 'boolean') throw problem(400, 'Précise si le souvenir doit être épinglé.');
      try {
        rows = await sql`
          WITH free_slot AS (
            SELECT slot FROM generate_series(1,3) AS slots(slot)
            WHERE NOT EXISTS (SELECT 1 FROM np_mj_memories
              WHERE guild_id = ${guild()} AND player_id = ${playerId} AND pin_slot = slot)
            ORDER BY slot LIMIT 1
          )
          UPDATE np_mj_memories
          SET pin_slot = CASE WHEN ${body.pinned} THEN COALESCE(pin_slot, (SELECT slot FROM free_slot)) END,
            revision = revision + 1
          WHERE id = ${memoryId} AND guild_id = ${guild()} AND player_id = ${playerId}
            AND revision = ${revision} AND (NOT ${body.pinned} OR pin_slot IS NOT NULL OR EXISTS (SELECT 1 FROM free_slot))
          RETURNING id`;
      } catch (error) {
        if (error.code !== '23505') throw error;
        throw problem(409, 'Un autre MJ vient de modifier les souvenirs épinglés. Actualise la mémoire.');
      }
      if (!rows.length && body.pinned) throw problem(409, 'Actualise la mémoire. Tu peux épingler jusqu’à trois souvenirs par personnage.');
    } else {
      throw problem(400, 'Action inconnue.');
    }
    if (!rows.length) throw problem(409, 'Ce souvenir a changé ou a été oublié. Actualise la mémoire.');
  }

  async function manage(body) {
    const limit = body.limit ?? 50;
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 5000) {
      throw problem(400, 'Nombre de souvenirs demandé invalide.');
    }
    const players = await readPlayers();
    const characters = players.filter(p => p?.id && p.name).map(p => ({id:String(p.id), name:String(p.name)}))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    const playerId = body.playerId ?? characters[0]?.id ?? null;
    if (playerId !== null && !characters.some(c => c.id === playerId)) throw problem(404, 'Personnage introuvable.');
    if (body.action !== 'memories') {
      if (!guild() || !body.playerId) throw problem(400, 'Personnage ou serveur manquant.');
      await change(body, playerId);
    }
    const memories = !playerId || !guild() ? [] : await sql`
      SELECT m.id::text AS id, m.player_id AS "playerId", m.guild_id AS "guildId",
        m.message_id AS "messageId", m.fact, m.quote, m.created_at AS "createdAt",
        m.pin_slot IS NOT NULL AS pinned, m.revision,
        d.channel_id AS "channelId", d.channel_name AS "channelName"
      FROM np_mj_memories m JOIN np_mj_drafts d ON d.id = m.draft_id AND d.guild_id = m.guild_id
      WHERE m.guild_id = ${guild()} AND m.player_id = ${playerId}
      ORDER BY pinned DESC, m.id DESC LIMIT ${limit + 1}`;
    const profile = players.find(p => p?.id && String(p.id) === playerId)?.mjProfile || null;
    return { characters, playerId, profile, memories: memories.slice(0, limit), hasMore: memories.length > limit && limit < 5000 };
  }

  return { ensureSchema, confirm, recall, resolve, manage };
}

module.exports = { createMemoryStore, prepareMemory, approvedMemories };
