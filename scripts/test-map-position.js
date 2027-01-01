'use strict';

const { test, before, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { createLocalApp } = require('./helpers/local-app');
const { createDossierStore } = require('../netlify/functions/_shared/mj-dossiers');

const id = n => String(830000000000000000n + BigInt(n));
const alice = 'p_alice', author = id(10), tree = id(20), inn = id(21), unknown = id(22);
let app, user, admin, mj, bob;

before(async () => {
  app = await createLocalApp();
  [user, admin, mj, bob] = await Promise.all(['alice', 'admin', 'mj', 'bob'].map(app.cookie));
});
afterEach(() => assert.deepEqual(app.errors, []));
after(async () => { await app?.close(); });

const read = (cookie = user, fields = {}) => app.call('db', {action:'player_position', ...fields}, cookie);
const assign = (placeKey, channelId = unknown, cookie = admin, fields = {}) =>
  app.call('mj-panel', {action:'dossier_place', playerId:alice, channelId, placeKey, ...fields}, cookie);

function fixture(n) {
  const guildId = app.env.DISCORD_GUILD_ID = id(n);
  const store = createDossierStore({ sql:app.sql, guild:() => guildId, readPlayers:() => app.players });
  const manage = (action, fields = {}) => store.manage({action, playerId:alice, ...fields}, 'admin');
  const link = (discordId = author) => manage('dossier_link', {discordId});
  const watch = (channelId, enabled = true) => manage('dossier_watch', {
    channelId, enabled, cursor:id(100),
    channelName: channelId === tree ? '🌲｜arbre-géant' : channelId === inn ? 'la-taverne' : 'escale'
  });
  const claim = async channelId => {
    await app.sql`UPDATE np_mj_channels SET next_poll = now() - interval '1 minute'
      WHERE guild_id = ${guildId} AND channel_id = ${channelId}`;
    const lease = await store.claimChannel();
    assert.equal(lease.channelId, channelId);
    return lease;
  };
  const collect = async (channelId, seq, text = '*Je m’installe sur un banc.*', options = {}) => {
    const createdAt = new Date().toISOString();
    const message = {messageId:id(seq), playerId:alice, discordId:author, createdAt, text, ...options};
    assert.equal(await store.ingest(await claim(channelId), {cursor:id(seq), messages:[message]},
      [], await store.bindings()), 1);
    return createdAt;
  };
  return {store, guildId, link, watch, manage, collect, claim};
}

test('Sans schéma MJ ou sans serveur configuré, la lecture reste privée et ne crée aucune table MJ', async () => {
  assert.equal((await read(null)).status, 401);
  assert.equal((await read(mj)).status, 403);
  assert.equal((await read(user, {playerId:'p_bob'})).status, 400);
  assert.equal((await read(admin, {key:'players'})).status, 400);
  assert.equal((await read()).data.position, null);
  app.env.DISCORD_GUILD_ID = id(1);
  const result = await read();
  assert.equal(result.status, 200);
  assert.match(result.headers['Cache-Control'], /no-store/);
  assert.deepEqual(result.data, {ok:true, playerId:alice, position:null});
  assert.deepEqual(await app.sql`SELECT to_regclass('np_mj_dossiers') AS found`, [{found:null}]);
});

test('Une installation antérieure conserve ses dossiers et ses curseurs sans supposer de présence passée', async () => {
  const old = fixture(2);
  await old.link();
  await old.watch(tree);
  await old.collect(tree, 101);
  // Reproduce the previous schema inside this throwaway PGlite instance.
  await app.sql`ALTER TABLE np_mj_dossiers DROP COLUMN position_watch_id`;
  await app.sql`ALTER TABLE np_mj_channels DROP COLUMN place_key`;
  assert.equal((await read()).data.position, null);
  const current = fixture(2);
  const data = await current.manage('dossier');
  assert.equal(data.counts.rp, 1);
  assert.equal(data.channels[0].autoPlaceKey, 'arbre-geant');
  assert.equal(data.channels[0].placeKey, null);
  assert.equal((await read()).data.position, null);
  const at = await current.collect(tree, 102, 'Je respire sous les branches.');
  assert.deepEqual((await read()).data.position, {key:'arbre-geant', at});
});

test('Aller-retour A → B → A, ordre Discord malgré un retard, exclusion du transit, de la feinte et des citations', async () => {
  const {watch, link, collect, store, manage} = fixture(3);
  await link();
  for (const channel of [tree, inn, unknown]) await watch(channel);
  const version = (await app.read('players')).version;
  const start = await collect(tree, 101);
  assert.deepEqual((await read()).data.position, {key:'arbre-geant', at:start});
  for (const [i,text] of ['Je pars à la taverne.', '*Je fais semblant d’entrer.*',
    '« Je suis sur place. »', '(( Je respire sous les branches. ))', 'Bob entre dans la salle.'].entries()) {
    await collect(inn, 102+i, text);
    assert.deepEqual((await read()).data.position, {key:'arbre-geant', at:start});
  }
  const visit = await collect(inn, 110, 'Alice entre dans la salle.');
  assert.deepEqual((await read()).data.position, {key:'taverne', at:visit});
  const back = await collect(tree, 112);
  await collect(inn, 111);
  await collect(unknown, 113);
  await manage('dossier_add', {type:'action', text:'Je respire sous les branches.'});
  for (let batch; (batch = await store.claimAnalysis());) await store.finishAnalysis(batch, []);
  assert.equal((await manage('dossier')).pending, 0);
  assert.deepEqual((await read()).data, {ok:true,playerId:alice,position:{key:'arbre-geant',at:back}});
  assert.deepEqual((await read(bob)).data, {ok:true,playerId:'p_bob',position:null});
  assert.deepEqual((await read(admin)).data, {ok:true,playerId:'p_admin',position:null});
  assert.equal((await app.read('players')).version, version);
  app.env.DISCORD_GUILD_ID = id(99);
  assert.equal((await read()).data.position, null);
  delete app.env.DISCORD_GUILD_ID;
  assert.equal((await read()).data.position, null);
});

test('Seul un administrateur associe un lieu réel à un salon actif, sans toucher à la collecte en cours', async () => {
  const {watch, link, collect, claim, store, guildId} = fixture(4);
  await link();
  await watch(unknown);
  const at = await collect(unknown, 101);
  assert.equal((await read()).data.position, null);
  const lease = await claim(unknown);
  const state = () => app.sql`SELECT watch_id, cursor_id, lease, next_poll, expires, last_sync
    FROM np_mj_channels WHERE guild_id = ${guildId}`;
  const before = await state();
  for (const cookie of [user, mj]) assert.equal((await assign('caserne', unknown, cookie)).status, 403);
  for (const value of ['constructor', 'aucun', [], 0, undefined]) assert.equal((await assign(value)).status, 400);
  assert.equal((await assign('caserne', tree)).status, 404);
  const res = await assign('caserne', unknown, admin, {channelName:'taverne',cursor:id(800),enabled:false});
  assert.equal(res.status, 200);
  assert.equal(res.data.channels[0].placeKey, 'caserne');
  assert.equal(res.data.channels[0].autoPlaceKey, null);
  assert.deepEqual(await state(), before);
  assert.deepEqual((await read()).data.position, {key:'caserne',at});
  assert.equal((await assign(null)).data.channels[0].placeKey, null);
  assert.equal((await read()).data.position, null);
  await store.ingest(lease, {cursor:id(102),messages:[]});
  await watch(unknown, false);
  assert.equal((await assign('caserne')).status, 404);
});

test('La suppression de la source, la suspension du suivi et la rupture de liaison retirent les preuves concernées', async () => {
  const {watch, link, collect, manage, store} = fixture(5);
  await link();
  await watch(tree);
  await watch(inn);
  const at = await collect(tree, 101);
  await collect(inn, 102);
  await store.finishAnalysis(await store.claimAnalysis(), []);
  const source = (await manage('dossier')).entries.find(e => e.messageId === id(102));
  await manage('dossier_delete', {entryId:source.id, revision:source.revision});
  assert.deepEqual((await read()).data.position, {key:'arbre-geant',at});
  await watch(tree, false);
  assert.equal((await read()).data.position, null);
  await watch(tree);
  assert.equal((await read()).data.position, null);
  await collect(tree, 103);
  assert.equal((await read()).data.position.key, 'arbre-geant');
  await link('');
  assert.equal((await read()).data.position, null);
  await link();
  assert.equal((await read()).data.position, null);
  await collect(inn, 104);
  assert.equal((await read()).data.position.key, 'taverne');
  await app.seed('players', app.players.filter(p => p.id !== alice));
  assert.equal((await read()).status, 404);
  await app.seed('accounts', app.accounts.map(a => ({...a, sessionVersion:1})));
  assert.equal((await read()).status, 401);
});

test('La relève automatique localise séparément deux personnages, sans commande ni analyse IA', async t => {
  const {createMapFixture}=require('./helpers/map-fixture');
  const {local,sync,queue,tree,inn,author,a,b,say,locationOf}=await createMapFixture();
  t.after(() => local.close());
  let step = 0;
  await sync.dispatch();
  await sync.handle(new Request('https://test.invalid/', {method:'POST', body:JSON.stringify(queue.shift())}),
    async () => {
      assert.equal(await locationOf(a), step++ === 0 ? 'arbre-geant' : 'taverne');
      assert.equal(await locationOf(b), 'taverne');
      if (step === 1) say(108, inn, author, '*Je m’installe sur un banc.*');
      await local.sql`UPDATE np_mj_channels SET next_poll = now()`;
    });
  assert.equal(step,4);
  assert.equal(await locationOf(a), 'taverne');
  assert.equal(await locationOf(b), 'taverne');
  assert.deepEqual(local.errors, []);
});
