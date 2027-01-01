'use strict';
const assert = require('node:assert/strict');
const {engine} = require('./helpers/ux-browser');
const {createLocalApp} = require('./helpers/local-app');
const {ids,siteIds} = require('./pack-atlas');
const {siteTitles} = require('./helpers/atlas-sample');

const adminURL='/.netlify/functions/atlas-admin';
const normal='#cartes.active [data-atlas][data-engine="three"]';
const frame='iframe[data-defog-frame]';
const command='[data-atlas-defog]';
const action=req=>req.method()==='POST' && req.url().endsWith('/.netlify/functions/db') && req.postDataJSON().action;

(async()=>{
  const app=await createLocalApp({httpPreview:true});
  const errors=[],loads=[],writes=[],normalScenes=[];
  let browser,deny=false;
  const campaign=()=>app.sql`SELECT key,value FROM np_store WHERE key LIKE 'np_atlas_%' ORDER BY key`;
  async function checkFog(page){
    const root=page.locator(normal);
    await root.waitFor();
    assert.notEqual(await root.getAttribute('data-north'),'open');
    assert.equal(await root.getAttribute('data-zones')||'','');
    assert.equal(await root.getAttribute('data-sites')||'','');
    assert.equal(await root.locator('[data-visit^="s"]').count(),0);
    // Les objets 3D privés ne doivent jamais rejoindre la fenêtre du Compagnon.
    assert.equal(await page.evaluate(()=>!!window.NPAtlasNorth||!!window.NPAtlasAdminReady||
      Object.keys(window.NPAtlasZones||{}).length>0),false);
    assert.deepEqual(normalScenes,[]);
  }
  async function session(account){
    const ctx=await browser.newContext({viewport:{width:1280,height:840},
      locale:'fr-FR',reducedMotion:'reduce',serviceWorkers:'block'});
    await ctx.route('**/*',route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.origin!==app.origin)return route.abort();
      if(url.pathname===adminURL){
        if(req.method()==='GET')loads.push(account);
        if(deny)return route.fulfill({status:403,body:''});
      }
      if(url.pathname.endsWith('/atlas-nord'))normalScenes.push(url.searchParams.get('zone')||'nord');
      const name=action(req);
      if(['atlas_explore','atlas_progress','atlas_reveal','atlas_seen'].includes(name))writes.push(name);
      return route.continue();
    });
    await ctx.addCookies([{name:'np_session',value:(await app.cookie(account)).slice('np_session='.length),
      url:app.origin,httpOnly:true,sameSite:'Strict'}]);
    const page=await ctx.newPage();
    page.setDefaultTimeout(45000);
    page.on('pageerror',err=>errors.push(err.message));
    page.on('console',m=>{if(/Shader Error|WebGL: INVALID_/i.test(m.text()))errors.push(m.text());});
    const [response]=await Promise.all([
      page.waitForResponse(r=>action(r.request())==='atlas_discovery'),page.goto(app.origin+'/#cartes')
    ]);
    assert.equal(response.status(),200);
    await checkFog(page);
    return page;
  }

  try{
    browser=await engine.launch();
    // Une marche en cours doit rester strictement intacte pendant l’inspection.
    await app.seed('np_atlas_progress',{routes:{s03:{stage:1,pending:true}}});
    const before=await campaign();
    for(const role of ['mj','alice']){
      const page=await session(role);
      assert.equal(await page.locator(command).count(),0,role+' ne voit pas la commande admin');
      await page.context().close();
    }

    const page=await session('admin');
    const dialog=page.locator('[data-defog-dialog]');
    const close=dialog.locator('[data-defog-close]');
    const atlas=page.frameLocator(frame);
    const world=atlas.locator('[data-atlas][data-engine="three"][data-active-region="world"]');
    assert.deepEqual(loads,[],'Aucun chargement privé avant ouverture volontaire');
    for(const mobile of [false,true]){
      if(mobile)await page.setViewportSize({width:390,height:844});
      await page.locator(command).click();
      await dialog.waitFor();
      await world.locator('[data-visit="s50"]').waitFor({state:'attached'});
      assert.equal(await world.getAttribute('data-north'),'open');
      assert.equal(await world.getAttribute('data-zones'),ids.slice(1).join(' '));
      assert.equal(await world.getAttribute('data-sites'),siteIds.join(' '));
      assert.equal(await world.locator('[data-visit^="s"]').count(),50);
      assert.equal(await world.locator('[data-action="view"],.np-at-options,[data-action="close-view"]').count(),0,
        'La carte privée ne contient plus le menu Vue');
      assert.equal(await atlas.locator('.np-at-expeditions,[data-expedition],[data-atlas-defog]').count(),0);
      assert.equal(loads.length,mobile?2:1,'Une seule lecture privée par ouverture');
      assert.ok(loads.every(id=>id==='admin'));
      await checkFog(page);
      const box=await close.boundingBox(),viewport=page.viewportSize();
      assert.ok(box&&box.x>=-1&&box.y>=-1&&box.x+box.width<=viewport.width+1&&
        box.y+box.height<=viewport.height+1,'La sortie de la vue privée reste accessible');
      if(mobile)await close.click();
      else{
        await world.locator('[data-action="regions"]').click();
        await world.locator('.np-at-directory').waitFor();
        await page.keyboard.press('Escape');
        await world.locator('.np-at-directory').waitFor({state:'hidden'});
        assert.ok(await dialog.isVisible(),'Échap referme d’abord le répertoire des régions');
        await world.locator('[data-action="regions"]').click();
        await world.locator('[data-visit="s50"]').click();
        const visit=atlas.locator('[data-atlas][data-active-region="s50"]');
        await visit.waitFor();
        assert.equal(await visit.locator('h1').innerText(),siteTitles.s50);
        await page.keyboard.press('Escape');
      }
      await dialog.waitFor({state:'hidden'});
      await page.locator(frame).waitFor({state:'detached'});
      await checkFog(page);
      assert.deepEqual(await campaign(),before);
    }
    // Une session précédemment autorisée ne doit pas réutiliser son panorama.
    deny=true;
    await page.locator(command).click();
    await page.locator('[data-defog-error]').waitFor();
    await checkFog(page);
    assert.deepEqual(await campaign(),before);
    assert.deepEqual(writes,[]);
    assert.deepEqual(errors,[]);
    assert.deepEqual(app.errors,[]);
    console.log('Atlas admin · 50 lieux isolés, rôles, sortie clavier et mobile, refus et campagne intacte.');
  }finally{await browser?.close();await app.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
