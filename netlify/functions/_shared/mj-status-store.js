'use strict';

const { isSnowflake } = require('./mj-discord');

const labels = {
  saignement: 'Saignement', empoisonne: 'Empoisonné', brulure: 'Brûlure', gel: 'Gel',
  etourdi: 'Étourdi', entrave: 'Entravé', aveugle: 'Aveuglé', silence: 'Silence',
  peur: 'Peur', fragilise: 'Fragilisé', renforce: 'Renforcé', inspire: 'Inspiré', blesse: 'Blessé'
};

// The source text, the AI proposal and Discord identifiers never go onto a sheet.
function prepare(source, effects) {
  const changes = [];
  for (const effect of effects) {
    if (!effect || typeof effect.playerId !== 'string' || !effect.playerId || effect.playerId.includes('\0') ||
        typeof effect.id !== 'string' || !Object.hasOwn(labels, effect.id)) continue;
    const { playerId, bindingId, messageId, id, active } = effect;
    if (source === 'mj') {
      if (typeof bindingId !== 'string' || !/^[1-9]\d{0,18}$/.test(bindingId) || typeof active !== 'boolean') continue;
    } else if (source !== 'rp' || !isSnowflake(messageId) || active !== true) continue;
    changes.push({
      player_id: playerId, ref: source === 'mj' ? bindingId : messageId, status_id: id, active, pos: changes.length,
      status: { id, desc: labels[id], source, posedBy: source === 'mj' ? 'MJ Discord' : 'RP' }
    });
  }
  return changes;
}

// Both callers expose a result CTE. Only their successful RETURNING rows
// authorize effects. Lock the exact binding again on Discord confirmation.
const fromPublication = `
  SELECT p.guild_id, e.*, p.message_id::numeric AS seq, p.updated_at AS happened_at
  FROM published p
  JOIN np_mj_bindings b ON b.guild_id = p.guild_id
  JOIN proposed e ON e.player_id = b.player_id AND e.ref = b.binding_id::text
  WHERE (SELECT ok FROM game_ready)
  FOR SHARE OF b`;
const fromCollection = `
  SELECT d.guild_id, e.*, d.message_id::numeric AS seq, d.created_at AS happened_at
  FROM inserted d
  JOIN proposed e ON e.player_id = d.player_id AND e.ref = d.message_id`;

