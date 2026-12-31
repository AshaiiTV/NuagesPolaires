'use strict';

// Real UI and local session verification. OAuth actions and provider pages
// are fulfilled in memory. No real credentials or external network access.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { engine, touchOptions } = require('./helpers/ux-browser');
const { createLocalApp, hashPassword } = require('./helpers/local-app');

const providers = {
  discord: 'https://discord.com/oauth2/authorize',
  google: 'https://accounts.google.com/o/oauth2/v2/auth'
};
const password = 'Alice-audit-123!';
const proof = 'local-only'.padEnd(43, 'x');
const code = 'fixture-browser-code';
const callbackFile = path.resolve(__dirname, '../assets/connexion/retour.html');
const login = id => '#np-oauth-login [data-provider="' + id + '"]';
const account = (id, mode) => '#np-oauth-account [data-provider="' + id + '"][data-mode="' + mode + '"]';
const message = '#np-oauth-login-message';
const feedback = '#np-oauth-account-message';

async function shot(page, name) {
  if (!process.env.NP_TEST_OUTPUT) return;
  fs.mkdirSync(process.env.NP_TEST_OUTPUT, { recursive: true });
  const file = 'oauth-' + page.viewportSize().width + '-' + name + '.png';
  await page.screenshot({ path: path.join(process.env.NP_TEST_OUTPUT, file), animations: 'disabled' });
}

async function checkButton(page, selector) {
  const el = page.locator(selector);
  await el.waitFor();
  await el.scrollIntoViewIfNeeded();
  assert.ok(await el.evaluate(b => {
    const r = b.getBoundingClientRect();
    return r.left >= -1 && r.right <= innerWidth + 1 && r.height >= 40 &&
      b.scrollWidth <= b.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1 &&
      b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
  }), 'Commande lisible et accessible à ' + page.viewportSize().width + ' px ' + selector);
}

async function visit(browser, app, viewport, options, run) {
  const touch = viewport.width < 760;
  const context = await browser.newContext({
    viewport, ...touchOptions(touch), locale: 'fr-FR', serviceWorkers: 'block', reducedMotion: 'reduce'
  });
  const errors = [], starts = [], visits = [], finishes = [];
  const state = {
    providers: Object.keys(providers), linked: [], outcome: 'ok', ...options
  };
  const page = await context.newPage();
  page.setDefaultTimeout(18000);
  page.on('pageerror', e => errors.push(e.message));
  await context.routeWebSocket('**/*', ws => ws.close());
  await context.route('**/*', async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== app.origin) {
      if (!req.isNavigationRequest()) return route.abort();
      const start = starts.at(-1);
      if (!start || req.method() !== 'GET' || url.href !== providers[start.provider] + '?state=' + proof) {
        errors.push('Navigation non autorisée');
        return route.abort();
      }
      visits.push(start.provider);
      const answer = state.outcome === 'cancel' ? 'error=access_denied' : 'code=' + code;
      const destination = app.origin + '/connexion/' + start.provider + '/?state=' + proof + '&' + answer;
      return route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><script>location.replace(' + JSON.stringify(destination) + ')</script>'
      });
    }
    if (/^\/connexion\/(discord|google)\/$/.test(url.pathname)) {
      return route.fulfill({ path: callbackFile, contentType: 'text/html' });
    }
    if ([req.url(), req.headers().referer || ''].some(value => value.includes(proof) || value.includes(code))) {
      errors.push('Les paramètres de retour ont quitté la page de connexion.');
    }
    if (url.pathname !== '/.netlify/functions/auth') return route.continue();
    const data = req.postDataJSON();
    if (!data.action?.startsWith('oauth_')) return route.continue();
    if (req.method() !== 'POST' || url.search || req.postData().includes(password)) errors.push('Données de connexion inattendues');
    const fail = (status, error) => route.fulfill({ status, json: { ok: false, error } });
    if (data.action === 'oauth_status') {
      return state.down ? fail(503, 'Accès externe indisponible.') :
        route.fulfill({ json: { ok: true, providers: state.providers, linked: state.linked } });
    }
    if (data.action === 'oauth_finish') {
      const start = starts.at(-1);
      if (data.provider !== start?.provider || data.state !== proof ||
          (state.outcome === 'cancel' ? data.error !== 'access_denied' : data.code !== code)) {
        errors.push('Retour incohérent');
        return fail(400, 'Demande inattendue.');
      }
      finishes.push(data.provider);
      if (state.outcome === 'ok') {
        state.linked = [start.provider];
        const alice = app.accounts.find(a => a.id === 'alice');
        const token = app.auth.signToken(app.auth.makeSessionPayload(alice, undefined, start.remember));
        await context.addCookies([{ name: 'np_session', value: token, url: app.origin, httpOnly: true, sameSite: 'Strict' }]);
      }
      if (state.outcome === 'linked') state.linked.push(start.provider);
      return route.fulfill({ json: { ok: true, result: state.outcome } });
    }
    if (data.mode === 'link' || data.action === 'oauth_unlink') {
      if (data.passHash !== hashPassword(password)) return fail(403, 'Mot de passe incorrect.');
    } else if (data.passHash || data.pseudo) errors.push('Paramètres de connexion superflus');
    if (data.action === 'oauth_start' && state.providers.includes(data.provider)) {
      starts.push({ provider: data.provider, mode: data.mode, remember: data.remember });
      if (state.wait) await state.wait;
      const target = state.invalidURL ? 'https://accounts.google.com.example.invalid/' : providers[data.provider] + '?state=' + proof;
      return route.fulfill({ json: { ok: true, url: target } });
    }
    if (data.action === 'oauth_unlink' && state.linked.includes(data.provider)) {
      state.linked = state.linked.filter(id => id !== data.provider);
      return route.fulfill({ json: { ok: true } });
    }
    errors.push('Demande de connexion inattendue');
    return fail(400, 'Demande inattendue.');
  });
  const use = selector => touch ? page.locator(selector).tap() : page.locator(selector).press('Enter');
  try {
    await page.goto(app.origin);
    await page.locator('#db-loader').waitFor({ state: 'detached' });
    await use('.np-nav-login');
    await page.locator('#s-login.active #login-id').waitFor();
    await run({ page, state, starts, visits, use });
    assert.deepEqual(errors, []);
    assert.deepEqual(finishes, visits);
    assert.equal(context.pages().length, 1);
    assert.equal(new URL(page.url()).origin, app.origin);
    assert.equal(new URL(page.url()).search, '');
    const storage = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]));
    assert.ok(!storage.includes(password) && !storage.includes(hashPassword(password)));
    assert.ok(!storage.includes(code) && !storage.includes(proof));
  } catch (e) {
    await shot(page, 'echec').catch(() => {});
    throw e;
  } finally { await context.close(); }
}

