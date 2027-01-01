'use strict';

const {randomUUID, createHash} = require('node:crypto');
const atlas = require('../../../assets/js/atlas-lieux');
const {isSnowflake} = require('./mj-discord');
const {words, prose} = require('./mj-ai');

const locations = new Map(atlas.places.map(place => [place.key,place]));
const statuses = new Set(['visible','clue','restricted','secret']);
const digest = value => createHash('sha256').update(value).digest('hex');
const subject = topic => digest(words(topic));
const stale = 'Le lieu a changé ou un autre MJ valide la scène. Actualise le lieu avant de continuer.';

async function createWorldSchema(sql) {
  // Current state is a compact map of normalized subject -> immutable event.
  // Non-public payloads live in a separate table never joined for narration.
  await sql`ALTER TABLE np_mj_drafts ADD COLUMN IF NOT EXISTS world_context JSONB,
    ADD COLUMN IF NOT EXISTS world_preview JSONB`;
  await sql`CREATE TABLE IF NOT EXISTS np_mj_world_places (
    guild_id TEXT NOT NULL, place_key TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 0,
    current_state JSONB NOT NULL DEFAULT '{}'::jsonb, reserved_by TEXT, reserved_until TIMESTAMPTZ,
    PRIMARY KEY (guild_id,place_key)
  )`;
  await sql`CREATE TABLE IF NOT EXISTS np_mj_world_events (
    id TEXT PRIMARY KEY, guild_id TEXT NOT NULL, place_key TEXT NOT NULL, revision INTEGER NOT NULL,
    subject TEXT NOT NULL, previous_id TEXT, visibility TEXT NOT NULL, details JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE(guild_id,place_key,revision,subject)
  )`;
  await sql`CREATE TABLE IF NOT EXISTS np_mj_world_secrets (
    event_id TEXT PRIMARY KEY REFERENCES np_mj_world_events(id) ON DELETE CASCADE,
    guild_id TEXT NOT NULL, details JSONB NOT NULL
  )`;
  await sql`CREATE TABLE IF NOT EXISTS np_mj_world_proposals (
    id TEXT PRIMARY KEY, guild_id TEXT NOT NULL, place_key TEXT NOT NULL, kind TEXT NOT NULL,
    details JSONB NOT NULL, source_key TEXT, fallback_place TEXT,
    source_id BIGINT REFERENCES np_mj_dossiers(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(), resolved BOOLEAN NOT NULL DEFAULT false,
    UNIQUE (guild_id,source_key)
  )`;
  await sql`CREATE INDEX IF NOT EXISTS np_mj_world_pending ON np_mj_world_proposals (guild_id,place_key) WHERE NOT resolved`;
  await sql`CREATE INDEX IF NOT EXISTS np_mj_world_history ON np_mj_world_events (guild_id,created_at DESC,id DESC)`;
}

function worldRules(problem) {
  const fail = msg => { throw problem(400,msg); };
  function field(value, max, optional=false) {
    if (optional && (value == null || value === '')) return '';
    if (typeof value !== 'string' || value.length > max || value.includes('\0') || !words(value)) {
      fail('Renseigne un texte valide de ' + max + ' caractères maximum.');
    }
    return prose(value,max);
  }
  function day(n) {
    if (n == null) return null;
    if (!Number.isInteger(n) || n<1 || n>99999) fail('Le jour RP doit être compris entre 1 et 99 999.');
    return n;
  }
  function base(item) {
    return {topic:field(item?.topic,64), text:field(item?.text,320), important:item.important === true, day:day(item.day)};
  }
  function fact(item, players) {
    const clean = base(item);
    const visibility = item.visibility;
    if (!statuses.has(visibility) || typeof item.important!=='boolean') fail('Précise la visibilité et l’importance de ce fait.');
    if (visibility === 'visible') return clean;
    let playerIds = [];
    if (visibility === 'restricted') {
      if (!Array.isArray(item.playerIds) || item.playerIds.length < 1 || item.playerIds.length > 100 ||
          item.playerIds.some(id=>!players.some(p=>p.id===id))) fail('Choisis les personnages qui connaissent ce fait.');
      playerIds = [...new Set(item.playerIds)];
    }
    return {...clean, playerIds, clue:field(item.clue,320,true), condition:field(item.condition,320,true)};
  }
  return {field,day,base,fact,fail};
}

