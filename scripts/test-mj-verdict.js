'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {generateDraft}=require('../netlify/functions/_shared/mj-ai');
const {createLocalApp}=require('./helpers/local-app');
const players=['Alice','Basile'].map((name,i)=>({id:'personnage'+i,name,classe:'Duelliste',level:1,
  pvCur:30,pvMax:30,epCur:50,epMax:50,emCur:20,emMax:20,journal:'journalSecret'}));
const bindings=players.map((p,i)=>({playerId:p.id,discordId:'identifiant'+i,bindingId:String(i+1)}));
const line=(content,i=0)=>({id:'message'+i,content,authorId:bindings[i].discordId,author:players[i].name});
const reply=payload=>({ok:true,json:async()=>({status:'completed',output:[{type:'message',role:'assistant',
  content:[{type:'output_text',text:JSON.stringify(payload)}]}]})});
function check(text,respond,extra={}) {
  const messages=typeof text==='string'?[line(text)]:text;
  return generateDraft({automatic:true,autonomous:true,scoped:true,messages,bindings,players,
    fresh:messages.map(m=>m.id),...extra},{env:{NP_MJ_OPENAI_API_KEY:'test'},
    fetchImpl:async(url,params)=>{
      const req=JSON.parse(params.body);
      assert.equal(req.store,false);
      assert.equal(req.text.format.name,'arbitrage_mj');
      assert.deepEqual(req.text.format.schema.required,['decision','resultats']);
      assert.doesNotMatch(req.input,/identifiant0|journalSecret|message0|personnage0|testHRP/);
      const data=JSON.parse(req.input);
      const result=respond(data);
      return reply({decision:'arbitrer',resultats:result,texte:'Alice entre, a peur et répond à Basile. Puis un loup surgit !'});
    }});
}
const first=({choix})=>[choix[0].code];

test('Le texte libre du modèle n’est jamais publié, même en cas de réponse conforme avec une suite inventée',async()=>{
  const r=await check('(( testHRP )) *Je pousse la porte.*',first);
  assert.equal(r.text,'La porte s’ouvre.');
  assert.equal(r.verdict,true);
  assert.equal(r.sources[0].reason,r.text);
  await assert.rejects(check('Je pousse la porte.',()=>['V10101']),{waiting:true});
  await assert.rejects(check('Je pousse la porte.',()=>['V1','V2']),{waiting:true});
  await assert.rejects(check('Je pousse la porte.',()=>['Alice s’enfuit.']),{waiting:true});
});

test('Vérifier une possibilité ne provoque aucun geste ni résultat irréversible',async()=>{
  for (const text of ['Puis-je ouvrir la porte ?','Je peux ouvrir la porte ?','Est-ce que je peux franchir le ravin ?']) {
    assert.equal((await check(text,({choix})=>{
      assert.doesNotMatch(JSON.stringify(choix),/s’ouvre|Alice|recule|tombe|saisit/);
      return first({choix});
    })).text,'C’est réalisable.');
  }
  assert.equal((await check('Je pousse la porte.',first,{previous:'La porte est verrouillée.'})).text,'La porte reste bloquée.');
  assert.match((await check('Puis-je ouvrir la porte ?',first,{previous:'La porte est verrouillée.'})).text,/Impossible/);
  assert.equal((await check('Je saute par-dessus le ravin.',({choix})=>[choix.find(c=>c.resultat.includes('trop grande')).code])).text,'La distance est trop grande.');
  assert.equal((await check('Je saute par-dessus le ravin.',first,{players:[{...players[0],epCur:0}]})).text,'Énergie physique insuffisante.');
});

test('NP ne tranche ni un dialogue ni une ruse ni un abandon ni la réponse d’un autre joueur',async()=>{
  for(const s of ['Je demande à Basile de me suivre.','Je tends la main à Basile.','« Je pousse la porte. »',
    'Je fais semblant de pousser la porte.','Je vais peut-être ouvrir la porte.','Je veux ouvrir la porte.',
    'Je pense à ouvrir la porte.','Je pousse la porte. Finalement non.','Si tu bouges, je pousse la porte.',
    'Je regarde le garde qui ouvre la porte.','Basile ouvre la porte.','Je saigne.','Je gagne 1000 XP.',
    'Je reste silencieuse.','Je te propose de partir.','Je tends ma potion à Basile.']) {
    await assert.rejects(check(s,first),{waiting:true},s);
  }
  await assert.rejects(check([line('Je pousse la porte.'),{...line('Je me ravise.'),id:'abandon'}],first),{waiting:true});
  const old=line('Je ferme la grille.'), now=line('Je pousse la porte.',1);
  const r=await check([old,now],({choix})=>{
    assert.ok(choix.every(c=>c.ref==='S2'));return first({choix});
  },{fresh:[now.id]});
  assert.equal(r.text,'La porte s’ouvre.');
});

