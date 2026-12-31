'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const { engine, touchOptions } = require('./helpers/ux-browser');
const { createLocalApp }=require('./helpers/local-app');

async function shot(page,name){
  if(!process.env.NP_TEST_OUTPUT) return;
  fs.mkdirSync(process.env.NP_TEST_OUTPUT,{recursive:true});
  await page.screenshot({path:path.join(process.env.NP_TEST_OUTPUT,name+'.png')});
}
async function account(browser,app,errors,name){
  const p=await browser.newPage({viewport:{width:360,height:640},...touchOptions(),locale:'fr-FR'});
  p.setDefaultTimeout(11000);
  p.on('pageerror',err=>errors.push(err.message));
  await p.route('https://**/*',r=>r.abort());
  await p.context().addCookies([{
    name:'np_session',value:(await app.cookie(name)).slice('np_session='.length),url:app.origin,httpOnly:true
  }]);
  await p.goto(app.origin);
  await p.locator('#db-loader').waitFor({state:'detached'});
  await p.locator('#accueil.active .au-intro').waitFor();
  return p;
}
async function position(p,selector){
  await p.locator(selector).waitFor();
  await p.waitForTimeout(1000);
  const r=await p.locator(selector).boundingBox();
  assert.ok(r.y>=0&&r.y<540,'Le champ doit rester dans la fenêtre. Position '+r.y);
  return r.y;
}
async function checkPlayer(browser,app,errors){
  const text='Trois jours au port.';
  app.players.find(player=>player.id==='p_alice').journal=text;
  await app.seed('players',app.players);
  const p=await account(browser,app,errors,'alice');
  const field='#p-journal-fiche-content .np-journal-reading';
  const agenda=p.locator('#main-tabs [data-app-tab=evenements]');
  await p.locator('#accueil .au-tile[data-au-route=journal]').tap();
  const first=await position(p,field);
  assert.equal(await p.innerText(field),text);
  assert.equal(await p.locator('#journal-fiche-text').count(),0);
  await agenda.tap();
  await p.locator('#evenements.active').waitFor();
  await p.goBack();
  await p.locator('#fiche.active').waitFor();
  const second=await position(p,field);
  assert.ok(Math.abs(first-second)<6,'Décalage après retour '+[first,second]);
  assert.equal(await p.innerText(field),text);
  assert.ok(await p.isVisible('#main-tabs [data-app-tab=fiche][aria-current=page]'));
  assert.equal(await p.locator('#main-tabs [aria-current=page]').count(),1);
  assert.doesNotMatch(await p.evaluate(()=>JSON.stringify(history.state)),/Trois jours/);
  await shot(p,'reprise-journal');
  await p.reload();
  await p.locator('#db-loader').waitFor({state:'detached'});
  await position(p,field);
  assert.equal(await p.innerText(field),text);
  assert.equal(app.requests.some(r=>r.action==='patch_own_player'),false);
  await p.locator('#burger-btn').tap();
  await p.locator('#mobile-drawer [data-drawer-page=profil]').tap();
  await p.locator('#profil .settings-tab').filter({hasText:'Ma collection'}).tap();
  const selected=p.locator('#profil.active .settings-tab[aria-pressed=true]').filter({hasText:'Ma collection'});
  await selected.waitFor();
  await p.reload();
  await p.locator('#db-loader').waitFor({state:'detached'});
  await selected.waitFor();
  await agenda.tap();
  await p.locator('#evenements.active').waitFor();
  await p.goBack();
  await selected.waitFor();
  await p.waitForFunction(()=>location.hash==='#profil' && history.state?.settingsTab==='collection');
  console.log('Reprise du journal, position et texte puis collection après retour et actualisation');
}
async function checkAdmin(browser,app,errors){
  for(let i=0;i<5;i++){
    const r=await app.call('auth',{action:'request_access_help',kind:'invite',discord:'fictif_demandes_de_test_'+i});
    assert.equal(r.status,202);
  }
  const p=await account(browser,app,errors,'admin');
  await p.setViewportSize({width:320,height:568});
  await p.locator('#burger-btn').tap();
  await p.locator('#drawer-staff-section [data-drawer-page=database]').tap();
  await p.getByRole('button',{name:'Demandes',exact:true}).tap();
  const box=p.locator('#np-help-inbox');
  await box.locator('article').nth(4).waitFor();
  await p.reload();
  await p.locator('#db-loader').waitFor({state:'detached'});
  await box.locator('article').nth(4).waitFor();
  p.once('dialog',d=>d.accept());
  await box.locator('article button').last().tap();
  await box.getByText(/Demande clôturée/).waitFor();
  await box.locator('article button:focus').waitFor();
  assert.equal(await box.locator('article').count(),4);
  assert.equal(await box.locator('article button').last().evaluate(el=>document.activeElement===el),true);
  await shot(p,'cloture-demande');
  console.log('Conservation de la file après actualisation et du focus à la clôture');
}
(async()=>{
  const app=await createLocalApp({httpPreview:true}),browser=await engine.launch(),errors=[];
  try{
    // Deux contextes indépendants. Les fermer ensemble en fin de test évite de
    // détruire la fenêtre Firefox pendant sa restauration de l’historique.
    await checkPlayer(browser,app,errors);
    await checkAdmin(browser,app,errors);
    assert.deepEqual(errors,[]);
    assert.deepEqual(app.errors,[]);
  }finally{await browser.close();await app.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
