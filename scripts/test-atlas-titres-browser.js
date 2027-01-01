'use strict';
const assert=require('node:assert/strict');
const {engine,touchOptions}=require('./helpers/ux-browser');
const {createLocalApp}=require('./helpers/local-app');
const {places,regions,siteGroups,siteParents}=require('../assets/js/atlas-lieux');
const forums=require('../netlify/functions/_shared/np-lieux.json');

const points='[data-place][data-live=yes]:visible',sites='[data-site-pin]:visible';
const titles='[data-world-place]:visible';
const settle=root=>root.evaluate(async el=>{
  await document.fonts.ready;
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
  const transitions=el.querySelector('.np-at-pins').getAnimations({subtree:true})
    .filter(a=>a.transitionProperty==='opacity');
  await Promise.allSettled(transitions.map(a=>a.finished));
});

// Playwright considère un élément transparent comme visible. Mesurer le texte
// rendu et tenir compte des fondus appliqués au bouton ou à ses parents.
async function names(root){
  await settle(root);
  const rows=await root.locator('.np-at-pins :is([data-world-place],[data-site-pin],[data-place]) span').evaluateAll(nodes=>nodes.flatMap(el=>{
    const pin=el.closest('button');
    let opacity=1;
    for(let n=el;n;n=n.parentElement)opacity*=Number(getComputedStyle(n).opacity);
    if(opacity<.05||getComputedStyle(el).visibility!=='visible'||!el.getClientRects().length)return [];
    const view=pin.closest('.np-at-view').getBoundingClientRect();
    const range=document.createRange();
    range.selectNodeContents(el);
    const {left,right,top,bottom}=range.getBoundingClientRect();
    const {worldPlace,place,sitePin}=pin.dataset;
    if(worldPlace){
      for(const node of [pin,el]){
        const style=getComputedStyle(node);
        if(parseFloat(style.borderTopWidth)>0&&style.backgroundImage!=='none')
          throw new Error('Cartouche de région encore présent');
      }
    }
    return [{key:worldPlace||sitePin||place,world:!!worldPlace,left,right,top,bottom,opacity,
      inside:!!el.innerText.trim()&&left<right&&top<bottom&&left>=view.left-1&&right<=view.right+1&&
        top>=view.top-1&&bottom<=view.bottom+1}];
  }));
  for(const [i,a] of rows.entries()){
    assert.ok(a.inside,'Titre hors cadre '+a.key);
    for(const b of rows.slice(i+1)){
      assert.ok(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top,
        'Titres superposés '+a.key+' / '+b.key);
    }
  }
  const world=rows.filter(r=>r.world),local=rows.filter(r=>!r.world);
  assert.ok(world.length<=1,'Plusieurs titres de région simultanés');
  const parents=local.map(r=>siteParents[r.key]||places[r.key]?.region);
  assert.ok(parents.every(Boolean)&&new Set(parents).size<=1,'Plusieurs régions de détail simultanées');
  return {world,local};
}

async function overview(root){
  await root.locator('[data-world-place=foret]').waitFor();
  await settle(root);
  assert.equal(await root.getAttribute('data-active-region'),'world');
  assert.equal(await root.locator(points+','+sites).count(),0);
  assert.equal(await root.locator('.np-at-leaders').count(),0,'Traits de légende résiduels');
  const keys=await root.locator(titles).evaluateAll(nodes=>nodes.map(el=>
    el.dataset.worldPlace==='north'?'nord':el.dataset.worldPlace));
  assert.deepEqual(keys.sort(),Object.keys(siteGroups).sort());
  for(const forum of forums){
    const region=places.find(p=>p.key===forum.lieux[0].key).region;
    assert.equal(await root.locator('[data-world-place='+region+'] span').textContent(),forum.name);
    for(const lieu of forum.lieux){
      const place=places.find(p=>p.key===lieu.key);
      assert.equal(place.region,region);
      assert.equal(await root.locator('[data-place="'+place.id+'"] span').textContent(),lieu.name);
    }
  }
  assert.deepEqual(await names(root),{world:[],local:[]},'Le panorama au repos doit rester dégagé');
}

// Tester le point réellement visé, même si le milieu du panorama est en pleine eau.
async function zoomAt(root,key){
  for(let i=0;i<2;i++){
    await root.locator('.np-at-view').evaluate((view,key)=>{
      const box=view.querySelector('[data-world-place='+key+']').getBoundingClientRect();
      view.dispatchEvent(new WheelEvent('wheel',{clientX:box.left+box.width/2,clientY:box.top+box.height/2,
        deltaY:-118,bubbles:true,cancelable:true}));
    },key);
    await settle(root);
  }
  return names(root);
}

async function regional(root,key,full,atMax=false){
  const labels=await names(root);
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
  return labels.local;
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
      await page.mouse.move(0,0);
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
      const local=await regional(map,'foret',false);
      assert.equal(await map.locator(points).count(),5);
      assert.ok(local.length,'Le clic doit faire apparaître des noms dans la forêt');
      await press(map.locator('[data-action=back]'));
      await initial();

      await page.mouse.move(0,0);
      await page.goto(app.origin+'/#database/atlas');
      const admin=page.frameLocator('#np-admin-atlas iframe[data-defog-frame]').locator('[data-atlas][data-engine=three]');
      await admin.locator('[data-visit=s55]').waitFor({state:'attached'});
      await overview(admin);
      const zoom=admin.locator('[data-action=zoom-in]');
      let regionsSeen=false;
      for(let step=0;step<16&&await zoom.isEnabled();step++){
        await press(zoom);
        const {world,local}=await names(admin);
        if(world.length&&!local.length)regionsSeen=true;
        if(local.length)assert.ok(regionsSeen,'Les régions doivent apparaître avant leurs lieux');
      }
      assert.ok(regionsSeen,'Aucun titre régional pendant le zoom');
      for(const key of ['north','foret']){
        await press(admin.locator('[data-action=world]'));
        await overview(admin);
        const mid=await zoomAt(admin,key);
        assert.deepEqual(mid.world.map(p=>p.key),[key],'Le titre doit suivre le point de zoom');
        assert.equal(mid.local.length,0);
        const close=await zoomAt(admin,key);
        if(key==='foret'){
          assert.equal(close.world.length,0);
          assert.ok(close.local.some(p=>p.key==='9'||p.key==='6'),'Le zoom doit révéler les lieux de la forêt');
        }else{
          assert.ok(close.local.every(p=>siteParents[p.key]==='nord'),'Un autre secteur empiète sur le lac');
        }
      }
      await press(admin.locator('[data-action=world]'));
      await overview(admin);
      await press(admin.locator('[data-world-place=foret]'));
      await regional(admin,'foret',true);
      for(let step=0;step<16&&await zoom.isEnabled();step++){
        await press(zoom);
        await regional(admin,'foret',true,true);
      }
      assert.ok(await zoom.isDisabled(),'Zoom maximal inaccessible');
      const focused=await regional(admin,'foret',true,true);
      assert.ok(focused.some(p=>p.key==='9'&&p.opacity>.5),'Perte du repère central au zoom maximal');
      await press(admin.locator('[data-action=back]'));
      await overview(admin);
      await page.context().close();
    }
    assert.ok(!app.requests.some(r=>['atlas_reveal','atlas_conceal','atlas_progress','atlas_explore'].includes(r.action)));
    assert.deepEqual(errors,[]);
    assert.deepEqual(app.errors,[]);
    console.log('Atlas · panorama dégagé, noms au zoom, clic régional et retour sur ordinateur et mobile.');
  }finally{await browser?.close();await app.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
