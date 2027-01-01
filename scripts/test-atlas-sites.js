'use strict';

const {test,before,beforeEach,afterEach,after}=require('node:test');
const assert=require('node:assert/strict');
const {createMapFixture}=require('./helpers/map-fixture');
const {siteParents,siteGroups}=require('../assets/js/atlas-lieux');

const originalSites=Array.from({length:50},(_,i)=>'s'+String(i+1).padStart(2,'0'));
const marshSites=['s51','s52','s53','s54','s55'];
const sites=[...originalSites,...marshSites];
const parents=['cite','foret','marais','canyon','nord','z1','z2','z3','z4','z5'];
const key=zone=>'np_atlas_'+zone;
let app,alice,bob,mj,admin,designer,playersVersion;
const call=(cookie,body)=>app.call('db',body,cookie);
const read=async cookie=>(await call(cookie,{action:'atlas_discovery'})).data;
const list=async cookie=>(await call(cookie,{action:'atlas_premieres'})).data.scenes;
const explore=(cookie,zone,stage=0)=>call(cookie,{action:'atlas_explore',zone,stage});
const advance=(cookie,zone,stage=0)=>call(cookie,{action:'atlas_progress',zone,stage,decision:'advance'});
const reveal=(cookie,zone)=>call(cookie,{action:'atlas_reveal',zone});
const conceal=(cookie,zone)=>call(cookie,{action:'atlas_conceal',zone});
const seen=(cookie,{zone,revision})=>call(cookie,{action:'atlas_seen',zone,revision});
const scene=zone=>fetch(app.origin+'/.netlify/functions/atlas-nord?zone='+zone);
const reset=()=>app.sql`DELETE FROM np_store WHERE key LIKE 'np_atlas_%' OR key='np_audit_log'`;
const initial={ok:true,discovered:false,canManage:false,zones:[],progress:{},pending:[]};

before(async()=>{
  const fixture=await createMapFixture();
  ({local:app,a:alice,b:bob}=fixture);
  [mj,admin,designer]=await Promise.all(['mj','admin','designer'].map(app.cookie));
  playersVersion=(await app.read('players')).version;
  await app.sql`UPDATE np_mj_channels SET next_poll=now()`;
  await fixture.sync.dispatch();
  await fixture.sync.handle(new Request('https://test.invalid/',{
    method:'POST',body:JSON.stringify(fixture.queue.shift())
  }),async()=>{});
  assert.equal(await fixture.locationOf(alice),'arbre-geant');
  assert.equal(await fixture.locationOf(bob),'taverne');
});
beforeEach(reset);

test('Un paquet de lieux indisponible ne peut pas valider une découverte vide',async()=>{
  const bundle=require('../netlify/functions/_shared/atlas-sites.json');
  assert.deepEqual(Object.keys(bundle).sort(),sites);
  assert.equal((await fetch(app.origin+'/netlify/functions/_shared/atlas-sites.json')).status,404);
  try{
    for(const secret of ['',app.atlas.secret]){
      app.env.NP_ATLAS_SITES_V1=secret;
      assert.equal((await reveal(mj,'s01')).status,503);
      assert.equal((await scene('s01')).status,404);
      assert.equal((await app.read(key('s01'))).value,null);
      assert.deepEqual(await list(),[]);
    }
  }finally{app.env.NP_ATLAS_SITES_V1=app.atlas.siteSecret;}
  assert.equal((await reveal(mj,'s01')).status,200);
});
afterEach(async()=>{
  assert.deepEqual(app.errors,[]);
  assert.equal((await app.read('players')).version,playersVersion);
});
after(async()=>{await app?.close();});

test('Les 50 associations historiques sont stables et les cinq nouveaux lieux appartiennent au Marais',()=>{
  assert.deepEqual(Object.keys(siteGroups).sort(),[...parents].sort());
  assert.deepEqual(Object.values(siteGroups).flat().sort(),sites);
  assert.deepEqual(Object.keys(siteParents).sort(),sites);
  assert.deepEqual(originalSites.map(site=>siteParents[site]),[...parents.flatMap(parent=>[parent,parent]),
    ...parents.flatMap(parent=>[parent,parent,parent])]);
  assert.deepEqual(siteGroups.marais,['s05','s06','s27','s28','s29',...marshSites]);
  for(const parent of parents){
    assert.deepEqual(siteGroups[parent],sites.filter(id=>siteParents[id]===parent));
  }
});

