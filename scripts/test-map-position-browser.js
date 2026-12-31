'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const {engine, touchOptions} = require('./helpers/ux-browser');
const {createLocalApp} = require('./helpers/local-app');
const {places} = require('../assets/js/atlas-lieux');

const selector = '#cartes.active [data-atlas]';
const reading = req => req.url().endsWith('/.netlify/functions/db') &&
  req.method() === 'POST' && req.postDataJSON().action === 'player_position';
const reply = (key, playerId = 'p_alice') => ({
  ok:true, playerId, position:key ? {key, at:new Date().toISOString()} : null
});

// Le repère doit suivre le point projeté, y compris quand son libellé est masqué.
async function checkMarker(page, name, centered = false) {
  await page.waitForFunction(({selector, name, centered}) => {
    const root = document.querySelector(selector);
    const mark = root.querySelector('[data-player-marker]');
    const point = root.querySelector('[data-place][aria-label="' + name + '"]');
    if (!mark || mark.hidden || getComputedStyle(mark).visibility !== 'visible' || !mark.getClientRects().length) return false;
    const rect = root.querySelector('.np-at-view').getBoundingClientRect();
    const a = mark.getBoundingClientRect(), b = point.getBoundingClientRect();
    const x = a.left + a.width / 2, y = a.top + a.height / 2;
    const radius = centered ? .25 : .5;
    return Math.hypot(x - b.left - b.width / 2, y - b.top - b.height / 2) < 2 &&
      Math.abs((x - rect.left) / rect.width - .5) < radius &&
      Math.abs((y - rect.top) / rect.height - .5) < radius;
  }, {selector, name, centered});
  const icon = await page.locator(selector + ' [data-player-marker] svg').boundingBox();
  assert.ok(icon && icon.width >= 24 && icon.height >= 28,
    'Le pictogramme du personnage doit rester lisible à ' + page.viewportSize().width + ' px');
}

async function checkLayout(atlas, width) {
  const problems = await atlas.evaluate(root => {
    const errors = [];
    if (document.documentElement.scrollWidth > innerWidth + 1 || root.scrollWidth > root.clientWidth + 1)
      errors.push('débordement');
    const locate = root.querySelector('[data-action="locate"]');
    const a = locate.getBoundingClientRect();
    if (a.left < -1 || a.right > innerWidth + 1) errors.push('bouton hors écran');
    for (const other of root.querySelectorAll('.np-at-scene button[data-action]')) {
      if (other === locate || getComputedStyle(other).visibility === 'hidden') continue;
      const b = other.getBoundingClientRect();
      if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
          Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) errors.push(other.dataset.action);
    }
    return errors;
  });
  assert.deepEqual(problems, [], 'Disposition du bouton de localisation à ' + width + ' px');
}

async function checkWorld(page, atlas, resume, capture) {
  const problems = [];
  assert.ok(places.some(p => p.key === 'marais-crasseux'));
  for (const {key, name} of places) {
    await resume(reply(key));
    await atlas.locator('[data-position-label]').filter({hasText:name}).waitFor();
    await checkMarker(page, name);
    const overlaps = await atlas.evaluate(root => {
      const path = root.querySelector('[data-player-marker] svg path');
      const pin = path.getBoundingClientRect();
      const view = root.querySelector('.np-at-view').getBoundingClientRect();
      const errors = [];
      if (pin.left < view.left || pin.top < view.top || pin.right > view.right || pin.bottom > view.bottom)
        errors.push('silhouette rognée');
      // Ne pas confondre les angles transparents de l’icône et la pointe dessinée.
      const inverse = path.getScreenCTM().inverse();
      const overlapsPin = box => {
        const right = Math.min(box.right, pin.right), bottom = Math.min(box.bottom, pin.bottom);
        for (let x = Math.max(box.left, pin.left) + 1; x < right; x += 2)
          for (let y = Math.max(box.top, pin.top) + 1; y < bottom; y += 2)
            if (path.isPointInFill(new DOMPoint(x, y).matrixTransform(inverse))) return true;
        return false;
      };
      for (const el of root.querySelectorAll('.np-at-pin span, .np-at-scene button[data-action]')) {
        if (el.checkVisibility({opacityProperty:true, visibilityProperty:true}) && overlapsPin(el.getBoundingClientRect()))
          errors.push(el.dataset.action || el.textContent);
      }
      return errors;
    });
    if (overlaps.length) problems.push([key, overlaps]);
    if (key === 'marais-crasseux' || overlaps.length) await capture(key);
  }
  assert.deepEqual(problems, [], 'Visibilité des repères en mode ' + await atlas.getAttribute('data-engine') +
    ' à ' + page.viewportSize().width + ' px');
}

