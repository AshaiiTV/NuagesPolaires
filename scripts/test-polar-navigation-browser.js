'use strict';
const assert = require('node:assert/strict');
const {engine} = require('./helpers/ux-browser');
const {createLocalApp} = require('./helpers/local-app');

(async () => {
  const app = await createLocalApp({httpPreview:true});
  const errors = [];
  let browser;
  try {
    browser = await engine.launch();
    const visit = async (role, width, height, hash) => {
      const page = await browser.newPage({viewport:{width,height}, reducedMotion:'reduce'});
      page.setDefaultTimeout(7500);
      page.on('pageerror', e => errors.push(e.message));
      await page.route('https://**/*', route => route.abort());
      await page.context().addCookies([{
        name:'np_session', value:(await app.cookie(role)).split('=')[1], url:app.origin, httpOnly:true
      }]);
      await page.goto(app.origin + '/#' + hash);
      await page.locator('#' + hash + '.active').waitFor();
      await page.locator('#db-loader').waitFor({state:'detached'});
      return page;
    };

    const accounts = (await app.read('accounts')).value;
    Object.assign(accounts.find(a => a.id === 'bob'), {pid:null, selectedTheme:'light'});
    await app.seed('accounts',accounts);

    const team = ['panel-mj','joueurs'];
    const roles = {
      admin:[...team,'bestiaire-admin','serments-admin','database'],
      mj:team, designer:['bestiaire-admin'], alice:[], bob:[]
    };
    const primary = p => p.locator('#main-tabs button:visible');
    const directory = (p,staff=false) => p.locator(staff?'#equipe.active':'#univers.active');
    const menuButton = '#burger-btn';
    const item = id => '[data-drawer-page="'+id+'"]';
    const selected = async (p,selector) => {
      const current=p.locator('#main-tabs [aria-current=page],#team-btn[aria-current=page],#hdr-profile[aria-current=page]');
      await current.waitFor();
      assert.equal(await current.count(),1);
      assert.equal(await p.locator(selector).getAttribute('aria-current'),'page');
      assert.equal(await p.locator('.tab-popup-active,.tab-popup-close:visible,#tab-popup-backdrop.open,body.tab-popup-open').count(),0);
      assert.equal(await p.locator('#app-root > .tab-content.active:visible').count(),1);
      assert.equal(await p.getByRole('main').count(),1);
      assert.equal(await p.getByRole('dialog').count(),0);
      assert.equal(await p.locator('#app-root > .tab-content.active').evaluate(el=>getComputedStyle(el).position==='fixed'),false);
    };
    async function checkLayout(p,role,staff=false) {
      const linked=role==='admin'||role==='alice';
      const labels=await primary(p).evaluateAll(btns=>btns.map(b=>b.querySelector('span').textContent.trim()));
      assert.deepEqual(labels,linked?['Accueil','Ma fiche','Carte','Événements','Univers']:['Accueil','Carte','Événements','Univers'],role);
      const menu=directory(p,staff);
      await menu.waitFor();
      await selected(p,staff?'#team-btn':menuButton);
      assert.equal(new URL(p.url()).hash,staff?'#equipe':'#univers');
      assert.equal(await menu.locator('h1').innerText(),staff?'Équipe':'Univers');
      assert.equal(await p.locator('#mobile-drawer,#mobile-drawer-overlay').count(),0);
      assert.equal(await p.locator('#hdr-back').isVisible(),true);
      const routes=await menu.locator('[data-drawer-page]:visible').evaluateAll(bs=>bs.map(b=>b.dataset.drawerPage));
      const tools=roles[role].slice();
      if (tools.includes('panel-mj')) tools.splice(2,0,'archives');
      assert.deepEqual(routes,staff?tools:['synopsis','serments','bestiaire','premiers-pas','combat','reglement'],role);
      assert.equal(await p.locator('#drawer-staff-section [data-drawer-page]').count(),tools.length);
      assert.equal(await menu.locator('button[data-drawer-page]:visible .np-link-copy small').count(),routes.length);
      assert.equal(await p.locator('#team-btn').isVisible(),Boolean(tools.length));
      assert.deepEqual(await menu.evaluate(root=>{
        const bounds=root.getBoundingClientRect();
        const problems=[];
        if(bounds.left < -1 || bounds.right > innerWidth + 1 || bounds.width <= 0 ||
          root.scrollWidth > root.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth + 1) problems.push('page');
        for (const b of root.querySelectorAll('button')) {
          if (!b.getClientRects().length) continue;
          const r=b.getBoundingClientRect();
          if (r.left < bounds.left - 1 || r.right > bounds.right + 1 || r.height < 43 ||
              b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1) {
            problems.push([b.dataset.drawerPage,r.width,r.height,b.clientWidth,b.scrollWidth]);
          }
        }
        return problems;
      }),[],role+' '+JSON.stringify(p.viewportSize()));
    }

    const desktop = await visit('admin',1280,760,'panel-mj');
    const key = name => desktop.keyboard.press(name);
    await selected(desktop,'#team-btn');
    await desktop.locator('#team-btn').click();
    await checkLayout(desktop,'admin',true);
    await desktop.locator(item('panel-mj')+':focus').waitFor();
    await key('ArrowDown');
    await desktop.locator(item('joueurs')+':focus').waitFor();
    await key('Home');
    await desktop.locator(item('panel-mj')+':focus').waitFor();
    await key('End');
    await desktop.locator(item('database')+':focus').waitFor();
    await key('s');
    await desktop.locator(item('panel-mj')+':focus').waitFor();
    await key('Shift+Tab');
    assert.equal(await directory(desktop,true).locator(':focus').count(),0,'Le clavier peut quitter les liens de la page');
    await key('Tab');
    await desktop.locator(item('panel-mj')+':focus').waitFor();
    await desktop.setViewportSize({width:390,height:844});
    await checkLayout(desktop,'admin',true);
    await key('Escape');
    await desktop.locator('#team-btn:focus').waitFor();
    await directory(desktop,true).waitFor({state:'hidden'});
    await desktop.locator('#panel-mj.active').waitFor();
    await selected(desktop,'#team-btn');
    assert.equal(await desktop.locator('.mj-header').evaluate(header=>{
      const a=header.querySelector('.mj-horibot').getBoundingClientRect();
      return Array.from(header.querySelectorAll('button')).every(b=>{
        const r=b.getBoundingClientRect();
        return r.bottom<=a.top+1 || r.right<=a.left+1 || a.right<=r.left+1 || a.bottom<=r.top+1;
      });
    }),true);
    await desktop.locator(menuButton).focus();
    await key('ArrowLeft');
    await desktop.locator('[data-app-tab=evenements]:focus').waitFor();
    await key('Enter');
    await desktop.locator('#evenements.active').waitFor();
    await selected(desktop,'[data-app-tab=evenements]');
    await desktop.close();
    console.log('Navigation commune, rotation, focus et retour au suivi NP vérifiés.');

    for (const role of Object.keys(roles)) {
      const p=await visit(role,320,640,'accueil');
      await selected(p,'[data-app-tab=accueil]');
      const results=await p.evaluate(()=>({
        shortcuts:commandResults('').map(x=>x.id),
        team:commandResults('équipe').map(x=>x.id),
        map:commandResults('où suis-je')[0]?.id,
        bag:commandResults('équipement')[0]?.id
      }));
      assert.ok(results.shortcuts.length<=5 && results.shortcuts.length>=4);
      assert.deepEqual(results.team,[...roles[role],...(role==='admin'?['horibot']:[])],role);
      assert.equal(results.map,'cartes');
      if (role==='alice') assert.equal(results.bag,'inventory');
      await p.locator(menuButton).click();
      await checkLayout(p,role);
      await p.setViewportSize({width:844,height:390});
      await checkLayout(p,role);
      await p.setViewportSize({width:390,height:844});
      await checkLayout(p,role);
      await p.keyboard.press('Escape');
      await p.locator('#accueil.active').waitFor();
      await p.locator('#burger-btn:focus').waitFor();
      if(roles[role].length){
        await p.locator('#team-btn').click();
        await checkLayout(p,role,true);
        await p.mouse.click(2,2);
        assert.equal(await directory(p,true).isVisible(),true, 'Un clic dans la marge ne quitte pas la page');
        await p.goBack();
        await p.locator('#accueil.active').waitFor();
        await p.locator('#team-btn:focus').waitFor();
      }
      if (role==='alice') {
        await p.locator('[data-au-route=inventory]').click();
        await p.locator('#fiche.active #np-sheet-inventory:focus').waitFor();
        await selected(p,'[data-app-tab=fiche]');
        assert.equal(await p.locator('#p-inv-c [onclick*="playerConsume"]').count(),0);
        await p.locator('.np-sheet-nav [aria-controls=np-sheet-stories]').click();
        await p.locator('#fiche.active #np-sheet-stories:visible').waitFor();
        assert.equal(await p.locator('[data-sheet-pane]:visible').count(),1);
        await p.locator(menuButton).click();
        await p.locator(item('synopsis')).click();
        await p.locator('#synopsis.active').waitFor();
        await selected(p,menuButton);
        await p.locator('#hdr-back').click();
        await p.locator('#univers.active [data-drawer-page=synopsis]:focus').waitFor();
        await p.locator('#hdr-back').click();
        await p.locator('#fiche.active #np-sheet-stories:visible').waitFor();
        await p.locator('[data-app-tab=cartes]').click();
        await p.locator('#cartes.active').waitFor();
        await selected(p,'[data-app-tab=cartes]');
        await p.locator('#hdr-profile').click();
        await p.locator('#profil.active').waitFor();
        await selected(p,'#hdr-profile');
        await p.locator('#profil.active button[onclick="logout(true)"]').waitFor();
      }
      await p.close();
    }
    for (const [role,id] of [['admin','equipe'],['alice','univers']]) {
      const p=await visit(role,390,844,id);
      await checkLayout(p,role,id==='equipe');
      const menu=directory(p,id==='equipe');
      const routes=await menu.locator('[data-drawer-page]:visible').evaluateAll(bs=>bs.map(b=>b.dataset.drawerPage));
      for (const route of routes) {
        const source=menu.locator(item(route));
        await source.click();
        const tree=route==='serments';
        const destination=p.locator(tree?'main#np-oath-tree':'#app-root > #'+route+'.active');
        await destination.waitFor();
        assert.equal(new URL(p.url()).hash,'#'+route);
        assert.equal(await menu.isVisible(),false);
        if (!tree) await selected(p,id==='equipe'?'#team-btn':menuButton);
        assert.equal(await p.getByRole('dialog').count(),0);
        await p.locator(tree?'[data-tree-exit]':'#hdr-back').click();
        await menu.locator(item(route)+':focus').waitFor();
        assert.equal(new URL(p.url()).hash,'#'+id);
      }
      await p.locator('#hdr-back').click();
      await p.locator('#accueil.active').waitFor();
      assert.equal(new URL(p.url()).hash,'#accueil');
      if (role==='alice') {
        await p.goto(app.origin+'/?direct=1#equipe');
        await p.locator('#db-loader').waitFor({state:'detached'});
        await p.locator('#accueil.active').waitFor();
        assert.equal(await p.locator('#equipe.active,#drawer-staff-section [data-drawer-page],#team-btn:visible').count(),0);
      }
      await p.close();
    }
    assert.deepEqual(errors,[]);
    assert.deepEqual(app.errors,[]);
    console.log('Cinq profils, recherche, accès au compte, carte et chapitres de fiche vérifiés de 320 à 1280 px.');
  } finally {
    await browser?.close();
    await app.close();
  }
})().catch(err => {console.error(err); process.exitCode = 1;});
