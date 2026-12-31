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
  const overlaps = await page.locator(atlasSelector + ' .np-at-scene button[data-action]:visible')
    .evaluateAll(buttons => {
      const pairs = [];
      const boxes = buttons.map(button => button.getBoundingClientRect());
      boxes.forEach((a, i) => boxes.forEach((b, j) => {
        if (i < j && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
            Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) {
          pairs.push([buttons[i].dataset.action, buttons[j].dataset.action]);
        }
      }));
      return pairs;
    });
  assert.deepEqual(overlaps, [], 'Commandes superposées à ' + page.viewportSize().width + ' px');
}

// Tester la capacité du navigateur indépendamment du chargement différé de Three.js.
async function hasWebGL(page) {
  return page.evaluate(() => {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  });
}

async function checkEngine(page, expected) {
  const atlas = page.locator(atlasSelector + '[data-engine="' + expected + '"]');
  await atlas.waitFor({timeout:45000});
  const three = expected === 'three';
  const toggle = atlas.locator('[data-action="terrain"]');
  if (three || await toggle.isVisible()) {
    assert.equal(await toggle.getAttribute('aria-pressed'), String(three));
  }
  const canvas = atlas.locator('canvas.np-at-three');
  await canvas.waitFor({state:three ? 'visible' : 'hidden'});
  if (three) {
    assert.equal(await atlas.getAttribute('data-three-revision'), '160');
    const ready = await canvas.evaluate(el => {
      const gl = el.getContext('webgl2') || el.getContext('webgl');
      return !!gl && !gl.isContextLost() && gl.drawingBufferWidth > 0 && gl.drawingBufferHeight > 0;
    });
    assert.ok(ready, 'Le canevas de la maquette doit être rendu par WebGL');
  } else {
    await atlas.locator('.np-at-base:visible, .np-at-gl:visible').first().waitFor();
  }
}

