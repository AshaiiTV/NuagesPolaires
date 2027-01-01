'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');
const { createLocalApp } = require('./helpers/local-app');

const guild = '810000000000000001';
const account = '810000000000000002';
const channel = '810000000000000003';
const forest = '810000000000000006';
const bot = '810000000000000007';
const trialRoom = '810000000000000008';
const message = '810000000000000004';
const playerId = 'p_alice';
const button = (scope, name) => scope.getByRole('button', {name, exact:true});
const title = 'Dossiers des personnages';
const dossier = page => page.getByRole('region', {name:title});
const thought = 'Elle se demande si la cloche sonnera de nouveau.';
const original = 'Je me demande si la cloche sonnera de nouveau.';

async function fixture(app) {
  Object.assign(app.env, { DISCORD_GUILD_ID:guild, DISCORD_BOT_TOKEN:'test-local', DISCORD_APPLICATION_ID:bot });
  const players = app.players;
  Object.assign(players.find(p => p.id === playerId), {
    classe:'Duelliste', level:4, xp:72, xpMax:120, branch:'Taille Double',
    avatar:'assets/images/portail/aurore-mobile.webp'
  });
  await app.seed('players', players);
  const admin = await app.cookie('admin');
  const prepare = async (action, params) => {
    const result = await app.call('mj-panel', {action, playerId, ...params}, admin);
    assert.equal(result.status, 200, result.data.error);
  };
  await prepare('dossier_link', {discordId:account});
  await prepare('dossier_watch', {channelId:channel, enabled:true});
  await prepare('dossier_place', {channelId:channel, placeKey:'taverne'});
  await app.sql`INSERT INTO np_mj_dossiers (guild_id, player_id, kind, body)
    SELECT ${guild}, ${playerId}, 'other', 'Ancienne étape ' || n FROM generate_series(1,31) n`;
  await prepare('dossier_add', {type:'relationship', text:'Elle a promis au passeur de lui rapporter la carte.'});
  await prepare('dossier_add', {type:'knowledge', text:'Elle connaît désormais le signal du bac.'});
  const dossiers = app.panel.require('./_shared/mj-store').dossiers;
  const claim = await dossiers.claimChannel();
  const text = 'Je pose le sac au pied du phare. ' + original;
  await dossiers.ingest(claim, {cursor:message, messages:[{
    discordId:account, playerId, messageId:message, text, createdAt:new Date().toISOString()
  }]});
  const analysis = await dossiers.claimAnalysis();
  await dossiers.finishAnalysis(analysis, [{id:analysis.messages[0].id, type:'thought', text:thought, quote:original}]);
  // Keep the draft open during edits, including changes to the Discord settings.
  await prepare('list', {});
  const [binding] = await dossiers.bindings();
  const [fact] = await dossiers.recall([playerId]);
  const sources = [
    {kind:'message', id:message, label:'Alice', playerId, excerpt:text},
    {kind:'character', id:playerId, label:'Alice', excerpt:'Niveau 4'},
    {kind:'memory', id:'dossier-' + fact.id, playerId, label:'Alice',
      bindingId:binding.bindingId, watchId:await dossiers.watchId(channel)}
  ];
  const world = {placeKey:'taverne', watch:await dossiers.watchId(channel), version:0, fallback:null, ids:[], warnings:[]};
  await app.sql`INSERT INTO np_mj_drafts (id, guild_id, channel_id, channel_name, requested_by, status, draft_text, sources, world_context)
    VALUES ('810000000000000005', ${guild}, ${channel}, 'le-phare', 'admin', 'ready',
      'Le passeur salue la voyageuse.', ${JSON.stringify(sources)}::jsonb, ${JSON.stringify(world)}::jsonb)`;
}

async function layout(page, mobile) {
  const view = dossier(page);
  assert(await view.evaluate(el => [el, ...el.querySelectorAll('.mj-dossier-body,.mj-dossier-side,.mj-dossier-main,article')]
    .every(node => node.clientWidth > 0 && node.scrollWidth <= node.clientWidth + 1 &&
      node.getBoundingClientRect().right <= innerWidth && node.getBoundingClientRect().left >= 0)));
  if (process.env.MJ_SCREENSHOT_DIR) {
    const file = mobile ? 'panel-mj-dossiers-mobile.png' : 'panel-mj-dossiers.png';
    await page.screenshot({path:path.join(process.env.MJ_SCREENSHOT_DIR, file), animations:'disabled'});
  }
}