async function exercise(browser, app, width, height, {flat = false, linked = true} = {}) {
  const mobile = width < 760;
  const ctx = await browser.newContext({
    viewport:{width, height}, ...touchOptions(mobile), reducedMotion:'reduce', locale:'fr-FR', serviceWorkers:'block'
  });
  try {
    const errors = [], reads = [];
    let response = reply('place-centrale');
    await ctx.route('**/*', route => {
      const req = route.request();
      if (new URL(req.url()).origin !== app.origin) return route.abort();
      if (reading(req)) {
        reads.push({body:req.postDataJSON(), at:Date.now()});
        return route.fulfill({json:response});
      }
      return route.continue();
    });
    await ctx.addCookies([{
      name:'np_session', value:(await app.cookie(linked ? 'alice' : 'mj')).slice('np_session='.length),
      url:app.origin, httpOnly:true, sameSite:'Strict'
    }]);
    const page = await ctx.newPage();
    page.setDefaultTimeout(20000);
    page.on('pageerror', e => errors.push(e.message));
    if (flat) await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(type, ...args) {
        return /webgl/i.test(type) ? null : get.call(this, type, ...args);
      };
    });
    const visibility = hidden => page.evaluate(value => {
      Object.defineProperty(document, 'hidden', {configurable:true, value});
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
    const resume = async result => {
      await visibility(true);
      response = result;
      const [res] = await Promise.all([page.waitForResponse(r => reading(r.request())), visibility(false)]);
      await res.finished();
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    };
    const atlas = page.locator(selector);
    const label = atlas.locator('[data-position-label]');
    const action = name => atlas.locator('[data-action="' + name + '"]');
    const activate = name => mobile ? action(name).tap() : action(name).click();
    const capture = async name => {
      if (!process.env.NP_POSITION_PREVIEWS) return;
      const file = width + (await atlas.getAttribute('data-engine') === 'three' ? '-3d-' : '-illustration-') + name + '.jpg';
      await page.screenshot({path:path.join(process.env.NP_POSITION_PREVIEWS, file), quality:90, animations:'disabled'});
    };
    const locate = async name => {
      await label.filter({hasText:name}).waitFor();
      await action('locate').filter({hasText:name}).waitFor();
      await checkLayout(atlas, width);
      await activate('locate');
      await checkMarker(page, name, true);
      await checkLayout(atlas, width);
    };
    await page.goto(app.origin + '/#cartes', {waitUntil:'domcontentloaded'});
    await page.locator('#db-loader').waitFor({state:'detached'});
    const mode = flat ? 'illustration' : 'three';
    await page.locator(selector + '[data-engine="' + mode + '"]').waitFor({timeout:45000});
    const original = await atlas.elementHandle();
    if (!linked) {
      await visibility(true);
      await visibility(false);
      await activate('zoom-in');
      assert.equal(reads.length, 0, 'Un compte sans fiche ne consulte aucune position');
      assert.equal(await atlas.locator('[data-player-marker]:visible, [data-action="locate"]:visible, [data-position-label]:visible').count(), 0);
    } else {
      await label.filter({hasText:'Place centrale'}).waitFor();
      await checkMarker(page, 'Place centrale');
      await checkLayout(atlas, width);
      await capture('ensemble');
      if (!mobile) {
        // Une vraie échéance de la minuterie, sans clic ni changement de visibilité.
        const last = reads.at(-1).at;
        response = reply('arbre-geant');
        await label.filter({hasText:'Arbre géant'}).waitFor();
        const delay = reads.at(-1).at - last;
        assert.ok(delay >= 10000 && delay < 18000, 'Intervalle de lecture inattendu en ms : ' + delay);
      } else {
        await resume(reply('arbre-geant'));
      }
      await checkMarker(page, 'Arbre géant');
      await checkWorld(page, atlas, resume, capture);
      if (!flat) {
        await activate('terrain');
        await page.locator(selector + '[data-engine="illustration"]').waitFor();
        await checkWorld(page, atlas, resume, capture);
        await activate('terrain');
        await page.locator(selector + '[data-engine="three"]').waitFor();
      }
      await resume(reply('arbre-geant'));
      await locate('Arbre géant');
      await capture('arbre');
      // Une fois recentrée, la caméra suit le personnage qui change de région.
      await resume(reply('entree-des-ruines-du-village'));
      await label.filter({hasText:'Entrée des ruines du village'}).waitFor();
      await checkMarker(page, 'Entrée des ruines du village', true);
      await checkLayout(atlas, width);
      await capture('ruines');
      await resume(reply('arbre-geant'));
      await checkMarker(page, 'Arbre géant', true);
      await activate('labels');
      assert.equal(await atlas.getAttribute('data-labels'), 'false');
      const before = Number(await atlas.getAttribute('data-zoom'));
      await activate('zoom-in');
      assert.ok(Number(await atlas.getAttribute('data-zoom')) > before);
      if (!flat) {
        const angle = await atlas.getAttribute('data-angle');
        await activate('rotate-right');
        assert.notEqual(await atlas.getAttribute('data-angle'), angle);
      }
      await checkMarker(page, 'Arbre géant');
      await resume(reply('taverne'));
      await locate('Taverne');
      await activate('labels');
      const tavern = atlas.locator('[data-place][aria-label="Taverne"]');
      const placeName = tavern.locator('span');
      await placeName.waitFor();
      await (mobile ? tavern.tap() : tavern.click());
      const info = atlas.locator('.np-at-info');
      await info.filter({hasText:'sous-sol'}).waitFor();
      // Sur téléphone, le survol persiste après l'appui et peut réafficher le nom sous la silhouette.
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const caption = await placeName.boundingBox();
      const icon = await atlas.locator('[data-player-marker] svg').boundingBox();
      const panel = await info.boundingBox();
      assert.ok(caption && icon && panel && caption.y + caption.height <= panel.y &&
        (caption.y >= icon.y + icon.height || caption.y + caption.height <= icon.y),
        'Le nom du lieu reste lisible entre les commandes et le repère à ' + width + ' px');
      await capture('taverne');
      await activate('dismiss');
      if (!flat) {
        await activate('terrain');
        await page.locator(selector + '[data-engine="illustration"]').waitFor();
        await checkMarker(page, 'Taverne');
        await activate('terrain');
        await page.locator(selector + '[data-engine="three"]').waitFor();
        await checkMarker(page, 'Taverne');
      }
      assert.ok(await original.evaluate(el => el.isConnected), 'Le changement de lieu conserve la carte');
      await resume(reply(null));
      await atlas.locator('[data-player-marker]').waitFor({state:'hidden'});
      await label.filter({hasText:'Lieu inconnu'}).waitFor();
      assert.ok(await action('locate').isDisabled());
      await resume(reply('place-centrale', 'p_bob'));
      await label.filter({hasText:'Indisponible'}).waitFor();
      assert.ok(await action('locate').isDisabled());
      assert.equal(await atlas.locator('[data-player-marker]:visible').count(), 0);
      await resume(reply('place-centrale'));
      await locate('Place centrale');
      for (const {body} of reads) assert.deepEqual(body, {action:'player_position'});
    }
    assert.deepEqual(errors, []);
    console.log('Position · ' + width + ' px · ' + mode + (linked ? ' · déplacement et recentrage' : ' · sans fiche'));
  } finally {
    await ctx.close();
  }
}

(async () => {
  const app = await createLocalApp({httpPreview:true});
  const versions = async () => Promise.all(['players', 'lieux'].map(async key => (await app.read(key)).version));
  let browser;
  try {
    const before = await versions();
    browser = await engine.launch();
    await exercise(browser, app, 1440, 900);
    await exercise(browser, app, 390, 844);
    await exercise(browser, app, 320, 568);
    await exercise(browser, app, 320, 568, {flat:true});
    await exercise(browser, app, 1280, 720, {flat:true, linked:false});
    assert.deepEqual(await versions(), before, 'La consultation ne déplace ni le joueur ni les lieux');
    assert.deepEqual(app.errors, []);
  } finally {
    await browser?.close();
    await app.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
