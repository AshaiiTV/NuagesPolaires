'use strict';
const assert=require('node:assert/strict');
const {engine}=require('./helpers/ux-browser');
const {createLocalApp}=require('./helpers/local-app');
const {siteTitles}=require('./helpers/atlas-sample');
const {siteIds,ids}=require('./pack-atlas');
const {siteGroups}=require('../assets/js/atlas-lieux');
const marais=['s51','s52','s53','s54','s55'];
const capture=process.env.NP_ATLAS_SITE_SHOTS==='1';

// Le moteur du navigateur de capture reçoit son éclairage sans réintroduire
// de commandes privées dans la carte publique. Les tests ordinaires gardent le cycle réel.
function prepareCapture(){
  Object.defineProperty(window,'NPAtlas3D',{configurable:true,set(engine){
    Object.defineProperty(window,'NPAtlas3D',{configurable:true,writable:true,value:engine});
    const {create}=engine;
    engine.create=(canvas,...args)=>{
      const model=create(canvas,...args);
      if(canvas.closest('#cartes')){
        const {setLight,setClimate}=model;
        model.setLight=()=>setLight(window.atlasCaptureNight?1:0,0);
        model.setClimate=()=>setClimate('summer','clear',true);
      }
      return model;
    };
  }});
}

(async()=>{
  const app=await createLocalApp({httpPreview:true});
  let browser;
  const fetched=[],errors=[],privateCalls=[];
  try {
    browser=await engine.launch();
    const ctx=await browser.newContext({viewport:{width:1280,height:840},reducedMotion:'reduce',
      locale:'fr-FR',serviceWorkers:'block'});
    await ctx.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.origin!==app.origin)return route.abort();
      if(url.pathname.endsWith('/atlas-admin'))privateCalls.push(url.pathname);
      if(url.pathname.endsWith('/atlas-nord'))fetched.push(url.searchParams.get('zone')||'nord');
      return route.continue();
    });
    // Le même MJ consulte sa carte publique et confirme les découvertes dans un autre onglet.
    await ctx.addCookies([{name:'np_session',value:(await app.cookie('mj')).split('=')[1],
      url:app.origin,httpOnly:true,sameSite:'Strict'}]);
    const page=await ctx.newPage();
    if(capture)await page.addInitScript(prepareCapture);
    page.setDefaultTimeout(25000);
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
    page.on('console',m=>{if(/Shader Error|INVALID_OPERATION|WebGL: CONTEXT_LOST/i.test(m.text()))errors.push(m.text());});
    await page.goto(app.origin+'/#cartes');
    const sel='#cartes.active [data-atlas][data-engine="three"]';
    const root=page.locator(sel);
    const checkPublic=async()=>{
      await root.waitFor();
      assert.equal(new URL(page.url()).hash,'#cartes');
      assert.equal(await page.locator('#cartes').locator([
        '.np-at-expeditions','.np-at-discovery','[data-expedition]','[data-reveal-zone]',
        '.np-at-admin-bar','[data-atlas-defog]','[data-defog-frame]','[data-rp-prompt]',
        '[data-rp-reveal]','[data-rp-conceal]','[data-action=clock]','.np-at-sky-panel',
        '[data-weather-choice]','[data-season-choice]','.np-at-forecast'
      ].join(',')).count(),0,'Aucun outil de gestion, même masqué, sur la carte publique');
      assert.equal(await root.getAttribute('data-cycle'),'auto');
      assert.deepEqual(privateCalls,[]);
    };
    const sync=()=>page.evaluate(()=>window.dispatchEvent(new Event('online')));
    await checkPublic();
    const operator=await ctx.newPage();
    operator.on('pageerror',e=>errors.push(e.message));
    await operator.goto(app.origin+'/#panel-mj');
    const panel=operator.locator('#panel-mj.active .np-at-discovery');
    const scene=root.locator('.np-at-scene');
    const shot=async key=>{
      if(!capture)return;
      await page.waitForTimeout(320);
      await scene.screenshot({path:'test-results/sites/'+key+'.jpg',quality:92});
    };
    const select=panel.locator('[data-expedition-zone]');
    const numbers=id=>select.locator('optgroup').filter({has:operator.locator('option[value="'+id+'"]')})
      .locator('option').evaluateAll(options=>options.map(opt=>opt.text.split(' · ')[0]));
    const reveal=async id=>{
      if(!await select.isVisible())await panel.locator('summary').click();
      await select.selectOption(id);
      await panel.locator('[data-expedition="reveal"]').click();
      assert.ok(!fetched.includes(id),'La demande de confirmation ne dévoile rien');
      await panel.locator('[data-expedition="confirm"]').click();
      await panel.locator('option[value="'+id+'"]').waitFor({state:'detached'});
      await sync();
      await page.locator(sel+'[data-sites~="'+id+'"]').waitFor();
    };
    await panel.locator('summary').click();
    assert.deepEqual(fetched,[]);
    assert.equal(await select.locator('option[value^="s"]').count(),25);
    assert.deepEqual(await numbers('s01'),['Piste 1','Piste 2','Piste 3','Piste 4','Piste 5']);
    assert.deepEqual(await numbers('s51'),Array.from({length:10},(_,i)=>'Piste '+(i+1)));
    await reveal('s01');
    assert.deepEqual(fetched,['s01']);
    assert.deepEqual(await numbers('s02'),['Piste 2','Piste 3','Piste 4','Piste 5']);
    assert.equal(await root.locator('[data-visit^="s"]').count(),1);
    assert.ok(!(await root.textContent()).includes(siteTitles.s02));
    async function visit(id,prefix=''){
      await root.locator('[data-action="regions"]').click();
      await root.locator('[data-visit="'+id+'"]').click();
      await page.locator(sel+'[data-active-region="'+id+'"]').waitFor();
      if(siteTitles[id])assert.equal(await root.locator('h1').innerText(),siteTitles[id]);
      await shot(prefix+(page.viewportSize().width<500?'mobile-':'')+id);
    }
    await visit('s01');
    assert.deepEqual(siteGroups.marais.slice(5),marais);
    const open=['s01'];
    // Commencer au milieu des cinq nouvelles pistes, sans ouvrir les voisines.
    for(const id of ['s53','s55','s51','s54','s52']){
      await reveal(id);
      open.push(id);
      assert.deepEqual(fetched,open);
      assert.equal(await root.getAttribute('data-sites'),[...open].sort().join(' '));
      const markup=await root.innerHTML();
      for(const hidden of marais.filter(key=>!open.includes(key)))assert.ok(!markup.includes(siteTitles[hidden]));
      await checkPublic();
      await visit(id,'decouverte-');
    }
    await operator.close();
    // Une correction RP extérieure doit retirer le lieu actif et lui seul, sans recharger.
    await app.seed('np_atlas_s52',false);
    await sync();
    const remaining=open.filter(id=>id!=='s52').sort();
    await page.locator(sel+'[data-sites="'+remaining.join(' ')+'"]').waitFor();
    assert.notEqual(await root.getAttribute('data-active-region'),'s52');
    assert.equal(await root.locator('[data-visit=s52],[data-replay=s52],[data-site-pin=s52]').count(),0);
    assert.ok(!(await root.innerHTML()).includes(siteTitles.s52));
    assert.deepEqual(await page.evaluate(()=>Object.keys(window.NPAtlasZones).sort()),remaining);
    await checkPublic();
    await visit('s55','correction-');
    for(const id of ids)await app.seed('np_atlas_'+id,true);
    await sync();
    await page.locator(sel+'[data-zones~="z5"]').waitFor();
    assert.deepEqual(fetched.filter(id=>id.startsWith('s')),open);
    for(const id of siteIds)if(!remaining.includes(id))await app.seed('np_atlas_'+id,true);
    await sync();
    await page.locator(sel+'[data-sites="'+siteIds.join(' ')+'"]').waitFor({timeout:45000});
    assert.deepEqual([...new Set(fetched)].sort(),[...ids,...siteIds].sort());
    assert.equal(siteIds.length,55);
    assert.equal(await root.locator('[data-visit^="s"]').count(),siteIds.length);
    assert.equal(await root.locator('[data-replay^="s"]').count(),siteIds.length);
    await checkPublic();
    await root.locator('[data-action="regions"]').click();
    const filter=root.locator('[data-site-filter]');
    assert.equal(await filter.locator('option').count(),Object.keys(siteGroups).length+1);
    for(const [parent,group] of Object.entries(siteGroups)){
      await filter.selectOption(parent);
      const visible=await root.locator('[data-visit]:visible').evaluateAll(rows=>rows.map(r=>r.dataset.visit));
      assert.deepEqual(visible,group);
      assert.equal(await root.locator('[data-replay]:visible').count(),group.length);
    }
    await root.locator('[data-action="close-regions"]').click();
    await visit('world');
    for(const id of capture?siteIds:['s03','s10','s11','s20','s23','s32','s35','s47','s50',...marais])await visit(id);
    if(capture){
      await page.evaluate(()=>{window.atlasCaptureNight=true;});
      for(const id of ['world',...siteIds])await visit(id,'night-');
    }
    await page.setViewportSize({width:390,height:844});
    await root.locator('[data-action="regions"]').click();
    await filter.selectOption('z5');
    await root.locator('[data-visit="s50"]').click();
    await page.locator(sel+'[data-active-region="s50"]').waitFor();
    await shot('mobile-s50');
    await root.locator('[data-action="regions"]').click();
    await filter.selectOption('marais');
    assert.equal(await root.locator('[data-visit]:visible').count(),10);
    await root.locator('[data-visit="s55"]').click();
    await page.locator(sel+'[data-active-region="s55"]').waitFor();
    await shot('mobile-s55');
    await checkPublic();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    assert.deepEqual(errors,[]);
    assert.deepEqual(app.errors,[]);
    console.log('Atlas · 55 lieux publics après découverte, cinq nouvelles pistes indépendantes du Marais, correction de la brume et visites sur ordinateur et mobile.');
  }finally{await browser?.close();await app.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
