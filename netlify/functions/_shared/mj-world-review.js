'use strict';

const {randomUUID} = require('node:crypto');
const {digest,subject,stale,worldRules} = require('./mj-world');
const {words,prose} = require('./mj-ai');
const {major} = require('./mj-world-ai');
const {directConsequences} = require('./mj-world-actions');

// Only an internal preview built from this turn can consent to a change.
// In particular an AI/manual preview, a JSON copy or a different passage
// cannot be approved by taking one of its quotes out of context.
const verified = new WeakMap();
function worldInput(preview,text) {
  if (!preview) return;
  if (verified.get(preview)!==digest(JSON.stringify([text,preview]))) {
    throw new Error('Cet aperçu ne correspond pas au tour autonome.');
  }
  const {ticket,items,npcItems}=preview;
  const decisions=items.map(({topic,text,previousId})=>({choice:'accept',topic,text,important:true,previousId}));
  const npcDecisions=npcItems.map(()=>({choice:'accept',important:true}));
  return {ticket,decisions,npcDecisions};
}

function createWorldReview({sql,guild,world,problem,previewWorld,actors,npcReview}) {
  const {base,field,day,fail} = worldRules(problem);
  const conflict = () => problem(409,'L’aperçu ou le lieu a changé. Vérifie à nouveau les conséquences avant de publier.');

  async function current(row) {
    const ref = row.world_context;
    const site = await world.resolvePlace(row.channel_id,row.channel_name);
    if (!site || site.key!==ref.placeKey || site.watch!==ref.watch) throw conflict();
    const snap = await world.snapshot(site.key);
    if (snap.version!==ref.version) throw conflict();
    await actors.check(ref);
    return snap.facts;
  }

  async function preview(row,text,mechanical=false,autonomous=false) {
    if (!row.world_context || row.recognition) return;
    const facts = await current(row);
    const ref = row.world_context;
    const items = [];
    let npc={npcItems:[],npcWarnings:[]};
    let unavailable = false;
    try {
      const result = autonomous ? directConsequences(row,text) : mechanical ? [] : await previewWorld({text,world:row.world});
      const proposed = Array.isArray(result)?result:result?.items;
      if (!Array.isArray(proposed)) throw Error();
      npc=await actors.preview(row,text,result.npcItems||[]);
      for (const item of proposed.slice(0,5)) {
        const {topic,text:description} = base(item);
        const quote = field(item.quote,320);
        if (!text.includes(quote)) continue;
        const old = facts.find(f=>subject(f.topic)===subject(topic));
        if (old && (old.text===description || !ref.ids.includes(old.id))) continue;
        if (items.some(e=>subject(e.topic)===subject(topic))) continue;
        const important = item.important!==false || !!old || major.test(words([topic,description,quote].join(' ')));
        items.push({topic,text:description,important,quote,...(old?{previousId:old.id}:{})});
      }
    } catch {
      items.length=0;
      npc={npcItems:[],npcWarnings:[]};
      unavailable=true;
    }
    await current(row);
    const view = {ticket:randomUUID(),items,unavailable,...npc};
    const stored = {...view,hash:digest(text),revision:row.revision};
    const [saved] = await sql`UPDATE np_mj_drafts SET world_preview=${JSON.stringify(stored)}::jsonb
      WHERE guild_id=${guild()} AND id=${row.id} AND status='ready' AND revision=${row.revision}
      RETURNING id`;
    if (!saved) throw conflict();
    if (autonomous && !unavailable && !npc.npcWarnings.length && !ref.warnings?.length && !ref.npcWarnings?.length &&
        row.automatic?.policy && row.requested_by==='veilleur' && row.draft_text===text) {
      verified.set(view,digest(JSON.stringify([text,view])));
    }
    return view;
  }

  async function prepare(row,approved) {
    if (!row.world_context) {
      if (await world.resolvePlace(row.channel_id,row.channel_name)) throw conflict();
      if (approved!=null) fail('Cette scène ne possède pas de lieu reconnu.');
      return null;
    }
    const p = row.world_preview;
    const ref = row.world_context;
    if (!p || approved?.ticket!==p.ticket || p.revision!==row.revision-1 || p.hash!==digest(row.draft_text)) throw conflict();
    if ((p.unavailable || ref.warnings?.length || ref.npcWarnings?.length || p.npcWarnings?.length) &&
      approved.reviewed!==true) fail('Vérifie les conséquences et les alertes du lieu et des PNJ.');
    const {decisions,additions=[]} = approved;
    if (!Array.isArray(decisions) || decisions.length!==p.items.length || !Array.isArray(additions) || additions.length>5) {
      fail('Vérifie chaque conséquence proposée.');
    }
    const rpDay = day(approved.day);
    const facts = await current(row);
    const map = {};
    const events = [];
    const participants = [...new Set(row.sources.filter(s=>s.kind==='message' && s.playerId).map(s=>prose(s.label,100)))];
    function include(decision,item) {
      const {topic,text} = base(decision);
      const key = subject(topic);
      const changed = !item || topic!==item.topic || text!==item.text;
      const important = changed || item.important || decision.important===true;
      if (important && decision.important!==true) fail('Confirme individuellement chaque modification importante.');
      if (map[key] || events.length>=5) fail('Conserve au plus cinq rubriques distinctes.');
      const old = facts.find(f=>subject(f.topic)===key);
      if ((decision.previousId ?? null)!==(old?.id ?? null) || (old && !ref.ids.includes(old.id))) {
        throw problem(409,'Cette rubrique existe déjà ou a changé. Consulte la Mémoire du monde.');
      }
      const id = randomUUID();
      map[key] = id;
      events.push({id,subject:key,previous:old?.id || null,details:{
        topic,text,important,day:rpDay,participants,channelId:row.channel_id,...(item ? {quote:item.quote} : {})
      }});
    }
    p.items.forEach((item,i)=>{
      const decision = decisions[i];
      if (decision?.choice==='dismiss') return;
      if (decision?.choice!=='accept') fail('Confirme ou écarte chaque conséquence.');
      include(decision,item);
    });
    additions.forEach(a=>include(a,null));
    const npc=await npcReview.prepare(row,approved,rpDay);
    return {key:ref.placeKey,version:ref.version,map,events,npc};
  }

  // Serialise publications across different threads mapped to the same place.
  // Never hold a PostgreSQL connection while waiting for Discord.
  async function reserve(row,plan) {
    if (!plan) return;
    await current(row);
    await world.ensurePlace(plan.key);
    const [reserved] = await sql`UPDATE np_mj_world_places p SET reserved_by=${row.id},
        reserved_until=now()+interval '3 minutes'
      WHERE guild_id=${guild()} AND place_key=${plan.key} AND version=${plan.version}
        AND (reserved_by IS NULL OR reserved_until<now())
        AND EXISTS (SELECT 1 FROM np_mj_drafts d WHERE d.id=${row.id} AND d.guild_id=p.guild_id
          AND d.status='sending' AND d.revision=${row.revision})
        AND NOT EXISTS (SELECT 1 FROM jsonb_to_recordset(${JSON.stringify(plan.events)}::jsonb)
            AS v(subject text, previous text) WHERE (p.current_state->>v.subject) IS DISTINCT FROM v.previous)
      RETURNING version`;
    if (!reserved) throw problem(409,stale+' Vérifie aussi les rubriques privées dans Monde.');
    await npcReview.reserve(row,plan.npc);
  }

  async function release(row) {
    if (row.world_context) await npcReview.release(row);
    if (row.world_context) await sql`UPDATE np_mj_world_places SET reserved_by=NULL,reserved_until=NULL
      WHERE guild_id=${guild()} AND place_key=${row.world_context.placeKey} AND reserved_by=${row.id}`;
  }

  return {preview,prepare,reserve,release};
}

module.exports={createWorldReview,worldInput};
