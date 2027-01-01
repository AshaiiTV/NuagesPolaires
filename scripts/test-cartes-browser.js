'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { engine, touchOptions } = require('./helpers/ux-browser');
const { createLocalApp } = require('./helpers/local-app');

const output = path.resolve(process.env.NP_TEST_OUTPUT || 'test-results/cartes', engine.name());
const atlasSelector = '#cartes.active #p-cartes-c [data-atlas]';

async function checkWidth(page) {
  const overflow = await page.evaluate(() => {
    const nodes = [document.documentElement, document.querySelector('#cartes'), document.querySelector('#p-cartes-c')];
    return nodes.filter(el => el.scrollWidth > el.clientWidth + 1)
      .map(el => [el.id || el.tagName, el.scrollWidth, el.clientWidth]);
  });
  assert.deepEqual(overflow, [], 'Débordement horizontal à ' + page.viewportSize().width + ' px');
  const overlaps = await page.locator(atlasSelector + ' .np-at-scene :is(button[data-action],input[data-volume="master"]):visible')
    .evaluateAll(buttons => {
      const pairs = [];
      const boxes = buttons.map(button => button.getBoundingClientRect());
      boxes.forEach((a, i) => boxes.forEach((b, j) => {
        if (i < j && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
            Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) {
          pairs.push([buttons[i].dataset.action || 'volume', buttons[j].dataset.action || 'volume']);
        }
      }));
      return pairs;
    });
  assert.deepEqual(overlaps, [], 'Commandes superposées à ' + page.viewportSize().width + ' px');
}

async function checkEngine(page) {
  const atlas = page.locator(atlasSelector + '[data-engine="three"]');
  await atlas.waitFor({timeout:45000});
  assert.equal(await atlas.locator('[data-action="terrain"], .np-at-base, .np-at-gl, .np-at-air').count(), 0);
  assert.equal(await atlas.locator('[data-action="retry"]:visible').count(), 0);
  assert.equal(await atlas.locator('canvas').count(), 1);
  const canvas = atlas.locator('canvas.np-at-three[data-time]');
  await canvas.waitFor();
  assert.equal(await atlas.getAttribute('data-three-revision'), '160');
  const ready = await canvas.evaluate(el => {
    const gl = el.getContext('webgl2') || el.getContext('webgl');
    return !!gl && !gl.isContextLost() && gl.drawingBufferWidth > 0 && gl.drawingBufferHeight > 0;
  });
  assert.ok(ready, 'Le canevas de la maquette doit être rendu par WebGL');
}

