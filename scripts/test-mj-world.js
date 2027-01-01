'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const {createLocalApp} = require('./helpers/local-app');
const {directConsequences} = require('../netlify/functions/_shared/mj-world-actions');
const {createWorldReview,worldInput} = require('../netlify/functions/_shared/mj-world-review');
const {generateDraft}=require('../netlify/functions/_shared/mj-ai');
const id = n => String(830000000000000000n+BigInt(n));
const guildId = id(1), channelId = id(2), alice = id(3);
const text = 'Le pont vient de céder. Une lanterne éclaire le seuil.';
const bridge = {topic:'Pont',text:'Le pont vient de céder.',important:false,quote:'Le pont vient de céder.'};
const lamp = {topic:'Lanterne',text:'Une lanterne éclaire le seuil.',important:false,quote:'Une lanterne éclaire le seuil.'};
const placeKey = 'taverne';
const world = {action:'world',placeKey};
const fact = {topic:'Bar',text:'Le comptoir est en chêne.',visibility:'visible',important:false};
const change = (version,values={},opts={}) => ({
  action:'world_save',placeKey,version,confirmed:true,fact:{...fact,...values},...opts
});
const conflict = {panelStatus:409}, invalid = {panelStatus:400};

function automaticRow(excerpt,text,previous='') {
  const npc={name:'Mérén',id:'actor',life:'alive',locked:false};
  return {
    requested_by:'veilleur',automatic:{policy:'campaign',fresh:[id(25)]},revision:3,id:id(25),draft_text:text,
    world:{facts:[],npcs:[npc],npcPlayers:[{name:'Alice'}]},
    world_context:{placeKey,watch:'1',version:0,ids:[]},
    sources:[{kind:'message',id:id(25),playerId:'p_alice',bindingId:'3',label:'Alice',excerpt},
      ...(previous?[{kind:'previous',excerpt:previous}]:[])]
  };
}

test('Monde autonome, uniquement le résultat observable du geste sur un élément déjà établi',()=>{
  const examples=[
    ['Je pousse la porte.','La porte s’ouvre.','La porte est fermée.'],
    ['Je déverrouille le portail avec ma clé.','Le portail peut désormais s’ouvrir.','Le portail est verrouillé.'],
    ['Alice ferme la grille.','La grille se referme.','La grille est ouverte.'],
    ['Je coupe le fil du piège.','Le fil du piège est coupé.','Le fil du piège est tendu.'],
    ['Je désarme le piège.','Le piège est désarmé.','Le piège est armé.'],
    ['J’éteins la lanterne.','La lanterne s’éteint.','La lanterne est allumée.'],
    ['Je répare le pont.','Le pont est réparé.','Le pont est brisé.'],
    ['Je brise la vitre.','La vitre se brise.','La vitre est intacte.'],
    ['Je tente d’ouvrir la trappe.','La trappe s’ouvre.','La trappe est fermée.'],
    ['Je tire le levier.','Le levier bascule.','Le levier est abaissé.'],
    ['Je débloque la poulie.','La poulie tourne à nouveau.','La poulie est coincée.']
  ];
  for (const [act,quote,old] of examples) {
    const row=automaticRow(act,quote,old);
    const out=directConsequences(row,quote);
    assert.equal(out.items.length,1,act);
    assert.equal(out.items[0].quote,quote);
    assert.equal(out.items[0].text,quote);
    assert.equal(out.npcItems.length,0);
    assert.equal(directConsequences(row,old).items.length,0);
    assert.equal(directConsequences(automaticRow(act,quote),quote).items.length,0);
  }
});

