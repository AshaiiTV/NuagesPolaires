'use strict';
const assert=require('node:assert/strict');
const {engine,touchOptions}=require('./helpers/ux-browser');
const {createLocalApp}=require('./helpers/local-app');
const {siteIds}=require('./pack-atlas');

(async()=>{
  const app=await createLocalApp({httpPreview:true,regionalFog:true});
  const campaign=()=>app.sql`SELECT key,value FROM np_store WHERE key LIKE 'np_atlas_%' ORDER BY key`;
  const errors=[];
  let browser;
  try{
    for(const key of ['nord','z2','s03','s51'])await app.seed('np_atlas_'+key,true);
    const before=await campaign();
    browser=await engine.launch();
    for(const role of ['alice','admin']){
      const mobile=role==='alice';
      const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1280,height:840},
        ...touchOptions(mobile),reducedMotion:mobile?'reduce':'no-preference',locale:'fr-FR',serviceWorkers:'block'});
      page.setDefaultTimeout(30000);
      page.on('pageerror',err=>errors.push(err.message));
      page.on('console',m=>{if(/Shader Error|INVALID_OPERATION|CONTEXT_LOST/i.test(m.text()))errors.push(m.text());});
      await page.context().addCookies([{name:'np_session',value:(await app.cookie(role)).slice('np_session='.length),
        url:app.origin,httpOnly:true,sameSite:'Strict'}]);
      let inspecting=false;
      await page.route('**/*',route=>{
        const request=route.request(),url=new URL(request.url());
        if(url.origin!==app.origin)return route.abort();
        if(/\/atlas-(musique|nord)$/.test(url.pathname)||(!inspecting&&url.pathname.endsWith('/atlas-admin')))errors.push(url.pathname);
        if(request.method()==='POST'&&url.pathname.endsWith('/db')){
          const action=request.postDataJSON().action;
          if(!inspecting&&action.startsWith('atlas_')&&!['atlas_discovery','atlas_premieres'].includes(action))errors.push(action);
        }
        return route.continue();
      });
      await page.goto(app.origin+'/#cartes');
      const sel='#cartes.active [data-engine=three][data-central=foret]';
      const root=page.locator(sel),click=name=>root.locator('[data-action="'+name+'"]').click();
      await root.waitFor();
      assert.equal(await root.getAttribute('data-active-region'),'foret');
      assert.equal(await root.locator('.np-at-heading h1').innerText(),'Forêt calme');
      assert.deepEqual(await root.locator('[data-place]').evaluateAll(nodes=>nodes.map(n=>n.dataset.place)),['6','7','8','9','10']);
      assert.equal(await root.locator('[data-region]:not([data-region=foret]),[data-action=clock],.np-at-expeditions,[data-visit]').count(),0);
      await root.evaluate(el=>{
        const send=(type,detail)=>el.dispatchEvent(new CustomEvent(type,{detail}));
        send('np:discovery',{discovered:true,zones:['z2'],sites:['s03','s51']});
        send('np:position',{state:'known',position:{key:'taverne',at:new Date().toISOString()}});
      });
      assert.ok(await root.locator('[data-player-marker]').isHidden());
      assert.ok(await root.locator('[data-action=locate]').isHidden());
      await click('find');
      assert.equal(await root.locator('[data-match]').count(),6);
      await root.locator('.np-at-search input').fill('canyon');
      assert.equal(await root.locator('[data-match]').count(),0);
      await click('cancel-find');
      await click('routes');
      for(const field of ['from','to','via'])assert.equal(await root.locator('[data-point='+field+'] option').count(),6);
      await root.locator('[data-point=from]').selectOption('7');
      await root.locator('[data-point=to]').selectOption('9');
      assert.ok(await root.locator('[data-step]').count()>=2);
      await click('end');
      assert.doesNotMatch(await root.textContent(),/Cité en ruines|Marais crasseux|Canyon|Taverne/i);
      if(!mobile){
        await click('expand');
        await page.locator(sel+'[data-tour=foret]').waitFor({timeout:15000});
        await page.keyboard.press('Escape');
        inspecting=true;
        await page.goto(app.origin+'/#database/atlas');
        const all=page.frameLocator('#np-admin-atlas iframe[data-defog-frame]').locator('[data-atlas][data-engine=three]');
        await all.locator('[data-visit=s55]').waitFor({state:'attached'});
        assert.equal(await all.locator('[data-visit^=s]').count(),siteIds.length);
        assert.equal(await all.locator('[data-region]').count(),4);
        assert.equal((await all.getAttribute('data-central')).split(' ').length,4);
      }
      await page.close();
    }
    assert.deepEqual(await campaign(),before);
    assert.deepEqual(errors,[]);
    assert.deepEqual(app.errors,[]);
    console.log('Forêt seule sur mobile et bureau, trajet, recherche, survol, position masquée, Atlas privé et campagne intacts.');
  }finally{await browser?.close();await app.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