async function checkMotion({page, atlas, action, activate, reduced, shot, admin}) {
  const button = atlas.locator('button[data-action="motion"]');
  await button.waitFor();
  const lighting = async () => {
    const state = await atlas.evaluate(el => ({
      cycle:el.dataset.cycle, hour:Number(el.dataset.hour), night:Number(el.dataset.night)
    }));
    assert.ok(state.hour >= 0 && state.hour <= 24, 'Heure hors plage');
    assert.ok(state.night >= 0 && state.night <= 1, 'Intensité de la nuit hors plage');
    return state;
  };
  const checkClock = async running => {
    assert.equal(await button.getAttribute('aria-pressed'), String(running));
    const {cycle, hour} = await lighting();
    assert.equal(cycle, 'auto');
    const time = await atlas.locator('.np-at-three').getAttribute('data-time');
    assert.ok(time && Number.isFinite(+time) && +time >= 0, 'Horloge de la maquette invalide');
    if (running) {
      await page.waitForFunction(({selector, hour, time}) => {
        const el = document.querySelector(selector);
        const now = Number(el.dataset.hour);
        return now >= 0 && now <= 24 && now !== hour &&
          Number(el.querySelector('.np-at-three').dataset.time) > +time;
      }, {selector:atlasSelector, hour, time});
    } else {
      // Observer plusieurs rafraîchissements, même sur une machine à faible cadence.
      const unchanged = await atlas.evaluate(async (el, {hour, time}) => {
        const start = performance.now();
        let frames = 0;
        do {
          await new Promise(resolve => requestAnimationFrame(resolve));
          if (Number(el.dataset.hour) !== hour) return false;
          if (Number(el.querySelector('.np-at-three').dataset.time) !== +time) return false;
          frames++;
        } while (frames < 3 || performance.now() - start < 400);
        return true;
      }, {hour, time});
      assert.ok(unchanged, 'En pause, le temps du paysage et l’heure du jour doivent rester fixes');
    }
  };
  const toggleMotion = async running => {
    await activate(button);
    await checkClock(running);
  };
  const choose = async cycle => {
    await activate(action(cycle));
    assert.ok(await action('auto').isVisible(), 'Le sélecteur reste ouvert après le choix');
    assert.equal(await button.getAttribute('aria-pressed'), 'false');
    const state = await lighting();
    assert.equal(state.cycle, cycle);
    if (cycle !== 'auto') {
      assert.equal(state.hour, cycle === 'day' ? 12 : 0);
      assert.equal(state.night, cycle === 'day' ? 0 : 1);
    }
    return state;
  };
  const closeMenu = async () => {
    await activate(action('clock'));
    await action('night').waitFor({state:'hidden'});
  };
  await checkClock(!reduced);
  if (reduced) await toggleMotion(true);
  await toggleMotion(false);
  if (!admin) {
    assert.equal(await atlas.locator('[data-action="clock"], .np-at-sky-panel').count(), 0);
    if (!reduced) await toggleMotion(true);
    return;
  }
  // En pause, isoler les changements de lumière du passage automatique du temps.
  await activate(action('clock'));
  const night = await choose('night');
  await closeMenu();
  await shot('nuit');
  await activate(action('reset'));
  assert.deepEqual(await lighting(), night, 'Le recentrage conserve la nuit');
  await activate(action('clock'));
  await choose('day');
  await closeMenu();
  await shot('jour');
  await activate(action('clock'));
  await choose('auto');
  await closeMenu();
  await toggleMotion(true);
  if (reduced) await toggleMotion(false);
}

async function checkCamera(page, atlas, action, activate, shot) {
  const options = atlas.locator('.np-at-options');
  assert.equal(await action('view').getAttribute('aria-expanded'), 'false');
  await activate(action('view'));
  await options.waitFor();
  assert.equal(await action('view').getAttribute('aria-expanded'), 'true');
  assert.ok(await options.evaluate(el => el.contains(document.activeElement)), 'Le focus entre dans le panneau Vue');
  const change = async (control, field) => {
    const before = await atlas.getAttribute('data-' + field);
    assert.ok(before && Number.isFinite(+before), 'Angle manquant pour ' + control);
    await activate(options.locator('[data-action="' + control + '"]'));
    await page.waitForFunction(({selector, field, before}) => {
      const value = Number(document.querySelector(selector)?.dataset[field]);
      return Number.isFinite(value) && value !== before;
    }, {selector:atlasSelector, field, before:+before});
    assert.ok(await options.isVisible(), 'Les réglages restent ouverts après ' + control);
  };
  await change('rotate-left', 'angle');
  await change('tilt', 'pitch');
  await checkWidth(page);
  await shot('inclinaison');
  await change('rotate-right', 'angle');
  await page.keyboard.press('Escape');
  await options.waitFor({state:'hidden'});
  assert.equal(await action('view').getAttribute('aria-expanded'), 'false');
  assert.ok(await action('view').evaluate(el => el === document.activeElement), 'Échap rend le focus au bouton Vue');
  await activate(action('reset'));
}