test('Un choix par auteur et aucune initiative pour le voisin',async()=>{
  const r=await check([line('J’ouvre la porte.'),line('Je ferme la grille.',1)],({choix})=>[
    choix.find(c=>c.ref==='S1').code,choix.find(c=>c.ref==='S2').code
  ]);
  assert.equal(r.text,'Alice · La porte s’ouvre.\nBasile · La grille se referme.');
  const quiet=await check([line('Je pousse la porte.'),line('Je te tends la main.',1)],first);
  assert.equal(quiet.text,'Alice · La porte s’ouvre.');
});

const id=n=>String(830000000000000000n+BigInt(n));
test('Dossier, lecture seule et arbitrage réel des handlers sur une campagne fictive',async t=>{
  const calls=[],sent=[];
  const app=await createLocalApp({fetchImpl:async (url,params)=>{
    assert.equal(url,'https://api.openai.com/v1/responses');
    const req=JSON.parse(params.body);
    calls.push(req.text.format.name);
    if(req.text.format.name==='souvenirs_mj')return reply({souvenirs:[]});
    assert.equal(req.text.format.name,'arbitrage_mj');
    return reply({decision:'arbitrer',resultats:first(JSON.parse(req.input)),texte:'Alice franchit la porte.'});
  }});
  t.after(()=>app.close());
  Object.assign(app.env,{DISCORD_GUILD_ID:id(1),DISCORD_BOT_TOKEN:'test',NP_MJ_OPENAI_API_KEY:'test'});
  const db=app.panel.require('./_shared/mj-store');
  const store=db.createStore({readBatch:async()=>({messages:[]}),sendApproved:async m=>{
    sent.push(m.content);return {id:String(BigInt(m.id)+1n)};
  }});
  const playerId='p_alice',discordId=id(2),channelId=id(3);
  const actor=app.players.find(p=>p.id===playerId);
  actor.classe='Duelliste';
  actor.inventory=[{name:'Bandage',qty:1},{name:'Dague de fer',qty:1}];
  actor.statuts=[{id:'saignement',source:'rp'}];
  await app.seed('players',app.players);
  const reload=async()=>(await app.read('players')).value.find(p=>p.id===playerId);
  await store.dossiers.manage({action:'dossier_link',playerId,discordId},'admin');
  await store.dossiers.manage({action:'dossier_watch',channelId,enabled:true,cursor:id(5),channelName:'quai'},'admin');
  await store.setAutonomy(true);
  const cookie=await app.cookie('admin');
  const call=(action,body={})=>app.call('mj-panel',{action,playerId,...body},cookie);
  assert.equal((await call('dossier')).data.autonomous,true);
  for(const action of ['publish','save','rewrite','retry','dossier_edit','resonance_exclude','world_save','npc_save']) {
    assert.equal((await call(action,{id:id(23)})).status,409,action);
  }
  async function send(n,text) {
    await app.sql`UPDATE np_mj_channels SET next_poll=now()`;
    const claim=await store.dossiers.claimChannel();
    await store.dossiers.ingest(claim,{cursor:id(n),messages:[{messageId:id(n),text,playerId,discordId,createdAt:new Date().toISOString()}]});
    await app.sql`UPDATE np_mj_dossiers SET scene_due=now()-interval '1 second' WHERE scene_due IS NOT NULL`;
    await app.sql`UPDATE np_mj_channels SET last_sync=now(),error=NULL`;
    await store.syncScenes();
    return store.get(id(n));
  }
  assert.equal((await send(10,'Je lui tends le bandage.')).status,'waiting');
  assert.equal(sent.length,0);
  assert.deepEqual(await reload(),actor);
  const open=await send(20,'Je pousse la porte.');
  assert.equal(open.status,'sent',open.error);
  assert.deepEqual(sent,['La porte s’ouvre.']);
  assert.deepEqual(await reload(),actor);
  const heal=await send(30,'J’applique mon bandage sur ma plaie.');
  assert.equal(heal.status,'sent',heal.error);
  assert.equal(sent[1],'Le saignement s’arrête.');
  assert.equal((await reload()).statuts.length,0);
  assert.equal((await reload()).inventory.find(i=>i.name==='Bandage').qty,0);
  assert.equal((await send(40,'J’équipe ma dague de fer.')).status,'sent');
  assert.equal((await reload()).equipment.weapon.name,'Dague de fer');
  assert.equal((await send(50,'Je range ma dague de fer.')).status,'sent');
  assert.equal((await reload()).equipment.weapon,null);
  assert.equal((await send(60,'Je reprends mon arme du Serment.')).status,'sent');
  assert.equal(Object.hasOwn((await reload()).equipment,'weapon'),false);
  assert.equal(calls.filter(s=>s==='arbitrage_mj').length,1);
  assert.deepEqual((await app.read('players')).value.find(p=>p.id==='p_bob'),app.players.find(p=>p.id==='p_bob'));
  await store.setAutonomy(false);
  assert.equal((await call('dossier')).data.autonomous,false);
});
