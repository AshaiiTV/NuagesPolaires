'use strict';
const assert=require('node:assert/strict');
const {engine}=require('./helpers/ux-browser');
const {createLocalApp}=require('./helpers/local-app');
const {titles,siteTitles}=require('./helpers/atlas-sample');
const {siteIds,ids}=require('./pack-atlas');

const atlas='[data-atlas][data-engine="three"]';
const frame='#np-admin-atlas iframe[data-defog-frame]';
const key=zone=>zone==='nord'?'north':zone;
const title=zone=>titles[zone]||siteTitles[zone];
const mutation=req=>req.method()==='POST'&&req.url().endsWith('/.netlify/functions/db')&&
  ['atlas_conceal','atlas_reveal'].includes(req.postDataJSON().action);

(async()=>{
  const app=await createLocalApp({httpPreview:true});
  const errors=[],writes=[];
  let browser;
  async function visit(role,hash){
    const page=await browser.newPage({viewport:{width:1280,height:840},hasTouch:role==='admin',
      locale:'fr-FR',reducedMotion:'reduce',serviceWorkers:'block'});
    page.setDefaultTimeout(45000);
    page.on('pageerror',err=>errors.push(err.message));
    await page.route('**/*',route=>{
      const req=route.request();
      if(new URL(req.url()).origin!==app.origin)return route.abort();
      if(mutation(req))writes.push({role,...req.postDataJSON()});
      return route.continue();
    });
    await page.context().addCookies([{name:'np_session',value:(await app.cookie(role)).slice('np_session='.length),
      url:app.origin,httpOnly:true,sameSite:'Strict'}]);
    await page.goto(app.origin+'/'+hash);
    await page.locator('#s-app.active').waitFor();
    await page.locator('#db-loader').waitFor({state:'detached'});
    return page;
  }
  async function select(root,zone){
    await root.locator('[data-action=regions]').click();
    await root.locator('[data-visit="'+key(zone)+'"]').click();
    await root.locator('h1').filter({hasText:title(zone)}).waitFor();
  }
  try{
    const initial=['nord','z1','z5','s03','s09','s11','s12','s50'];
    const progress={routes:{s11:{stage:2},s12:{stage:1}}};
    for(const zone of initial)await app.seed('np_atlas_'+zone,true);
    await app.seed('np_atlas_progress',progress);
    browser=await engine.launch();
    const player=await visit('alice','#cartes');
    const normal=player.locator('#cartes.active '+atlas);
    const admin=await visit('admin','#database/atlas');
    const view=admin.frameLocator(frame),privateMap=view.locator(atlas);
    const dialog=view.locator('dialog[data-rp-prompt]');
    const state=expected=>view.locator('[data-rp-status][data-state="'+expected+'"]').waitFor();
    const press=btn=>admin.viewportSize().width<600?btn.tap():btn.click();
    const reloads=[];
    player.on('framenavigated',f=>{if(f===player.mainFrame())reloads.push(f.url());});

    async function checkMap(hidden){
      // Déclencher la même lecture que lors d'une reconnexion, sans rechargement.
      await player.evaluate(()=>window.dispatchEvent(new Event('online')));
      const open=initial.filter(zone=>!hidden.includes(zone));
      await player.waitForFunction(({atlas,open})=>{
        const el=document.querySelector('#cartes.active '+atlas);
        if(!el)return false;
        const list=prefix=>open.filter(z=>z.startsWith(prefix)).join(' ');
        return (el.dataset.north==='open')===open.includes('nord')&&
          (el.dataset.zones||'')===list('z')&&(el.dataset.sites||'')===list('s');
      },{atlas,open});
      assert.deepEqual(reloads,[],'La carte doit se corriger dans la page déjà ouverte');
      assert.equal(await normal.locator('[data-rp-conceal],[data-rp-prompt]').count(),0);
      for(const zone of hidden){
        const id=key(zone);
        assert.notEqual(await normal.getAttribute('data-active-region'),id);
        assert.equal(await normal.locator('[data-visit="'+id+'"],[data-replay="'+id+'"],'+
          '[data-world-place="'+id+'"],[data-site-pin="'+id+'"]').count(),0,'Repère résiduel '+zone);
      }
      if(hidden.includes('nord'))assert.equal(await normal.locator('[data-action=north]:visible').count(),0);
      assert.deepEqual((await normal.locator('[data-visit]').evaluateAll(rows=>rows.map(b=>b.dataset.visit)))
        .filter(id=>!['world','home'].includes(id)).sort(),open.map(key).sort());
      assert.equal(await privateMap.getAttribute('data-north'),'open');
      assert.equal(await privateMap.getAttribute('data-zones'),ids.slice(1).join(' '));
      assert.equal(await privateMap.getAttribute('data-sites'),siteIds.join(' '));
      assert.equal(await privateMap.locator('[data-visit^=s]').count(),siteIds.length);
      assert.deepEqual((await app.read('np_atlas_progress')).value,progress);
    }

    async function change(zone,action='conceal',cancel=false){
      await state(action==='conceal'?'open':'hidden');
      const before=writes.length;
      const trigger=view.locator('[data-rp-'+action+']');
      await press(trigger);
      await dialog.waitFor();
      assert.ok((await dialog.innerText()).includes(title(zone)),'La confirmation désigne la cible');
      assert.equal(writes.length,before);
      if(cancel){
        await press(dialog.locator('[data-rp-cancel]'));
        await dialog.waitFor({state:'hidden'});
        await state('open');
        assert.equal(writes.length,before);
        return;
      }
      const response=admin.waitForResponse(res=>mutation(res.request()));
      await press(dialog.locator('[data-rp-confirm]'));
      assert.equal((await response).status(),200);
      assert.deepEqual(writes.slice(before),[{role:'admin',action:'atlas_'+action,zone}]);
      await dialog.waitFor({state:'hidden'});
      await state(action==='conceal'?'hidden':'open');
      assert.equal(await privateMap.getAttribute('data-active-region'),key(zone));
    }

    await privateMap.locator('[data-visit=s50]').waitFor({state:'attached'});
    await checkMap([]);
    await select(normal,'s11');
    await select(privateMap,'s11');
    await change('s11','conceal',true);
    await checkMap([]);
    await change('s11');
    await checkMap(['s11']);

    await select(normal,'s12');
    await select(privateMap,'z1');
    await change('z1');
    await checkMap(['s11','z1','s12']);
    await select(privateMap,'s12');
    await state('locked');
    assert.equal(await view.locator('[data-rp-conceal]:visible').count(),0);
    await select(privateMap,'z1');
    await change('z1','reveal');
    await checkMap(['s11']);

    // Au toucher, le lac doit aussi refermer le passage vers la seconde région.
    await admin.setViewportSize({width:390,height:844});
    await select(normal,'s50');
    await select(privateMap,'nord');
    await change('nord');
    await checkMap(['s11','nord','z5','s09','s50']);
    await select(privateMap,'s50');
    await state('locked');
    assert.equal(writes.length,4);
    assert.deepEqual(errors,[]);
    assert.deepEqual(app.errors,[]);
    console.log('Atlas admin · Annulation, brume sur un lieu, réouverture de la région et retrait du nord sur une carte joueur ouverte.');
  }finally{await browser?.close();await app.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
