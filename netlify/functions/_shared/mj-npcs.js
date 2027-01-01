'use strict';

const {randomUUID} = require('node:crypto');
const {isSnowflake} = require('./mj-discord');
const {prose,words} = require('./mj-ai');
const {worldRules} = require('./mj-world');
const atlas = require('../../../assets/js/atlas-lieux');

const validId = id => typeof id==='string' && /^[a-f0-9-]{36}$/.test(id);
const portraits = new Set(['traveler','merchant','guard','scholar','scout','healer']);
const lives = new Set(['alive','wounded','missing','dead']);
const memories = new Set(['observed','reported','belief','lie','promise']);
const conflict = 'Ce PNJ, cette proposition ou le lieu a changé. Actualise le registre avant de continuer.';

async function createNpcSchema(sql) {
  await sql`CREATE TABLE IF NOT EXISTS np_mj_npcs (
    id TEXT PRIMARY KEY, guild_id TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1,
    name_key TEXT NOT NULL, place_key TEXT NOT NULL, profile JSONB NOT NULL,
    secret TEXT NOT NULL DEFAULT '', UNIQUE(guild_id,name_key)
  )`;
  // Versions are local to a place. A separate name lock serialises the creation
  // of new identities, including across channels situated in different places.
  await sql`CREATE TABLE IF NOT EXISTS np_mj_npc_scopes (
    guild_id TEXT NOT NULL, scope TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 0,
    reserved_by TEXT, reserved_until TIMESTAMPTZ, PRIMARY KEY (guild_id,scope)
  )`;
  await sql`CREATE TABLE IF NOT EXISTS np_mj_npc_events (
    id TEXT PRIMARY KEY, guild_id TEXT NOT NULL, npc_id TEXT NOT NULL REFERENCES np_mj_npcs(id),
    details JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;
  await sql`CREATE TABLE IF NOT EXISTS np_mj_npc_proposals (
    id TEXT PRIMARY KEY, guild_id TEXT NOT NULL, place_key TEXT NOT NULL, fallback_place TEXT,
    source_id BIGINT NOT NULL REFERENCES np_mj_dossiers(id) ON DELETE CASCADE,
    source_key TEXT NOT NULL, details JSONB NOT NULL, resolved BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE(guild_id,source_key)
  )`;
  await sql`CREATE INDEX IF NOT EXISTS np_mj_npc_pending ON np_mj_npc_proposals(guild_id) WHERE NOT resolved`;
  await sql`CREATE INDEX IF NOT EXISTS np_mj_npc_history ON np_mj_npc_events(guild_id,created_at DESC,id DESC)`;
}

function createNpcStore({sql, guild, ensureSchema, readPlayers, problem}) {
  const {field,fail}=worldRules(problem);
  const stale=()=>problem(409,conflict);
  const numberOf = (v,limit)=>Array.isArray(v) && v.length<=limit;
  const optional=(s,len=320)=>field(s,len,true);

  async function players() {
    return (await readPlayers()).filter(p=>p?.id && p.name).map(p=>({id:String(p.id),name:prose(p.name,100)}));
  }

  // This is the only query that reads the secret column, used exclusively by
  // the private register. Scene projection and publication never need it.
  async function register(roster,savedId) {
    const g=guild();
    const [rows,events,proposals]=await Promise.all([
      sql`SELECT id,revision,profile,secret FROM np_mj_npcs WHERE guild_id=${g} ORDER BY name_key`,
      sql`SELECT id, npc_id AS "npcId", details, created_at AS "createdAt"
        FROM np_mj_npc_events WHERE guild_id=${g} ORDER BY created_at DESC,id DESC LIMIT 300`,
      pending(false)
    ]);
    return {guildId:g,players:roster,...(savedId?{savedId}:{}),
      npcs:rows.map(({profile,...row})=>({...profile,...row})),
      events:events.map(({details,...row})=>({...details,...row})), proposals};
  }

  async function pending(count) {
    if (!isSnowflake(guild())) return count?0:[];
    await ensureSchema();
    const rows=await sql`SELECT q.id,CASE WHEN NOT ${count} THEN q.details END AS details,q.created_at AS "createdAt"
      FROM np_mj_npc_proposals q JOIN np_mj_dossiers d ON q.source_id=d.id AND d.guild_id=q.guild_id
      JOIN np_mj_channels c ON c.watch_id=d.resonance_watch AND c.guild_id=d.guild_id AND c.active
      WHERE q.guild_id=${guild()} AND NOT q.resolved AND d.binding_id IS NOT NULL
        AND coalesce(c.place_key,q.fallback_place)=q.place_key
      ORDER BY q.created_at DESC,q.id DESC`;
    return count?rows.length:rows.map(({details,...r})=>({...details,...r}));
  }

  function profile(input,roster,others,id,prior) {
    if (!input || !atlas.valid(input.placeKey) || !['secondary','major'].includes(input.rank) ||
        !lives.has(input.life) || !portraits.has(input.portrait||'traveler') || typeof input.locked!=='boolean') {
      fail('Vérifie le lieu, le rôle et la situation du PNJ.');
    }
    const name=field(input.name,64);
    if (roster.some(p=>words(p.name)===words(name)) || others.some(p=>p.id!==id && p.name_key===words(name))) {
      fail('Ce nom est déjà utilisé. Choisis un nom distinct pour éviter une confusion en scène.');
    }
    if (!numberOf(input.relations,100) || !numberOf(input.memories,150)) fail('Limite de 100 relations et de 150 souvenirs par PNJ.');
    const seen=new Set(), targets=new Set();
    function entryId(raw,key) {
      if (!raw) return randomUUID();
      if (!validId(raw) || seen.has(raw) || !prior?.[key].some(r=>r.id===raw)) fail('Référence de fiche inconnue.');
      seen.add(raw);
      return raw;
    }
    const relations=input.relations.map(r=>{
      const targetId=r?.targetId;
      if (typeof targetId!=='string' || targetId===id || targets.has(targetId) ||
        ![...roster,...others].some(p=>p.id===targetId)) fail('Choisis une cible distincte pour chaque relation.');
      targets.add(targetId);
      return {id:entryId(r.id,'relations'),targetId,stance:field(r.stance,80),reason:field(r.reason,320)};
    });
    const notes=input.memories.map(m=>{
      if (!memories.has(m?.kind) || typeof m.shared!=='boolean' ||
        (m.playerId && !roster.some(p=>p.id===m.playerId))) fail('Vérifie le type, le témoin et la visibilité du souvenir.');
      return {id:entryId(m.id,'memories'),kind:m.kind,text:field(m.text,320),shared:m.shared,
        ...(m.playerId?{playerId:m.playerId}:{})};
    });
    return {name,placeKey:input.placeKey,rank:input.rank,life:input.life,locked:input.locked,
      portrait:input.portrait||'traveler',role:optional(input.role,80),appearance:optional(input.appearance),
      traits:optional(input.traits),voice:optional(input.voice),goal:optional(input.goal),
      hint:optional(input.hint),relations,memories:notes};
  }

  async function ensureScopes(keys) {
    await sql`INSERT INTO np_mj_npc_scopes(guild_id,scope)
      SELECT ${guild()},value FROM jsonb_array_elements_text(${JSON.stringify(keys)}::jsonb) ORDER BY value
      ON CONFLICT DO NOTHING`;
  }

  function changes(before,after,secretChanged) {
    if (!before) return 'Création de la fiche de '+after.name+'.';
    const labels={name:'Identité',rank:'Importance',role:'Métier',traits:'Personnalité',life:'État',
      appearance:'Apparence',portrait:'Portrait',voice:'Voix',goal:'Objectif',locked:'Verrou',
      hint:'Indice',relations:'Relations',memories:'Souvenirs'};
    // JSONB does not preserve the insertion order of object keys.
    const same=(a,b)=>Array.isArray(a) ? a.length===b.length &&
      a.every((r,i)=>Object.keys({...r,...b[i]}).every(k=>r[k]===b[i][k])) : a===b;
    const different=Object.keys(labels).filter(k=>!same(before[k],after[k])).map(k=>labels[k]);
    if (before.placeKey!==after.placeKey) {
      const place=k=>atlas.places.find(p=>p.key===k)?.name;
      different.push(place(before.placeKey)+' → '+place(after.placeKey));
    }
    if (secretChanged) different.push('Secret MJ');
    return different.join(' · ') || 'Fiche vérifiée';
  }

  async function save(body,roster) {
    const g=guild(), raw=body.npc, q=body.proposalId??null;
    if (!raw || (raw.id!=null && !validId(raw.id)) || (q!==null && !validId(q))) fail('Référence de PNJ invalide.');
    const id=raw.id||randomUUID();
    const secret=optional(raw.secret,1000);
    const others=await sql`SELECT id,name_key,revision,CASE WHEN id=${id} THEN profile END AS prior,
      CASE WHEN id=${id} THEN secret<>${secret} END AS changed FROM np_mj_npcs WHERE guild_id=${g}`;
    const prev=others.find(r=>r.id===id);
    if (raw.id && (!prev || prev.revision!==raw.revision)) throw stale();
    const data=profile(raw,roster,others,id,prev?.prior);
    const keys=new Set([data.placeKey]);
    if (prev) keys.add(prev.prior.placeKey);
    if (!prev || prev.name_key!==words(data.name)) keys.add('names');
    await ensureScopes([...keys]);
    const event={kind:prev?'edit':'create',summary:changes(prev?.prior,data,prev?.changed)};
    const [row]=await sql`WITH locked AS (
      SELECT * FROM np_mj_npc_scopes WHERE guild_id=${g}
        AND scope IN (SELECT jsonb_array_elements_text(${JSON.stringify([...keys])}::jsonb))
        ORDER BY scope FOR UPDATE
    ), candidate AS (
      SELECT p.id,p.details FROM np_mj_npc_proposals p JOIN np_mj_dossiers d ON d.id=p.source_id AND d.guild_id=p.guild_id
        JOIN np_mj_channels c ON c.guild_id=d.guild_id AND c.active AND c.watch_id=d.resonance_watch
        WHERE p.guild_id=${g} AND p.id=${q} AND NOT p.resolved AND d.binding_id IS NOT NULL
          AND coalesce(c.place_key,p.fallback_place)=p.place_key
          AND ((p.details->>'npcId'=${id} AND ${prev?.prior.placeKey??null}::text=p.place_key)
            OR (p.details->>'kind'='create' AND ${!prev} AND p.place_key=${data.placeKey}))
        FOR UPDATE OF p
    ), saved AS (
      INSERT INTO np_mj_npcs(id,guild_id,name_key,place_key,profile,secret)
      SELECT ${id},${g},${words(data.name)},${data.placeKey},${JSON.stringify(data)}::jsonb,${secret}
      WHERE (SELECT count(*) FROM locked WHERE reserved_by IS NULL OR reserved_until<now())=${keys.size}
        AND (${q}::text IS NULL OR EXISTS (SELECT 1 FROM candidate))
      ON CONFLICT (id) DO UPDATE SET revision=np_mj_npcs.revision+1, name_key=excluded.name_key,
        place_key=excluded.place_key,profile=excluded.profile,secret=excluded.secret
        WHERE np_mj_npcs.guild_id=excluded.guild_id AND np_mj_npcs.revision=${prev?.revision??0}
      RETURNING id
    ), bumped AS (
      UPDATE np_mj_npc_scopes SET revision=revision+1
        WHERE guild_id=${g} AND scope IN (SELECT scope FROM locked) AND EXISTS (SELECT 1 FROM saved)
    ), closed AS (
      UPDATE np_mj_npc_proposals SET resolved=true WHERE id=${q} AND guild_id=${g} AND EXISTS (SELECT 1 FROM saved)
    ) INSERT INTO np_mj_npc_events(id,guild_id,npc_id,details)
      SELECT ${randomUUID()},${g},saved.id,${JSON.stringify(event)}::jsonb || coalesce((SELECT
        jsonb_build_object('channelId',details->>'channelId','messageId',details->>'messageId','quote',details->>'quote')
        FROM candidate),'{}'::jsonb) FROM saved RETURNING npc_id`;
    if (!row) throw stale();
    return id;
  }

  async function manage(body) {
    const g=guild();
    if (!isSnowflake(g)) throw problem(503,'Configure le serveur Discord pour utiliser le registre des PNJ.');
    await ensureSchema();
    const roster=await players();
    if (body.action==='npcs') return register(roster);
    if (body.confirmed!==true) fail('Confirme ta décision pour ce PNJ.');
    let savedId;
    if (body.action==='npc_save') {
      try { savedId=await save(body,roster); }
      catch(e) { if(e.code==='23505') throw stale(); throw e; }
    } else if (body.action==='npc_dismiss') {
      if (!validId(body.id)) fail('Proposition inconnue.');
      const [row]=await sql`UPDATE np_mj_npc_proposals SET resolved=true
        WHERE guild_id=${g} AND id=${body.id} AND NOT resolved RETURNING id`;
      if (!row) throw stale();
    } else fail('Action du registre inconnue.');
    return register(roster,savedId);
  }
  return {manage,players,ensureScopes,pendingCount:()=>pending(true)};
}
module.exports={createNpcSchema,createNpcStore,lives};