test('Aucun lieu privé ne se révèle automatiquement avec sa région',async()=>{
  for(const zone of sites){
    const r=await scene(zone);
    assert.equal(r.status,404);
    assert.equal(await r.text(),'');
    if(parents.slice(0,4).includes(siteParents[zone]))continue;
    assert.equal((await advance(mj,zone)).status,409);
    assert.equal((await reveal(admin,zone)).status,409);
    assert.equal((await app.read(key(zone))).value,null);
  }
  assert.deepEqual(await read(),initial);
  assert.deepEqual(await list(),[]);
  for(const zone of [undefined,'z1','z2','z3','z4','z5'])assert.equal((await reveal(mj,zone)).status,200);
  assert.equal((await read()).sites,undefined);
  assert.equal((await list()).length,6);
  for(const zone of sites)assert.equal((await scene(zone)).status,404);
  for(const zone of [...sites].reverse()){
    const state=await reveal(admin,zone);
    assert.equal(state.status,200);
    assert.deepEqual(state.data.sites,sites.slice(sites.indexOf(zone)));
    const r=await scene(zone);
    assert.equal(r.status,200,zone);
    assert.match(r.headers.get('cache-control'),/no-store/);
    assert.equal(await r.text(),app.atlas.scenes[zone]);
  }
  assert.deepEqual((await list(alice)).map(s=>s.zone),[...parents.slice(4),...[...sites].reverse()]);
});

test('Une piste locale respecte la position, la validation et la consommation de l’activité',async()=>{
  assert.equal((await explore(alice,'s01')).data.code,'ATLAS_POSITION');
  assert.equal((await explore(bob,'s03')).data.code,'ATLAS_POSITION');
  for(const zone of sites.filter(id=>parents.slice(4).includes(siteParents[id])))assert.equal((await explore(alice,zone)).data.code,'ATLAS_FORBIDDEN');
  assert.equal((await explore(bob,'s01')).status,200);
  assert.equal((await explore(alice,'s03')).status,200);
  assert.equal((await explore(bob,'s02')).data.code,'ATLAS_ACTIVITY_USED');
  assert.equal((await explore(alice,'z2')).data.code,'ATLAS_ACTIVITY_USED');
  assert.deepEqual(await read(),{...initial,pending:['s01','s03']});
  assert.equal((await advance(mj,'s01')).status,200);
  assert.equal((await advance(admin,'s01',1)).status,200);
  assert.deepEqual(await read(),{...initial,pending:['s03'],progress:{s01:2}});
  assert.equal((await scene('s01')).status,404);
  assert.equal((await advance(admin,'s01',2)).status,409);
  await Promise.all([reveal(mj,'s01'),reveal(admin,'s01')]);
  assert.equal((await app.read('np_audit_log')).value.filter(r=>r.action==='atlas_reveal').length,1);
  assert.deepEqual(await read(),{...initial,pending:['s03'],sites:['s01']});
  assert.equal((await scene('s02')).status,404);
  assert.equal((await advance(mj,'s01')).status,409);
  assert.equal((await explore(bob,'s01')).status,409);
});

test('Les pistes 3 à 5 préservent les anciennes découvertes et les marches en cours',async()=>{
  await app.seed(key('s01'),true);
  await app.seed(key('progress'),{routes:{s02:{stage:2},s03:{stage:1,pending:true}}});
  for(const zone of ['s21','s22','s23']){
    assert.equal((await scene(zone)).status,404);
    assert.equal((await advance(mj,zone)).status,200);
    assert.equal((await scene(zone)).status,404);
    assert.equal((await reveal(mj,zone)).status,200);
  }
  assert.deepEqual(await read(),{...initial,sites:['s01','s21','s22','s23'],progress:{s02:2,s03:1},pending:['s03']});
  assert.equal((await scene('s02')).status,404);
  assert.equal((await explore(alice,'s26')).status,200);
  assert.equal((await explore(alice,'s25')).data.code,'ATLAS_ACTIVITY_USED');
});

