'use strict';
const assert = require('node:assert/strict');
const { engine, touchOptions } = require('./helpers/ux-browser');
const { createLocalApp } = require('./helpers/local-app');

const atlasSelector = '#cartes.active [data-atlas][data-engine="three"]';
const itinerary = [9, 6, 7, 3, 0, 1, 0, 3, 7, 6, 10, 12, 14];

async function checkView(page, atlas) {
  assert.doesNotMatch(await atlas.textContent(), /grand\s+lac|cascade/i);
  assert.equal(await atlas.locator('[data-action="north"]').count(), 0);
  const overflow = await page.locator(
    'html, #cartes, #p-cartes-c, ' + atlasSelector + ', #cartes .np-at-search:visible, #cartes .np-at-journey:visible'
  ).evaluateAll(nodes => nodes.filter(el => el.scrollWidth > el.clientWidth + 1)
    .map(el => [el.id || el.className || el.tagName, el.scrollWidth, el.clientWidth]));
  assert.deepEqual(overflow, [], 'Débordement horizontal à ' + page.viewportSize().width + ' px');
}

async function exercise(browser, app, mobile) {
  const viewport = mobile ? {width:390, height:844} : {width:1440, height:900};
  const context = await browser.newContext({
    viewport, ...touchOptions(mobile), locale:'fr-FR', serviceWorkers:'block',
    reducedMotion:mobile ? 'reduce' : 'no-preference'
  });
  try {
    await context.route('**/*', route => new URL(route.request().url()).origin === app.origin
      ? route.continue() : route.abort());
    await context.addCookies([{
      name:'np_session', value:(await app.cookie('alice')).slice('np_session='.length),
      url:app.origin, httpOnly:true, sameSite:'Strict'
    }]);
    const page = await context.newPage();
    const errors = [];
    page.setDefaultTimeout(20000);
    page.setDefaultNavigationTimeout(60000);
    page.on('pageerror', err => errors.push(err.message));
    page.on('request', req => {
      if (new URL(req.url()).pathname === '/.netlify/functions/atlas-nord')
        errors.push('Chargement du nord avant sa découverte');
    });
    const atlas = page.locator(atlasSelector);
    const action = name => atlas.locator('button[data-action="' + name + '"]:visible');
    const activate = el => mobile ? el.tap() : el.click();
    const flight = state => page.locator(atlasSelector + '[data-flight="' + state + '"]').waitFor();

    await page.goto(app.origin + '/#cartes', {waitUntil:'domcontentloaded'});
    await page.locator('#db-loader').waitFor({state:'detached'});
    await atlas.locator('canvas.np-at-three[data-time]').waitFor({timeout:45000});
    await activate(action('find'));
    const search = atlas.locator('.np-at-search input');
    await search.fill('lac');
    await checkView(page, atlas);
    await search.fill('arbre geant');
    await search.press('Enter');
    const info = page.locator(atlasSelector + '[data-active-region="foret"] .np-at-info');
    await info.waitFor();
    assert.match(await info.innerText(), /Arbre géant/i);
    await checkView(page, atlas);
    await activate(info.locator('[data-action="start"]'));

    const from = atlas.locator('[data-point="from"]');
    await from.waitFor();
    assert.equal(await from.inputValue(), '9');
    await atlas.locator('[data-point="to"]').selectOption('14');
    await atlas.locator('[data-point="via"]').selectOption('1');
    await atlas.locator('button[data-step="1"]').waitFor();
    const steps = await atlas.locator('button[data-step]').evaluateAll(nodes => nodes.map(el => +el.dataset.step));
    assert.deepEqual(steps, itinerary, 'Le retour de la Caserne conserve chaque passage en sens inverse');
    await checkView(page, atlas);

    await activate(action('fly'));
    await flight('playing');
    await activate(action('fly'));
    await flight('paused');
    const progress = atlas.locator('input[type="range"][data-progress]');
    await progress.waitFor();
    assert.equal(await progress.getAttribute('min'), '0');
    assert.equal(await progress.getAttribute('max'), '1000');
    await progress.fill('720');
    assert.equal(await progress.inputValue(), '720');
    await progress.press('ArrowLeft');
    assert.ok(Number(await progress.inputValue()) < 720, 'Le curseur permet de revenir en arrière');
    await checkView(page, atlas);

    await activate(action('fit'));
    await flight('idle');
    // Les trois repères doivent rentrer ensemble dans la vue après le déplacement de la caméra.
    await page.waitForFunction(selector => {
      const root = document.querySelector(selector);
      return [9, 1, 14].every(id => root?.querySelector('[data-place="' + id + '"][data-live="yes"]'));
    }, atlasSelector);
    await activate(action('end'));
    await from.waitFor({state:'hidden'});
    assert.equal(await action('routes').getAttribute('aria-pressed'), 'false');
    await checkView(page, atlas);
    assert.deepEqual(errors, []);
    console.log('Atlas · ' + viewport.width + ' px · recherche, détour, survol, curseur et recadrage');
  } finally {
    await context.close();
  }
}

(async () => {
  const app = await createLocalApp({httpPreview:true});
  let browser;
  try {
    browser = await engine.launch();
    await exercise(browser, app, false);
    await exercise(browser, app, true);
    assert.deepEqual(app.errors, []);
  } finally {
    await browser?.close();
    await app.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
