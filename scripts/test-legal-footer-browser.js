'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { engine, touchOptions } = require('./helpers/ux-browser');
const { createLocalApp } = require('./helpers/local-app');

const destinations = [
  '/mentions-legales/', '/confidentialite/', '/cookies/', '/reglement/', '/mentions-legales/#contact'
];

async function publicPages(browser, app, width, height) {
  const page = await browser.newPage({
    viewport:{width,height}, ...touchOptions(width < 700), javaScriptEnabled:false,
    colorScheme:width === 390 ? 'dark' : 'light', locale:'fr-FR'
  });
  const thirdParties = new Set();
  await page.route('**/*', route=>{
    const url = new URL(route.request().url());
    if (url.origin === app.origin) return route.continue();
    thirdParties.add(url.hostname);
    return route.abort();
  });
  for (const href of destinations) {
    const response = await page.goto(app.origin + href);
    assert.equal(response.status(),200);
    await page.locator('h1').waitFor();
    await page.evaluate(()=>document.fonts.ready);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1), href);
    assert.ok(await page.evaluate(()=>[...document.querySelectorAll('h1,h2,p,a,li')].every(el=>{
      const rect=el.getBoundingClientRect();
      return rect.left >= -1 && rect.right <= innerWidth + 1;
    })), 'Largeur des textes de ' + href);
    if (href.includes('#contact')) {
      const contact = page.locator('#contact a[href^="mailto:"]');
      await contact.waitFor();
      const bounds = await contact.boundingBox();
      assert.ok(bounds.y >= 0 && bounds.y + bounds.height < height, 'Adresse visible via le lien Contact');
    }
    if (process.env.NP_TEST_OUTPUT) {
      const file = 'doc-' + engine.name() + '-' + width + '-' + href.split('/')[1] + (href.includes('#') ? '-contact' : '') + '.png';
      await page.screenshot({path:path.join(process.env.NP_TEST_OUTPUT,file)});
    }
  }
  assert.deepEqual([...thirdParties], []);
  assert.deepEqual(await page.context().cookies(), []);
  await page.close();
}

async function exercise(browser, app, width, height, errors) {
  const page = await browser.newPage({
    viewport: { width, height }, ...touchOptions(width < 700), locale: 'fr-FR', reducedMotion: 'reduce'
  });
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== app.origin) return route.abort();
    if (url.pathname === '/.netlify/functions/auth' && request.postDataJSON()?.action === 'oauth_status') {
      return route.fulfill({ json: { ok: true, providers: ['discord', 'google'], linked: [] } });
    }
    return route.continue();
  });
  const el = selector => page.locator(selector);
  async function check(screen) {
    await el('#' + screen + '.active').waitFor();
    await page.evaluate(() => document.fonts.ready);
    const nav = el('footer .np-legal-links:visible');
    await nav.waitFor();
    assert.equal(await nav.count(), 1, screen);
    assert.ok(await nav.getAttribute('aria-label'));
    const links = nav.locator('a');
    assert.deepEqual(await links.evaluateAll(list => list.map(a => a.getAttribute('href'))), destinations, screen);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Largeur de ' + screen);
    for (const [i, href] of destinations.entries()) {
      // Playwright's WebKit skips all anchors on Tab. Check each focus target directly there.
      if (!i || engine.name() === 'webkit') await links.nth(i).focus();
      else await page.keyboard.press('Tab');
      const state = await links.nth(i).evaluate(a => {
        a.scrollIntoView({ block: 'center', behavior: 'instant' });
        const box = a.getBoundingClientRect();
        const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
        return {
          focus: a.tabIndex === 0 && a === document.activeElement,
          size: box.width >= 44 && box.height >= 44 && parseFloat(getComputedStyle(a).fontSize) >= 14,
          visible: box.left >= 0 && box.right <= innerWidth + 1 && a.contains(hit)
        };
      });
      assert.deepEqual(state, { focus: true, size: true, visible: true }, screen + ' ' + href);
    }
    if (process.env.NP_TEST_OUTPUT) {
      const file = 'pied-' + engine.name() + '-' + width + '-' + screen + '.png';
      await page.screenshot({path: path.join(process.env.NP_TEST_OUTPUT, file), animations: 'disabled'});
    }
  }

  await page.goto(app.origin);
  await el('#db-loader').waitFor({ state: 'detached' });
  await check('s-home');
  await el('.np-start-card').click();
  await check('s-first-steps');
  await el('#s-first-steps .np-steps-step').nth(1).getByRole('button', {name:'Lire le règlement et m’inscrire'}).click();
  await check('s-hrp');
  await el('.hrp-actions .btn').click();
  await check('s-register');
  await el('#reg-pseudo').fill('Visiteur' + width);
  await el('#reg-pass').fill('Exemple123!');
  await el('#reg-pass2').fill('Exemple123!');
  const popup = page.waitForEvent('popup');
  await el('#reg-form .np-data-note a[href="/confidentialite/"]').click();
  const policy = await popup;
  await policy.locator('h1').waitFor();
  await policy.close();
  assert.equal(await el('#reg-pseudo').inputValue(), 'Visiteur' + width);
  await el('#reg-btn').click();
  await el('#accueil.active .au-intro').waitFor();
  await check('accueil');
  await page.context().clearCookies();
  await page.goto(app.origin);
  await el('#db-loader').waitFor({ state: 'detached' });
  for (const id of ['s-pending', 's-reset', 's-login']) {
    await page.evaluate(id => showScreen(id), id);
    await check(id);
  }
  await el('#np-oauth-login [data-provider="discord"]').waitFor();
  assert.ok(await el('#np-oauth-login .np-data-note a[href="/confidentialite/"]').isVisible());
  await el('#login-id').fill('Alice');
  await el('#login-pass').fill('Alice-audit-123!');
  await el('#login-submit').click();
  await el('#accueil.active .au-intro').filter({ hasText: 'Alice' }).waitFor();
  await page.goto(app.origin + '/#fiche');
  await el('#fiche.active #p-nom').filter({ hasText: 'Alice' }).waitFor();
  await check('fiche');
  await el('#hdr-profile').click();
  await el('#profil.active .np-account-shell').waitFor();
  await check('profil');
  const warning = el('#np-account-delete-warning');
  assert.match(await warning.innerText(), /dossiers RP et les archives peuvent rester/);
  assert.equal(await warning.locator('a').getAttribute('href'), '/confidentialite/#droits');
  await el('.np-app-footer a[href="/reglement/"]').press('Enter');
  await page.waitForURL(app.origin + '/reglement/');
  await el('h1').waitFor();
  await page.close();
}

(async () => {
  const app = await createLocalApp({httpPreview: true});
  const errors = [];
  let browser;
  try {
    browser = await engine.launch();
    for (const [width, height] of [[320, 568], [390, 844], [1440, 900]]) {
      await publicPages(browser, app, width, height);
      await exercise(browser, app, width, height, errors);
      console.log('Pied de page et parcours de compte vérifiés', engine.name(), width, height);
    }
    assert.deepEqual(errors, []);
    assert.deepEqual(app.errors, []);
  } finally {
    await browser?.close();
    await app.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
