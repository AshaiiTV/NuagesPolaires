'use strict';
const assert=require('node:assert/strict');
const {engine,touchOptions}=require('./helpers/ux-browser');
const {createLocalApp}=require('./helpers/local-app');
const {places,regions,siteGroups}=require('../assets/js/atlas-lieux');

const points='[data-place][data-live=yes]:visible',sites='[data-site-pin]:visible';
const titles='[data-world-place]:visible';
const settle=root=>root.evaluate(async()=>{
  await document.fonts.ready;
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
});

async function overview(root){
  await root.locator('[data-world-place=foret]').waitFor();
  await settle(root);
  assert.equal(await root.getAttribute('data-active-region'),'world');
  assert.equal(await root.locator(points+','+sites).count(),0);
  // Mesurer le texte une fois les polices chargées. Le cadre utile est celui
  // de la carte embarquée et peut différer de la largeur de la page.
  const rows=await root.locator(titles).evaluateAll(nodes=>nodes.map(el=>{
    const key=el.dataset.worldPlace;
    const view=el.closest('.np-at-view').getBoundingClientRect();
    const range=document.createRange();
    range.selectNodeContents(el);
    const {left,right,top,bottom}=range.getBoundingClientRect();
    return {key:key==='north'?'nord':key,left,right,top,bottom,
      inside:!!el.innerText.trim()&&left<right&&top<bottom&&left>=view.left-1&&right<=view.right+1&&
        top>=view.top-1&&bottom<=view.bottom+1,
      clickable:el.contains(document.elementFromPoint((left+right)/2,(top+bottom)/2))};
  }));
  assert.deepEqual(rows.map(row=>row.key).sort(),Object.keys(siteGroups).sort());
  for(const [i,a] of rows.entries()){
    assert.ok(a.inside,'Titre hors cadre '+a.key);
    for(const b of rows.slice(i+1)){
      assert.ok(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top,
        'Titres superposés '+a.key+' / '+b.key);
    }
    assert.ok(a.clickable,'Titre inaccessible '+a.key);
  }
}

async function regional(root,key,full,atMax=false){
  await settle(root);
  assert.equal(await root.getAttribute('data-active-region'),key);
  assert.equal(await root.locator('.np-at-heading h1').innerText(),regions[key].name);
  assert.equal(await root.locator(titles).count(),0);
  const markers=await root.locator(points).evaluateAll(nodes=>nodes.map(n=>n.dataset.place));
  const nearby=await root.locator(sites).evaluateAll(nodes=>nodes.map(n=>n.dataset.sitePin));
  // Le zoom peut sortir des lieux du cadre. Il ne doit pas introduire ceux d’une autre région.
  if(!atMax){
    assert.ok(markers.length,'Aucun repère central dans '+key);
    if(full)assert.ok(nearby.length,'Aucun petit lieu dans '+key);
  }
  assert.ok(markers.every(id=>places[id]?.region===key),'Repère étranger à '+key);
  assert.ok(nearby.every(id=>full&&siteGroups[key].includes(id)),'Lieu inattendu dans '+key);
}

(async()=>{
  const app=await createLocalApp({httpPreview:true,regionalFog:true});
  const errors=[];
  let browser;
  try{
    browser=await engine.launch();
    for(const mobile of [false,true]){
      const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1280,height:840},
        ...touchOptions(mobile),reducedMotion:'reduce',locale:'fr-FR',serviceWorkers:'block'});
      page.setDefaultTimeout(40000);
      page.on('pageerror',err=>errors.push(err.message));
      await page.route('**/*',route=>new URL(route.request().url()).origin===app.origin?route.continue():route.abort());
      await page.context().addCookies([{name:'np_session',value:(await app.cookie('admin')).slice('np_session='.length),
        url:app.origin,httpOnly:true,sameSite:'Strict'}]);
      const press=button=>mobile?button.tap():button.click();
      await page.goto(app.origin+'/#cartes');
      const map=page.locator('#cartes.active [data-engine=three][data-central=foret]');
      const forest=map.locator('[data-region=foret]');
      async function initial(){
        await forest.waitFor();
        await settle(map);
        assert.equal(await forest.innerText(),regions.foret.name);
        assert.equal(await map.locator(points+','+sites).count(),0);
        assert.equal(await map.locator('[data-site-pin],[data-rp-status]').count(),0);
      }
      await initial();
      await press(forest);
      await regional(map,'foret',false);
      assert.equal(await map.locator('[data-place][data-live=yes] span:visible').count(),5);
      await press(map.locator('[data-action=back]'));
      await initial();

      await page.goto(app.origin+'/#database/atlas');
      const admin=page.frameLocator('#np-admin-atlas iframe[data-defog-frame]').locator('[data-atlas][data-engine=three]');
      await admin.locator('[data-visit=s55]').waitFor({state:'attached'});
      await overview(admin);
      const zoom=admin.locator('[data-action=zoom-in]');
      for(let step=0;step<16&&await zoom.isEnabled();step++){
        await press(zoom);
        await settle(admin);
        assert.ok(await admin.locator(titles).count(),'Aucun titre régional pendant le zoom');
        assert.equal(await admin.locator(points+','+sites).count(),0,'Repères locaux prématurés');
      }
      await press(admin.locator('[data-action=world]'));
      await overview(admin);
      await press(admin.locator('[data-world-place=foret]'));
      await regional(admin,'foret',true);
      for(let step=0;step<16&&await zoom.isEnabled();step++)await press(zoom);
      assert.ok(await zoom.isDisabled(),'Zoom maximal inaccessible');
      await regional(admin,'foret',true,true);
      assert.ok(await admin.locator('[data-place="9"][data-live=yes] span:visible').count(),'Perte du repère central au zoom maximal');
      await press(admin.locator('[data-action=back]'));
      await overview(admin);
      await page.context().close();
    }
    assert.ok(!app.requests.some(r=>['atlas_reveal','atlas_conceal','atlas_progress','atlas_explore'].includes(r.action)));
    assert.deepEqual(errors,[]);
    assert.deepEqual(app.errors,[]);
    console.log('Atlas · titres du monde, repères régionaux, zoom maximal et retour sur ordinateur et mobile.');
  }finally{await browser?.close();await app.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
