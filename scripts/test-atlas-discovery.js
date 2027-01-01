'use strict';

const { test, before, beforeEach, afterEach, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { createLocalApp } = require('./helpers/local-app');

const zones = ['z1', 'z2', 'z3', 'z4', 'z5'];
const scenes = [undefined, ...zones];
const key = zone => 'np_atlas_' + (zone ?? 'nord');
const source = zone => 'netlify/functions/_shared/atlas-' + (zone ?? 'nord-scene') + '.js';
const hidden = { ok:true, discovered:false, canManage:false, zones:[], progress:{}, pending:[] };
let app, url, admin, mj, player, designer, originalPlayers;

before(async () => {
  app = await createLocalApp();
  url = app.origin + '/.netlify/functions/atlas-nord';
  [admin, mj, player, designer] = await Promise.all(['admin','mj','alice','designer'].map(app.cookie));
  originalPlayers = (await app.read('players')).version;
});
beforeEach(async () => {
  await app.sql`DELETE FROM np_store WHERE key LIKE 'np_atlas_%' OR key = 'np_audit_log'`;
  await app.seed('accounts', app.accounts);
});
afterEach(async () => {
  assert.deepEqual(app.errors, []);
  assert.equal((await app.read('players')).version, originalPlayers);
});
after(async () => { await app?.close(); });

const state = cookie => app.call('db', {action:'atlas_discovery'}, cookie);
const reveal = (cookie, zone) => app.call('db', {action:'atlas_reveal', zone}, cookie);
const conceal = (cookie, zone) => app.call('db', {action:'atlas_conceal', zone}, cookie);
const audit = async (action='atlas_reveal') => ((await app.read('np_audit_log')).value || []).filter(item => item.action === action);
const revisions = () => app.sql`SELECT key, xmin::text AS revision FROM np_store ORDER BY key`;
const scene = (zone, cookie) => fetch(zone === undefined ? url : url + '?zone=' + zone, cookie ? {headers:{cookie}} : {});
const theme = (zone, options) => fetch(app.origin + '/.netlify/functions/atlas-musique?zone=' + (zone ?? 'nord'), options);

async function denied(response, status = 404) {
  assert.equal(response.status, status);
  assert.match(response.headers.get('cache-control'), /no-store/);
  assert.equal(await response.text(), '');
}

async function checkScene(zone) {
  const response = await scene(zone);
  assert.equal(response.status, 200, source(zone));
  assert.equal(response.headers.get('content-type').split(';')[0], 'text/javascript');
  assert.equal(response.headers.get('cross-origin-resource-policy'), 'same-origin');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.match(response.headers.get('cache-control'), /no-store/);
  const expected = Buffer.from(app.atlas.scenes[zone ?? 'nord']);
  assert.ok(expected.length > 0);
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), expected);
}

test('La lecture reste sans écriture, même à la première visite et avec une session MJ', async () => {
  const before = await revisions();
  await app.database.exec('BEGIN READ ONLY');
  try {
    for (const cookie of [undefined, player, designer, mj, admin]) {
      const result = await state(cookie);
      assert.equal(result.status, 200);
      assert.deepEqual(result.data, {...hidden, canManage:cookie === admin || cookie === mj});
      assert.match(result.headers['Cache-Control'], /no-store/);
    }
    for (const zone of scenes) await denied(await scene(zone, admin));
    assert.deepEqual(await revisions(), before);
  } finally {
    await app.database.exec('ROLLBACK');
  }
});

