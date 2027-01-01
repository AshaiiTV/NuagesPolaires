'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const { engine, touchOptions } = require('./helpers/ux-browser');
const { createLocalApp }=require('./helpers/local-app');

async function shot(page,name){
  if(!process.env.NP_TEST_OUTPUT) return;
  fs.mkdirSync(process.env.NP_TEST_OUTPUT,{recursive:true});
  await page.screenshot({path:path.join(process.env.NP_TEST_OUTPUT,name+'.png'),animations:'disabled'});
}
async function pageFor(browser,app,errors,options={}){
  const {account,desktop}=options;
  const p=await browser.newPage({
    viewport:desktop?{width:1440,height:900}:{width:390,height:844},
    ...touchOptions(!desktop),locale:'fr-FR',reducedMotion:'reduce'
  });
  p.setDefaultTimeout(11000);
  p.on('pageerror',err=>errors.push(err.message));
  await p.route('https://**/*',r=>r.abort());
  if(account)await p.context().addCookies([{
    name:'np_session',value:(await app.cookie(account)).slice('np_session='.length),url:app.origin,httpOnly:true
  }]);
  return p;
}
async function open(p,url=undefined){
  if(url) await p.goto(url,{waitUntil:'domcontentloaded'});
  await p.locator('#db-loader').waitFor({state:'detached'});
}
async function storage(browser,app,errors,mode){
  const p=await pageFor(browser,app,errors);
  await p.addInitScript(flag=>{
    function block(key){
      Object.defineProperty(window,key,{configurable:true,get(){throw new DOMException('Stockage refusé','SecurityError');}});
    }
    if(flag==='refusé'||flag==='désactivé') block('localStorage');
    if(flag==='désactivé') block('sessionStorage');
    if(flag==='plein') Storage.prototype.setItem=()=>{throw new DOMException('Stockage plein','QuotaExceededError');};
  },mode);
  await open(p,app.origin);
  await p.locator('.np-nav-login').tap();
  await p.fill('#login-id','Alice');
  await p.fill('#login-pass','Alice-audit-123!');
  await p.keyboard.press('Enter');
  await p.locator('.au-intro').filter({hasText:'Alice'}).waitFor();
  assert.equal(await p.isVisible('#offline-banner'),false);
  assert.equal(await p.evaluate(()=>window._loginParticlesRaf==null),true);
  await p.close();
  console.log('Connexion manuelle, stockage',mode);
}

async function slowLandscape(browser,app,errors){
  const p=await pageFor(browser,app,errors,{account:'alice'});
  let release,requested=false;
  const gate=new Promise(resolve=>{release=resolve;});
  await p.route(/\/(?:aurore(?:-mobile)?\.(?:jpg|webp)|passage-nord\.svg)(?:\?.*)?$/,async route=>{
    requested=true;
    await gate;
    await route.continue();
  });
  try{
    await open(p,app.origin+'/#evenements');
    await p.locator('#evenements.active').waitFor();
    assert.ok(requested);
    await p.locator('#burger-btn').tap();
    const menu=p.locator('#univers.active');
    await menu.locator('[data-drawer-page=synopsis]:focus').waitFor();
    assert.equal(new URL(p.url()).hash,'#univers');
    assert.equal(await p.getByRole('dialog').count(),0);
    assert.deepEqual(await menu.locator('[data-drawer-page]:visible').evaluateAll(nodes=>nodes.map(el=>el.dataset.drawerPage)),
      ['synopsis','serments','bestiaire','premiers-pas','combat','reglement']);
    await p.keyboard.press('End');
    await menu.locator('[data-drawer-page=reglement]:focus').waitFor();
    await p.keyboard.press('Home');
    await menu.locator('[data-drawer-page=synopsis]:focus').waitFor();
    await p.keyboard.press('Escape');
    await p.locator('#burger-btn:focus').waitFor();
    await p.locator('#evenements.active').waitFor();
    await p.locator('#burger-btn').tap();
    await menu.locator('[data-drawer-page=bestiaire]').and(menu.getByRole('button',{name:/^Bestiaire/})).tap();
    await p.locator('#bestiaire.active').waitFor();
    assert.equal(await p.evaluate(()=>document.readyState),'interactive');
  }finally{release();}
  await p.waitForLoadState('load');
  await p.waitForTimeout(300);
  assert.equal(new URL(p.url()).hash,'#bestiaire');
  assert.equal(await p.isVisible('#bestiaire.active'),true);
  await p.goBack();
  await p.locator('#univers.active [data-drawer-page=bestiaire]:focus').waitFor();
  await p.goBack();
  await p.locator('#evenements.active').waitFor();
  await p.goForward();
  await p.locator('#univers.active').waitFor();
  await p.goForward();
  await p.locator('#bestiaire.active').waitFor();
  await p.close();
  console.log('Menu au clavier, lien direct et changement de rubrique pendant le chargement des images');
}

