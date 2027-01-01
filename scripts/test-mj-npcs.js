'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const {createLocalApp}=require('./helpers/local-app');
const id=n=>String(830000000000000000n+BigInt(n));
const guildId=id(1),channelId=id(2),alice=id(3),bob=id(4),placeKey='taverne';
const merchant={
  name:'Mérén',role:'Marchand',placeKey,rank:'major',life:'alive',portrait:'merchant',
  traits:'Reste prudent.',voice:'Pose des questions.',goal:'Retrouver sa caravane.',hint:'Une bague rayée.',
  locked:false,secret:'La relique est fausse.',memories:[],relations:[]
};
const link={targetId:'p_alice',stance:'Reconnaissant',reason:'Elle l’a sauvé du feu.'};
const promise='Mérén promet son aide à Alice.';
const invalid={panelStatus:400},conflict={panelStatus:409};
const post=(n,content,person=alice)=>({id:id(n),authorId:person,author:person===alice?'Alice':'Bob',content});
const candidates=[{name:merchant.name,kind:'promise',quote:promise,text:promise,playerId:'p_alice',important:false}];
const saving=(npc,extra)=>({action:'npc_save',npc,confirmed:true,...extra});

async function fixture(t,opt={}) {
  const app=await createLocalApp({fetchImpl:async()=>{throw Error('Réseau interdit');}});
  t.after(()=>app.close());
  Object.assign(app.env,{DISCORD_GUILD_ID:guildId,DISCORD_BOT_TOKEN:'test',NP_MJ_OPENAI_API_KEY:'test'});
  const generated=[],previews=[],sends=[];
  const {createStore}=app.panel.require('./_shared/mj-store');
  const store=createStore({
    dispatch:async()=>{},readBatch:async()=>({messages:[]}),
    readScene:async()=>opt.lines||[post(14,'Mérén, puis-je consulter ce registre ?')],
    generateDraft:async input=>{
      generated.push(input);
      if (opt.generate) return opt.generate(input);
      return {text:opt.text||promise,sources:input.messages.map(m=>({kind:'message',id:m.id,label:m.author,
        excerpt:m.content,playerId:m.authorId===alice?'p_alice':'p_bob'}))};
    },
    previewWorld:async input=>{
      previews.push(input);
      const npc=input.world.npcs[0];
      return {items:opt.world||[],npcItems:(opt.items||candidates).map(item=>({
        ...(item.kind!=='create'?{npcId:npc?.id}:{}),...item}))};
    },
    extractMemories:async()=>[],
    sendApproved:async input=>{
      sends.push(input);
      if (opt.onSend) await opt.onSend(input);
      return {id:String(BigInt(input.id)+1n)};
    }
  });
  const manage=body=>store.dossiers.manage(body,'admin');
  await manage({action:'dossier_link',playerId:'p_alice',discordId:alice});
  await manage({action:'dossier_link',playerId:'p_bob',discordId:bob});
  const read=()=>store.npcs({action:'npcs'});
  async function save(npc,extra) {
    const data=await store.npcs(saving(npc,extra));
    return data.npcs.find(n=>n.id===data.savedId);
  }
  async function draft(n=20,channel=channelId,channelName=placeKey) {
    await store.enqueue({id:id(n),guildId,channelId:channel,channelName,requestedBy:'mj'});
    await store.generate(id(n));
    const d=await store.get(id(n));
    assert.equal(d.status,'ready',d.error);
    return d;
  }
  async function preview(d) {
    const p=(await store.previewEffects(d)).world;
    return {ticket:p.ticket,decisions:p.items.map(i=>({...i,choice:'accept'})),day:18,
      npcDecisions:p.npcItems.map(i=>({choice:'accept',text:i.text,important:i.important}))};
  }
  const publish=(d,world)=>store.review({id:d.id,revision:d.revision,action:'publish',text:d.text,world},'mj');
  return {app,store,manage,save,read,draft,preview,publish,sends,generated,previews};
}

