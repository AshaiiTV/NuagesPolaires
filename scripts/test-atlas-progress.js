'use strict';

const { test, before, beforeEach, afterEach, after } = require('node:test');
const assert = require('node:assert/strict');
const { createMapFixture } = require('./helpers/map-fixture');

const key = 'np_atlas_progress';
const hidden = { ok:true, discovered:false, canManage:false, zones:[], progress:{}, pending:[] };
let fixture, app, tree, inn, alice, bob, mj, admin, designer, playersVersion;
let lastId = 107;
const call = (cookie, body) => app.call('db', body, cookie);
const read = async cookie => (await call(cookie, {action:'atlas_discovery'})).data;
const explore = (cookie, zone, stage) => call(cookie, {action:'atlas_explore', zone, stage});
const decide = (cookie, zone, stage, decision='advance') => call(cookie, {action:'atlas_progress', zone, stage, decision});
const reveal = zone => call(mj, {action:'atlas_reveal', zone});
const place = (channel, value) => app.sql`UPDATE np_mj_channels SET place_key = ${value} WHERE channel_id = ${channel}`;
async function poll() {
  await app.sql`UPDATE np_mj_channels SET next_poll = now()`;
  await fixture.sync.dispatch();
  await fixture.sync.handle(new Request('https://test.invalid/', {
    method:'POST', body:JSON.stringify(fixture.queue.shift())
  }), async () => {});
}
async function nextActivity() {
  fixture.say(++lastId, tree, fixture.author, '*Je reviens sous les branches.*');
  await poll();
}

before(async () => {
  fixture = await createMapFixture();
  ({local:app, tree, inn, a:alice, b:bob} = fixture);
  [mj, admin, designer] = await Promise.all(['mj','admin','designer'].map(app.cookie));
  playersVersion = (await app.read('players')).version;
  await poll();
  assert.equal(await fixture.locationOf(alice), 'arbre-geant');
  assert.equal(await fixture.locationOf(bob), 'taverne');
});
beforeEach(async () => {
  await app.sql`DELETE FROM np_store WHERE key LIKE 'np_atlas_%' OR key = 'np_audit_log'`;
  await app.seed('accounts', app.accounts);
  await app.sql`UPDATE np_mj_channels SET place_key = NULL, active = true`;
});
afterEach(async () => {
  assert.deepEqual(app.errors, []);
  assert.equal((await app.read('players')).version, playersVersion);
});
after(async () => { await app?.close(); });

test('Chaque action vérifie la session, le rôle effectif et les seuls paramètres autorisés', async () => {
  assert.equal((await explore(undefined, 'z2', 0)).status, 401);
  assert.equal((await decide(undefined, 'z2', 0)).status, 401);
  for (const cookie of [mj, admin, designer]) assert.equal((await explore(cookie, 'z2', 0)).status, 403);
  for (const cookie of [alice, bob, designer]) assert.equal((await decide(cookie, 'z2', 0)).status, 403);
  for (const extra of [{zone:undefined}, {zone:'toString'}, {zone:'z6'}, {zone:['z2']}, {stage:undefined},
    {stage:'0'}, {stage:true}, {stage:null}, {stage:3}, {stage:0.1}, {pid:'p_bob'}, {position:'arbre-geant'}]) {
    assert.equal((await call(alice, {action:'atlas_explore', zone:'z2', stage:0, ...extra})).status, 400);
    assert.equal((await call(mj, {action:'atlas_progress', zone:'z2', stage:0, decision:'advance', ...extra})).status, 400);
  }
  assert.equal((await call(alice, {action:'atlas_explore', zone:'z2', stage:0, decision:'advance'})).status, 400);
  assert.equal((await decide(mj, 'z2', 0, 'reveal')).status, 400);
  await app.seed('accounts', app.accounts.map(a => a.id === 'mj' ? {...a, role:'joueur'} : {...a, pid:null}));
  assert.equal((await decide(mj, 'z2', 0)).status, 403);
  assert.equal((await explore(alice, 'z2', 0)).status, 403);
  assert.deepEqual(await read(), hidden);
  assert.equal((await app.read(key)).value, null);
});

test('La position RP vient du serveur, sans reprise de position après arrêt du suivi', async () => {
  for (const zone of ['nord','z1','z3','z4']) {
    assert.equal((await explore(alice, zone, 0)).data.code, 'ATLAS_POSITION');
  }
  assert.equal((await explore(bob, 'z2', 0)).status, 403);
  await app.sql`UPDATE np_mj_channels SET active = false WHERE channel_id = ${tree}`;
  assert.equal((await explore(alice, 'z2', 0)).status, 403);
  assert.deepEqual(await read(), hidden);
  await place(inn, 'bord-du-canyon');
  assert.deepEqual((await explore(bob, 'z4', 0)).data, {...hidden, pending:['z4']});
});

test('Les signalements des nouvelles pistes exigent une activité dans le Marais et restent indépendants', async () => {
  const zones = ['s51','s52','s53','s54','s55'];
  for (const zone of zones) assert.equal((await explore(alice, zone, 0)).data.code, 'ATLAS_POSITION');
  await place(tree, 'marais-crasseux');
  const progress = {};
  for (const zone of zones) {
    await nextActivity();
    assert.deepEqual((await explore(alice, zone, 0)).data, {...hidden, progress, pending:[zone]});
    assert.equal((await explore(alice, 's05', 0)).data.code, 'ATLAS_ACTIVITY_USED');
    assert.equal((await decide(mj, zone, 0)).status, 200);
    progress[zone] = 1;
    assert.deepEqual(await read(), {...hidden, progress});
  }
});

