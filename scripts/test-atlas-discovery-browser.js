'use strict';
const assert = require('node:assert/strict');
const {engine, touchOptions} = require('./helpers/ux-browser');
const {createMapFixture} = require('./helpers/map-fixture');

const atlas = '#cartes.active [data-atlas]';
const {nord, ...titles} = require('./helpers/atlas-sample').titles;
const keys = Object.keys(titles);
const {siteGroups} = require('../assets/js/atlas-lieux');
const groupIds=i=>siteGroups[['cite','foret','marais','canyon','nord',...keys][i]];
const central=[0,1,2,3].flatMap(groupIds).sort();
const afterNorth=zones=>[...central,...groupIds(4),...zones.flatMap(z=>groupIds(4+Number(z.slice(1))))];
const groups=select=>select.locator('optgroup').evaluateAll(groups=>
  groups.map(group=>Array.from(group.children,option=>option.value)));
const requestAction = req => req.url().endsWith('/.netlify/functions/db') &&
  req.method()==='POST' && req.postDataJSON().action;
const reading = res => requestAction(res.request())==='atlas_discovery';

async function checkZones(page,zones) {
  const root=page.locator(atlas);
  const loaded=(await root.getAttribute('data-zones')||'').split(/\s+/).filter(Boolean);
  assert.deepEqual(loaded.sort(),zones,'Seules les scènes confirmées sont chargées');
  assert.equal(await root.getAttribute('data-sites')||'','','Les pistes n’ouvrent aucun lieu annexe');
  assert.equal(await root.locator('[data-visit^="s"]').count(),0);
  const north=await root.getAttribute('data-north')==='open';
  assert.equal(await root.locator('[data-action="regions"]:visible').count(),north||zones.length?1:0);
  const replays=await root.locator('[data-replay]').evaluateAll(nodes=>nodes.map(el=>el.dataset.replay));
  assert.deepEqual(replays.sort(),north?['north',...zones]:zones,'La relecture est réservée aux zones ouvertes');
  const markup=(await root.innerHTML()).replaceAll("'",'’').toLowerCase();
  for(const key of keys.filter(key=>!zones.includes(key))){
    assert.ok(!markup.includes(titles[key].toLowerCase()),'Nom dévoilé trop tôt : '+key);
    assert.equal(await root.locator('[data-visit="'+key+'"]').count(),0);
  }
}

async function checkVisit(page,mobile,key,zones) {
  const root=page.locator(atlas);
  const press=b=>mobile?b.tap():b.click();
  await checkZones(page,zones);
  await press(root.locator('[data-action="regions"]'));
  const destination=root.locator('[data-visit="'+key+'"]:visible');
  await destination.waitFor();
  const menuKeys=await root.locator('[data-visit^="z"]:visible').evaluateAll(nodes=>nodes.map(el=>el.dataset.visit));
  assert.deepEqual(menuKeys.sort(),zones,'Le menu ne propose que les régions découvertes');
  await press(destination);
  await page.locator(atlas+'[data-active-region="'+key+'"]').waitFor();
  assert.equal(await root.locator('h1').innerText(),titles[key]);
  assert.equal(await root.getAttribute('data-engine'),'three');
  await press(root.locator('[data-action="back"]'));
  await page.locator(atlas+'[data-active-region=""]').waitFor();
  await checkZones(page,zones);
}