test('Les nouvelles pistes du Marais se découvrent et se remasquent séparément, sans effacer les étapes',async()=>{
  await app.seed(key('s05'),true);
  await app.seed(key('progress'),{routes:{s06:{stage:1,pending:true},s28:{stage:2}}});
  const prior={...initial,sites:['s05'],progress:{s06:1,s28:2},pending:['s06']};
  assert.deepEqual(await read(),prior);
  for(const zone of marshSites){
    assert.equal((await advance(mj,zone)).status,200);
    assert.equal((await advance(admin,zone,1)).status,200);
    assert.equal((await scene(zone)).status,404);
  }
  const progress={...prior.progress,...Object.fromEntries(marshSites.map(id=>[id,2]))};
  const snapshot=(await app.read(key('progress'))).value;
  for(const zone of marshSites){
    assert.equal((await reveal(mj,zone)).status,200);
    const remaining={...progress};
    delete remaining[zone];
    assert.deepEqual(await read(),{...prior,sites:['s05',zone],progress:remaining});
    const entries=await list(alice);
    assert.deepEqual(entries.map(s=>s.zone),['s05',zone]);
    assert.equal((await seen(alice,entries[1])).status,200);
    for(const id of marshSites)assert.equal((await scene(id)).status,id===zone?200:404);
    assert.equal((await conceal(mj,zone)).status,403);
    assert.equal((await conceal(admin,zone)).status,200);
    assert.equal((await scene(zone)).status,404);
    assert.equal((await seen(alice,entries[1])).status,409);
    assert.equal((await scene('s05')).status,200);
    assert.deepEqual((await list(alice)).map(s=>s.zone),['s05']);
    assert.deepEqual(await read(),{...prior,progress});
    assert.deepEqual((await app.read(key('progress'))).value,snapshot);
  }
});

test('Les dépendances transitives restent vérifiées pour les scripts, pistes, projections et reçus',async()=>{
  await app.seed(key('s19'),true);
  await app.seed(key('z5'),true);
  await app.seed(key('nord'),'true');
  await app.seed(key('progress'),{routes:{s20:{stage:1,pending:true},s09:{stage:2},s11:{stage:2}}});
  assert.deepEqual(await read(),initial);
  assert.equal((await advance(mj,'s20',1)).status,409);
  assert.equal((await reveal(mj,'s20')).status,409);
  assert.equal((await scene('s19')).status,404);
  assert.deepEqual(await list(),[]);
  await reveal(mj);
  assert.deepEqual(await read(),{...initial,discovered:true,zones:['z5'],sites:['s19'],progress:{s09:2,s20:1}});
  const entries=await list(alice);
  assert.deepEqual(entries.map(s=>s.zone),['nord','z5','s19']);
  const site=entries.at(-1);
  assert.equal((await seen(alice,site)).status,200);
  assert.equal((await list(alice)).at(-1).seen,true);
  assert.equal((await list(bob)).at(-1).seen,false);
  assert.equal((await explore(alice,'s20',1)).status,403);
  assert.equal((await advance(mj,'s20',1)).status,200);
  assert.equal((await reveal(admin,'s20')).status,200);
  await app.seed(key('z5'),false);
  assert.deepEqual(await read(),{...initial,discovered:true,progress:{s09:2}});
  assert.equal((await seen(bob,site)).status,409);
  await app.seed(key('z5'),true);
  await app.seed(key('nord'),false);
  assert.deepEqual(await read(),initial);
  assert.deepEqual(await list(),[]);
  assert.equal((await seen(bob,site)).status,409);
  assert.equal((await scene('s19')).status,404);
});

test('Aucune voie générique ni aucun identifiant hors liste ne donne accès à un site',async()=>{
  for(const id of ['s00','s1','s56','s99','s001','s01 ','S01',['s01'],'constructor','__proto__']){
    if(typeof id==='string')assert.equal((await scene(encodeURIComponent(id))).status,404);
    assert.equal((await reveal(mj,id)).status,400);
    assert.equal((await advance(admin,id)).status,400);
    assert.equal((await explore(alice,id)).status,400);
  }
  for(const cookie of [undefined,alice,designer]){
    assert.equal((await reveal(cookie,'s01')).status,cookie?403:401);
    assert.equal((await advance(cookie,'s01')).status,cookie?403:401);
  }
  const k=key('s01');
  await app.seed(k,'true');
  assert.deepEqual(await read(),initial);
  const {version}=await app.read(k);
  assert.equal((await call(admin,{action:'set',key:k,value:true,expectedVersion:version})).status,403);
  assert.equal((await call(admin,{action:'delete',key:k,expectedVersion:version})).status,403);
  assert.equal((await call(admin,{action:'get',key:k})).status,401);
  assert.equal(k in (await call(admin,{action:'get_all'})).data.data,false);
});
