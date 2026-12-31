'use strict';

const { test, before, beforeEach, afterEach, after } = require('node:test');
const assert = require('node:assert/strict');
const { createLocalApp } = require('./helpers/local-app');

let app, alice, bob, mj, admin, designer;
const call = (cookie, body) => app.call('db', body, cookie);
const list = async cookie => {
  const {status, data, headers} = await call(cookie, {action:'atlas_premieres'});
  assert.equal(status, 200);
  assert.match(headers['Cache-Control'], /no-store/);
  return data;
};
const open = zone => call(mj, {action:'atlas_reveal', zone});
const seen = (cookie, {zone, revision}, extra) => call(cookie, {action:'atlas_seen', zone, revision, ...extra});
const snapshot = () => app.sql`SELECT key, xmin::text AS version, updated_at::text AS stamp FROM np_store ORDER BY key`;
const isReceipt = row => row.key.startsWith('np_atlas_seen_');

before(async () => {
  app = await createLocalApp();
  [alice, bob, mj, admin, designer] = await Promise.all(['alice', 'bob', 'mj', 'admin', 'designer'].map(app.cookie));
});
beforeEach(async () => {
  await app.sql`DELETE FROM np_store WHERE key LIKE 'np_atlas_%' OR key = 'np_audit_log'`;
  await app.seed('accounts', app.accounts);
});
afterEach(() => assert.deepEqual(app.errors, []));
after(async () => { await app?.close(); });

test('Le menu ne publie que les scènes ouvertes dans leur ordre de découverte, sans écriture', async () => {
  await app.seed('np_atlas_progress', {routes:{nord:{stage:2,pending:true}}});
  await app.seed('np_atlas_z1', 'true');
  await app.seed('np_atlas_z5', true);
  await app.seed('np_atlas_z6', true);
  const empty = await snapshot();
  assert.deepEqual(await list(), {ok:true,signedIn:false,scenes:[]});
  assert.deepEqual(await list(mj), {ok:true,signedIn:true,scenes:[]});
  assert.deepEqual(await snapshot(), empty);
  await open('z4');
  await open('z2');
  await open();
  await open('z4');
  const prior = await snapshot();
  const {scenes} = await list();
  assert.deepEqual(scenes.map(s=>s.zone), ['z4','z2','nord','z5']);
  for (const {revision, zone} of scenes) {
    assert.match(revision, /^[a-f0-9]{32}$/);
    assert.deepEqual(scenes.find(s=>s.zone===zone), {zone,revision,seen:false});
  }
  assert.equal(new Set(scenes.map(s=>s.revision)).size, scenes.length);
  for (const cookie of [alice,mj,admin,designer]) assert.deepEqual(await list(cookie), {ok:true,signedIn:true,scenes});
  assert.deepEqual(await snapshot(), prior);
});

test('Les reçus sont privés, par compte, synchronisés et idempotents même pour deux scènes simultanées', async () => {
  await open();
  await open('z1');
  const prior = await snapshot();
  const {scenes} = await list();
  const receipts = await Promise.all(scenes.map(s=>seen(alice,s)));
  for (const receipt of receipts) {
    assert.equal(receipt.status, 200);
    assert.deepEqual(receipt.data, {ok:true});
  }
  const after = await snapshot();
  assert.deepEqual(after.filter(row=>!isReceipt(row)), prior);
  const privateRows = after.filter(isReceipt);
  assert.equal(privateRows.length, 1);
  const {key} = privateRows[0];
  assert.doesNotMatch(key, /alice/i);
  const freshSession = await app.cookie('alice');
  assert.deepEqual((await list(freshSession)).scenes, scenes.map(s=>({...s,seen:true})));
  assert.equal((await seen(freshSession,scenes[0])).status, 200);
  assert.deepEqual(await snapshot(), after);
  for (const cookie of [undefined,bob,mj,admin,designer]) assert.deepEqual((await list(cookie)).scenes, scenes);
  for (const cookie of [alice,admin]) assert.notEqual((await call(cookie,{action:'get',key})).status,200);
  for (const action of ['get_public_bundle','get_all']) {
    const r = await call(admin,{action});
    assert.equal(r.status,200);
    assert.ok(!JSON.stringify(r.data).includes(key));
    assert.ok(!JSON.stringify(r.data).includes(scenes[0].revision));
  }
  assert.equal((await seen(mj,scenes[1])).status, 200);
  assert.deepEqual((await list(mj)).scenes.map(s=>s.seen), [false,true]);
});

test('Une révision ne peut être marquée ni avant ouverture, ni après remplacement ou perte du prérequis', async () => {
  await open();
  await open('z5');
  const [north, next] = (await list()).scenes;
  assert.equal((await seen(alice,north)).status, 200);
  assert.equal((await seen(alice,next)).status, 200);
  await app.seed('np_atlas_nord',false);
  const prior = await snapshot();
  for (const scene of [north,next,{...north,zone:'z3'}]) assert.equal((await seen(alice,scene)).status,409);
  assert.deepEqual((await list(alice)).scenes, []);
  assert.deepEqual(await snapshot(), prior);
  await open();
  const [reopened] = (await list(alice)).scenes;
  assert.notEqual(reopened.revision,north.revision);
  assert.equal(reopened.seen,false);
  assert.equal((await seen(alice,north)).status,409);
  assert.equal((await seen(alice,{...next,revision:reopened.revision})).status,409);
  assert.equal((await seen(alice,reopened)).status,200);
});

test('Le serveur impose la session et ignore toute tentative de désigner un autre compte', async () => {
  await open();
  const [scene] = (await list()).scenes;
  const prior = await snapshot();
  assert.equal((await seen(undefined,scene)).status,401);
  assert.equal((await call(alice,{action:'atlas_premieres',pid:'p_bob'})).status,400);
  for (const extra of [{zone:undefined},{zone:'z6'},{zone:['nord']},{zone:'constructor'},
    {revision:undefined},{revision:1},{revision:'x'.repeat(97)},{account:'bob'},{pid:'p_bob'},{seen:false}]) {
    assert.equal((await seen(alice,scene,extra)).status,400);
  }
  assert.deepEqual(await snapshot(), prior);
  await app.seed('accounts',app.accounts.map(a=>a.id==='alice'?{...a,sessionVersion:1}:a));
  assert.equal((await seen(alice,scene)).status,401);
  assert.deepEqual(await list(alice), {ok:true,signedIn:false,scenes:[scene]});
  assert.equal((await snapshot()).filter(isReceipt).length,0);
});
