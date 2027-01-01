'use strict';
const assert=require('node:assert/strict');
const {engine}=require('./helpers/ux-browser');
const {createLocalApp}=require('./helpers/local-app');
const {siteTitles}=require('./helpers/atlas-sample');
const {siteIds,ids}=require('./pack-atlas');
const capture=process.env.NP_ATLAS_SITE_SHOTS==='1';

(async()=>{
  const app=await createLocalApp({httpPreview:true});
  let browser;
  const fetched=[],errors=[];
  try {
    browser=await engine.launch();
    const ctx=await browser.newContext({viewport:{width:1280,height:840},reducedMotion:'reduce',
      locale:'fr-FR',serviceWorkers:'block'});
    await ctx.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.origin!==app.origin)return route.abort();
      if(url.pathname.endsWith('/atlas-nord'))fetched.push(url.searchParams.get('zone')||'nord');
      return route.continue();
    });
    // Les prises de vue imposent une météo et un éclairage. La recette ordinaire reste celle du MJ.
    await ctx.addCookies([{name:'np_session',value:(await app.cookie(capture?'admin':'mj')).split('=')[1],
      url:app.origin,httpOnly:true,sameSite:'Strict'}]);
    const page=await ctx.newPage();
    page.setDefaultTimeout(25000);
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
    page.on('console',m=>{if(/Shader Error|INVALID_OPERATION|WebGL: CONTEXT_LOST/i.test(m.text()))errors.push(m.text());});
    await page.goto(app.origin+'/#cartes');
    const sel='#cartes.active [data-atlas][data-engine="three"]';
    const root=page.locator(sel),panel=root.locator('.np-at-discovery');
    const scene=root.locator('.np-at-scene');
    const shot=async key=>{
      if(!capture)return;
      await page.waitForTimeout(320);
      await scene.screenshot({path:'test-results/sites/'+key+'.jpg',quality:92});
    };
    await panel.locator('summary').click();
    assert.deepEqual(fetched,[]);
    const select=panel.locator('[data-expedition-zone]');
    assert.equal(await select.locator('option[value^="s"]').count(),20);
    const numbers=()=>select.locator('optgroup').nth(1).locator('option').evaluateAll(options=>
      options.map(opt=>opt.text.split(' · ')[0]));
    assert.deepEqual(await numbers(),['Piste 1','Piste 2','Piste 3','Piste 4','Piste 5']);
    await select.selectOption('s01');
    await panel.locator('[data-expedition="reveal"]').click();
    assert.deepEqual(fetched,[]);
    await panel.locator('[data-expedition="confirm"]').click();
    await page.locator(sel+'[data-sites="s01"]').waitFor();
    assert.deepEqual(fetched,['s01']);
    assert.deepEqual(await numbers(),['Piste 2','Piste 3','Piste 4','Piste 5']);
    assert.equal(await root.locator('[data-visit^="s"]').count(),1);
    assert.ok(!(await root.textContent()).includes(siteTitles.s02));
    if(await panel.evaluate(el=>el.open))await panel.locator('summary').click();
    async function visit(id,prefix=''){
      await root.locator('[data-action="regions"]').click();
      await root.locator('[data-visit="'+id+'"]').click();
      await page.locator(sel+'[data-active-region="'+id+'"]').waitFor();
      if(siteTitles[id])assert.equal(await root.locator('h1').innerText(),siteTitles[id]);
      await shot(prefix+(page.viewportSize().width<500?'mobile-':'')+id);
    }
    await visit('s01');
    console.log('Une découverte isolée, sans sa voisine.');
    for(const id of ids)await app.seed('np_atlas_'+id,true);
    await page.evaluate(()=>window.dispatchEvent(new Event('online')));
    await page.locator(sel+'[data-zones~="z5"]').waitFor();
    assert.deepEqual(fetched.filter(id=>id.startsWith('s')),['s01']);
    for(const id of siteIds.slice(1))await app.seed('np_atlas_'+id,true);
    await page.evaluate(()=>window.dispatchEvent(new Event('online')));
    await page.locator(sel+'[data-sites="'+siteIds.join(' ')+'"]').waitFor({timeout:45000});
    assert.deepEqual([...new Set(fetched)].sort(),[...ids,...siteIds].sort());
    assert.equal(await root.locator('[data-visit^="s"]').count(),50);
    assert.equal(await root.locator('[data-replay^="s"]').count(),50);
    assert.equal(await panel.isVisible(),false);
    if(capture){
      await root.locator('[data-action="clock"]').click();
      await root.locator('[data-season-choice]').selectOption('summer');
      await root.locator('[data-weather-choice="clear"]').click();
      await root.locator('[data-action="day"]').click();
      if(await root.locator('.np-at-sky-panel').isVisible())await root.locator('[data-action="clock"]').click();
    }
    await root.locator('[data-action="regions"]').click();
    const filter=root.locator('[data-site-filter]');
    assert.equal(await filter.locator('option').count(),11);
    for(const [parent,group] of Object.entries(require('../assets/js/atlas-lieux').siteGroups)){
      await filter.selectOption(parent);
      const visible=await root.locator('[data-visit]:visible').evaluateAll(rows=>rows.map(r=>r.dataset.visit));
      assert.deepEqual(visible,group);
      assert.equal(await root.locator('[data-replay]:visible').count(),5);
    }
    await root.locator('[data-action="close-regions"]').click();
    await visit('world');
    for(const id of capture?siteIds:['s03','s10','s11','s20','s23','s32','s35','s47','s50'])await visit(id);
    if(capture){
      await root.locator('[data-action="clock"]').click();
      await root.locator('[data-action="night"]').click();
      if(await root.locator('.np-at-sky-panel').isVisible())await root.locator('[data-action="clock"]').click();
      for(const id of ['world',...siteIds])await visit(id,'night-');
    }
    await page.setViewportSize({width:390,height:844});
    await root.locator('[data-action="regions"]').click();
    await filter.selectOption('z5');
    await root.locator('[data-visit="s50"]').click();
    await page.locator(sel+'[data-active-region="s50"]').waitFor();
    await shot('mobile-s50');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    assert.deepEqual(errors,[]);
    assert.deepEqual(app.errors,[]);
    console.log('Atlas · 50 petits lieux, brume indépendante, visites et relectures accessibles sur grand écran et mobile.');
  }finally{await browser?.close();await app.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