test('PNJ réservés aux MJ, versions, identité unique et cloisonnement des serveurs',async t=>{
  const {app,save,read,sends}=await fixture(t);
  const call=async (who,body)=>app.call('mj-panel',body,await app.cookie(who));
  for (const role of ['alice','designer']) {
    assert.equal((await call(role,{action:'npcs'})).status,403);
    assert.equal((await call(role,saving(merchant))).status,403);
  }
  assert.equal((await call('admin',saving(merchant,{confirmed:false}))).status,400);
  const first=await call('mj',saving(merchant));
  assert.equal(first.status,200,first.data.error);
  const m=first.data.npcs[0];
  assert.equal(m.secret,merchant.secret);
  assert.equal(m.revision,1);
  assert.equal(first.data.savedId,m.id);
  await assert.rejects(save({...merchant,name:'MEREN'}),invalid);
  await assert.rejects(save({...merchant,name:'Alice'}),invalid);
  await assert.rejects(save({...m,placeKey:'inconnu'}),invalid);
  await assert.rejects(save({...m,relations:[{...link,targetId:m.id}]}),invalid);
  await assert.rejects(save({...m,relations:[link,link]}),invalid);
  const ally=await save({...merchant,name:'Alix'});
  const edit=await save({...m,relations:[link,{...link,targetId:ally.id}]});
  assert.equal(edit.revision,2);
  assert.equal(edit.relations.length,2);
  await assert.rejects(save(m),conflict);
  const rename=await save({...edit,name:'Mérén du gué'});
  assert.equal(rename.relations[0].id,edit.relations[0].id);
  assert.equal((await read()).events.length,4);
  app.env.DISCORD_GUILD_ID=id(9);
  assert.equal((await read()).npcs.length,0);
  await assert.rejects(save(rename),conflict);
  assert.equal(sends.length,0);
});

test('Discrétion des souvenirs, liens orientés, interlocuteurs et témoins',async t=>{
  const opt={};
  const {save,draft,generated,preview,previews,store}=await fixture(t,opt);
  const friend=await save({...merchant,name:'Luc',role:'Garde'});
  await save({...merchant,relations:[link,{targetId:friend.id,stance:'Ami',reason:'La patrouille.'}],memories:[
    {kind:'lie',text:'Objet dissimulé.',shared:false},
    {kind:'reported',text:'Une rumeur de crue.',shared:true},
    {kind:'belief',text:'Un rêve de cendres.',playerId:'p_alice',shared:true},
    {kind:'promise',text:'Un marché avec Bob.',playerId:'p_bob',shared:true}
  ]});
  const d=await draft();
  await preview(d);
  assert.equal(d.world.npcs.length,1);
  assert.equal(d.world.npcs[0].relations.length,1);
  assert.equal(d.world.npcs[0].relations[0].name,'Alice');
  assert.match(JSON.stringify(generated),/rêve de cendres/);
  assert.doesNotMatch(JSON.stringify([d,generated,previews,await store.list()]),/dissimulé|relique est fausse|marché avec Bob|patrouille/);
  opt.lines=[post(28,'Mérén, puis-je entrer ?'),post(29,'Je rejoins Alice.',bob)];
  const together=await draft(32,id(5));
  assert.doesNotMatch(JSON.stringify(together.world.npcs),/cendres|sauvé|marché avec Bob/);
  assert.equal(together.world.npcs[0].memories[0].kind,'reported');
  opt.lines=[post(36,'Luc et Mérén, me voyez-vous ?')];
  const both=await draft(40,id(6));
  assert.equal(both.world.npcs.length,2);
  assert.match(JSON.stringify(both.world.npcs),/Ami/);
  assert.doesNotMatch(JSON.stringify(both.world.npcs),/cendres/);
  opt.lines=[post(42,'Je viens voir le marchand. (( Luc est en pause ))')];
  assert.equal((await draft(44,id(7))).world.npcs.length,1);
  opt.lines=[post(50,'Mérén, je te parle devant tout le monde.')];
  const audience=await draft(55,id(9));
  assert.doesNotMatch(JSON.stringify(audience.world.npcs),/cendres|sauvé/);
});

