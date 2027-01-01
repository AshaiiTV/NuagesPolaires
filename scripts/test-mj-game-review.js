'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {createLocalApp}=require('./helpers/local-app');
const id=n=>String(820000000000000000n+BigInt(n));
const guildId=id(1),channelId=id(2),playerId='p_alice',other='p_bob';
const gain={playerId,kind:'gain',name:'Lanterne',qty:1};
const baseText='Alice ramasse une Lanterne. Alice perd 3 PV. Alice est blessée.';
const clean=value=>JSON.parse(JSON.stringify(value));

async function setup(t,send=async()=>{},group='Alice') {
  const app=await createLocalApp({fetchImpl:async()=>{throw Error('Réseau interdit');}});
  t.after(()=>app.close());
  app.env.DISCORD_GUILD_ID=guildId;
  const posts=[];
  const {createStore}=app.panel.require('./_shared/mj-store');
  const store=createStore({
    dispatch:async()=>{},
    readScene:async()=>[{id:id(23),authorId:id(3),content:'Je bois mon Baume. Je gagne 300 XP.'}],
    generateDraft:async()=>({text:baseText,sources:[
      {kind:'message',id:id(23),playerId,label:'Alice',excerpt:'Je bois mon Baume. Je gagne 300 XP.'}
    ]}),
    extractMemories:async()=>[],
    sendApproved:async msg=>{
      posts.push(msg.content);
      await send(app,store);
      return {id:id(110)};
    }
  });
  const a=app.players.find(p=>p.id===playerId);
  a.inventory=[{id:'b',name:'Baume',category:'Consommable',qty:2},
    {id:'c',name:'Capuche de lin',category:'Équipement',qty:1},
    {id:'w',name:'Arc',category:'Arme',qty:1}];
  await app.seed('players',app.players);
  for (const [pid,user] of [[playerId,id(3)],[other,id(4)]]) {
    await store.dossiers.manage({action:'dossier_link',playerId:pid,discordId:user},'admin');
  }
  await store.enqueue({id:id(100),guildId,channelId,group,requestedBy:'mj'});
  await store.generate(id(100));
  const read=async()=>clean((await app.read('players')).value);
  const review=async(text=baseText,role='mj')=>{
    const draft=await store.get(id(100));
    assert.equal(draft.status,'ready',draft.error);
    const request={id:draft.id,revision:draft.revision,text};
    const view=clean(await store.previewEffects(request,role));
    const publish=(operations,overrides={})=>store.review({...request,action:'publish',effects:view.effects,
      game:{ticket:view.game.ticket,operations},...overrides},'staff',role);
    return {request,view,publish};
  };
  return {app,posts,store,read,review};
}

test('Aperçu privé, commande MJ unique et confirmation atomique avec les statuts',async t=>{
  const {app,posts,review,read}=await setup(t);
  const before=await read();
  const {request,view,publish}=await review();
  const client=await app.cookie('alice');
  assert.equal((await app.call('mj-panel',{...request,action:'preview_effects'},client)).status,403);
  assert.equal((await app.call('mj-panel',{...request,action:'publish',role:'admin',game:{ticket:view.game.ticket,operations:[gain]}},client)).status,403);
  assert.equal(view.game.canEditWeapon,false);
  assert.deepEqual(view.game.proposals.map(p=>[p.origin,p.kind]),[['mj','gain'],['mj','hp'],['rp','consume']]);
  assert.doesNotMatch(JSON.stringify(view),/bindingId|820000000000000003|p_bob|Journal |mjProfile/);
  assert.deepEqual(await read(),before);
  const changes=[gain,{playerId,kind:'hp',qty:-3},{playerId,kind:'xp',qty:4},
    {playerId,kind:'equip',slot:'helmet',name:'Capuche de lin'},{playerId,kind:'ep',qty:-5}];
  const result=await publish(changes);
  assert.equal(result.status,'sent');
  assert.equal(result.error,null);
  await assert.rejects(publish(changes),{panelStatus:409});
  assert.deepEqual(posts,[baseText]);
  const after=await read(),a=after.find(p=>p.id===playerId);
  assert.equal(a.inventory[0].qty,2,'La demande du joueur n’a pas été cochée');
  assert.equal(a.inventory.filter(i=>i.name==='Lanterne').length,1);
  assert.equal(a.pvCur,27);
  assert.equal(a.epCur,45);
  assert.equal(a.xp,4);
  assert.equal(a.equipment.helmet.id,'c');
  assert.equal(a.statuts[0].id,'blesse');
  assert.deepEqual(after.filter(p=>p.id!==playerId),before.filter(p=>p.id!==playerId));
  assert.doesNotMatch(JSON.stringify(a.history),/8200000000000|Je bois|bindingId|Discord\.com/i);
});