test('Monde autonome, une rumeur, un ancien geste, un secret ou une initiative ne deviennent pas des faits',()=>{
  const open='La porte s’ouvre.', old='La porte est fermée.', push='Je pousse la porte.';
  const empty={items:[],npcItems:[]};
  for (const [act,text,prior=old] of [
    ['Je regarde la porte.',open],['Je pousse la grille.',open],['J’ouvre la porte.',open,'« La porte est fermée. »'],
    ['Si je pousse la porte.',open],['Je ne pousse pas la porte.',open],['(( Je pousse la porte. ))',open],
    ['Je pousse la porte. Je me ravise.',open],['Je pousse la porte. Je referme la porte.',open],
    ['« Je pousse la porte. »',open],['Je dis que je pousse la porte.',open],
    [push,'« La porte s’ouvre. »'],[push,'La porte s’ouvre et le bâtiment explose.'],
    [push,'La porte est brisée.'],[push,'La porte s’ouvre. La porte se ferme.'],
    [push,'La quête commence.'],[push,'La porte s’ouvre. [HRP] secret'],[push,'Une rumeur prétend que la porte s’ouvre.'],
    [push,'Une personne arrive.'],[push,'Mérén promet son aide à Alice.'],[push,'Bob · La porte s’ouvre.']
  ]) assert.deepEqual(directConsequences(automaticRow(act,text,prior),text),empty,act+' / '+text);
  const row=automaticRow(push,open);
  row.world.facts=[{topic:'Porte',visibility:'secret',text:old}];
  assert.deepEqual(directConsequences(row,open),empty);
  row.world.facts[0].visibility='visible';
  row.automatic.fresh=[id(26)];
  assert.deepEqual(directConsequences(row,open),empty);
  row.automatic.fresh=[id(25)];
  row.world.facts[0].text='La porte est ouverte.';
  assert.deepEqual(directConsequences(row,open),empty);
});

test('PNJ autonomes, une conséquence physique explicite sans création, réaction inventée ni déplacement',()=>{
  const hit='Mérén est blessé.';
  const row=automaticRow('Je frappe Mérén.',hit);
  assert.deepEqual(directConsequences(row,hit).npcItems,[{kind:'life',name:'Mérén',npcId:'actor',
    value:'wounded',quote:hit,text:hit,important:true}]);
  const healing='Mérén est guéri.';
  const care=automaticRow('Je soigne Mérén.',healing);
  care.world.npcs[0].life='wounded';
  assert.equal(directConsequences(care,healing).npcItems[0].value,'alive');
  for (const patch of [{locked:true},{life:'dead'},{life:'missing'},{life:'wounded'},{name:'Autre'}]) {
    const other=structuredClone(row);
    Object.assign(other.world.npcs[0],patch);
    assert.deepEqual(directConsequences(other,hit).npcItems,[]);
  }
  for (const [act,text] of [['Je regarde Mérén.',hit],['Je frappe Alice.',hit],['Je frappe Mérén.','Mérén meurt.'],
    ['Je soigne Mérén.',hit],['Je frappe Mérén.','Mérén se dirige vers la caserne.']]) {
    assert.deepEqual(directConsequences(automaticRow(act,text),text).npcItems,[]);
  }
});

test('Seul le visa interne du passage final autorise un remplacement automatique',async()=>{
  const text='La porte s’ouvre.';
  const row=automaticRow('Je pousse la porte.',text);
  row.world.facts=[{id:'door',topic:'Porte',text:'La porte est fermée.',visibility:'visible'}];
  row.world_context.ids=['door'];
  let saved, modelCalls=0;
  const review=createWorldReview({
    guild:()=>guildId, sql:async (_,json)=>{saved=JSON.parse(json);return [{id:row.id}];},
    world:{resolvePlace:async()=>({key:placeKey,watch:'1'}),snapshot:async()=>({facts:row.world.facts,version:0})},
    actors:{check:async()=>{},preview:async()=>({npcItems:[],npcWarnings:[]})},
    npcReview:{prepare:async()=>({})},
    problem:(status,msg)=>Object.assign(Error(msg),{panelStatus:status}),
    previewWorld:async()=>{modelCalls++;return [];}
  });
  const view=await review.preview(row,text,false,true);
  assert.equal(modelCalls,0);
  const decision=worldInput(view,text);
  assert.equal(decision.decisions[0].previousId,'door');
  assert.equal(decision.decisions[0].important,true);
  const plan=await review.prepare({...row,revision:row.revision+1,world_preview:saved},decision);
  assert.equal(plan.events[0].details.text,text);
  assert.equal(plan.events[0].previous,'door');
  assert.throws(()=>worldInput(view,'La porte reste fermée.'));
  assert.throws(()=>worldInput(structuredClone(view),text));
  view.items[0].text='Le monde est détruit.';
  assert.throws(()=>worldInput(view,text));
  const manual=await review.preview(row,text);
  assert.equal(modelCalls,1);
  assert.throws(()=>worldInput(manual,text));
});

