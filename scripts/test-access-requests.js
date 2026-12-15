'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createLocalApp } = require('./helpers/local-app');

test('Une demande reste privée, sans mutation de compte, et expire après sept jours', async t => {
  const app = await createLocalApp();
  t.after(() => app.close());
  const post = (body, cookie) => app.call('auth', body, cookie);
  const request = { action:'request_access_help', kind:'access', pseudo:'Alice', discord:'@contact_fictif' };
  const queue = { action:'admin_access_requests' };
  const before = await app.read('accounts');
  const admin = await app.cookie('admin');
  assert.equal((await post({ ...request, discord:'Nom invalide' })).status, 400);
  assert.equal((await post({ ...request, pseudo:'' })).status, 400);
  const first = await post(request);
  assert.equal(first.status, 202);
  assert.deepEqual(first.data, { ok:true });
  assert.equal(first.headers['Set-Cookie'], undefined);
  assert.deepEqual((await post({ ...request, pseudo:'Inconnu' })).data, first.data);
  assert.deepEqual((await post(request)).data, first.data);
  assert.deepEqual(await app.read('accounts'), before);
  const entries = (await post(queue, admin)).data.requests;
  assert.equal(entries.length, 2);
  assert.ok(entries.every(item => item.discord === 'contact_fictif'));
  const close = { action:'admin_close_request', id:entries[0].id };
  for (const role of [null, 'mj', 'designer', 'alice']) {
    const cookie = role && await app.cookie(role);
    assert.equal((await post(queue, cookie)).status, 403);
    assert.equal((await post(close, cookie)).status, 403);
    assert.doesNotMatch(JSON.stringify((await app.call('db', { action:'get_all' }, cookie)).data), /contact_fictif/);
  }
  assert.doesNotMatch(JSON.stringify((await app.call('db', { action:'get_public_bundle' })).data), /contact_fictif/);
  assert.equal((await post(close, admin)).data.requests.length, 1);
  await app.database.exec("UPDATE np_access_requests SET submitted = now() - interval '8 days'");
  assert.deepEqual((await post(queue, admin)).data.requests, []);
  assert.equal((await app.database.query('SELECT id FROM np_access_requests')).rows.length, 0);
  for (let i=0; i<5; i++) assert.equal((await post(request)).status, 202);
  assert.equal((await post(request)).status, 429);
  assert.equal((await post(queue, admin)).status, 200);
  assert.deepEqual(app.errors, []);
});