test('Le rôle, le périmètre, le stock et le texte du visa sont opposables avant Discord',async t=>{
  const {posts,review,read}=await setup(t);
  const before=await read();
  for (const [changes,expected,overrides] of [
    [[{...gain,playerId:other}],400],[[{...gain,qty:-10}],400],[[{...gain,id:'x'}],400],
    [[{playerId,kind:'consume',qty:3,name:'Baume'}],400],
    [[{playerId,kind:'equip',name:'Arc'}],403],
    [[gain],409,{text:'Autre réponse.'}],[[gain],409,{game:{ticket:'faux',operations:[gain]}}],
    [Array(33).fill(gain),400]
  ]) {
    const {publish}=await review();
    await assert.rejects(publish(changes,overrides),{panelStatus:expected});
    assert.deepEqual(await read(),before);
  }
  assert.equal(posts.length,0);
  const {publish}=await review('Alice équipe son Arc.','admin');
  await publish([{playerId,kind:'equip',slot:'weapon',name:'Arc'}]);
  assert.equal((await read()).find(p=>p.id===playerId).equipment.weapon.id,'w');
});

test('Une modification pendant la relecture annule la validation et ne poste rien',async t=>{
  const {app,posts,read,review}=await setup(t);
  const {publish}=await review();
  const changed=await read();
  changed.find(p=>p.id===playerId).pvCur=7;
  await app.seed('players',changed);
  await assert.rejects(publish([gain]),{panelStatus:409});
  assert.deepEqual(await read(),changed);
  assert.equal(posts.length,0);
});

test('Un échec Discord certain ou incertain laisse la fiche entière intacte',async t=>{
  for (const refused of [true,false]) {
    const {read,review}=await setup(t,()=>{throw Object.assign(Error(),{definitelyNotSent:refused});});
    const before=await read();
    const {publish}=await review();
    assert.equal((await publish([gain])).status,refused?'ready':'uncertain');
    assert.deepEqual(await read(),before);
  }
});

test('Après un conflit tardif, garder le reçu et ne rien appliquer au groupe',async t=>{
  const {read,review,posts,store}=await setup(t,async app=>{
    const players=(await app.read('players')).value;
    players.find(p=>p.id===other).pvCur=4;
    await app.seed('players',players);
  },'Alice, Bob');
  const before=await read();
  const {publish}=await review();
  const result=await publish([gain,{playerId:other,kind:'hp',qty:-1}]);
  assert.equal(result.status,'sent');
  assert.match(result.error,/sans republier/);
  assert.equal((await store.get(id(100))).messageId,id(110));
  before.find(p=>p.id===other).pvCur=4;
  assert.deepEqual(await read(),before);
  assert.equal(posts.length,1);
});

test('Une autre équipe peut avancer et une opération sans statut reste visible sur sa propre fiche',async t=>{
  const {read,review}=await setup(t,async app=>{
    const players=(await app.read('players')).value;
    players.find(p=>p.id===other).pvCur=11;
    await app.seed('players',players);
  });
  const {publish}=await review('Alice ramasse une Lanterne.');
  assert.equal((await publish([gain])).error,null);
  const after=await read();
  assert.equal(after.find(p=>p.id===other).pvCur,11);
  assert.equal(after.find(p=>p.id===playerId).inventory.at(-1).name,'Lanterne');
});
