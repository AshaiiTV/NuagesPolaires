'use strict';

// Scènes fictives exclusivement. La file varie pendant la relecture.
const assert = require('node:assert/strict');
const path = require('node:path');
const {engine} = require('./helpers/ux-browser');
const {createLocalApp} = require('./helpers/local-app');
const button = (view, name) => view.getByRole('button', {name,exact:true});

async function capture(page, label) {
  const overflows = await page.locator('#panel-mj, .mj-layout, .mj-main, .mj-watch, .mj-stage, .mj-item, .mj-sidebar, .mj-confirm[open]')
    .evaluateAll(rows => rows.filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className));
  assert.deepEqual(overflows, [], label);
  if (process.env.MJ_SCREENSHOT_DIR) {
    const name = 'panel-mj-' + label + '-' + page.viewportSize().width + '.png';
    await page.screenshot({path:path.join(process.env.MJ_SCREENSHOT_DIR,name), animations:'disabled'});
  }
}

async function check(ctx, app, width, admin) {
  const page = await ctx.newPage();
  page.on('pageerror',err => app.errors.push(err.message));
  page.setDefaultTimeout(10000);
  const now = new Date().toISOString();
  await page.clock.install({time:new Date(now)});
  const ready = {
    id:'1410000000000000001', guildId:'810000000000000011', channelId:'810000000000000010',
    channelName:'le-passage', status:'ready', revision:3, createdAt:now, hasLinkedActors:true,
    text:'La lanterne vacille. Sur la rive opposée, un second feu lui répond, puis un troisième.\n\nUne voix monte de la brume.\n— Qui vous a donné ce signal ?',
    automatic:{lastAt:now, participants:['Iris','Soren'], messageCount:3,
      reason:'Iris reproduit le signal du passeur. Les voyageurs attendent une réponse de l’autre rive.'},
    sources:[
      {kind:'message',id:'810000000000000021',turn:1,label:'Iris',excerpt:'Je lève la lanterne et j’en couvre la flamme trois fois.'},
      {kind:'message',id:'810000000000000022',turn:1,label:'Iris',excerpt:'Exactement comme le passeur hier soir.'},
      {kind:'message',id:'810000000000000023',turn:2,label:'Soren',excerpt:'Je guette la rive opposée.'},
      {kind:'character',id:'iris',label:'Iris',excerpt:'Mizu · Niveau 4 · 18 PV sur 24'},
      {kind:'character',id:'soren',label:'Soren',excerpt:'Duelliste · Niveau 3 · 16 PV sur 20'}
    ]
  };
  const waiting = {...ready, id:'1410000000000000002', channelName:'la-clairière', status:'waiting',
    text:'',error:'Nils a tendu la main à Élise. Elle peut encore lui répondre.',
    sources:[{kind:'message',id:'810000000000000028',turn:1,label:'Nils',excerpt:'Je tends la main à Élise.'}],
    automatic:{lastAt:now,participants:['Nils','Élise'],messageCount:1}};
  const manual = {...ready, id:'1410000000000000003', channelId:'810000000000000030', channelName:'les-ruines', automatic:undefined, group:['Aël','Sven']};
  const work = {...waiting, id:'1410000000000000004', channelName:'la-jetée', status:'generating', error:null};
  const failed = {...waiting, id:'1410000000000000005', channelName:'les-confins', status:'failed',error:'Préparation interrompue.'};
  const sent = {...ready, id:'1410000000000000009',channelName:'les-dunes',status:'sent',messageId:'1410000000000000010',
    text:'La porte s’ouvre.',instruction:'Consigne privée hors historique.',
    automatic:{...ready.automatic, autonomous:true}};
  const drafts = [waiting,ready,manual,work,failed,sent];
  const tracking = {enabled:true, watched:7,linked:12,errors:0,pending:2,lastSync:now};
  const actions = [];
  const gets = [];
  await page.route('**/*',route => route.request().url().startsWith(app.origin + '/') ? route.continue() : route.abort());
  await page.route('**/.netlify/functions/mj-panel', route => {
    const params = route.request().postDataJSON();
    actions.push(params.action);
    // The scene watcher also works without the optional /mj command credentials.
    if (params.action === 'list') return route.fulfill({json:{ok:true,drafts,configuration:{ai:true,discord:width > 760,tracking}}});
    if (params.action === 'autonomy') {
      assert(admin);
      assert.deepEqual(params, {action:'autonomy',enabled:tracking.autonomous!==true});
      tracking.autonomous = params.enabled;
      return route.fulfill({json:{ok:true,enabled:tracking.autonomous}});
    }
    if (params.action === 'dossier') return route.fulfill({json:{ok:true,autonomous:tracking.autonomous,
      admin,configured:true,ai:true,characters:[{name:'Iris',id:'iris'}],playerId:'iris',channels:[],entries:[]}});
    if (params.action === 'preview_effects') {
      assert.deepEqual(params, {action:'preview_effects',id:ready.id,revision:ready.revision,text:edited});
      return route.fulfill({json:{ok:true,effects:[],statuses:[{id:'gel',label:'Gel'}],
        players:[{playerId:'iris',name:'Iris',blocked:[]},{playerId:'soren',name:'Soren',blocked:[]}]}});
    }
    assert.equal(params.action,'get');
    gets.push(params.id);
    return route.fulfill({json:{ok:true,draft:drafts.find(row => row.id === params.id)}});
  });
  await page.goto(app.origin + '/#panel-mj');
  const main = page.locator('.mj-main');
  const editor = page.getByLabel('Réponse du MJ');
  const search = page.getByRole('searchbox',{name:'Salon ou personnage'});
  const watch = page.locator('.mj-watch');
  const filters = page.locator('.mj-stage-filters');
  const verify = button(main,'Vérifier l’envoi');
  await main.getByText(ready.automatic.reason).waitFor();
  await page.evaluate(() => document.fonts.ready);
  await capture(page,'scenes');
  if (width === 390) {
    await main.locator('h2').evaluate(el => el.scrollIntoView({block:'start'}));
    await capture(page,'lecture');
  }
  await watch.locator('summary').press('Enter');
  await watch.getByText(/Dernière lecture/).waitFor();
  await watch.getByText(/8 secondes de calme/).waitFor();
  await watch.getByText(/Validation manuelle en campagne/).waitFor();
  const enable = button(watch,'Activer le MJ autonome');
  const disable = button(watch,'Suspendre les réponses de NP');
  if (!admin) assert.equal(await enable.count(),0);
  await watch.locator('summary').press('Enter');
  await button(page,'Historique').click();
  await page.locator('.mj-item').filter({hasText:'MJ autonome'}).click();
  await main.getByText('MJ autonome',{exact:true}).waitFor();
  await page.getByRole('button',{name:/À traiter \(/}).click();
  await filters.locator('[data-stage=wait]').press('Enter');
  await main.getByText(waiting.error).waitFor();
  assert.equal(await main.locator('textarea').count(),0);
  assert.equal(await page.locator('.mj-item').count(),1);
  await capture(page,'suspens');
  await filters.locator('[data-stage=issue]').press('Enter');
  await button(main,'Relancer la préparation').waitFor();
  await filters.locator('[data-stage=review]').press('Enter');
  await editor.waitFor();
  await page.locator('.mj-item').filter({hasText:'Commande /mj'}).waitFor();
  await search.fill('Soren');
  assert.equal(await page.locator('.mj-item').count(),1);
  await search.fill('');
  // Even when no draft is generating, the next RP must appear promptly.
  Object.assign(work,{status:'waiting', revision:work.revision + 1});
  // An untouched draft can be replaced without jumping to the history tab.
  drafts.splice(drafts.indexOf(ready),1,{...ready, status:'archived', revision:ready.revision + 1});
  Object.assign(ready,{id:'1410000000000000007',revision:1,text:'Un troisième signal apparaît près du ponton.'});
  drafts.push(ready);
  await page.clock.fastForward(6000);
  await page.waitForFunction(text => document.querySelector('#mj-response')?.value === text,ready.text);
  assert.equal(await page.locator('.mj-item[aria-pressed=true]').getAttribute('data-id'),ready.id);
  assert.equal(await button(page,'Historique').getAttribute('aria-pressed'),'false');
  const edited = 'Une voix vient de l’autre rive.';
  await editor.fill(edited);
  drafts.unshift({...ready,id:'1410000000000000006',channelId:'810000000000000060',channelName:'les-arches',automatic:{...ready.automatic,participants:['Nora']}});
  await page.clock.fastForward(6000);
  await page.locator('.mj-item').filter({hasText:'les-arches'}).waitFor();
  assert.equal(await editor.inputValue(),edited);
  assert.equal(await main.locator('h2').innerText(),'#le-passage');
  const visibility = hidden => page.evaluate(value => {
    // Restore the native getter on resume so a real navigation can hide
    // the outgoing document and stop the Discord and Atlas polling loops.
    if(value) Object.defineProperty(document,'hidden',{configurable:true,value});
    else delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  },hidden);
  await visibility(true);
  const paused = actions.length;
  await page.clock.fastForward(35000);
  assert.equal(actions.length,paused);
  tracking.pending = 3;
  await visibility(false);
  await watch.getByText(/3 à analyser/).waitFor({timeout:3000});
  assert.equal(await editor.inputValue(),edited);
  await watch.locator('summary').press('Enter');
  const refused={...ready,id:'1410000000000000027',channelName:'les-bancs',error:'Discord a refusé le message.'};
  drafts.push(refused);
  if (admin) {
    page.once('dialog',async dialog => {
      assert.match(dialog.message(), /nouvelles scènes.*salons suivis/);
      assert.match(dialog.message(), /Discord.*sans relecture/);
      assert.match(dialog.message(), /anciens brouillons/);
      await dialog.dismiss();
    });
    await enable.click();
    assert(!actions.includes('autonomy'));
    page.once('dialog',dialog => dialog.accept());
    await enable.click();
    await disable.waitFor();
    assert.equal(tracking.autonomous,true);
  } else {
    tracking.autonomous = true;
    await page.clock.fastForward(6000);
    assert.equal(await disable.count(),0);
  }
  await watch.getByText(/MJ autonome activé/).waitFor();
  await watch.locator('summary').getByText(/MJ autonome/).waitFor();
  await page.getByRole('heading',{name:'Suivi NP',exact:true}).waitFor();
  await main.getByText(sent.text,{exact:true}).waitFor();
  assert.equal(await main.getByRole('link',{name:'Voir la réponse sur Discord'}).getAttribute('href'),
    'https://discord.com/channels/'+[sent.guildId,sent.channelId,sent.messageId].join('/'));
  const root=page.locator('#p-mj-panel');
  async function checkLog() {
    assert.equal(await root.locator('textarea').count(),0);
    assert(!await filters.isVisible());
    assert.equal(await root.getByRole('button',{name:/À traiter|À relire|Essayer une scène|Archiver|Vérifier l’envoi|Relancer|Mémoire|Registre des PNJ|Enregistrer \/mj/}).count(),0);
    assert.equal(await root.getByRole('link',{name:'NP · Annonces'}).count(),Number(admin));
    assert.doesNotMatch(await root.innerText(),/Consigne privée|Repère du Veilleur|relire le brouillon|a tendu la main|Qui vous a donné|En attente de validation/);
  }
  await checkLog();
  await button(page,'Incidents (2)').click();
  await root.locator('button[data-id="'+failed.id+'"]').click();
  await main.getByText(failed.error).waitFor();
  await root.locator('button[data-id="'+refused.id+'"]').click();
  await main.getByText(refused.error).waitFor();
  await main.getByText('Envoi refusé').waitFor();
  await checkLog();
  drafts.splice(drafts.indexOf(refused),1);
  await button(page,'Historique').click();
  await main.getByText(sent.text).waitFor();
  await button(page,'Suivi Discord').click();
  const settings=page.getByRole('region',{name:'Dossiers des personnages'});
  await settings.getByRole('heading',{name:'Suivi Discord'}).waitFor();
  assert.equal(await button(settings,'Souvenirs validés').count(),0);
  await button(settings,'Retour').click();
  await settings.waitFor({state:'hidden'});
  await capture(page,'autonomie');
  if (admin) {
    page.once('dialog',async dialog=>{
      assert.match(dialog.message(),/mode manuel/);
      assert.match(dialog.message(),/continuera à lire les salons suivis et à relever les blessures/);
      await dialog.dismiss();
    });
    await disable.click();
    assert.equal(tracking.autonomous,true);
    page.once('dialog',dialog=>dialog.accept());
    await disable.click();
    await enable.waitFor();
    assert.equal(tracking.autonomous,false);
    assert.equal(actions.filter(a=>a==='autonomy').length,2);
  } else {
    tracking.autonomous = false;
    await page.clock.fastForward(6000);
  }
  await watch.getByText(/Validation manuelle en campagne/).waitFor();
  await watch.locator('summary').press('Enter');
  assert.equal(await editor.inputValue(),edited);
  await verify.click();
  const dialog = page.getByRole('dialog');
  await dialog.getByText('Iris et Soren',{exact:true}).waitFor();
  assert.equal(await dialog.locator('.mj-preview').innerText(),edited);
  assert(!((await dialog.innerText()).includes(ready.automatic.reason)));
  await dialog.getByText('Aucun changement prévu').waitFor();
  await button(dialog,'Valider et envoyer sur Discord').waitFor();
  await capture(page,'confirmation');
  ready.outdated = true;
  await page.clock.fastForward(6000);
  await dialog.waitFor({state:'hidden'});
  await page.getByText(/La scène a évolué/).waitFor();
  assert.equal(await editor.inputValue(),edited);
  assert(await verify.isHidden());
  await page.evaluate(() => {
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text => {window.copied = text;}}});
  });
  const copy = button(main,'Copier mon texte');
  await copy.click();
  await main.getByText('Texte copié',{exact:true}).waitFor();
  assert.equal(await page.evaluate(() => window.copied),edited);
  await page.evaluate(() => Object.defineProperty(navigator,'clipboard',{value:undefined}));
  await copy.click();
  await main.getByText(/Texte sélectionné/).waitFor();
  assert.equal(await editor.evaluate(el => el.value.slice(el.selectionStart,el.selectionEnd)),edited);
  if (width === 390) {
    await page.setViewportSize({width:320,height:730});
    await main.locator('.mj-recovery').evaluate(el => el.scrollIntoView({block:'center'}));
    await capture(page,'conflit');
  }
  tracking.errors = 1;
  await page.clock.fastForward(6000);
  await watch.getByText('Lecture à vérifier').waitFor();
  Object.assign(tracking, {errors:0,linked:0,enabled:false});
  await page.clock.fastForward(6000);
  await watch.getByText('Veille en pause').waitFor();
  await watch.getByText('Aucun personnage lié').waitFor();
  assert.equal(await editor.inputValue(),edited);
  assert.deepEqual([...new Set(actions)],admin ? ['list','get','autonomy','dossier','preview_effects'] : ['list','get','dossier','preview_effects']);
  // An old link and a mode switch must never expose an unpublished draft.
  page.on('dialog',dialog=>dialog.accept());
  Object.assign(tracking,{enabled:true,linked:1,autonomous:true});
  gets.length=0;
  // Let the last local poll finish before tearing down the document in WebKit.
  await page.waitForLoadState('networkidle');
  await page.goto(app.origin+'/?brouillon='+ready.id+'#panel-mj');
  await main.getByText(sent.text).waitFor();
  assert(!gets.includes(ready.id));
  await checkLog();
  await capture(page,'journal');
  drafts.splice(0,drafts.length,waiting,ready,manual);
  await page.clock.fastForward(6000);
  await root.getByRole('heading',{name:'Aucune réponse publiée'}).waitFor();
  await checkLog();
  await capture(page,'journal-vide');
  await page.waitForLoadState('networkidle');
}

(async () => {
  const app = await createLocalApp({httpPreview:engine.name() === 'webkit'});
  let browser;
  try {
    browser = await engine.launch();
    for (const [user,width,height] of [['mj',1440,960],['admin',390,844],['admin',1440,960],['mj',390,844]]) {
      const ctx = await browser.newContext({viewport:{width,height},reducedMotion:'reduce',hasTouch:width < 760});
      await ctx.addCookies([{name:'np_session',value:(await app.cookie(user)).slice('np_session='.length),url:app.origin,httpOnly:true}]);
      await check(ctx,app,width,user==='admin');
      await ctx.close();
      console.log('Pilotage de la veille vérifié pour',user,'à',width,'px');
    }
    assert.deepEqual(app.errors,[]);
  } finally {
    if (browser) await browser.close();
    await app.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
