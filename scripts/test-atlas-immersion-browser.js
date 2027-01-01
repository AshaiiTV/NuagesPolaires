'use strict';
const assert = require('node:assert/strict');
const {engine, touchOptions} = require('./helpers/ux-browser');
const {createLocalApp} = require('./helpers/local-app');

async function exercise(browser, app, mobile) {
  const context = await browser.newContext({
    viewport: mobile ? {width:390, height:844} : {width:1280, height:840},
    ...touchOptions(mobile), reducedMotion:'reduce', locale:'fr-FR', serviceWorkers:'block'
  });
  try {
    const errors = [];
    await context.route('**/*', route => {
      const req = route.request();
      if (new URL(req.url()).origin !== app.origin) return route.abort();
      if (req.url().endsWith('/.netlify/functions/db') && req.method() === 'POST' &&
          req.postDataJSON().action === 'player_position') {
        return route.fulfill({json:{ok:true, playerId:'p_alice',
          position:{key:'place-centrale', at:new Date().toISOString()}}});
      }
      return route.continue();
    });
    await context.addCookies([{name:'np_session', value:(await app.cookie('alice')).slice('np_session='.length),
      url:app.origin, httpOnly:true, sameSite:'Strict'}]);
    const page = await context.newPage();
    page.on('pageerror', err => errors.push(err.message));
    // Couvrir aussi les téléphones sans API Fullscreen.
    if (mobile) await page.addInitScript(() => Object.defineProperty(document, 'fullscreenEnabled', {value:false}));
    await page.goto(app.origin + '/#cartes');
    const selector = '#cartes.active [data-atlas][data-engine="three"]';
    const root = page.locator(selector);
    const press = name => root.locator('[data-action="' + name + '"]')[mobile ? 'tap' : 'click']();
    const hud = root.locator('.np-at-mast, .np-at-dock, .np-at-pins, [data-player-marker], .np-at-position');
    const visible = async () => {
      assert.notEqual(await root.getAttribute('data-immersive'), 'true');
      assert.equal(await hud.filter({visible:true}).count(), 5);
    };
    await root.locator('[data-player-marker]').waitFor({timeout:45000});
    await press('expand');
    await page.locator(selector + '[data-wide="true"]').waitFor();
    if (mobile) assert.ok(await root.evaluate(el => el.classList.contains('np-at-wide')));
    const canvas = root.locator('canvas.np-at-three');
    await press('view');
    await page.waitForTimeout(3400);
    assert.ok(await root.locator('.np-at-options').isVisible(), 'Le volet Vue reste lisible au repos');
    await press('close-view');
    await visible();
    const pin = root.locator('.np-at-pin').first();
    const box = await pin.boundingBox();
    const before = await root.getAttribute('data-active-region');
    await page.locator(selector + '[data-immersive="true"]').waitFor({timeout:6000});
    await root.locator('.np-at-dock').waitFor({state:'hidden', timeout:1500});
    assert.equal(await hud.filter({visible:true}).count(), 0, 'Seul le paysage reste visible');
    assert.ok(await canvas.isVisible());
    const boxAtRest = await canvas.boundingBox();
    const extent = await page.evaluate(() => ({width:innerWidth, height:innerHeight, x:0, y:0}));
    for (const [k,v] of Object.entries(extent))
      assert.ok(Math.abs(boxAtRest[k]-v)<1, 'Plein écran · ' + k + ' attendu ' + v + ', obtenu ' + boxAtRest[k]);
    assert.ok(await root.evaluate(el => [[4,4],[innerWidth-40,38],[innerWidth/2,innerHeight-48],[innerWidth-4,innerHeight-4]].every(([x,y]) =>
      el.querySelector('.np-at-view').contains(document.elementFromPoint(x,y))
    )), 'Les barres du Compagnon ne recouvrent pas la carte');
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    if (mobile) await page.touchscreen.tap(x, y);
    else await page.mouse.move(x, y);
    await root.locator('.np-at-dock').waitFor({timeout:1500});
    await visible();
    assert.deepEqual(await canvas.boundingBox(), boxAtRest, 'Aucun recadrage au réveil');
    assert.equal(await root.getAttribute('data-active-region'), before, 'Le réveil ne visite aucun lieu');
    if (mobile) {
      await page.touchscreen.tap(x, y);
      assert.equal(await root.getAttribute('data-active-region'), await pin.getAttribute('data-region'));
    }
    await press('expand');
    await page.locator(selector + '[data-wide="false"]').waitFor();
    await page.waitForTimeout(3400);
    await visible();
    assert.deepEqual(errors, []);
    console.log('Atlas · immersion, volet ouvert, réveil ' + (mobile ? 'tactile en mode de repli' : 'à la souris') + ' et sortie');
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
