'use strict';

const groups = require('./mj-groups');
const { isSnowflake } = require('./mj-discord');

const expired = 'La scène a changé ou son suivi a été interrompu. Consulte les dernières contributions avant de répondre.';

function createScenes({ sql, guild, dossiers, ensureSchema, generate, problem, readBatch }) {
  // No raw RP, user IDs, internal grant keys or room names in the overview.
  async function tracking() {
    const g = guild();
    if (!isSnowflake(g)) return { watched: 0, linked: 0, pending: 0, errors: 0, lastSync: null };
    await ensureSchema();
    const [stats] = await sql`SELECT count(*)::int AS watched, max(c.last_sync) AS "lastSync",
        count(*) FILTER (WHERE c.error IS NOT NULL)::int AS errors,
        (SELECT count(*)::int FROM np_mj_bindings WHERE guild_id=${g}) AS linked,
        COALESCE((SELECT enabled FROM np_mj_autonomy WHERE guild_id=${g}),false) AS autonomous,
        count(*) FILTER (WHERE EXISTS (
          SELECT 1 FROM np_mj_dossiers d WHERE d.guild_id=c.guild_id AND d.resonance_watch=c.watch_id
            AND d.scene_due IS NOT NULL AND NOT d.scene_handled AND d.binding_id IS NOT NULL
        ))::int AS pending
      FROM np_mj_channels c WHERE c.guild_id=${g} AND c.active`;
    return stats;
  }

  // A fresh successful poll must have observed the whole quiet interval.
  // Read only the filtered contributions admitted by the collector, including
  // the last one. A Discord "before" request would omit that very message.
  async function next() {
    const [head] = await sql`WITH pending AS (
        SELECT d.resonance_watch, max(d.message_id::numeric)::text AS id, max(d.scene_due) AS due
        FROM np_mj_dossiers d WHERE d.guild_id=${guild()} AND d.scene_due IS NOT NULL
          AND NOT d.scene_handled AND d.binding_id IS NOT NULL AND d.resonance_watch IS NOT NULL
        GROUP BY d.resonance_watch
      )
      SELECT p.id, c.watch_id::text AS watch, c.channel_id AS channel, c.channel_name AS name,
        b.discord_id AS author, b.binding_id::text AS binding, d.created_at AS sent, c.trial,
        CASE WHEN c.trial IS NOT NULL THEN CASE WHEN c.trial->>'autonomous'='true' THEN 'trial' END
          WHEN a.enabled AND a.changed_at<=d.created_at THEN a.generation END AS policy,
        CASE WHEN c.trial IS NULL THEN a.changed_at END AS activated
      FROM pending p JOIN np_mj_channels c ON c.watch_id=p.resonance_watch
      JOIN np_mj_dossiers d ON d.guild_id=c.guild_id AND d.message_id=p.id
      JOIN np_mj_bindings b ON b.binding_id=d.binding_id
      LEFT JOIN np_mj_autonomy a ON a.guild_id=c.guild_id
      WHERE c.active AND c.error IS NULL AND c.lease IS NULL AND c.last_sync >= p.due
        AND (c.trial IS NULL OR ((c.trial->>'until')::timestamptz > now()
          AND EXISTS (SELECT 1 FROM np_mj_bindings s WHERE s.guild_id=c.guild_id AND s.binding_id=(c.trial->>'speaker')::bigint)))
        AND p.due <= now() AND c.guild_id=${guild()}
        AND NOT EXISTS (SELECT 1 FROM np_mj_drafts sending WHERE sending.guild_id=c.guild_id
          AND sending.channel_id=c.channel_id AND sending.status='sending')
      ORDER BY p.due, c.channel_id LIMIT 1`;
    return head;
  }

  async function prepare(head) {
    const g = guild();
    // An explicit manual roster also separates players while a first group
    // is still under review. Never use an unpublished passage as continuity.
    const history = await sql`SELECT scene FROM np_mj_drafts WHERE guild_id=${g}
      AND channel_id=${head.channel} AND recognition IS NULL AND (status='sent' OR
        (scene<>'{}'::jsonb AND automatic IS NULL AND status IN ('queued','generating','ready','waiting')))
      ORDER BY COALESCE(message_id,id)::numeric DESC LIMIT 100`;
    const links = await dossiers.bindings();
    const names = new Map(links.map(l => [l.bindingId, l.name]));
    if (!names.has(head.binding)) {
      // A character sheet can disappear independently of the link. Retire
      // only that speaker's pending turns, never the rest of the room.
      await sql`UPDATE np_mj_dossiers SET scene_handled=true, scene_due=NULL WHERE guild_id=${g}
        AND resonance_watch=${head.watch} AND binding_id=${head.binding} AND scene_due IS NOT NULL
        AND NOT scene_handled AND message_id::numeric <= ${head.id}::numeric`;
      return;
    }
    const grouped = Boolean(head.trial) || (history.length > 0 && Object.keys(history[0].scene).length > 0);
    let scene = head.trial ? groups.selectGroup('<@' + head.author + '>', g, links, problem)
      : grouped ? groups.resumeGroup(history, g, head.author) : {};
    let pause = null;
    if (!scene || !groups.linksUnchanged(scene, g, links)) {
      // Unknown speakers never merge established groups. Do not send the
      // ambiguous scene to either model or invalidate a disjoint group's work.
      scene = groups.selectGroup('<@' + head.author + '>', g, links, problem);
      pause = 'Groupe à préciser. Utilise /mj avec l’option groupe pour réunir les participants.';
    }
    const roster = JSON.stringify(scene);
    const scope = grouped ? Object.values(scene).map(member => member.binding).filter(Boolean) : null;
    const bindings = JSON.stringify(scope || [...names.keys()]);
    const [last] = await sql`SELECT id FROM np_mj_drafts WHERE guild_id=${g}
      AND channel_id=${head.channel} AND status='sent' AND recognition IS NULL
      AND (scene='{}'::jsonb OR ${!grouped} OR scene ?| ARRAY(SELECT jsonb_object_keys(${roster}::jsonb)))
      ORDER BY message_id::numeric DESC LIMIT 1`;
    const lines = await sql`SELECT message_id AS id, binding_id::text AS binding, NOT scene_handled AS fresh
      FROM np_mj_dossiers WHERE guild_id=${g} AND resonance_watch=${head.watch}
        AND scene_due IS NOT NULL AND binding_id IS NOT NULL AND message_id::numeric <= ${head.id}::numeric
        AND message_id::numeric > ${last?.id || '0'}::numeric
        AND (${!head.policy || !head.activated} OR created_at>=${head.activated ?? null}::timestamptz)
        AND ${bindings}::jsonb ? binding_id::text
      ORDER BY message_id::numeric DESC LIMIT 40`;
    const participants = [...new Set(lines.map(l => l.binding))].map(id => names.get(id));
    const valid = lines[0]?.id === head.id && participants.every(Boolean);
    const meta = { watch: head.watch, scope, previous: last?.id || null, lastAt: head.sent, participants, ids: lines.map(l => l.id) };
    if (head.policy && !pause) {
      meta.policy=head.policy;
      meta.fresh=lines.filter(l=>l.fresh).map(l=>l.id);
    }

    // Consume this exact window and enqueue its stable snowflake in one
    // statement. A concurrent collector cannot enqueue it twice. A newer
    // manual request takes precedence, including one already archived by staff.
    const [queued] = await sql`WITH head AS (
        SELECT message_id FROM np_mj_dossiers WHERE guild_id=${g} AND message_id=${head.id}
          AND resonance_watch=${head.watch} AND binding_id IS NOT NULL AND NOT scene_handled
          AND NOT EXISTS (SELECT 1 FROM np_mj_drafts d WHERE d.guild_id=${g}
            AND d.channel_id=${head.channel} AND d.status='sending')
        FOR UPDATE SKIP LOCKED
      ), consumed AS (
        UPDATE np_mj_dossiers SET scene_handled=true
        WHERE EXISTS (SELECT 1 FROM head) AND guild_id=${g} AND resonance_watch=${head.watch} AND scene_due IS NOT NULL
          AND binding_id IS NOT NULL AND NOT scene_handled AND message_id::numeric <= ${head.id}::numeric
          AND (CASE WHEN ${Boolean(valid)} THEN (${!grouped} OR ${bindings}::jsonb ? binding_id::text)
            ELSE message_id=${head.id} END)
        RETURNING message_id
      ), created AS (
        INSERT INTO np_mj_drafts (id, guild_id, channel_id, channel_name, requested_by, scene, automatic,
          status, error, dispatch_after)
        SELECT ${head.id}, ${g}, ${head.channel}, ${head.name}, 'veilleur', ${roster}::jsonb,
          ${JSON.stringify(meta)}::jsonb, ${pause ? 'waiting' : 'queued'}, ${pause}, now() + interval '45 seconds'
        WHERE ${Boolean(valid)} AND EXISTS (SELECT 1 FROM consumed WHERE message_id=${head.id})
          AND NOT EXISTS (
            SELECT 1 FROM np_mj_drafts d WHERE d.guild_id=${g} AND d.channel_id=${head.channel}
              AND d.recognition IS NULL
              AND (d.scene='{}'::jsonb OR ${!grouped} OR d.scene ?| ARRAY(SELECT jsonb_object_keys(${roster}::jsonb)))
              AND (d.id::numeric >= ${head.id}::numeric
                OR (d.status='uncertain' AND d.id::numeric > ${last?.id || '0'}::numeric))
          )
        ON CONFLICT DO NOTHING RETURNING id, status
      ), retired AS (
        UPDATE np_mj_drafts d SET status='archived', revision=revision+1, updated_at=now(), memory_plan=NULL
        WHERE EXISTS (SELECT 1 FROM created) AND d.guild_id=${g} AND d.channel_id=${head.channel}
          AND d.automatic IS NOT NULL AND d.id::numeric < ${head.id}::numeric
          AND d.status IN ('ready','failed','waiting','queued','generating')
          AND (d.scene='{}'::jsonb OR ${!grouped} OR d.scene ?| ARRAY(SELECT jsonb_object_keys(${roster}::jsonb)))
      )
      SELECT * FROM created`;
    return queued;
  }

  async function sync() {
    if (!isSnowflake(guild())) return;
    await ensureSchema();
    const start = Date.now();
    // Bound AI calls, even with multiple quiet channels and a long backlog.
    // The usual atomic generation claim also protects against panel retries.
    for (let n = 0; n < 3 && Date.now() - start < 95_000; n++) {
      const head = await next();
      if (!head) break;
      const job = await prepare(head);
      if (job?.status === 'queued') await generate(job.id);
    }
  }

  // Fail closed on new RP, revoked watches, deleted sources, changed
  // bindings or manual takeover. Recheck after slow model calls as well.
  async function markOutdated(rows) {
    const ids = rows.filter(r => r.automatic && !['archived','sent','uncertain'].includes(r.status)).map(r => r.id);
    if (!ids.length) return;
    const invalid = await sql`SELECT d.id FROM np_mj_drafts d
      WHERE d.guild_id=${guild()} AND d.id IN (SELECT jsonb_array_elements_text(${JSON.stringify(ids)}::jsonb))
        AND (NOT EXISTS (SELECT 1 FROM np_mj_channels c WHERE c.guild_id=d.guild_id AND c.active
          AND c.channel_id=d.channel_id AND c.watch_id=(d.automatic->>'watch')::bigint
          AND (c.trial IS NULL OR ((c.trial->>'until')::timestamptz > now()
            AND EXISTS (SELECT 1 FROM np_mj_bindings s WHERE s.guild_id=c.guild_id AND s.binding_id=(c.trial->>'speaker')::bigint))))
        OR EXISTS (
          SELECT 1 FROM jsonb_array_elements_text(d.automatic->'ids') x
          WHERE NOT EXISTS (SELECT 1 FROM np_mj_dossiers m WHERE m.guild_id=d.guild_id
            AND m.message_id=x.value AND m.binding_id IS NOT NULL
            AND m.resonance_watch=(d.automatic->>'watch')::bigint)
        ) OR EXISTS (
          SELECT 1 FROM np_mj_dossiers m WHERE m.guild_id=d.guild_id AND m.scene_due IS NOT NULL
            AND m.resonance_watch=(d.automatic->>'watch')::bigint AND m.binding_id IS NOT NULL
            AND m.message_id::numeric > d.id::numeric
            AND (d.scene='{}'::jsonb OR (d.automatic->'scope') ? m.binding_id::text)
        ) OR EXISTS (
          SELECT 1 FROM np_mj_drafts other WHERE other.guild_id=d.guild_id AND other.channel_id=d.channel_id
            AND other.recognition IS NULL AND other.id::numeric > d.id::numeric
            AND (other.scene='{}'::jsonb OR d.scene='{}'::jsonb
              OR other.scene ?| ARRAY(SELECT jsonb_object_keys(d.scene)))
        ))`;
    const stale = new Set(invalid.map(r => r.id));
    for (const row of rows) if (stale.has(row.id)) row.outdated = true;
  }

  async function verify(row) {
    if (!row.automatic) return;
    await markOutdated([row]);
    if (row.outdated) throw Object.assign(problem(409, expired), { obsolete: true });
  }

  async function messages(job, links) {
    const { ids, watch } = job.automatic;
    const lines = await sql`SELECT d.message_id AS id, d.body AS content, d.scene_reply AS "replyTo",
        d.binding_id::text AS binding
      FROM np_mj_dossiers d WHERE d.guild_id=${guild()} AND d.resonance_watch=${watch}
        AND d.channel_id=${job.channel_id} AND d.binding_id IS NOT NULL
        AND d.message_id IN (SELECT jsonb_array_elements_text(${JSON.stringify(ids)}::jsonb))
      ORDER BY d.message_id::numeric`;
    const map = new Map(links.map(l => [l.bindingId, l]));
    if (lines.length !== ids.length || lines.some(l => !map.has(l.binding))) {
      throw Object.assign(problem(409, expired), { obsolete: true });
    }
    return lines.map(({binding, ...line}) => {
      const link = map.get(binding);
      return { ...line, authorId: link.discordId, author: link.name };
    });
  }

  // Immediately before any publication. A player may have replied between polls,
  // even during memory extraction. Never advance the collector's cursor here.
  async function beforeSend(row) {
    if (!row.automatic) return;
    const [channel] = await sql`SELECT cursor_id, trial FROM np_mj_channels WHERE guild_id=${guild()}
      AND channel_id=${row.channel_id} AND active AND watch_id=${row.automatic.watch}`;
    if (!channel) throw problem(409, expired);
    const bindings = await dossiers.bindings();
    const active = new Set(bindings.map(link => link.bindingId));
    if (!groups.linksUnchanged(row.scene, row.guild_id, bindings) ||
        row.sources.some(s => s.kind === 'message' && s.bindingId && !active.has(s.bindingId))) throw problem(409, expired);
    const include = groups.permits(row.scene, row.guild_id);
    let batch;
    try {
      batch = await readBatch({guildId: row.guild_id, channelId: row.channel_id, cursor: channel.cursor_id, bindings, trial:channel.trial});
    } catch {
      throw problem(503, 'Lecture du salon indisponible. Aucun envoi effectué. Vérifie le salon avant de réessayer.');
    }
    if (batch.fullPage || batch.messages.some(m => !row.automatic.scope || include(m.discordId))) {
      throw problem(409, 'Le salon a évolué. Attends la prochaine lecture du Veilleur avant de répondre.');
    }
    await verify(row);
  }

  return { sync, tracking, markOutdated, verify, messages, beforeSend };
}

module.exports = { createScenes, expired };
