'use strict';
const assert=require('node:assert/strict');
const {engine}=require('./helpers/ux-browser');
const {createLocalApp}=require('./helpers/local-app');
const {titles}=require('./helpers/atlas-sample');

(async()=>{
  const app=await createLocalApp({httpPreview:true});
  const errors=[],scenes=[],writes=[];
  let browser;
  try {
    browser=await engine.launch();
    const context=await browser.newContext({viewport:{width:1250,height:800},reducedMotion:'no-preference',serviceWorkers:'block'});
    await context.route('**/*',route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.origin!==app.origin)return route.abort();
      if(url.pathname==='/.netlify/functions/atlas-nord')scenes.push(url.searchParams.get('zone')||'nord');
      if(url.pathname==='/.netlify/functions/db'&&req.method()==='POST'){
        const {action}=req.postDataJSON();
        if(['atlas_explore','atlas_progress','atlas_reveal'].includes(action))writes.push(action);
      }
      return route.continue();
    });
    await context.addCookies([{name:'np_session',value:(await app.cookie('admin')).slice('np_session='.length),
      url:app.origin,httpOnly:true,sameSite:'Strict'}]);
    const page=await context.newPage();
    page.setDefaultTimeout(45000);
    page.on('pageerror',err=>errors.push(err.message));
    page.on('console',m=>{if(/Shader Error|WebGL: INVALID_/.test(m.text()))errors.push(m.text());});
    const selector='#cartes.active [data-atlas][data-engine="three"]';
    const root=page.locator(selector),reel=root.locator('.np-at-reel');
    const press=key=>root.locator('[data-action="'+key+'"]').click();
    const weather=key=>root.locator('[data-weather-choice="'+key+'"]').click();
    const frame=async label=>{if(process.env.NP_ATLAS_SHOTS==='1'){
      await root.locator('.np-at-scene').screenshot({path:'test-results/expeditions/'+label+'.jpg',quality:90});
    }};
    const sync=()=>page.evaluate(()=>window.dispatchEvent(new Event('online')));
    await app.seed('np_atlas_progress',{routes:{nord:{stage:2}}});
    await page.goto(app.origin+'/#cartes');
    await root.locator('canvas[data-time]').waitFor();
    await root.locator('.np-at-expeditions summary').click();
    await root.locator('[data-expedition-zone]').selectOption('nord');
    await root.locator('[data-expedition="scout"]').click();
    assert.ok(+(await root.getAttribute('data-zoom'))>1.5);
    await page.waitForTimeout(700);
    await frame('approche');
    await press('clock');
    await root.locator('[data-season-choice]').selectOption('winter');
    await weather('snow');
    assert.equal(await root.locator('.np-at-forecast div').count(),4);
    assert.match(await root.locator('.np-at-forecast').innerText(),/Hiver · Aperçu local/);
    await frame('hiver');
    await weather('storm');
    await press('night');
    await press('clock');
    await page.locator(selector+'[data-night="1.0000"]').waitFor();
    await frame('nuit');
    await press('clock');
    await press('live-weather');
    await press('day');
    await press('clock');
    await page.locator(selector+'[data-night="0.0000"]').waitFor();
    assert.deepEqual(scenes,[]);
    assert.equal(await root.locator('[data-replay]').count(),0);
    // L'ouverture est faite par une autre session, uniquement en mémoire.
    await app.seed('np_atlas_nord',true);
    await sync();
    await reel.waitFor();
    assert.equal(await root.getAttribute('data-cinematic'),'north');
    await reel.locator('.np-at-overture').waitFor();
    assert.equal(await reel.locator('.np-at-verse').textContent(),'Une nouvelle Zone de l’Atlas vient d’être découverte');
    assert.equal(await reel.locator('strong').innerText(),titles.nord);
    await page.waitForFunction(()=>Number(document.querySelector('.np-at-reel').style.getPropertyValue('--fade'))>.8);
    assert.equal(await reel.locator('.np-at-overture').isVisible(),false);
    await frame('decouverte');
    await reel.waitFor({state:'hidden',timeout:85000});
    assert.equal(await root.getAttribute('data-active-region'),'north');
    await press('regions');
    await root.locator('[data-replay="north"]').click();
    await reel.waitFor();
    await press('skip');
    assert.equal(await reel.isVisible(),false);
    assert.deepEqual(scenes,['nord']);
    await page.setViewportSize({width:390,height:815});
    await app.seed('np_atlas_z2',true);
    await sync();
    await reel.waitFor();
    assert.equal(await root.getAttribute('data-cinematic'),'z2');
    await page.keyboard.press('Escape');
    await reel.waitFor({state:'hidden'});
    await press('clock');
    await weather('rain');
    await frame('mobile');
    assert.equal(await root.locator('.np-at-forecast div').count(),6);
    await press('clock');
    await page.reload();
    await root.locator('[data-replay="z2"]').waitFor({state:'attached'});
    await root.locator('[data-replay="north"]').waitFor({state:'attached'});
    assert.equal(await reel.isVisible(),false,'Aucune relecture automatique après actualisation');
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.locator(selector+'[data-motion="false"]').waitFor();
    await press('regions');
    await root.locator('[data-replay="z2"]').click();
    assert.equal(await root.getAttribute('data-active-region'),'z2');
    assert.equal(await reel.isVisible(),false);
    assert.deepEqual(writes,[]);
    assert.deepEqual(errors,[]);
    assert.deepEqual(app.errors,[]);
    console.log('Atlas · approche, saisons, météo, protection des décors, cinématique, relecture, mobile et mouvement réduit.');
  }finally{
    await browser?.close();
    await app.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
