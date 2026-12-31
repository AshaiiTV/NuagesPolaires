'use strict';
const assert=require('node:assert/strict');
const {engine}=require('./helpers/ux-browser');
const {createMapFixture}=require('./helpers/map-fixture');

(async()=>{
  const {local,sync,queue,tree,inn,author,a,b,say,locationOf}=await createMapFixture();
  let browser;
  try {
    const poll=async()=>{
      await local.sql`UPDATE np_mj_channels SET next_poll = now()`;
      await sync.dispatch();
      await sync.handle(new Request('https://test.invalid/', {method:'POST', body:JSON.stringify(queue.shift())}),async()=>{});
    };
    await poll();
    browser=await engine.launch();
    const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
    await ctx.route('**/*',r=>new URL(r.request().url()).origin===local.origin?r.continue():r.abort());
    await ctx.addCookies([{name:'np_session',value:a.split('=')[1],url:local.origin,httpOnly:true}]);
    const p=await ctx.newPage(), errors=[];
    p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(25000);
    await p.goto(local.origin+'/#cartes');
    const label=p.locator('#cartes.active [data-position-label]');
    const see=async name=>{await label.filter({hasText:name}).waitFor(); await p.locator('[data-player-marker]').waitFor();};
    await see('Arbre géant');
    await p.locator('[data-action=locate]').tap();
    const atlas=await p.locator('[data-atlas]').elementHandle();
    assert.equal(await locationOf(b),'taverne');
    const stamp=Date.now();
    say(108,inn,author,'*Je pose ma cape sur le comptoir.*');
    say(109,tree,author,'Je reviendrai bientôt.');
    await poll();
    await see('Taverne');
    assert.equal(await atlas.getAttribute('data-active-region'),'cite');
    const toInn=Date.now();
    say(111,tree,author,'*Je reviens sous les branches.*');
    say(110,inn,author,'*Je regarde le feu.*');
    await poll();
    await see('Arbre géant');
    assert.equal(await atlas.getAttribute('data-active-region'),'foret');
    assert.equal(await atlas.evaluate(el=>el.isConnected),true);
    assert.equal(await locationOf(b),'taverne');
    assert.deepEqual(errors,[]);assert.deepEqual(local.errors,[]);
    console.log('Relève RP simulée, stockage et carte ouverte. Aller vers la taverne en '+(toInn-stamp)+' ms, retour à l’arbre en '+(Date.now()-toInn)+' ms.');
  }finally{await browser?.close();await local.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
