'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createLocalApp}=require('./helpers/local-app');
const {titles,siteTitles}=require('./helpers/atlas-sample');
const {arrivalResult,discoveryPlan}=require('../netlify/functions/_shared/mj-atlas');
const {discoveryKey,requiredRegions}=require('../assets/js/atlas-lieux');
const id=n=>String(830000000000000000n+BigInt(n));
const reply=payload=>({ok:true,json:async()=>({status:'completed',output:[{type:'message',role:'assistant',
  content:[{type:'output_text',text:JSON.stringify(payload)}]}]})});

test('Une preuve transitoire exige le verdict exact publié, le personnage lié et le bon tour',()=>{
  const proofs=[{id:'m',line:arrivalResult,zone:'z5'}];
  const row={requested_by:'veilleur',reviewed_by:'np:autonomous',automatic:{policy:'current',fresh:['m']},
    draft_text:arrivalResult,sources:[{id:'m',kind:'message',playerId:'actor',bindingId:'123'}]};
  assert.deepEqual(discoveryPlan(row,proofs)[0].parents,requiredRegions('z5').map(discoveryKey));
  assert.deepEqual(discoveryPlan(row),[]);
  for (const patch of [{reviewed_by:'admin'},{draft_text:'C’est réalisable.'},{automatic:{policy:'current',fresh:['other']}},
    {automatic:{policy:'trial',fresh:['m']}},{sources:[{id:'m',kind:'message',playerId:'actor'}]},
    {sources:[{...row.sources[0],kind:'previous'}]}]) assert.deepEqual(discoveryPlan({...row,...patch},proofs),[]);
});

async function campaign(t,channelName='quai') {
  const state={choice:0,sent:[],requests:[]};
  const app=await createLocalApp({regionalFog:true,fetchImpl:async(url,params)=>{
    assert.equal(url,'https://api.openai.com/v1/responses');
    const req=JSON.parse(params.body);
    if(req.text.format.name==='souvenirs_mj')return reply({souvenirs:[]});
    assert.equal(req.text.format.name,'arbitrage_mj');
    state.requests.push(req.input);
    return reply({decision:'arbitrer',resultats:[JSON.parse(req.input).choix[state.choice].code]});
  }});
  t.after(()=>app.close());
  Object.assign(app.env,{DISCORD_GUILD_ID:id(1),DISCORD_BOT_TOKEN:'test',NP_MJ_OPENAI_API_KEY:'test'});
  const store=app.panel.require('./_shared/mj-store').createStore({
    readBatch:async()=>({messages:[]}),sendApproved:async m=>{
      if (state.beforeReceipt) await state.beforeReceipt();
      state.sent.push(m.content);
      return {id:String(BigInt(m.id)+1n)};
    }
  });
  const playerId='p_alice',discordId=id(2),channelId=id(3);
  await store.dossiers.manage({action:'dossier_link',playerId,discordId},'admin');
  await store.dossiers.manage({action:'dossier_watch',channelId,enabled:true,cursor:id(5),channelName},'admin');
  await store.setAutonomy(true);
  let n=10;
  async function send(text) {
    n+=10;
    await app.sql`UPDATE np_mj_channels SET next_poll=now()`;
    const claim=await store.dossiers.claimChannel();
    await store.dossiers.ingest(claim,{cursor:id(n),messages:[{messageId:id(n),text,playerId,discordId,createdAt:new Date().toISOString()}]});
    await app.sql`UPDATE np_mj_dossiers SET scene_due=now()-interval '1 second' WHERE scene_due IS NOT NULL`;
    await app.sql`UPDATE np_mj_channels SET last_sync=now(),error=NULL`;
    await store.syncScenes();
    return store.get(id(n));
  }
  async function confirmed(text) {
    const result=await send(text);
    assert.equal(result.status,'sent',JSON.stringify([result.error,app.errors]));
  }
  return {app,send,confirmed,state,store,read:async zone=>(await app.read(discoveryKey(zone))).value};
}

