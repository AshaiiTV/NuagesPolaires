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
async function checkCatalogue(context,origin){
  const page=await context.newPage();
  await page.goto(origin+'/#serments');
  await page.locator('#db-loader').waitFor({state:'detached'});
  const cards=page.locator('#serments.active #serments-grid article');
  await cards.first().waitFor();
  await page.evaluate(()=>document.fonts.ready);
  assert.equal(await cards.locator('svg.serm-seal:visible').count(),10);
  const outlines=await cards.locator('.serm-outline').evaluateAll(rows=>rows.map(path=>path.getAttribute('d')));
  assert.equal(new Set(outlines).size,10,'Dix contours distincts, y compris sans couleur');
  assert.equal(await cards.locator('img, svg image').count(),0);
  const marks=await cards.evaluateAll(list=>list.map(card=>{
    const cover=getComputedStyle(card,'::before').backgroundImage;
    if(cover.includes('serments.jpg')) return null;
    return [...card.querySelectorAll('.serm-seal path')].map(path=>path.getAttribute('d')).join(' ');
  }));
  assert.ok(marks.every(Boolean) && new Set(marks).size===10,'Dix signes distincts sans le portrait en arrière-plan');

  const toolbar=page.locator('#serm-toolbar'),toggle=page.locator('.serm-toggle');
  assert.deepEqual(await toolbar.locator('[aria-pressed=true]').allTextContents(),['Tous','Tous']);
  for(const [width,height] of [[1440,900],[390,844],[320,640],[640,450],[568,320]]){
    await page.setViewportSize({width,height});
    const label=width+' × '+height;
    assert.equal(await toolbar.isVisible(),false,label+' · filtres à l’ouverture');
    assert.equal(await toggle.isVisible(),true,label+' · accès aux filtres');
    assert.ok(await page.locator('#serm-query').isVisible(),label+' · recherche directe');
    const title=cards.first().locator('.snm');
    assert.equal(await title.innerText(),'Duelliste');
    const visible=await title.evaluate(el=>{
      const box=el.getBoundingClientRect(),nav=document.getElementById('main-tabs').getBoundingClientRect();
      const bottom=nav.width>nav.height ? nav.top : innerHeight;
      return box.top>=0 && box.bottom<=bottom && el.contains(document.elementFromPoint(box.left+1,box.bottom-1));
    });
    assert.ok(visible,label+' · première voie entièrement visible sans défiler');
  }
  await toggle.tap();
  await toolbar.locator('[data-c=magie]').tap();
  await toggle.tap();
  await page.setViewportSize({width:390,height:844});
  assert.equal(await toolbar.locator('[data-c=magie]').getAttribute('aria-pressed'),'true');
  const remaining=await page.locator('#serments-grid article:visible').evaluateAll(list=>list.map(el=>el.dataset.cat));
  assert.ok(remaining.length && remaining.every(category=>category==='magie'));
  await page.close();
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
    await checkView(p,'Serments');
    const card='[data-oath="Arcaniste"]',detail=card+' [data-branch]';
    await p.locator(card+':focus').waitFor();
    await p.locator(detail+' > summary').first().tap();
    await p.waitForURL(/branche=/);
    assert.ok(await p.locator(card+' [data-branch][open] [data-copy-branch]').evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>=14));
    const url=p.url();
    assert.match(decodeURIComponent(url),/Arcaniste.*Domaine/);
    const openBranch=detail+'[open] > summary';
    if(engine===chromium){
      await p.locator(card+' [data-branch][open] [data-copy-branch]').tap();
      await p.waitForFunction(async ref=>await navigator.clipboard.readText()===ref,url);
    }
    const q=await c.newPage();
    await q.goto(url);
    await q.locator(openBranch+':focus').waitFor();
    await q.waitForTimeout(650);
    const r=await q.locator(openBranch).boundingBox();
    assert.ok(r.y>0&&r.y+r.height<755,'Branche visible après partage, y='+r.y);
    await shot(q,'18-lien');
    const before=await q.evaluate(()=>scrollY);
    await q.locator('#main-tabs [data-app-tab=accueil]').tap();
    await checkView(q,'Accueil');
    await q.goBack();
    await q.locator(openBranch).waitFor();
    await q.waitForTimeout(650);
    assert.ok(Math.abs((await q.evaluate(()=>scrollY))-before)<4,'position conservée');
    await search(q,'domaine etoile');
    await q.locator(openBranch+':focus').waitFor();
    await q.locator('.serm-toggle').tap();
    await q.locator('#serm-level-filter [data-level=corrupted]').tap();
    assert.equal(await q.locator('#serments-grid article:visible').count(),0);
    assert.match(await q.locator('#serm-count').innerText(),/Aucun Serment/);
    await shot(q,'18-filtre');
    await q.locator('#serm-reset').tap();
    assert.equal(await q.locator('#serments-grid article:visible').count(),10);
    await q.locator('#serm-filter [data-c=magie]').tap();
    const count=await q.locator('#serments-grid article:visible').count();
    assert.ok(count>0 && count<10);
    assert.equal(parseInt(await q.locator('#serm-count').innerText()),count);
    const other=await c.newPage();
    await other.goto(app.origin+'/#serments?voie=Inconnue&branche=absente');
    await other.getByText(/Ce lien est indisponible/).waitFor();
    assert.ok(await other.locator('#serments-grid article:visible').count());
    await checkCatalogue(c,app.origin);
    assert.deepEqual(errors,[]);
    assert.deepEqual(app.errors,[]);
    console.log('16 · Ressources du bestiaire et effets du système à 320, 390, 430 et 1 440 px');
    console.log('18 · Lien de branche, nouvelle fenêtre, Retour, filtres, recherche et lien indisponible OK');
    console.log('Serments · 10 emblèmes, premier nom visible sur cinq formats et filtres conservés');
    console.log('19 · Titres et zones principales de quatre vues OK');
  }finally{await browser.close();await app.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