async function checkMotion({page, atlas, action, activate, reduced, webgl, shot}) {
  const button = atlas.locator('button[data-action="motion"]');
  await button.waitFor();
  if (webgl) await atlas.locator('canvas.np-at-three[data-time]').waitFor();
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
    const time = webgl ? await atlas.locator('.np-at-three').getAttribute('data-time') : null;
    if (webgl) assert.ok(time && Number.isFinite(+time) && +time >= 0, 'Horloge de la maquette invalide');
    if (running) {
      await page.waitForFunction(({selector, hour, time}) => {
        const el = document.querySelector(selector);
        const now = Number(el.dataset.hour);
        return now >= 0 && now <= 24 && now !== hour &&
          (time === null || Number(el.querySelector('.np-at-three').dataset.time) > +time);
      }, {selector:atlasSelector, hour, time});
    } else {
      // Observer plusieurs rafraîchissements, même sur une machine à faible cadence.
      const unchanged = await atlas.evaluate(async (el, {hour, time}) => {
        const start = performance.now();
        let frames = 0;
        do {
          await new Promise(resolve => requestAnimationFrame(resolve));
          if (Number(el.dataset.hour) !== hour) return false;
          if (time !== null && Number(el.querySelector('.np-at-three').dataset.time) !== +time) return false;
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
  // En pause, isoler les changements de lumière du passage automatique du temps.
  for (const engine of webgl ? ['three', 'illustration'] : ['illustration']) {
    await activate(action('clock'));
    const night = await choose('night');
    await closeMenu();
    await shot(engine === 'three' ? 'nuit' : 'peinture-nuit');
    await activate(action('reset'));
    assert.deepEqual(await lighting(), night, 'Le recentrage conserve la nuit');
    await activate(action('clock'));
    const day = await choose('day');
    await closeMenu();
    if (webgl) {
      await activate(action('terrain'));
      await checkEngine(page, engine === 'three' ? 'illustration' : 'three');
      assert.deepEqual(await lighting(), day, 'Le changement de vue conserve l’heure');
    }
  }
  await activate(action('clock'));
  await choose('auto');
  await closeMenu();
  await toggleMotion(true);
  if (reduced) await toggleMotion(false);
}

async function checkCamera(page, atlas, action, activate, shot) {
  const change = async (control, field) => {
    const before = await atlas.getAttribute('data-' + field);
    assert.ok(before && Number.isFinite(+before), 'Angle manquant pour ' + control);
    await activate(action(control));
    await page.waitForFunction(({selector, field, before}) => {
      const value = Number(document.querySelector(selector)?.dataset[field]);
      return Number.isFinite(value) && value !== before;
    }, {selector:atlasSelector, field, before:+before});
  };
  await change('rotate-left', 'angle');
  await change('tilt', 'pitch');
  await checkWidth(page);
  await shot('inclinaison');
  await change('rotate-right', 'angle');
  await activate(action('reset'));
}

// Une texture manquante ou un maillage plat ne doit pas passer le test du relief.
async function checkRelief(page) {
  const result = await page.evaluate(async () => {
    const image = document.querySelector('#p-cartes-c .np-at-base');
    await image.decode();
    const canvas = document.createElement('canvas');
    const render = window.NPRelief.surface(canvas, image);
    if (!render) return null;
    const gl = canvas.getContext('webgl');
    function sample(dx, dy) {
      render({w:320, h:180, left:0, top:0, width:320, height:180, dx, dy});
      const pixels = new Uint8Array(canvas.width * canvas.height * 4);
      gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      return new Uint32Array(pixels.buffer);
    }
    const flat = sample(0, 0), tilted = sample(8, -6);
    return {error:gl.getError(), colors:new Set(flat).size, changed:tilted.some((pixel, i) => pixel !== flat[i])};
  });
  if (!result) return console.log('WebGL indisponible, contrôle de la vue de secours uniquement.');
  assert.equal(result.error, 0, 'Erreur de rendu WebGL');
  assert.ok(result.colors > 100 && result.changed, 'Le relief doit modifier la projection de la texture');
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

async function exercise(browser, app, mobile, withoutWebGL = false) {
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
      name:'np_session', value:(await app.cookie('alice')).slice('np_session='.length),
      url:app.origin, httpOnly:true, sameSite:'Strict'
    }]);
    const page = await context.newPage();
    if (withoutWebGL) {
      // Simuler le refus du pilote uniquement dans cette page, en préservant les canevas 2D.
      await page.addInitScript(() => {
        const getContext = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function(type, ...args) {
          return /webgl/i.test(type) ? null : getContext.call(this, type, ...args);
        };
      });
    }
    const errors = [];
    page.setDefaultTimeout(20000);
    page.setDefaultNavigationTimeout(60000);
    page.on('pageerror', e => errors.push(e.message));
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
      await atlas.locator('.np-at-base').evaluate(img => img.decode());
      const file = viewport.width + (withoutWebGL ? '-sans-webgl-' : '-') + name + '.png';
      await page.screenshot({path:path.join(output, file), animations:'disabled'});
    };

    await page.goto(app.origin, {waitUntil:'domcontentloaded'});
    await page.locator('#db-loader').waitFor({state:'detached'});
    const home = page.locator('#accueil.active .au-intro');
    await home.waitFor();
    const webgl = await hasWebGL(page);
    if (withoutWebGL) assert.equal(webgl, false);
    const defaultEngine = webgl ? 'three' : 'illustration';
    const mapLink = page.locator('#main-tabs [data-app-tab=cartes]');
    assert.equal(await mapLink.innerText(), 'Carte');
    await activate(mapLink);
    assert.equal(await mapLink.getAttribute('aria-current'),'page');
    await checkEngine(page, defaultEngine);
    await overview();
    assert.equal(await atlas.locator('.np-at-gallery').count(), 0, 'Les anciennes bannières doivent être retirées');
    assert.equal(new URL(page.url()).hash, '#cartes');
    const versions = async () => Promise.all(['lieux','players'].map(async key => (await app.read(key)).version));
    const before = await versions();
    await shot('ensemble');
    await checkMotion({page, atlas, action, activate, reduced:reducedMotion === 'reduce', webgl, shot});
    if (webgl) {
      await checkCamera(page, atlas, action, activate, shot);
      await activate(action('terrain'));
      await checkEngine(page, 'illustration');
      if (!mobile) await checkRelief(page);
      await shot('peinture');
    }

    // Partir d'une épingle sur la carte peinte, y compris sans accélération.
    await activate(atlas.locator('.np-at-pin[data-region="cite"]'));
    await activate(atlas.locator('[data-place="0"][data-live="yes"]'));
    await activate(action('start'));
    assert.equal(await atlas.locator('[data-point="from"]').inputValue(), '0');
    await atlas.locator('[data-point="to"]').selectOption('11');
    await atlas.locator('[data-step="11"]').waitFor();
    await activate(action('end'));
    if (webgl) {
      await activate(action('terrain'));
      await checkEngine(page, 'three');
    }
    // Le même trajet et les quatre cadrages fonctionnent avec ou sans maquette.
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
    await checkEngine(page, defaultEngine);
    await overview();
    await page.reload({waitUntil:'domcontentloaded'});
    await page.locator('#db-loader').waitFor({state:'detached'});
    await checkEngine(page, defaultEngine);
    await overview();
    assert.deepEqual(errors, []);
    console.log('Cartes · ' + viewport.width + ' px · ' + defaultEngine +
      ' · jour et nuit, navigation, quatre régions, zoom, itinéraires et historique');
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
    await exercise(browser, app, false, true);
    assert.deepEqual(app.errors, []);
  } finally {
    await browser?.close();
    await app.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
