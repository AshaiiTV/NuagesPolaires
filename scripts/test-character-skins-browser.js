'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, webkit } = require('playwright');
const { createLocalApp } = require('./helpers/local-app');

const output = path.join(__dirname, '..', 'test-results', 'character-skins');
const families = {
  lame: ['Duelliste', 'Lame du couchant'],
  bastion: ['Croisé', 'Bastion du givre'],
  piste: ['Flécheur', 'Piste des brumes'],
  astre: ['Arcaniste', 'Veille des astres']
};
const variants = { f:'feminin', m:'masculin', n:'neutre' };
const armor = { helmet:'Heaume de givre', chest:'Plastron du guet', legs:'Bottes des crêtes' };

async function inspect(app, engine, width, height) {
  const mobile = width < 768;
  const device = engine.name() + '-' + width;
  const players = structuredClone(app.players);
  Object.assign(players.find(p => p.id === 'p_alice'), {
    name:'Solstice', classe:'Duelliste', sexe:'feminin', equipment:{...armor, chest:null},
    inventory:[{ id:'chest', name:armor.chest, qty:1, category:'Équipement' }]
  });
  // Ancienne fiche sans champ sexe. Aucun indice de genre dans le nom ne doit influencer la silhouette.
  Object.assign(players.find(p => p.id === 'p_bob'), { name:'Aurélie', classe:'Flécheur' });
  await app.seed('players', players);
  const admin = await app.cookie('admin');
  let saved = await app.read('players');
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport:{width,height}, reducedMotion:'reduce', locale:'fr-FR', isMobile:mobile, hasTouch:mobile,
      extraHTTPHeaders:{Connection:'close'}
    });
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    page.setDefaultTimeout(12000);
    await page.route('**/*', route => route.request().url().startsWith(app.origin + '/') ? route.continue() : route.abort());
    const find = selector => page.locator(selector);
    const activate = el => mobile ? el.tap() : el.click();
    const card = find('#np-sheet-equipment');
    const figure = card.locator('img.np-inv-figure');
    const detail = find('#np-inv-detail');
    const portraits = new Map();

    async function inventory() {
      await find('#fiche.active').waitFor();
      await activate(find('.np-sheet-nav [aria-controls="np-sheet-inventory"]'));
      await card.waitFor();
      await figure.waitFor();
      await page.evaluate(() => document.fonts.ready);
    }

    async function check(key, capture = true) {
      await page.waitForFunction(expected => {
        const image = document.querySelector('#np-sheet-equipment img.np-inv-figure');
        return image?.dataset.skin === expected && image.complete && image.naturalWidth > 0;
      }, key, { timeout:20000 });
      await figure.evaluate(img => img.decode());
      assert.ok(await figure.isVisible());
      const source = await figure.evaluate(img => [new URL(img.currentSrc).pathname,img.naturalWidth,img.naturalHeight]);
      assert.deepEqual(source,['/assets/images/silhouettes/'+key+'.webp',490,900], 'Illustration chargée pour '+key);
      const [family] = key.split('-');
      assert.ok((await find('#np-inv-archetype').textContent()).includes(families[family][1]), device + ' ' + key);
      const issues = await page.evaluate(() => {
        const layout = ['#np-sheet-inventory','#np-sheet-equipment','#np-inv-archetype','#p-equip','#p-equip [data-inv-slot]'];
        const issues = [];
        if (document.documentElement.scrollWidth > innerWidth + 1) issues.push('page');
        for (const el of document.querySelectorAll(layout.join(','))) {
          const box = el.getBoundingClientRect();
          if (!box.width || box.left < -1 || box.right > innerWidth+1 || el.scrollWidth > el.clientWidth+1) {
            issues.push(el.id || el.className);
          }
        }
        return issues;
      });
      assert.deepEqual(issues, [], 'Disposition de la fiche ' + key + ' sur ' + device);
      assert.equal(await find('#fiche :is(select,input,textarea,form,[contenteditable]), #p-inv-staff, #p-statuts-admin button').count(), 0);
      assert.equal(await card.locator('button:not([data-inv-read])').count(), 0);
      assert.equal(await card.locator('[data-inv-point]').count(), 4);
      if (!capture) return;
      await card.evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}));
      await page.screenshot({path:path.join(output,device+'-'+key+'.png'),animations:'disabled'});
      if (!mobile && !portraits.has(key)) {
        // Comparer les rendus permet aussi de vérifier une planche de sprites.
        const pixels = await card.locator('.np-inv-stage').screenshot({animations:'disabled'});
        for (const [other, previous] of portraits) {
          assert.ok(!pixels.equals(previous), 'Silhouettes identiques pour '+key+' et '+other);
        }
        portraits.set(key,pixels);
      }
    }

    async function update(patch, waitForTimer = false) {
      assert.deepEqual(await app.read('players'), saved, 'Aucune écriture du joueur');
      const value = structuredClone(saved.value);
      Object.assign(value.find(p => p.id === 'p_alice'), patch);
      const response = await app.call('db', {action:'set',key:'players',value,expectedVersion:saved.version}, admin);
      assert.equal(response.status, 200);
      saved = await app.read('players');
      // La première mise à jour PC passe par le vrai minuteur. Les autres reproduisent une reconnexion.
      if (!waitForTimer) await page.evaluate(() => window.dispatchEvent(new Event('online')));
    }

    await page.context().addCookies([{
      name:'np_session', value:(await app.cookie('alice')).slice('np_session='.length), url:app.origin, httpOnly:true
    }]);
    await page.goto(app.origin+'/#fiche');
    await find('#db-loader').waitFor({state:'detached'});
    await inventory();
    await check('lame-f');
    assert.match(await find('#np-inv-armor').innerText(),/10\s*%/);
    await update({equipment:armor}, !mobile);
    await check('bastion-f');
    assert.match(await find('#np-inv-armor').innerText(),/20\s*%/);
    for (const slot of ['helmet','chest','weapon','legs']) {
      const pin = card.locator('[data-inv-point="'+slot+'"]');
      const name = await card.locator('[data-inv-slot="'+slot+'"] .np-inv-value').innerText();
      if (mobile) await pin.tap();
      else await pin.press('Enter');
      await detail.waitFor();
      assert.equal(await detail.locator('#np-inv-name').innerText(), name, 'Repère '+slot);
      assert.equal(await detail.locator('input,select,textarea,form,[contenteditable]').count(),0);
      await activate(detail.locator('[data-inv-close]'));
      await detail.waitFor({state:'hidden'});
    }
    await update({equipment:{...armor,chest:null}});
    await check('lame-f',false);
    await update({sexe:'masculin'});
    await check('lame-m');
    await update({classe:'Arcaniste'});
    await check('astre-m');
    if (!mobile) {
      for (const [family,[classe]] of Object.entries(families)) {
        for (const [variant,sexe] of Object.entries(variants)) {
          const key = family+'-'+variant;
          if (portraits.has(key)) continue;
          await update({classe,sexe});
          await check(key);
        }
      }
      assert.equal(portraits.size,12);
    }

    // Deux connexions sur le même document. L'inventaire et son aperçu ne doivent rien conserver du premier personnage.
    await page.evaluate(() => showScreen('s-login'));
    await find('#login-id').fill('Bob');
    await find('#login-pass').fill('Bob-audit-123!');
    await activate(find('#login-submit'));
    await page.waitForFunction(() => window.CU?.pid === 'p_bob' && document.querySelector('#s-app.active'));
    await page.evaluate(() => switchTab('fiche',null));
    await inventory();
    await check('piste-n');
    assert.doesNotMatch(await find('#np-sheet-inventory').innerText(), /Solstice|Heaume de givre|Plastron du guet|Bottes des crêtes/);
    assert.deepEqual(await page.evaluate(() => gp().map(p=>p.id)), ['p_bob']);
    assert.deepEqual(await app.read('players'), saved);
    assert.deepEqual(errors, []);
    await page.goto('about:blank');
    await page.context().close();
    console.log(device + ' OK • silhouettes, fiche sans sexe, changements de session, repères et actualisation');
  } finally { await browser.close(); }
}

async function main() {
  fs.mkdirSync(output, {recursive:true});
  const app = await createLocalApp({httpPreview:true});
  try {
    const devices = [[chromium,1440,960],[webkit,390,844]];
    if (process.env.NP_SKINS_COMPACT === '1') devices.push([webkit,320,640]);
    for (const device of devices) await inspect(app,...device);
    const reads = new Set(['get','get_all','get_public_bundle','player_status','player_position','ping']);
    assert.deepEqual(app.requests.filter(r => r.name === 'db' && !reads.has(r.action)), []);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
