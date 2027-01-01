'use strict';
const assert = require('node:assert/strict');
const {engine, chromium, touchOptions} = require('./helpers/ux-browser');
const {createLocalApp} = require('./helpers/local-app');

const selector = '#cartes.active [data-atlas][data-engine="three"]';

// Émettre deux contacts réels pour exercer aussi la capture des pointeurs.
async function pinch(page, view) {
  await view.scrollIntoViewIfNeeded();
  const box = await view.boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height * .45;
  const cdp = await page.context().newCDPSession(page);
  try {
    const touch = (type, gap) => cdp.send('Input.dispatchTouchEvent', {
      type, touchPoints:gap ? [{x:x-gap,y,id:1}, {x:x+gap,y,id:2}] : []
    });
    await touch('touchStart', 90);
    for (const gap of [78, 60, 42, 30]) await touch('touchMove', gap);
    await touch('touchEnd', 0);
  } finally { await cdp.detach(); }
}

async function exercise(browser, app, mobile, admin=false) {
  const viewport = mobile ? {width:390,height:844} : {width:1280,height:840};
  const context = await browser.newContext({
    viewport, ...touchOptions(mobile), reducedMotion:'reduce', locale:'fr-FR', serviceWorkers:'block'
  });
  try {
    const errors = [], scenes = new Set();
    await context.route('**/*', route => {
      const req = route.request(), url = new URL(req.url());
      if (url.origin !== app.origin) return route.abort();
      if (url.pathname === '/.netlify/functions/atlas-nord')
        scenes.add(url.searchParams.get('zone') || 'nord');
      if (url.pathname === '/.netlify/functions/db' && req.method() === 'POST' &&
          req.postDataJSON().action === 'atlas_reveal') errors.push('Écriture de découverte depuis la carte');
      return route.continue();
    });
    await context.addCookies([{name:'np_session', value:(await app.cookie(admin?'admin':'alice')).slice('np_session='.length),
      url:app.origin, httpOnly:true, sameSite:'Strict'}]);
    const page = await context.newPage();
    page.setDefaultTimeout(25000);
    page.on('pageerror', err => errors.push(err.message));
    page.on('console', m => { if (/THREE.WebGLProgram: Shader Error|WebGL: INVALID_/.test(m.text())) errors.push(m.text()); });
    const atlas = page.locator(selector), view = atlas.locator('.np-at-view');
    const canvas = atlas.locator('canvas.np-at-three[data-time]');
    const activate = el => mobile ? el.tap() : el.click();
    const press = name => activate(atlas.locator('[data-action="' + name + '"]:visible'));
    const level = async () => Number(await atlas.getAttribute('data-horizon'));
    const rendered = expected => page.waitForFunction(({selector, expected}) => {
      const root = document.querySelector(selector);
      return Number(root?.dataset.horizon) === expected &&
        Number(root?.querySelector('canvas.np-at-three')?.dataset.horizon) === expected;
    }, {selector, expected});
    const shot = label => atlas.locator('.np-at-scene').screenshot({
      path:'test-results/horizon/' + viewport.width + '-' + label + '.jpg', quality:90, animations:'disabled'
    });
    async function checkScenes(expected) {
      assert.deepEqual([...scenes], expected, 'Le recul ne demande aucun décor inconnu');
      assert.deepEqual(await page.evaluate(() => Object.keys(window.NPAtlasZones || {})), expected);
      assert.equal(await page.evaluate(() => typeof window.NPAtlasNorth), 'undefined');
      assert.equal(await atlas.locator('[data-action="north"], [data-visit="north"]').count(), 0);
      if (!admin) assert.equal(await atlas.locator('.np-at-discovery,[data-action="clock"],.np-at-sky-panel').count(), 0);
      assert.deepEqual(await atlas.locator('[data-visit^="z"]').evaluateAll(els => els.map(el => el.dataset.visit)), expected);
      assert.deepEqual(errors, []);
    }
    async function reachHorizon() {
      for (let i=0; i<12 && await level()<1; i++) {
        const before = await level();
        await press('zoom-out');
        const after = await level();
        assert.ok(after >= before && after <= 1, 'Recul monotone et borné');
      }
      assert.equal(await level(), 1);
      await rendered(1);
      assert.equal(await atlas.locator('.np-at-pins:visible, .np-at-lines:visible, [data-player-marker]:visible').count(), 0);
    }
    await page.goto(app.origin + '/#cartes', {waitUntil:'domcontentloaded'});
    await page.locator('#db-loader').waitFor({state:'detached'});
    await canvas.waitFor({timeout:45000});
    assert.equal(await level(), 0);
    await checkScenes([]);
    if (!admin && mobile && engine === chromium) {
      await pinch(page, view);
      assert.ok(await level() > 0, 'Le pincement éloigne la caméra');
    } else if (!admin && !mobile) {
      await view.press('-');
      const step = await level();
      assert.ok(step > 0 && step < 1, 'Le clavier offre un recul intermédiaire');
      await view.press('=');
      assert.ok(await level() < step);
      await press('reset');
      await rendered(0);
      await view.focus();
      await view.hover();
      await page.mouse.wheel(0, 130);
      await page.waitForFunction(sel => Number(document.querySelector(sel)?.dataset.horizon) > 0, selector);
    }
    await reachHorizon();
    if (admin) {
      await press('clock'); await press('day'); await press('clock');
    }
    const day = await shot(admin ? 'jour' : 'automatique');
    const angle = Number(await atlas.getAttribute('data-angle'));
    if (mobile && engine === chromium) {
      // À la limite du dézoom, un glissement à un doigt oriente le panorama.
      const box = await view.boundingBox();
      const x = box.x + box.width * .6, y = box.y + box.height * .5;
      const cdp = await context.newCDPSession(page);
      try {
        await cdp.send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:[{x,y,id:1}]});
        for (const dx of [20, 45, 70])
          await cdp.send('Input.dispatchTouchEvent', {type:'touchMove', touchPoints:[{x:x-dx,y,id:1}]});
        // Immobiliser le doigt avant de le lever pour terminer la rotation
        // sans lancer un balayage inertiel qui absorberait la tape suivante.
        await page.waitForTimeout(180);
        await cdp.send('Input.dispatchTouchEvent', {type:'touchEnd', touchPoints:[]});
      } finally { await cdp.detach(); }
    } else await view.press('Shift+ArrowLeft');
    assert.ok(Number(await atlas.getAttribute('data-angle')) < angle, 'Rotation vers la gauche au grand recul');
    if (admin) {
      await press('clock');
      await press('night'); await press('clock');
    }
    await rendered(1);
    const rotated = await shot(admin ? 'nuit' : 'rotation');
    assert.ok(!day.equals(rotated), 'Le grand recul reste interactif');
    await checkScenes([]);
    await press('zoom-in');
    assert.ok(await level() > 0 && await level() < 1, 'Retour progressif depuis le grand recul');
    await press('reset');
    await rendered(0);
    if (admin) assert.equal(Number(await atlas.getAttribute('data-night')), 1);
    else assert.equal(await atlas.getAttribute('data-cycle'), 'auto');
    await atlas.locator('.np-at-pin').first().waitFor();
    if (mobile && !admin) {
      // Une région isolée est découverte dans la base de test, sans ouverture du nord.
      await app.seed('np_atlas_z3', true);
      await page.evaluate(() => window.dispatchEvent(new Event('online')));
      await page.locator(selector+'[data-zones~="z3"]').waitFor({timeout:35000});
      await reachHorizon();
      await shot('une-region');
      await checkScenes(['z3']);
      await press('reset');
      await rendered(0);
      await press('regions');
      await activate(atlas.locator('[data-visit="z3"]'));
      await page.locator(selector+'[data-active-region="z3"]').waitFor();
      await press('back');
      await rendered(0);
    }
    await checkScenes(mobile && !admin ? ['z3'] : []);
    console.log('Atlas · '+viewport.width+' px · grand recul, rotation, '+(admin?'nuit':'cycle automatique')+', retour et protection des scènes');
  } finally { await context.close(); }
}

(async () => {
  const app = await createLocalApp({httpPreview:true});
  let browser;
  try {
    const gpu = engine === chromium && process.platform === 'win32' && process.env.GPU === '1';
    browser = await engine.launch(gpu ? {args:['--enable-gpu','--use-angle=d3d11']} : {});
    await exercise(browser, app, false, true);
    await exercise(browser, app, true, true);
    await exercise(browser, app, false);
    await exercise(browser, app, true);
    assert.deepEqual(app.errors, []);
  } finally {
    await browser?.close();
    await app.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
