'use strict';

const {randomUUID}=require('node:crypto');
const {roleplayOnly}=require('./mj-narrator');
const {prose,words}=require('./mj-ai');
const {digest}=require('./mj-world');
const {majorNpc}=require('./mj-npcs-ai');
const {isSnowflake}=require('./mj-discord');
const {lives}=require('./mj-npcs');
const atlas=require('../../../assets/js/atlas-lieux');

const present=p=>['alive','wounded'].includes(p.life);
const named=(normalized,key)=>key && (' '+normalized+' ').includes(' '+key+' ');
const small=(s,n)=>typeof s==='string' && s.length<=n && words(s) && !s.includes('\0') && s===prose(s,n);
const kinds=['create','memory','promise','relation','move','life','goal','reveal'];

function createNpcScenes({sql,guild,registry,problem}) {
  const stale=()=>problem(409,'Les PNJ de cette scène ont changé. Réexamine le brouillon.');
  async function version(key) {
    const [scope]=await sql`SELECT revision FROM np_mj_npc_scopes WHERE guild_id=${guild()} AND scope=${key}`;
    return scope?.revision||0;
  }
  async function nearby(key) {
    // Only the name of a remote NPC already mentioned in the scene can
    // reach the model. The remote profile and all secrets stay private.
    return sql`SELECT id,name_key,revision,CASE WHEN place_key=${key} THEN profile END AS profile
      FROM np_mj_npcs WHERE guild_id=${guild()} ORDER BY name_key`;
  }
  function project(rows,ref,players) {
    const selected=ref.npcIds.map(id=>rows.find(r=>r.id===id)).filter(r=>r?.profile&&present(r.profile));
    const targets=new Map([...selected.map(r=>[r.id,r.profile.name]),...players.map(p=>[p.id,p.name])]);
    const alone=ref.solo && players.length===1 && selected.length===1;
    return selected.map(({id,profile:p})=>({
      id,name:p.name,role:p.role,life:p.life,appearance:p.appearance,voice:p.voice,
      traits:p.traits,goal:p.goal,hint:p.hint,locked:p.locked,
      relations:p.relations.filter(r=>targets.has(r.targetId)).map(r=>({
        targetId:r.targetId,name:targets.get(r.targetId),stance:r.stance,reason:alone?r.reason:''
      })),
      memories:p.memories.filter(m=>m.shared && (!m.playerId || (alone && m.playerId===players[0].id)))
        .slice().reverse().sort((a,b)=>Number(b.kind==='promise')-Number(a.kind==='promise')).slice(0,5)
        .map(({kind,text})=>({kind,text}))
    }));
  }
  function conflicts(rows,ids,content,roster) {
    const warnings=[];
    for (const n of rows) {
      if (!named(content,n.name_key) || ids.includes(n.id)) continue;
      const label=n.profile?.name || n.name_key;
      if (roster.some(p=>words(p.name)===n.name_key)) warnings.push('Homonyme de '+label+' parmi les personnages. Vérifie son identité.');
      else if (!n.profile) warnings.push('Un PNJ cité est localisé ailleurs. Vérifie sa présence avant de le faire intervenir.');
      else if (!present(n.profile)) warnings.push(label+' est signalé '+(n.profile.life==='dead'?'mort':'disparu')+'. Vérifie ce passage.');
      else warnings.push(label+' ne figurait pas dans cette scène. Vérifie sa participation.');
    }
    return [...new Set(warnings)].slice(0,4);
  }
  async function prepareContext(ctx,job,messages,bindings,roster,previous) {
    if (!ctx) return;
    const {ref,view}=ctx;
    ref.npcVersion=await version(ref.placeKey);
    const rows=await nearby(ref.placeKey);
    const lines=messages.map(m=>({author:m.authorId,text:roleplayOnly(m.content)})).filter(l=>l.text);
    const authors=new Set(lines.map(l=>l.author));
    const involved=bindings.filter(b=>authors.has(b.discordId)).slice(0,8);
    ref.npcActors=involved.map(b=>({id:b.playerId,grant:b.bindingId}));
    const mentions=words([job.instruction,...lines.map(l=>l.text)].join(' '));
    // Silence is not proof of privacy. Withhold confidences when a group,
    // a known third party or an audience is signalled in the scene.
    const witnesses=roster.some(p=>p.name && String(p.id)!==involved[0]?.playerId && named(mentions,words(p.name))) ||
      /\b(?:temoins?|foule|groupe|public|clients|tout le monde|a la ronde|autres personnes)\b/u.test(mentions);
    ref.solo=!witnesses && authors.size===1 && involved.length===1 && Object.keys(job.scene||{}).length<=1;
    const active=rows.filter(r=>r.profile && present(r.profile) && !roster.some(p=>p.name && words(p.name)===r.name_key));
    // Carry a conversation across a reply only for the same established group.
    const continuing=previous && Object.keys(job.scene||{}).length && previous.world_context?.placeKey===ref.placeKey
      ? previous.world_context.npcIds||[] : [];
    const candidates=active.filter(r=>{
      if (named(mentions,r.name_key)) return true;
      if (continuing.includes(r.id) && named(words(previous.draft_text),r.name_key)) return true;
      const role=words(r.profile.role);
      return role.length>=4 && named(mentions,role) && active.filter(n=>words(n.profile.role)===role).length===1;
    });
    ref.npcIds=candidates.slice(0,6).map(r=>r.id);
    // A name already quoted in RP can be marked offstage without disclosing
    // the character's whereabouts, life state, relationships or private notes.
    ref.offstage=rows.filter(r=>!ref.npcIds.includes(r.id) && named(mentions,r.name_key))
      .map(r=>r.name_key).slice(0,6);
    view.offstage=ref.offstage;
    ref.npcWarnings=conflicts(rows,ref.npcIds,mentions,roster);
    if (candidates.length>6) ref.npcWarnings.push('Plus de six PNJ dans cet échange. Vérifie le groupe en scène.');
    view.npcPlayers=involved.map(b=>({id:b.playerId,name:prose(b.name,100)}));
    view.npcs=project(rows,ref,view.npcPlayers);
  }

  async function attach(rows,detail) {
    const targets=rows.filter(r=>r.world && r.world_context);
    if (!targets.length) return;
    const versions=await sql`SELECT scope,revision FROM np_mj_npc_scopes WHERE guild_id=${guild()}`;
    const map=new Map(versions.map(r=>[r.scope,r.revision]));
    const hasActors=targets.some(row=>row.world_context.npcActors?.length);
    const grants=hasActors?await sql`SELECT player_id AS id,binding_id::text AS grant_id
      FROM np_mj_bindings WHERE guild_id=${guild()}`:[];
    for (const row of targets) {
      const ref=row.world_context,view=row.world;
      const actors=ref.npcActors||[];
      const active=actors.filter(a=>grants.some(b=>b.id===a.id && b.grant_id===a.grant));
      let changed=(map.get(ref.placeKey)||0)!==(ref.npcVersion||0) || active.length!==actors.length;
      if (detail) {
        const roster=active.length?await registry.players():[];
        view.npcPlayers=roster.filter(p=>active.some(a=>a.id===p.id));
        view.offstage=ref.offstage||[];
        if (view.npcPlayers.length!==actors.length) changed=true;
        const local=ref.npcIds?.length?await nearby(ref.placeKey):[];
        view.npcs=ref.npcIds?project(local,ref,view.npcPlayers):[];
        if (view.npcs.length!==(ref.npcIds||[]).length) changed=true;
        view.npcWarnings=ref.npcWarnings||[];
      }
      if (changed && !row.outdated && ['ready','waiting','failed'].includes(row.status)) {
        view.npcStale=true;
        view.stale=true;
      }
    }
  }

  async function check(ref) {
    if (await version(ref.placeKey)!==(ref.npcVersion||0)) throw stale();
  }

  // Re-validate model output at the persistence boundary. An untrusted client
  // can reject a change or edit its prose, but can never choose a target or type.
  function candidate(item,view,rows,roster,source) {
    if (!kinds.includes(item?.kind) || !small(item.text,320) || !small(item.quote,320) ||
        !source?.includes(item.quote) || !roleplayOnly(source).includes(item.quote)) return;
    const {kind,playerId}=item;
    const actor=view.npcs.find(n=>n.id===item.npcId);
    const name=kind==='create'?item.name:actor?.name;
    if (!small(name,64) || !named(words(item.quote),words(name))) return;
    if (kind==='create') {
      if (rows.some(n=>n.name_key===words(name)) || roster.some(p=>words(p.name)===words(name))) return;
    } else if (!actor || actor.locked) return;
    if (playerId && !view.npcPlayers.some(p=>p.id===playerId)) return;
    let value;
    if (kind==='relation' || kind==='create') {
      if ((kind==='relation' && !playerId) || !small(item.value,80)) return;
      value=item.value;
    } else if (kind==='life') {
      if (!lives.has(item.value) || actor.life===item.value) return;
      value=item.value;
    } else if(kind==='move') {
      if (!atlas.valid(item.value) || item.value===view.placeKey) return;
      value=item.value;
    }
    return {kind,name,text:item.text,quote:item.quote,important:majorNpc(item),
      ...(kind!=='create'?{npcId:actor.id}:{}),...(playerId?{playerId}:{}),...(value?{value}:{})};
  }

  async function preview(row,text,raw) {
    const view=row.world;
    const rows=await nearby(view.placeKey);
    const roster=await registry.players();
    const warnings=conflicts(rows,row.world_context.npcIds||[],words(roleplayOnly(text)),roster);
    const items=[];
    for (const item of raw.slice(0,3)) {
      const valid=candidate(item,view,rows,roster,text);
      if (!valid) {warnings.push('Une conséquence PNJ reste à vérifier dans le registre.');continue;}
      if (!items.some(i=>i.kind===valid.kind && i.name===valid.name && i.playerId===valid.playerId &&
        (i.text===valid.text || !['memory','promise'].includes(i.kind)))) items.push(valid);
    }
    return {npcItems:items,npcWarnings:[...new Set(warnings)]};
  }

  async function observe(job,ctx,proposed,messages,bindings) {
    if (!ctx?.ref.watch || !Array.isArray(proposed) || !proposed.length) return;
    const {ref,view}=ctx,g=guild();
    const rows=await nearby(ref.placeKey),roster=await registry.players();
    const items=[];
    for (const p of proposed.slice(0,3)) {
      const line=messages.find(m=>m.id===p?.sourceId);
      const actor=line && bindings.find(b=>b.discordId===line.authorId);
      if (!actor || !isSnowflake(line.id)) continue;
      const valid=candidate(p,view,rows,roster,line.content);
      if (!valid) continue;
      const data={...valid,placeKey:ref.placeKey,channelId:job.channel_id,messageId:line.id};
      const key=digest([line.id,valid.kind,words(valid.name),words(valid.quote)].join('/'));
      items.push({id:randomUUID(),data,key,binding:actor.bindingId,msg:line.id});
    }
    if (!items.length) return;
    await sql`INSERT INTO np_mj_npc_proposals(id,guild_id,place_key,fallback_place,source_id,source_key,details)
      SELECT v.id,${g},${ref.placeKey},${ref.fallback},d.id,v.key,v.data
      FROM jsonb_to_recordset(${JSON.stringify(items)}::jsonb) AS v(id text,data jsonb,key text,binding bigint,msg text)
      JOIN np_mj_dossiers d ON d.message_id=v.msg AND d.guild_id=${g} AND d.binding_id=v.binding
        AND d.resonance_watch=${ref.watch} AND d.channel_id=${job.channel_id}
      JOIN np_mj_channels c ON c.watch_id=d.resonance_watch AND c.active AND c.guild_id=d.guild_id
      JOIN np_mj_drafts draft ON draft.id=${job.id} AND draft.status IN ('ready','waiting')
        AND draft.revision=${job.revision+1} AND draft.guild_id=d.guild_id
      WHERE strpos(d.body,v.data->>'quote')>0 AND coalesce(c.place_key,${ref.fallback})=${ref.placeKey}
      ON CONFLICT DO NOTHING`;
  }

  return {prepareContext,attach,check,preview,observe,nearby,stale};
}
module.exports={createNpcScenes};
