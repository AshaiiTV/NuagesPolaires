'use strict';
const assert=require('node:assert/strict');
const {engine,chromium,touchOptions}=require('./helpers/ux-browser');
const {createLocalApp}=require('./helpers/local-app');
const {ids}=require('./pack-atlas');

async function exercise(browser,app,mobile){
  const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:840},
    ...touchOptions(mobile),reducedMotion:'reduce',locale:'fr-FR',serviceWorkers:'block'});
  try{
    const errors=[];
    await context.route('**/*',route=>new URL(route.request().url()).origin===app.origin?route.continue():route.abort());
    await context.addCookies([{name:'np_session',value:(await app.cookie('alice')).slice('np_session='.length),
      url:app.origin,httpOnly:true,sameSite:'Strict'}]);
    const page=await context.newPage();
    page.on('pageerror',err=>errors.push(err.message));
    await page.goto(app.origin+'/#cartes');
    const root=page.locator('#cartes.active [data-atlas][data-engine="three"][data-zones~="z5"]');
    const view=root.locator('.np-at-view');
    await view.waitFor({timeout:45000});
    const press=async b=>mobile?b.tap():b.click();
    async function visit(key){
      await press(root.locator('[data-action="regions"]'));
      await press(root.locator('[data-visit="'+key+'"]'));
    }
    // Deux repères projetés en permanence par le moteur, même loin du centre.
    async function projection(){
      return view.evaluate(async el=>{
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        return ['0','12'].map(id=>{
          const transform=el.querySelector('[data-place="'+id+'"]').style.transform;
          return transform.match(/translate3d\(([-.\d]+)px,\s*([-.\d]+)px/).slice(1).map(Number);
        });
      });
    }
    function check(before,after,start,end,scale){
      for(let i=0;i<2;i++){
        const [x,y]=before[i], [u,v]=after[i];
        const error=Math.hypot(u-end[0]-(x-start[0])*scale,v-end[1]-(y-start[1])*scale);
        assert.ok(error<2.5,'Écart de projection de '+error.toFixed(2)+' pixels');
      }
    }
    await visit('world');
    await view.scrollIntoViewIfNeeded();
    const box=await view.boundingBox();
    const x=Math.round(box.x+box.width*.56),y=Math.round(box.y+box.height*.52);
    const pivot=[x-box.x,y-box.y];
    const before=await projection();
    if(mobile){
      const cdp=await context.newCDPSession(page);
      try{
        const touch=(type,gap,dx=0,dy=0)=>cdp.send('Input.dispatchTouchEvent',{
          type,touchPoints:gap?[{x:x+dx-gap,y:y+dy,id:1},{x:x+dx+gap,y:y+dy,id:2}]:[]
        });
        await touch('touchStart',40);
        for(let i=1;i<=5;i++)await touch('touchMove',40+i*8,i*3,-i*4);
        await touch('touchEnd',0);
        check(before,await projection(),pivot,[pivot[0]+15,pivot[1]-20],2);
      }finally{await cdp.detach();}
    }else{
      await page.mouse.move(x,y);
      await view.evaluate(el=>el.addEventListener('wheel',()=>el.dataset.turns=String(+(el.dataset.turns||0)+1)));
      await page.mouse.wheel(0,-120);
      await page.mouse.wheel(0,-120);
      await root.locator('.np-at-view[data-turns="2"]').waitFor();
      const zoomed=await projection();
      // Firefox et Chromium ne délivrent pas le même delta pour un cran.
      const gap=([[x,y],[u,v]])=>Math.hypot(u-x,v-y);
      const ratio=gap(zoomed)/gap(before);
      assert.ok(ratio>1.6&&ratio<2.8);
      check(before,zoomed,pivot,pivot,ratio);
      await page.mouse.down();
      await page.mouse.move(x+72,y-45,{steps:4});
      await page.mouse.up();
      const panned=await projection();
      check(zoomed,panned,pivot,[pivot[0]+72,pivot[1]-45],1);
      await view.press('ArrowRight');
      check(panned,await projection(),[0,0],[-box.width*.22,0],1);
      const angle=await root.getAttribute('data-angle');
      await view.press('Shift+ArrowLeft');
      assert.notEqual(await root.getAttribute('data-angle'),angle);
    }
    assert.equal(await root.getAttribute('data-active-region'),'world');
    assert.ok(+(await root.getAttribute('data-zoom'))>1);
    await visit('z3');
    for(let i=0;i<10&&await root.getAttribute('data-active-region')!=='world';i++){
      await press(root.locator('[data-action="zoom-out"]'));
      assert.notEqual(await root.getAttribute('data-active-region'),'','Retour intempestif au centre');
    }
    assert.equal(await root.getAttribute('data-active-region'),'world');
    assert.equal(await root.getAttribute('data-horizon'),'0');
    assert.deepEqual(errors,[]);
    console.log('Atlas · '+(mobile?'pincement et déplacement simultanés':'molette, glissement et clavier')+' · ancrage et retour au panorama');
  }finally{await context.close();}
}

(async()=>{
  const app=await createLocalApp({httpPreview:true});
  let browser;
  try{
    for(const id of ids)await app.seed('np_atlas_'+id,true);
    browser=await engine.launch();
    await exercise(browser,app,false);
    if(engine===chromium)await exercise(browser,app,true);
    assert.ok(!app.requests.some(r=>r.action==='atlas_reveal'||r.name==='atlas-admin'));
    assert.deepEqual(app.errors,[]);
  }finally{await browser?.close();await app.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