test('La campagne régionale part de la forêt et conserve les données historiques sans les publier', async t => {
  const masked = await createLocalApp({regionalFog:true});
  t.after(() => masked.close());
  const [user, designer, master, owner] = await Promise.all(['alice','designer','mj','admin'].map(masked.cookie));
  const call = (cookie, action, data={}) => masked.call('db', {action, ...data}, cookie);
  const request = (path, cookie) => fetch(masked.origin+'/.netlify/functions/'+path,
    {headers:{origin:masked.origin, ...(cookie ? {cookie} : {})}});
  const snapshot = () => masked.sql`SELECT key, xmin::text AS version FROM np_store ORDER BY key`;
  for (const zone of ['nord','z3','s03','s51']) await masked.seed(key(zone),true);
  await masked.seed('np_atlas_progress',{routes:{z1:{stage:1,pending:true}}});
  const before = await snapshot();
  for (const cookie of [undefined,user,designer,master,owner]) {
    const manage = cookie===master || cookie===owner;
    assert.deepEqual((await call(cookie,'atlas_discovery')).data,{...hidden,canManage:manage,central:['foret']});
    assert.deepEqual((await call(cookie,'atlas_premieres')).data,{ok:true,signedIn:!!cookie,scenes:[]});
    for (const query of ['','?zone=z3','?zone=s03','?zone=s51']) {
      await denied(await request('atlas-nord'+query,cookie));
    }
    for (const zone of ['nord','z3']) await denied(await request('atlas-musique?zone='+zone,cookie));
  }
  const [{revision}] = await masked.sql`SELECT md5(key || ':' || COALESCE(EXTRACT(EPOCH FROM updated_at)::text, '')) AS revision
    FROM np_store WHERE key = 'np_atlas_nord'`;
  assert.equal((await call(user,'atlas_seen',{zone:'nord',revision})).status,409);
  await denied(await request('atlas-admin',master),403);
  const atlas = await request('atlas-admin',owner);
  assert.equal(atlas.status,200);
  assert.ok((await atlas.text()).includes(masked.atlas.scenes.nord));
  assert.deepEqual(await snapshot(),before);
  for (const zone of ['cite','marais','canyon']) {
    for (const cookie of [user,designer,master]) {
      assert.equal((await call(cookie,'atlas_reveal',{zone})).status,403);
      assert.equal((await call(cookie,'atlas_conceal',{zone})).status,403);
    }
    assert.equal((await call(owner,'atlas_progress',{zone,stage:0,decision:'advance'})).status,400);
    await denied(await request('atlas-nord?zone='+zone));
  }
  for (const action of ['atlas_reveal','atlas_conceal']) {
    assert.equal((await call(owner,action,{zone:'foret'})).status,400);
    assert.equal((await call(owner,action,{zone:'marais',force:true})).status,400);
  }
  // Ni les découvertes précédentes, ni leurs signalements ne sont réutilisés.
  for (const zone of [undefined,'z1','z3','z4','z5','s01','s51','s48']) {
    assert.equal((await call(owner,'atlas_reveal',{zone})).status,409);
  }
  assert.equal((await call(master,'atlas_progress',{zone:'z1',stage:0,decision:'advance'})).status,409);
  assert.equal((await call(master,'atlas_reveal',{zone:'s04'})).status,200);
  assert.equal((await request('atlas-nord?zone=s04')).status,200);
  assert.equal((await call(owner,'atlas_conceal',{zone:'s04'})).status,200);
  await denied(await request('atlas-nord?zone=s04',owner));
  for (const region of ['canyon','cite','marais']) {
    const expected={...hidden,canManage:true,central:['foret',region]};
    const changed=await Promise.all([1,2].map(()=>call(owner,'atlas_reveal',{zone:region})));
    for(const result of changed)assert.deepEqual(result.data,expected);
    const opened=await call(user,'atlas_discovery');
    assert.deepEqual(opened.data,{...expected,canManage:false});
    const audit=(await masked.read('np_audit_log')).value;
    assert.equal(audit.filter(item=>item.action==='atlas_reveal'&&item.details?.zone===region).length,1);
    assert.deepEqual((await call(owner,'atlas_conceal',{zone:region})).data,{...hidden,canManage:true,central:['foret']});
    assert.equal((await masked.read('np_atlas_rp_'+region)).value,false);
  }
  for (const zone of ['nord','z3','s03','s51'])assert.equal((await masked.read(key(zone))).value,true);
  assert.deepEqual((await masked.read('np_atlas_progress')).value,{routes:{z1:{stage:1,pending:true}}});
  assert.deepEqual(masked.errors,[]);
});

