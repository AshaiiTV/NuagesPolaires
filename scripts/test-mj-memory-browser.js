'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');
const { createLocalApp } = require('./helpers/local-app');

const button = (scope, name) => scope.getByRole('button', {name, exact:true});
const memory = page => page.getByRole('dialog', {name:'Mémoire des personnages'});
const open = page => button(page, 'Mémoire des personnages').click();

async function checkLayout(page, width) {
  const dialog = memory(page);
  assert(await dialog.evaluate(el => [el, ...el.querySelectorAll('article, .mj-memory-list')].every(node =>
    node.scrollWidth <= node.clientWidth + 1 && node.getBoundingClientRect().right <= innerWidth)));
  if (process.env.MJ_SCREENSHOT_DIR) {
    const file = width > 800 ? 'panel-mj-memoire.png' : 'panel-mj-memoire-mobile.png';
    await page.screenshot({path:path.join(process.env.MJ_SCREENSHOT_DIR, file)});
  }
}

async function sample(page, app) {
  await page.goto(app.origin + '/#panel-mj');
  await button(page, 'Essayer une scène').waitFor();
  await open(page);
  const dialog = memory(page);
  await dialog.getByText('Aucun souvenir pour ce personnage.').waitFor();
  await page.keyboard.press('Escape');
  await button(page, 'Essayer une scène').click();
  const before = app.requests.filter(r => r.name === 'mj-panel').length;
  const editor = page.getByLabel('Réponse du MJ');
  await editor.fill('Iris rejoint le bac. Nils gagne la rive.');
  await button(page, 'Enregistrer le brouillon').click();
  await open(page);
  await dialog.getByText('Épinglé', {exact:true}).waitFor();
  await dialog.getByText('Niveau 4 · 72 / 120 XP').waitFor();
  assert.equal(await dialog.getByRole('article').count(), 1);
  await button(dialog, 'Fermer').click();
  await editor.fill('Iris éteint sa lanterne. Nils découvre une carte.');
  await button(page, 'Aperçu de l’essai').click();
  await button(page, 'Simuler l’envoi').click();
  await open(page);
  await dialog.getByText('Iris éteint sa lanterne.', {exact:true}).waitFor();
  assert.equal(await dialog.getByText(/Nils découvre|rejoint le bac/).count(), 0);
  await checkLayout(page, 390);
  await dialog.getByLabel('Personnage', {exact:true}).selectOption('nils');
  await dialog.getByText('Niveau 3 · 27 / 90 XP').waitFor();
  await dialog.getByText('Nils découvre une carte.', {exact:true}).waitFor();
  assert.equal(await dialog.getByText(/Iris éteint|gagne la rive/).count(), 0);
  await page.keyboard.press('Escape');
  assert.equal(app.requests.filter(r => r.name === 'mj-panel').length, before);
  await button(page, 'Quitter l’essai').click();
  await button(page, 'Essayer une scène').click();
  await open(page);
  assert.equal(await dialog.getByRole('article').count(), 1);
  assert.equal(await page.evaluate(() => [localStorage, sessionStorage].some(s => JSON.stringify(s).includes('Nils découvre'))), false);
}

async function seedScene(app) {
  // Les actions passent toutes par le véritable gestionnaire Netlify sur PGlite.
  app.env.DISCORD_GUILD_ID = '1230000000000000000';
  const reply = await app.call('mj-panel', {action:'list'}, await app.cookie('mj'));
  assert.equal(reply.status, 200);
  await app.sql`INSERT INTO np_mj_drafts (id, guild_id, channel_id, channel_name, requested_by, status, message_id)
    VALUES ('1230000000000000001', '1230000000000000000', '1230000000000000002', 'le-port', 'admin', 'sent', '1230000000000000003')`;
  await app.sql`INSERT INTO np_mj_memories (guild_id, player_id, draft_id, position, fact, quote, message_id)
    VALUES ('1230000000000000000', 'p_alice', '1230000000000000001', 1, 'Alice connaît le signal des passeurs.',
      'Le passeur montre à Alice comment appeler le bac.', '1230000000000000003'),
    ('1230000000000000000', 'p_bob', '1230000000000000001', 1, 'Bob a perdu sa boussole.', 'La boussole tombe.', '1230000000000000003'),
    ('1230000000000000000', 'p_alice', '1230000000000000001', 2, 'Alice a promis de ramener la lanterne avant le premier dégel.',
      'Je vous la rendrai avant la fonte des glaces.', '1230000000000000004')`;
  const sources = [
    {kind:'character', label:'Alice', excerpt:'Niveau 1'},
    {kind:'memory', playerId:'p_alice', id:'1', label:'Alice'},
    {kind:'memory', playerId:'p_bob', id:'2', label:'Bob'}
  ];
  await app.sql`INSERT INTO np_mj_drafts (id, guild_id, channel_id, channel_name, requested_by, status, draft_text, sources)
    VALUES ('1230000000000000005', '1230000000000000000', '1230000000000000006', 'le-phare', 'admin', 'ready',
      'La lanterne vacille.', ${JSON.stringify(sources)}::jsonb)`;
}

