'use strict';
const assert = require('node:assert/strict');
const {engine, touchOptions} = require('./helpers/ux-browser');
const {createLocalApp} = require('./helpers/local-app');

const baseTracks = ['aurore','canopee','cascade','feuilles','nuit','oiseaux','pluie','roseaux','tonnerre','vent'];
const themes = new Set(['sylve','vestiges','brumes','canyon','tempete','boreale']);

// Suivre chaque MP3 jusqu'à sa sortie Web Audio, sans remplacer le décodage
// ni présumer de l'ordre des réponses HTTP.
function observeSound() {
  const names = new WeakMap();
  const probe = window.atlasSound = {gains:{}, thunder:[], revealed:[], stopped:[]};
  // Mesurer le gain du mix complet juste avant le limiteur de sortie.
  const connectGain = GainNode.prototype.connect;
  GainNode.prototype.connect = function (node, ...args) {
    if (node instanceof DynamicsCompressorNode) probe.master = this.gain;
    return connectGain.call(this, node, ...args);
  };
  const raw = Response.prototype.arrayBuffer;
  Response.prototype.arrayBuffer = async function (...args) {
    const bytes = await raw.apply(this, args);
    const match = this.url.match(/\/audio\/atlas\/(\w+)\.mp3$/);
    if (match) names.set(bytes, match[1]);
    if (this.url.includes('/.netlify/functions/atlas-musique?')) {
      const zone = new URL(this.url).searchParams.get('zone');
      probe.revealed.push(zone);
      names.set(bytes, zone);
    }
    return bytes;
  };
  const decode = AudioContext.prototype.decodeAudioData;
  AudioContext.prototype.decodeAudioData = async function (bytes, ...args) {
    const buffer = await decode.call(this, bytes, ...args);
    if (names.has(bytes)) names.set(buffer, names.get(bytes));
    return buffer;
  };
  const source = AudioBufferSourceNode.prototype;
  const connect = source.connect, start = source.start, stop = source.stop;
  source.connect = function (node, ...args) {
    const name = names.get(this.buffer);
    if (name && node instanceof GainNode) probe.gains[name] = node.gain;
    return connect.call(this, node, ...args);
  };
  source.stop = function (when = 0) {
    const result = stop.call(this, when);
    if (when <= this.context.currentTime + .1) probe.stopped.push(names.get(this.buffer));
    return result;
  };
  source.start = function (...args) {
    if (names.get(this.buffer) === 'tonnerre') {
      const delay = Math.max(0, (args[0] || 0) - this.context.currentTime);
      const time = Number(document.querySelector('#cartes canvas[data-time]').dataset.time);
      probe.thunder.push({loop:this.loop, age:time - probe.flash + delay});
    }
    return start.apply(this, args);
  };
}

// Un seul éclair en forêt. On maîtrise la phase du front, mais le rendu,
// le délai du tonnerre et la lecture utilisent les vraies horloges de la carte.
async function checkThunder(page, weather) {
  await page.evaluate(() => {
    const {impulse} = window.NPAtlasMeteo;
    const storm = document.querySelector('#cartes [data-weather-choice="storm"]');
    window.NPAtlasMeteo.impulse = (key, time) => {
      const pulse = impulse(key, time);
      if (storm.getAttribute('aria-pressed') === 'true') window.atlasSound.flash ??= time + .4;
      const age = time - window.atlasSound.flash;
      return {...pulse, cycle:100, age:key === 'foret' ? age : -1};
    };
  });
  await weather('storm');
  await page.waitForFunction(() =>
    Number(document.querySelector('#cartes canvas[data-time]').dataset.time) - window.atlasSound.flash >= 5.2);
  const thunder = await page.evaluate(() => window.atlasSound.thunder);
  assert.equal(thunder.length, 1, 'Une seule lecture pour un éclair');
  assert.equal(thunder[0].loop, false);
  assert.ok(thunder[0].age > 1.45 && thunder[0].age < 5.2, 'Le tonnerre doit arriver après la lumière');
}

