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
    await p.locator('.au-condition').click();
    await p.locator('#fiche.active #p-statuts-content').filter({hasText:'Blessé'}).waitFor();
    await go('accueil');
    await p.locator('#au-search-btn').click();
    const query = p.locator('#cmdk-input');
    await query.fill('serment');
    const first = await p.locator('#cmdk-list .cmdk-item').first().elementHandle();
    await query.press('ArrowDown');
    assert.equal(await first.evaluate(el=>el.isConnected),true,'Le menu garde ses boutons');
    await query.press('ArrowUp');
    assert.equal(await first.evaluate(el=>el.classList.contains('active')),true);
    await capture('recherche');
    const tree = p.locator('main#np-oath-tree');
    await query.fill('taille double');
    await p.locator('#cmdk-list .cmdk-item.active').filter({hasText:'Taille Double'}).waitFor();
    await query.press('Enter');
    await tree.locator('[data-tree-arm="1"][aria-pressed="true"]').filter({hasText:'Taille Double'}).waitFor();
    assert.equal(await p.locator('#s-app.active').evaluate(el=>getComputedStyle(el).display),'none');
    assert.match(new URL(p.url()).hash,/^#serments(?:\?|$)/);
    assert.equal(await tree.locator('[data-tree-oath]:visible').count(),10);
    assert.equal(await tree.locator('[data-tree-skill]:visible').count(),20);
    assert.equal(await p.locator('#serments-grid, #serm-query').count(),0,'Aucun catalogue intermédiaire');
    await tree.locator('[data-tree-oath="Arcaniste"]').click();
    await tree.locator('[data-tree-detail] h3').filter({hasText:'Arcaniste'}).waitFor();
    await tree.locator('[data-tree-skill="Duelliste"][data-arm="0"]').click();
    await tree.locator('[data-tree-arm="0"][aria-pressed="true"]').filter({hasText:'Élan Tranchant'}).waitFor();
    await tree.locator('[data-tree-exit]').click();
    await tree.waitFor({state:'hidden'});
    await p.locator('#accueil.active .au-intro').waitFor();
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
        const bar=await reader.boundingBox();
        assert.ok(bar.x>=0 && bar.x+bar.width<=width+1,route+' barre de lecture '+width);
        const desktop=width>=1250;
        assert.equal(await panel.locator('.np-contents:visible').count(),desktop?1:0);
        assert.equal(await reader.locator('.np-contents-btn').isVisible(),!desktop);
        if(desktop) {
          const left=await panel.locator('.np-contents').boundingBox();
          const right=await panel.locator('.premium-doc,.synopsis-shell').boundingBox();
          assert.ok(left.x+left.width<right.x && right.width>465,route+' deux colonnes à '+width);
        }
        const larger = reader.getByRole('button',{name:'Agrandir le texte'});
        for(let i=0;i<3;i++) await larger.click();
        await settle();
        assert.ok((await size())>=start*1.35,route+' taille du texte '+width+' '+start+' '+await size());
        assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,route+' débordement à '+width);
        if(width===390 && route==='reglement') await capture('lecture-mobile');
        const smaller = reader.getByRole('button',{name:'Réduire le texte'});
        for(let i=0;i<3;i++) await smaller.click();
        if(route==='combat' && width===1366) await capture('lecture');
        if(!desktop) await reader.locator('.np-contents-btn').click();
        const index=panel.locator('.np-contents');
        const choices=index.locator('.np-contents-list button');
        assert.equal(await choices.count(),({combat:12,reglement:8,synopsis:3})[route]);
        const search=index.locator('input');
        await search.fill('qwertyxyz');
        assert.equal(await index.locator('.np-contents-list button:visible').count(),0);
        if(desktop){
          await search.press('Escape');
          assert.equal(await search.inputValue(),'');
          assert.equal(await search.evaluate(el=>document.activeElement===el),true);
          await search.fill((await choices.nth(1).innerText()).replace(/^\s*\d+\s*/,''));
          await search.press('Enter');
        } else {
          await search.fill('');
          await choices.nth(1).click();
        }
        await settle();
        const state = await p.evaluate(()=>({
          focus:document.activeElement.getBoundingClientRect().top,
          label:document.querySelector('.tab-content.active .np-reader .np-chapter-index').textContent
        }));
        assert.ok(state.label.startsWith('2 /') && state.focus>50,route+' chapitre '+width+' '+JSON.stringify(state));
        if(route!=='synopsis') assert.equal(await panel.locator('.rsec:visible').count(),1);
        if(desktop && route==='combat'){
          await p.keyboard.press('Shift+Tab');
          assert.equal(await panel.locator('.np-reader-jump:focus').count(),1);
          await p.keyboard.press('Enter');
          assert.equal(await p.locator('#main-tabs [data-app-tab="fiche"]:focus').count(),1);
          await search.focus();
          assert(await search.evaluate(el=>parseFloat(getComputedStyle(el).outlineWidth)>=2));
        }
        if(!desktop) await reader.locator('.np-contents-btn').click();
        await index.locator('.np-read-all').click();
        if(route!=='synopsis') assert.equal(await panel.locator('.rsec:visible').count(),await choices.count());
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
    console.log('Accueil, recherche, arbre des Serments et séparation des personnages validés. Lecture vérifiée à cinq largeurs.');
  } finally {await browser.close();await app.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
