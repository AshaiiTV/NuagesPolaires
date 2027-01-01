'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const {createLocalApp} = require('./helpers/local-app');

test('Registre admin · contrôle privé, identifiant exact et liaisons sans remplacement', async t => {
  const app = await createLocalApp();
  t.after(() => app.close());
  Object.assign(app.env, {DISCORD_GUILD_ID:'820000000000000003', DISCORD_BOT_TOKEN:'test-local'});
  const discordId = '820000000000000001';
  const playerId = 'p_alice';
  const verify = {action:'dossier', playerId, checkLink:discordId};
  const link = {action:'dossier_link', playerId, discordId, onlyIfFree:true};
  const admin = await app.cookie('admin');
  const panel = (body, cookie = admin) => app.call('mj-panel', body, cookie);

  for (const role of ['alice','designer','mj']) {
    const cookie = await app.cookie(role);
    for (const action of [verify,link]) assert.equal((await panel(action, cookie)).status,403);
    assert.equal((await app.call('auth', {action:'admin_link_account', accountId:'bob', pid:playerId}, cookie)).status,403);
  }
  for (const invalid of ['', 'Alice', '<@' + discordId + '>', 820000000000000000, '012345678901234567', '1'.repeat(21)]) {
    assert.equal((await panel({...verify, checkLink:invalid})).status,400);
    assert.equal((await panel({...link, discordId:invalid})).status,400);
  }
  const first = await panel(verify);
  assert.equal(first.data.linkChecked,true);
  assert.equal(first.data.discordId,'');
  assert.equal('entries' in first.data,false);
  const bindings = () => app.panel.require('./_shared/mj-store').dossiers.bindings();
  assert.equal((await bindings()).length,0);
  assert.equal((await panel(link)).status,200);
  const initial = await bindings();
  assert.equal(initial.length,1);
  assert.equal((await panel(verify)).data.discordId,discordId);
  assert.equal((await panel(link)).status,200);
  for (const conflict of [{playerId:'p_bob'}, {discordId:'820000000000000002'}]) {
    const body = {...link,...conflict};
    assert.equal((await panel({...verify, playerId:body.playerId, checkLink:body.discordId})).status,409);
    assert.equal((await panel(body)).status,409);
  }
  assert.deepEqual(await bindings(),initial);
  assert.deepEqual(app.errors,[]);
});

test('Deux administrateurs ne peuvent pas attribuer la même fiche à deux comptes simultanément', async t=>{
  const app=await createLocalApp();
  t.after(()=>app.close());
  const admin=await app.cookie('admin');
  const pid='p_alice';
  const data=(await app.read('accounts')).value;
  for (const a of data) if (['alice','bob'].includes(a.id)) a.pid=null;
  await app.seed('accounts',data);
  const link=(accountId,target=pid)=>app.call('auth',{action:'admin_link_account',onlyIfFree:true,accountId,pid:target},admin);
  const results=await Promise.all([link('alice'),link('bob')]);
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  const owners=(await app.read('accounts')).value.filter(a=>a.pid===pid);
  assert.equal(owners.length,1);
  assert.equal((await link(owners[0].id,'p_bob')).status,409);
  assert.equal((await link(owners[0].id)).status,200);
});
