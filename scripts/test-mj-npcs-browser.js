'use strict';

// Répertoire privé, données entièrement fictives et réseau extérieur interdit.
const assert = require('node:assert/strict');
const path = require('node:path');
const {engine} = require('./helpers/ux-browser');
const {createLocalApp} = require('./helpers/local-app');
const button = (root,name)=>root.getByRole('button',{name,exact:typeof name==='string'});

async function capture(page,label) {
  const selector = '.mj-npcs[open],.npc-layout,.npc-side,.npc-hero,.npc-tabs,.npc-badges,.mw-header,.mw-nav,.mw-form form,.mw-sheet,.mw-entry,.mw-row,.mw-fields,.npc-filters';
  const overflow = await page.locator(selector).evaluateAll(els=>els.filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className));
  assert.deepEqual(overflow,[],label);
  if (process.env.MJ_SCREENSHOT_DIR) {
    const file = 'pnj-'+label+'-'+page.viewportSize().width+'.png';
    await page.screenshot({path:path.join(process.env.MJ_SCREENSHOT_DIR,file),animations:'disabled'});
  }
}

function fixture() {
  const players = [{id:'kael',name:'Kaël'},{id:'nils',name:'Nils'}];
  const base = {role:'',rank:'secondary',placeKey:'caserne',life:'alive',appearance:'',voice:'',traits:'',goal:'',
    secret:'',hint:'',locked:false,revision:1,relations:[],memories:[]};
  const npcs = [
    {...base,id:'a',name:'Mérén',role:'Marchand itinérant',rank:'major',portrait:'merchant',placeKey:'taverne',
      appearance:'Un manteau de laine, rapiécé aux coudes. Une bague de cuivre au pouce.',
      goal:'Retrouver sa caravane avant la tombée de la nuit.',
      traits:'Prudent et calculateur. Il vérifie toujours les issues avant de s’asseoir.',
      voice:'Il répond par une question et fait rouler une pièce entre ses doigts lorsqu’il hésite.',
      secret:'Il a vendu une fausse relique à Nils.', hint:'La cire du sceau a deux teintes.',
      relations:[{id:'r',targetId:'kael',stance:'Reconnaissant',reason:'Kaël l’a tiré des décombres de la mairie.'},
        {id:'s',targetId:'nils',stance:'Hostile',reason:'Nils l’a confronté au sujet de la vente.'}],
      memories:[{id:'m',playerId:'kael',kind:'promise',text:'Il doit une faveur à Kaël.',shared:true}]},
    {...base,id:'b',name:'Lise',role:'Archiviste',portrait:'scholar'},
    {...base,id:'c',name:'Jo',role:'Huissier',portrait:'guard'},
    {...base,id:'d',name:'Soren',role:'Pisteur',portrait:'scout',placeKey:'foret-centrale'},
    {...base,id:'e',name:'Iris',role:'Herboriste',portrait:'healer',placeKey:'arbre-geant'}
  ];
  const source = {npcId:'a',name:'Mérén',placeKey:'taverne',createdAt:'2026-12-02T13:00:00Z',
    channelId:'810000000000000016',messageId:'810000000000000017',quote:'Je te montrerai le registre à la fermeture.'};
  const events = [{...source,id:'evt',kind:'promise',summary:'Promesse de montrer le registre à Kaël.',day:18}];
  const proposals = [{...source,id:'p',kind:'promise',text:'Montrer le registre à Kaël.',playerId:'kael',important:true},
    {...source,id:'q',kind:'create',npcId:null,name:'Aden',text:'Il tient un relais au bord des ruines.',
      quote:'Aden donne la clef du relais à Kaël.',value:'Aubergiste',important:true}];
  const calls = [];
  let refuse = false,conflict = false;
  async function mock(route) {
    const params = route.request().postDataJSON();
    const {action,npc} = params;
    calls.push(params);
    const success = data=>route.fulfill({json:{ok:true,...data}});
    if (action==='list') return success({drafts:[],configuration:{ai:true,discord:false,npcPending:proposals.length}});
    if (refuse) return route.fulfill({status:403,json:{ok:false,status:403,error:'Accès refusé.'}});
    const register = {guildId:'810000000000000011',players,npcs,events,proposals};
    if (action==='npcs') return success(register);
    assert.equal(params.confirmed,true);
    if (action==='npc_dismiss') proposals.splice(proposals.findIndex(p=>p.id===params.id),1);
    else if (action==='npc_save') {
      if (conflict) {
        conflict = false;
        npcs[0].revision++;
        npcs[0].role = 'Marchand de passage';
        return route.fulfill({status:409,json:{ok:false,status:409,error:'La fiche a changé.'}});
      }
      if (params.proposalId) proposals.splice(proposals.findIndex(p=>p.id===params.proposalId),1);
      const old = npcs.find(n=>n.id===npc.id);
      if (old) assert.equal(npc.revision,old.revision);
      const next = structuredClone(npc);
      for (const r of [...next.memories,...next.relations]) if (!r.id) r.id = 'r-'+calls.length;
      next.revision = (old?.revision || 0)+1;
      next.id ||= 'id-'+calls.length;
      if (old) Object.assign(old,next);
      else npcs.push(next);
      register.savedId = next.id;
    } else throw Error('Action inattendue '+action);
    return success(register);
  }
  return {calls,mock,deny:()=>{refuse=true;},change:()=>{conflict=true;},
    empty:()=>{npcs.length=proposals.length=events.length=0;}};
}

