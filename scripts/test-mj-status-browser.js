'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');
const { createLocalApp } = require('./helpers/local-app');

const wound = {id:'blesse', desc:'Blessure légère', source:'mj', posedBy:'MJ Discord', posedAt:Date.now()};
const inspired = {id:'inspire', desc:'Regain de courage', source:'rp', posedBy:'RP', posedAt:Date.now()};
const isStatus = req => req.url().endsWith('/.netlify/functions/db') && req.postDataJSON()?.action === 'player_status';

async function picture(page, selector, name) {
  const region = page.locator(selector);
  assert(await region.evaluate(el => el.scrollWidth <= el.clientWidth + 1 &&
    el.getBoundingClientRect().left >= 0 && el.getBoundingClientRect().right <= innerWidth + 1), name);
  if (!process.env.MJ_SCREENSHOT_DIR) return;
  await region.evaluate(el => el.scrollIntoView({block:el.clientHeight > innerHeight ? 'start' : 'center', behavior:'instant'}));
  const suffix = page.viewportSize().width < 760 ? '-mobile' : '';
  await page.screenshot({path:path.join(process.env.MJ_SCREENSHOT_DIR, 'statuts-' + name + suffix + '.png'), animations:'disabled'});
}

async function check(browser, app, width) {
  const ctx = await browser.newContext({viewport:{width, height:width < 760 ? 844 : 960}, reducedMotion:'reduce'});
  const errors = [], reads = [], writes = [];
  const players = app.players;
  const alice = players.find(p => p.id === 'p_alice');
  alice.inventory = [{id:'item',name:'Baume du nord',category:'Consommable',qty:2}];
  const seed = async statuts => {
    alice.statuts = statuts;
    await app.seed('players', players);
  };
  await seed([]);
  await ctx.addCookies([{name:'np_session',value:(await app.cookie('alice')).slice('np_session='.length),url:app.origin,httpOnly:true}]);
  const page = await ctx.newPage();
  page.setDefaultTimeout(18000);
  page.on('pageerror', err => errors.push(err.message));
  page.on('request', req => {
    if (isStatus(req)) reads.push({time:Date.now(),body:req.postDataJSON()});
    else if (req.url().endsWith('/.netlify/functions/db') && ['set','patch_own_player','consume_own_item'].includes(req.postDataJSON()?.action)) writes.push(req.postDataJSON());
  });
  let delayed, release, fail = false;
  await page.route('**/*', async route => {
    if (!route.request().url().startsWith(app.origin + '/')) return route.abort();
    if (!isStatus(route.request())) return route.continue();
    if (fail) return route.abort();
    if (!delayed) return route.continue();
    const response = await route.fetch();
    await new Promise(resolve => { release = resolve; delayed(); delayed = null; });
    await route.fulfill({response});
  });
  const sheet = page.locator('#p-statuts-content'), inventory = page.locator('#p-inv-statuts');
  const trigger = event => page.evaluate(type => window.dispatchEvent(new Event(type)), event);
  const visibility = hidden => page.evaluate(value => {
    Object.defineProperty(document, 'hidden', {configurable:true, value});
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
  const read = () => page.waitForResponse(r => isStatus(r.request()));
  const chapter = async name => {
    const [response] = await Promise.all([read(),page.locator('.np-sheet-nav [aria-controls=np-sheet-' + name + ']').click()]);
    await response.finished();
    await page.locator('#np-sheet-' + name + ':focus').waitFor();
  };
  const checkViewer = async () => {
    assert.match(await page.locator('#p-inv-c').innerText(),/Baume du nord/);
    assert.equal(await page.locator('#p-csel, #p-cnote, [onclick="playerConsume()"], #p-statuts-admin button').count(),0);
    assert.equal(await page.locator('#p-statuts-content button, #p-inv-statuts button').count(),0);
  };
  try {
    await Promise.all([read(),page.goto(app.origin + '/#fiche')]);
    await sheet.getByText('Aucun statut actif.').waitFor();
    await chapter('inventory');
    await inventory.getByText('Aucun statut actif.').waitFor();
    const version = await page.evaluate(() => _dbVersions.players);
    await checkViewer();
    const before = reads.at(-1).time;
    const item = page.locator('#p-inv-c .iitm').filter({hasText:'Baume du nord'});
    const detail = page.locator('#np-inv-detail');
    await item.click();
    await detail.getByText('Consommable · ×2').waitFor();
    alice.inventory.unshift({id:'mint',name:'Menthe des neiges',category:'Plante',qty:1});
    alice.inventory[1].qty = 4;
    alice.equipment.helmet = 'Capuche de givre';
    alice.history = [{ts:Date.now(),type:'item',itemId:'item',text:'Ajout : 2× Baume du nord — Trouvé au lac'}];
    await seed([wound,inspired]);
    // Let the real timer deliver the injury without navigation or a manual refresh.
    const response = await read();
    const interval = reads.at(-1).time - before;
    assert(interval >= 11000 && interval < 17000, 'Intervalle de lecture : ' + interval);
    assert.equal(response.status(), 200);
    assert.notEqual((await response.json()).version, version);
    await inventory.getByText('Blessé',{exact:true}).waitFor();
    await sheet.getByText('Blessé',{exact:true}).waitFor({state:'attached'});
    await detail.getByText('Consommable · ×4').waitFor();
    assert.match(await detail.innerText(), /Trouvé au lac/);
    await page.keyboard.press('Escape');
    await item.and(page.locator(':focus')).waitFor();
    assert.match(await item.innerText(), /×4/);
    assert.match(await page.locator('#p-equip').innerText(), /Capuche de givre/);
    await picture(page, '#np-sheet-inventory', 'inventaire');
    await chapter('resources');
    await sheet.getByText('Blessé',{exact:true}).waitFor();
    await sheet.getByText('MJ Discord',{exact:true}).waitFor();
    await sheet.getByText('RP',{exact:true}).waitFor();
    assert.match(await page.locator('#p-statuts-live[role=status]').textContent(), /Blessé.*Inspiré/);
    assert.equal(await page.evaluate(() => _dbVersions.players), version);
    await checkViewer();
    await picture(page, '#p-statuts-card', 'fiche');
    await chapter('inventory');
    await page.locator('[data-inv-filter]').filter({hasText:'Consommable'}).click();
    await item.click();
    await visibility(true);
    const count = reads.length;
    await trigger('online');
    assert.equal(reads.length, count);
    alice.inventory[1].qty = 0;
    await seed([inspired]);
    await Promise.all([read(),visibility(false)]);
    await detail.waitFor({state:'hidden'});
    assert.equal(await item.count(),0);
    assert.match(await page.locator('#p-inv-c').innerText(), /Menthe des neiges/);
    alice.inventory[1].qty = 1;
    await seed([inspired]);
    await Promise.all([read(),trigger('online')]);
    await item.waitFor();
    await sheet.getByText('Blessé',{exact:true}).waitFor({state:'detached'});
    assert.equal(await inventory.getByText('Blessé',{exact:true}).count(), 0);
    assert.equal(await inventory.getByText('Inspiré',{exact:true}).count(), 1);
    await checkViewer();
    fail = true;
    await Promise.all([page.waitForEvent('requestfailed',{predicate:isStatus}),trigger('online')]);
    assert.match(await inventory.innerText(), /Inspiré/);
    assert.equal(await page.locator('#np-api-status-banner.show.bad').count(), 0);
    fail = false;
    await ctx.setOffline(true);
    await page.waitForFunction(() => !navigator.onLine);
    await seed([]);
    await Promise.all([read(),ctx.setOffline(false)]);
    await inventory.getByText('Aucun statut actif.').waitFor();
    await sheet.getByText('Aucun statut actif.').waitFor({state:'attached'});
    await chapter('resources');
    await sheet.getByText('Aucun statut actif.').waitFor();
    await checkViewer();
    assert.equal(await page.evaluate(() => _dbVersions.players), version);
    assert.deepEqual(writes, []);
    assert(reads.every(r => JSON.stringify(r.body) === '{"action":"player_status"}'));
    if (width > 760) {
      await seed([wound]);
      const start = new Promise(resolve => { delayed = resolve; });
      await Promise.all([page.waitForRequest(isStatus),trigger('online')]);
      await start;
      const pending = reads.length;
      await trigger('online');
      await trigger('pageshow');
      assert.equal(reads.length, pending);
      await page.evaluate(() => showScreen('s-login'));
      await page.locator('#login-id').fill('Bob');
      await page.locator('#login-pass').fill('Bob-audit-123!');
      await page.locator('#login-submit').click();
      await page.waitForFunction(() => window.CU?.pid === 'p_bob' && document.querySelector('#s-app.active'));
      release();
      await page.evaluate(() => switchTab('fiche', null));
      await page.locator('#p-nom').getByText('Bob',{exact:true}).waitFor();
      await sheet.getByText('Aucun statut actif.').waitFor();
      assert.deepEqual(await page.evaluate(() => gpid(CU.pid).statuts), []);
      assert.doesNotMatch(await inventory.innerText(), /Blessé/);
    }
    assert.deepEqual(errors, []);
    console.log('Fiche et inventaire vérifiés à ' + width + ' px, actualisation après ' + interval + ' ms.');
  } finally {
    release?.();
    await ctx.close();
  }
}

async function checkStaffSheet(browser, app) {
  const ctx = await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
  const players = app.players;
  const admin = players.find(p => p.id === 'p_admin');
  await app.seed('players',players);
  try {
    await ctx.addCookies([{name:'np_session',value:(await app.cookie('admin')).slice('np_session='.length),url:app.origin,httpOnly:true}]);
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    await page.route('**/*', route => route.request().url().startsWith(app.origin + '/') ? route.continue() : route.abort());
    const read = () => page.waitForResponse(r => isStatus(r.request()));
    await Promise.all([read(),page.goto(app.origin + '/#fiche')]);
    await page.locator('#fiche.active #p-nom').filter({hasText:admin.name}).waitFor();
    assert.equal(await page.locator('#fiche :is(select,input,textarea),#p-statuts-admin button').count(),0);
    await page.evaluate(()=>loadPlayer(CU.pid));
    await page.locator('#np-sheet-management').waitFor();
    const note = page.locator('#statut-add-desc-p_admin');
    const choice = page.locator('#statut-add-sel-p_admin');
    await choice.selectOption('gel');
    await note.fill('Note de test non enregistrée');
    admin.statuts = [wound];
    await app.seed('players',players);
    await Promise.all([read(),page.evaluate(() => window.dispatchEvent(new Event('online')))]);
    await page.locator('#p-statuts-content').getByText('Blessé',{exact:true}).waitFor();
    assert.equal(await choice.inputValue(), 'gel');
    assert.equal(await note.inputValue(), 'Note de test non enregistrée');
    assert(await note.evaluate(el => el === document.activeElement));
    admin.statuts = [inspired];
    await app.seed('players',players);
    await Promise.all([read(),page.evaluate(() => loadPlayer('p_bob'))]);
    await page.waitForFunction(() => gpid(CU.pid).statuts[0]?.id === 'inspire');
    assert.equal(await page.locator('#p-nom').innerText(), 'Bob');
    assert.equal(await page.locator('#p-statuts-content').innerText(), 'Aucun statut actif.');
    assert.equal(await page.locator('#p-inv-statuts').innerText(), 'Aucun statut actif.');
    await page.locator('#main-tabs [data-app-tab=fiche]').click();
    await page.locator('#p-nom').filter({hasText:admin.name}).waitFor();
    admin.statuts=[wound];
    await app.seed('players',players);
    await page.waitForFunction(()=>!window.__logoutBusy && !document.hidden);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await page.locator('#p-statuts-content').getByText('Blessé',{exact:true}).waitFor({timeout:18000});
    assert.equal(await page.locator('#fiche :is(select,input,textarea),#p-statuts-admin button,#p-statuts-content button,#p-inv-staff').count(),0);
    assert.equal(await page.locator('#np-sheet-management').isVisible(),false);
    console.log('Saisie du MJ préservée et retour à Ma fiche sans réactiver les commandes lors d’une actualisation.');
  } finally { await ctx.close(); }
}

(async () => {
  const app = await createLocalApp();
  let browser;
  try {
    browser = await chromium.launch();
    for (const width of [1440,390]) await check(browser, app, width);
    await checkStaffSheet(browser, app);
    assert.deepEqual(app.errors, []);
  } finally {
    if (browser) await browser.close();
    await app.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