test('Promesse majeure, nouveau lien et fait mondial enregistrés ensemble au reçu, avec protection des scènes concurrentes',async t=>{
  const quote='Mérén confie sa plume à Alice.';
  const light='Une lanterne éclaire le seuil.';
  const opt={text:[promise,quote,light].join(' '),items:[...candidates,{kind:'relation',text:quote,quote,playerId:'p_alice',
    value:'Confiant',important:false}],world:[{topic:'Lampe',quote:light,text:light,important:false}]};
  const {save,read,draft,preview,publish,store,sends}=await fixture(t,opt);
  const m=await save(merchant);
  let d=await draft();
  const other=await draft(30,id(7));
  let p=await preview(d);
  assert.equal(p.npcDecisions.length,2);
  assert.equal(p.npcDecisions[0].important,true);
  p.npcDecisions[0].important=false;
  await assert.rejects(publish(d,p),invalid);
  assert.equal(sends.length,0);
  d=await store.get(d.id);
  p=await preview(d);
  opt.onSend=async()=>{
    assert.equal((await read()).npcs[0].memories.length,0);
    await assert.rejects(save({...m,locked:true}),conflict);
  };
  const sent=await publish(d,p);
  assert.equal(sent.status,'sent',sent.error);
  const after=await read();
  const updated=after.npcs[0];
  assert.equal(updated.secret,merchant.secret);
  assert.equal(updated.memories[0].kind,'promise');
  assert.equal(updated.memories[0].playerId,'p_alice');
  assert.equal(updated.relations[0].stance,'Confiant');
  assert.equal(updated.revision,2);
  assert.equal(after.events.length,3);
  assert.ok(after.events.some(e=>e.kind==='promise' && e.quote===promise && e.messageId===id(21) && e.day===18));
  assert.equal((await store.world({action:'world',placeKey})).facts[0].text,light);
  assert.equal((await store.get(other.id)).world.npcStale,true);
  await assert.rejects(preview(other),conflict);
  await assert.rejects(publish(d,p),conflict);
  assert.equal(sends.length,1);
});

test('Un MJ peut conserver une promesse privée. Une révélation est privée par défaut.',async t=>{
  const secret='Mérén révèle son origine à Alice.';
  const {draft,save,preview,publish,read}=await fixture(t,{text:promise+' '+secret,
    items:[...candidates,{kind:'reveal',text:secret,quote:secret,playerId:'p_alice',important:true}]});
  await save(merchant);
  const first=await draft(),review=await preview(first);
  review.npcDecisions[0].shared=false;
  assert.equal((await publish(first,review)).status,'sent');
  const m=(await read()).npcs[0];
  assert.deepEqual(m.memories.map(s=>s.shared),[false,false]);
  assert.deepEqual((await draft(22,id(7))).world.npcs[0].memories,[]);
});

test('Une rencontre sans changement reste au journal et laisse jouer les autres groupes du lieu',async t=>{
  const {draft,save,preview,publish,read,store}=await fixture(t,{text:'Mérén referme son registre.',items:[]});
  await save(merchant);
  const a=await draft(21),b=await draft(22,id(7));
  const reviewB=await preview(b);
  assert.equal((await publish(a,await preview(a))).status,'sent');
  assert.ok(!(await store.get(b.id)).world.npcStale);
  assert.equal((await publish(b,reviewB)).status,'sent');
  const state=await read();
  assert.equal(state.events.filter(e=>e.kind==='encounter').length,2);
  assert.equal(state.npcs[0].revision,1);
});

test('Refus et doute Discord ne modifient aucun PNJ et libèrent les lieux',async t=>{
  let definite=true;
  const {save,read,draft,preview,publish,sends}=await fixture(t,{onSend:()=>{throw Object.assign(Error(),{definitelyNotSent:definite});}});
  const m=await save(merchant);
  const d=await draft();
  const refused=await publish(d,await preview(d));
  assert.equal(refused.status,'ready');
  definite=false;
  const unknown=await publish(refused,await preview(refused));
  assert.equal(unknown.status,'uncertain');
  await assert.rejects(publish(unknown),conflict);
  assert.equal((await read()).events.length,1);
  assert.equal((await save({...m,locked:true})).locked,true);
  assert.equal(sends.length,2);
});

