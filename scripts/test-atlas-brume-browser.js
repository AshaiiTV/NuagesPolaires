'use strict';
const assert=require('node:assert/strict');
const {engine}=require('./helpers/ux-browser');
const {createLocalApp}=require('./helpers/local-app');
const {discoveryKey}=require('../assets/js/atlas-lieux');

// Deux comptes, deux documents. Seul le serveur transporte les ouvertures.
(async()=>{
  const app=await createLocalApp({httpPreview:true,regionalFog:true});
  const errors=[],writes=[];
  let browser;
  async function visit(role,hash,mobile=false){
    const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1280,height:840},
      locale:'fr-FR',reducedMotion:'reduce',serviceWorkers:'block'});
    await page.context().addCookies([{name:'np_session',value:(await app.cookie(role)).slice('np_session='.length),
      url:app.origin,httpOnly:true,sameSite:'Strict'}]);
    page.setDefaultTimeout(35000);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(/Shader Error|INVALID_OPERATION|CONTEXT_LOST/i.test(m.text()))errors.push(m.text());});
    await page.route('**/*',route=>{
      const request=route.request(),url=new URL(request.url());
      if(url.origin!==app.origin)return route.abort();
      if(url.pathname.endsWith('/atlas-admin')&&role!=='admin')errors.push('Vue privée');
      if(url.pathname.endsWith('/db')&&request.method()==='POST'){
        const body=request.postDataJSON();
        if(['atlas_reveal','atlas_conceal'].includes(body.action))writes.push([role,body.action,body.zone||'nord']);
      }
      return route.continue();
    });
    await page.goto(app.origin+'/'+hash);
    return page;
  }
  try{
    browser=await engine.launch();
    await app.seed('np_atlas_nord',true);
    const player=await visit('alice','#cartes',true);
    const sel='#cartes.active [data-engine=three]',map=player.locator(sel);
    await player.locator(sel+'[data-central=foret]').waitFor();
    const sync=async extra=>{
      await player.evaluate(()=>window.dispatchEvent(new Event('online')));
      await player.locator(sel+extra).waitFor();
    };
    const admin=await visit('admin','#database/atlas');
    const view=admin.frameLocator('#np-admin-atlas iframe[data-defog-frame]');
    const root=view.locator('[data-engine=three]');
    const status=state=>view.locator('[data-rp-status][data-state='+state+']').waitFor();
    async function select(zone){
      await root.locator('[data-action=regions]').click();
      await root.locator('[data-visit="'+zone+'"]').click();
      await view.locator('[data-active-region="'+zone+'"]').waitFor();
    }
    async function decide(zone,open){
      await status(open?'hidden':'open');
      const count=writes.length;
      await view.locator(open?'[data-rp-reveal]':'[data-rp-conceal]').click();
      const confirm=view.locator('[data-rp-confirm]');
      await confirm.waitFor();
      assert.equal(writes.length,count);
      await confirm.click();
      await status(open?'open':'hidden');
      assert.deepEqual(writes.at(-1),['admin',open?'atlas_reveal':'atlas_conceal',zone]);
    }
    await root.locator('[data-world-place=marais]').click();
    await decide('marais',true);
    await sync('[data-central~="marais"]');
    assert.equal(await map.locator('[data-place]').count(),6);
    assert.equal(await map.locator('[data-action=clock],[data-rp-status],[data-rp-confirm]').count(),0);
    assert.equal(await map.locator('[data-visit=s51],[data-visit=north]').count(),0);
    await select('s51');
    await decide('s51',true);
    await sync('[data-sites~=s51]');
    await select('cite');
    await decide('cite',true);
    await sync('[data-central~=cite]');
    await select('marais');
    await decide('marais',false);
    await sync('[data-central~=cite]:not([data-central~=marais]):not([data-sites~=s51])');
    assert.equal(await map.locator('[data-visit=s51],[data-place="11"]').count(),0);
    assert.equal((await app.read(discoveryKey('s51'))).value,true);
    assert.equal((await app.read(discoveryKey('marais'))).value,false);
    await select('s51');
    await status('locked');
    await view.locator('[data-rp-parent]').click();
    await decide('marais',true);
    await sync('[data-central~=marais][data-sites~=s51]');
    await select('canyon');
    await decide('canyon',true);
    await sync('[data-central~=canyon]');
    assert.equal(await map.locator('[data-place]').count(),15);
    await player.reload();
    await player.locator(sel+'[data-central~=marais][data-sites~=s51][data-central~=cite][data-central~=canyon]').waitFor();
    assert.equal(writes.length,6);
    assert.equal((await app.read('np_atlas_nord')).value,true);
    assert.deepEqual(errors,[]);
    assert.deepEqual(app.errors,[]);
    console.log('Brume RP · trois régions centrales et un lieu en direct, correction, dépendances et persistance sur mobile.');
  }finally{await browser?.close();await app.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
