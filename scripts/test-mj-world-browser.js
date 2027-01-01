'use strict';

// Parcours de MJ entièrement local. Les API du panel et les données de campagne sont simulées.
const assert = require('node:assert/strict');
const path = require('node:path');
const {engine} = require('./helpers/ux-browser');
const {createLocalApp} = require('./helpers/local-app');
const {places} = require('../assets/js/atlas-lieux');
const button = (root,name) => root.getByRole('button',{name,exact:true});

async function capture(page, label) {
  const overflows = await page.locator('.mj-world[open],.mw-header,.mw-nav,.mw-layout,.mw-sheet,.mw-filters,.mw-entry,.mw-row,.mw-side,.mw-fields,.mw-form form')
    .evaluateAll(rows => rows.filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className));
  assert.deepEqual(overflows,[],label);
  if (process.env.MJ_SCREENSHOT_DIR) {
    await page.screenshot({path:path.join(process.env.MJ_SCREENSHOT_DIR,'monde-'+label+'-'+page.viewportSize().width+'.png'),animations:'disabled'});
  }
}

function fixture() {
  const now = new Date().toISOString();
  const players = [{id:'iris',name:'Iris'},{id:'soren',name:'Soren'}];
  const base = {placeKey:'taverne',createdAt:now,active:true,day:12,visibility:'visible',
    condition:'',clue:'',playerIds:[],participants:[],important:false};
  const source = {participants:['Iris','Soren'],channelId:'810000000000000017',messageId:'810000000000000018',
    quote:'Je passe la chaîne autour des poignées et je garde la clé.'};
  const events = [
    {...base,id:'a',topic:'Accès au sous-sol',text:'Une chaîne ferme la trappe derrière le comptoir.',important:true,...source},
    {...base,id:'b',topic:'Salle commune',text:'Les réfugiés de la caserne ont installé leurs lits près du feu.',day:11},
    {...base,id:'c',topic:'Second passage',text:'Un boyau rejoint la caserne.',visibility:'clue',
      clue:'Un courant d’air soulève la poussière sous le tapis.',condition:'Examiner le sol près de la cheminée.'},
    {...base,id:'d',placeKey:'caserne',topic:'Poste de garde',text:'La guérite est vide.',day:10}
  ];
  const proposals = [
    {...base,...source,id:'p',kind:'rp',topic:'Accès au sous-sol',text:'La trappe est ouverte. Iris a confié la clé à Soren.',
      important:true,quote:'J’ouvre la trappe et je glisse la clé dans la main de Soren.'},
    {...base,id:'q',kind:'deferred',placeKey:'caserne',topic:'Relève de la garde',
      text:'La patrouille de nuit revient de la forêt.',condition:'Au lever du jour.',day:14,important:true}
  ];
  const calls = [];
  let refuse = false, conflict = false;
  const versions = {taverne:2,caserne:1};
  function result(placeKey) {
    return {ok:true, guildId:'810000000000000011', players, placeKey, version:versions[placeKey] || 0,
      places:places.map(({key}) => ({key,count:events.filter(f=>f.active && f.placeKey===key).length,
        pending:proposals.filter(f=>f.placeKey===key).length})),
      events, facts:events.filter(f=>f.active && f.placeKey===placeKey), proposals};
  }
  async function mock(route) {
    const params = route.request().postDataJSON();
    const {action, placeKey = 'taverne'} = params;
    calls.push(params);
    if (action === 'list') return route.fulfill({json:{ok:true,drafts:[],configuration:{ai:true,discord:true}}});
    const version = versions[placeKey] || 0;
    if (refuse) return route.fulfill({status:403,json:{ok:false,status:403,error:'Accès refusé.'}});
    if (action === 'world') return route.fulfill({json:result(placeKey)});
    if (conflict || params.version !== version) {
      versions[placeKey] = version + 1;
      events.find(f=>f.id==='a').text = 'La chaîne a été remplacée par une barre de fer.';
      conflict = false;
      return route.fulfill({status:409,json:{ok:false,status:409,error:'La scène a changé.'}});
    }
    const id = 'cas-' + calls.length;
    switch (action) {
      case 'world_save':
        if (params.previousId) events.find(f=>f.id===params.previousId).active = false;
        if (params.proposalId) proposals.splice(proposals.findIndex(p=>p.id===params.proposalId),1);
        events.unshift({...base,...params.fact,placeKey,id});
        break;
      case 'world_retire':
        events.find(f=>f.id===params.id).active = false;
        break;
      case 'world_defer':
        proposals.unshift({...base,...params,kind:'deferred',id});
        break;
      case 'world_dismiss':
        proposals.splice(proposals.findIndex(p=>p.id===params.id),1);
        break;
      default: return route.fulfill({status:400,json:{ok:false,error:'Action inattendue.'}});
    }
    versions[placeKey] = version + 1;
    return route.fulfill({json:result(placeKey)});
  }
  return {calls,mock,deny:()=>{refuse = true;},change:()=>{conflict = true;}};
}

