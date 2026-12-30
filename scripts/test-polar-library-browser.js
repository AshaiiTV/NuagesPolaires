'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { createLocalApp } = require('./helpers/local-app');

(async () => {
  const app = await createLocalApp();
  const browser = await chromium.launch();
  const errors = [];
  try {
    const alice = app.players.find(p=>p.id === 'p_alice');
    Object.assign(alice,{name:'Éléonore de la Brume',pvCur:13,statuts:[{id:'blesse',source:'mj',posedAt:Date.now()}]});
    await app.seed('players',app.players);
    async function login(who) {
      const page = await browser.newPage({viewport:{width:1366,height:850}, reducedMotion:'reduce'});
      page.setDefaultTimeout(7500);
      page.on('pageerror',err=>errors.push(err.message));
      await page.route('https://**/*',r=>r.abort());
      await page.context().addCookies([{name:'np_session',value:(await app.cookie(who)).split('=')[1],url:app.origin,httpOnly:true}]);
      await page.goto(app.origin);
      await page.locator('#accueil.active .au-intro').waitFor();
      return page;
    }
    const p = await login('alice');
    const capture = async key=>{
      if(process.env.NP_UX_PREVIEWS) await p.screenshot({path:process.env.NP_UX_PREVIEWS+'/'+key+'.jpg',quality:90,animations:'disabled'});
    };
    const go = async route=>{
      await p.evaluate(id=>switchTab(id),route);
      await p.locator('#'+route+'.active').waitFor();
    };
    const settle = () => p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    assert.match(await p.locator('.au-personal h1').innerText(),/Éléonore/);
    assert.match(await p.locator('.au-condition').innerText(),/Blessé/i);
    assert.equal(await p.locator('.au-vital-pv b').innerText(),'13');
    await capture('personnage');
    await p.locator('#au-search-btn').click();
    const query = p.locator('#cmdk-input');
    await query.fill('serment');
    const first = await p.locator('#cmdk-list .cmdk-item').first().elementHandle();
    await query.press('ArrowDown');
    assert.equal(await first.evaluate(el=>el.isConnected),true,'Le menu garde ses boutons');
    await query.press('ArrowUp');
    assert.equal(await first.evaluate(el=>el.classList.contains('active')),true);
    await capture('recherche');
    await query.press('Escape');
    await go('serments');
    const search = p.locator('#serm-query'), visible = p.locator('#serments-grid article:visible');
    for (const q of ['epee moyenne','elan tranchant','Duelliste']) {
      await search.fill(q);
      assert.equal(await visible.count(),1,q);
      assert.equal(await visible.first().getAttribute('data-oath'),'Duelliste');
    }
    await p.locator('#serm-filter [data-c=magie]').click();
    assert.equal(await visible.count(),0);
    await p.locator('#serm-reset').click();
    assert.equal(await search.inputValue(),'');
    assert.equal(await visible.count(),10);
    await search.fill('arcaniste');
    await p.evaluate(()=>NPOathLinks.open('Duelliste'));
    await p.locator('[data-oath="Duelliste"]:focus').waitFor();
    for(const [width,height] of [[1366,850],[390,844],[320,640],[768,940],[1440,900]]) {
      await p.setViewportSize({width,height});
      for (const route of ['combat','reglement','synopsis']) {
        await go(route);
        await p.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
        await settle();
        const panel = p.locator('#'+route);
        const reader = panel.locator('.np-reader');
        const text = panel.locator('.rsec p,.synopsis-manuscript p').first();
        const size = () => text.evaluate(el=>parseFloat(getComputedStyle(el).fontSize));
        const start = await size();
        const bar = await reader.boundingBox(), close = await panel.locator('.tab-popup-close').boundingBox();
        assert.ok(bar.x+bar.width<=close.x+1 || bar.y>=close.y+close.height,route+' chevauchement '+width);
        const larger = reader.getByRole('button',{name:'Agrandir le texte'});
        for(let i=0;i<3;i++) await larger.click();
        await settle();
        assert.ok((await size())>=start*1.35,route+' taille du texte '+width+' '+start+' '+await size());
        assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,route+' débordement à '+width);
        if(width===390 && route==='reglement') await capture('lecture-mobile');
        const smaller = reader.getByRole('button',{name:'Réduire le texte'});
        for(let i=0;i<3;i++) await smaller.click();
        if(route==='combat' && width===1366) await capture('lecture');
        await reader.locator('select').selectOption({index:1});
        await settle();
        const state = await p.evaluate(()=>({
          y:window.scrollY,top:document.querySelector('.active .np-reader').getBoundingClientRect().top,
          focus:document.activeElement.getBoundingClientRect().top
        }));
        assert.ok(state.y>0 && state.top>=-1 && state.top<30 && state.focus>50,route+' ancrage '+width+' '+JSON.stringify(state));
      }
    }
    await go('accueil');
    await p.setViewportSize({width:390,height:844});
    await settle();
    await capture('personnage-mobile');
    await p.close();
    const mj=await login('mj');
    assert.equal(await mj.evaluate(()=>CU.pid),null,'Pas de fiche empruntée au premier joueur');
    assert.equal(await mj.locator('.au-vitals,.au-tile[data-au-route="inventory"]').count(),0);
    await mj.close();
    assert.deepEqual(errors,[]);
    console.log('Accueil, recherche, filtres, lecture et séparation des personnages validés à cinq largeurs.');
  } finally {await browser.close();await app.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
