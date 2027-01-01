'use strict';

const {randomUUID}=require('node:crypto');
const {words}=require('./mj-ai');
const {roleplayOnly}=require('./mj-narrator');
const {worldRules}=require('./mj-world');
const {majorNpc}=require('./mj-npcs-ai');

function createNpcReview({sql,guild,problem,registry,actors,dossiers}) {
  const {field,fail}=worldRules(problem);

  async function prepare(row,approved,day) {
    const ref=row.world_context;
    const items=row.world_preview.npcItems||[];
    const decisions=approved.npcDecisions===undefined?[]:approved.npcDecisions;
    if (!Array.isArray(decisions) || decisions.length!==items.length) fail('Vérifie chaque conséquence concernant un PNJ.');
    await actors.check(ref);
    const roster=await registry.players();
    if (ref.npcActors?.length) {
      const current=await dossiers.bindings(roster);
      if (ref.npcActors.some(a=>!current.some(c=>c.playerId===a.id && c.bindingId===a.grant))) throw actors.stale();
    }
    const rows=await actors.nearby(ref.placeKey);
    const changes=new Map(),events=[];
    const scopes=new Set([ref.placeKey]);
    const used=new Set();
    function log(id,kind,summary,quote,playerId) {
      events.push({id:randomUUID(),npc:id,details:{kind,summary,quote,day,channelId:row.channel_id,
        ...(kind==='create'?{name:changes.get(id).name}:{}),
        placeKey:ref.placeKey,...(playerId?{playerId}:{})}});
    }
    for (const [i,item] of items.entries()) {
      const d=decisions[i];
      if (d?.choice==='dismiss') continue;
      if (d?.choice!=='accept') fail('Confirme ou écarte chaque conséquence pour les PNJ.');
      const text=field(d.text===undefined?item.text:d.text,320);
      if ((text!==item.text || majorNpc(item)) && d.important!==true) {
        fail('Valide individuellement chaque changement important pour les PNJ.');
      }
      const {kind,playerId,value}=item;
      const key=[words(item.name),kind,playerId||'',...(['memory','promise'].includes(kind)?[words(text)]:[])].join('/');
      if (used.has(key)) fail('Plusieurs modifications concurrentes pour ce PNJ. Garde une seule proposition.');
      used.add(key);
      let id=item.npcId;
      if (kind==='create') {
        if (roster.some(r=>words(r.name)===words(item.name)) || rows.some(r=>r.name_key===words(item.name))) throw actors.stale();
        scopes.add('names');
        id=randomUUID();
        changes.set(id,{name:item.name,rank:'secondary',life:'alive',portrait:'traveler',locked:false,
          placeKey:ref.placeKey,role:value,appearance:'',voice:'',traits:'',goal:'',hint:'',memories:[],relations:[]});
      } else {
        const original=rows.find(p=>p.id===id)?.profile;
        if (!original || original.locked || !ref.npcIds?.includes(id) || original.name!==item.name) throw actors.stale();
        if (!changes.has(id)) changes.set(id,original);
      }
      const p=changes.get(id);
      if (playerId && !ref.npcActors?.some(a=>a.id===playerId)) throw actors.stale();
      if (kind==='relation') {
        if (!playerId) throw actors.stale();
        const rel=p.relations.find(r=>r.targetId===playerId);
        if (rel) Object.assign(rel,{stance:value,reason:text});
        else p.relations.push({id:randomUUID(),targetId:playerId,stance:value,reason:text});
      } else if (kind==='life') p.life=value;
      else if (kind==='goal') p.goal=text;
      else if (kind==='move') { p.placeKey=value; scopes.add(value); }
      else if (['create','promise','memory','reveal'].includes(kind)) {
        const shared=d.shared===undefined ? kind!=='reveal' : d.shared===true;
        const m={kind:kind==='promise'?'promise':'observed',text,shared,...(playerId?{playerId}:{})};
        if (!p.memories.some(o=>o.kind===m.kind && o.playerId===playerId && words(o.text)===words(text))) {
          p.memories.push({...m,id:randomUUID()});
        }
      } else fail('Conséquence PNJ inconnue.');
      if (p.memories.length>150 || p.relations.length>100) fail('Fiche pleine. Libère une place ou écarte cette proposition.');
      log(id,kind,text,item.quote,playerId);
    }
    // A named appearance is a reference for the MJ, not a new belief or a
    // change of allegiance. A dialogue alone cannot consume a favour.
    const passage=' '+words(roleplayOnly(row.draft_text))+' ';
    // A name in a feasibility ruling never initiates an encounter.
    for (const id of row.reviewed_by==='np:autonomous' ? [] : ref.npcIds||[]) {
      const p=rows.find(n=>n.id===id)?.profile;
      if (!p || changes.has(id) || !passage.includes(' '+words(p.name)+' ')) continue;
      const names=roster.filter(r=>ref.npcActors.some(a=>a.id===r.id)).map(r=>r.name);
      log(id,'encounter','Passage mentionnant '+p.name+(names.length?' · '+names.join(', '):''));
    }
    return {scopes:[...scopes],revision:ref.npcVersion||0,events,
      writes:[...changes].map(([id,profile])=>({id,profile,name_key:words(profile.name),place_key:profile.placeKey}))};
  }

  async function reserve(row,plan) {
    const g=guild(),key=row.world_context.placeKey;
    await registry.ensureScopes(plan.scopes);
    // Acquire every affected scope together, ordered, with no transaction
    // kept open across the Discord request. Moves also protect the destination.
    const leased=await sql`WITH scope_rows AS (
        SELECT * FROM np_mj_npc_scopes WHERE guild_id=${g}
          AND scope IN (SELECT jsonb_array_elements_text(${JSON.stringify(plan.scopes)}::jsonb))
          ORDER BY scope FOR UPDATE
      ) UPDATE np_mj_npc_scopes s SET reserved_by=${row.id}, reserved_until=now()+interval '3 minutes'
        WHERE s.guild_id=${g} AND s.scope IN (SELECT scope FROM scope_rows)
          AND (SELECT count(*) FROM scope_rows WHERE (reserved_by IS NULL OR reserved_until<now())
            AND (scope<>${key} OR revision=${plan.revision}))=${plan.scopes.length}
        RETURNING scope`;
    if (leased.length!==plan.scopes.length) throw actors.stale();
    if (plan.scopes.includes('names')) {
      const [collision]=await sql`SELECT 1 FROM np_mj_npcs n JOIN jsonb_to_recordset(${JSON.stringify(plan.writes)}::jsonb)
        AS w(id text,name_key text) ON n.name_key=w.name_key AND n.id<>w.id WHERE n.guild_id=${g} LIMIT 1`;
      if (collision) throw actors.stale();
    }
  }

  async function release(row) {
    await sql`UPDATE np_mj_npc_scopes SET reserved_by=NULL,reserved_until=NULL
      WHERE guild_id=${guild()} AND reserved_by=${row.id}`;
  }
  return {prepare,reserve,release};
}
module.exports={createNpcReview};
