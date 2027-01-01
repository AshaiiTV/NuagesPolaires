'use strict';
const assert = require('node:assert/strict');
const {engine,touchOptions} = require('./helpers/ux-browser');
const {createLocalApp} = require('./helpers/local-app');
const {ids,siteIds} = require('./pack-atlas');
const {siteGroups} = require('../assets/js/atlas-lieux');

const link='#database/atlas';
const frame='#np-admin-atlas iframe[data-defog-frame]';
const tab='#database.active #db-tab-atlas';

(async()=>{
  const app=await createLocalApp({httpPreview:true});
  const errors=[];
  const campaign=()=>app.sql`SELECT key,value FROM np_store WHERE key LIKE 'np_atlas_%' ORDER BY key`;
  const loads=()=>app.requests.filter(r=>r.name==='atlas-admin'&&r.status===200).length;
  let browser;
  async function setRole(page,role){
    await page.context().addCookies([{name:'np_session',value:(await app.cookie(role)).slice('np_session='.length),
      url:app.origin,httpOnly:true,sameSite:'Strict'}]);
  }
  async function visit(role,hash,mobile=false){
    const page=await browser.newPage({
      viewport:mobile?{width:390,height:844}:{width:1280,height:840},
      ...touchOptions(mobile),locale:'fr-FR',reducedMotion:'reduce',serviceWorkers:'block'
    });
    page.setDefaultTimeout(45000);
    page.on('pageerror',err=>errors.push(err.message));
    await page.route('**/*',route=>new URL(route.request().url()).origin===app.origin?route.continue():route.abort());
    await setRole(page,role);
    await page.goto(app.origin+'/'+hash);
    await page.locator('#s-app.active').waitFor();
    await page.locator('#db-loader').waitFor({state:'detached'});
    return page;
  }
  async function checkWorld(page,count){
    await page.locator(tab+'[aria-pressed=true]').waitFor();
    const world=page.frameLocator(frame).locator('[data-atlas][data-engine="three"][data-active-region="world"]');
    await world.locator('[data-visit="s55"]').waitFor({state:'attached'});
    assert.equal(new URL(page.url()).hash,link);
    assert.equal(loads(),count,'Une seule lecture privée par ouverture');
    assert.equal(await world.getAttribute('data-north'),'open');
    assert.equal(await world.getAttribute('data-zones'),ids.slice(1).join(' '));
    assert.equal(await world.getAttribute('data-sites'),siteIds.join(' '));
    assert.equal(await world.locator('[data-visit^="s"]').count(),siteIds.length);
    assert.equal(await world.locator('[data-site-filter] option:not([value=""])').count(),Object.keys(siteGroups).length);
    assert.equal(await world.locator('[data-expedition],.np-at-expeditions').count(),0);
    const box=await page.locator(frame).boundingBox(),viewport=page.viewportSize();
    assert.ok(box&&box.x>=-1&&box.x+box.width<=viewport.width+1&&box.height>=320&&box.y<viewport.height,
      'Le panorama tient dans la largeur et est visible dès l’ouverture');
    assert.equal(await page.evaluate(()=>!!window.NPAtlasNorth||!!window.NPAtlasAdminReady||
      Object.keys(window.NPAtlasZones||{}).length>0),false);
    return world;
  }
  try{
    browser=await engine.launch();
    await app.seed('np_atlas_progress',{routes:{s03:{stage:1,pending:true}}});
    const before=await campaign();
    for(const role of ['alice','designer','mj']){
      const page=await visit(role,link);
      assert.equal(await page.locator('#database.active,#db-tab-atlas,[data-defog-frame]').count(),0,role);
      await page.context().close();
    }

    const page=await visit('admin','#cartes');
    await page.locator('#team-btn').click();
    await page.locator('[data-drawer-page=database]').click();
    const button=page.locator(tab);
    assert.equal(await button.innerText(),'Atlas complet');
    assert.ok(!app.requests.some(r=>r.name==='atlas-admin'),'Aucune lecture privée avant le clic admin');
    await button.click();
    const world=await checkWorld(page,1);
    await world.locator('[data-action=clock]').click();
    await world.locator('[data-action=night]').click();
    assert.equal(await world.getAttribute('data-cycle'),'night');
    await world.locator('[data-season-choice]').selectOption('winter');
    await world.locator('[data-weather-choice=snow]').click();
    assert.equal(await world.locator('.np-at-forecast div').count(),Object.keys(siteGroups).length);
    assert.match(await world.locator('.np-at-forecast').innerText(),/Hiver · Aperçu local/);
    await world.locator('[data-weather-choice=storm]').click();
    await world.locator('[data-action=live-weather]').click();
    assert.match(await world.locator('.np-at-forecast').innerText(),/Météo du monde/);
    assert.equal(await world.locator('[data-season-choice]').inputValue(),'auto');
    await world.locator('[data-weather-choice=rain]').click();
    await world.locator('.np-at-forecast').filter({hasText:'Aperçu local'}).waitFor();
    await world.locator('[data-action=clock]').click();
    await world.locator('[data-action=regions]').click();
    const filter=world.locator('[data-site-filter]');
    for(const [id,sites] of Object.entries(siteGroups)){
      await filter.selectOption(id);
      const visible=await world.locator('[data-visit^="s"]:not([hidden])').evaluateAll(rows=>rows.map(b=>b.dataset.visit));
      assert.deepEqual(visible.sort(),[...sites].sort(),id);
    }
    await filter.selectOption('');
    await world.locator('[data-visit="s50"]').click();
    const location=page.frameLocator(frame).locator('[data-atlas][data-active-region="s50"]');
    await location.waitFor();
    await page.evaluate(()=>window.renderDatabase());
    assert.ok(await location.isVisible(),'Une actualisation admin conserve la caméra');
    await page.locator('[data-app-tab=cartes]').click();
    await page.locator('[data-defog-frame]').waitFor({state:'detached'});
    const normal=page.locator('#cartes.active [data-atlas][data-engine="three"]');
    await normal.waitFor();
    assert.notEqual(await normal.getAttribute('data-north'),'open');
    assert.equal(await normal.getAttribute('data-sites')||'','');
    await page.goBack();
    await checkWorld(page,2);
    await page.locator('#db-tab-dashboard').click();
    await page.locator('[data-defog-frame]').waitFor({state:'detached'});
    assert.notEqual(new URL(page.url()).hash,link);
    // Un refus ne doit jamais réafficher le panorama de la session précédente.
    await setRole(page,'mj');
    await button.click();
    await page.locator('#np-admin-atlas [data-defog-error]').waitFor();
    assert.ok(app.requests.some(r=>r.name==='atlas-admin'&&r.status===403));
    assert.equal(await page.locator(frame).count(),0);
    await setRole(page,'admin');
    await page.locator('#np-admin-atlas [data-defog-retry]').click();
    await checkWorld(page,3);
    await page.context().close();

    const mobile=await visit('admin',link,true);
    const mobileWorld=await checkWorld(mobile,4);
    await mobileWorld.locator('[data-action=regions]').click();
    await mobileWorld.locator('[data-visit="s55"]').click();
    await mobile.frameLocator(frame).locator('[data-atlas][data-active-region="s55"]').waitFor();
    await mobile.context().close();
    assert.deepEqual(await campaign(),before);
    assert.ok(!app.requests.some(r=>r.name==='atlas-nord'||['atlas_explore','atlas_progress','atlas_reveal','atlas_seen'].includes(r.action)));
    assert.deepEqual(errors,[]);
    assert.deepEqual(app.errors,[]);
    console.log('Administration · Atlas complet, filtres des '+siteIds.length+' lieux, météo privée, retour, lien mobile et campagne intacte.');
  }finally{await browser?.close();await app.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
