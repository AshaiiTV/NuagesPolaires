'use strict';

// Scènes et comptes fictifs. Aucun envoi ne sort du navigateur de test.
const assert = require('node:assert/strict');
const path = require('node:path');
const {engine,touchOptions} = require('./helpers/ux-browser');
const {createLocalApp} = require('./helpers/local-app');
const button = (el,name) => el.getByRole('button',{name,exact:true});

async function check(browser,app,user,width,height) {
  const ctx = await browser.newContext({viewport:{width,height},reducedMotion:'reduce',...touchOptions(width < 760)});
  await ctx.addCookies([{name:'np_session',value:(await app.cookie(user)).split('=')[1],url:app.origin,httpOnly:true}]);
  const page = await ctx.newPage();
  page.setDefaultTimeout(9000);
  page.on('pageerror',err => app.errors.push(err.message));
  const actor = 'lise', admin = user === 'admin';
  const players = [{playerId:actor,name:'Lise',blocked:[]},{playerId:'sol',name:'Sol',blocked:[]}];
  const draft = {id:'1410000000000000001',guildId:'810000000000000011',channelId:'810000000000000010',
    channelName:'caserne',status:'ready',revision:3,createdAt:new Date().toISOString(),hasLinkedActors:true,
    text:'Lise perd 4 PV. Sol ramasse un casque en fer.',sources:[],
    world:{placeKey:'caserne',name:'Caserne',version:12,stale:false,warnings:['Vérifier la porte.'],facts:[]}};
  const lost = {kind:'hp',playerId:actor,qty:-4};
  const gain = {kind:'gain',playerId:'sol',name:'Casque en fer',qty:1};
  const use = {kind:'consume',playerId:actor,name:'Baume',qty:1};
  const game = {ticket:'aperçu-jeu',canEditWeapon:admin,
    players:players.map(p=>({...p,items:[{name:'Baume',qty:2}],equipped:{weapon:'Arc'}})),
    proposals:[{...lost,origin:'mj'},{...gain,origin:'mj'},{...use,origin:'rp'},
      {playerId:actor,kind:'consume',name:'Potion',qty:2,origin:'mj',warning:'Stock insuffisant.'},
      {playerId:'sol',kind:'unequip',slot:'weapon',origin:'rp'}]};
  const actions = [];
  let broken = true;
  await page.route('**/*',route=>route.request().url().startsWith(app.origin + '/') ? route.continue() : route.abort());
  await page.route('**/.netlify/functions/mj-panel', route=>{
    const body = route.request().postDataJSON();
    const reply = data=>route.fulfill({json:{ok:true,...data}});
    if (body.action === 'list') return reply({configuration:{ai:true,discord:true},drafts:[draft]});
    if (body.action === 'get') return reply({draft});
    if (body.action === 'preview_effects') return reply({
      players,statuses:[{id:'gel',label:'Gel'}],effects:[{playerId:actor,id:'gel',active:true}],
      game:broken ? {...game,ticket:''} : game,world:{ticket:'lieu',unavailable:false,items:[]}
    });
    if (body.action === 'publish') {
      actions.push(body);
      return reply({draft:{...draft,status:'sent',revision:4,error:'Fiche à contrôler.'}});
    }
    throw new Error('Action inattendue '+body.action);
  });
  await page.goto(app.origin+'/#panel-mj');
  const dialog = page.locator('.mj-confirm[open]');
  const verify = button(page,'Vérifier l’envoi');
  const send = button(dialog,'Valider et envoyer sur Discord');
  const section = dialog.locator('.mj-game');
  const rows = section.locator('.mj-game-row');
  const editor = section.locator('form');
  const field = name=>editor.getByRole(['Nom de l’objet','Quantité'].includes(name)?'textbox':'combobox',{name,exact:true});
  const add = button(section,'Ajouter un changement');
  const review = dialog.locator('.mj-fact-check input');
  const checked = n=>rows.nth(n).getByRole('checkbox');
  async function capture(label) {
    const issues = await dialog.locator('.mj-game,.mj-game-row,.mj-game-editor,.mj-game-fields').evaluateAll(nodes=>
      nodes.filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className));
    assert.deepEqual(issues,[],label);
    assert(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    if (process.env.MJ_SCREENSHOT_DIR) {
      await (label==='ajout'?editor:section).evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
      await page.screenshot({path:path.join(process.env.MJ_SCREENSHOT_DIR,'jeu-'+label+'-'+width+'.png'),animations:'disabled'});
    }
  }
  try {
    await verify.click();
    await dialog.getByRole('alert').waitFor();
    assert(await send.isDisabled());
    await button(dialog,'Retour').click();
    broken = false;
    await verify.click();
    await section.waitFor();
    assert.deepEqual(await rows.locator('input').evaluateAll(els=>els.map(e=>e.checked)),[true,true,false,false,false]);
    assert(await checked(3).isDisabled());
    assert.equal(await checked(4).isDisabled(),!admin);
    assert(await send.isDisabled());
    await capture('choix');
    await checked(0).uncheck();
    await checked(2).press('Space');
    await rows.nth(3).getByRole('button').click();
    await review.check();
    assert(await send.isDisabled(),'La correction en cours reste prioritaire');
    await field('Objet du sac').selectOption('Baume');
    await button(editor,'Appliquer la correction').click();
    await editor.getByRole('alert').filter({hasText:'stock disponible'}).waitFor();
    await field('Quantité').fill('1');
    await button(editor,'Appliquer la correction').click();
    assert(await checked(3).isChecked());
    assert(await send.isEnabled());
    await add.press('Enter');
    await field('Changement').selectOption('equip');
    await field('Personnage concerné').selectOption('sol');
    await field('Objet du sac').selectOption('Casque en fer');
    assert.equal(await field('Emplacement').locator('option[value="weapon"]').count(),admin?1:0);
    await field('Emplacement').selectOption('helmet');
    await capture('ajout');
    await button(editor,'Ajouter à la liste').click();
    await add.click();
    await field('Changement').selectOption('xp');
    await field('Quantité').fill('3.5');
    await button(editor,'Ajouter à la liste').click();
    await editor.getByRole('alert').waitFor();
    assert(await send.isDisabled());
    await field('Quantité').fill('15');
    await button(editor,'Ajouter à la liste').click();
    await add.click();
    await field('Nom de l’objet').fill('<img src=x>');
    await button(editor,'Ajouter à la liste').click();
    await editor.getByRole('alert').waitFor();
    await button(editor,'Annuler').click();
    assert.equal(actions.length,0);
    await send.click();
    await page.getByText('Fiche à contrôler.',{exact:true}).waitFor();
    assert.equal(actions.length,1);
    assert.deepEqual(actions[0].game,{ticket:game.ticket,operations:[gain,use,use,
      {playerId:'sol',kind:'equip',slot:'helmet',name:'Casque en fer'},{playerId:actor,kind:'xp',qty:15}]});
    assert.deepEqual(actions[0].effects,[{playerId:actor,id:'gel',active:true}]);
    assert.equal(actions[0].world.reviewed,true);
    assert.equal(actions[0].text,draft.text);
    console.log(user,width,'px · contrôle du sac, des ressources, des droits et des arbitrages');
  } finally { await ctx.close(); }
}

(async()=>{
  const app = await createLocalApp({httpPreview:true});
  const browser = await engine.launch();
  try {
    for (const [user,w,h] of [['mj',1440,960],['admin',390,844],['mj',320,700]]) await check(browser,app,user,w,h);
    assert.deepEqual(app.errors,[]);
  } finally { await browser.close(); await app.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
