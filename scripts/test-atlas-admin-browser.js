'use strict';
const assert = require('node:assert/strict');
const {engine} = require('./helpers/ux-browser');
const {createLocalApp} = require('./helpers/local-app');
const {ids,siteIds} = require('./pack-atlas');
const {siteTitles} = require('./helpers/atlas-sample');

const adminURL='/.netlify/functions/atlas-admin';
const normal='#cartes.active [data-atlas][data-engine="three"]';
const frame='iframe[data-defog-frame]';
const adminTools=[
  '[data-atlas-defog]','.np-at-admin-bar','[data-defog-frame]','[data-defog-dialog]',
  '[data-rp-status]','[data-rp-prompt]','[data-rp-reveal]','[data-rp-conceal]','[data-rp-refresh]',
  '.np-at-discovery','[data-reveal-zone]','[data-expedition="advance"]','[data-expedition="dismiss"]',
  '[data-expedition="reveal"]','[data-expedition="confirm"]','[data-expedition="cancel"]',
  '[data-action="clock"]','.np-at-sky-panel','[data-season-choice]','[data-weather-choice]','.np-at-forecast'
].join(',');
const action=req=>req.method()==='POST' && req.url().endsWith('/.netlify/functions/db') && req.postDataJSON().action;

(async()=>{
  const app=await createLocalApp({httpPreview:true});
  const errors=[],loads=[],writes=[],normalScenes=[];
  let browser,deny=false;
  const campaign=()=>app.sql`SELECT key,value FROM np_store WHERE key LIKE 'np_atlas_%' ORDER BY key`;
  async function checkFog(page){
    const root=page.locator(normal);
    await root.waitFor();
    assert.equal(await page.locator('#cartes').locator(adminTools).count(),0,'Aucun outil de gestion dans la carte RP');
    assert.equal(await root.getAttribute('data-cycle'),'auto');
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
      if(['atlas_explore','atlas_progress','atlas_reveal','atlas_conceal','atlas_seen'].includes(name))writes.push(name);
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
    for(const role of ['mj','alice','designer']){
      const page=await session(role);
      if(role!=='alice')assert.equal(await page.locator('#cartes .np-at-expeditions').count(),0);
      await page.context().close();
    }

    const page=await session('admin');
    const open=()=>page.goto(app.origin+'/#database/atlas');
    const back=()=>page.goto(app.origin+'/#cartes');
    const atlas=page.frameLocator(frame);
    const world=atlas.locator('[data-atlas][data-engine="three"]');
    const press=key=>world.locator('[data-action="'+key+'"]').click();
    const lighting=()=>world.evaluate(el=>[el.dataset.cycle,Number(el.dataset.hour),Number(el.dataset.night)]);
    const choose=async mode=>{
      await press('clock');
      await press(mode);
      assert.equal(await world.locator('[data-action="auto"]').isVisible(),true);
      assert.equal(await world.locator('[data-action="motion"]').getAttribute('aria-pressed'),'false');
      await press('clock');
      if(mode==='auto')assert.equal(await world.getAttribute('data-cycle'),'auto');
      else assert.deepEqual(await lighting(),mode==='day'?['day',12,0]:['night',0,1]);
    };
    assert.deepEqual(loads,[],'Aucun chargement privé avant ouverture volontaire');
    for(const mobile of [false,true]){
      if(mobile)await page.setViewportSize({width:390,height:844});
      await open();
      await world.locator('[data-visit="s55"]').waitFor({state:'attached'});
      assert.equal(await world.getAttribute('data-active-region'),'world');
      assert.equal(await world.getAttribute('data-north'),'open');
      assert.equal(await world.getAttribute('data-zones'),ids.slice(1).join(' '));
      assert.equal(await world.getAttribute('data-sites'),siteIds.join(' '));
      assert.equal(await world.locator('[data-visit^="s"]').count(),siteIds.length);
      assert.equal(await world.locator('[data-action="view"],.np-at-options,[data-action="close-view"]').count(),0,
        'La carte privée ne contient plus le menu Vue');
      assert.equal(await atlas.locator('.np-at-expeditions,[data-expedition],[data-atlas-defog]').count(),0);
      assert.equal(loads.length,mobile?2:1,'Une seule lecture privée par ouverture');
      assert.ok(loads.every(id=>id==='admin'));
      // Les réglages privés fonctionnent à grand recul, en pause et sur mobile.
      await choose('day');
      for(let i=0;i<8 && Number(await world.getAttribute('data-horizon'))<1;i++)await press('zoom-out');
      assert.equal(await world.getAttribute('data-horizon'),'1');
      await choose('night');
      await press('reset');
      assert.deepEqual(await lighting(),['night',0,1],'Le recentrage conserve la nuit');
      await choose('auto');
      await press('regions');
      await world.locator('.np-at-directory').waitFor();
      await page.keyboard.press('Escape');
      await world.locator('.np-at-directory').waitFor({state:'hidden'});
      assert.ok(await world.isVisible(),'Échap referme seulement le répertoire des régions');
      await press('regions');
      await world.locator('[data-visit="s55"]').click();
      const visit=atlas.locator('[data-atlas][data-active-region="s55"]');
      await visit.waitFor();
      assert.equal(await visit.locator('h1').innerText(),siteTitles.s55);
      await back();
      await page.locator(frame).waitFor({state:'detached'});
      await checkFog(page);
      assert.deepEqual(await campaign(),before);
    }
    // Une session précédemment autorisée ne doit pas réutiliser son panorama.
    deny=true;
    await open();
    await page.locator('#np-admin-atlas [data-defog-error]').waitFor();
    assert.equal(await page.locator(frame).count(),0);
    await back();
    await checkFog(page);
    assert.deepEqual(await campaign(),before);
    assert.deepEqual(writes,[]);
    assert.deepEqual(errors,[]);
    assert.deepEqual(app.errors,[]);
    console.log('Atlas admin · '+siteIds.length+' lieux isolés, rôles, cycle privé, retour mobile, refus et campagne intacte.');
  }finally{await browser?.close();await app.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