async function staff(page, app) {
  await page.goto(app.origin + '/#panel-mj');
  const editor = page.getByLabel('Réponse du MJ');
  await editor.fill('Version en cours de relecture.');
  await page.getByText('Souvenirs utilisés (2)').click();
  const context = page.locator('.mj-context');
  await context.getByText('Alice connaît le signal des passeurs.').waitFor();
  await context.getByText('Bob a perdu sa boussole.').waitFor();
  await button(page, 'Voir la mémoire du personnage Alice').click();
  const dialog = memory(page);
  const picker = dialog.getByLabel('Personnage', {exact:true});
  const entry = dialog.getByRole('article').filter({hasText:'signal des passeurs'});
  await entry.getByText('Extrait d’origine').click();
  await entry.getByText('Le passeur montre à Alice comment appeler le bac.').waitFor();
  assert.equal(await entry.getByRole('link').getAttribute('href'),
    'https://discord.com/channels/1230000000000000000/1230000000000000002/1230000000000000003');
  await button(entry, 'Épingler').click();
  await button(entry, 'Désépingler').waitFor();
  await checkLayout(page, 1440);
  await button(entry, 'Désépingler').click();
  await button(entry, 'Épingler').waitFor();
  await button(entry, 'Corriger').click();
  const correction = dialog.getByLabel('Corriger le souvenir');
  const save = button(dialog, 'Enregistrer');
  await correction.fill('  ');
  assert(await save.isDisabled());
  assert(await picker.isDisabled());
  await correction.fill('Alice corrige la carte.');
  await app.sql`UPDATE np_mj_memories SET revision = revision + 1 WHERE id = 1`;
  await save.click();
  const reload = button(dialog, 'Recharger les souvenirs');
  await reload.waitFor();
  assert.equal(await correction.inputValue(), 'Alice corrige la carte.');
  page.once('dialog', prompt => prompt.accept());
  await reload.click();
  await button(entry, 'Corriger').click();
  await correction.fill('Alice reconnaît le signal des passeurs.');
  await save.click();
  await dialog.getByText('Alice reconnaît le signal des passeurs.').waitFor();
  await picker.selectOption('p_bob');
  await dialog.getByText('Bob a perdu sa boussole.').waitFor();
  assert.equal(await entry.count(), 0);
  page.once('dialog', prompt => prompt.dismiss());
  await button(dialog, 'Oublier').click();
  assert.equal(app.requests.filter(r => r.action === 'forget_memory').length, 0);
  page.once('dialog', prompt => prompt.accept());
  await button(dialog, 'Oublier').click();
  await dialog.getByText('Aucun souvenir pour ce personnage.').waitFor();
  await page.keyboard.press('Escape');
  await context.getByText('Souvenirs utilisés (1)').waitFor();
  await context.getByText('Alice reconnaît le signal des passeurs.').waitFor();
  assert.equal(await context.getByText('Bob a perdu sa boussole.').count(), 0);
  assert.equal(await editor.inputValue(), 'Version en cours de relecture.');
  assert(!app.requests.some(r => ['save','publish','rewrite'].includes(r.action)));

  await app.sql`INSERT INTO np_mj_memories (guild_id, player_id, draft_id, position, fact, quote, message_id)
    SELECT '1230000000000000000', 'p_alice', '1230000000000000001', n, 'Étape ' || n, 'La neige tombe.', '1230000000000000003'
    FROM generate_series(3,102) n`;
  const limits = [];
  page.on('request', req => {
    if (!req.url().endsWith('/mj-panel')) return;
    limits.push(req.postDataJSON().limit);
  });
  await button(page, 'Voir la mémoire du personnage Alice').click();
  const more = button(dialog, 'Voir les souvenirs précédents');
  const list = dialog.locator('.mj-memory-list');
  const rows = dialog.getByRole('article');
  const scroll = () => list.evaluate(el => el.scrollTop);
  for (const n of [50, 100]) {
    await more.scrollIntoViewIfNeeded();
    assert.equal(await rows.count(), n);
    const offset = await scroll();
    await more.click();
    await rows.nth(n).waitFor();
    assert.equal(await scroll(), offset);
    assert(await rows.nth(n).evaluate(el => el === document.activeElement));
  }
  assert.equal(await more.count(), 0);
  assert.equal(await rows.count(), 102);
  await button(entry, 'Épingler').click();
  await button(entry, 'Désépingler').waitFor();
  assert.equal(await rows.count(), 102);
  await picker.selectOption('p_bob');
  await dialog.getByText('Aucun souvenir pour ce personnage.').waitFor();
  assert.deepEqual(limits, [50,100,150,150,50]);
}

(async () => {
  const app = await createLocalApp({fetchImpl:() => { throw new Error('Appel externe inattendu'); }});
  let browser;
  try {
    browser = await chromium.launch();
    for (const [account, width] of [['admin',390], ['mj',1440]]) {
      if (account === 'mj') await seedScene(app);
      const ctx = await browser.newContext({viewport:{width,height:width < 800 ? 844 : 960}, reducedMotion:'reduce'});
      await ctx.addCookies([{name:'np_session', value:(await app.cookie(account)).slice('np_session='.length), url:app.origin, httpOnly:true}]);
      const page = await ctx.newPage();
      page.setDefaultTimeout(10000);
      page.on('pageerror', err => app.errors.push(err.message));
      await page.route('https://**/*', route => route.abort());
      await (account === 'admin' ? sample : staff)(page, app);
      await ctx.close();
      console.log('Mémoire des personnages vérifiée pour', account, 'à', width, 'px');
    }
    assert.deepEqual(app.errors, []);
  } finally {
    if (browser) await browser.close();
    await app.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