test('Une seule demande collective, une activité par demande même entre deux routes et après refus', async () => {
  await place(tree, 'marais-crasseux');
  await place(inn, 'marais-crasseux');
  const results = await Promise.all(['nord','z3'].map(zone => explore(alice, zone, 0)));
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
  assert.equal(results.find(r => r.status === 409).data.code, 'ATLAS_ACTIVITY_USED');
  const [zone] = (await read()).pending;
  assert.deepEqual(await read(), {...hidden, pending:[zone]});
  assert.equal((await explore(bob, zone, 0)).data.code, 'ATLAS_PENDING');
  assert.deepEqual((await decide(mj, zone, 0, 'dismiss')).data, {...hidden, canManage:true});
  assert.equal((await decide(mj, zone, 0, 'dismiss')).status, 409);
  assert.equal((await explore(alice, zone, 0)).data.code, 'ATLAS_ACTIVITY_USED');
  assert.equal((await explore(bob, zone, 0)).status, 200);
  assert.equal((await decide(admin, zone, 0)).status, 200);
  assert.equal((await explore(bob, zone, 1)).data.code, 'ATLAS_ACTIVITY_USED');
  await nextActivity();
  assert.deepEqual((await explore(alice, zone, 1)).data, {...hidden, progress:{[zone]:1}, pending:[zone]});
});

test('Aucune perte entre routes et aucune double avancée en cas de décisions concurrentes', async () => {
  const requests = await Promise.all([explore(alice, 'z2', 0), explore(bob, 'z1', 0)]);
  assert.ok(requests.every(r => r.status === 200));
  assert.deepEqual(await read(), {...hidden, pending:['z1','z2']});
  const updates = await Promise.all([decide(mj,'z2',0), decide(admin,'z2',0), decide(mj,'z4',0)]);
  assert.deepEqual(updates.map(r => r.status).sort(), [200, 200, 409]);
  assert.deepEqual(await read(), {...hidden, progress:{z2:1, z4:1}, pending:['z1']});
  assert.equal((await explore(alice, 'z2', 0)).data.code, 'ATLAS_CONFLICT');
  assert.equal((await decide(mj,'z2',2)).status, 409);
  assert.deepEqual((await reveal('z1')).data, {...hidden, canManage:true, zones:['z1'], progress:{z2:1, z4:1}});
  assert.equal((await decide(mj,'z1',0)).status, 409);
  assert.equal((await explore(bob, 'z1', 0)).status, 409);
});

test('Le dernier signalement ne livre aucun décor, la dernière confirmation reste explicite', async () => {
  await place(tree, 'marais-crasseux');
  assert.equal((await decide(mj, 'z5', 0)).status, 409);
  for (const stage of [0,1,2]) {
    const report = await explore(alice, 'nord', stage);
    assert.deepEqual(report.data, {...hidden, progress:stage ? {nord:stage} : {}, pending:['nord']});
    const response = await fetch(app.origin + '/.netlify/functions/atlas-nord', {headers:{cookie:mj}});
    assert.equal(response.status, 404);
    assert.equal(await response.text(), '');
    assert.equal((await decide(admin, 'z5', 0)).status, 409);
    const decision = await decide(mj, 'nord', stage);
    assert.equal(decision.status, stage === 2 ? 409 : 200);
    if (stage < 2) await nextActivity();
  }
  assert.deepEqual(await read(), {...hidden, progress:{nord:2}, pending:['nord']});
  assert.deepEqual((await reveal()).data, {...hidden, canManage:true, discovered:true});
  assert.equal((await explore(alice, 'z5', 0)).status, 403);
  assert.deepEqual((await decide(admin, 'z5', 0)).data, {...hidden, canManage:true, discovered:true, progress:{z5:1}});
  assert.deepEqual((await reveal('z5')).data, {...hidden, canManage:true, discovered:true, zones:['z5']});
});

test('Seules les étapes et demandes anonymes sont lisibles, même pour les MJ', async () => {
  assert.equal((await explore(alice, 'z2', 0)).status, 200);
  for (const cookie of [undefined, alice, bob, designer, mj, admin]) {
    assert.deepEqual(await read(cookie), {...hidden, pending:['z2'], canManage:cookie === mj || cookie === admin});
  }
  const stored = await app.read(key);
  assert.doesNotMatch(JSON.stringify(stored.value), /alice|arbre-geant|clairière/i);
  assert.equal((await call(admin, {action:'get', key})).status, 401);
  assert.equal((await call(admin, {action:'set', key, value:true, expectedVersion:stored.version})).status, 403);
  assert.equal((await call(admin, {action:'delete', key, expectedVersion:stored.version})).status, 403);
  assert.equal(key in (await call(admin, {action:'get_all'})).data.data, false);
  await app.seed(key, {routes:{nord:{stage:3}, z1:{stage:'1'}, z5:{stage:1, pending:true}, z6:{stage:2}}, used:{secret:true}});
  assert.deepEqual(await read(), hidden);
});