async function check(ctx,app,user,width) {
  const page = await ctx.newPage();
  const data = fixture();
  page.setDefaultTimeout(7500);
  page.on('pageerror',err=>app.errors.push(err.message));
  await page.route('**/*',route=>route.request().url().startsWith(app.origin+'/')?route.continue():route.abort());
  await page.route('**/.netlify/functions/mj-panel',data.mock);
  await page.goto(app.origin+'/#panel-mj');
  const dialog = page.locator('.mj-npcs[open]');
  const open = button(page,'Registre des PNJ');
  if (user==='alice') {
    await page.waitForFunction(()=>window.CU && window.npOpenMjNpcs);
    assert.equal(await open.isVisible(),false);
    assert.equal(await page.evaluate(()=>{
      let requested = false;
      window.npOpenMjNpcs({active:()=>true,request:()=>{requested=true;}});
      return requested || !!document.querySelector('.mj-npcs[open]');
    }),false);
    assert.equal(data.calls.length,0);
    return;
  }
  const action = label=>button(dialog,label).click();
  const control = label=>dialog.getByLabel(label,{exact:true});
  const visible = text=>dialog.getByText(text,{exact:true}).first().waitFor();
  const last = ()=>data.calls.filter(p=>p.action.startsWith('npc_')).at(-1);
  const review = ()=>action('Vérifier');
  const save = ()=>action('Confirmer et enregistrer');
  await open.click();
  await visible('Retrouver sa caravane avant la tombée de la nuit.');
  await page.evaluate(()=>document.fonts.ready);
  assert((await button(dialog,'Créer un PNJ').boundingBox()).height < 70);
  assert(await dialog.locator('.npc-tabs button').evaluateAll(els=>els.every(el=>el.clientHeight<50)));
  assert(!(await dialog.innerText()).includes('fausse relique'));
  await capture(page,'registre');
  if (width>=760) {
    await control('Chercher un PNJ').fill('archiviste');
    await visible('Archiviste · Secondaire · En vie');
    await control('Chercher un PNJ').fill('');
    await action('Mérén · Taverne');
  } else {
    await control('Choisir un PNJ').selectOption('b');
    await visible('Archiviste · Secondaire · En vie');
    await control('Choisir un PNJ').selectOption('a');
  }

  await action(/^Relations/);
  await visible('Kaël');
  await capture(page,'relations');
  await action('Ajouter une relation');
  await control('Personnage').selectOption('b');
  await control('Attitude').fill('Respect et crainte');
  await control('Origine du lien').fill('Il lui doit de l’argent.');
  await review();
  assert.equal(last(),undefined);
  await save();
  await visible('Fiche enregistrée.');
  assert.equal(last().npc.relations[2].targetId,'b');
  await dialog.locator('article').filter({hasText:'Lise'}).getByRole('button',{name:'Retirer'}).click();
  await action('Confirmer le retrait');
  await visible('Entrée retirée.');
  assert.equal(last().npc.relations.length,2);

  await action(/^Souvenirs/);
  await visible('En tête-à-tête avec Kaël');
  await action('Ajouter un souvenir');
  await control('Nature').selectOption('reported');
  await control('Souvenir').fill('Il a entendu dire que la route est coupée.');
  await capture(page,'souvenir');
  await review();
  await save();
  await visible('Fiche enregistrée.');
  assert.equal(last().npc.memories[1].shared,false);
  assert.equal(last().npc.memories[1].kind,'reported');
  assert.equal(last().npc.memories[0].id,'m');
  await action('Secrets');
  await visible('Il a vendu une fausse relique à Nils.');
  await action('Modifier les secrets');
  await control('Indice autorisé').fill('La cire s’effrite.');
  await review();
  await save();
  await visible('La cire s’effrite.');
  assert.equal(last().npc.secret,'Il a vendu une fausse relique à Nils.');

  await action('Portrait');
  await action('Modifier la fiche');
  await capture(page,'edition');
  await control('Verrouiller la fiche').check();
  await control('Voix et gestes').fill('Il referme son registre entre deux répliques.');
  await review();
  data.change();
  await save();
  await action('Actualiser');
  await visible('Le registre a changé. Vérifie les éléments actualisés avant de confirmer.');
  assert.equal(await control('Rôle').inputValue(),'Marchand de passage');
  assert.equal(await control('Voix et gestes').inputValue(),'Il referme son registre entre deux répliques.');
  await review();
  await save();
  await visible('Fiche enregistrée.');
  assert.equal(last().npc.locked,true);
  assert.equal(last().npc.role,'Marchand de passage');
  await action('Historique');
  await visible('Promesse de montrer le registre à Kaël.');
  await dialog.locator('summary').click();
  const url = await dialog.getByRole('link').getAttribute('href');
  assert(url.endsWith('/810000000000000016/810000000000000017'));
  await capture(page,'chronologie');

  await action(/^À arbitrer/);
  await capture(page,'arbitrage');
  await dialog.locator('article').filter({hasText:'Montrer le registre'}).getByRole('button',{name:'Écarter'}).click();
  await action('Confirmer le rejet');
  await visible('Proposition écartée.');
  assert.equal(last().id,'p');
  await action('Examiner');
  await capture(page,'proposition');
  assert.equal(await control('Nom').inputValue(),'Aden');
  await review();
  await action('Confirmer la création');
  await visible('PNJ créé.');
  assert.equal(last().npc.memories[0].shared,false);
  assert.equal(last().proposalId,'q');
  await action('Créer un PNJ');
  await control('Nom').fill('Eolia');
  await control('Lieu').selectOption('arbre-geant');
  await control('État').selectOption('missing');
  await control('Éclaireur').check();
  await review();
  await action('Confirmer la création');
  await visible('PNJ créé.');
  await visible('Ce PNJ ne peut plus intervenir dans les scènes.');
  assert.equal(last().npc.portrait,'scout');
  assert.equal(last().npc.placeKey,'arbre-geant');

  if (width===1440) {
    await action('Fermer le registre des PNJ');
    await dialog.waitFor({state:'hidden'});
    data.empty();
    await open.click();
    await visible('Première rencontre');
    await action('Créer un PNJ');
    await control('Nom').fill('Éolia');
    await control('Lieu').selectOption('caserne');
    await review();
    await action('Confirmer la création');
    await visible('PNJ créé.');
  }
  data.deny();
  await action('Modifier la fiche');
  await control('Nom').fill('Éoline');
  await review();
  await save();
  await visible('Accès au registre refusé. Vérifie tes droits MJ.');
  assert.equal(await dialog.locator('form,article,.npc-facts').count(),0);
  await action('Fermer le registre des PNJ');
  await dialog.waitFor({state:'hidden'});
  assert.deepEqual([...new Set(data.calls.map(c=>c.action))].sort(),['list','npc_dismiss','npc_save','npcs']);
}

(async()=>{
  const app = await createLocalApp({httpPreview:engine.name()==='webkit',
    fetchImpl:()=>{throw Error('Réseau interdit dans ce test.');}});
  let browser;
  try {
    browser = await engine.launch();
    for (const [user,width,height] of [['mj',1440,960],['admin',390,844],['mj',320,700],['alice',390,844]]) {
      const ctx = await browser.newContext({viewport:{width,height},reducedMotion:'reduce',hasTouch:width<760});
      await ctx.addCookies([{name:'np_session',value:(await app.cookie(user)).slice('np_session='.length),url:app.origin,httpOnly:true}]);
      await check(ctx,app,user,width);
      await ctx.close();
      console.log('Registre PNJ vérifié à',width,'px ·',user);
    }
    assert.deepEqual(app.errors,[]);
  } finally {
    await browser?.close();
    await app.close();
  }
})().catch(err=>{console.error(err);process.exitCode=1;});