test('Une correction sur le Marais masque les descendants, la musique et les reçus puis rétablit les seules validations conservées',async t=>{
  const local=await createLocalApp({regionalFog:true});
  t.after(()=>local.close());
  const [owner,master,user]=await Promise.all(['admin','mj','alice'].map(local.cookie));
  const call=(cookie,action,options={})=>local.call('db',{action,...options},cookie);
  const discover=async zone=>{
    const result=await call(owner,'atlas_reveal',{zone});
    assert.equal(result.status,200);
    return result.data;
  };
  const list=async()=> (await call(user,'atlas_premieres')).data.scenes;
  const request=path=>fetch(local.origin+'/.netlify/functions/'+path);
  // Les autres régions et leur thème restent indépendants de la correction.
  await discover('z2');
  await discover('cite');
  await discover('marais');
  await discover('s51');
  await discover('z3');
  await discover();
  await discover('z5');
  await discover('s48');
  const step={zone:'s52',stage:0,decision:'advance'};
  assert.equal((await call(master,'atlas_progress',step)).status,200);
  assert.equal((await local.read('np_atlas_rp_progress')).value.routes.s52.stage,1);
  const before=await list();
  const zones=before.map(scene=>scene.zone);
  assert.deepEqual([...zones].sort(),['cite','marais','nord','s48','s51','z2','z3','z5']);
  assert.ok(zones.indexOf('marais')<zones.indexOf('nord')&&zones.indexOf('nord')<zones.indexOf('z5')&&zones.indexOf('z5')<zones.indexOf('s48'));
  const views=Object.fromEntries(before.map(({zone,revision})=>[zone,{zone,revision}]));
  assert.equal((await call(user,'atlas_seen',views.marais)).status,200);
  assert.equal((await call(user,'atlas_seen',views.s51)).status,200);
  for(const path of ['atlas-nord','atlas-nord?zone=s48','atlas-musique?zone=z5']){
    assert.equal((await request(path)).status,200);
  }
  for(const result of await Promise.all([1,2].map(()=>call(owner,'atlas_conceal',{zone:'marais'})))) {
    assert.deepEqual(result.data,{...hidden,canManage:true,central:['foret','cite'],zones:['z2']});
  }
  assert.deepEqual((await list()).map(scene=>scene.zone).sort(),['cite','z2']);
  for(const zone of ['marais','nord','z3','z5','s48','s51']){
    assert.equal((await call(user,'atlas_seen',views[zone])).status,409);
  }
  for(const path of ['atlas-nord','atlas-nord?zone=s51','atlas-nord?zone=s48','atlas-musique?zone=nord','atlas-musique?zone=z5','atlas-musique?zone=z3']){
    await denied(await request(path));
  }
  assert.equal((await request('atlas-musique?zone=z2')).status,200);
  const restored=await discover('marais');
  assert.deepEqual(restored,{...hidden,canManage:true,central:['foret','cite','marais'],discovered:true,zones:['z2','z3','z5'],sites:['s48','s51'],progress:{s52:1}});
  const again=await list();
  assert.equal(again.find(scene=>scene.zone==='s51').seen,true);
  assert.equal(again.find(scene=>scene.zone==='marais').seen,false);
  assert.equal((await call(user,'atlas_seen',views.marais)).status,409);
  assert.equal((await request('atlas-musique?zone=z5')).status,200);
  assert.deepEqual(local.errors,[]);
});

test('Migration du booléen historique sans créer de zone ni réécrire la découverte du nord', async () => {
  await app.seed(key(), true);
  const before = await revisions();
  assert.deepEqual((await state()).data, {...hidden, discovered:true});
  await checkScene();
  for (const zone of zones) await denied(await scene(zone));
  assert.deepEqual((await reveal(mj)).data, {...hidden, discovered:true, canManage:true});
  assert.deepEqual(await revisions(), before);
  assert.deepEqual((await reveal(admin, 'z5')).data, {...hidden, discovered:true, canManage:true, zones:['z5']});
  assert.equal((await app.read(key())).value, true);
  assert.deepEqual((await audit()).map(entry => entry.details), [{zone:'z5'}]);
});

test('Seul le booléen true est accepté, les clés importées inconnues ou sans prérequis restent masquées', async () => {
  await app.seed(key('z6'), true);
  await app.seed(key('z5'), true);
  for (const malformed of [false, null, 'true', 1, [true], {discovered:true, zones:['z1']}]) {
    await app.seed(key(), malformed);
    await app.seed(key('z1'), malformed);
    const before = await revisions();
    assert.deepEqual((await state()).data, hidden);
    for (const zone of [undefined, 'z1', 'z5', 'z6']) await denied(await scene(zone));
    assert.equal((await reveal(mj, 'z5')).status, 409);
    assert.deepEqual(await revisions(), before);
  }
  assert.deepEqual((await reveal(admin, 'z1')).data, {...hidden, canManage:true, zones:['z1']});
  assert.equal((await app.read(key('z1'))).value, true);
});