async function fixture(t, options = {}) {
  const app = await createLocalApp({fetchImpl:async()=>{throw Error('Réseau interdit');}});
  t.after(()=>app.close());
  Object.assign(app.env,{DISCORD_GUILD_ID:guildId, DISCORD_BOT_TOKEN:'test',NP_MJ_OPENAI_API_KEY:'test'});
  const generated = [], sends = [], previews = [];
  const {createStore} = app.panel.require('./_shared/mj-store');
  const store = createStore({
    dispatch: async()=>{},
    readBatch: async()=>({messages:[]}),
    readScene: async()=>[{id:id(12),authorId:alice,author:'Alice',content:'Je cherche une lanterne.'}],
    generateDraft:async input=>{
      generated.push(input);
      if (options.generate) return options.generate(input);
      return {text,worldWarnings:options.warnings,sources:input.messages.map(m=>({
        kind:'message',id:m.id,label:'Alice',excerpt:m.content,playerId:'p_alice'
      }))};
    },
    previewWorld:async input=>{
      previews.push(input);
      if (options.unavailable) throw Error();
      return options.items || [bridge,lamp,{...lamp,quote:'Citation inventée.'}];
    },
    extractMemories:async()=>[],
    sendApproved:async msg=>{
      sends.push(msg);
      if (options.sending) await options.sending(msg);
      return {id:String(BigInt(msg.id)+1n)};
    }
  });
  async function draft(n=20,channel=channelId,channelName=placeKey) {
    await store.enqueue({id:id(n),guildId,channelId:channel,channelName,requestedBy:'mj'});
    await store.generate(id(n));
    const result = await store.get(id(n));
    assert.equal(result.status,'ready',result.error);
    return result;
  }
  async function preview(d) {
    const p = (await store.previewEffects(d)).world;
    return {ticket:p.ticket,decisions:p.items.map(i=>({...i,choice:'accept'})),additions:[],day:3};
  }
  const publish = (d,approval) => store.review({id:d.id,revision:d.revision,action:'publish',text:d.text,world:approval},'mj');
  const read = ()=>store.world(world);
  return {app,store,draft,publish,preview,read,generated,sends,previews};
}