async function historyCheck(browser,app,errors){
  const p=await pageFor(browser,app,errors,{account:'alice',desktop:true});
  await open(p,app.origin);
  await p.locator('#accueil.active .au-intro').waitFor();
  const length=()=>p.evaluate(()=>history.length);
  const initial=await length();
  for(const id of ['accueil','accueil','evenements','evenements','profil']){
    await p.locator(id==='profil'?'#hdr-profile':'#main-tabs [data-app-tab="'+id+'"]').click();
    await p.locator('#'+id+'.active').waitFor();
  }
  assert.equal(await length(),initial+2);
  await p.goBack();
  await p.locator('#evenements.active').waitFor();
  await p.locator('#hdr-back').click();
  await p.locator('#accueil.active').waitFor();
  assert.equal(await p.isVisible('#hdr-back'),false);
  await p.goForward();
  await p.locator('#evenements.active').waitFor();
  await p.reload();
  await open(p);
  assert.equal(await length(),initial+2);
  await p.locator('#evenements.active').waitFor();
  assert.equal(await p.locator('#evenements > .tab-popup-close').count(),0);
  await p.locator('#hdr-back').click();
  await p.locator('#accueil.active').waitFor();
  assert.equal(await p.isVisible('#hdr-back'),false);
  await p.close();
  console.log('Pas de doublon après double navigation ou rechargement, retour et avance cohérents');
}

