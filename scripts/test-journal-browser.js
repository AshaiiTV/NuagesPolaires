'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { engine, touchOptions } = require('./helpers/ux-browser');
const { createLocalApp } = require('./helpers/local-app');

const output = path.resolve(process.env.NP_TEST_OUTPUT || 'test-results/journal');
const field = '#journal-fiche-text';
const save = '#p-journal-fiche-btns button';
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
  if(await page.evaluate(()=>can('manage_players'))){
    await page.evaluate(()=>loadPlayer(CU.pid));
    await page.locator(journalButton).tap();
    await checkChapter(page,'stories');
  } else {
    await ownChapter(page,'stories');
  }
  await page.locator('#np-sheet-stories:focus').waitFor();
}
async function run(){
  const app = await createLocalApp({httpPreview:true});
  const alice = app.players.find(p => p.id === 'p_alice');
  const admin = app.players.find(p => p.id === 'p_admin');
  Object.assign(alice,{level:4, xp:105, xpMax:120, pvCur:32, pvMax:48, epCur:42, epMax:68, emCur:19, emMax:26,
    inventory:[{id:'potion', name:'Potion boréale', category:'Consommable', qty:2}],
    history:[{ts:Date.now(), type:'item', text:'Réserve reçue', by:'MJ'}]});
  Object.assign(admin, {journal:'Nous avons franchi le col au crépuscule.\n<em>Tempête au refuge.</em>', inventory: structuredClone(alice.inventory), history: structuredClone(alice.history)});
  await app.seed('players', app.players);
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
    const saved = page.locator('#p-journal-fiche-content > .np-journal-reading');
    assert.equal(await saved.textContent(),admin.journal);
    assert.equal(await saved.locator('em').count(),0);
    assert.equal(await page.locator(field + ', ' + save).count(),0);
    assert.equal(await page.evaluate(()=>npJournal.save(CU.pid)),false);
    // Un brouillon antérieur à la lecture seule appartient à cet onglet et à ce compte.
    const draft = 'Brouillon privé <img src=x>';
    await page.evaluate(value=>{
      const key='np:journal:'+encodeURIComponent(getCurrentAccount().id)+':'+encodeURIComponent(CU.pid);
      sessionStorage.setItem(key,JSON.stringify({text:value,base:gpid(CU.pid).journal}));
    },draft);
    await page.reload();
    await journal(page);
    const local = page.locator('#p-journal-fiche-content details');
    await local.locator('summary').click();
    assert.equal(await local.locator('.np-journal-reading').textContent(),draft);
    assert.equal(await local.locator('img').count(),0);
    await page.locator('.np-sheet-nav [aria-controls=np-sheet-inventory]').tap();
    await checkChapter(page,'inventory');
    await page.locator(journalButton).tap();
    await page.locator('#np-sheet-stories:focus').waitFor();
    assert.equal(await saved.textContent(),admin.journal);
    assert.equal(await page.evaluate(() => JSON.stringify(localStorage).includes('Brouillon privé')),false);
    assert.equal((await app.read('players')).version,initial.version);
    await shot(page,'ancien-journal');
    console.log('07 · Anciennes notes et brouillon de session lisibles sans éditeur.');

    await page.click('#main-tabs [data-app-tab=accueil]');
    await ownChapter(page,'inventory');
    await page.locator('#np-sheet-inventory:focus').waitFor();
    const filters = page.locator('#p-hist-filters');
    const beforeReading = await app.read('players');
    assert.equal(await page.locator('#fiche :is(select,textarea,input,[contenteditable=true]),#p-inv-staff,#p-consume-card').count(),0);
    assert.equal(await page.locator('#fiche button[title=Supprimer],#fiche .np-sheet-avatar-edit').count(),0);
    assert.equal(await page.evaluate(() => typeof window.playerConsume), 'undefined');
    for(const filter of ['Objets','Tous']){
      await filters.getByRole('button',{name:new RegExp(filter)}).click();
      assert.match(await filters.locator('button:focus[aria-pressed=true]').innerText(), new RegExp(filter));
      assert.match(await page.innerText('#p-hist'), /Réserve reçue/);
    }
    await shot(page,'inventaire');
    await page.locator(journalButton).tap();
    assert.equal(await reading.innerText(),admin.journal);
    assert.equal(await page.evaluate(() => npJournal.save(CU.pid)),false);
    await page.reload();
    await page.click('#main-tabs [data-app-tab=accueil]');
    await ownChapter(page,'inventory');
    await page.locator('#np-sheet-inventory:focus').waitFor();
    assert.equal(await page.innerText('#p-inv-c .iiqty'),'×2');
    assert.equal(await page.locator('#fiche :is(select,textarea,input),#p-inv-staff').count(),0);
    assert.equal((await app.read('players')).version,beforeReading.version);
    assert.equal(app.requests.filter(r => r.action==='consume_own_item').length,0);
    console.log('08 · Ma fiche reste en lecture seule après la gestion, le filtrage et le rechargement.');
    await page.evaluate(()=>loadPlayer('p_alice'));
    await page.locator(journalButton).tap();
    await checkChapter(page,'stories');
    assert.equal(await saved.textContent(),alice.journal);
    assert.equal(await local.count(),0);
    assert.equal(await page.locator(field + ', ' + save).count(),0);
    await journal(page);
    assert.equal(await local.count(),1);

    let warned = false;
    page.once('dialog', async dialog => { warned = /brouillons/.test(dialog.message()); await dialog.dismiss(); });
    await page.evaluate(() => logout(true));
    assert.equal(warned,true);
    assert.equal(await local.locator('.np-journal-reading').textContent(),draft);
    await signIn('bob');
    await page.reload();
    await journal(page);
    assert.equal(await reading.innerText(),'Journal bob');
    assert.equal(await page.locator(field + ', ' + save).count(),0);
    assert.equal(await page.evaluate(() => JSON.stringify(sessionStorage).includes('Brouillon privé')),false);
    assert.equal(patches(app).length,0);
    assert.deepEqual(await app.read('players'),initial);
    await signIn('admin');
    await page.goto(app.origin);
    await journal(page);
    assert.equal(await local.count(),0);
    assert.equal(await saved.textContent(),admin.journal);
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