test('Les droits en vigueur et la révocation de session s’appliquent à chaque confirmation', async () => {
  for (const zone of scenes) {
    assert.equal((await reveal(undefined, zone)).status, 401);
    for (const cookie of [player, designer]) assert.equal((await reveal(cookie, zone)).status, 403);
  }
  for (const [change, status] of [[{role:'joueur'},403], [{sessionVersion:1},401], [{forcePasswordReset:true},401]]) {
    await app.seed('accounts', app.accounts.map(a => a.id === 'mj' ? {...a, ...change} : a));
    for (const zone of [undefined, 'z2']) assert.equal((await reveal(mj, zone)).status, status);
    assert.deepEqual((await state(mj)).data, hidden);
  }
  assert.deepEqual(await audit(), []);
  assert.deepEqual((await state()).data, hidden);
});

test('Seule l’absence de zone désigne le nord, aucune autre donnée n’est admise', async () => {
  const before = await revisions();
  for (const zone of [null, false, 1, {}, [], ['z1'], '', 'nord', 'z0', 'z6', 'Z1', ' z1', 'z1\n', 'z1,z2', '../z1', '__proto__', 'constructor']) {
    assert.equal((await reveal(admin, zone)).status, 400, JSON.stringify(zone));
  }
  for (const extra of [{discovered:true}, {zone:'z1', key:'z1'}, {zones:['z1']}, {expectedVersion:null}, {role:'mj'}]) {
    assert.equal((await app.call('db', {action:'atlas_reveal', ...extra}, admin)).status, 400);
    assert.equal((await app.call('db', {action:'atlas_discovery', ...extra}, admin)).status, 400);
  }
  assert.equal((await app.call('db', {action:'atlas_discovery', zone:'z1'}, mj)).status, 400);
  assert.deepEqual(await revisions(), before);
});

test('Chaque zone indépendante peut être la première et ne donne accès qu’à son propre script', async () => {
  for (const zone of zones.slice(0, 4)) {
    const expected = {...hidden, zones:[zone]};
    assert.deepEqual((await reveal(mj, zone)).data, {...expected, canManage:true});
    for (const cookie of [undefined, player, designer]) assert.deepEqual((await state(cookie)).data, expected);
    for (const other of scenes) if (other !== zone) await denied(await scene(other, admin));
    await checkScene(zone);
    await app.sql`DELETE FROM np_store WHERE key = ${key(zone)}`;
  }
});

test('Les confirmations concurrentes ne perdent aucune zone et ne génèrent qu’un audit par ouverture', async () => {
  const order = ['z4', 'z2', 'z4', 'z3', 'z1', 'z2', 'z1', 'z3'];
  const results = await Promise.all(order.map((zone, i) => reveal(i < 4 ? admin : mj, zone)));
  for (const [i, result] of results.entries()) {
    assert.equal(result.status, 200);
    assert.equal(result.data.discovered, false);
    assert.ok(result.data.zones.includes(order[i]));
    assert.deepEqual(result.data.zones, zones.filter(zone => result.data.zones.includes(zone)));
  }
  const firstFour = zones.slice(0, 4);
  assert.deepEqual((await state()).data, {...hidden, zones:firstFour});
  assert.equal((await reveal(mj, 'z5')).status, 409);
  assert.equal((await app.read(key('z5'))).value, null);
  const north = {...hidden, discovered:true, canManage:true, zones:firstFour};
  for (const result of await Promise.all([reveal(mj), reveal(admin)])) assert.deepEqual(result.data, north);
  await denied(await scene('z5'));
  for (const result of await Promise.all([reveal(mj, 'z5'), reveal(admin, 'z5')])) {
    assert.deepEqual(result.data, {...north, zones});
  }
  const before = await revisions();
  for (const zone of scenes) assert.deepEqual((await reveal(mj, zone)).data, {...north, zones});
  assert.deepEqual(await revisions(), before);
  assert.deepEqual((await audit()).map(entry => entry.details.zone ?? 'nord').sort(), ['nord', ...zones]);
  assert.deepEqual((await state(player)).data, {...hidden, discovered:true, zones});
});