// Append a fixed SQL fragment to the caller's statement. Keep every input as a
// bound parameter. With no effects, isolated stores need no np_store table.
function withStatusEffects(sql, source, effects, game=null) {
  const changes = prepare(source, effects);
  return (parts, ...values) => {
    const query = parts.slice();
    // On a confirmed publication, lock and compare the targeted sheets with
    // the preview. Even on a late conflict the Discord receipt must survive.
    // Only one UPDATE of np_store may run in this statement.
    if (source==='mj' && game) {
      values.unshift(JSON.stringify(game.changes),game.guild,game.customStamp);
      query.unshift(
        'WITH moves AS (SELECT * FROM jsonb_to_recordset(',
        `::jsonb) AS m(player_id text, ref text, stamp text, patch jsonb, remove text[])),
        bound AS (
          SELECT m.* FROM moves m JOIN np_mj_bindings b ON b.player_id=m.player_id
            AND b.binding_id::text=m.ref WHERE b.guild_id=`,
        ` FOR SHARE OF b
        ), registry AS (
          SELECT key,value FROM np_store WHERE key IN ('players','serments_custom') ORDER BY key FOR UPDATE
        ), game_ready AS (
          SELECT (SELECT md5(value::text) FROM registry WHERE key='serments_custom') IS NOT DISTINCT FROM `);
      query[3]=`::text AND (SELECT count(*) FROM moves) = (
            SELECT count(*) FROM bound m JOIN LATERAL (
              SELECT count(*) AS total, bool_and(md5(p.item::text)=m.stamp) AS same
              FROM registry r CROSS JOIN LATERAL jsonb_array_elements(
                CASE WHEN jsonb_typeof(r.value)='array' THEN r.value ELSE '[]'::jsonb END
              ) AS p(item) WHERE r.key='players' AND p.item->>'id'=m.player_id
            ) check_sheet ON check_sheet.total=1 AND check_sheet.same
          ) AS ok
        ), `+query[3];
    } else if (source==='mj') {
      query[0]='WITH game_ready AS (SELECT true AS ok), '+query[0];
    }
    const last = query.length - 1;
    if (!changes.length && !game) {
      query[last] += ' SELECT * FROM result';
      return sql(query, ...values);
    }
    query[last] += ', proposed AS (SELECT * FROM jsonb_to_recordset(';
    values.push(JSON.stringify(changes));
    query.push(`::jsonb) AS e(player_id text, ref text, status_id text, active boolean, pos int, status jsonb)
      ), admitted AS (${source === 'mj' ? fromPublication : fromCollection}
      ), latest AS (
        SELECT DISTINCT ON (guild_id, player_id, status_id) * FROM admitted
        ORDER BY guild_id, player_id, status_id, seq DESC, pos DESC
      ), advanced AS (
        INSERT INTO np_mj_status_clock (guild_id, player_id, status_id, last_message)
        SELECT guild_id, player_id, status_id, seq FROM latest ORDER BY guild_id, player_id, status_id
        ON CONFLICT (guild_id, player_id, status_id) DO UPDATE SET last_message = excluded.last_message
        WHERE np_mj_status_clock.last_message < excluded.last_message
        RETURNING guild_id, player_id, status_id
      ), locked AS (
        ${game ? `SELECT value FROM registry WHERE key='players'
          AND (SELECT ok FROM game_ready) AND EXISTS (SELECT 1 FROM published)` :
          `SELECT value FROM np_store WHERE key = 'players' AND jsonb_typeof(value) = 'array'
          AND (SELECT count(*) FROM advanced) > 0 FOR UPDATE`}
      ), sheets AS (
        SELECT ${game ? 'CASE WHEN m.player_id IS NULL THEN item ELSE (item - m.remove) || m.patch END AS item' : 'item'},
          ord, CASE WHEN jsonb_typeof(item->'statuts') = 'array'
          THEN item->'statuts' ELSE '[]'::jsonb END AS previous
        FROM locked CROSS JOIN LATERAL jsonb_array_elements(value) WITH ORDINALITY AS p(item, ord)
        ${game ? "LEFT JOIN bound m ON m.player_id=p.item->>'id'" : ''}
      ), edits AS (
        SELECT s.ord, l.status_id, l.active, coalesce(prior.pos, 65 + l.pos) AS pos,
          l.status || jsonb_build_object('posedAt', floor(extract(epoch FROM l.happened_at) * 1000)::bigint) AS status
        FROM latest l JOIN advanced USING (guild_id, player_id, status_id)
        JOIN sheets s ON s.item->>'id' = l.player_id
        CROSS JOIN LATERAL (
          -- The sheet editor can change a description while keeping its old source.
          -- Treat such a correction as manual. RP may only replace another RP.
          SELECT min(pos) AS pos, bool_or(coalesce(old.item->>'source', '') NOT IN ('rp', l.status->>'source')
            OR old.item->>'desc' <> l.status->>'desc') AS protected
          FROM jsonb_array_elements(s.previous) WITH ORDINALITY AS old(item, pos)
          WHERE old.item->>'id' = l.status_id
        ) prior
        WHERE prior.protected IS NOT TRUE AND jsonb_array_length(s.previous) <= 64
      ), patches AS (
        SELECT s.ord, s.previous, coalesce((
          SELECT jsonb_agg(next.status ORDER BY next.pos) FROM (
            SELECT old.status, old.pos FROM jsonb_array_elements(s.previous) WITH ORDINALITY AS old(status, pos)
            WHERE NOT EXISTS (SELECT 1 FROM edits e WHERE e.ord = s.ord AND e.status_id = old.status->>'id')
            UNION ALL
            SELECT e.status, e.pos FROM edits e WHERE e.ord = s.ord AND e.active
            ORDER BY pos LIMIT 64
          ) next
        ), '[]'::jsonb) AS statuts
        FROM sheets s WHERE EXISTS (SELECT 1 FROM edits e WHERE e.ord = s.ord)
      ), changed AS (
        SELECT ord, statuts FROM patches WHERE statuts <> previous
      ), saved AS (
        UPDATE np_store SET updated_at = now(), value = (
          SELECT jsonb_agg(CASE WHEN c.ord IS NULL THEN s.item ELSE jsonb_set(s.item, '{statuts}', c.statuts) END ORDER BY s.ord)
          FROM sheets s LEFT JOIN changed c USING (ord)
        ) WHERE key = 'players' AND EXISTS (SELECT 1 FROM ${game ? 'locked' : 'changed'})
      ) SELECT * FROM result`);
    return sql(query, ...values);
  };
}

module.exports = { withStatusEffects, labels };
