'use strict';
const assert=require('node:assert/strict');
const {engine,touchOptions}=require('./helpers/ux-browser');
const {createLocalApp}=require('./helpers/local-app');
const {titles,siteTitles}=require('./helpers/atlas-sample');
const {siteParents,siteGroups,regions}=require('../assets/js/atlas-lieux');

const frame='#np-admin-atlas iframe[data-defog-frame]';
const atlas='[data-atlas][data-engine="three"]';
const isReveal=req=>req.method()==='POST'&&req.url().endsWith('/.netlify/functions/db')&&
  req.postDataJSON().action==='atlas_reveal';

(async()=>{
  const app=await createLocalApp({httpPreview:true});
  const errors=[],writes=[],playerScenes=[];
  let browser,deny=false;
  const campaign=()=>app.sql`SELECT key,value FROM np_store WHERE key LIKE 'np_atlas_%' ORDER BY key`;
  async function visit(role,hash,mobile=false){
    const page=await browser.newPage({
      viewport:mobile?{width:390,height:844}:{width:1280,height:840},
      ...touchOptions(mobile),locale:'fr-FR',reducedMotion:'reduce',serviceWorkers:'block'
    });
    page.setDefaultTimeout(45000);
    page.on('pageerror',err=>errors.push(err.message));
    await page.route('**/*',route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.origin!==app.origin)return route.abort();
      if(role==='alice'&&url.pathname.endsWith('/atlas-nord'))playerScenes.push(url.searchParams.get('zone')||'nord');
      if(isReveal(req)){
        writes.push(req.postDataJSON());
        // Même un corps qui annonce une découverte ne vaut rien si la requête est refusée.
        if(deny)return route.fulfill({status:403,json:{ok:true,discovered:false,canManage:true,zones:['z1'],progress:{},pending:[]}});
      }
      return route.continue();
    });
    await page.context().addCookies([{name:'np_session',value:(await app.cookie(role)).slice('np_session='.length),
      url:app.origin,httpOnly:true,sameSite:'Strict'}]);
    await page.goto(app.origin+'/'+hash);
    await page.locator('#s-app.active').waitFor();
    await page.locator('#db-loader').waitFor({state:'detached'});
    return page;
  }
  async function admin(mobile=false){
    const page=await visit('admin','#database/atlas',mobile);
    const view=page.frameLocator(frame),root=view.locator(atlas);
    const prompt=view.locator('dialog[data-rp-prompt]');
    const press=locator=>mobile?locator.tap():locator.click();
    const state=key=>view.locator('[data-rp-status][data-state="'+key+'"]').waitFor();
    const active=key=>view.locator(atlas+'[data-active-region="'+key+'"]').waitFor();
    async function select(key){
      await press(root.locator('[data-action=regions]'));
      await press(root.locator('[data-visit="'+key+'"]'));
      await active(key);
    }
    async function prepare(key){
      await state('hidden');
      const count=writes.length;
      await press(view.locator('[data-rp-reveal]'));
      await prompt.waitFor();
      assert.ok((await prompt.innerText()).includes(titles[key]||siteTitles[key]),'La confirmation identifie la destination');
      assert.equal(writes.length,count,'La sélection seule ne révèle rien');
    }
    async function confirm(key){
      const count=writes.length;
      const response=page.waitForResponse(res=>isReveal(res.request()));
      await press(prompt.locator('[data-rp-confirm]'));
      assert.equal((await response).status(),deny?403:200);
      assert.deepEqual(writes.slice(count),[key==='nord'?{action:'atlas_reveal'}:{action:'atlas_reveal',zone:key}]);
      if(!deny){
        await prompt.waitFor({state:'hidden'});
        await state('open');
        assert.equal(await view.locator('[data-rp-reveal]:visible:enabled').count(),0);
      }
    }
    await active('world');
    return {page,view,root,prompt,state,active,select,prepare,confirm};
  }
  try{
    browser=await engine.launch();
    await app.seed('np_atlas_progress',{routes:{s03:{stage:1,pending:true}}});
    const before=await campaign();
    const desk=await admin();
    for(const key of ['z5','s11']){
      await desk.select(key);
      await desk.state('locked');
      assert.equal(await desk.view.locator('[data-rp-reveal]:visible:enabled').count(),0);
    }
    await desk.select('world');
    await desk.root.locator('[data-world-place=z1]').click();
    await desk.active('z1');
    await desk.prepare('z1');
    await desk.prompt.locator('[data-rp-cancel]').click();
    await desk.prompt.waitFor({state:'hidden'});
    assert.deepEqual(writes,[]);
    assert.deepEqual(await campaign(),before);
    deny=true;
    await desk.prepare('z1');
    await desk.confirm('z1');
    await desk.state('error');
    assert.deepEqual(await campaign(),before);
    deny=false;
    await desk.page.reload();
    await desk.active('world');
    await desk.root.locator('[data-world-place=z1]').click();
    await desk.prepare('z1');
    await desk.confirm('z1');
    assert.deepEqual(await campaign(),[...before,{key:'np_atlas_z1',value:true}]);
    // Le relief de contrôle et celui de l’atelier ne cadrent pas les mêmes repères.
    const pin=desk.root.locator('[data-site-pin]:visible').first();
    await pin.waitFor();
    const key=await pin.getAttribute('data-site-pin');
    assert.equal(siteParents[key],'z1');
    await pin.click();
    await desk.active(key);
    if(key!=='s11')await desk.select('s11');
    await desk.prepare('s11');
    await desk.confirm('s11');
    await desk.page.context().close();

    // Une nouvelle session retrouve l'état réel et peut révéler le lac au toucher.
    const mobile=await admin(true);
    await mobile.select('s11');
    await mobile.state('open');
    await mobile.select('s12');
    await mobile.state('hidden');
    await mobile.select('north');
    await mobile.prepare('nord');
    await mobile.confirm('nord');
    await mobile.select('z5');
    await mobile.state('hidden');
    // Les décors géographiques de l’atelier, contrairement aux stubs de CI,
    // permettent de contrôler le placement réel des cinquante cibles au toucher.
    if(process.env.NP_ATLAS_SITE_FIXTURE_DIR&&process.env.NP_ATLAS_FIXTURE_DIR){
      for(const [parent,keys] of Object.entries(siteGroups)){
        if(regions[parent]){
          await mobile.root.locator('[data-action=reset]').tap();
          await mobile.root.locator('[data-region="'+parent+'"]').tap();
        }else await mobile.select(parent==='nord'?'north':parent);
        for(const site of keys){
          const target=mobile.root.locator('[data-site-pin="'+site+'"]');
          await target.waitFor({timeout:4000});
          assert.ok(await target.evaluate(el=>{
            const r=el.getBoundingClientRect();
            return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
          }),'Repère tactile inaccessible '+site);
        }
      }
    }
    await mobile.page.context().close();

    const player=await visit('alice','#cartes');
    const normal=player.locator('#cartes.active '+atlas+'[data-north=open][data-zones="z1"][data-sites="s11"]');
    await normal.waitFor();
    assert.equal(await normal.locator('[data-visit^="s"]').count(),1);
    assert.equal(await normal.locator('[data-rp-reveal],[data-rp-prompt]').count(),0);
    assert.deepEqual([...new Set(playerScenes)].sort(),['nord','s11','z1']);
    assert.deepEqual(writes,[{action:'atlas_reveal',zone:'z1'},{action:'atlas_reveal',zone:'z1'},
      {action:'atlas_reveal',zone:'s11'},{action:'atlas_reveal'}]);
    assert.deepEqual(await campaign(),[{key:'np_atlas_nord',value:true},...before,
      {key:'np_atlas_s11',value:true},{key:'np_atlas_z1',value:true}]);
    assert.deepEqual(errors,[]);
    assert.deepEqual(app.errors,[]);
    console.log('Atlas admin · Prérequis, annulation, refus, région, lieu et lac au toucher. Seules les découvertes confirmées passent dans la carte RP.');
  }finally{await browser?.close();await app.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