test('Une course avec le nord ne rend jamais z5 accessible avant son prérequis', async () => {
  const [last, north] = await Promise.all([reveal(mj, 'z5'), reveal(admin)]);
  assert.equal(north.status, 200);
  assert.equal(north.data.discovered, true);
  assert.ok([200, 409].includes(last.status));
  if (last.status === 200) assert.deepEqual(last.data, {...hidden, discovered:true, canManage:true, zones:['z5']});
  const opened = last.status === 200;
  assert.deepEqual((await state()).data, {...hidden, discovered:true, zones:opened ? ['z5'] : []});
  assert.equal((await audit()).length, opened ? 2 : 1);
});

test('Remettre la brume exige un administrateur actif et une cible unique explicite', async () => {
  await reveal(mj);
  const before = await revisions();
  assert.equal((await conceal(undefined, 'nord')).status, 401);
  for (const cookie of [player, designer, mj]) assert.equal((await conceal(cookie, 'nord')).status, 403);
  for (const zone of [undefined, null, false, 1, {}, ['nord'], '', 'north', 'NORD', 'nord ', 'z6', 's00', 's56', 's99', 'cite', 'progress', '__proto__']) {
    assert.equal((await conceal(admin, zone)).status, 400, JSON.stringify(zone));
  }
  assert.equal((await app.call('db', {action:'atlas_conceal', zone:'nord', force:true}, admin)).status, 400);
  assert.deepEqual(await revisions(), before);
  for (const [change, status] of [[{role:'mj'},403], [{sessionVersion:1},401]]) {
    await app.seed('accounts', app.accounts.map(a => a.id === 'admin' ? {...a, ...change} : a));
    assert.equal((await conceal(admin, 'nord')).status, status);
  }
  assert.equal((await state()).data.discovered, true);
  assert.deepEqual(await audit('atlas_conceal'), []);
});

test('Corriger un lieu conserve sa région, son voisin et son avancement sans doubler l’audit', async () => {
  const routes = {s11:{stage:2}, z1:{stage:1,pending:true}};
  await app.seed('np_atlas_progress', {routes});
  for (const zone of ['z1','s11','s12']) assert.equal((await reveal(mj, zone)).status, 200);
  const expected = {...hidden, zones:['z1'], sites:['s12'], progress:{s11:2}};
  for (const result of await Promise.all([conceal(admin, 's11'), conceal(admin, 's11')])) {
    assert.equal(result.status, 200);
    assert.deepEqual(result.data, {...expected, canManage:true});
  }
  await denied(await scene('s11'));
  await checkScene('s12');
  assert.deepEqual((await state(player)).data, expected);
  const before = await revisions();
  assert.equal((await conceal(admin, 's11')).status, 200);
  assert.deepEqual(await revisions(), before);
  assert.deepEqual((await audit('atlas_conceal')).map(e=>[e.actorRole,e.details]), [['admin',{zone:'s11'}]]);
  assert.deepEqual((await conceal(admin, 'z1')).data, {...hidden, canManage:true, progress:{z1:1}, pending:['z1']});
  await denied(await scene('s12'));
  assert.deepEqual((await app.read('np_atlas_progress')).value, {routes});
  assert.deepEqual((await reveal(mj, 'z1')).data, {...expected, canManage:true});
  await denied(await scene('s11'));
  await checkScene('s12');
});

test('Masquer le nord suspend les scènes et cinématiques dépendantes sans perdre les anciennes validations', async () => {
  const list = async () => (await app.call('db', {action:'atlas_premieres'}, player)).data.scenes;
  for (const zone of [undefined,'z5','s50','s09','z3']) assert.equal((await reveal(mj, zone)).status, 200);
  const previous = await list();
  const receipt = previous.find(s=>s.zone==='s50');
  const seen = () => app.call('db', {action:'atlas_seen', zone:receipt.zone, revision:receipt.revision}, player);
  assert.equal((await seen()).status, 200);
  assert.deepEqual((await conceal(admin, 'nord')).data, {...hidden, canManage:true, zones:['z3']});
  assert.deepEqual((await list()).map(s=>s.zone), ['z3']);
  await checkScene('z3');
  const masked = await revisions();
  assert.equal((await seen()).status, 409);
  await denied(await scene());
  for (const zone of ['z5','s50','s09']) {
    await denied(await scene(zone));
    assert.equal((await conceal(admin, zone)).status, 409);
    assert.equal((await app.read(key(zone))).value, true);
  }
  assert.deepEqual(await revisions(), masked);
  assert.deepEqual((await reveal(admin)).data, {...hidden, canManage:true, discovered:true, zones:['z3','z5'], sites:['s09','s50']});
  const restored = await list();
  assert.equal(restored.find(s=>s.zone==='s50').seen, true);
  assert.notEqual(restored.find(s=>s.zone==='nord').revision, previous.find(s=>s.zone==='nord').revision);
  for (const zone of [undefined,'s09','z5','s50']) await checkScene(zone);
});