async function checkNorth(page, mobile) {
  const root=page.locator(atlas);
  const action=name=>root.locator('[data-action="'+name+'"]');
  const press=b=>mobile?b.tap():b.click();
  await page.locator('#db-loader').waitFor({state:'detached'});
  await page.locator(atlas+'[data-engine="three"] .np-at-three[data-time]').waitFor();
  assert.equal(await root.locator('[data-action="terrain"], .np-at-base, .np-at-gl, .np-at-air').count(),0);
  await press(action('regions'));
  await root.locator('.np-at-directory [data-action="north"]').waitFor();
  assert.equal(await action('north').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true,'Libellé du nord dans le bouton');
  const shot=async label=>root.locator('.np-at-scene').screenshot({
    path:'test-results/nord/'+page.viewportSize().width+'-'+label+'.png',animations:'disabled'
  });
  await press(action('north'));
  await root.locator('.np-at-directory').waitFor({state:'hidden'});
  assert.equal(await root.getAttribute('data-active-region'),'north');
  assert.equal(await root.locator('h1').innerText(),nord);
  await root.locator('.np-at-pin').first().waitFor({state:'hidden'});
  assert.equal(await root.locator('.np-at-pin:visible').count(),0);
  assert.equal(await root.getAttribute('data-cycle'),'auto');
  await shot('automatique');
  const before=Number(await root.getAttribute('data-zoom'));
  await press(action('zoom-in'));
  assert.ok(Number(await root.getAttribute('data-zoom'))>before);
  assert.equal(await root.getAttribute('data-engine'),'three');
  await press(action('back'));
  assert.equal(await root.getAttribute('data-active-region'),'');
  await root.locator('.np-at-pin').first().waitFor();
  assert.equal(await root.locator('.np-at-pin:visible').count(),4);
  await press(action('routes'));
  assert.equal(await root.locator('[data-point="from"] option').count(),16);
  await press(action('end'));
}

