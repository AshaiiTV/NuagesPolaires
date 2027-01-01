'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test, before, after, beforeEach } = require('node:test');
const { createLocalApp } = require('./helpers/local-app');

const source = fs.readFileSync(path.join(__dirname, '../assets/js/main.js'), 'utf8');
function section(start, end) {
  const i = source.indexOf(start), j = source.indexOf(end, i);
  assert.ok(i >= 0 && j > i);
  return source.slice(i, j);
}
const client = [
  section('function _dbSessionChangedError(){', 'async function apiAuth('),
  section('function _hydrateBundleData(', 'const BUILTIN_THEME_IDS'),
  section('function _rememberDbVersions(versions){', 'var _dbToken ='),
  section('function _cloneForDb(value){', 'function _deleteDbKey(key){'),
  section('function sv(k, v){', 'async function _confirmDbSave('),
  section('function gp(){', 'function gb(){')
].join('\n');

// Each synthetic data URL is 349,999 characters. No real player images are used.
const image = ch => 'data:image/webp;base64,' + ch.repeat(349976);
const clone = value => JSON.parse(JSON.stringify(value));
let app, admin, initial;
before(async () => {
  app = await createLocalApp();
  admin = await app.cookie('admin');
  initial = app.players.map((p, i) => ({...p, avatar:image('ABC'[i])}));
});
after(async () => { if (app) await app.close(); });
beforeEach(async () => { await app.seed('players', initial); });

async function fixture(id = 'admin') {
  const cookie = await app.cookie(id);
  const writes = [];
  const c = {
    console, CU:app.accounts.find(a => a.id === id), _dbSessionGeneration:1,
    _dbToken:true, _dbOffline:false, _dbCache:{}, _dbVersions:{}, _DB_WRITE_QUEUE:{},
    _themePreferenceRevision:0, _themeSelection:null, _LOCAL_ONLY_KEYS:[],
    _isPrivateKey:() => true, _isLegacyCombatArchiveStorageKey:() => false, _isDbBackedKey:() => true,
    _normalizeDbValueForKey:(_k, v) => clone(v), _npClone:clone, _reportDbWriteError(){}, _reportDbWriteSuccess(){},
    sto:key => c._dbCache[key], isStaffRole:user => ['admin','mj'].includes(user.role),
    localStorage:{removeItem(){},setItem(){}},
    async fetch(_url, init) {
      const payload = JSON.parse(init.body);
      const response = await app.call('db', payload, cookie);
      if (payload.action === 'set') writes.push({
        sent:init.body.length, received:JSON.stringify(response.data).length, status:response.status,
        retained:payload.value.filter(p => p.avatar === null).map(p => p.id)
      });
      return {ok:response.status < 400, status:response.status, json:async () => response.data};
    }
  };
  c.window = c;
  vm.createContext(c);
  vm.runInContext(client, c);
  const bundle = await app.call('auth', {action:'session_bundle'}, cookie);
  assert.equal(bundle.status, 200);
  c._hydrateBundleData(bundle.data);
  return {c, writes};
}

test('Four large portraits survive staff edits, reordering, creation and explicit removal', async () => {
  const {c, writes} = await fixture();
  const all = c.gp();
  assert.ok(JSON.stringify(all).length > 1048576);
  const full = await app.call('db',{action:'set',key:'players',expectedVersion:c._dbVersions.players,value:all},admin);
  assert.equal(full.status,413);
  const fourth = {...all[0], id:'fourth', name:'Fourth', avatar:image('D')};
  const added = await c.sp([...all].reverse().concat(fourth));
  assert.ok(added.value.every(p => p.avatar.length === 349999));
  assert.equal(writes[0].retained.length,3);
  assert.ok(writes[0].sent < 400000 && writes[0].received < 400000);
  const edit = c._savePlayerPatch('p_alice',{avatar:image('E')});
  assert.ok(c.gp().find(p => p.id === 'p_alice').avatar === image('B'));
  await edit;
  assert.ok(writes[1].sent < 400000 && writes[1].received < 400000);
  await c._savePlayerPatch('fourth',{avatar:''});
  const sheet = c.gp().find(p => p.id === 'p_admin');
  sheet.xp = 5;
  await c.sp(c.gp());
  assert.ok(writes[3].sent < 50000 && writes[3].received < 50000);
  const saved = (await app.read('players')).value;
  for (const [id,ch] of [['p_admin','A'],['p_alice','E'],['p_bob','C'],['fourth','']]) {
    assert.ok(saved.find(p => p.id === id).avatar === (ch ? image(ch) : ''), id);
  }
  assert.equal(saved.find(p => p.id === 'p_admin').xp,5);
  assert.ok(writes.every(w => w.status === 200));
});