test('Sans validation MJ, le reçu Discord lie l’état du monde et celui du PNJ aux gestes du groupe',async t=>{
  let answer=['La porte s’ouvre.','Mérén est blessé.'], refuse=false;
  const bob=id(4);
  const requests=[];
  const {app,store,read,sends,previews}=await fixture(t,{
    generate:async input=>generateDraft(input,{
      env:{NP_MJ_OPENAI_API_KEY:'test'},
      fetchImpl:async(_,opts)=>{
        const request=JSON.parse(JSON.parse(opts.body).input);
        requests.push(request);
        const resultats=answer.map(wanted=>request.choix.find(c=>c.resultat===wanted)?.code);
        const text=JSON.stringify({decision:'arbitrer',resultats});
        return {ok:true,json:async()=>({status:'completed',output:[
          {type:'message',role:'assistant',content:[{type:'output_text',text}]}
        ]})};
      }
    }),
    sending:async()=>{if(refuse) throw Object.assign(Error(),{definitelyNotSent:true});}
  });
  const old=await store.world(change(0,{topic:'Porte',text:'La porte est fermée.'}));
  const npc={name:'Mérén',role:'Marchand',placeKey,rank:'secondary',life:'alive',portrait:'merchant',
    locked:false,memories:[],relations:[],secret:'Information privée.'};
  await store.npcs({action:'npc_save',npc,confirmed:true});
  const cast=()=>store.npcs({action:'npcs'});
  const manage=body=>store.dossiers.manage(body,'admin');
  await manage({action:'dossier_link',playerId:'p_alice',discordId:alice});
  await manage({action:'dossier_link',playerId:'p_bob',discordId:bob});
  await manage({action:'dossier_watch',channelId,enabled:true,channelName:placeKey,cursor:id(10)});
  await store.setAutonomy(true);
  async function act(n,gesture,second) {
    await app.sql`UPDATE np_mj_channels SET next_poll=now()`;
    const claim=await store.dossiers.claimChannel();
    const createdAt=new Date().toISOString();
    const messages=[
      {messageId:id(n-1),discordId:alice,text:gesture,createdAt,playerId:'p_alice'},
      {messageId:id(n),discordId:bob,text:second,createdAt,playerId:'p_bob'}
    ];
    await store.dossiers.ingest(claim,{cursor:id(n),messages});
    await app.sql`UPDATE np_mj_dossiers SET scene_due=now()-interval '2 seconds' WHERE scene_due IS NOT NULL`;
    await app.sql`UPDATE np_mj_channels SET last_sync=now(),error=NULL`;
    await store.syncScenes();
    return store.get(id(n));
  }
  const first=await act(21,'Je pousse la porte.','Je frappe Mérén.');
  assert.equal(first.status,'sent',first.error);
  assert.equal(sends[0].content,'Alice · La porte s’ouvre.\nBob · Mérén est blessé.');
  assert.doesNotMatch(JSON.stringify(requests),/Information privée/);
  assert.equal(previews.length,0);
  const next=await read();
  assert.equal(next.facts.length,1);
  assert.equal(next.facts[0].previousId,old.facts[0].id);
  assert.equal(next.facts[0].text,'La porte s’ouvre.');
  assert.equal(next.facts[0].messageId,id(22));
  const actors=await cast();
  assert.equal(actors.npcs[0].life,'wounded');
  assert.equal(actors.npcs[0].secret,npc.secret);
  assert.equal(actors.events[0].messageId,id(22));
  assert.equal(actors.events[0].quote,'Mérén est blessé.');
  answer=['La porte se referme.','Mérén est guéri.'];
  refuse=true;
  const refused=await act(31,'Je ferme la porte.','Je soigne Mérén.');
  assert.notEqual(refused.status,'sent');
  assert.equal(sends.length,2);
  assert.equal((await read()).version,next.version);
  assert.equal((await cast()).npcs[0].life,'wounded');
  refuse=false;
  const accepted=await act(41,'Je referme la porte.','Je soigne Mérén.');
  assert.equal(accepted.status,'sent',accepted.error);
  assert.equal((await read()).facts[0].text,'La porte se referme.');
  assert.equal((await cast()).npcs[0].life,'alive');
});

test('Monde privé du serveur, lieux Atlas, corrections, retrait et journal',async t=>{
  const {app,store,read,sends} = await fixture(t);
  const call = async (role,body)=>app.call('mj-panel',body,await app.cookie(role));
  assert.equal((await call('alice',world)).status,403);
  assert.equal((await call('alice',change(0))).status,403);
  const initial = await call('mj',world);
  assert.equal(initial.status,200);
  assert.equal(initial.data.places.length,15);
  assert.equal(initial.data.version,0);
  assert.equal((await call('mj',change(0,{}, {confirmed:false}))).status,400);
  assert.equal((await call('mj',{...world,placeKey:'inconnu'})).status,400);
  const response = await call('admin',change(0,{day:7}));
  assert.equal(response.status,200);
  const first = response.data.facts[0];
  assert.equal(first.day,7);
  await assert.rejects(store.world(change(0,{topic:'Autre'})),conflict);
  await assert.rejects(store.world(change(1,{topic:'BÂR'})),conflict);
  const next = await store.world(change(1,{text:'Le comptoir est en pin.'},{previousId:first.id}));
  assert.equal(next.events.length,2);
  assert.equal(next.facts.length,1);
  assert.equal(next.facts[0].previousId,first.id);
  assert.equal(next.events.find(e=>e.id===first.id).active,false);
  const archive = await store.world({action:'world_retire',placeKey,version:2,id:next.facts[0].id,confirmed:true});
  assert.equal(archive.facts.length,0);
  assert.equal(archive.events.length,2);
  assert.equal(archive.version,3);
  app.env.DISCORD_GUILD_ID=id(9);
  assert.equal((await read()).events.length,0);
  assert.equal(sends.length,0);
});

