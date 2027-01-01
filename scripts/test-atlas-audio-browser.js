'use strict';
const assert = require('node:assert/strict');
const {engine, touchOptions} = require('./helpers/ux-browser');
const {createLocalApp} = require('./helpers/local-app');

async function exercise(browser, app, mobile) {
  const context = await browser.newContext({
    viewport: mobile ? {width:390, height:844} : {width:1280, height:840},
    ...touchOptions(mobile), locale:'fr-FR', serviceWorkers:'block'
  });
  try {
    const requests = [], errors = [];
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== app.origin) return route.abort();
      if (url.pathname.startsWith('/assets/audio/atlas/')) requests.push(url.pathname);
      return route.continue();
    });
    await context.addCookies([{name:'np_session', value:(await app.cookie('alice')).slice('np_session='.length),
      url:app.origin, httpOnly:true, sameSite:'Strict'}]);
    const page = await context.newPage();
    page.on('pageerror', err => errors.push(err.message));
    await page.goto(app.origin + '/#cartes');
    const selector = '#cartes [data-atlas]';
    const root = page.locator(selector);
    const button = name => root.locator('[data-action="' + name + '"]');
    const press = locator => mobile ? locator.tap() : locator.click();
    const state = value => page.locator(selector + '[data-audio="' + value + '"]').waitFor({state:'attached'});
    const sound = button('sound');
    await page.locator(selector + '[data-engine="three"]').waitFor({timeout:45000});
    await sound.waitFor();
    assert.equal(await sound.getAttribute('aria-pressed'), 'false');
    assert.deepEqual(requests, [], 'Aucun téléchargement audio avant activation');

    await press(button('expand'));
    await page.locator(selector + '[data-wide="true"]').waitFor();
    await state('playing');
    assert.equal(await sound.getAttribute('aria-pressed'), 'true');
    const expected = ['aurore','cascade','feuilles','nuit','oiseaux','roseaux','vent'];
    assert.deepEqual(requests.slice().sort(), expected.map(key => '/assets/audio/atlas/' + key + '.mp3'));
    await press(button('expand'));
    await state('muted');
    await press(sound);
    await state('playing');
    await press(button('view'));
    const volume = name => root.locator('input[type="range"][data-volume="' + name + '"]');
    for (const [name, level] of [['music','0'],['nature','65']]) {
      const slider = volume(name);
      await slider.waitFor();
      assert.equal(await slider.evaluate(el => Number(el.min || 0)), 0);
      assert.equal(await slider.evaluate(el => Number(el.max || 100)), 100);
      await slider.fill(level);
    }
    assert.equal(await volume('music').inputValue(), '0', 'Le niveau de la nature ne change pas la musique');
    assert.equal(await volume('nature').inputValue(), '65');
    await press(button('close-view'));
    await press(sound);
    await state('muted');
    assert.equal(await sound.getAttribute('aria-pressed'), 'false');

    // L'entrée en plein écran doit respecter une coupure explicite du son.
    await press(button('expand'));
    await page.locator(selector + '[data-wide="true"]').waitFor();
    assert.equal(await root.getAttribute('data-audio'), 'muted');
    assert.equal(await sound.getAttribute('aria-pressed'), 'false');
    await press(button('expand'));
    await page.locator(selector + '[data-wide="false"]').waitFor();
    await press(sound);
    await state('playing');
    await press(page.locator('[data-app-tab="accueil"]'));
    await page.locator('#accueil.active').waitFor();
    await state('suspended');
    assert.equal(requests.length, expected.length, 'Les pistes décodées sont réutilisées');
    assert.deepEqual(errors, []);
    console.log('Atlas · son en immersion, volumes indépendants, silence explicite et suspension · ' +
      (mobile ? 'mobile' : 'bureau'));
  } finally { await context.close(); }
}

(async () => {
  const app = await createLocalApp({httpPreview:true});
  let browser;
  try {
    browser = await engine.launch();
    await exercise(browser, app, false);
    await exercise(browser, app, true);
    assert.deepEqual(app.errors, []);
  } finally { await browser?.close(); await app.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
