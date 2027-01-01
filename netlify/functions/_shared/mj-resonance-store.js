'use strict';

const { randomUUID } = require('node:crypto');
const { isSnowflake } = require('./mj-discord');
const { evaluate } = require('./mj-resonance');

function createResonanceStore({ sql, guild, readPlayers, problem, ensureSchema }) {
  // A second queue on the original RP rows keeps a single copy of each text.
  // Both workers can finish independently. A change of watch/binding cancels
  // old jobs, even if a channel or identity is immediately re-enabled.
  async function createSchema() {
    await sql`ALTER TABLE np_mj_dossiers
      ADD COLUMN IF NOT EXISTS resonance_watch BIGINT REFERENCES np_mj_channels(watch_id) ON UPDATE SET NULL ON DELETE SET NULL,
      ADD COLUMN IF NOT EXISTS resonance_due TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS resonance_lease TEXT`;
    await sql`CREATE TABLE IF NOT EXISTS np_mj_resonance_state (
      guild_id TEXT NOT NULL, player_id TEXT NOT NULL,
      revision BIGINT NOT NULL DEFAULT 1, updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY (guild_id, player_id)
    )`;
    await sql`CREATE TABLE IF NOT EXISTS np_mj_resonance_events (
      id BIGSERIAL PRIMARY KEY, guild_id TEXT NOT NULL, player_id TEXT NOT NULL,
      source_id BIGINT NOT NULL REFERENCES np_mj_dossiers(id) ON DELETE CASCADE,
      source_ids BIGINT[] NOT NULL, created_at TIMESTAMPTZ NOT NULL, evidence JSONB NOT NULL,
      excluded BOOLEAN NOT NULL DEFAULT false
    )`;
    await sql`CREATE INDEX IF NOT EXISTS np_mj_resonance_source ON np_mj_resonance_events (source_id)`;
    await sql`CREATE INDEX IF NOT EXISTS np_mj_resonance_character
      ON np_mj_resonance_events (guild_id, player_id, created_at DESC, id DESC)`;
    await sql`CREATE INDEX IF NOT EXISTS np_mj_resonance_context
      ON np_mj_dossiers (resonance_watch, binding_id, id DESC) WHERE resonance_watch IS NOT NULL`;
    await sql`CREATE INDEX IF NOT EXISTS np_mj_resonance_due
      ON np_mj_dossiers (guild_id, resonance_due, id)
      WHERE resonance_due IS NOT NULL AND binding_id IS NOT NULL AND resonance_watch IS NOT NULL`;
  }

  // Remove a whole decision if one fragment is forgotten. The quoted source
  // itself is linked by FK. Scores are always recomputed from the evidence.
  async function deleteEntry(g, playerId, entryId, revision) {
    return sql`WITH removed AS (
        DELETE FROM np_mj_dossiers WHERE guild_id = ${g} AND player_id = ${playerId}
          AND id = ${entryId} AND revision = ${revision} RETURNING id, kind
      ), detach AS (
        DELETE FROM np_mj_resonance_events e USING removed r
        WHERE e.guild_id = ${g} AND e.player_id = ${playerId} AND r.kind = 'rp'
          AND r.id <> e.source_id AND r.id = ANY(e.source_ids)
      ), revised AS (
        UPDATE np_mj_resonance_state SET revision = revision + 1, updated_at = now()
        WHERE guild_id = ${g} AND player_id = ${playerId} AND EXISTS (SELECT 1 FROM removed WHERE kind = 'rp')
      ) SELECT id FROM removed`;
  }

  async function claim() {
    const g = guild();
    if (!isSnowflake(g)) return null;
    await ensureSchema();
    const [due] = await sql`SELECT 1 FROM np_mj_dossiers WHERE guild_id = ${g}
      AND resonance_due <= now() AND binding_id IS NOT NULL AND resonance_watch IS NOT NULL LIMIT 1`;
    if (!due) return null;
    const lease = randomUUID();
    const players = new Map((await readPlayers()).filter(p => p?.id && p.name).map(p => [String(p.id), p]));
    // Reserve only the head of a given character's stream. Another worker
    // must not send the next page while the preceding page is in flight.
    const rows = await sql`WITH head AS (
        SELECT d.binding_id, d.resonance_watch, d.created_at FROM np_mj_dossiers d
        WHERE d.guild_id = ${g} AND d.resonance_due <= now()
          AND d.binding_id IS NOT NULL AND d.resonance_watch IS NOT NULL
          AND d.player_id IN (SELECT value FROM jsonb_array_elements_text(${JSON.stringify([...players.keys()])}::jsonb))
          AND NOT EXISTS (SELECT 1 FROM np_mj_dossiers prev WHERE prev.binding_id = d.binding_id
            AND prev.resonance_watch = d.resonance_watch AND prev.id < d.id AND prev.resonance_due IS NOT NULL)
        ORDER BY d.resonance_due, d.id LIMIT 1 FOR UPDATE OF d SKIP LOCKED
      ), batch AS (
        SELECT d.id FROM np_mj_dossiers d JOIN head USING (binding_id, resonance_watch)
        WHERE d.resonance_due <= now() AND d.created_at < head.created_at + interval '30 minutes'
        ORDER BY d.id LIMIT 6 FOR UPDATE OF d
      ), claimed AS (
        UPDATE np_mj_dossiers d SET resonance_lease = ${lease}, resonance_due = now() + interval '2 minutes'
        FROM batch WHERE d.id = batch.id RETURNING d.*
      ), preceding AS (
        SELECT d.* FROM np_mj_dossiers d JOIN head USING (binding_id, resonance_watch)
        WHERE d.id < (SELECT min(id) FROM claimed) AND d.resonance_due IS NULL
          AND d.created_at >= (SELECT min(created_at) FROM claimed) - interval '30 minutes'
        ORDER BY d.id DESC LIMIT 3
      )
      SELECT id::text AS id, body AS text, created_at AS "createdAt", player_id AS "playerId", context,
             binding_id::text AS "bindingId", resonance_watch::text AS "watchId"
      FROM (SELECT *, true AS context FROM preceding UNION ALL SELECT *, false AS context FROM claimed) AS sources
      ORDER BY sources.id`;
    const first = rows.find(row => !row.context);
    if (!first) return null;
    const { playerId, bindingId, watchId } = first;
    const character = players.get(playerId);
    return {
      lease, guildId: g, playerId, bindingId, watchId,
      player: { name: character.name, classe: character.classe || character.class },
      messages: rows.map(({ id, text, createdAt, context }) => ({
        id, text, createdAt: new Date(createdAt).toISOString(), context
      }))
    };
  }

  // Validate the entire input window once more, including context. If a
  // fragment vanished, retry the surviving messages without the old context.
  async function finish({ guildId: g, lease, bindingId, watchId, playerId, messages, player }, decisions) {
    if (g !== guild()) return;
    if (!Array.isArray(decisions)) {
      await sql`UPDATE np_mj_dossiers SET resonance_lease = NULL, resonance_due = now() + interval '2 minutes'
        WHERE guild_id = ${g} AND binding_id = ${bindingId} AND resonance_watch = ${watchId} AND resonance_lease = ${lease}`;
      return;
    }
    const inputs = messages.map(({ id, context }) => ({ id, context }));
    const fresh = new Set(messages.filter(m => !m.context).map(m => m.id));
    const facts = [];
    for (const decision of decisions) {
      if (!decision) continue;
      const { sourceIds, quote, summary, traits, weight, founding, style, path } = decision;
      if (!Array.isArray(sourceIds) || !sourceIds.length || !sourceIds.every(id => fresh.has(id)) ||
          typeof quote !== 'string' || !quote.trim() || typeof summary !== 'string' || !summary.trim() ||
          quote.length > 320 || summary.length > 200 ||
          !Array.isArray(traits) || !Number.isInteger(weight) || weight < 1 || weight > 4) continue;
      const source = messages.find(m => sourceIds.includes(m.id) && m.text.includes(quote));
      if (!source || facts.some(f => f.source === source.id && f.data.quote === quote)) continue;
      facts.push({ source: source.id, refs: [...new Set(sourceIds)],
        data: { quote, summary, traits, weight, founding, style, path, serment:player.classe } });
    }
    await sql`WITH valid AS (
        SELECT d.id FROM np_mj_dossiers d
        JOIN jsonb_to_recordset(${JSON.stringify(inputs)}::jsonb) AS src(id bigint, context boolean) USING (id)
        WHERE guild_id = ${g} AND player_id = ${playerId}
          AND binding_id = ${bindingId} AND resonance_watch = ${watchId}
          AND CASE WHEN src.context THEN resonance_due IS NULL ELSE resonance_lease = ${lease} AND resonance_due > now() END
        FOR SHARE OF d
      ), written AS (
        UPDATE np_mj_dossiers SET resonance_lease = NULL,
          resonance_due = CASE WHEN (SELECT count(*) FROM valid) <> ${inputs.length} THEN now() END
        WHERE guild_id = ${g} AND player_id = ${playerId} AND binding_id = ${bindingId}
          AND resonance_watch = ${watchId} AND resonance_lease = ${lease} AND resonance_due > now()
        RETURNING id, guild_id, player_id, body, created_at, resonance_due
      ), accepted AS (
        SELECT * FROM written WHERE resonance_due IS NULL AND (SELECT count(*) FROM written) = ${fresh.size}
      ), saved AS (
        INSERT INTO np_mj_resonance_events (guild_id, player_id, source_id, source_ids, created_at, evidence)
        SELECT a.guild_id, a.player_id, a.id, e.refs, a.created_at, e.data
        FROM accepted a JOIN jsonb_to_recordset(${JSON.stringify(facts)}::jsonb) AS e(source bigint, refs bigint[], data jsonb)
          ON e.source = a.id WHERE strpos(a.body, e.data->>'quote') > 0
      )
      UPDATE np_mj_resonance_state SET revision = revision + 1, updated_at = now()
      WHERE guild_id = ${g} AND player_id = ${playerId} AND EXISTS (SELECT 1 FROM accepted)`;
  }

  // A single snapshot couples the scoring evidence to its revision, so a
  // stale draft can never confirm an evolution based on a later decision.
  async function get(playerId, snapshot) {
    const g = guild();
    const sheet = snapshot ?? (await readPlayers()).find(p => p?.id && String(p.id) === playerId);
    if (!sheet || String(sheet.id) !== playerId) throw problem(404, 'Personnage introuvable.');
    await ensureSchema();
    const rows = await sql`WITH current AS (
        SELECT b.binding_id, s.updated_at, COALESCE(s.revision::text, '0') AS revision,
          EXISTS (SELECT 1 FROM np_mj_channels WHERE guild_id = ${g} AND active) AS active,
          (SELECT count(*)::int FROM np_mj_dossiers d WHERE d.guild_id = ${g} AND d.player_id = ${playerId}
            AND d.binding_id IS NOT NULL AND d.resonance_watch IS NOT NULL AND d.resonance_due IS NOT NULL) AS pending,
          (SELECT d.channel_id FROM np_mj_dossiers d WHERE d.guild_id = ${g} AND d.player_id = ${playerId}
            AND d.binding_id IS NOT NULL AND d.resonance_watch IS NOT NULL
            ORDER BY d.created_at DESC, d.id DESC LIMIT 1) AS last_channel
        FROM (SELECT ${g}::text AS guild_id, ${playerId}::text AS player_id) AS target
        LEFT JOIN np_mj_bindings b USING (guild_id, player_id)
        LEFT JOIN np_mj_resonance_state s USING (guild_id, player_id)
      ), history AS (
        SELECT e.id, e.created_at, e.excluded, e.evidence, e.source_ids::text[] AS refs,
          d.binding_id, d.channel_id, d.channel_name, d.message_id
        FROM np_mj_resonance_events e
        JOIN np_mj_dossiers d ON d.id = e.source_id AND d.guild_id = e.guild_id AND d.player_id = e.player_id
        WHERE e.guild_id = ${g} AND e.player_id = ${playerId} AND d.binding_id IS NOT NULL
      )
      SELECT c.binding_id IS NOT NULL AS linked, c.active, c.pending, c.revision, c.updated_at AS "updatedAt",
        c.last_channel AS "latestChannelId", h.id::text AS id, h.created_at AS "createdAt", h.excluded,
        h.evidence, h.refs AS "sourceIds", h.channel_id AS "channelId", h.channel_name AS "channelName", h.message_id AS "messageId"
      FROM current c LEFT JOIN history h ON h.binding_id = c.binding_id ORDER BY h.created_at, h.id`;
    const { linked, active, pending, revision, updatedAt, latestChannelId } = rows[0];
    const events = rows.filter(r => r.id).map(r => ({
      ...r.evidence, id: r.id, createdAt: new Date(r.createdAt).toISOString(), excluded: r.excluded,
      sourceIds: r.sourceIds, channelId: r.channelId, messageId: r.messageId, channelName: r.channelName,
      ...([g, r.channelId, r.messageId].every(isSnowflake)
        ? { sourceUrl: 'https://discord.com/channels/' + g + '/' + r.channelId + '/' + r.messageId } : {})
    }));
    const result = evaluate(sheet, events);
    if (pending || !latestChannelId || !linked || !active) {
      result.decision = null;
      result.cue = '';
      if (pending) result.reason = 'Le Veilleur attend la fin de l’analyse des derniers messages RP.';
    }
    return {
      playerId, linked, active, pending, revision, updatedAt: updatedAt && new Date(updatedAt).toISOString(),
      latestChannelId, ...result, profile:sheet.mjProfile, events: events.slice(-40).reverse()
    };
  }

  async function exclude(playerId, eventId, excluded) {
    if (typeof eventId !== 'string' || !/^[1-9]\d{0,18}$/.test(eventId) ||
        BigInt(eventId) > 9223372036854775807n || typeof excluded !== 'boolean') {
      throw problem(400, 'Décision ou état invalide.');
    }
    const g = guild();
    const player = (await readPlayers()).find(p => p?.id && String(p.id) === playerId);
    if (!player) throw problem(404, 'Personnage introuvable.');
    await ensureSchema();
    const [modified] = await sql`WITH changed AS (
        UPDATE np_mj_resonance_events e SET excluded = ${excluded}
        FROM np_mj_dossiers d WHERE e.id = ${eventId} AND e.guild_id = ${g} AND e.player_id = ${playerId}
          AND d.id = e.source_id AND d.binding_id IS NOT NULL AND e.excluded <> ${excluded}
        RETURNING e.id
      )
      UPDATE np_mj_resonance_state SET revision = revision + 1, updated_at = now()
      WHERE guild_id = ${g} AND player_id = ${playerId} AND EXISTS (SELECT 1 FROM changed) RETURNING revision`;
    if (!modified) throw problem(409, 'Cette décision a changé. Actualise la Résonance.');
    return get(playerId, player);
  }

  return { createSchema, ensureSchema, deleteEntry, claim, finish, get, exclude };
}

module.exports = { createResonanceStore };
