'use strict';
const assert = require('node:assert/strict');
const { engine, touchOptions } = require('./helpers/ux-browser');
const { createLocalApp } = require('./helpers/local-app');

function pause() {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  return { gate, release };
}
const ready = page => page.locator('#db-loader').waitFor({ state: 'detached' });
const canRestore = page => page.evaluate(() => NPPortal.canRestore());
const at = (page, id) => page.locator('#' + id + '.screen.active').waitFor();

async function home(page, app) {
  await page.goto(app.origin);
  await ready(page);
  assert.equal(await canRestore(page), true);
  const card = page.locator('.np-start-card');
  for (const login of [false, true]) {
    await card.evaluate(el => {
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
      el.addEventListener('click', () => { window.departureY = scrollY; }, { capture: true, once: true });
    });
    await card.tap();
    const y = await page.evaluate(() => window.departureY);
    assert.ok(y > 0);
    await page.locator('#s-first-steps h1:focus').waitFor();
    assert.equal(await canRestore(page), false);
    if (login) {
      await page.getByRole('button', { name: 'J’ai déjà un compte' }).tap();
      assert.equal(await canRestore(page), true);
      await page.fill('#login-pass', 'fictif');
      assert.equal(await canRestore(page), false);
    }
    const count = await page.evaluate(() => history.length);
    await page.locator(login ? '#login-form .btn-out' : '#s-first-steps .np-steps-footer button').tap();
    await page.locator('#s-home.active.screen-enter').waitFor();
    await page.waitForFunction(top => Math.abs(scrollY - top) <= 1, y);
    assert.equal(await page.evaluate(() => history.state.npPortal.index), 0);
    assert.equal(await page.evaluate(() => history.length), count);
    assert.equal(await page.inputValue('#login-pass'), '');
    assert.ok(await card.evaluate(el => document.activeElement === el));
  }
  await page.locator('#np-communaute [data-np-help]').tap();
  assert.equal(await canRestore(page), false);
  await page.goBack();
  await page.locator('#np-access-help').waitFor({ state: 'hidden' });
  assert.equal(await canRestore(page), false, "Un retour à la carte d’origine garde la priorité sur une ancienne session");
  await page.locator('.np-nav-login').tap();
  await at(page, 's-login');
  assert.equal(await canRestore(page), true, "Un choix explicite de l’espace joueur autorise à nouveau la restauration");
}

async function queuedHelp(page, app) {
  const main = pause(), send = pause(), requests = [];
  await page.route(app.origin + '/assets/js/main.js', async route => {
    await main.gate;
    await route.continue();
  });
  await page.route(app.origin + '/.netlify/functions/auth', async route => {
    const action = route.request().postDataJSON().action;
    requests.push(action);
    if (action === 'request_access_help') await send.gate;
    await route.continue();
  });
  try {
    await page.goto(app.origin, { waitUntil: 'commit' });
    await page.locator('.np-nav-login').tap();
    await page.fill('#login-id', 'Alice');
    assert.equal(await canRestore(page), false);
    await page.fill('#login-pass', 'Alice-audit-123!');
    await page.locator('#login-remember-label').tap();
    await page.locator('#login-submit').tap();
    await page.locator('#login-form[aria-busy=true]').waitFor();
    await page.locator('#login-help').tap();
    assert.ok(await page.locator('#login-submit').isEnabled());
    await page.fill('#help-discord', '@contact_fictif');
    await page.locator('#help-submit').tap();
    await page.locator('#help-form[aria-busy=true]').waitFor();
    assert.equal(await canRestore(page), false);
    assert.doesNotMatch(await page.evaluate(() => JSON.stringify(history.state)), /Alice|contact_fictif/);
    main.release();
    await page.locator('#help-discord[readonly]').waitFor();
    assert.equal(await page.locator('#help-pseudo').isEditable(), false);
  } finally {
    main.release();
    send.release();
  }
  await page.locator('#help-result').filter({ hasText: 'Demande reçue' }).waitFor();
  await page.goBack();
  await page.locator('#np-access-help').waitFor({ state: 'hidden' });
  await at(page, 's-login');
  await page.goForward();
  await page.locator('#np-access-help[open]').waitFor();
  assert.equal(await page.inputValue('#help-discord'), '');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => history.state?.npPortal?.index === 1);
  await at(page, 's-login');
  assert.equal(await page.inputValue('#login-id'), 'Alice');
  assert.ok(await page.locator('#login-remember').isChecked());
  assert.deepEqual(requests.filter(action => ['login', 'request_access_help'].includes(action)), ['request_access_help']);
}

async function backDuringRequest(page, app, register) {
  const pending = pause(), action = register ? 'register' : 'login';
  await page.goto(app.origin);
  await ready(page);
  await page.route(app.origin + '/.netlify/functions/auth', async route => {
    if (route.request().postDataJSON().action === action) await pending.gate;
    await route.continue();
  });
  if (register) {
    await page.locator('.np-hero-actions .np-action-primary').tap();
    await page.locator('.hrp-actions .btn').tap();
    await page.fill('#reg-pseudo', 'Alice');
    await page.fill('#reg-pass', 'test-fictif');
    await page.fill('#reg-pass2', 'test-fictif');
  } else {
    await page.locator('.np-nav-login').tap();
    await page.fill('#login-id', 'Alice');
    await page.fill('#login-pass', 'test-fictif');
  }
  const request = page.waitForRequest(r => r.url().endsWith('/auth') && r.postDataJSON().action === action);
  try {
    await page.locator(register ? '#reg-btn' : '#login-submit').tap();
    await request;
    assert.equal(await canRestore(page), false);
    assert.equal(await page.locator(register ? '#reg-pseudo' : '#login-id').isEditable(), false);
    await page.goBack();
    await page.waitForFunction(index => history.state?.npPortal?.index === index, register ? 2 : 1);
  } finally { pending.release(); }
  if (register) {
    await page.locator('#err-reg').filter({ hasText: 'déjà pris' }).waitFor();
    await page.locator('#reg-back').tap();
    await at(page, 's-hrp');
    assert.equal(await page.inputValue('#reg-pass'), 'test-fictif');
    await page.goForward();
    await at(page, 's-register');
    await page.reload();
    await at(page, 's-register');
    await page.goBack();
    await at(page, 's-hrp');
  } else {
    await page.locator('#err-login').filter({ hasText: 'incorrect' }).waitFor();
    await page.keyboard.press('Escape');
    await at(page, 's-home');
  }
}

async function missingHelp(page, app) {
  await page.route(app.origin + '/assets/js/access-help.js', route => route.abort());
  await page.goto(app.origin);
  await ready(page);
  await page.locator('.np-nav-login').tap();
  await page.locator('#login-help').tap();
  await page.locator('#np-opening a:focus').waitFor();
}

(async () => {
  const app = await createLocalApp({ httpPreview: true });
  let browser;
  try {
    browser = await engine.launch();
    for (const [run, register] of [[home], [queuedHelp], [backDuringRequest, false], [backDuringRequest, true], [missingHelp]]) {
      const page = await browser.newPage({ viewport: { width: 390, height: 640 }, ...touchOptions(), locale: 'fr-FR' });
      page.setDefaultTimeout(11000);
      const errors = [];
      page.on('pageerror', err => errors.push(err.stack));
      await page.route('**/*', route => route.request().url().startsWith(app.origin + '/') ? route.continue() : route.abort());
      await run(page, app, register);
      assert.deepEqual(errors, []);
      await page.close();
      console.log(engine.name(), run.name, register === undefined ? '' : register ? 'inscription' : 'connexion');
    }
  } finally {
    await browser?.close();
    await app.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
