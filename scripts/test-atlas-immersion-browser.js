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
      assert.equal(await root.getAttribute('data-tour'), null);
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
    assert.equal(await root.getAttribute('data-tour'), null, 'Mouvement réduit, caméra immobile');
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

async function exerciseTour(browser, app) {
  await app.seed('np_atlas_z3', true);
  const context = await browser.newContext({viewport:{width:1120,height:720},
    reducedMotion:'no-preference', locale:'fr-FR', serviceWorkers:'block'});
  try {
    const scenes = [], errors = [];
    await context.route('**/*', route => {
      const req = route.request(), url = new URL(req.url());
      if (url.origin !== app.origin) return route.abort();
      if (url.pathname.endsWith('/atlas-nord')) scenes.push(url.searchParams.get('zone') || 'nord');
      if (url.pathname.endsWith('/atlas-admin')) errors.push('Accès à la carte privée');
      if (url.pathname.endsWith('/db') && req.method() === 'POST') {
        const action = req.postDataJSON().action;
        if (/^atlas_/.test(action) && !['atlas_discovery', 'atlas_premieres'].includes(action)) errors.push(action);
      }
      return route.continue();
    });
    await context.addCookies([{name:'np_session', value:(await app.cookie('alice')).slice('np_session='.length),
      url:app.origin, httpOnly:true, sameSite:'Strict'}]);
    const page = await context.newPage();
    page.on('pageerror', err => errors.push(err.message));
    await page.goto(app.origin + '/#cartes');
    const selector = '#cartes.active [data-atlas][data-engine="three"]';
    const root = page.locator(selector), expand = root.locator('[data-action="expand"]');
    const tour = page.locator(selector + '[data-wide="true"][data-immersive="true"][data-tour]');
    await page.locator(selector + '[data-zones~="z3"][data-motion="true"]').waitFor({timeout:45000});
    assert.equal(await root.getAttribute('data-tour'), null);
    await root.locator('[data-action="regions"]').click();
    await root.locator('[data-visit="z3"]').click();
    await root.evaluate(el => {
      el.addEventListener('np:discovery-viewed', () => el.dataset.unexpectedReceipt = 'true');
    });
    await expand.click();
    await tour.waitFor({timeout:9000});
    const core = ['cite','foret','marais','canyon'];
    assert.equal(await tour.getAttribute('data-tour'), 'z3', 'Départ depuis le territoire sélectionné');

    // Une correction RP en cours de vol retire le seul décor supplémentaire.
    await app.seed('np_atlas_z3', false);
    await root.evaluate(el => el.dispatchEvent(new CustomEvent('np:discovery',
      {detail:{discovered:false, zones:[], sites:[], removeOnly:true}})));
    await root.waitFor();
    assert.notEqual(await root.getAttribute('data-tour'), 'z3');
    assert.equal(await root.locator('[data-visit="z3"]').count(), 0);
    await page.mouse.move(77, 75);
    await expand.waitFor({timeout:2000});
    assert.equal(await root.getAttribute('data-tour'), null, 'La souris reprend la main');
    await tour.waitFor({timeout:9000});
    assert.ok(core.includes(await tour.getAttribute('data-tour')), 'La zone remasquée reste hors du parcours');
    await page.keyboard.press('Shift');
    await expand.waitFor({timeout:2000});
    assert.equal(await root.getAttribute('data-tour'), null, 'Le clavier reprend la main');
    const option=root.locator('[data-action="tour"]');
    await root.locator('[data-action="view"]').click();
    await option.click();
    assert.equal(await option.getAttribute('aria-pressed'),'false');
    await root.locator('[data-action="close-view"]').click();
    await page.locator(selector + '[data-immersive="true"][data-motion="true"]').waitFor({timeout:7000});
    assert.equal(await root.getAttribute('data-tour'), null, 'Le paysage reste animé sans survol');
    await page.mouse.move(222, 222);
    await root.locator('[data-action="view"]').click();
    await option.click();
    await root.locator('[data-action="close-view"]').click();
    await root.locator('[data-action="motion"]').click();
    await page.locator(selector + '[data-immersive="true"][data-motion="false"]').waitFor({timeout:7000});
    assert.equal(await root.getAttribute('data-tour'), null, 'La pause conserve un paysage fixe');
    await page.mouse.move(170, 182);
    await expand.click();
    await page.locator(selector + '[data-wide="false"]').waitFor();
    assert.equal(await root.getAttribute('data-unexpected-receipt'), null, 'Aucun reçu de découverte');
    assert.deepEqual(scenes, ['z3'], 'Seul le décor initial a été demandé');
    assert.deepEqual(errors, []);
    console.log('Atlas · survol immersif des régions découvertes, reprise et correction RP sans écriture');
  } finally { await context.close(); }
}

(async () => {
  const app = await createLocalApp({httpPreview:true});
  let browser;
  try {
    browser = await engine.launch();
    await exercise(browser, app, false);
    await exercise(browser, app, true);
    await exerciseTour(browser, app);
    assert.deepEqual(app.errors, []);
  } finally { await browser?.close(); await app.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
