'use strict';

const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { createLocalApp } = require('./helpers/local-app');

async function fixture(app) {
  const players = app.players;
  const player = players.find(p => p.id === 'p_alice');
  player.classe = 'Duelliste';
  player.history = [{ts:Date.now(), type:'combat', text:'Combat sous la glace — 3 rounds, PV : 17/30, EP : 8/50', by:'MJ'}];
  player.statuts = [{ id:'blesse', desc:'Blessure légère', source:'mj', posedBy:'MJ', posedAt:Date.now() }];
  player.inventory = [
    { id:'item1', name:'Baume du nord', category:'Consommable', qty:2 },
    { id:'item2', name:'Boussole du navigateur des hautes terres', category:'Objet', qty:12 },
    { id:'item3', name:'Fragment'.repeat(12), category:'Objet', qty:120 }
  ];
  await app.seed('players', players);
  const guild = '810000000000000001';
  Object.assign(app.env, { DISCORD_GUILD_ID:guild, DISCORD_BOT_TOKEN:'test-local' });
  const admin = await app.cookie('admin');
  const reply = await app.call('mj-panel', {
    action:'dossier_add', type:'knowledge', playerId:'p_alice', text:'Elle connaît désormais le signal du bac.'
  }, admin);
  assert.equal(reply.status, 200);
  await app.sql`INSERT INTO np_mj_dossiers (guild_id, player_id, kind, body)
    SELECT ${guild}, 'p_alice', 'other', 'Ancienne étape ' || n FROM generate_series(1,23) n`;
}

async function localPage(app, browser, user) {
  const page = await browser.newPage({ reducedMotion:'reduce' });
  page.setDefaultTimeout(15000);
  await page.context().addCookies([{
    name:'np_session', value:(await app.cookie(user)).slice('np_session='.length),
    url:app.origin, httpOnly:true
  }]);
  page.on('pageerror', err => app.errors.push(err.message));
  await page.route('**/*', route => route.request().url().startsWith(app.origin + '/') ? route.continue() : route.abort());
  return page;
}

async function checkGeometry(page, selector) {
  const failures = await page.locator(selector).evaluateAll(nodes => nodes.filter(el => {
    const r = el.getBoundingClientRect();
    return r.width <= 0 || r.left < -1 || r.right > innerWidth + 1 || el.scrollWidth > el.clientWidth + 1;
  }).map(el => el.id || el.className));
  assert.deepEqual(failures, [], 'Débordement à ' + page.viewportSize().width + ' px');
}

async function player(page, origin, width) {
  await page.setViewportSize({width, height:width > 760 ? 960 : 844});
  await page.goto(origin + '/#fiche');
  const status = page.locator('#p-statuts-content').getByText('Blessé', {exact:true});
  await status.waitFor();
  await page.evaluate(() => document.fonts.ready);
  assert(await status.evaluate(el => {
    const rect = el.getBoundingClientRect();
    return rect.bottom < innerHeight && rect.top < document.querySelector('.np-sheet-nav').getBoundingClientRect().top &&
      el.contains(document.elementFromPoint(rect.x + rect.width/2, rect.y + rect.height/2));
  }), 'Blessure visible avant le sommaire à ' + width + ' px');
  await page.locator('.np-sheet-nav .np-sheet-link').click();
  await page.locator('#np-sheet-inventory:focus').waitFor();
  assert.equal(await page.locator('#p-inv-c .iiqty').count(), 3);
  assert.equal(await page.locator('#fiche :is(input,textarea,select,form,[contenteditable]):visible').count(), 0);
  assert.equal(await page.locator('#p-inv-statuts button,#p-statuts-content button,#p-consume-card').count(), 0);
  await checkGeometry(page, '#p-statuts-card, #p-inv-c, .np-sheet-nav, #p-inv-c .iitm, #p-inv-c .iiqty, #p-combat-hist-content');
  assert(await page.locator('#p-combat-hist-content span').first().evaluate(el => parseFloat(getComputedStyle(el).fontSize) >= 13));
  assert(await page.locator('#p-inv-c .iitm').evaluateAll(rows => rows.every(el => {
    const title = el.querySelector('.iiname').getBoundingClientRect();
    const qty = el.querySelector('.iiqty').getBoundingClientRect();
    return qty.left > title.right && getComputedStyle(el.querySelector('.iiqty')).fontSize !== '0px';
  })));
}

async function dossier(page, origin, width) {
  await page.setViewportSize({width, height:width > 760 ? 960 : 844});
  await page.goto(origin + '/#panel-mj');
  await page.getByRole('button', {name:'Dossiers des personnages',exact:true}).click();
  await page.locator('#mj-dossier-player').selectOption('p_alice');
  await page.locator('.mj-dossier-main article').nth(23).waitFor();
  await checkGeometry(page, '.mj-dossier-body,.mj-dossier-main,.mj-dossier-side,.mj-dossier-controls,.mj-dossier-main article');
  const result = await page.locator('.mj-dossier-body').evaluate(async el => {
    const side = el.querySelector('.mj-dossier-side');
    const start = side.getBoundingClientRect().top;
    el.scrollTop = el.scrollHeight;
    await new Promise(resolve => requestAnimationFrame(resolve));
    const row = el.querySelector('article:last-of-type').getBoundingClientRect();
    const frame = el.getBoundingClientRect();
    return { atEnd:el.scrollTop > 0 && row.bottom <= frame.bottom + 1 && row.top >= frame.top,
      staysVisible:Math.abs(start - side.getBoundingClientRect().top) <= 1 };
  });
  assert(result.atEnd, 'Dernière note accessible à ' + width + ' px');
  if (width > 760) assert(result.staysVisible, 'Identité maintenue à ' + width + ' px');
  await page.keyboard.press('Escape');
  await page.locator('.mj-dossiers[open]').waitFor({state:'hidden'});
}

(async () => {
  const app = await createLocalApp({ fetchImpl:async () => { throw Error('Requête externe interdite'); } });
  let browser;
  try {
    await fixture(app);
    browser = await chromium.launch(process.env.NP_BROWSER_CHANNEL ? {channel:process.env.NP_BROWSER_CHANNEL} : {});
    for (const [user, test] of [['alice',player],['admin',dossier]]) {
      const page = await localPage(app, browser, user);
      for (const width of [320,390,768,1440]) await test(page, app.origin, width);
      await page.close();
    }
    assert(!app.requests.some(r => ['set','patch_own_player','consume_own_item','publish','rewrite','save'].includes(r.action)));
    assert.deepEqual(app.errors, []);
    console.log('Fiche en lecture seule, inventaire et dossiers MJ vérifiés à 320, 390, 768 et 1440 px.');
  } finally {
    if (browser) await browser.close();
    await app.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