async function exercise(browser, app, account, mobile) {
  const context = await browser.newContext({
    viewport: mobile ? {width:390, height:844} : {width:1280, height:840},
    ...touchOptions(mobile), locale:'fr-FR', reducedMotion:'no-preference', serviceWorkers:'block'
  });
  try {
    const requests = [], errors = [];
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== app.origin) return route.abort();
      if (url.pathname.startsWith('/assets/audio/atlas/')) requests.push(url.pathname.split('/').pop().replace(/\.mp3$/, ''));
      return route.continue();
    });
    await context.addCookies([{name:'np_session', value:(await app.cookie(account)).slice('np_session='.length),
      url:app.origin, httpOnly:true, sameSite:'Strict'}]);
    const page = await context.newPage();
    await page.addInitScript(observeSound);
    page.on('pageerror', err => errors.push(err.message));
    await page.goto(app.origin + '/#cartes');
    const selector = '#cartes [data-atlas]';
    const root = page.locator(selector);
    const button = name => root.locator('[data-action="' + name + '"]');
    const press = locator => mobile ? locator.tap() : locator.click();
    const weather = key => press(root.locator('[data-weather-choice="' + key + '"]'));
    const state = value => page.locator(selector + '[data-audio="' + value + '"]').waitFor({state:'attached'});
    const themeOn = name => page.waitForFunction(key => window.atlasSound.gains[key]?.value > .05, name, {timeout:15000});
    const themeOff = name => page.waitForFunction(key => window.atlasSound.gains[key]?.value < .025, name, {timeout:15000});
    const sound = button('sound');
    const masterSelector = 'input[type="range"][data-volume="master"]';
    const master = root.locator('.np-at-display ' + masterSelector);
    const masterAt = percent => page.waitForFunction(target =>
      Math.abs(window.atlasSound.master?.value - target) < .005, (percent / 100) ** 2, {timeout:5000});
    await page.locator(selector + '[data-engine="three"]').waitFor({timeout:45000});
    await sound.waitFor();
    await master.waitFor();
    assert.deepEqual(await master.evaluate(el => [Number(el.min || 0), Number(el.max || 100), el.valueAsNumber]), [0,100,0]);
    assert.equal(await sound.getAttribute('aria-pressed'), 'false');
    if (account !== 'admin') {
      assert.equal(await button('clock').isVisible(), false);
      assert.deepEqual(requests, []);
      await press(master);
      await state('playing');
      const volume = Number(await master.inputValue());
      assert.ok(volume > 0 && volume < 100);
      await masterAt(volume);
      assert.deepEqual(errors, []);
      console.log('Atlas · le joueur règle le son sans accès aux commandes météo');
      return;
    }
    await press(button('clock'));
    await press(button('day'));
    await weather('clear');
    await press(button('clock'));
    assert.deepEqual(requests, [], 'Aucun téléchargement audio avant activation');

    await press(button('expand'));
    await page.locator(selector + '[data-wide="true"]').waitFor();
    await state('playing');
    assert.equal(await sound.getAttribute('aria-pressed'), 'true');
    assert.deepEqual(requests.filter(key => !themes.has(key)).sort(), baseTracks);
    await press(button('expand'));
    await state('muted');
    // Régler directement le volume depuis le silence, sans passer par les options.
    if (mobile) await master.tap();
    else await master.fill('45');
    await state('playing');
    let level = await master.inputValue();
    assert.ok(Number(level) > 0 && Number(level) < 100);
    await masterAt(level);
    await master.press('Home');
    await state('muted');
    assert.equal(await master.inputValue(), '0');
    assert.equal(await sound.getAttribute('aria-pressed'), 'false');
    await press(sound);
    await state('playing');
    assert.equal(await master.inputValue(), level, 'Le haut-parleur rétablit le dernier niveau non nul');
    await masterAt(level);
    await press(button('clock'));
    await weather('rain');
    await page.waitForFunction(() => {
      const {pluie, canopee} = window.atlasSound.gains;
      return pluie?.value > .01 && canopee?.value > .01;
    });
    assert.deepEqual(await page.evaluate(() => window.atlasSound.thunder), [], 'La pluie seule ne gronde pas');
    if (!mobile) {
      await checkThunder(page, weather);
      await themeOn('tempete');
    }
    await weather('clear');
    await page.waitForFunction(() => {
      const {pluie, canopee} = window.atlasSound.gains;
      return pluie.value < .005 && canopee.value < .005;
    });
    if (!mobile) await themeOff('tempete');
    await press(button('night'));
    await themeOn('boreale');
    await press(button('day'));
    await themeOff('boreale');
    await press(button('clock'));
    if (!mobile) {
      // Quitter la vue générale, qui peut déjà inclure une partie de la forêt.
      await press(root.locator('.np-at-pin[data-region="cite"]'));
      await themeOn('vestiges');
      await page.waitForFunction(() => (window.atlasSound.gains.sylve?.value ?? 0) < .05);
      await press(button('reset'));
      await press(root.locator('.np-at-pin[data-region="foret"]'));
      await themeOn('sylve');
      await press(button('reset'));
      // Simuler le signal RP dans une base locale, puis corriger la découverte
      // en plein crescendo. Même une piste déjà décodée doit s'arrêter.
      assert.deepEqual(await page.evaluate(() => window.atlasSound.revealed), []);
      const discovery = async open => {
        await app.seed('np_atlas_nord',open);
        await root.evaluate((el,discovered) => el.dispatchEvent(new CustomEvent('np:discovery',
          {detail:{discovered,zones:[],sites:[],removeOnly:!discovered}})),open);
      };
      await discovery(true);
      await page.locator(selector + '[data-cinematic="north"]').waitFor();
      const reelMaster = root.locator('.np-at-reel ' + masterSelector);
      await reelMaster.waitFor();
      assert.equal(await reelMaster.inputValue(), level);
      level = '72';
      await reelMaster.fill(level);
      await masterAt(level);
      await themeOn('nord');
      await page.waitForFunction(() => window.atlasSound.gains.nord.value > 1.15);
      assert.equal(await root.getAttribute('data-cinematic'),'north');
      await discovery(false);
      await page.waitForFunction(() => window.atlasSound.stopped.includes('nord') &&
        window.atlasSound.gains.nord.value < .02);
      assert.equal(await root.getAttribute('data-cinematic'),null);
      assert.deepEqual(await page.evaluate(() => window.atlasSound.revealed), ['nord']);
      await page.locator(selector + '[data-engine="three"]').waitFor();
    }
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
    assert.equal(await master.inputValue(), level, 'Les volumes Nature et Musique ne changent pas le volume général');
    await masterAt(level);
    await press(sound);
    await state('muted');
    assert.equal(await master.inputValue(), '0');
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
    assert.equal(await master.inputValue(), level);
    await press(page.locator('[data-app-tab="accueil"]'));
    await page.locator('#accueil.active').waitFor();
    await state('suspended');
    assert.equal(requests.length, new Set(requests).size, 'Les pistes décodées sont réutilisées');
    assert.deepEqual(requests.filter(key => !themes.has(key)).sort(), baseTracks);
    assert.deepEqual(errors, []);
    console.log('Atlas · son en immersion, météo, musique adaptative, volumes indépendants, silence explicite et suspension · ' +
      (mobile ? 'mobile' : 'bureau'));
  } finally { await context.close(); }
}

(async () => {
  const app = await createLocalApp({httpPreview:true});
  let browser;
  try {
    browser = await engine.launch();
    await exercise(browser, app, 'alice', false);
    await exercise(browser, app, 'admin', false);
    await exercise(browser, app, 'admin', true);
    assert.deepEqual(app.errors, []);
  } finally { await browser?.close(); await app.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