test('Les indices, conditions, faits privés et rappels ne quittent jamais le registre MJ',async t=>{
  const {app,store,draft,generated,previews,preview,sends} = await fixture(t);
  await store.world(change(0));
  await assert.rejects(store.world(change(1,{visibility:'restricted',playerIds:['inconnu']})),invalid);
  for (const [i,visibility] of ['secret','clue','restricted'].entries()) {
    await store.world(change(i+1,{topic:'Privé '+i,text:'Lettre sous le plancher.',visibility,
      clue:'Une planche sonne creux.',condition:'Inspecter le sol.',playerIds:['p_alice']}));
  }
  const privateRows = await app.sql`SELECT details FROM np_mj_world_events WHERE visibility<>'visible'`;
  assert.equal(privateRows.length,3);
  assert.ok(privateRows.every(e=>e.details===null));
  const pending = await store.world({action:'world_defer',version:4,placeKey,topic:'Veillée',
    text:'La lanterne s’éteindra.',day:2,condition:'Au lever du jour.'});
  assert.equal(pending.version,4);
  assert.equal(pending.proposals.length,1);
  assert.equal(await store.worldPending(),1);
  const d = await draft();
  await preview(d);
  assert.equal(generated[0].world.facts.length,1);
  assert.equal(generated[0].world.facts[0].topic,fact.topic);
  assert.doesNotMatch(JSON.stringify([generated,previews,d,await store.list()]),/Privé|plancher|planche|Inspecter|Veillée|éteindra|lever du jour/);
  const opts = {proposalId:pending.proposals[0].id};
  const resolved = await store.world(change(4,{topic:'Veillée',text:'La lanterne est éteinte.'},opts));
  assert.equal(resolved.proposals.length,0);
  assert.equal(await store.worldPending(),0);
  await assert.rejects(store.world(change(5,{topic:'Contrefaçon'},opts)),conflict);
  assert.equal(sends.length,0);
});

test('Publication relue, arbitrage majeur, verrou intersalons puis écriture atomique au reçu',async t=>{
  const {store,draft,publish,preview,read,sends} = await fixture(t,{sending:async()=>{
    assert.equal((await read()).facts.length,0);
    await assert.rejects(store.world(change(0)),conflict);
  }});
  let d = await draft();
  const parallel = await draft(30,id(4));
  let p = await preview(d);
  assert.equal(p.decisions.length,2);
  assert.equal(p.decisions[0].important,true);
  assert.equal(p.decisions[1].important,false);
  p.decisions[0].important=false;
  await assert.rejects(publish(d,p),invalid);
  assert.equal(sends.length,0);
  d = await store.get(d.id);
  p = await preview(d);
  p.decisions[1].choice='dismiss';
  p.additions.push({topic:'Seuil',text:'Le seuil est éclairé.',important:true});
  assert.equal((await publish(d,p)).status,'sent');
  const result = await read();
  assert.equal(result.version,1);
  assert.equal(result.facts.length,2);
  assert.ok(result.facts.every(f=>f.messageId===id(21) && f.day===3 && f.participants[0]==='Alice'));
  assert.ok(!result.facts.some(f=>f.topic===lamp.topic));
  await assert.rejects(publish(d,p),conflict);
  const stale = await store.get(parallel.id);
  assert.equal(stale.outdated,true);
  assert.equal(stale.world.stale,true);
  await assert.rejects(preview(stale),conflict);
  await assert.rejects(publish(stale),conflict);
  const queued = await store.review({id:stale.id,revision:stale.revision,action:'retry'},'mj');
  assert.equal(queued.status,'queued');
  await store.generate(queued.id);
  assert.equal((await store.get(queued.id)).world.facts.length,2);
  assert.equal(sends.length,1);
});