(async()=>{
  const {local:app,sync,queue,tree}=await createMapFixture();
  const errors = [], writes = [], expeditions = [], scenery = [];
  const zones=[];
  function checkScripts(){
    for(const name of ['alice','mj']){
      const fetched=scenery.filter(s=>s.name===name).map(s=>s.key);
      assert.deepEqual([...new Set(fetched)].sort(),['nord',...zones],name+' · scènes demandées');
    }
  }
  let browser;
  async function visit(name,width=1180,northOpen=false){
    const ctx = await browser.newContext({viewport:{width,height:820}, ...touchOptions(width<600),
      locale:'fr-FR', reducedMotion:'reduce', serviceWorkers:'block'});
    await ctx.route('**/*',route=>{
      const req=route.request(), url=new URL(req.url());
      if(url.origin!==app.origin) return route.abort();
      if(url.pathname==='/.netlify/functions/atlas-nord'){
        const key=url.searchParams.get('zone')??'nord';
        scenery.push({name,key});
        if(req.resourceType()!=='script'||url.search!==(key==='nord'?'':'?zone='+key)||
            (key!=='nord'&&!zones.includes(key))) errors.push('Ressource inattendue '+url.href);
      }
      if(requestAction(req)==='atlas_reveal') writes.push([name,req.postDataJSON()]);
      if(['atlas_explore','atlas_progress'].includes(requestAction(req))) expeditions.push([name,req.postDataJSON()]);
      return route.continue();
    });
    await ctx.addCookies([{name:'np_session',value:(await app.cookie(name)).split('=')[1],
      url:app.origin,httpOnly:true,sameSite:'Strict'}]);
    const page=await ctx.newPage();
    page.setDefaultTimeout(25000);
    page.on('pageerror',err=>errors.push(err.message));
    page.on('console',message=>{if(/THREE.WebGLProgram: Shader Error/.test(message.text()))errors.push(message.text());});
    const first=page.waitForResponse(reading);
    await page.goto(app.origin+'/#cartes');
    await (await first).finished();
    await page.locator(atlas+'[data-engine="three"]').waitFor();
    const control=page.locator('#panel-mj.active .np-at-discovery');
    const root=page.locator(atlas);
    assert.equal(await page.locator('#cartes').locator([
      '.np-at-discovery','[data-reveal-zone]','[data-expedition="advance"]','[data-expedition="dismiss"]',
      '[data-expedition="reveal"]','[data-expedition="confirm"]','[data-expedition="cancel"]',
      '[data-atlas-defog]','.np-at-admin-bar','[data-defog-frame]','[data-rp-reveal]','[data-rp-conceal]',
      '[data-action="clock"]','.np-at-sky-panel','[data-weather-choice]','[data-season-choice]','.np-at-forecast'
    ].join(',')).count(),0,name+' · aucune commande de gestion, même masquée, dans la carte');
    if(['admin','mj','designer'].includes(name))assert.equal(await root.locator('.np-at-expeditions').count(),0);
    assert.equal(await root.getAttribute('data-cycle'),'auto');
    if(northOpen)await page.locator(atlas+'[data-north="open"]').waitFor();
    else {
      assert.equal(await page.locator(atlas+' [data-action="north"]:visible').count(),0);
      assert.ok(!(await root.innerHTML()).includes(nord));
      assert.equal(await page.evaluate(()=>typeof window.NPAtlasNorth),'undefined');
      assert.equal(await root.getAttribute('data-north')==='open',false);
    }
    await checkZones(page,[]);
    return {page,control};
  }
  try{
    await app.sql`UPDATE np_mj_channels SET next_poll = now()`;
    await sync.dispatch();
    await sync.handle(new Request('https://test.invalid/',{method:'POST',body:JSON.stringify(queue.shift())}),async()=>{});
    await app.sql`UPDATE np_mj_channels SET place_key = 'marais-crasseux' WHERE channel_id = ${tree}`;
    browser=await engine.launch();
    for(const name of ['admin','designer']){
      const {page,control}=await visit(name);
      if(name==='admin'){
        const summary=control.locator('summary');
        const expand=page.locator(atlas+' [data-action="expand"]');
        await expand.click();
        await page.locator(atlas+'[data-wide="true"]').waitFor();
        assert.equal(await page.locator('#cartes .np-at-discovery, #cartes [data-action=clock]').count(),0);
        await expand.click();
        await page.locator(atlas+'[data-wide="false"]').waitFor();
        await page.locator('#team-btn').click();
        await page.locator('[data-drawer-page=panel-mj]').click();
        await summary.click();
        await control.getByRole('button',{name:'Confirmer la découverte RP'}).waitFor();
        await summary.click();
        await page.evaluate(()=>switchTab('accueil'));
        assert.equal(await page.locator('.np-at-discovery').count(),0);
      }
      await page.context().close();
    }
    const player=(await visit('alice')).page;
    const {page,control}=await visit('mj',320);
    await page.goto(app.origin+'/#panel-mj');
    await control.waitFor();
    const mjMap=(await visit('mj',320)).page;
    const syncMJ=async selector=>{
      await mjMap.evaluate(()=>window.dispatchEvent(new Event('online')));
      await mjMap.locator(selector).waitFor({timeout:35000});
      assert.equal(await mjMap.locator('#cartes .np-at-expeditions').count(),0);
      assert.equal(await control.evaluate(el=>el.open),false,'Le panneau se referme après la découverte');
    };
    const button=control.getByRole('button',{name:'Confirmer la découverte RP'});
    const summary=control.locator('summary');
    const act=(target,action)=>target.locator('[data-expedition="'+action+'"]');
    const confirm=()=>act(control,'confirm').tap();
    const select=control.locator('select[data-reveal-zone]');
    const choices=()=>select.evaluate(el=>Array.from(el.options)
      .filter(o=>o.value&&!o.matches(':disabled')).map(o=>o.value).sort());
    await summary.tap();
    await button.waitFor();
    assert.equal(await select.inputValue(),'nord');
    assert.deepEqual(await choices(),['nord',...central,'z1','z2','z3','z4'],'Seuls les lieux des régions atteintes sont proposés');
    assert.deepEqual(await groups(select),[['nord','z1','z2','z3','z4'],...([0,1,2,3].map(groupIds))]);
    await select.selectOption('s08');
    await button.tap();
    await act(control,'cancel').tap();
    assert.equal(await select.inputValue(),'s08');
    await select.selectOption('nord');
    assert.equal(await control.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
    assert.deepEqual(scenery,[]);
    assert.deepEqual(writes,[]);
    await button.tap();
    await act(control,'cancel').tap();
    assert.deepEqual(writes,[],'Annuler ne confirme rien');

    // Une réponse refusée ne doit jamais lever la brume, même avec un corps incohérent.
    const deny=route=>requestAction(route.request())==='atlas_reveal'
      ? route.fulfill({status:403,json:{ok:true,discovered:true,canManage:true,zones:keys}}) : route.fallback();
    await page.route('**/.netlify/functions/db',deny);
    await button.tap();
    await confirm();
    await page.locator('#notif').filter({hasText:'Confirmation indisponible'}).waitFor();
    await page.unroute('**/.netlify/functions/db',deny);
    await summary.waitFor();
    assert.deepEqual(scenery,[]);
    assert.deepEqual(writes,[]);
    if(!await select.isVisible()) await summary.tap();

    // Deux grandes pistes et dix lieux proches. Consulter la carte n'envoie rien.
    const panel=player.locator(atlas+' .np-at-expeditions');
    await panel.locator('summary').click();
    assert.deepEqual(await groups(panel.locator('select')),[['nord','z3'],groupIds(2)]);
    await panel.locator('select').selectOption('s55');
    assert.equal(await act(panel,'report').isVisible(),true);
    await panel.locator('select').selectOption('s05');
    assert.equal(await act(panel,'report').isVisible(),true);
    await panel.locator('select').selectOption('nord');
    assert.equal(await act(panel,'reveal').count(),0);
    assert.deepEqual(expeditions,[]);
    await act(panel,'report').click();
    await panel.locator('summary small').filter({hasText:'1 en attente'}).waitFor();
    assert.equal(await act(panel,'report').isVisible(),false);
    await panel.locator('select').selectOption('z3');
    assert.equal(await act(panel,'report').isVisible(),false,'La même activité ne signale pas une seconde piste');
    await panel.locator('select').selectOption('s06');
    assert.equal(await act(panel,'report').isVisible(),false,'Une piste annexe exige aussi une nouvelle activité');
    await panel.locator('select').selectOption('nord');
    await page.evaluate(()=>window.dispatchEvent(new Event('online')));
    await act(control,'dismiss').waitFor();
    await act(control,'dismiss').tap();
    await confirm();
    await act(control,'dismiss').waitFor({state:'hidden'});
    for(let i=1;i<=2;i++){
      await act(control,'advance').tap();
      await confirm();
      await control.locator('.np-exp-steps b').filter({hasText:i+'/3'}).waitFor();
    }
    assert.equal(await act(control,'advance').isVisible(),false);
    await player.evaluate(()=>window.dispatchEvent(new Event('online')));
    await panel.locator('.np-exp-steps b').filter({hasText:'2/3'}).waitFor();
    assert.equal(await act(panel,'report').isVisible(),false,'Une nouvelle activité RP est requise');
    assert.deepEqual(expeditions,[
      ['alice',{action:'atlas_explore',zone:'nord',stage:0}],
      ['mj',{action:'atlas_progress',zone:'nord',stage:0,decision:'dismiss'}],
      ['mj',{action:'atlas_progress',zone:'nord',stage:0,decision:'advance'}],
      ['mj',{action:'atlas_progress',zone:'nord',stage:1,decision:'advance'}]
    ]);
    // Depuis la Cité, Bob suit la piste commune sans personnage dans le Marais.
    const remote=(await visit('bob')).page;
    const remotePanel=remote.locator(atlas+' .np-at-expeditions');
    await remotePanel.locator('summary').click();
    await remotePanel.locator('select').selectOption('nord');
    assert.equal(await act(remotePanel,'report').isVisible(),false);
    await remote.locator(atlas).evaluate(el=>el.addEventListener('np:scout',event=>el.dataset.follow=event.detail.zone));
    await act(remotePanel,'scout').click();
    assert.equal(await remote.locator(atlas).getAttribute('data-follow'),'nord');
    assert.equal(await remotePanel.locator('select').isVisible(),false);
    await remote.context().close();
    assert.deepEqual(scenery,[],'Même à la deuxième étape, aucune scène cachée ne doit être chargée');
    assert.deepEqual(writes,[]);
    await panel.locator('summary').click();
    await button.tap();
    await confirm();
    const revealed=atlas+'[data-north="open"]';
    await syncMJ(revealed);
    await summary.waitFor();
    // La carte déjà ouverte d’un joueur doit se mettre à jour sans interaction manuelle.
    await player.locator(revealed).waitFor({timeout:35000});
    assert.deepEqual(writes,[['mj',{action:'atlas_reveal'}]]);
    checkScripts();
    await checkZones(player,[]);
    await checkZones(mjMap,[]);
    await checkNorth(player,false);
    await checkNorth(mjMap,true);
    const admin=(await visit('admin',320,true)).page;
    await checkNorth(admin,true);
    await admin.setViewportSize({width:1180,height:820});
    await checkNorth(admin,false);
    await admin.context().close();
    await player.reload();
    await player.locator(revealed).waitFor();
    assert.equal(await player.locator('.np-at-discovery').count(),0);
    await checkZones(player,[]);

    // Ordre volontairement non séquentiel : la troisième puis la cinquième scène, sans les trois autres.
    const expectedWrites=[['mj',{action:'atlas_reveal'}]];
    for(const key of ['z3','z5','z1','z4','z2']){
      await summary.waitFor();
      if(!await select.isVisible()) await summary.tap();
      assert.equal(await select.inputValue(),'');
      assert.deepEqual(await choices(),[...afterNorth(zones),...keys.filter(k=>!zones.includes(k))].sort());
      await select.selectOption(key);
      checkScripts();
      assert.deepEqual(writes,expectedWrites,'La sélection seule ne confirme rien');
      const response=page.waitForResponse(res=>requestAction(res.request())==='atlas_reveal');
      zones.push(key);
      zones.sort();
      await button.tap();
      await confirm();
      const result=await response;
      assert.equal(result.status(),200);
      assert.deepEqual(await result.json(),{ok:true,discovered:true,canManage:true,zones,progress:{},pending:[]});
      expectedWrites.push(['mj',{action:'atlas_reveal',zone:key}]);
      const loaded=revealed+'[data-zones~="'+key+'"]';
      await syncMJ(loaded);
      // Le suivi automatique a déjà été testé au nord. Déclencher la relecture sans attendre le prochain cycle.
      await player.evaluate(()=>window.dispatchEvent(new Event('online')));
      await player.locator(loaded).waitFor({timeout:35000});
      assert.equal(await player.locator('.np-at-discovery').count(),0);
      await checkVisit(mjMap,true,key,zones);
      await checkVisit(player,false,key,zones);
      checkScripts();
      assert.deepEqual(writes,expectedWrites);
    }
    const remaining=Array.from({length:10},(_,i)=>groupIds(i));
    assert.deepEqual(await groups(select),remaining,'Toutes les grandes régions sont ouvertes, il reste leurs pistes annexes');
    assert.equal(await select.inputValue(),'');
    for(const session of [player,mjMap]){
      const [first]=await Promise.all([session.waitForResponse(reading),session.reload()]);
      assert.deepEqual(await first.json(),{ok:true,discovered:true,canManage:session===mjMap,zones,progress:{},pending:[]});
      const allLoaded=zones.map(k=>'[data-zones~="'+k+'"]').join('');
      await session.locator(revealed+'[data-engine="three"]'+allLoaded).waitFor();
      await checkZones(session,zones);
      assert.equal(await session.locator('.np-at-discovery').count(),0);
    }
    checkScripts();
    assert.deepEqual(writes,expectedWrites);
    assert.deepEqual(errors,[]);
    assert.deepEqual(app.errors,[]);
    console.log('Atlas · pistes RP, suivi à distance, contrôle MJ, annulation, refus, nord et cinq scènes 3D, visites et persistance collective.');
  }finally{
    await browser?.close();
    await app.close();
  }
})().catch(err=>{console.error(err);process.exitCode=1;});