async function loginAndManage({ page, state, starts, visits, use }, provider, linkProvider) {
  const desktop = page.viewportSize().width > 760;
  await page.locator(login(provider)).waitFor();
  await page.evaluate(() => document.fonts.ready);
  await shot(page, 'connexion');
  assert.equal(await page.locator('#np-oauth-login [data-provider]:visible').count(), 2);
  for (const id of Object.keys(providers)) {
    await checkButton(page, login(id));
    assert.match(await page.locator(login(id)).innerText(), new RegExp(id, 'i'));
  }
  if (desktop) await page.locator('#login-remember-label').click();
  await use(login(provider));
  await page.locator('#accueil.active .au-intro').filter({ hasText: 'Alice' }).waitFor();
  assert.deepEqual(starts, [{ provider, mode: 'login', remember: desktop }]);
  assert.deepEqual(visits, [provider]);
  assert.equal(await page.evaluate(() => window.CU.pid), 'p_alice');
  assert.equal(await page.evaluate(() => window._npRemember), desktop);
  assert.ok((await page.context().cookies()).some(c => c.name === 'np_session' && c.httpOnly));
  // Removal must remain available if a previously linked service is disabled.
  state.providers = state.providers.filter(id => id !== provider);
  await use('#hdr-profile');
  await use('#np-oauth-account > summary');
  await checkButton(page, account(provider, 'unlink'));
  await checkButton(page, account(linkProvider, 'link'));
  await use(account(linkProvider, 'link'));
  const field = page.locator('#np-oauth-password');
  await field.fill(password);
  await use('#np-oauth-cancel');
  await field.waitFor({ state: 'hidden' });
  assert.equal(starts.length, 1);
  await use(account(linkProvider, 'link'));
  assert.equal(await field.inputValue(), '');
  await field.fill('exemple-incorrect');
  await use('#np-oauth-confirm');
  await page.locator(feedback).filter({ hasText: /incorrect/ }).waitFor();
  assert.equal(starts.length, 1);
  state.outcome = 'linked';
  await field.fill(password);
  await checkButton(page, '#np-oauth-confirm');
  await use('#np-oauth-confirm');
  await page.locator('#profil.active ' + account(linkProvider, 'unlink')).waitFor();
  await page.locator(feedback).filter({ hasText: /associ|li[ée]/i }).waitFor();
  assert.deepEqual(visits, [provider, linkProvider]);
  assert.equal(starts[1].mode, 'link');
  assert.equal(starts.length, 2);
  await checkButton(page, account(linkProvider, 'unlink'));
  await shot(page, 'associe');
  await use(account(linkProvider, 'unlink'));
  await field.fill('exemple-incorrect');
  await use('#np-oauth-confirm');
  await page.locator(feedback).filter({ hasText: /incorrect/ }).waitFor();
  assert.deepEqual(state.linked, [provider, linkProvider]);
  assert.equal(await field.inputValue(), '');
  await field.fill(password);
  await use('#np-oauth-confirm');
  await page.locator(account(linkProvider, 'link')).waitFor();
  assert.deepEqual(state.linked, [provider]);
  await use(account(provider, 'unlink'));
  await field.fill(password);
  await use('#np-oauth-confirm');
  await page.locator(feedback).filter({ hasText: new RegExp(provider + ' a été dissocié', 'i') }).waitFor();
  await page.locator(account(linkProvider, 'link')).waitFor();
  assert.equal(await page.locator('#np-oauth-account [data-provider]:visible').count(), 1);
  assert.deepEqual(state.linked, []);
  assert.equal(await page.evaluate(() => window.CU.pid), 'p_alice');
}

