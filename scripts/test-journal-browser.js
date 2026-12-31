'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { engine, touchOptions } = require('./helpers/ux-browser');
const { createLocalApp } = require('./helpers/local-app');

const output = path.resolve(process.env.NP_TEST_OUTPUT || 'test-results/journal');
const db = '**/.netlify/functions/db';
const field = '#journal-fiche-text';
const save = '#p-journal-fiche-btns button';
const status = '#journal-status';
const journalButton = '.np-sheet-nav [aria-controls=np-sheet-stories]';
const patches = app => app.requests.filter(r => r.action === 'patch_own_player');
async function shot(page, key){
  // Allow the native smooth chapter jump and the page transition to settle.
  await page.waitForTimeout(1150);
  const role = await page.evaluate(() => CU.role);
  await page.screenshot({path: path.join(output, role + '-' + key + '.png'), animations:'disabled'});
}
async function checkChapter(page,chapter){
  const id = 'np-sheet-' + chapter;
  await page.locator('#'+id).waitFor();
  assert.deepEqual(await page.locator('#fiche [data-sheet-pane]:visible').evaluateAll(nodes=>nodes.map(el=>el.dataset.sheetPane)),[id]);
  assert.equal(await page.locator('.np-sheet-nav [aria-pressed=true]').getAttribute('aria-controls'),id);
}
async function ownChapter(page,chapter){
  await page.locator('#main-tabs [data-app-tab=fiche]').click();
  await page.locator('.np-sheet-nav [aria-controls=np-sheet-'+chapter+']').click();
  await checkChapter(page,chapter);
}
async function journal(page){
  await page.locator('#main-tabs [data-app-tab=accueil]').click();
  await ownChapter(page,'stories');
  await page.locator('#np-sheet-stories:focus').waitFor();
}
async function ready(page){
  await page.waitForFunction(() => !document.querySelector('#p-journal-fiche-btns button')?.disabled);
}
async function run(){
  const app = await createLocalApp({httpPreview:true});
  const alice = app.players.find(p => p.id === 'p_alice');
  const admin = app.players.find(p => p.id === 'p_admin');
  Object.assign(alice,{level:4, xp:105, xpMax:120, pvCur:32, pvMax:48, epCur:42, epMax:68, emCur:19, emMax:26,
    inventory:[{id:'potion', name:'Potion boréale', category:'Consommable', qty:2}],
    history:[{ts:Date.now(), type:'item', text:'Réserve reçue', by:'MJ'}]});
  Object.assign(admin, {inventory: structuredClone(alice.inventory), history: structuredClone(alice.history)});
  await app.seed('players', app.players);
  const player = async () => (await app.read('players')).value.find(p => p.id === admin.id);
  const errors = [];
  fs.mkdirSync(output, {recursive:true});
  let browser;
  try {
    browser = await engine.launch();
    const context = await browser.newContext({viewport:{width:390,height:844}, ...touchOptions(), locale:'fr-FR', reducedMotion:process.env.NP_MOTION || 'no-preference'});
    await context.route('https://**/*', route => route.abort());
    context.on('page', tab => tab.on('pageerror', e => { errors.push(e.message); console.error(e.message); }));
    context.setDefaultTimeout(7500);
    async function signIn(id){
      await context.addCookies([{name:'np_session', value:(await app.cookie(id)).slice('np_session='.length),
        url:app.origin, httpOnly:true, sameSite:'Strict'}]);
    }
    await signIn('alice');
    const page = await context.newPage();
    await page.goto(app.origin);
    await page.locator('.au-primary[data-au-route=fiche]').tap();
    const resources = page.locator('#np-sheet-resources');
    assert.equal(await page.locator('#fiche > .tab-popup-close').count(),0);
    assert.equal(await page.locator('#hdr-back').getAttribute('aria-label'),'Page précédente');
    await resources.waitFor();
    assert.deepEqual(await page.locator('.np-sheet-nav button:visible').allTextContents(),['État','Inventaire','Journal','Serment']);
    await checkChapter(page,'resources');
    const box = await resources.boundingBox();
    assert.ok(box.y >= 0 && box.y + box.height < 762);
    assert.match(await resources.innerText(), /32\s*\/\s*48[\s\S]*42\s*\/\s*68[\s\S]*19\s*\/\s*26/);
    await shot(page,'fiche');
    console.log('06 · Ressources consultables sans défilement.');

    const reading = page.locator('#p-journal-fiche-content .np-journal-reading');
    const initial = await app.read('players');
    await page.locator('.np-sheet-nav [aria-controls=np-sheet-oath]').press('Enter');
    await checkChapter(page,'oath');
    await page.locator('#np-sheet-oath:focus').waitFor();
    await page.locator('#main-tabs [data-app-tab=accueil]').click();
    await page.locator('#accueil.active [data-au-route=journal]').tap();
    await page.locator('#np-sheet-stories:focus').waitFor();
    await checkChapter(page,'stories');
    assert.equal(await reading.innerText(), alice.journal);
    assert.equal(await page.locator(field + ', ' + save).count(), 0);
    await page.locator(journalButton).tap();
    await page.locator(journalButton).tap();
    await page.locator('#np-sheet-stories:focus').waitFor();
    assert.equal(await reading.innerText(), alice.journal);
    await shot(page, 'journal');
    await page.click('#main-tabs [data-app-tab=accueil]');
    await page.click('#accueil.active [data-au-route=inventory]');
    await checkChapter(page,'inventory');
    await page.locator('#np-sheet-inventory:focus').waitFor();
    assert.equal(await page.innerText('#p-inv-c .iiqty'), '×2');
    assert.equal(await page.locator('#p-csel, #p-cnote, [onclick="playerConsume()"]').count(), 0);
    await page.locator('#p-hist-filters').getByRole('button',{name:/Objets/}).click();
    assert.match(await page.innerText('#p-hist'), /Réserve reçue/);
    assert.equal((await app.read('players')).version, initial.version);
    assert.equal(app.requests.filter(r => ['patch_own_player','consume_own_item'].includes(r.action)).length, 0);
    console.log('07 · Journal, stock et historique du joueur accessibles en lecture seule.');

    await signIn('admin');
    await page.goto(app.origin);
    await journal(page);
    const draft = 'Nous avons franchi le col au crépuscule.\nLa tempête a effacé les traces du groupe.';
    await page.fill(field, draft);
    const original = await page.locator(field).elementHandle();
    await page.locator('.np-sheet-nav [aria-controls=np-sheet-inventory]').tap();
    await checkChapter(page,'inventory');
    await page.locator(journalButton).tap();
    await page.locator(journalButton).tap();
    await page.locator('#np-sheet-stories:focus').waitFor();
    assert.equal(await original.evaluate(el => el.isConnected), true);
    assert.equal(await page.inputValue(field), draft);
    await journal(page);
    assert.equal(await page.inputValue(field), draft);
    await page.reload();
    await journal(page);
    assert.equal(await page.inputValue(field), draft);
    assert.match(await page.innerText(status), /Brouillon non enregistré/);
    assert.equal(await page.evaluate(() => JSON.stringify(localStorage).includes('franchi le col')), false);
    await shot(page,'brouillon');
    page.once('dialog', d => d.accept());
    await page.click('#journal-discard');
    assert.equal(await page.inputValue(field), admin.journal);
    assert.equal(await page.evaluate(() => Object.keys(sessionStorage).some(k => k.startsWith('np:journal:'))), false);
    console.log('07 · Double appui, changement de page, actualisation, abandon.');

    await page.click('#main-tabs [data-app-tab=accueil]');
    await ownChapter(page,'inventory');
    await page.locator('#np-sheet-inventory:focus').waitFor();
    const select = page.locator('#p-csel');
    const reason = page.locator('#p-cnote');
    const consume = page.locator('button[onclick="playerConsume()"]');
    const filters = page.locator('#p-hist-filters');
    await reason.fill('Une pause au camp');
    await consume.click();
    assert.match(await page.innerText('#p-cerr'),/Choisis/);
    await select.selectOption('potion');
    assert.match(await page.innerText('#np-item-review'), /Potion boréale · 2 en stock/);
    await select.selectOption('');
    assert.ok(await page.locator('#np-item-review').isHidden());
    await select.selectOption('potion');
    assert.equal(await page.innerText('#p-cerr'),'');
    for(const filter of ['Objets','Tous']){
      await filters.getByRole('button',{name:new RegExp(filter)}).click();
      assert.equal(await select.inputValue(),'potion');
      assert.equal(await reason.inputValue(),'Une pause au camp');
      assert.match(await filters.locator('button:focus[aria-pressed=true]').innerText(), new RegExp(filter));
    }
    await select.evaluate(el => el.closest('.card').scrollIntoView({block:'start',behavior:'instant'}));
    await shot(page,'inventaire');
    await consume.dblclick();
    await page.locator('#p-inv-c .iiqty').filter({hasText:'×1'}).waitFor();
    assert.equal(app.requests.filter(r => r.action==='consume_own_item').length,1);
    assert.equal((await player()).inventory[0].qty,1);
    await page.reload();
    await page.click('#main-tabs [data-app-tab=accueil]');
    await ownChapter(page,'inventory');
    await page.locator('#np-sheet-inventory:focus').waitFor();
    assert.equal(await page.locator('#p-hist .hent').filter({hasText:'Une pause au camp'}).count(),1);
    assert.equal(await page.innerText('#p-inv-c .iiqty'),'×1');
    console.log('08 · Filtres sans perte, erreur effacée, une seule consommation et une seule trace.');
    await journal(page);

    const note = 'Nous sommes arrivés au camp, le jour se lève.';
    await page.fill(field,note);
    await context.setOffline(true);
    await page.click(save);
    await page.locator(save).filter({hasText:'Réessayer'}).waitFor();
    assert.match(await page.innerText(status), /connexion/);
    assert.equal(await page.locator('#np-api-status-banner.show').count(),0);
    assert.equal(await page.inputValue(field),note);
    await shot(page,'reseau');
    const privacy = await page.locator('#journal-privacy').boundingBox();
    assert.ok(privacy.y>=0 && privacy.y+privacy.height <= (await page.locator(field).boundingBox()).y);
    await context.setOffline(false);
    const index = app.requests.length;
    await page.click(save);
    await ready(page);
    assert.deepEqual(app.requests.slice(index).filter(r => r.key==='players' || r.action==='patch_own_player')
      .map(r => r.action), ['get','patch_own_player']);
    assert.equal((await player()).journal,note);
    assert.equal(await page.evaluate(() => Object.keys(sessionStorage).some(k => k.startsWith('np:journal:'))), false);
    const count = patches(app).length;
    await page.fill(field, 'x'.repeat(25001));
    assert.equal(await page.isDisabled(save), true);
    assert.match(await page.innerText(status), /25 000/);
    assert.equal(patches(app).length, count);
    const short = 'Nouvelle note de voyage.';
    await page.fill(field,short);
    await page.click(save);
    await ready(page);
    assert.equal((await player()).journal,short);
    assert.equal(patches(app).length,count+1);
    await page.reload();
    await journal(page);
    assert.equal(await page.inputValue(field),short);
    await shot(page,'reprise');
    console.log('09 · Relecture avant reprise, limite locale, sauvegarde vérifiée après actualisation.');

    // A definite validation refusal is safe to correct without a reload.
    await page.route(db,async route => {
      if(route.request().postDataJSON().action !== 'patch_own_player') return route.continue();
      await route.fulfill({status:400,json:{error:'Journal invalide ou trop long.'}});
    });
    await page.fill(field, 'Version refusée');
    await page.click(save);
    await ready(page);
    assert.match(await page.innerText(status), /refusé/);
    await page.unroute(db);
    await page.fill(field, 'Version corrigée');
    await page.click(save);
    await ready(page);
    assert.equal((await player()).journal,'Version corrigée');
    console.log('09 · Refus HTTP 400 suivi d’une écriture valide sans rechargement.');

    // The server accepted this write but the transport lost the response.
    const lost = 'Une seule trace dans la neige.';
    const writes = patches(app).length;
    await page.route(db,async route => {
      if(route.request().postDataJSON().action !== 'patch_own_player') return route.continue();
      const response = await route.fetch();
      assert.equal(response.status(),200);
      await route.abort();
    });
    await page.fill(field,lost);
    await page.click(save);
    await page.locator(save).filter({hasText:'Réessayer'}).waitFor();
    await page.unroute(db);
    await page.click(save);
    await ready(page);
    assert.equal((await player()).journal,lost);
    assert.equal(patches(app).length,writes+1);
    console.log('09 · Confirmation perdue après écriture, aucun doublon au nouvel essai.');

    const other = await context.newPage();
    await page.setViewportSize({width:1440,height:900});
    await other.setViewportSize({width:1440,height:900});
    await other.goto(app.origin);
    await journal(other);
    const first = lost + '\nLe camp est prêt.';
    const second = lost + '\nLes ravitaillements sont arrivés.';
    await other.fill(field,second);
    await page.fill(field,first);
    await page.click(save);
    await ready(page);
    await other.click(save);
    await other.locator('#journal-compare summary').waitFor();
    assert.equal(patches(app).at(-1).status,409);
    assert.equal((await player()).journal, first);
    await other.waitForTimeout(10000);
    assert.match(await other.innerText(status), /autre version/);
    assert.equal(await other.inputValue(field), second);
    await other.reload();
    await journal(other);
    assert.equal(await other.inputValue(field), second);
    assert.equal(await page.inputValue(field),first);
    await other.click('#journal-compare summary');
    assert.equal(await other.innerText('#journal-remote'),first);
    assert.match(await other.innerText('#journal-remote mark'),/Le camp est prêt/);
    assert.match(await other.innerText('#journal-draft-label'),/Mon brouillon/);
    await shot(other,'conflit');
    // Measure both destinations before clicking. Playwright would scroll them
    // into view automatically and miss a fixed menu covering either choice.
    for (const [width,height] of [[390,844],[320,640]]) {
      await other.click('#journal-compare summary');
      await other.setViewportSize({width,height});
      await other.locator('#np-sheet-stories').evaluate(el=>{el.focus({preventScroll:true});el.scrollIntoView({block:'start',behavior:'instant'});});
      await other.click('#journal-compare summary');
      await other.waitForFunction(()=>['journal-merge','journal-keep'].every(id=>{
        const button=document.getElementById(id);
        const r=button.getBoundingClientRect();
        return r.height>=44 && r.top>=0 && r.bottom<=document.getElementById('main-tabs').getBoundingClientRect().top-10 &&
          button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      }));
      await shot(other,'conflit-'+width);
    }
    await other.click('#journal-merge');
    const merged = first+'\nLes ravitaillements sont arrivés.';
    assert.equal(await other.inputValue(field),merged);
    assert.equal((await player()).journal,first);
    await other.click(save);
    await ready(other);
    assert.equal((await player()).journal, merged);
    await other.close();
    console.log('10 · Conflit persistant à 10 s et après rechargement, comparaison et réunion explicite.');

    await page.fill(field, 'Brouillon privé');
    let warned = false;
    page.once('dialog', async dialog => { warned = /brouillons/.test(dialog.message()); await dialog.dismiss(); });
    await page.evaluate(() => logout(true));
    assert.equal(warned,true);
    assert.equal(await page.inputValue(field),'Brouillon privé');
    await signIn('bob');
    await page.click(save);
    await ready(page);
    assert.equal(patches(app).at(-1).status,403);
    await page.reload();
    await journal(page);
    assert.equal(await reading.innerText(),'Journal bob');
    assert.equal(await page.locator(field + ', ' + save).count(),0);
    assert.equal(await page.evaluate(() => JSON.stringify(sessionStorage).includes('Brouillon privé')),false);
    assert.equal((await player()).journal, merged);
    assert.deepEqual((await app.read('players')).value.find(p => p.id === alice.id), alice);
    await signIn('admin');
    await page.goto(app.origin);
    await journal(page);
    await page.fill(field,'Brouillon de sortie');
    page.once('dialog', d => d.accept());
    await Promise.all([page.waitForEvent('load'), page.evaluate(() => logout(true))]);
    assert.equal(await page.evaluate(() => Object.keys(sessionStorage).some(k => k.startsWith('np:journal:'))),false);
    assert.deepEqual(errors,[]);
    assert.deepEqual(app.errors,[]);
    console.log('Isolation entre comptes, annulation de déconnexion et purge à la sortie.');
  } finally {
    if(browser) await browser.close();
    await app.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