async function registry(page, app, admin) {
  await page.goto(app.origin + '/#joueurs');
  const person=page.locator('#pr-p_alice');
  const toggle=button(person, admin?'Gérer Alice':'Détails de Alice');
  await toggle.waitFor();
  await page.locator('#players-search-input').fill('Alice');
  assert.equal(await page.locator('#s-plist .player-card').count(),1);
  assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  assert.equal(await person.locator('.player-tools').isVisible(),false);
  await toggle.press('Enter');
  assert.equal(await toggle.getAttribute('aria-expanded'),'true');
  await person.locator('.player-vitals').waitFor();
  assert.equal(await button(person,'Ajouter un objet').count(),0);
  const shortcut=button(person, 'Dossier MJ · Alice');
  await shortcut.press('Enter');
  const view=dossier(page);
  await view.getByText(thought,{exact:true}).waitFor();
  assert.equal(await view.locator('#mj-dossier-player:focus').inputValue(),playerId);
  assert.equal(new URL(page.url()).hash,'#joueurs/dossiers');
  assert.equal(await page.locator('#joueurs').isVisible(),false);
  assert.deepEqual(await page.evaluate(()=>Object.keys(history.state).sort()),['npDepth','npMjPage','tab']);
  await page.goBack();
  await person.locator('.player-dossier:focus').waitFor();
  await page.goForward();
  await view.getByText(thought,{exact:true}).waitFor();
  // Le registre peut être actualisé indépendamment du dossier.
  await page.evaluate(()=>window.renderSPList());
  await page.keyboard.press('Escape');
  await person.locator('.player-dossier:focus').waitFor();
  assert.equal(await page.locator('#players-search-input').inputValue(),'Alice');
  assert.equal(await toggle.getAttribute('aria-expanded'),'true');
  assert.equal(await person.locator('.player-account').count(),admin?1:0);
  if(admin){
    await person.locator('.player-account summary').click();
    await person.getByLabel('Compte lié à Alice').waitFor();
  }
  assert.ok(await person.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await toggle.click();
  await button(person,'Voir la fiche · Alice').click();
  await page.locator('#fiche.active #p-nom').filter({hasText:'Alice'}).waitFor();
  await page.locator('#team-btn').click();
  await page.locator('#drawer-staff-section [data-drawer-page="panel-mj"]').click();
  await button(page,title).click();
  assert.equal(await view.locator('#mj-dossier-player').inputValue(),playerId);
  await button(view,'Retour').click();
}

async function inspect(page, app, mobile) {
  await page.goto(app.origin + '/#panel-mj');
  await page.getByLabel('Réponse du MJ').fill('Relecture en cours.');
  await page.getByText('Souvenirs utilisés (1)').click();
  await button(page, title).click();
  const view = dossier(page);
  const picker = view.locator('#mj-dossier-player');
  await picker.selectOption(playerId);
  await view.getByText(thought, {exact:true}).waitFor();
  assert.equal(new URL(page.url()).hash,'#panel-mj/dossiers');
  assert.equal(await page.locator('dialog[open]').count(),0);
  assert.equal(await page.getByRole('heading',{level:1}).count(),1);
  assert.equal(await page.getByRole('main').count(),1);
  await view.getByText('Niveau 4 · 72 / 120 XP').waitFor();
  await view.getByText(/15 dégâts.*Taille Double .*Effet au niveau 4.*11\b/).waitFor();
  const image = view.getByRole('img', {name:'Portrait du personnage'});
  await image.waitFor();
  assert(await image.evaluate(async el => { await el.decode(); return el.naturalWidth > 0; }));
  await layout(page, mobile);
  const article = view.getByRole('article').filter({hasText:thought});
  await article.getByText('Extrait d’origine').click();
  await article.getByText(original, {exact:true}).waitFor();
  assert.equal(await article.getByRole('link').getAttribute('href'),
    'https://discord.com/channels/' + [guild, channel, message].join('/'));
  await button(view, 'Souvenirs validés').click();
  const memory = page.getByRole('region', {name:'Mémoire des personnages'});
  await memory.getByText('Aucun souvenir pour ce personnage.').waitFor();
  assert.equal(await memory.locator('#mj-memory-player').inputValue(), playerId);
  assert.equal(await view.isVisible(),false);
  assert.equal(new URL(page.url()).hash,'#panel-mj/memoire');
  await button(memory, 'Retour').click();
  await view.waitFor();
  assert.equal(new URL(page.url()).hash,'#panel-mj/dossiers');
  await button(view, 'Suivi Discord').click();
  await view.getByRole('link', {name:'#le-phare'}).waitFor();
  const location = view.locator('.mj-dossier-location');
  await location.filter({hasText:'Taverne · Lieu choisi'}).waitFor();
  if (mobile) {
    await view.getByText(/Seul un administrateur/).waitFor();
    assert.equal(await view.locator('input').count(), 0);
    assert.equal(await button(view, 'Arrêter le suivi').count(), 0);
    assert.equal(await location.locator('select,button,summary').count(), 0);
    assert(!(await view.innerText()).includes(account));
  } else {
    await view.getByText(account, {exact:true}).waitFor();
    await button(view, 'Délier le compte').waitFor();
    const summary = location.locator('summary');
    const place = location.getByLabel('Lieu sur la carte');
    const save = button(location, 'Enregistrer');
    await summary.click();
    assert.equal(await place.inputValue(), 'taverne');
    assert.equal(await place.locator('optgroup').count(), 4);
    assert(await save.isDisabled());
    await place.selectOption('');
    await save.click();
    await summary.filter({hasText:'Aucun lieu reconnu'}).waitFor();
    assert(await summary.evaluate(el => el === document.activeElement));
    await page.setViewportSize({width:320,height:568});
    await summary.click();
    await place.selectOption('entree-des-ruines-du-village');
    await save.scrollIntoViewIfNeeded();
    assert(await location.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    assert(await view.locator('.mj-dossier-body').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    if (process.env.MJ_SCREENSHOT_DIR) {
      await page.screenshot({path:path.join(process.env.MJ_SCREENSHOT_DIR, 'panel-mj-lieu-mobile.png'), animations:'disabled'});
    }
    await save.click();
    await summary.filter({hasText:'Entrée des ruines du village'}).waitFor();
    await page.setViewportSize({width:1440,height:960});
    await button(view, 'Revenir au dossier').click();
    await button(view, 'Suivi Discord').click();
    await summary.filter({hasText:'Entrée des ruines du village'}).waitFor();
  }
  await button(view, 'Revenir au dossier').click();
  return view;
}

async function notes(page, app, view) {
  const rows = view.getByRole('article');
  const list = view.locator('.mj-dossier-body');
  const more = button(view, 'Voir les entrées précédentes');
  await more.scrollIntoViewIfNeeded();
  assert.equal(await rows.count(), 30);
  const top = await list.evaluate(el => el.scrollTop);
  await more.click();
  await rows.nth(34).waitFor();
  assert.equal(await more.count(), 0);
  assert.equal(await list.evaluate(el => el.scrollTop), top);
  assert(await rows.nth(30).evaluate(el => el === document.activeElement));
  const filter = view.locator('.mj-dossier-controls select');
  await filter.selectOption('thought');
  await button(view, 'Effacer les filtres').waitFor();
  assert.equal(await rows.count(), 1);
  const search = view.getByRole('searchbox');
  await search.fill('passeur');
  await button(view, 'Rechercher').click();
  await view.getByText('Aucune entrée pour ces filtres.').waitFor();
  await button(view, 'Effacer les filtres').click();
  await view.getByText(thought, {exact:true}).waitFor();
  await button(view, 'Ajouter une note').click();
  const editor = view.getByLabel('Note du MJ');
  const save = button(view, 'Enregistrer');
  const category = view.locator('.mj-dossier-editor select');
  assert.equal(await category.locator('option[value="rp"]').count(), 0);
  await category.selectOption('emotion');
  await view.getByText(/Note uniquement/).waitFor();
  await editor.fill(' ');
  assert(await save.isDisabled());
  const privateNote = 'Émotion fictive <img onerror=alert()>';
  await editor.fill(privateNote);
  page.once('dialog', prompt => prompt.dismiss());
  await page.goBack();
  await page.waitForURL(/#panel-mj\/dossiers$/);
  assert.equal(await editor.inputValue(), privateNote);
  page.once('dialog', prompt => prompt.dismiss());
  await page.keyboard.press('Escape');
  assert.equal(await editor.inputValue(), privateNote);
  await save.click();
  const entry = rows.filter({hasText:privateNote});
  await entry.waitFor();
  assert.equal(await entry.locator('img').count(), 0);
  await button(entry, 'Modifier').click();
  await editor.fill('Relecture locale');
  await app.sql`UPDATE np_mj_dossiers SET revision = revision + 1 WHERE body = ${privateNote}`;
  await save.click();
  await button(view, 'Recharger le dossier').waitFor();
  assert.equal(await editor.inputValue(), 'Relecture locale');
  page.once('dialog', prompt => prompt.accept());
  await button(view, 'Recharger le dossier').click();
  await button(entry, 'Supprimer').waitFor();
  page.once('dialog', prompt => prompt.accept());
  await button(entry, 'Supprimer').click();
  await view.getByText('Entrée supprimée.').waitFor();
  assert.equal(await entry.count(), 0);
  await button(rows.filter({hasText:'signal du bac'}), 'Modifier').click();
  await editor.fill('Elle connaît le signal de la traversée.');
  await save.click();
  await view.getByText('Elle connaît le signal de la traversée.', {exact:true}).waitFor();
  await page.locator('.mj-context').getByText(/signal de la traversée/).waitFor({state:'attached'});
  await button(view, 'Retour').click();
  await button(page, 'Voir le dossier du personnage Alice').click();
  await view.getByText(thought, {exact:true}).waitFor();
  assert.equal(await view.locator('#mj-dossier-player').inputValue(), playerId);
  await view.locator('#mj-dossier-player').selectOption('p_bob');
  await view.getByText(/Aucune entrée pour ce personnage/).waitFor();
  assert.equal(await rows.count(), 0);
  assert.equal(await view.getByRole('img').count(), 0);
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(text => [localStorage, sessionStorage].some(s => JSON.stringify(s).includes(text)), privateNote), false);
}

async function settings(page, view) {
  const originalMessage = view.getByRole('article').filter({hasText:'Messages RP'});
  assert.equal(await button(originalMessage, 'Modifier').count(), 0);
  page.once('dialog', prompt => prompt.accept());
  await button(originalMessage, 'Supprimer').click();
  await view.getByText('Entrée supprimée.').waitFor();
  assert.equal(await view.getByText(thought).count(), 0);
  // Stopping a channel applies to all participants, including the character
  // referenced in the draft when the administrator has selected another one.
  await view.locator('#mj-dossier-player').selectOption('p_bob');
  await view.getByText(/Aucune entrée pour ce personnage/).waitFor();
  await button(view, 'Suivi Discord').click();
  page.once('dialog', prompt => prompt.accept());
  await button(view, 'Arrêter le suivi').click();
  await view.getByText('Aucun salon suivi pour le moment.').waitFor();
  await page.locator('.mj-context [data-kind="memory"]').waitFor({state:'detached'});
  await view.getByLabel('Identifiant du salon ou du fil RP').fill(channel);
  page.once('dialog', prompt => prompt.accept());
  await button(view, 'Suivre le salon').click();
  await button(view, 'Arrêter le suivi').waitFor();
  await view.getByLabel('Identifiant du salon ou du fil RP').fill(forest);
  page.once('dialog', prompt => prompt.accept());
  await button(view, 'Suivre le salon').click();
  const second = view.getByRole('group', {name:'#arbre-géant'});
  await second.locator('summary').filter({hasText:'Arbre géant · Détection automatique'}).waitFor();
  await second.locator('summary').click();
  assert.equal(await second.getByLabel('Lieu sur la carte').inputValue(), '');
  await view.locator('#mj-dossier-player').selectOption(playerId);
  page.once('dialog', prompt => prompt.accept());
  await button(view, 'Délier le compte').click();
  const input = view.getByLabel('Identifiant du compte Discord');
  await input.fill(account);
  page.once('dialog', prompt => prompt.accept());
  await button(view, 'Lier le compte').click();
  await view.getByText(account, {exact:true}).waitFor();
  assert.equal(await button(view,'Démarrer un essai').count(),0);
  await view.locator('#mj-dossier-player').selectOption('p_bob');
  await view.getByRole('heading',{name:'Compte de Bob'}).waitFor();
  await input.fill(bot);
  page.once('dialog',prompt=>prompt.accept());
  await button(view,'Lier le compte').click();
  await view.getByLabel('Salon privé np-test- (identifiant)').fill(trialRoom);
  await view.getByLabel('Compte Discord de l’auteur lié (identifiant)').fill(account);
  const start = button(view,'Démarrer un essai');
  page.once('dialog',prompt=>{
    assert.match(prompt.message(),/15 minutes avec Bob.*NP répondra.*appliquera ses décisions en direct.*sans validation/);
    return prompt.dismiss();
  });
  await start.click();
  assert.equal(await view.getByLabel('Salon privé np-test- (identifiant)').inputValue(),trialRoom);
  const watchTrial = page.waitForRequest(req=>req.url().endsWith('/mj-panel') && req.postDataJSON().action==='dossier_watch');
  page.once('dialog',prompt=>prompt.accept());
  await start.click();
  const body=(await watchTrial).postDataJSON();
  assert.equal(body.trialAuthor,account);
  assert.equal(body.autonomousTrial,true);
  assert.equal(body.playerId,'p_bob');
  const trial = view.getByRole('group',{name:'#np-test-prive'});
  await trial.getByText(/Essai privé jusqu/).waitFor();
  page.once('dialog',prompt=>prompt.accept());
  await button(trial,'Arrêter le suivi').click();
  await trial.waitFor({state:'detached'});
  await button(view, 'Retour').click();
}

(async () => {
  const calls = [];
  const app = await createLocalApp({ fetchImpl:async (url, opts) => {
    const channelId = String(url).includes(trialRoom) ? trialRoom : String(url).includes(forest) ? forest : channel;
    const endpoint = 'https://discord.com/api/v10/channels/' + channelId;
    calls.push([opts.method, String(url)]);
    if (channelId===trialRoom && String(url)===endpoint) return Response.json({id:channelId,guild_id:guild,type:0,
      name:'np-test-prive',permission_overwrites:[{id:guild,type:0,deny:'1024'}]});
    if (String(url) === endpoint) return Response.json({id:channelId, guild_id:guild, type:0, name:channelId === forest ? 'arbre-géant' : 'le-phare'});
    if (String(url) === endpoint + '/messages?limit=1') return Response.json([{id:channelId, channel_id:channelId}]);
    throw new Error('Appel non simulé');
  }});
  let browser;
  try {
    await fixture(app);
    browser = await chromium.launch();
    for (const [user, width] of [['mj',390], ['admin',1440]]) {
      const mobile = width === 390;
      const ctx = await browser.newContext({viewport:{width, height:mobile ? 844 : 960}, reducedMotion:'reduce'});
      await ctx.addCookies([{ name:'np_session', value:(await app.cookie(user)).slice('np_session='.length),
        url:app.origin, httpOnly:true }]);
      const page = await ctx.newPage();
      page.setDefaultTimeout(10000);
      page.on('pageerror', err => app.errors.push(err.message));
      await page.route('**/*', route => route.request().url().startsWith(app.origin + '/') ? route.continue() : route.abort());
      await registry(page,app,user==='admin');
      const view = await inspect(page, app, mobile);
      if (mobile) await notes(page, app, view);
      else await settings(page, view);
      await view.waitFor({state:'hidden'});
      assert.equal(await page.getByLabel('Réponse du MJ').inputValue(), 'Relecture en cours.');
      await ctx.close();
      console.log('Dossiers du panel MJ vérifiés pour', user, 'à', width, 'px');
    }
    assert(calls.every(([method]) => method === 'GET'));
    assert(!app.requests.some(r => ['save','publish','rewrite'].includes(r.action)));
    assert.deepEqual(app.errors, []);
  } finally {
    if (browser) await browser.close();
    await app.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