test('Le visa porte sur le texte final et une seule prévisualisation, y compris les alertes',async t=>{
  const {store,draft,publish,preview,sends,read} = await fixture(t,{warnings:[{topic:'Bar'}]});
  let d = await draft();
  const a = await preview(d);
  await preview(d);
  await assert.rejects(publish(d,{...a,reviewed:true}),conflict);
  d = await store.get(d.id);
  await assert.rejects(publish({...d,text:'Texte changé après relecture.'},{...await preview(d),reviewed:true}),conflict);
  d = await store.get(d.id);
  assert.equal(d.text,text);
  await assert.rejects(publish(d,await preview(d)),invalid);
  assert.equal(sends.length,0);
  assert.equal((await read()).facts.length,0);
});

test('Aucune conséquence sans accusé de réception et aucune seconde publication en cas de doute',async t=>{
  let definite=true;
  const {store,draft,publish,preview,read,sends} = await fixture(t,{sending:async()=>{throw Object.assign(Error(),{definitelyNotSent:definite});}});
  const d = await draft();
  const refused = await publish(d,await preview(d));
  assert.equal(refused.status,'ready');
  definite=false;
  const uncertain = await publish(refused,await preview(refused));
  assert.equal(uncertain.status,'uncertain');
  await assert.rejects(publish(uncertain),conflict);
  assert.equal((await read()).events.length,0);
  await store.world(change(0));
  assert.equal(sends.length,2);
});

test('Analyse indisponible, relecture manuelle et envoi possible sans modifier le lieu',async t=>{
  const {store,draft,publish,preview,sends,read} = await fixture(t,{unavailable:true});
  let d = await draft();
  const {world:result} = await store.previewEffects(d);
  assert.ok(result.unavailable);
  await assert.rejects(publish(d,{ticket:result.ticket,decisions:[]}),invalid);
  d = await store.get(d.id);
  assert.equal((await publish(d,{...await preview(d),reviewed:true})).status,'sent');
  assert.equal(sends.length,1);
  assert.equal((await read()).version,0);
});

test('Le Veilleur peut laisser jouer et proposer un fait sourcé, même sans narration',async t=>{
  const {app,store,read,generated,sends} = await fixture(t,{generate:async input=>{
    assert.equal(input.world.placeKey,placeKey);
    const observation={...lamp,sourceId:input.messages.at(-1).id};
    throw Object.assign(Error(),{waiting:true,panelMessage:'Aux joueurs.',
      worldObservations:[observation,observation,{...bridge,sourceId:observation.sourceId}]});
  }});
  const manage = body=>store.dossiers.manage(body,'admin');
  const watch = enabled=>manage({action:'dossier_watch',channelId,enabled,channelName:'auberge',cursor:id(10)});
  const map = key=>manage({action:'dossier_place',channelId,placeKey:key});
  await manage({action:'dossier_link',playerId:'p_alice',discordId:alice});
  await watch(true);
  await map(placeKey);
  async function act(n) {
    await app.sql`UPDATE np_mj_channels SET next_poll=now()`;
    const claim=await store.dossiers.claimChannel();
    const m={messageId:id(n),discordId:alice,text:lamp.quote,createdAt:new Date().toISOString(),playerId:'p_alice'};
    assert.equal(await store.dossiers.ingest(claim,{cursor:m.messageId,messages:[m]}),1);
    await app.sql`UPDATE np_mj_dossiers SET scene_due=now()-interval '2 seconds' WHERE scene_due IS NOT NULL`;
    await app.sql`UPDATE np_mj_channels SET last_sync=now(), error=NULL`;
    await store.syncScenes();
    const d = await store.get(id(n));
    assert.equal(d.status,'waiting',d.error);
  }
  await act(24);
  assert.equal(generated.length,1);
  const pending = await read();
  assert.equal(pending.proposals.length,1);
  assert.equal(pending.facts.length,0);
  const q = pending.proposals[0];
  assert.equal(q.quote,lamp.quote);
  assert.equal(q.messageId,id(24));
  assert.equal(q.participants[0],'Alice');
  const panel = await app.call('mj-panel',{action:'list'},await app.cookie('mj'));
  assert.equal(panel.data.configuration.worldPending,1);
  const approve = change(0,lamp,{proposalId:q.id});
  await map('caserne');
  assert.equal(await store.worldPending(),0);
  await assert.rejects(store.world(approve),conflict);
  await map(null);
  assert.equal(await store.worldPending(),0);
  await assert.rejects(store.world(approve),conflict);
  await map(placeKey);
  const result = await store.world(approve);
  assert.equal(result.facts[0].quote,lamp.quote);
  assert.equal(result.facts[0].messageId,id(24));
  assert.equal(result.facts[0].participants[0],'Alice');
  assert.equal(await store.worldPending(),0);
  await act(32);
  assert.equal(generated[1].world.facts[0].text,lamp.text);
  await watch(false);
  assert.equal(await store.worldPending(),0);
  assert.equal((await read()).facts.length,1);
  assert.equal(sends.length,0);
});