test('Les clés internes restent inaccessibles via les actions génériques, même à un admin', async () => {
  for (const zone of scenes) {
    const name = key(zone);
    assert.equal((await app.call('db', {action:'set', key:name, value:true, expectedVersion:null}, admin)).status, 403);
    assert.equal((await reveal(admin, zone)).status, 200);
    const snapshot = await app.read(name);
    assert.equal(snapshot.value, true);
    assert.equal((await app.call('db', {action:'get', key:name}, admin)).status, 401);
    assert.equal((await app.call('db', {action:'delete', key:name, expectedVersion:snapshot.version}, admin)).status, 403);
  }
  for (const result of [await app.call('db', {action:'get_public_bundle'}), await app.call('db', {action:'get_all'}, admin)]) {
    assert.equal(result.status, 200);
    for (const zone of scenes) {
      assert.equal(key(zone) in result.data.data, false);
      assert.equal(key(zone) in result.data.versions, false);
    }
  }
});

test('Seule la fonction GET sert chaque fichier privé, même une fois toutes les scènes ouvertes', async () => {
  const config = await fs.readFile(path.join(app.ROOT, 'netlify.toml'), 'utf8');
  const section = config.split('[functions."atlas-nord"]')[1]?.split(/\r?\n\[/)[0];
  assert.ok(section);
  assert.doesNotMatch(section, /atlas-nord-vue|atlas-z[1-5]|atlas-nord-scene/);
  const bundle = require('../netlify/functions/_shared/atlas-scenes.json');
  assert.deepEqual(Object.keys(bundle), ['nord', ...zones]);
  assert.equal((await fetch(app.origin + '/netlify/functions/_shared/atlas-scenes.json')).status, 404);
  for (const zone of scenes) {
    const name = source(zone);
    assert.ok(Buffer.from(bundle[zone ?? 'nord'], 'base64').length>28);
    assert.equal((await reveal(mj, zone)).status, 200);
    for (const route of ['/' + name, '/assets/..%2f' + name, '/.netlify/functions/_shared/' + path.basename(name), '/.netlify/functions/' + path.basename(name, '.js')]) {
      assert.equal((await fetch(app.origin + route)).status, 404, route);
    }
  }
  for (const suffix of ['', '?zone=z1']) await denied(await fetch(url + suffix, {method:'POST'}), 405);
  for (const query of ['vue=illustration', 'vue=autre', 'zones=z1', 'zone=', 'zone=nord', 'zone=z6', 'zone=Z1',
    'zone=__proto__', 'zone=../z1', 'zone=z1%00', 'zone=z1&vue=autre', 'zone=z1&zone=z1', 'zone=z1&zone=z2']) {
    await denied(await fetch(url + '?' + query));
  }
  for (const zone of scenes) await checkScene(zone);
});

test('Les thèmes privés sont conditionnés sous des identifiants distincts et absents du site statique', async () => {
  const config = await fs.readFile(path.join(app.ROOT, 'netlify.toml'), 'utf8');
  const section = config.split('[functions."atlas-musique"]')[1]?.split(/\r?\n\[/)[0];
  assert.ok(section);
  assert.doesNotMatch(section, /\.mp3/);
  const bundle = require('../netlify/functions/_shared/atlas-musiques.json');
  const ids = ['nord', ...zones];
  assert.deepEqual(Object.keys(bundle), ids.map(id => 'musique:' + id));
  for (const payload of Object.values(bundle)) assert.ok(Buffer.from(payload, 'base64').length > 28);
  const shared = path.join(app.ROOT, 'netlify/functions/_shared');
  const privateFiles = await fs.readdir(shared, {recursive:true});
  assert.deepEqual(privateFiles.filter(file => file.endsWith('.mp3')), []);
  for (const dir of ['assets', 'dist']) {
    const root = path.join(app.ROOT, dir);
    // Le premier npm test d’une CI propre précède la création de dist.
    const files = await fs.readdir(root, {recursive:true}).catch(error => {
      if (dir === 'dist' && error.code === 'ENOENT') return [];
      throw error;
    });
    for (const file of files) {
      assert.notEqual(path.basename(file), 'atlas-musiques.json');
      if (!file.endsWith('.mp3')) continue;
      assert.ok(!ids.includes(path.basename(file, '.mp3')), file);
      if (process.env.NP_ATLAS_MUSIC_FIXTURE_DIR) {
        const audio = await fs.readFile(path.join(root, file));
        assert.ok(!Object.values(app.atlas.music).some(data => data.equals(audio)), file);
      }
    }
  }
  assert.equal((await fetch(app.origin + '/netlify/functions/_shared/atlas-musiques.json')).status, 404);
});

test('La musique ne se télécharge qu’après la découverte effective de sa région', async () => {
  for (const zone of scenes) {
    await denied(await theme(zone, {headers:{cookie:admin}}));
    const name = (zone ?? 'nord') + '.mp3';
    assert.equal((await fetch(app.origin + '/assets/audio/atlas/' + name)).status, 404);
  }
  for (const zone of scenes) {
    assert.equal((await reveal(mj, zone)).status, 200);
    const before = await revisions();
    const response = await theme(zone);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'audio/mpeg');
    assert.equal(response.headers.get('cross-origin-resource-policy'), 'same-origin');
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.match(response.headers.get('cache-control'), /no-store/);
    const expected = app.atlas.music['musique:' + (zone ?? 'nord')];
    assert.ok(expected.length > 0);
    assert.ok(Buffer.from(await response.arrayBuffer()).equals(expected));
    assert.deepEqual(await revisions(), before);
  }
  await denied(await theme('nord', {method:'POST'}), 405);
  await denied(await fetch(app.origin + '/.netlify/functions/atlas-musique'));
  for (const zone of ['', 'z6', 'north', 's01', '../z1', 'z1%00', 'z1&zone=z1', 'z1&zone=z2', 'z1&preview=true']) {
    await denied(await theme(zone));
  }
  assert.equal((await conceal(admin, 'nord')).status, 200);
  await denied(await theme('nord'));
  await denied(await theme('z5'));
  assert.equal((await app.read(key('z5'))).value, true);
});

test('Aucune musique n’est livrée en cas de clé absente ou de thème substitué', async () => {
  assert.equal((await reveal(mj, 'z1')).status, 200);
  const bundle = app.atlas.encryptedMusic;
  const saved = bundle['musique:z1'];
  try {
    delete app.env.NP_ATLAS_SITES_V1;
    await denied(await theme('z1'), 503);
    app.env.NP_ATLAS_SITES_V1 = app.atlas.siteSecret;
    for (const other of [bundle['musique:z2'], app.atlas.encryptedSites.s01]) {
      bundle['musique:z1'] = other;
      await denied(await theme('z1'), 503);
    }
  } finally {
    app.env.NP_ATLAS_SITES_V1 = app.atlas.siteSecret;
    bundle['musique:z1'] = saved;
  }
  assert.equal((await theme('z1')).status, 200);
});

test('Une base indisponible ne donne accès à aucun décor ou thème, même après confirmation', async () => {
  for (const zone of scenes) assert.equal((await reveal(admin, zone)).status, 200);
  const previous = app.env.NETLIFY_DATABASE_URL;
  delete app.env.NETLIFY_DATABASE_URL;
  try {
    assert.equal((await state()).status, 503);
    assert.equal((await reveal(mj, 'z2')).status, 503);
    for (const zone of scenes) {
      await denied(await scene(zone), 503);
      await denied(await theme(zone), 503);
    }
  } finally {
    app.env.NETLIFY_DATABASE_URL = previous;
  }
});

test('Une clé manquante ou une substitution de scène ne livre aucun script', async () => {
  await reveal(mj, 'z1');
  const saved = app.atlas.encrypted.z1;
  try {
    delete app.env.NP_ATLAS_SCENES_V1_C7A2;
    await denied(await scene('z1'),503);
    app.env.NP_ATLAS_SCENES_V1_C7A2 = app.atlas.secret;
    app.atlas.encrypted.z1 = app.atlas.encrypted.z2;
    await denied(await scene('z1'),503);
  } finally {
    app.atlas.encrypted.z1 = saved;
    app.env.NP_ATLAS_SCENES_V1_C7A2 = app.atlas.secret;
  }
  await checkScene('z1');
});
