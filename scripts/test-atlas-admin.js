'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { createLocalApp } = require('./helpers/local-app');
const { siteParents } = require('../assets/js/atlas-lieux');

let app, admin, endpoint;
before(async () => {
  app = await createLocalApp();
  endpoint = app.origin + '/.netlify/functions/atlas-admin';
  admin = await app.cookie('admin');
});
after(async () => {
  await app?.close();
  assert.deepEqual(app.errors, []);
});

async function request(cookie, method = 'GET', headers = { origin: app.origin }, query = '') {
  const res = await fetch(endpoint + query, {
    method, headers: { ...headers, ...(cookie ? { cookie } : {}) }
  });
  assert.match(res.headers.get('cache-control'), /private, no-store/);
  assert.equal(res.headers.get('cross-origin-resource-policy'), 'same-origin');
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  if (res.status !== 200) assert.equal((await res.text()).length, 0);
  return res;
}

test('La prévisualisation et la vérification de session sont réservées aux administrateurs', async () => {
  for (const method of ['GET', 'HEAD']) {
    assert.equal((await request(null, method)).status, 401);
    for (const id of ['alice', 'mj', 'designer']) {
      assert.equal((await request(await app.cookie(id), method)).status, 403);
    }
    assert.equal((await request(admin, method, {})).status, 403);
    assert.equal((await request(admin, method, { origin: 'https://other.invalid' })).status, 403);
    assert.equal((await request(admin, method, { referer: app.origin + '/#cartes', 'sec-fetch-site':'cross-site' })).status, 403);
    assert.equal((await request(admin, method, undefined, '?zone=s01')).status, 404);
  }
  assert.equal((await request(admin, 'POST')).status, 405);
  assert.equal((await request(admin, 'HEAD')).status, 204);
});

test('Toutes les scènes privées sont exécutables en consultation sans modifier la campagne ni le filtre public', async () => {
  await app.seed('np_atlas_progress', { routes: { s01: { stage: 1, pending: true } } });
  const snapshot = () => app.sql`SELECT key, md5(value::text) AS version, updated_at FROM np_store ORDER BY key`;
  const prior = await snapshot();
  const res = await request(admin, 'GET', { referer: app.origin + '/', 'sec-fetch-site': 'same-origin' });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /javascript/);
  const source = await res.text();
  const window = {};
  vm.runInNewContext(source, { window }, { timeout: 5000 });
  assert.equal(window.NPAtlasAdminReady, true);
  const ids = ['z1', 'z2', 'z3', 'z4', 'z5', ...Object.keys(siteParents)];
  assert.equal(ids.length, 60);
  assert.deepEqual(Object.keys(window.NPAtlasZones).sort(), ids.sort());
  for (const id of ['nord', ...ids]) {
    const scene = id === 'nord' ? window.NPAtlasNorth : window.NPAtlasZones[id];
    assert.equal(typeof scene.create, 'function', id);
    assert.ok(source.includes(app.atlas.scenes[id]), id);
    const query = id === 'nord' ? '' : '?zone=' + id;
    const normal = await fetch(app.origin + '/.netlify/functions/atlas-nord' + query, { headers:{ cookie: admin } });
    assert.equal(normal.status, 404, id);
    assert.equal((await normal.text()).length, 0, id);
  }
  assert.deepEqual(await snapshot(), prior);
});

test('La lecture du rôle et de la session est renouvelée à chaque consultation', async () => {
  try {
    for (const [change, status] of [[{ role:'mj' }, 403], [{ sessionVersion:1 }, 401], [{ forcePasswordReset:true }, 401]]) {
      await app.seed('accounts', app.accounts.map(a => a.id === 'admin' ? { ...a, ...change } : a));
      for (const method of ['GET', 'HEAD']) assert.equal((await request(admin, method)).status, status);
    }
  } finally {
    await app.seed('accounts', app.accounts);
  }
});

test('Une clé de scène absente interdit toute diffusion partielle', async () => {
  for (const key of ['NP_ATLAS_SCENES_V1_C7A2', 'NP_ATLAS_SITES_V1']) {
    const saved = app.env[key];
    try {
      delete app.env[key];
      assert.equal((await request(admin)).status, 503);
      assert.equal((await request(await app.cookie('mj'))).status, 403);
    } finally {
      app.env[key] = saved;
    }
  }
});
