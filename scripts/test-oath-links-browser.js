'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const { engine, chromium, touchOptions } = require('./helpers/ux-browser');
const {createLocalApp}=require('./helpers/local-app');
const out=process.env.NP_TEST_OUTPUT;
const shot=async(page,id)=>{
  if(!out) return;
  fs.mkdirSync(out,{recursive:true});
  await page.waitForTimeout(500);
  await page.screenshot({path:path.join(out,id+'.png')});
};
async function checkView(p, name){
  await p.waitForFunction(title=>document.title===title+' — Nuages Polaires',name);
  assert.equal(await p.getByRole('main').count(),1,name+' · région principale');
  assert.equal(await p.getByRole('heading',{level:1}).count(),1,name+' · titre principal');
}
async function search(p,query) {
  await p.keyboard.press('Control+k');
  await p.locator('#cmdk-input:focus').fill(query);
  await p.locator('#cmdk-input').press('Enter');
}
async function run(){
  const app=await createLocalApp({httpPreview:true}),errors=[];
  const browser=await engine.launch();
  try{
    const c=await browser.newContext({viewport:{width:390,height:844},...touchOptions(),locale:'fr-FR'});
    c.setDefaultTimeout(7500);
    c.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
    await c.route('https://**/*',r=>r.abort());
    if(engine===chromium) await c.grantPermissions(['clipboard-write','clipboard-read']);
    const p=await c.newPage();
    await p.goto(app.origin);
    await p.locator('#db-loader').waitFor({state:'detached'});
    assert.equal(await p.getByRole('link',{name:/Le Compagnon/}).count(),1);
    await c.addCookies([{name:'np_session',value:(await app.cookie('alice')).split('=')[1],url:app.origin,httpOnly:true}]);
    await p.goto(app.origin);
    await p.locator('.au-intro').waitFor();
    await checkView(p,'Accueil');
    await p.locator('.au-primary').tap();
    await checkView(p,'Fiche');
    await search(p,'loup');
    await checkView(p,'Bestiaire');
    await search(p,'arcaniste');
    await checkView(p,'Serments');
    const card='[data-oath="Arcaniste"]',detail=card+' [data-branch]';
    await p.locator(card+':focus').waitFor();
    await p.locator(detail+' > summary').first().tap();
    await p.waitForURL(/branche=/);
    const url=p.url();
    assert.match(decodeURIComponent(url),/Arcaniste.*Domaine/);
    const openBranch=detail+'[open] > summary';
    if(engine===chromium){
      await p.locator(card+' [open] [data-copy-branch]').tap();
      await p.waitForFunction(async ref=>await navigator.clipboard.readText()===ref,url);
    }
    const q=await c.newPage();
    await q.goto(url);
    await q.locator(openBranch+':focus').waitFor();
    await q.waitForTimeout(650);
    const r=await q.locator(openBranch).boundingBox();
    assert.ok(r.y>0&&r.y+r.height<755,'Branche visible après partage, y='+r.y);
    await shot(q,'18-lien');
    const before=await q.evaluate(()=>scrollY);
    await q.locator('#main-tabs [data-app-tab=accueil]').tap();
    await checkView(q,'Accueil');
    await q.goBack();
    await q.locator(openBranch).waitFor();
    await q.waitForTimeout(650);
    assert.ok(Math.abs((await q.evaluate(()=>scrollY))-before)<4,'position conservée');
    await search(q,'domaine etoile');
    await q.locator(openBranch+':focus').waitFor();
    await q.locator('#serm-level-filter [data-level=corrupted]').tap();
    assert.equal(await q.locator('#serments-grid article:visible').count(),0);
    assert.match(await q.locator('#serm-count').innerText(),/Aucun Serment/);
    await shot(q,'18-filtre');
    await q.locator('#serm-reset').tap();
    assert.equal(await q.locator('#serments-grid article:visible').count(),10);
    await q.locator('#serm-filter [data-c=magie]').tap();
    const count=await q.locator('#serments-grid article:visible').count();
    assert.ok(count>0 && count<10);
    assert.equal(parseInt(await q.locator('#serm-count').innerText()),count);
    const other=await c.newPage();
    await other.goto(app.origin+'/#serments?voie=Inconnue&branche=absente');
    await other.getByText(/Ce lien est indisponible/).waitFor();
    assert.ok(await other.locator('#serments-grid article:visible').count());
    assert.deepEqual(errors,[]);
    assert.deepEqual(app.errors,[]);
    console.log('18 · Lien de branche, nouvelle fenêtre, Retour, filtres, recherche et lien indisponible OK');
    console.log('19 · Titres et zones principales de quatre vues OK');
  }finally{await browser.close();await app.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