test('Création, preuve finale et dédoublonnage du nom entre deux lieux',async t=>{
  const text='Jo, garde de la Caserne, promet son aide à Alice.';
  const opt={text,lines:[post(13,'Qui peut nous aider ?')],items:[
    {kind:'create',name:'Jo',quote:text,text,value:'garde',important:false},
    {kind:'create',name:'Alice',quote:text,text,value:'garde',important:false}
  ]};
  const {read,draft,preview,publish,sends,save,store}=await fixture(t,opt);
  const a=await draft(), b=await draft(30,id(7),'caserne');
  const p=await preview(a),other=await preview(b);
  assert.equal(p.npcDecisions.length,1);
  assert.equal(p.npcDecisions[0].important,true);
  assert.equal((await read()).npcs.length,0);
  opt.onSend=async()=>{await assert.rejects(save({...merchant,name:'Jo',placeKey:'caserne'}),conflict);};
  assert.equal((await publish(a,{...p,reviewed:true})).status,'sent');
  const [created]=(await read()).npcs;
  assert.equal(created.name,'Jo');
  assert.equal(created.placeKey,placeKey);
  assert.equal(created.rank,'secondary');
  assert.equal(created.memories[0].text,text);
  await assert.rejects(publish(b,{...other,reviewed:true}),conflict);
  assert.equal((await read()).npcs.length,1);
  assert.equal(sends.length,1);
  assert.equal((await store.get(b.id)).status,'ready');
});

test('Changement de lieu, réexamen du groupe et exclusion des PNJ morts, disparus ou verrouillés',async t=>{
  const text='Mérén rejoint la caserne.';
  const opt={text,items:[{kind:'move',text,quote:text,value:'caserne',important:false}]};
  const {draft,preview,publish,read,store,save,generated,sends}=await fixture(t,opt);
  await save(merchant);
  const a=await draft(), b=await draft(30,id(7),'caserne');
  assert.equal(b.world.npcs.length,0);
  assert.ok(b.world.npcWarnings.length);
  assert.equal(generated[1].world.offstage[0],'meren');
  assert.doesNotMatch(JSON.stringify(generated[1].world),/Marchand|caravane|bague rayée/);
  const valid=await preview(a);
  assert.ok(valid.npcDecisions[0].important);
  assert.equal((await publish(a,valid)).status,'sent');
  assert.equal((await read()).npcs[0].placeKey,'caserne');
  const obsolete=await store.get(b.id);
  assert.ok(obsolete.world.npcStale);
  await assert.rejects(preview(obsolete),conflict);
  await store.review({action:'retry',id:b.id,revision:b.revision},'mj');
  await store.generate(b.id);
  assert.equal(generated.at(-1).world.npcs[0].name,merchant.name);
  let m=(await read()).npcs[0];
  for (const [i,life] of ['missing','dead'].entries()) {
    m=await save({...m,life});
    const d=await draft(35+i,id(8+i),'caserne');
    assert.equal(d.world.npcs.length,0);
    assert.ok(d.world.npcWarnings.length);
    await assert.rejects(publish(d,await preview(d)),invalid);
  }
  await save({...m,life:'alive',locked:true});
  opt.items=candidates;opt.text=promise;
  const d=await draft(42,id(10),'caserne');
  const p=await preview(d);
  assert.equal(p.npcDecisions.length,0);
  assert.equal((await publish(d,{...p,reviewed:true})).status,'sent');
  const state=await read();
  assert.equal(state.npcs[0].memories.length,0);
  assert.ok(state.events.some(e=>e.kind==='encounter'));
  assert.equal(sends.length,2);
});

test('Une décision ne peut changer ni la cible, ni le type ni la preuve. Une correction requiert un nouveau choix',async t=>{
  const text='Mérén regarde Alice poser le paquet.';
  const opt={text,items:[{kind:'memory',playerId:'p_alice',text,quote:text,important:false}]};
  const {draft,preview,publish,read,store,save,sends}=await fixture(t,opt);
  const m=await save(merchant);
  let d=await draft();
  await assert.rejects(publish(d,{...await preview(d),npcDecisions:[]}),invalid);
  d=await store.get(d.id);
  let p=await preview(d);
  p.npcDecisions[0].text='Mérén se souvient du paquet.';
  await assert.rejects(publish(d,p),invalid);
  assert.equal(sends.length,0);
  d=await store.get(d.id);
  p=await preview(d);
  Object.assign(p.npcDecisions[0],{kind:'life',value:'dead',npcId:'autre',playerId:'p_bob',quote:'Autre preuve.'});
  assert.equal((await publish(d,p)).status,'sent');
  const result=await read();
  assert.equal(result.npcs[0].id,m.id);
  assert.equal(result.npcs[0].life,'alive');
  assert.equal(result.npcs[0].memories[0].playerId,'p_alice');
  assert.equal(result.events[0].quote,text);
  const d2=await draft(31,id(8));
  const p2=await preview(d2);
  p2.npcDecisions=[{choice:'dismiss'}];
  assert.equal((await publish(d2,p2)).status,'sent');
  assert.equal((await read()).npcs[0].revision,result.npcs[0].revision);
});

