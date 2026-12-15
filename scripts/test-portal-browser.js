'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const { engine, touchOptions } = require('./helpers/ux-browser');
const { createLocalApp }=require('./helpers/local-app');

async function portal(browser,app,errors,width=390,height=844){
  const p=await browser.newPage({viewport:{width,height},...touchOptions(),locale:'fr-FR'});
  p.setDefaultTimeout(10000);
  p.on('pageerror',err=>errors.push(err.stack));
  await p.route('https://**/*',r=>r.abort());
  await p.goto(app.origin,{waitUntil:'commit'});
  return p;
}
async function delayMain(browser,app,errors,action){
  let release;
  const gate=new Promise(resolve=>{release=resolve;});
  const p=await browser.newPage({viewport:{width:390,height:844},...touchOptions()});
  p.on('pageerror',err=>errors.push(err.stack));
  p.setDefaultTimeout(10000);
  await p.route('https://**/*',r=>r.abort());
  await p.route('**/assets/js/main.js',async r=>{await gate;await r.continue();});
  const count=()=>app.requests.filter(r=>r.action==='login').length;
  const before=count();
  await p.goto(app.origin,{waitUntil:'commit'});
  try{
    if(action==='guide'){
      await p.locator('.np-start-card').tap();
      await p.locator('#s-first-steps.active .np-steps-list').waitFor();
      await p.getByRole('button',{name:'Lire le règlement HRP'}).tap();
      await p.locator('#s-hrp.active #hrp-content .rsec').first().waitFor();
      assert.equal(await p.locator('#hrp-section option').count(),8);
      await p.selectOption('#hrp-section','4');
    }else{
      await p.locator('.np-nav-login').tap();
      await p.locator('#login-id').fill('Alice');
      await p.locator('#login-pass').fill('Alice-audit-123!');
      await p.locator('#login-submit').tap();
      await p.locator('#login-form[aria-busy=true]').waitFor();
      if(action==='annuler')await p.locator('#login-form .btn-out').tap();
    }
    assert.equal(await p.evaluate(()=>typeof window.loginUnified),'undefined');
    assert.equal(count(),before);
  }finally{release();}
  await p.waitForLoadState('domcontentloaded');
  if(action==='guide'){
    await p.waitForTimeout(600);
    assert.ok(await p.isVisible('#s-hrp.active'));
    assert.equal(await p.locator('#hrp-section').inputValue(),'4');
    await p.goBack();
    await p.locator('#s-first-steps.active').waitFor();
  }else if(action==='annuler'){
    await p.locator('#s-home.active').waitFor();
    assert.equal(await p.locator('#login-pass').inputValue(),'');
    assert.equal(count(),before);
  }else{
    await p.locator('.au-intro').filter({hasText:'Alice'}).waitFor();
    assert.equal(count(),before+1);
  }
  await p.close();
}
async function activeSession(browser,app,errors,action){
  const p=await browser.newPage({viewport:{width:390,height:844},...touchOptions(),reducedMotion:'reduce'});
  p.setDefaultTimeout(11000);
  p.on('pageerror',err=>errors.push(err.stack));
  await p.context().addCookies([{
    name:'np_session',value:(await app.cookie('alice')).slice('np_session='.length),url:app.origin,httpOnly:true
  }]);
  let release;
  const gate=new Promise(resolve=>{release=resolve;});
  await p.route('https://**/*',r=>r.abort());
  await p.route('**/assets/js/main.js',async r=>{await gate;await r.continue();});
  await p.goto(app.origin,{waitUntil:'commit'});
  let before;
  try{
    if(action==='lecture'){
      await p.locator('.np-hero-actions .np-action-primary').tap();
      await p.selectOption('#hrp-section','3');
    }else{
      await p.locator('.np-nav-login').tap();
      if(action==='saisie'){
        await p.fill('#login-id','Maitre');
        await p.fill('#login-pass','saisie fictive');
        before=await p.locator('#login-pass').boundingBox();
      }
      if(action==='aide')await p.locator('#login-help').tap();
    }
  }finally{release();}
  await p.waitForLoadState('load');
  await p.waitForTimeout(600);
  if(action==='connexion'){
    await p.locator('.au-intro').filter({hasText:'Alice'}).waitFor();
  }else{
    assert.equal(await p.isVisible('#s-app.active'),false);
    if(action==='lecture'){
      assert.equal(await p.isVisible('#s-hrp.active'),true);
      assert.equal(await p.inputValue('#hrp-section'),'3');
    }else if(action==='aide'){
      assert.equal(await p.isVisible('#np-access-help[open]'),true);
      assert.equal(await p.isVisible('#s-login.active'),true);
    }else{
      const after=await p.locator('#login-pass').boundingBox();
      assert.ok(Math.abs(before.x-after.x)<2 && Math.abs(before.width-after.width)<2,'Géométrie du champ stable');
      assert.equal(await p.inputValue('#login-pass'),'saisie fictive');
      assert.equal(await p.inputValue('#login-id'),'Maitre');
    }
  }
  await p.close();
}