async function lateReply({ page, state, starts, visits, use }) {
  let release;
  state.wait = new Promise(done => { release = done; });
  const isStart = request => request.url().endsWith('/auth') && request.postDataJSON()?.action === 'oauth_start';
  const started = page.waitForRequest(isStart);
  try {
    await page.locator(login('google')).evaluate(b => { b.click(); b.click(); });
    await started;
    assert.ok(await page.locator('#login-submit').isDisabled());
  } finally { release(); }
  await page.locator(message).filter({ hasText: /\S/ }).waitFor();
  assert.equal(starts.length, 1);
  assert.deepEqual(visits, []);
  assert.ok(await page.locator('#login-submit').isEnabled());
  await use('#login-form .np-form-back');
  await page.locator('#s-home.active').waitFor();
}

async function invalidReturns({ page, starts }) {
  const root = new URL(page.url()).origin;
  const callback = root + '/connexion/discord/?code=' + code;
  await page.locator(login('discord')).waitFor();
  await page.evaluate(() => document.fonts.ready);
  await shot(page, 'connexion');
  await page.goto(callback);
  await page.locator('[role=status]').filter({ hasText: /expir/i }).waitFor();
  assert.equal(new URL(page.url()).search, '');
  await page.goto(callback + '&state=' + proof + '&state=repeated', { waitUntil: 'commit' });
  await page.locator('#s-login.active ' + message).filter({ hasText: /\S/ }).waitFor();
  await page.goto(root + '/?np_connexion=ok#accueil');
  await page.locator('#s-login.active ' + message).filter({ hasText: /\S/ }).waitFor();
  assert.equal(await page.locator('#s-app.active').count(), 0);
  assert.deepEqual(starts, []);
}

async function main() {
  const app = await createLocalApp({ httpPreview: true });
  let browser;
  try {
    browser = await engine.launch();
    const mobile = { width: 320, height: 568 }, desktop = { width: 1440, height: 900 };
    for (const viewport of [desktop, mobile]) {
      for (const [provider, linkProvider] of [['discord', 'google'], ['google', 'discord']]) {
        await visit(browser, app, viewport, {}, ctx => loginAndManage(ctx, provider, linkProvider));
        console.log(viewport.width, 'Connexion', provider, 'et préférence de session, liaison et dissociation', linkProvider, 'vérifiées.');
      }
    }
    await visit(browser, app, desktop, { invalidURL: true }, lateReply);
    await visit(browser, app, { width: 390, height: 844 }, {}, invalidReturns);
    for (const [provider, outcome] of [
      ['discord', 'unlinked'], ['google', 'cancel'], ['discord', 'error'], ['google', 'conflict']
    ]) {
      await visit(browser, app, mobile, { providers: [provider], outcome }, async ({ page, use, visits }) => {
        await page.locator(login(provider)).waitFor();
        assert.equal(await page.locator('#np-oauth-login [data-provider]:visible').count(), 1);
        const callback = page.waitForRequest(r => r.url().startsWith(app.origin + '/?np_connexion=' + outcome));
        await use(login(provider));
        await callback;
        await page.waitForLoadState('domcontentloaded');
        await page.locator('#s-login.active ' + message).filter({ hasText: /\S/ }).waitFor();
        await page.locator('#db-loader').waitFor({ state: 'detached' });
        assert.deepEqual(visits, [provider]);
        assert.equal(await page.locator('#s-app.active').count(), 0);
        assert.equal(await page.locator('#login-submit').isEnabled(), true);
        if (outcome === 'unlinked') await shot(page, 'sans-liaison');
      });
    }
    for (const down of [false, true]) {
      await visit(browser, app, mobile, { providers: [], down }, async ({ page, use, starts }) => {
        await page.locator('#np-oauth-unavailable summary').waitFor();
        assert.equal(await page.locator('#np-oauth-login [data-provider]:visible').count(), 0);
        await checkButton(page, '#login-submit');
        await page.locator('#login-id').fill('Alice');
        await page.locator('#login-pass').fill(password);
        await use('#login-submit');
        await page.locator('#accueil.active .au-intro').filter({ hasText: 'Alice' }).waitFor();
        assert.deepEqual(starts, []);
      });
    }
    assert.deepEqual(app.errors, []);
    assert.equal(app.requests.filter(r => ['register', 'patch_own_player'].includes(r.action)).length, 0);
    console.log('Retours refusés, configuration absente ou partielle et accès par mot de passe vérifiés. Fournisseurs simulés.');
  } finally { await browser?.close(); await app.close(); }
}

main().catch(e => { console.error(e); process.exitCode = 1; });
