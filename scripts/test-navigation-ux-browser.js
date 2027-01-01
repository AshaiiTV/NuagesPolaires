'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { engine, touchOptions } = require('./helpers/ux-browser');
const { createLocalApp } = require('./helpers/local-app');

const target = process.env.NP_TEST_OUTPUT;
const shot = async (page, name) => {
  if (!target) return;
  fs.mkdirSync(target, {recursive:true});
  await page.waitForTimeout(550);
  await page.screenshot({path:path.join(target, name + '.png')});
};
async function settled(page) {
  await page.locator('#db-loader').waitFor({state:'detached'});
  await page.waitForTimeout(500);
}
async function atPosition(page, selector, fraction) {
  await page.evaluate(f => window.scrollTo({top:(document.documentElement.scrollHeight-innerHeight)*f,behavior:'instant'}), fraction);
  await page.waitForTimeout(80);
  const r = await page.locator(selector).boundingBox();
  assert.ok(r && r.y >= -1 && r.y+r.height <= page.viewportSize().height+1, selector+' hors champ, y='+r?.y);
  return Math.round(r.y);
}
async function fixedNavigation(app,browser,errors) {
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});
  page.setDefaultTimeout(7500);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://**/*',route=>route.abort());
  const check=async (selector,count) => {
    const nav=page.locator(selector);
    // Rejouer l'entrée à mi-parcours sur un écran déjà défilé. Attendre la fin
    // de l'animation laisserait passer le saut du menu pendant les 300 premières ms.
    const states=await nav.evaluate(async el=>{
      const screen=el.closest('.screen');
      const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
      const inspect=()=>{
        const r=el.getBoundingClientRect();
        const buttons=[...el.querySelectorAll('button')].filter(b=>b.getClientRects().length);
        const hidden=buttons.filter(b=>{
          const box=b.getBoundingClientRect();
          return box.top < -1 || box.bottom > innerHeight + 1 ||
            !b.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2));
        }).map(b=>b.innerText);
        return {y:Math.round(r.top),n:buttons.length,hidden,scroll:Math.round(scrollY)};
      };
      const samples=[];
      for(const f of [0,.5,1]){
        scrollTo({top:(document.documentElement.scrollHeight-innerHeight)*f,behavior:'instant'});
        await frame();
        samples.push(inspect());
      }
      screen.classList.remove('screen-enter');
      void screen.offsetHeight;
      screen.classList.add('screen-enter');
      const animations=screen.getAnimations();
      for(const animation of animations) {
        animation.pause();
        animation.currentTime=animation.effect.getTiming().duration/2;
      }
      samples.push(inspect());
      for(const animation of animations) animation.play();
      return samples;
    });
    const label=selector+' '+page.viewportSize().width+' px';
    assert.ok(states[2].scroll>0,label+' · page trop courte pour le test');
    for (const state of states) {
      assert.equal(state.n,count,label);
      assert.equal(state.y,states[0].y,label+' · barre déplacée');
      assert.deepEqual(state.hidden,[],label+' · bouton masqué');
    }
  };
  await page.goto(app.origin);
  await settled(page);
  for(const [width,height] of [[1440,900],[390,844]]){
    await page.setViewportSize({width,height});
    await check('.np-public-nav',5);
  }
  await page.context().addCookies([{name:'np_session',value:(await app.cookie('admin')).split('=')[1],url:app.origin,httpOnly:true}]);
  await page.goto(app.origin+'/?session=admin#bestiaire-admin');
  await page.locator('#drawer-staff-section [data-drawer-page=database]').waitFor({state:'attached'});
  await settled(page);
  for(const [width,height] of [[390,844],[1366,768],[920,440],[844,390],[810,320]]){
    await page.setViewportSize({width,height});
    await check('#main-tabs',5);
  }
  const team=page.locator('#team-btn');
  await team.press('Enter');
  const tools=page.locator('#equipe.active');
  await tools.locator('[data-drawer-page=panel-mj]:focus').waitFor();
  assert.equal(new URL(page.url()).hash,'#equipe');
  assert.equal(await tools.locator('h1').innerText(),'Équipe');
  assert.equal(await page.getByRole('dialog').count(),0);
  assert.equal(await page.locator('#drawer-world-section:visible').count(),0);
  assert.equal(await team.getAttribute('aria-current'),'page');
  await page.keyboard.press('End');
  await tools.locator('[data-drawer-page=database]:focus').waitFor();
  await page.keyboard.press('Tab');
  assert.equal(await tools.locator(':focus').count(),0,'Tab quitte la page de liens sans être piégée');
  await page.keyboard.press('Escape');
  await page.locator('#bestiaire-admin.active').waitFor();
  await page.locator('#team-btn:focus').waitFor();
  await page.close();
  console.log('Navigation fixe et boutons accessibles · portail, administration, portrait et paysage');
}
async function mobile(app, browser, motion, errors) {
  const page = await browser.newPage({viewport:{width:390,height:844},...touchOptions(),reducedMotion:motion});
  page.setDefaultTimeout(7500);
  page.on('pageerror', e => errors.push(e.message));
  await page.route('https://**/*', route => route.abort());
  await page.goto(app.origin);
  await settled(page);
  assert.equal(await page.getByRole('link',{name:/Le Compagnon/}).and(page.locator('.np-wordmark')).count(),1);
  for(const role of ['banner','main','contentinfo']) assert.equal(await page.getByRole(role).count(),1,role);
  for (const f of [0,.5,1]) assert.equal(await atPosition(page,'.np-public-nav', f),762);
  await page.context().addCookies([{name:'np_session',value:(await app.cookie('alice')).split('=')[1],url:app.origin,httpOnly:true}]);
  await page.goto(app.origin);
  await page.locator('.au-intro').waitFor();
  await settled(page);
  for (const f of [0,.5,1]) {
    assert.equal(await atPosition(page,'#main-tabs',f),762);
    if (!f && motion==='no-preference') await shot(page,'17-navigation');
    await page.locator('#burger-btn').tap();
    const directory=page.locator('#univers.active');
    await directory.locator('[data-drawer-page=synopsis]:focus').waitFor();
    assert.equal(new URL(page.url()).hash,'#univers');
    assert.equal(await page.getByRole('dialog').count(),0);
    assert.equal(await page.locator('#accueil').isVisible(),false);
    await page.waitForTimeout(450);
    const r=await directory.boundingBox();
    assert.ok(r.y >= -1 && r.y < 844 && r.x>=-1 && r.x+r.width <= 391);
    if (f===1) break;
    await page.locator('#hdr-back').tap();
    await page.locator('#accueil.active .au-intro').waitFor();
    await page.locator('#burger-btn:focus').waitFor();
    await page.waitForTimeout(400);
  }
  if(motion==='no-preference') await shot(page,'17-menu');
  await page.locator('#univers.active').getByRole('button',{name:/^Serments/}).tap();
  const tree=page.locator('main#np-oath-tree');
  await tree.locator('[data-tree-oath="Duelliste"]').waitFor();
  assert.equal(new URL(page.url()).hash,'#serments');
  assert.equal(await page.locator('#s-app.active').evaluate(el=>getComputedStyle(el).display),'none');
  assert.equal(await page.getByRole('main').count(),1,'Une seule page accessible');
  assert.equal(await tree.evaluate(el=>!!el.closest('dialog,[role="dialog"],[aria-modal="true"]')),false);
  const box=await tree.boundingBox(), viewport=page.viewportSize();
  assert.ok(Math.abs(box.x)<=1 && Math.abs(box.y)<=1 && Math.abs(box.width-viewport.width)<=1 && Math.abs(box.height-viewport.height)<=1,
    'L’arbre couvre tout l’écran mobile');
  assert.equal(await page.locator('#univers').isVisible(),false);
  await tree.locator('[data-tree-exit]').tap();
  await tree.waitFor({state:'hidden'});
  await page.locator('#univers.active [data-drawer-page=serments]:focus').waitFor();
  assert.equal(new URL(page.url()).hash,'#univers');
  await page.goBack();
  await page.locator('#accueil.active .au-intro').waitFor();
  await page.locator('#burger-btn:focus').waitFor();
  assert.equal(await page.locator('#burger-btn').getAttribute('aria-current'),null);
  await page.close();
  console.log('17 · Navigation publique et joueur, arbre puis retour à Univers et à l’accueil · '+motion);
}
async function firstTap(app, browser, errors) {
  const page=await browser.newPage({viewport:{width:390,height:844},...touchOptions()});
  page.setDefaultTimeout(8000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://**/*',route=>route.abort());
  let release;
  const gate=new Promise(resolve=>{release=resolve;});
  await page.route('**/assets/js/portal.js', async route=>{await gate;await route.continue();});
  await page.goto(app.origin,{waitUntil:'commit'});
  try {
    await page.getByRole('button',{name:'Rejoindre l’aventure'}).tap();
    await page.locator('#np-opening:visible').waitFor();
    // On bloque volontairement le parseur. WebKit attend sa reprise pour déclarer les polices prêtes.
    const previous=process.env.PW_TEST_SCREENSHOT_NO_FONTS_READY;
    process.env.PW_TEST_SCREENSHOT_NO_FONTS_READY='1';
    try { await shot(page,'20-ouverture'); }
    finally {
      if(previous===undefined) delete process.env.PW_TEST_SCREENSHOT_NO_FONTS_READY;
      else process.env.PW_TEST_SCREENSHOT_NO_FONTS_READY=previous;
    }
  } finally {release();}
  await page.locator('#s-hrp.active #hrp-content .rsec').first().waitFor();
  await settled(page);
  assert.ok(await page.locator('#s-hrp.active').isVisible());
  await shot(page,'20-regles');
  await page.close();
  console.log('20 · Premier appui avant le chargement du script, règlement ouvert sans second appui');
}
async function keyboard(app,browser,errors) {
  for (const [width,height] of [[640,450],[1440,900],[390,844]]) {
    const page=await browser.newPage({viewport:{width,height}});
    page.setDefaultTimeout(6000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('https://**/*',route=>route.abort());
    await page.context().addCookies([{name:'np_session',value:(await app.cookie('alice')).split('=')[1],url:app.origin,httpOnly:true}]);
    await page.goto(app.origin);
    await page.waitForSelector('.au-intro');
    await settled(page);
    const key=k=>page.keyboard.press(k);
    async function open(){
      await key('Control+k');
      await page.locator('#recherche.active #cmdk-input:focus').waitFor();
      assert.equal(new URL(page.url()).hash,'#recherche');
      assert.equal(await page.getByRole('dialog').count(),0);
    }
    if(width===640){
      await page.locator('#burger-btn').click();
      await open();
      await key('Escape');
      await page.locator('#univers.active').waitFor();
      await page.locator('#au-search-btn:focus').waitFor();
    }
    await open();
    if(width===640) assert.equal(await page.isVisible('#univers'),false);
    await page.fill('#cmdk-input','loup');
    await key('Enter');
    await page.locator('#bestiaire.active .bnm').getByText('Loup',{exact:true}).first().waitFor();
    assert.equal(await page.inputValue('#beast-search-input'),'Loup');
    await page.waitForTimeout(600);
    const title=page.locator('#bestiaire.active .bnm:focus');
    assert.equal(await title.innerText().then(s=>s.toLowerCase()),'loup');
    const rect=await title.boundingBox();
    assert.ok(rect.y>0 && rect.y+rect.height<height-80,'Titre hors champ, y='+rect.y);
    assert.ok(await title.evaluate(el=>{
      const {x,y,width,height}=el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(x+width/2,y+height/2));
    }),'Titre masqué');
    if(width===640) await shot(page,'16-loup');
    await open();
    await key('Shift+Tab');
    assert.equal(await page.locator('#np-search :focus').count(),0,'Le clavier peut revenir à la barre de navigation');
    await key('Tab');
    await key('Tab');
    assert.ok(await page.locator('.cmdk-top button:focus').count());
    await key('Enter');
    await page.locator('#cmdk-input:focus').waitFor();
    await key('Escape');
    await page.locator('#bestiaire.active').waitFor();
    assert.ok(page.url().endsWith('#bestiaire'));
    assert.equal(await page.locator('#recherche.active').count(),0);
    await open();
    await key('Tab');
    await key('Tab');
    assert.equal(await page.locator('#cmdk-list button:first-child:focus').count(),1,
      'Le focus passe de Effacer à la première action sans arrêt sur le conteneur défilant');
    for(let i=0;i<3;i++) await key('Tab');
    assert.match(await page.locator('#cmdk-list :focus').innerText(),/Histoire du monde/);
      assert.equal(await page.locator('#cmdk-list .cmdk-item-key:visible').count(),1);
      assert.ok(await page.locator('#cmdk-list :focus .cmdk-item-key').isVisible());
    if(width===640) await shot(page,'19-focus');
    await key('Enter');
    assert.ok(page.url().endsWith('#synopsis'));
    await page.locator('#synopsis.active').waitFor();
    if(width===640) await shot(page,'19-synopsis');
    await page.getByRole('button',{name:'Rechercher dans le Compagnon',exact:true}).click();
    await key('Escape');
    await page.locator('#au-search-btn:focus').waitFor();
    await open();
    for(let i=0;i<3;i++) await key('ArrowDown');
    assert.match(await page.locator('#cmdk-list .active').innerText(),/Histoire du monde/);
    await key('Enter');
    assert.ok(page.url().endsWith('#synopsis'));
    await page.close();
  }
  console.log('16 et 19 · Loup, Tab, Entrée, retour du focus, flèches et Échap · 3 largeurs');
}
(async()=>{
  const app=await createLocalApp({httpPreview:true}),errors=[];
  let browser;
  try {
    browser=await engine.launch();
    await fixedNavigation(app,browser,errors);
    for(const mode of ['no-preference','reduce']) await mobile(app,browser,mode,errors);
    await firstTap(app,browser,errors);
    await keyboard(app,browser,errors);
    assert.deepEqual(errors,[]);
    assert.deepEqual(app.errors,[]);
  } finally {await browser?.close();await app.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