async function delayedServer(browser,app,errors,action){
  const p=await browser.newPage({viewport:{width:390,height:844},...touchOptions(),reducedMotion:'reduce'});
  p.setDefaultTimeout(10000);
  p.on('pageerror',err=>errors.push(err.stack));
  await p.context().addCookies([{
    name:'np_session',value:(await app.cookie('alice')).slice('np_session='.length),url:app.origin,httpOnly:true
  }]);
  await p.route('https://**/*',r=>r.abort());
  let release;
  const gate=new Promise(done=>{release=done;});
  const targets=r=>r.url().includes('/.netlify/functions/') && r.postDataJSON()?.action===action;
  await p.route('**/.netlify/functions/*',async r=>{
    if(targets(r.request()))await gate;
    await r.continue();
  });
  const waiting=p.waitForRequest(targets);
  await p.goto(app.origin);
  await waiting;
  const response=p.waitForResponse(r=>targets(r.request()));
  try{
    await p.locator('#db-loader').waitFor({state:'detached',timeout:3800});
    assert.equal(await p.locator('#s-home').evaluate(el=>el.inert),false);
    if(action==='get_public_bundle'){
      await p.locator('.np-public-nav button[data-public-section=np-univers]').tap();
      await p.waitForFunction(()=>window.scrollY>100);
    }else if(action==='verify'){
      await p.locator('.np-hero-actions .np-action-primary').tap();
      await p.selectOption('#hrp-section','3');
    }
  }finally{
    release();
    await response;
  }
  if(action==='session_bundle'){
    await p.locator('.au-intro').filter({hasText:'Alice'}).waitFor();
  }else{
    await p.waitForTimeout(600);
    assert.equal(await p.isVisible('#s-app.active'),false);
    if(action==='verify'){
      assert.equal(await p.isVisible('#s-hrp.active'),true);
      assert.equal(await p.inputValue('#hrp-section'),'3');
      await p.locator('.hrp-actions .btn-out').tap();
    }else{
      assert.equal(await p.isVisible('#s-home.active'),true);
      assert.ok(await p.evaluate(()=>window.scrollY>100));
    }
    // L'ouverture explicite de l'espace joueur permet de retrouver son compte.
    await p.locator('.np-nav-login').tap();
    await p.locator('.au-intro').filter({hasText:'Alice'}).waitFor();
  }
  await p.close();
}

async function historyCheck(browser,app,errors,width,height){
  const p=await portal(browser,app,errors,width,height);
  await p.waitForLoadState('domcontentloaded');
  await p.locator('#db-loader').waitFor({state:'detached'});
  await p.locator('.np-nav-login').tap();
  await p.locator('#login-id:focus').waitFor();
  await p.fill('#login-pass','saisie temporaire');
  await p.goBack();
  await p.locator('#s-home.active').waitFor();
  assert.equal(await p.inputValue('#login-pass'),'');
  await p.goForward();
  await p.locator('#s-login.active').waitFor();
  await p.keyboard.press('Escape');
  await p.locator('#s-home.active').waitFor();
  await p.locator('.np-hero-actions .np-action-primary').tap();
  await p.locator('#s-hrp.active').waitFor();
  await p.waitForTimeout(350);
  await p.selectOption('#hrp-section','3');
  await p.waitForTimeout(180);
  const position=await p.locator('#hrp-content').evaluate(el=>el.scrollTop);
  assert.ok(position>0);
  const r=await p.locator('#hrp-content').boundingBox();
  assert.ok(r.y>=0&&r.y+r.height<=height,'Lecture dans la fenêtre');
  const submit=await p.locator('.hrp-actions .btn').boundingBox();
  assert.ok(submit.y>=0&&submit.y+submit.height<=height+1,'Étape suivante dans la fenêtre');
  if(process.env.NP_TEST_OUTPUT){
    fs.mkdirSync(process.env.NP_TEST_OUTPUT,{recursive:true});
    await p.screenshot({path:path.join(process.env.NP_TEST_OUTPUT,'lecture-'+width+'.png')});
  }
  await p.locator('.hrp-actions .btn').tap();
  await p.fill('#reg-pseudo','Exemple');
  await p.goBack();
  await p.locator('#s-hrp.active').waitFor();
  assert.equal(await p.locator('#hrp-section').inputValue(),'3');
  assert.ok(Math.abs((await p.locator('#hrp-content').evaluate(el=>el.scrollTop))-position)<=1);
  await p.goForward();
  await p.locator('#s-register.active').waitFor();
  assert.equal(await p.inputValue('#reg-pseudo'),'Exemple');
  await p.locator('#reg-back').tap();
  await p.locator('#s-hrp.active').waitFor();
  await p.locator('.hrp-actions .btn-out').tap();
  await p.locator('#s-home.active').waitFor();
  assert.equal(p.url(),app.origin+'/');
  await p.close();
}
(async()=>{
  const app=await createLocalApp({httpPreview:true}),browser=await engine.launch(),errors=[];
  try{
    for(const action of ['guide','connexion','annuler']){
      await delayMain(browser,app,errors,action);
      console.log('Portail avant le script principal',action);
    }
    for(const action of ['lecture','saisie','aide','connexion']){
      await activeSession(browser,app,errors,action);
      console.log('Session existante au démarrage',action);
    }
    for(const action of ['get_public_bundle','verify','session_bundle']){
      await delayedServer(browser,app,errors,action);
      console.log('Accueil utilisable pendant la réponse tardive',action);
    }
    for(const [w,h] of [[320,568],[667,320],[390,435],[390,844]]){
      await historyCheck(browser,app,errors,w,h);
      console.log('Navigation, chapitre conservé et contrôles visibles',w,h);
    }
    assert.deepEqual(errors,[]);
    assert.deepEqual(app.errors,[]);
  }finally{await browser.close();await app.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
