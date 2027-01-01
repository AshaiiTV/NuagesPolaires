'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const { engine, chromium, touchOptions } = require('./helpers/ux-browser');
const {createLocalApp}=require('./helpers/local-app');
const out=process.env.NP_TEST_OUTPUT;
const shot=async(page,id)=>{
  if(!out) return;
  fs.mkdirSync(out,{recursive:true});
  await page.waitForTimeout(500);
  await page.screenshot({path:path.join(out,id+'.png')});
};
async function checkView(p, name){
  await p.waitForFunction(title=>document.title===title+' — Nuages Polaires',name);
  assert.equal(await p.getByRole('main').count(),1,name+' · région principale');
  assert.equal(await p.getByRole('heading',{level:1}).count(),1,name+' · titre principal');
}
async function search(p,query) {
  await p.keyboard.press('Control+k');
  await p.locator('#cmdk-input:focus').fill(query);
  await p.locator('#cmdk-input').press('Enter');
}
async function checkLibrary(page){
  const values=page.locator('#bestiaire.active .beast-values');
  await values.waitFor();
  assert.deepEqual(await values.locator('dd').allTextContents(),['18','35','5 dégâts tranchants (6 EP)']);
  const sizes=[[320,640],[390,844],[430,926],[1440,900]];
  const fits=nodes=>nodes.every(node=>{
    const r=node.getBoundingClientRect();
    return r.width>0 && r.left>=0 && r.right<=innerWidth && node.scrollWidth<=node.clientWidth+1;
  });
  for (const [width,height] of sizes){
    await page.setViewportSize({width,height});
    assert.ok(await values.locator('div, dd').evaluateAll(fits),width+' · toutes les valeurs du bestiaire');
  }
  await page.locator('#bestiaire .beast-notes summary').click();
  assert.match(await page.locator('#bestiaire .beast-notes[open]').innerText(),/territoire/);
  await search(page,'Système de jeu');
  const showIndex=page.locator('#combat.active .np-contents-btn');
  if(await showIndex.isVisible()) await showIndex.click();
  await page.locator('#combat.active .np-read-all').click();
  const tables=page.locator('#combat.active table.rtbl');
  await tables.first().waitFor();
  const effect=tables.locator('td .rule-label').filter({hasText:/^Effet$/}).first();
  await effect.waitFor({state:'attached'});
  for (const [width,height] of sizes){
    await page.setViewportSize({width,height});
    assert.ok(await tables.locator('tbody td').evaluateAll(fits),width+' · aucun effet rogné');
    assert.equal(await effect.isVisible(),width<780);
  }
  await page.setViewportSize({width:390,height:844});
}
async function checkTree(context,origin){
  const page=await context.newPage();
  await page.goto(origin+'/#serments');
  await page.locator('#db-loader').waitFor({state:'detached'});
  const tree=page.locator('main#np-oath-tree');
  const nodes=tree.locator('[data-tree-oath]');
  await nodes.first().waitFor();
  await page.evaluate(()=>document.fonts.ready);
  assert.equal(await page.locator('#serments-grid, #serm-toolbar, #np-serments').count(),0);
  assert.equal(await nodes.count(),10);
  const marks=await nodes.evaluateAll(list=>list.map(b=>b.querySelector('svg.ot-mark')?.innerHTML));
  assert.ok(marks.every(Boolean) && new Set(marks).size===10,'Dix pictogrammes distincts');
  for(const [width,height] of [[2476,1232],[1440,900],[390,844],[320,640],[640,450],[568,320]]){
    await page.setViewportSize({width,height});
    await page.waitForFunction(()=>document.querySelector('.ot-field')?.getBoundingClientRect().width>0);
    // WebKit peut arrondir la hauteur dynamique au 1/64 de pixel.
    const box=await tree.boundingBox();
    assert.deepEqual([box.x,box.y,box.width,box.height].map(Math.round),[0,0,width,height]);
    assert.equal(await tree.locator('.ot-bar').evaluate(el=>el.clientWidth>=el.scrollWidth),true);
    const first=tree.locator('[data-tree-oath="Duelliste"] .ot-name');
    await first.waitFor();
    assert.equal(await first.innerText(),'Duelliste');
    const visible=await first.evaluate(node=>{
      const r=node.getBoundingClientRect();
      return r.top>=0 && r.bottom<=innerHeight && node.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    });
    assert.ok(visible,width+' × '+height+' · première voie visible sans défiler');
  }
  await page.close();
}
async function publicLinks(page,origin){
  await page.goto(origin+'/#np-serments');
  const surface=page.locator('main#np-oath-tree');
  await surface.waitFor();
  await checkView(page,'Serments');
  assert.equal(await page.getByRole('dialog').count(),0);
  await surface.locator('[data-tree-exit]').tap();
  await page.waitForURL(u=>!u.hash);
  await page.locator('.np-discover [data-open-oath-tree="public"]').tap();
  await surface.locator('[data-tree-skill="Duelliste"][data-arm="1"]').tap();
  const link=page.url();
  assert.match(new URL(link).hash,/voie=Duelliste&branche=/);
  await page.goBack();
  await surface.waitFor({state:'hidden'});
  await page.goForward();
  await surface.locator('[data-tree-arm="1"][aria-pressed=true]').filter({hasText:'Taille Double'}).waitFor();
  await page.reload();
  await surface.locator('[data-tree-arm="1"][aria-pressed=true]').waitFor();
  await surface.locator('[data-tree-return]').tap();
  await surface.locator('[data-tree-oath="Croisé"]').waitFor();
  await surface.locator('[data-tree-exit]').tap();
  await page.waitForURL(u=>!u.hash);
}
async function run(){
  const app=await createLocalApp({httpPreview:true}),errors=[];
  const browser=await engine.launch();
  try{
    const c=await browser.newContext({viewport:{width:390,height:844},...touchOptions(),locale:'fr-FR'});
    c.setDefaultTimeout(7500);
    c.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
    await c.route('https://**/*',r=>r.abort());
    await app.seed('beasts',[{id:'visible',nom:'Loup',niv:1,pv:18,ep:35,beh:'Neutre',frappe:'5 dégâts tranchants (6 EP)',desc:'Vit en meute.'}]);
    if(engine===chromium) await c.grantPermissions(['clipboard-write','clipboard-read']);
    const p=await c.newPage();
    await p.goto(app.origin);
    await p.locator('#db-loader').waitFor({state:'detached'});
    assert.equal(await p.getByRole('link',{name:/Le Compagnon/}).count(),1);
    await publicLinks(p,app.origin);
    await c.addCookies([{name:'np_session',value:(await app.cookie('alice')).split('=')[1],url:app.origin,httpOnly:true}]);
    await p.goto(app.origin);
    await p.locator('.au-intro').waitFor();
    await checkView(p,'Accueil');
    await p.locator('.au-primary').tap();
    await checkView(p,'Ma fiche');
    await search(p,'loup');
    await checkView(p,'Bestiaire');
    await checkLibrary(p);
    await search(p,'arcaniste');
    const tree='main#np-oath-tree';
    const arm=tree+' [data-tree-arm="0"][aria-pressed=true]';
    await p.locator(arm).filter({hasText:'Domaine'}).waitFor();
    assert.equal(await p.title(),'Serments — Nuages Polaires');
    await checkView(p,'Serments');
    assert.equal(await p.getByRole('main',{name:'Arbre des Serments'}).count(),1);
    assert.equal(await p.locator('dialog[open],#tab-popup-backdrop.open,.tab-popup-active').count(),0);
    await p.locator(arm).tap();
    await p.waitForURL(/branche=/);
    const share=p.locator(tree+' [data-copy-branch]');
    assert.ok(await share.evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>=14));
    const url=p.url();
    assert.match(decodeURIComponent(url),/Arcaniste.*Domaine/);
    if(engine===chromium){
      await share.tap();
      await p.waitForFunction(async ref=>await navigator.clipboard.readText()===ref,url);
    }
    const q=await c.newPage();
    await q.goto(url);
    await q.locator(arm).filter({hasText:'Domaine'}).waitFor();
    const r=await q.locator(arm).boundingBox();
    assert.ok(r.y>0&&r.y+r.height<755,'Branche visible après partage, y='+r.y);
    await shot(q,'18-lien');
    await q.locator(tree+' [data-tree-exit]').tap();
    await checkView(q,'Accueil');
    await search(q,'domaine etoile');
    await q.locator(arm).waitFor();
    await q.goBack();
    await checkView(q,'Accueil');
    await q.goForward();
    await q.locator(arm).filter({hasText:'Domaine'}).waitFor();
    await q.keyboard.press('Escape');
    await checkView(q,'Accueil');
    await search(q,'epee moyenne');
    await q.locator(tree+' .ot-identity h3').filter({hasText:'Duelliste'}).waitFor();
    const other=await c.newPage();
    await other.goto(app.origin+'/#serments?voie=Inconnue&branche=absente');
    await other.getByText(/Ce lien est indisponible/).waitFor();
    assert.equal(await other.locator(tree+' [data-tree-oath]:visible').count(),10);
    await checkTree(c,app.origin);
    assert.deepEqual(errors,[]);
    assert.deepEqual(app.errors,[]);
    console.log('16 · Ressources du bestiaire et effets du système à 320, 390, 430 et 1 440 px');
    console.log('18 · Lien de branche, ancien lien public, nouvelle fenêtre, Retour, Suivant, recherche et lien indisponible OK');
    console.log('Serments · 10 emblèmes et premier nom visible sur six formats');
    console.log('19 · Titres, zones principales et page de l’arbre OK');
  }finally{await browser.close();await app.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