function createWorldStore({sql, guild, readPlayers, problem, ensureSchema}) {
  const {field,day,fact,fail} = worldRules(problem);

  async function ensurePlace(key) {
    await sql`INSERT INTO np_mj_world_places (guild_id,place_key) VALUES (${guild()},${key})
      ON CONFLICT DO NOTHING`;
  }

  // The game clock is supplied by the MJ. Recording time only orders entries
  // which lack a campaign day. No wall-clock based advancement of the plot.
  async function read(key, players) {
    const g = guild();
    const [places, history, pending] = await Promise.all([
      sql`SELECT place_key, version, current_state FROM np_mj_world_places WHERE guild_id=${g}`,
      sql`WITH recent AS (
          SELECT id FROM np_mj_world_events WHERE guild_id=${g} ORDER BY created_at DESC,id DESC LIMIT 200
        ), selected AS (
          SELECT id FROM recent UNION
          SELECT v.value FROM np_mj_world_places p, jsonb_each_text(p.current_state) v
          WHERE p.guild_id=${g} AND p.place_key=${key}
        )
        SELECT e.id, e.place_key AS "placeKey", e.previous_id AS "previousId",
          e.visibility, e.created_at AS "createdAt", coalesce(s.details, e.details) AS data,
          (p.current_state->>e.subject IS NOT DISTINCT FROM e.id) AS active
        FROM selected r JOIN np_mj_world_events e ON e.id=r.id
        JOIN np_mj_world_places p ON p.guild_id=e.guild_id AND p.place_key=e.place_key
        LEFT JOIN np_mj_world_secrets s ON s.event_id=e.id AND s.guild_id=e.guild_id
        WHERE e.guild_id=${g} ORDER BY e.created_at DESC,e.id DESC`,
      sql`SELECT q.id, q.place_key AS "placeKey", q.kind, q.created_at AS "createdAt", q.details AS data
        FROM np_mj_world_proposals q LEFT JOIN np_mj_dossiers d ON d.id=q.source_id AND d.guild_id=q.guild_id
        LEFT JOIN np_mj_channels c ON c.watch_id=d.resonance_watch AND c.guild_id=d.guild_id AND c.active
        WHERE q.guild_id=${g} AND NOT q.resolved AND (q.kind='deferred' OR
          (d.binding_id IS NOT NULL AND c.watch_id IS NOT NULL AND coalesce(c.place_key,q.fallback_place)=q.place_key))
        ORDER BY q.created_at DESC,q.id DESC`
    ]);
    const states = new Map(places.map(p=>[p.place_key,p]));
    const all = history.map(({data,...row})=>({playerIds:[],clue:'',condition:'',participants:[],...data,...row}));
    return {
      guildId:g, placeKey:key, version:states.get(key)?.version || 0, players,
      places:atlas.places.map(({key:k})=>({key:k,count:Object.keys(states.get(k)?.current_state || {}).length,
        pending:pending.filter(q=>q.placeKey===k).length})),
      facts:all.filter(f=>f.active && f.placeKey===key), events:all.slice(0,200),
      proposals:pending.map(({data,...row})=>({participants:[],condition:'',...data,...row}))
    };
  }

  async function save(key, body, players) {
    const g = guild(), {version, proposalId=null, previousId=null} = body;
    if (body.confirmed !== true) fail('Confirme le changement du monde.');
    const data = fact(body.fact,players);
    const visibility = body.fact.visibility;
    const id = randomUUID(), hash = subject(data.topic);
    const [saved] = await sql`WITH candidate AS (
        SELECT q.id, q.details FROM np_mj_world_proposals q
        LEFT JOIN np_mj_dossiers d ON d.id=q.source_id AND d.guild_id=q.guild_id
        LEFT JOIN np_mj_channels c ON c.watch_id=d.resonance_watch AND c.guild_id=d.guild_id AND c.active
        WHERE q.guild_id=${g} AND q.place_key=${key} AND q.id=${proposalId} AND NOT q.resolved
          AND (q.kind='deferred' OR (d.binding_id IS NOT NULL AND c.watch_id IS NOT NULL
            AND coalesce(c.place_key,q.fallback_place)=q.place_key)) FOR UPDATE OF q
      ), changed AS (
        UPDATE np_mj_world_places p SET version=version+1,
          current_state=(current_state - coalesce((SELECT subject FROM np_mj_world_events
            WHERE guild_id=p.guild_id AND place_key=p.place_key AND id=${previousId}),'')) ||
            jsonb_build_object(${hash}::text,${id}::text)
        WHERE guild_id=${g} AND place_key=${key} AND version=${version}
          AND (reserved_by IS NULL OR reserved_until < now())
          AND (${proposalId}::text IS NULL OR EXISTS (SELECT 1 FROM candidate))
          AND (${previousId}::text IS NULL OR EXISTS (SELECT 1 FROM jsonb_each_text(current_state) x WHERE x.value=${previousId}))
          AND (NOT current_state ? ${hash} OR current_state->>${hash} = ${previousId})
        RETURNING version
      ), added AS (
        INSERT INTO np_mj_world_events(id,guild_id,place_key,revision,subject,previous_id,visibility,details)
        SELECT ${id},${g},${key},version,${hash},${previousId},${visibility},
          CASE WHEN ${visibility}::text='visible' THEN ${JSON.stringify(data)}::jsonb ||
            coalesce((SELECT details - ARRAY['topic','text','important','condition','day'] FROM candidate),'{}'::jsonb) END
        FROM changed RETURNING id
      ), protected AS (
        INSERT INTO np_mj_world_secrets (event_id,guild_id,details)
        SELECT id,${g},${JSON.stringify(data)}::jsonb ||
          coalesce((SELECT details - ARRAY['topic','text','important','condition','day'] FROM candidate),'{}'::jsonb)
        FROM added WHERE ${visibility}::text<>'visible'
      ), resolved AS (
        UPDATE np_mj_world_proposals SET resolved=true WHERE guild_id=${g} AND id=${proposalId}
          AND EXISTS (SELECT 1 FROM added)
      ) SELECT id FROM added`;
    if (!saved) throw problem(409,'Vérifie la version du lieu, la proposition et la rubrique à remplacer.');
  }

  async function manage(body) {
    const g = guild();
    if (!isSnowflake(g)) throw problem(503,'Configure le serveur Discord pour accéder au monde de la campagne.');
    await ensureSchema();
    const key = body.placeKey === undefined && body.action === 'world' ? 'taverne' : body.placeKey;
    if (!locations.has(key)) fail('Choisis un lieu de la campagne.');
    const players = (await readPlayers()).filter(p=>p?.id && p.name).map(p=>({id:String(p.id),name:prose(p.name,100)}));
    if (body.action === 'world') return read(key,players);
    const {action,version,id} = body;
    if (!Number.isSafeInteger(version) || version<0 || version>2147483646) fail('Version du lieu requise.');
    for (const ref of [id,body.previousId,body.proposalId]) {
      if (ref != null && (typeof ref!=='string' || !/^[a-f0-9-]{36}$/.test(ref))) fail('Référence du monde invalide.');
    }
    await ensurePlace(key);
    if (action === 'world_save') await save(key,body,players);
    else if (action === 'world_retire') {
      if (!id || body.confirmed!==true) fail('Confirme le retrait du fait.');
      const [row] = await sql`UPDATE np_mj_world_places p SET version=version+1,
          current_state=current_state - e.subject
        FROM np_mj_world_events e
        WHERE p.guild_id=${g} AND p.place_key=${key} AND p.version=${version}
          AND (p.reserved_by IS NULL OR p.reserved_until<now())
          AND e.guild_id=p.guild_id AND e.place_key=p.place_key AND e.id=${id} AND p.current_state->>e.subject=e.id
        RETURNING p.version`;
      if (!row) throw problem(409,stale);
    } else if (action === 'world_defer') {
      const data = {topic:field(body.topic,64),text:field(body.text,320),important:true,
        condition:field(body.condition,320,true),day:day(body.day)};
      const [row] = await sql`INSERT INTO np_mj_world_proposals (id,guild_id,place_key,kind,details)
        SELECT ${randomUUID()},${g},${key},'deferred',${JSON.stringify(data)}::jsonb
        FROM np_mj_world_places WHERE guild_id=${g} AND place_key=${key} AND version=${version}
        RETURNING id`;
      if (!row) throw problem(409,stale);
    } else if (action === 'world_dismiss') {
      const [row] = await sql`UPDATE np_mj_world_proposals q SET resolved=true
        FROM np_mj_world_places p WHERE q.id=${id ?? null} AND q.guild_id=${g} AND q.place_key=${key}
          AND p.guild_id=q.guild_id AND p.place_key=q.place_key AND p.version=${version}
          AND NOT q.resolved RETURNING q.id`;
      if (!row) throw problem(409,stale);
    } else fail('Action du monde inconnue.');
    return read(key,players);
  }

  async function resolvePlace(channelId, channelName) {
    const [channel] = await sql`SELECT place_key, channel_name, watch_id::text AS watch
      FROM np_mj_channels WHERE active AND guild_id=${guild()} AND channel_id=${channelId}`;
    const fallback = atlas.resolve(channel?.channel_name || channelName || '');
    const key = channel?.place_key ?? fallback;
    return locations.has(key) ? {key,fallback,watch:channel?.watch || null} : null;
  }

  // Fetch only explicitly observable state. Never add names of witnesses,
  // private hints, planned consequences or former states to the writer input.
  async function snapshot(key) {
    const rows = await sql`SELECT p.version, e.id, e.details->>'topic' AS topic, e.details->>'text' AS text
      FROM np_mj_world_places p LEFT JOIN LATERAL jsonb_each_text(p.current_state) live ON true
      LEFT JOIN np_mj_world_events e ON e.id=live.value AND e.guild_id=p.guild_id
        AND e.place_key=p.place_key AND e.visibility='visible'
      WHERE p.guild_id=${guild()} AND p.place_key=${key} ORDER BY e.revision DESC,e.id`;
    return {version:rows[0]?.version || 0, facts:rows.filter(r=>r.id).map(({id,topic,text})=>({id,topic,text,visibility:'visible'}))};
  }

  async function context(job, messages) {
    const site = await resolvePlace(job.channel_id,job.channel_name);
    if (!site || (job.automatic && site.watch!==job.automatic.watch)) return null;
    const place = locations.get(site.key);
    const {version,facts} = await snapshot(site.key);
    const terms = new Set(words(messages.slice(-5).map(m=>m.content).join(' ')).split(' ').filter(t=>t.length>=4));
    const score = f => words(f.topic+' '+f.text).split(' ').reduce((n,t)=>n+Number(terms.has(t)),0);
    const ordered = facts.sort((a,b)=>score(b)-score(a));
    const selected = [];
    let left = 3000;
    for (const fact of ordered) {
      if (selected.length >= 12) break;
      const len = fact.topic.length+fact.text.length;
      if (len <= left) { selected.push(fact); left-=len; }
    }
    return {
      ref:{placeKey:site.key,watch:site.watch,fallback:site.fallback,version,ids:selected.map(f=>f.id),warnings:[]},
      view:{placeKey:site.key,name:place.name,note:place.note || '',version,facts:selected}
    };
  }

  async function attach(rows, detail) {
    const targets = rows.filter(r=>r.world_context || (!r.recognition && r.status==='ready' && !r.outdated));
    if (!targets.length) return;
    const g = guild();
    const versions = await sql`SELECT place_key,version FROM np_mj_world_places WHERE guild_id=${g}`;
    const byPlace = new Map(versions.map(r=>[r.place_key,r.version]));
    const channels = await sql`SELECT channel_id,channel_name,place_key,watch_id::text AS watch
      FROM np_mj_channels WHERE guild_id=${g} AND active`;
    const watches = new Map(channels.map(r=>[r.channel_id,r]));
    for (const row of targets) {
      const ref = row.world_context;
      const channel = watches.get(row.channel_id);
      const key = channel?.place_key ?? atlas.resolve(channel?.channel_name || row.channel_name || '');
      // Older drafts and newly mapped channels have never seen this place.
      // Keep the text readable but require a new pass before publication.
      if (!ref) {
        const place = locations.get(key);
        if (place) row.world = {placeKey:key,name:place.name,version:byPlace.get(key) || 0,stale:true};
        continue;
      }
      const place = locations.get(ref.placeKey);
      const changed = key!==ref.placeKey || (channel?.watch || null)!==ref.watch ||
        (byPlace.get(ref.placeKey) || 0)!==ref.version;
      row.world = {placeKey:ref.placeKey,name:place.name,version:ref.version,
        stale:Boolean(changed && !row.outdated && ['ready','waiting','failed'].includes(row.status))};
      if (detail) {
        const snap = await snapshot(ref.placeKey);
        row.world.warnings = ref.warnings;
        row.world.note = place.note || '';
        row.world.facts = snap.facts.filter(f=>ref.ids.includes(f.id));
        if (snap.version!==ref.version && !row.outdated && ['ready','waiting','failed'].includes(row.status)) row.world.stale=true;
      }
    }
  }

  async function observe(job, ctx, observations, messages, links) {
    if (!ctx?.ref.watch || !Array.isArray(observations) || !observations.length) return;
    const g = guild();
    const candidates = [];
    for (const event of observations.slice(0,3)) {
      const m = messages.find(item=>item.id===event?.sourceId);
      const actor = m && links.find(b=>b.discordId===m.authorId);
      if (!actor || !isSnowflake(m.id) || !event.quote || !m.content.includes(event.quote)) continue;
      const data = {topic:field(event.topic,64),text:field(event.text,320),quote:field(event.quote,320),
        important:event.important===true,day:null,participants:[prose(actor.name,100)],channelId:job.channel_id,messageId:m.id};
      candidates.push({id:randomUUID(),data,binding:actor.bindingId,msg:m.id,ref:digest(m.id+'/'+words(data.quote))});
    }
    if (!candidates.length) return;
    await sql`INSERT INTO np_mj_world_proposals (id,guild_id,place_key,kind,details,source_key,source_id,fallback_place)
      SELECT v.id,${g},${ctx.ref.placeKey},'rp',v.data,v.ref,d.id,${ctx.ref.fallback}
      FROM jsonb_to_recordset(${JSON.stringify(candidates)}::jsonb) AS v(id text,data jsonb,binding bigint,msg text,ref text)
      JOIN np_mj_dossiers d ON d.message_id=v.msg AND d.guild_id=${g} AND d.binding_id=v.binding
        AND d.resonance_watch=${ctx.ref.watch} AND d.channel_id=${job.channel_id}
      JOIN np_mj_channels c ON c.watch_id=d.resonance_watch AND c.active AND c.guild_id=d.guild_id
      JOIN np_mj_drafts draft ON draft.id=${job.id} AND draft.status IN ('ready','waiting')
        AND draft.revision=${job.revision+1} AND draft.guild_id=d.guild_id
      WHERE strpos(d.body,v.data->>'quote')>0 AND coalesce(c.place_key,${ctx.ref.fallback})=${ctx.ref.placeKey}
      ON CONFLICT DO NOTHING`;
  }

  async function pendingCount() {
    if (!isSnowflake(guild())) return 0;
    await ensureSchema();
    const [row] = await sql`SELECT count(*)::int AS total FROM np_mj_world_proposals q
      LEFT JOIN np_mj_dossiers d ON d.id=q.source_id AND d.guild_id=q.guild_id
      LEFT JOIN np_mj_channels c ON c.watch_id=d.resonance_watch AND c.guild_id=d.guild_id AND c.active
      WHERE q.guild_id=${guild()} AND NOT q.resolved AND (q.kind='deferred' OR
        (d.binding_id IS NOT NULL AND c.watch_id IS NOT NULL AND coalesce(c.place_key,q.fallback_place)=q.place_key))`;
    return row.total;
  }

  return {manage,ensurePlace,snapshot,resolvePlace,context,attach,observe,pendingCount};
}

module.exports={createWorldSchema, createWorldStore, worldRules, digest, subject, stale};