test('Remplacer une rubrique exige son identifiant courant, une rubrique privée reste protégée',async t=>{
  const {store,draft,publish,preview,read,sends} = await fixture(t,{items:[lamp]});
  const old = await store.world(change(0,{topic:lamp.topic}));
  const d = await draft();
  const p = await preview(d);
  assert.equal(p.decisions[0].previousId,old.facts[0].id);
  assert.equal(p.decisions[0].important,true);
  assert.equal((await publish(d,p)).status,'sent');
  const after = await read();
  assert.equal(after.facts.length,1);
  assert.equal(after.facts[0].previousId,old.facts[0].id);
  await store.world(change(2,{topic:lamp.topic,visibility:'secret'},{previousId:after.facts[0].id}));
  const another = await draft(30,id(4));
  await assert.rejects(publish(another,await preview(another)),conflict);
  assert.equal((await read()).facts[0].visibility,'secret');
  assert.equal(sends.length,1);
});

test('Un salon sans correspondance exacte garde le parcours normal et les rappels restent privés',async t=>{
  const {store,draft,publish,previews,sends} = await fixture(t);
  const d = await draft(20,channelId,'près de la taverne');
  assert.equal(d.world,undefined);
  assert.equal((await store.previewEffects(d)).world,undefined);
  assert.equal(previews.length,0);
  const pending = await store.world({action:'world_defer',version:0,placeKey,topic:'Veillée',text:'Extinction.'});
  await store.world({action:'world_dismiss',version:0,placeKey,id:pending.proposals[0].id});
  assert.equal(await store.worldPending(),0);
  assert.equal((await publish(d)).status,'sent');
  assert.equal(sends.length,1);
});

test('Un salon nouvellement associé et un ancien brouillon doivent être réexaminés',async t=>{
  const {app,store,draft,publish,preview,sends} = await fixture(t);
  const old = await draft(30,id(7));
  await app.sql`UPDATE np_mj_drafts SET world_context=NULL WHERE id=${old.id}`;
  assert.equal((await store.get(old.id)).world.stale,true);
  await assert.rejects(publish(old),conflict);
  const manual = await draft(20,channelId,'auberge');
  await store.dossiers.manage({action:'dossier_watch',channelId,enabled:true,channelName:'auberge',cursor:id(10)},'admin');
  await store.dossiers.manage({action:'dossier_place',channelId,placeKey},'admin');
  const outdated = await store.get(manual.id);
  assert.equal(outdated.world.stale,true);
  await assert.rejects(publish(manual),conflict);
  await store.review({action:'retry',id:manual.id,revision:manual.revision},'mj');
  await store.generate(manual.id);
  const updated = await store.get(manual.id);
  assert.equal(updated.world.placeKey,placeKey);
  assert.equal(updated.outdated,false);
  await preview(updated);
  assert.equal(sends.length,0);
});