test('Rejected changes do not replace the visible portrait, and a fresh read recovers after a conflict', async () => {
  const {c, writes} = await fixture();
  await assert.rejects(c._savePlayerPatch('p_bob',{avatar:image('F')+'FFFF'}), {status:400});
  assert.ok(c.gp().find(p => p.id === 'p_bob').avatar === image('C'));
  await c._savePlayerPatch('p_bob',{avatar:image('G')});
  const concurrent = (await app.read('players')).value;
  concurrent[2].avatar = image('H');
  await app.seed('players',concurrent);
  await assert.rejects(c._savePlayerPatch('p_bob',{avatar:image('I')}), {code:'VERSION_CONFLICT'});
  assert.ok(c.gp().find(p => p.id === 'p_bob').avatar === image('G'));
  assert.ok((await app.read('players')).value[2].avatar === image('H'));
  await c._dbCall({action:'get',key:'players'});
  await c.sp(c.gp());
  assert.equal(writes.at(-1).retained.length,3);
  assert.ok((await app.read('players')).value[2].avatar === image('H'));
});

test('Stored references require matching ids, existing portraits, staff permissions and explicit opt-in', async () => {
  const db = await app.read('players');
  const compact = {action:'set',key:'players',expectedVersion:db.version,retainPlayerAvatars:true,
    value:db.value.map(p => ({...p,avatar:null}))};
  const save = async (data, cookie=admin) => (await app.call('db', data, cookie)).status;
  assert.equal(await save({...compact,retainPlayerAvatars:false}),400);
  assert.equal(await save({...compact,value:compact.value.concat({id:'missing',avatar:null})}),400);
  assert.equal(await save(compact,await app.cookie('alice')),403);
  const {c} = await fixture('mj');
  await assert.rejects(c._savePlayerPatch('p_bob',{avatar:image('X')}), {status:403});
  assert.ok(c.gp().find(p => p.id === 'p_bob').avatar === image('C'));
  assert.equal((await app.read('players')).version,db.version);
  await app.seed('players',app.players);
  const old = await app.read('players');
  assert.equal(await save({...compact,expectedVersion:old.version}),400);
  assert.equal(await save({action:'set',key:'players',expectedVersion:old.version,value:old.value}),200);
});

test('Two sessions cannot silently overwrite one another and queued stale snapshots stay blocked', async () => {
  const a = await fixture(), b = await fixture();
  const edits = await Promise.allSettled([
    a.c._savePlayerPatch('p_alice',{avatar:image('X')}),
    b.c._savePlayerPatch('p_bob',{avatar:image('Y')})
  ]);
  assert.equal(edits.filter(r => r.status === 'fulfilled').length,1);
  assert.equal(edits.find(r => r.status === 'rejected').reason.code,'VERSION_CONFLICT');
  const winner = edits[0].status === 'fulfilled' ? a : b;
  const edit = winner.c._savePlayerPatch('p_admin',{avatar:image('Z')});
  const stale = winner.c.sp(winner.c.gp());
  await Promise.all([edit, assert.rejects(stale, {code:'VERSION_CONFLICT'})]);
  const persisted = (await app.read('players')).value;
  assert.ok(persisted[0].avatar === image('Z'));
  assert.ok(winner.c.gp()[0].avatar === image('Z'));
  assert.ok(persisted[1].avatar === image(winner === a ? 'X' : 'B'));
  assert.ok(persisted[2].avatar === image(winner === b ? 'Y' : 'C'));
});

test('The collection limit still applies to the complete data after resolving compact writes', async () => {
  const players = Array.from({length:12},(_,i) => ({
    ...initial[0], id:'hero'+i, avatar:i < 11 ? image('K') : ''
  }));
  await app.seed('players',players);
  const {c, writes} = await fixture();
  await assert.rejects(c._savePlayerPatch('hero11',{avatar:image('L')}), {status:400});
  assert.ok(writes[0].sent < 500000);
  assert.equal(writes[0].retained.length,11);
  assert.equal(c.gp()[11].avatar.length,0);
  assert.equal((await app.read('players')).value[11].avatar.length,0);
});