test('La veille laisse jouer et soumet une preuve RP au MJ, sans envoi et sans double attribution',async t=>{
  const quote='Mérén reçoit le paquet des mains d’Alice.';
  let m;
  const {app,save,read,manage,store,sends}=await fixture(t,{generate:async input=>{
    const item={kind:'memory',name:m.name,npcId:m.id,quote,text:quote,playerId:'p_alice',important:false,sourceId:input.messages.at(-1).id};
    throw Object.assign(Error(),{waiting:true,panelMessage:'Aux joueurs.',npcObservations:[item,item,{...item,quote:'Invention.'}]});
  }});
  m=await save(merchant);
  const watch=enabled=>manage({action:'dossier_watch',channelId,enabled,channelName:placeKey,cursor:id(10)});
  await watch(true);
  async function act(n) {
    await app.sql`UPDATE np_mj_channels SET next_poll=now()`;
    const claim=await store.dossiers.claimChannel();
    const line={messageId:id(n),discordId:alice,text:quote,createdAt:new Date().toISOString(),playerId:'p_alice'};
    assert.equal(await store.dossiers.ingest(claim,{cursor:line.messageId,messages:[line]}),1);
    await app.sql`UPDATE np_mj_dossiers SET scene_due=now()-interval '2 seconds' WHERE scene_due IS NOT NULL`;
    await app.sql`UPDATE np_mj_channels SET last_sync=now(), error=NULL`;
    await store.syncScenes();
    const d=await store.get(id(n));
    assert.equal(d.status,'waiting',d.error);
  }
  await act(24);
  const data=await read();
  assert.equal(data.npcs[0].memories.length,0);
  assert.equal(data.proposals.length,1);
  assert.equal(data.proposals[0].messageId,id(24));
  const panel=await app.call('mj-panel',{action:'list'},await app.cookie('mj'));
  assert.equal(panel.data.configuration.npcPending,1);
  assert.doesNotMatch(JSON.stringify(panel.data.drafts),/La relique est fausse/);
  const opt={proposalId:data.proposals[0].id};
  const memory={kind:'observed',text:quote,shared:false};
  m=await save({...m,memories:[memory]},opt);
  assert.equal(await store.npcPending(),0);
  assert.equal((await read()).events[0].quote,quote);
  await assert.rejects(save(m,opt),conflict);
  await act(32);
  const q=(await read()).proposals[0];
  await store.npcs({action:'npc_dismiss',id:q.id,confirmed:true});
  assert.equal(await store.npcPending(),0);
  await act(42);
  const previous=(await read()).proposals[0];
  await watch(false);
  assert.equal(await store.npcPending(),0);
  await assert.rejects(save(m,{proposalId:previous.id}),conflict);
  assert.equal(sends.length,0);
});

test('Une liaison retirée coupe le rappel personnel et autorise un nouvel examen hors suivi automatique',async t=>{
  const {store,save,manage,draft,preview,publish,sends}=await fixture(t);
  await save({...merchant,memories:[{kind:'observed',text:'Cache de la cave.',shared:true,playerId:'p_alice'}]});
  const d=await draft();
  const p=await preview(d);
  assert.equal(d.world.npcs[0].memories.length,1);
  await manage({action:'dossier_link',playerId:'p_alice',discordId:id(99)});
  const expired=await store.get(d.id);
  assert.ok(expired.world.npcStale);
  assert.ok((await store.list())[0].outdated);
  assert.doesNotMatch(JSON.stringify(expired.world),/Cache de la cave/);
  await assert.rejects(publish(d,p),conflict);
  const queued=await store.review({action:'retry',id:d.id,revision:d.revision},'mj');
  assert.equal(queued.status,'queued');
  await store.generate(d.id);
  const fresh=await store.get(d.id);
  assert.equal(fresh.status,'ready');
  assert.equal(fresh.world.npcs[0].memories.length,0);
  assert.equal(sends.length,0);
});
