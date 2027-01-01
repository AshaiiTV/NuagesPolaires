'use strict';

// Scènes fictives. Toutes les actions du panel sont interceptées, envoi compris.
const assert = require('node:assert/strict');
const path = require('node:path');
const {engine} = require('./helpers/ux-browser');
const {createLocalApp} = require('./helpers/local-app');
const button = (view, name) => view.getByRole('button', {name, exact:true});

async function capture(page, label) {
  const targets = '#panel-mj, .mj-shortcuts, .mj-shortcuts .mj-button, .mj-main, .mj-scene-world, .mj-world-confirm, .mj-world-review, .mj-fact, .mj-fact-tools';
  const overflow = await page.locator(targets).evaluateAll(els => els.filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className));
  assert.deepEqual(overflow, [], label);
  if (process.env.MJ_SCREENSHOT_DIR) {
    const name = 'panel-mj-monde-' + label + '-' + page.viewportSize().width + '.png';
    await page.screenshot({path:path.join(process.env.MJ_SCREENSHOT_DIR,name), animations:'disabled'});
  }
}

async function check(ctx, app, width) {
  const page = await ctx.newPage();
  page.on('pageerror', err => app.errors.push(err.message));
  page.setDefaultTimeout(7500);
  const now = new Date().toISOString();
  await page.clock.install({time:new Date(now)});
  const known = {id:'f01', topic:'Porte est', text:'La porte est condamnée par une barre de fer.'};
  const world = {placeKey:'caserne',name:'Caserne',version:12,stale:false,
    warnings:['Le passage décrit une porte ouverte. Vérifie comment la barre a cédé.'],
    facts:[known, {id:'f02',topic:'Réserve',text:'Les lanternes de la garde sont rangées au sous-sol.'}]};
  const draft = {
    id:'1410000000000000001', guildId:'810000000000000011', channelId:'810000000000000010',
    channelName:'caserne', status:'ready', revision:3, createdAt:now, hasLinkedActors:false, world,
    text:'La barre cède enfin. La porte pivote sur ses gonds. Dans la cour déserte, une lanterne vacille.',
    automatic:{lastAt:now,participants:['Soren','Lise'],messageCount:2,
      reason:'Les voyageurs ont forcé la porte. Décris ce qu’ils découvrent ensemble.'},
    sources:[{kind:'message',id:'810000000000000021',turn:1,label:'Soren',excerpt:'Je glisse le levier dans la fente.'},
      {kind:'message',id:'810000000000000022',turn:2,label:'Lise',excerpt:'Je pèse avec lui sur le manche.'}]
  };
  const item = {topic:'Porte est',text:'La porte est désormais ouverte.',important:true,previousId:'f01',quote:'La barre cède enfin.'};
  const lamp = {topic:'Cour',text:'Une lanterne éclaire la cour.',important:false,quote:'une lanterne vacille.'};
  const ticket = 'apercu-local';
  let preview = {ticket,items:[item,lamp],unavailable:false};
  const actions = [];
  let empty = false;
  await page.route('**/*', route => route.request().url().startsWith(app.origin + '/') ? route.continue() : route.abort());
  await page.route('**/.netlify/functions/mj-panel', route => {
    const params = route.request().postDataJSON();
    actions.push(params);
    const reply = data => route.fulfill({json:{ok:true,...data}});
    if (params.action === 'list') {
      const {placeKey,name,stale,version} = world;
      const tracking = {enabled:true,watched:8,linked:9,errors:0,pending:1,lastSync:now};
      return reply({drafts:empty ? [] : [{...draft,world:{placeKey,name,version,stale}}],
        configuration:{ai:true,discord:false,tracking,worldPending:2}});
    }
    if (params.action === 'get') return reply({draft});
    if (params.action === 'world') return reply({placeKey:'caserne',places:[],facts:[],events:[],proposals:[],players:[],version:12});
    if (params.action === 'preview_effects') return reply({world:preview,
      ...(draft.hasLinkedActors && {players:[{playerId:'lise',name:'Lise',blocked:[]}],statuses:[{id:'gel',label:'Gel'}],
        effects:[{playerId:'lise',id:'gel',active:true}]})});
    if (params.action === 'retry') {
      world.stale = false;
      world.warnings = [];
      Object.assign(draft,{revision:4,text:'La cour est plongée dans le noir.',outdated:false,hasLinkedActors:true});
      return reply({draft});
    }
    if (params.action === 'publish') return reply({draft:{...draft,revision:draft.revision+1,status:'sent',error:'Fait à vérifier dans Monde.'}});
    throw new Error('Action inattendue ' + params.action);
  });

  await page.goto(app.origin + '/#panel-mj');
  const main = page.locator('.mj-main');
  const editor = page.locator('#mj-response');
  const scene = main.locator('.mj-scene-world');
  const verify = button(main,'Vérifier l’envoi');
  const dialog = page.locator('.mj-world-confirm[open]');
  const send = button(dialog,'Valider et envoyer sur Discord');
  const worldButton = button(page,'Mémoire du monde');
  const review = dialog.locator('.mj-fact-check input');
  const cards = dialog.locator('.mj-fact');
  const published = () => actions.filter(a => a.action === 'publish');
  await scene.waitFor();
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await worldButton.locator('.mj-world-count').innerText(),'2');
  assert(await scene.getByText(known.text).isHidden());
  assert(await main.getByText(world.warnings[0]).isVisible());
  await capture(page,'scene');
  await scene.locator('summary').press('Enter');
  await scene.getByText(known.text).waitFor();
  if (width < 760) await scene.evaluate(el => el.scrollIntoView({block:'center'}));
  await capture(page,'lieu');
  for (const [shortcut, expected] of [[worldButton, {action:'world'}], [button(scene,'Ouvrir la fiche du lieu'), {action:'world',placeKey:world.placeKey}]]) {
    await shortcut.press('Enter');
    await page.locator('.mj-world .mw-hero').waitFor();
    assert.deepEqual(actions.filter(a => a.action === 'world').at(-1),expected);
    await button(page,'Fermer la mémoire du monde').click();
    await page.locator('.mj-world').waitFor({state:'detached'});
  }

  // Aucun personnage lié. L’aperçu reste obligatoire et ne modifie rien.
  await verify.click();
  await cards.first().waitFor();
  assert.deepEqual(actions.at(-1),{action:'preview_effects',id:draft.id,revision:3,text:draft.text});
  assert.equal(await dialog.locator('.mj-preview').innerText(),draft.text);
  assert.equal(await dialog.locator('.mj-effects').count(),0);
  assert(await send.isDisabled());
  await capture(page,'confirmation');
  await cards.first().evaluate(el => el.scrollIntoView({block:'center'}));
  await capture(page,'arbitrage');
  const first = cards.first();
  assert(await first.getByText(known.text).isVisible());
  assert(await cards.nth(1).getByLabel('Retenir',{exact:true}).isChecked());
  await first.getByLabel('Remplacer').press('Space');
  assert(await send.isDisabled());
  await review.check();
  assert(await send.isEnabled());
  await button(first,'Corriger · Porte est').click();
  const correction = 'La barre a cédé, le passage est libre.';
  await first.getByLabel('Fait à retenir').fill(correction);
  assert(await send.isDisabled());
  await first.getByLabel('Remplacer').check();
  const reminder = dialog.getByText(/La phrase reste dans le message Discord/);
  assert(await reminder.isHidden());
  await cards.nth(1).getByLabel('Écarter').check();
  assert(await reminder.isVisible());
  assert.equal(await dialog.locator('.mj-preview').innerText(),draft.text);
  await button(dialog,'Ajouter un fait').click();
  const added = cards.nth(2);
  assert(await send.isDisabled());
  await added.getByLabel('Sujet').fill('PÔRTE-est');
  await added.getByLabel('Fait à retenir').fill('Il reste un passage.');
  await added.getByLabel('Remplacer').check();
  assert(await send.isDisabled());
  await added.getByText(/autre fait retenu/).waitFor();
  await added.getByLabel('Sujet').fill('Barre de fer');
  assert(await send.isDisabled());
  await added.getByLabel('Confirmer').check();
  const day = dialog.getByLabel('Jour RP');
  for (const invalid of ['0','1.5','100000']) {
    await day.fill(invalid);
    assert(await send.isDisabled());
  }
  await day.fill('74');
  assert(await send.isEnabled());
  await send.evaluate(el => el.scrollIntoView({block:'end'}));
  await capture(page,'decision');
  assert.equal(published().length,0);
  await send.click();
  await main.getByText('Fait à vérifier dans Monde.').waitFor();
  assert.deepEqual(published(),[{action:'publish',id:draft.id,revision:3,text:draft.text,
    world:{ticket,day:74,reviewed:true,decisions:[
      {choice:'accept',topic:'Porte est',text:correction,important:true,previousId:'f01'},{choice:'dismiss'}],
      additions:[{topic:'Barre de fer',text:'Il reste un passage.',important:true}]}}]);

  // Refus d’un aperçu incomplet. Le retour ne publie jamais.
  preview = undefined;
  await page.reload();
  await verify.click();
  await dialog.getByRole('alert').waitFor();
  assert(await send.isDisabled());
  await button(dialog,'Retour').click();
  preview = {ticket, items:[item],unavailable:false};
  await editor.fill('Ma correction avant changement du lieu.');
  await verify.click();
  await cards.first().waitFor();
  world.version++;
  world.stale = draft.outdated = true;
  await page.clock.fastForward(31000);
  await dialog.waitFor({state:'hidden'});
  await button(main,'Copier mon texte').waitFor();
  assert.equal(await editor.inputValue(),'Ma correction avant changement du lieu.');
  assert(await verify.isHidden());
  page.once('dialog', d => d.accept());
  await button(main,'Recharger le brouillon').click();
  const retry = button(main,'Réexaminer la scène');
  await retry.waitFor();
  assert(await editor.isHidden());
  await retry.evaluate(el => el.scrollIntoView({block:'center'}));
  await capture(page,'reexamen');
  page.once('dialog', d => d.dismiss());
  await retry.click();
  assert.equal(actions.filter(a => a.action === 'retry').length,0);
  page.once('dialog', d => d.accept());
  await retry.click();
  await editor.waitFor();
  assert.deepEqual(actions.filter(a => a.action === 'retry'),[{action:'retry',id:draft.id,revision:3}]);
  assert.equal(await editor.inputValue(),draft.text);

  // Un ajout remplace une proposition écartée dans la limite des cinq faits.
  preview = {ticket, unavailable:false, items:Array.from({length:5}, (_,i) => ({
    topic:'Lampe ' + (i + 1), text:'La lampe est éteinte.', quote:draft.text, important:i === 0
  }))};
  await verify.click();
  await cards.nth(4).waitFor();
  assert(await send.isDisabled());
  await first.getByLabel('Confirmer').check();
  assert(await send.isEnabled());
  assert(await button(dialog,'Limite de 5 faits').isDisabled());
  await cards.nth(1).getByLabel('Écarter').check();
  await button(dialog,'Ajouter un fait').click();
  assert(await send.isDisabled());
  await button(cards.nth(5),'Retirer').click();
  assert(await send.isEnabled());
  await button(dialog,'Retour').click();

  // L’indisponibilité de l’analyse impose la relecture. Les fiches restent distinctes.
  preview = {ticket, items:[],unavailable:true};
  await verify.click();
  await review.waitFor();
  await dialog.getByText('Effets sur les fiches').waitFor();
  assert(await send.isDisabled());
  await review.check();
  await dialog.locator('.mj-effect-choices input').uncheck();
  assert(await send.isEnabled());
  assert.equal(published().length,1);
  await send.click();
  await main.getByText('Fait à vérifier dans Monde.').waitFor();
  assert.deepEqual(published()[1],{action:'publish',id:draft.id,revision:4,text:draft.text,effects:[],
    world:{ticket,decisions:[],additions:[],reviewed:true,day:null}});
  empty = true;
  await page.reload();
  await button(page,'Essayer une scène').click();
  assert(await worldButton.isHidden());
  await button(page,'Quitter l’essai').click();
  await worldButton.waitFor();
}

(async () => {
  const app = await createLocalApp({httpPreview:engine.name() === 'webkit'});
  let browser;
  try {
    browser = await engine.launch();
    for (const [user,width,height] of [['mj',1440,960],['admin',390,844],['mj',320,700]]) {
      const ctx = await browser.newContext({viewport:{width,height},reducedMotion:'reduce',hasTouch:width < 760});
      await ctx.addCookies([{name:'np_session',value:(await app.cookie(user)).slice('np_session='.length),url:app.origin,httpOnly:true}]);
      await check(ctx,app,width);
      await ctx.close();
      console.log('Mémoire du monde et arbitrages du panel vérifiés à',width,'px');
    }
    assert.deepEqual(app.errors,[]);
  } finally {
    if (browser) await browser.close();
    await app.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
