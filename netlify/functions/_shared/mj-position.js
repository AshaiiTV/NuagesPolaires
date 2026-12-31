'use strict';

const atlas = require('../../../assets/js/atlas-lieux');
const { isSnowflake } = require('./mj-discord');

// Undefined = missing sheet. Null = linked sheet, no confirmed location.
// A player's read must not create MJ tables or migrate an older installation.
async function ownPosition(sql, playerId, guildId) {
  const [sheet] = await sql`SELECT to_regclass('np_mj_dossier_position') IS NOT NULL AS ready
    FROM np_store WHERE key = 'players' AND value @> ${JSON.stringify([{ id: playerId }])}::jsonb`;
  if (!sheet) return undefined;
  if (!sheet.ready || !isSnowflake(guildId)) return null;

  // One indexed candidate per active watch. Discord order is independent of
  // worker scheduling, and an unmapped channel cannot erase a known position.
  const rows = await sql`SELECT c.channel_name, c.place_key, latest.created_at
    FROM np_mj_bindings b
    JOIN np_mj_channels c ON c.guild_id = b.guild_id AND c.active
    CROSS JOIN LATERAL (
      SELECT d.created_at, d.message_id::numeric AS sequence
      FROM np_mj_dossiers d
      WHERE d.guild_id = b.guild_id AND d.player_id = b.player_id AND d.binding_id = b.binding_id
        AND d.position_watch_id = c.watch_id AND d.channel_id = c.channel_id
        AND d.kind = 'rp' AND d.position_watch_id IS NOT NULL AND d.message_id IS NOT NULL
      ORDER BY d.message_id::numeric DESC LIMIT 1
    ) latest
    WHERE b.guild_id = ${guildId} AND b.player_id = ${playerId}
    ORDER BY latest.sequence DESC`;
  for (const row of rows) {
    const key = row.place_key ?? atlas.resolve(row.channel_name);
    if (atlas.valid(key)) return { key, at: new Date(row.created_at).toISOString() };
  }
  return null;
}

module.exports = { ownPosition };