async function checkRoutes(page, atlas, action, activate, shot) {
  const routes = action('routes');
  const from = atlas.locator('[data-point="from"]'), to = atlas.locator('[data-point="to"]');
  const steps = atlas.locator('button[data-step]');
  const itinerary = () => steps.evaluateAll(buttons => buttons.map(b => Number(b.dataset.step)));
  const route = [1, 0, 3, 7, 6, 10, 12, 14]; // Caserne → bord est du canyon
  assert.equal(await routes.getAttribute('aria-pressed'), 'false');
  await activate(routes);
  assert.equal(await routes.getAttribute('aria-pressed'), 'true');
  for (const select of [from, to]) {
    await select.waitFor();
    assert.deepEqual(await select.locator('optgroup option').evaluateAll(options => options.map(o => +o.value)),
      Array.from({length:15}, (_, id) => id));
  }
  await from.selectOption('1');
  await to.selectOption('14');
  assert.deepEqual(await itinerary(), route);
  await page.waitForFunction(count =>
    document.querySelectorAll('#p-cartes-c path.np-at-lit').length === count, route.length - 1);
  await checkWidth(page);
  await shot('itineraire');
  await activate(action('swap'));
  assert.equal(await from.inputValue(), '14');
  assert.equal(await to.inputValue(), '1');
  assert.deepEqual(await itinerary(), route.toReversed());
  await activate(atlas.locator('button[data-step="6"]'));
  assert.ok(Number(await atlas.getAttribute('data-zoom')) > 1, 'Zoom sur une étape');
  await to.selectOption('14');
  assert.deepEqual(await itinerary(), []);
  await atlas.getByText(/même lieu/).waitFor();
  await atlas.locator('path.np-at-lit').first().waitFor({state:'detached'});
  await activate(routes);
  assert.equal(await routes.getAttribute('aria-pressed'), 'false');
  assert.equal(await from.isVisible(), false);
}