async function notifications(browser,app,errors){
  const alice=app.players.find(player=>player.id==='p_alice');
  alice.history=Array.from({length:8},(_,i)=>({
    ts:Date.now()-i*5000,text:'Invitation au phare '+(i+1),by:'Aloïse'
  }));
  const admin=app.players.find(player=>player.id==='p_admin');
  admin.history=structuredClone(alice.history);
  await app.seed('players',app.players);
  const p=await pageFor(browser,app,errors,{account:'alice'});
  await p.setViewportSize({width:667,height:320});
  await open(p,app.origin);
  await p.locator('#main-tabs [data-app-tab=evenements]').tap();
  await p.locator('#evenements.active').waitFor();
  const bell=p.locator('#notif-bell');
  const panel=p.locator('#notif-panel');
  await bell.tap();
  await panel.waitFor();
  assert.equal(new URL(p.url()).hash,'#notifications');
  assert.equal(await p.getByRole('dialog').count(),0);
  assert.equal(await p.locator('#notifications.active h1').innerText(),'Notifications');
  const last=panel.locator('[data-notices]>div').last();
  await last.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  const rect=await last.boundingBox();
  assert.ok(rect.y>=0 && rect.y+rect.height<=(await p.locator('#main-tabs').boundingBox()).y,'La dernière notification reste accessible au-dessus de la barre');
  await shot(p,'notifications-paysage');
  await p.keyboard.press('Escape');
  await p.locator('#notif-bell:focus:not([aria-current])').waitFor();
  assert.equal(await panel.isVisible(),false);
  assert.equal(new URL(p.url()).hash,'#evenements');
  await p.setViewportSize({width:320,height:568});
  await bell.tap();
  assert.equal(await panel.locator('[data-notices] > div').count(),8);
  assert.equal(await panel.locator('[data-own-player-action=notifications], [onclick*="Notif("]').count(),0);
  assert.equal(app.requests.some(r=>r.action==='dismiss_notifications'),false);
  await p.close();

  const staff=await pageFor(browser,app,errors,{account:'admin'});
  await staff.setViewportSize({width:320,height:568});
  await open(staff,app.origin);
  await staff.locator('#notif-bell').tap();
  const items=staff.locator('#notif-panel [data-notice]');
  assert.equal(await items.count(),8);
  let calls=0;
  await staff.route('**/.netlify/functions/db',route=>{
    if(route.request().postDataJSON().action==='dismiss_notifications' && ++calls===1) return route.abort();
    return route.continue();
  });
  const dismiss=items.first();
  const timestamp=await dismiss.getAttribute('data-notice');
  await dismiss.tap();
  await staff.waitForFunction(()=>!document.querySelector('[data-notice]:disabled'));
  assert.equal(await items.count(),8);
  assert.equal(await dismiss.getAttribute('data-notice'),timestamp);
  await dismiss.tap();
  // Le bouton initial peut déjà avoir le focus pendant la reprise réseau.
  await staff.locator('#notif-panel [data-notice="'+timestamp+'"]').waitFor({state:'detached'});
  await staff.locator('#notif-panel [data-notice]:focus').waitFor();
  assert.equal(await items.count(),7);
  assert.equal(calls,2);
  const players=(await app.read('players')).value;
  assert.deepEqual(players.find(player=>player.id===alice.id),alice);
  const stored=players.find(player=>player.id===admin.id);
  assert.equal(stored.history.length,8);
  assert.equal(stored.notifDeleted.length,1);
  await staff.close();
  console.log('Notifications en paysage, Échap sans quitter la rubrique et effacement après coupure');
}

async function returnHome(browser,app,errors){
  const p=await pageFor(browser,app,errors,{account:'alice'});
  // Le nouvel accueil tient sur un grand écran. Utiliser un petit écran
  // pour toujours éprouver le retour après un défilement important.
  await p.setViewportSize({width:320,height:390});
  await open(p,app.origin);
  const tile=p.locator('#accueil [data-au-route=journal]');
  await tile.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  const y=await p.evaluate(()=>window.scrollY);
  assert.ok(y>250);
  await tile.tap();
  await p.locator('#fiche.active #np-sheet-stories:focus').waitFor();
  for(const action of ['bouton','navigateur']){
    if(action==='bouton') await p.locator('#hdr-back').tap();
    else await p.goBack();
    await p.locator('#accueil.active [data-au-route=journal]:focus').waitFor();
    await p.waitForTimeout(300);
    assert.ok(Math.abs((await p.evaluate(()=>window.scrollY))-y)<4);
    if(action==='bouton'){
      await shot(p,'retour-tableau');
      await p.goForward();
      await p.locator('#fiche.active #np-sheet-stories:focus').waitFor();
    }
  }
  await p.close();
  console.log('Retour au même défilement et au raccourci Journal de l’accueil');
}

(async()=>{
  const app=await createLocalApp({httpPreview:true}),browser=await engine.launch(),errors=[];
  try{
    for(const mode of ['refusé','plein','désactivé']) await storage(browser,app,errors,mode);
    await slowLandscape(browser,app,errors);
    await historyCheck(browser,app,errors);
    await returnHome(browser,app,errors);
    await notifications(browser,app,errors);
    assert.deepEqual(errors,[]);
    assert.deepEqual(app.errors,[]);
  }finally{await browser.close();await app.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