async function check(ctx, app, user, width) {
  const page = await ctx.newPage();
  const data = fixture();
  page.setDefaultTimeout(6500);
  page.on('pageerror',err=>app.errors.push(err.message));
  await page.route('**/*',route => route.request().url().startsWith(app.origin+'/') ? route.continue() : route.abort());
  await page.route('**/.netlify/functions/mj-panel',data.mock);
  await page.goto(app.origin+'/#panel-mj');
  const dialog = page.locator('.mj-world[open]');
  const open = button(page,'Mémoire du monde');
  if (user === 'alice') {
    await page.waitForFunction(()=>window.CU && window.npOpenMjWorld);
    assert.equal(await open.isVisible(),false);
    assert.equal(await page.evaluate(() => {
      let requested = false;
      window.npOpenMjWorld({active:()=>true,request:()=>{requested = true;}});
      return requested || !!document.querySelector('.mj-world[open]');
    }),false);
    assert.equal(data.calls.length,0);
    return;
  }
  const action = label => button(dialog,label).click();
  const label = name => dialog.getByLabel(name,{exact:true});
  const visible = text => dialog.getByText(text,{exact:true}).first().waitFor();
  const last = () => data.calls.filter(p=>p.action.startsWith('world_')).at(-1);
  if (width === 1440) {
    // Même pendant la première lecture, Échap ne doit pas refermer tout le panel.
    const url = '**/.netlify/functions/mj-panel';
    let pending;
    const hold = route => {
      if (route.request().postDataJSON().action !== 'world') return route.fallback();
      pending = route;
    };
    await page.route(url,hold);
    await open.click();
    await visible('Lecture du registre…');
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});
    await open.waitFor();
    await page.unroute(url,hold);
    await pending.fallback();
  }
  await open.click();
  await visible('Accès au sous-sol');
  await page.evaluate(()=>document.fonts.ready);
  assert.equal(await dialog.locator('optgroup').count(),4);
  assert.equal(await dialog.locator('option').count(),15);
  assert.equal(await dialog.locator('.mw-side button').count(),15);
  assert(!(await dialog.innerText()).includes('boyau'));
  await capture(page,'registre');
  await dialog.locator('.mw-subnav button').nth(1).click();
  await visible('Second passage');
  await capture(page,'secrets');
  await action('Préparer un indice');
  assert.equal(await label('Rubrique').inputValue(),'');
  assert.equal(await label('Visibilité').inputValue(),'visible');
  assert.match(await label('Fait à retenir').inputValue(),/poussière/);
  assert(!(await dialog.innerText()).includes('boyau'));
  await label('Rubrique').fill('Courant d’air');
  await action('Vérifier');
  assert.equal(last(),undefined);
  await action('Confirmer et enregistrer');
  await visible('Courant d’air');
  assert.equal(last().fact.clue,'');
  assert.equal(last().previousId,undefined);
  assert.equal(last().confirmed,true);

  await action('Ajouter un fait');
  await label('Rubrique').fill('Nom du passeur');
  await label('Fait à retenir').fill('Le passeur se nomme Esten.');
  await label('Visibilité').selectOption('restricted');
  await action('Vérifier');
  await visible('Choisis au moins un personnage.');
  await label('Iris').check();
  await label('Indice facultatif').fill('Une bague gravée.');
  await label('Condition de découverte').fill('Après le passage.');
  await action('Vérifier');
  await visible('Personnages informés · Iris');
  await action('Confirmer et enregistrer');
  await visible('Nom du passeur');
  assert.deepEqual(last().fact.playerIds,['iris']);
  assert.equal(last().fact.condition,'Après le passage.');
  await action('Historique');
  assert.equal(await label('Filtrer par lieu').inputValue(),'taverne');
  assert(!(await dialog.innerText()).includes('boyau'));
  await label('Filtrer par lieu').selectOption('');
  await visible('Poste de garde');
  await label('Rechercher dans le registre').fill('soren');
  assert.equal(await dialog.locator('.mw-entry').count(),1);
  await label('Rechercher dans le registre').fill('');
  await capture(page,'chronologie');
  await label('Filtrer par type').selectOption('private');
  await visible('Nom du passeur');
  assert.equal(await dialog.locator('.mw-entry').count(),2);

  await dialog.locator('.mw-nav button').last().click();
  await visible('Relève de la garde');
  await capture(page,'arbitrage');
  await button(dialog,'Examiner').first().click();
  await visible('Cette rubrique existe déjà. Confirmer remplacera son contenu.');
  await capture(page,'proposition');
  await label('Fait à retenir').fill('La trappe reste ouverte.');
  await action('Vérifier');
  data.change();
  await action('Confirmer et remplacer');
  await button(dialog,'Actualiser').waitFor();
  await capture(page,'conflit');
  await action('Actualiser');
  await visible('La chaîne a été remplacée par une barre de fer.');
  assert.equal(await label('Fait à retenir').inputValue(),'La trappe reste ouverte.');
  await action('Vérifier');
  await action('Confirmer et remplacer');
  await visible('Registre mis à jour.');
  assert.equal(last().previousId,'a');
  assert.equal(last().proposalId,'p');
  assert.equal(last().fact.important,true);
  await action('Écarter');
  await action('Confirmer le rejet');
  await visible('Proposition écartée.');
  assert.equal(last().placeKey,'caserne');
  assert.equal(last().version,1);

  await action('Lieux');
  await visible('Poste de garde');
  await action('Modifier');
  await label('Rubrique').fill('Poste de garde nord');
  await label('Fait à retenir').fill('La guérite est à nouveau occupée.');
  await action('Vérifier');
  await action('Confirmer et remplacer');
  await visible('La guérite est à nouveau occupée.');
  await visible('Poste de garde nord');
  assert.equal(last().previousId,'d');
  await action('Retirer');
  await action('Confirmer le retrait');
  await visible('Aucun fait établi');
  assert.equal(last().action,'world_retire');
  assert.equal(last().confirmed,true);
  if (width > 760) await dialog.locator('.mw-side button').nth(7).click();
  else await label('Choisir un lieu').selectOption('foret-aux-lianes');
  await dialog.locator('.mw-hero h3').getByText('Forêt aux lianes').waitFor();
  await capture(page,'foret');
  await action('Prévoir une suite');
  await label('Rubrique').fill('Le guet');
  await label('Suite envisagée').fill('Deux éclaireurs reviennent.');
  await label('Jour RP').fill('13');
  await action('Vérifier');
  await action('Créer le rappel');
  await visible('Suite ajoutée aux décisions en attente.');
  assert.equal(last().day,13);
  assert.equal(last().placeKey,'foret-aux-lianes');
  assert.equal(last().action,'world_defer');

  data.deny();
  await action('Examiner');
  await visible('Accès au registre refusé. Ferme cette fenêtre et vérifie tes droits MJ.');
  assert.equal(await dialog.locator('article').count(),0);
  await action('Fermer la mémoire du monde');
  await dialog.waitFor({state:'hidden'});
  assert.deepEqual([...new Set(data.calls.map(c=>c.action))].sort(),['list','world','world_defer','world_dismiss','world_retire','world_save']);
}

(async()=>{
  const app = await createLocalApp({httpPreview:engine.name()==='webkit',
    fetchImpl:()=>{ throw new Error('Accès externe interdit dans ce test.'); }});
  let browser;
  try {
    browser = await engine.launch();
    for (const [user,width,height] of [['mj',1440,960],['admin',390,844],['mj',320,700],['alice',390,844]]) {
      const ctx = await browser.newContext({viewport:{width,height},reducedMotion:'reduce',hasTouch:width<760});
      await ctx.addCookies([{name:'np_session',value:(await app.cookie(user)).slice('np_session='.length),url:app.origin,httpOnly:true}]);
      await check(ctx,app,user,width);
      await ctx.close();
      console.log('Registre du monde vérifié à',width,'px ·',user);
    }
    assert.deepEqual(app.errors,[]);
  } finally {
    if (browser) await browser.close();
    await app.close();
  }
})().catch(err=>{ console.error(err); process.exitCode = 1; });