async function exercise(browser, app, mobile, {temporaryFailure = false, admin = false} = {}) {
  const viewport = mobile ? { width:390, height:844 } : { width:1440, height:900 };
  const reducedMotion = mobile ? 'reduce' : 'no-preference';
  const context = await browser.newContext({
    viewport, ...touchOptions(mobile), locale:'fr-FR', serviceWorkers:'block', reducedMotion
  });
  try {
    // Seuls le site local et sa base temporaire en mémoire sont accessibles.
    await context.route('**/*', route => new URL(route.request().url()).origin === app.origin
      ? route.continue() : route.abort());
    await context.addCookies([{
      name:'np_session', value:(await app.cookie(admin ? 'admin' : 'alice')).slice('np_session='.length),
      url:app.origin, httpOnly:true, sameSite:'Strict'
    }]);
    const page = await context.newPage();
    const errors = [];
    page.setDefaultTimeout(20000);
    page.setDefaultNavigationTimeout(60000);
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', req => {
      const {pathname} = new URL(req.url());
      if (pathname.endsWith('/cartes-relief.js') || pathname.endsWith('/cartes/monde.webp'))
        errors.push('Chargement de la carte 2D : ' + pathname);
    });
    page.on('response', r => {
      if (r.status() >= 400 && r.url().startsWith(app.origin + '/assets/')) errors.push(r.status() + ' ' + r.url());
    });
    const atlas = page.locator(atlasSelector);
    const action = name => atlas.locator('button[data-action="' + name + '"]:visible');
    const activate = el => mobile ? el.tap() : el.click();
    const overview = async () => {
      await atlas.waitFor();
      assert.equal(await atlas.getAttribute('data-active-region'), '');
      assert.equal(Number(await atlas.getAttribute('data-zoom')), 1);
      await checkWidth(page);
    };
    const shot = async name => {
      const file = viewport.width + '-' + name + '.png';
      await page.screenshot({path:path.join(output, file), animations:'disabled'});
    };

    await page.goto(app.origin, {waitUntil:'domcontentloaded'});
    await page.locator('#db-loader').waitFor({state:'detached'});
    const home = page.locator('#accueil.active .au-intro');
    await home.waitFor();
    // Couper WebGL avant l'ouverture de l'onglet, puis le rétablir sans recharger.
    if (temporaryFailure) await page.evaluate(() => {
      const canvas = HTMLCanvasElement.prototype;
      const getContext = canvas.getContext;
      canvas.getContext = function(type, ...args) {
        return /webgl/i.test(type) ? null : getContext.call(this, type, ...args);
      };
      window.restoreWebGL = () => { canvas.getContext = getContext; };
    });
    const mapLink = page.locator('#main-tabs [data-app-tab=cartes]');
    assert.equal(await mapLink.innerText(), 'Carte');
    await activate(mapLink);
    assert.equal(await mapLink.getAttribute('aria-current'),'page');
    if (temporaryFailure) {
      await page.locator(atlasSelector + '[data-engine="unavailable"]').waitFor({timeout:45000});
      await action('retry').waitFor();
      assert.equal(await atlas.locator('[data-action="terrain"], .np-at-base, .np-at-gl, .np-at-air').count(), 0);
      assert.equal(await atlas.locator('canvas:visible, .np-at-pin:visible, [data-action="zoom-in"]:visible').count(), 0);
      await shot('sans-webgl');
      await page.evaluate(() => window.restoreWebGL());
      await activate(action('retry'));
      await checkEngine(page);
      await checkCamera(page, atlas, action, activate, shot);
      assert.deepEqual(errors, []);
      console.log('Cartes · refus WebGL, message et reprise en 3D');
      return;
    }
    await checkEngine(page);
    await overview();
    assert.equal(await atlas.locator('.np-at-gallery').count(), 0, 'Les anciennes bannières doivent être retirées');
    assert.equal(new URL(page.url()).hash, '#cartes');
    const versions = async () => Promise.all(['lieux','players'].map(async key => (await app.read(key)).version));
    const before = await versions();
    await shot(admin ? 'ensemble-admin' : 'ensemble');
    await checkMotion({page, atlas, action, activate, reduced:reducedMotion === 'reduce', shot, admin});
    if (admin) {
      assert.deepEqual(await versions(), before);
      assert.deepEqual(errors, []);
      console.log('Cartes · ' + viewport.width + ' px · réglage local du cycle par un administrateur');
      return;
    }
    await checkCamera(page, atlas, action, activate, shot);

    // Partir d'une épingle après avoir déplacé et recentré la caméra.
    await activate(atlas.locator('.np-at-pin[data-region="cite"]'));
    await activate(atlas.locator('[data-place="0"][data-live="yes"]'));
    await activate(action('start'));
    assert.equal(await atlas.locator('[data-point="from"]').inputValue(), '0');
    await atlas.locator('[data-point="to"]').selectOption('11');
    await atlas.locator('[data-step="11"]').waitFor();
    await activate(action('end'));
    await checkRoutes(page, atlas, action, activate, shot);
    await overview();
    await activate(action('zoom-in'));
    const enlarged = Number(await atlas.getAttribute('data-zoom'));
    assert.ok(enlarged > 1, 'Le zoom avant agrandit la carte');
    await activate(action('zoom-out'));
    assert.ok(Number(await atlas.getAttribute('data-zoom')) < enlarged, 'Le zoom arrière réduit la carte');

    for (const region of ['foret','cite','marais','canyon']) {
      await activate(atlas.locator('.np-at-pin[data-region="' + region + '"]'));
      assert.equal(await atlas.getAttribute('data-active-region'), region);
      assert.ok(Number(await atlas.getAttribute('data-zoom')) > 1, 'Cadrage de ' + region);
      await checkWidth(page);
      if (region === 'canyon') {
        await atlas.locator('[data-place="12"][data-live="yes"]').waitFor();
        await shot('canyon');
      }
      await activate(action(region === 'canyon' ? 'reset' : 'back'));
      await overview();
    }
    assert.deepEqual(await versions(), before, 'La consultation ne modifie ni les lieux ni les personnages');

    await page.goBack();
    await home.waitFor();
    await page.goForward();
    await checkEngine(page);
    await overview();
    await page.reload({waitUntil:'domcontentloaded'});
    await page.locator('#db-loader').waitFor({state:'detached'});
    await checkEngine(page);
    await overview();
    assert.deepEqual(errors, []);
    console.log('Cartes · ' + viewport.width + ' px · 3D, cycle automatique, navigation, quatre régions, zoom, itinéraires et historique');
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
    await exercise(browser, app, false, {temporaryFailure:true});
    await exercise(browser, app, false, {admin:true});
    await exercise(browser, app, true, {admin:true});
    assert.deepEqual(app.errors, []);
  } finally {
    await browser?.close();
    await app.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