test('NP ne découvre qu’après le reçu, respecte les parents et le remasquage volontaire',async t=>{
  const {app,send,confirmed,state,read}=await campaign(t);
  const {arrivalGesture}=app.panel.require('./_shared/mj-atlas');
  for (const [zone,name] of Object.entries({...titles,...siteTitles})) {
    assert.equal(arrivalGesture({label:'Alice',excerpt:'J’atteins '+name+'.'})?.zone,zone);
  }
  for (const excerpt of ['Je marche vers le Canyon.','Je découvre presque le Canyon.','Alice entre dans le Canyon demain.',
    'Je fais semblant de découvrir le Canyon.','Le garde entre dans le Canyon.','J’atteins le Canyon du Nord.',
    'J’entre dans la Lisière du canyon.','Je découvre le Canyon mais non.','Je découvre le Canyon ?']) {
    assert.equal(arrivalGesture({label:'Alice',excerpt}),undefined);
  }
  for (const text of ['Je raconte une rumeur du Canyon.','« J’entre dans le Canyon. »','HRP : ouvre le Canyon.']) {
    await send(text);
    assert.equal(await read('canyon'),null);
  }
  await confirmed('Puis-je atteindre le Canyon ?');
  assert.equal(await read('canyon'),null);
  state.choice=1;
  await confirmed('Je tente d’atteindre le Canyon.');
  assert.equal(state.sent.at(-1),'La destination n’est pas atteinte.');
  assert.equal(await read('canyon'),null);
  state.choice=0;
  let before;
  state.beforeReceipt=async()=>{before=await read('canyon');};
  await confirmed('J’entre dans le Canyon.');
  assert.equal(before,null);
  assert.equal(state.sent.at(-1),arrivalResult);
  assert.equal(await read('canyon'),true);
  state.beforeReceipt=null;
  await app.seed(discoveryKey('canyon'),false);
  const beforeBlocked=[state.requests.length,state.sent.length];
  assert.equal((await send('J’atteins le Canyon.')).status,'waiting');
  assert.equal(await read('canyon'),false);
  assert.equal((await send('J’atteins '+titles.nord+'.')).status,'waiting');
  assert.deepEqual([state.requests.length,state.sent.length],beforeBlocked);
  assert.equal(await read('nord'),null);
  await confirmed('J’arrive dans le Marais crasseux.');
  assert.equal(await read('marais'),true);
  assert.equal(await read('nord'),null);
  state.beforeReceipt=()=>app.seed(discoveryKey('marais'),false);
  await confirmed('J’atteins '+titles.nord+'.');
  assert.equal(await read('nord'),null);
  state.beforeReceipt=null;
  await app.seed(discoveryKey('marais'),true);
  await confirmed('J’atteins '+titles.nord+'.');
  assert.equal(await read('nord'),true);
  await confirmed('Je découvre '+siteTitles.s03+'.');
  assert.equal(await read('s03'),true);
  assert.equal(state.requests.some(input=>input.includes(siteTitles.s55)),false);
  assert.equal(state.requests.some(input=>input.includes('np_atlas_rp_')),false);
  state.beforeReceipt=async()=>{throw Error('envoi incertain');};
  assert.equal((await send('J’entre dans la Cité en ruines.')).status,'uncertain');
  assert.equal(await read('cite'),null);
});

test('Un salon central exige présence RP et effet physique effectif sans rejouer un ancien reçu',async t=>{
  const {app,confirmed,state,read}=await campaign(t,'taverne');
  await confirmed('Puis-je ouvrir la porte ?');
  assert.equal(await read('cite'),null);
  await confirmed('Je pousse la porte.');
  assert.equal(state.sent.at(-1),'La porte s’ouvre.');
  assert.equal(await read('cite'),true);
  await app.seed(discoveryKey('cite'),false);
  await confirmed('Je referme la porte.');
  assert.equal(await read('cite'),false);
  assert.equal(await read('marais'),null);
});

test('Une liaison retirée pendant l’envoi ne révèle rien et ne perd pas le reçu',async t=>{
  const {store,confirmed,state,read}=await campaign(t);
  state.beforeReceipt=()=>store.dossiers.manage({action:'dossier_link',playerId:'p_alice',discordId:''},'admin');
  await confirmed('Alice entre dans la Cité en ruines.');
  assert.equal(state.sent.at(-1),arrivalResult);
  assert.equal(await read('cite'),null);
});
