'use strict';
const assert = require('node:assert/strict');
const { engine, touchOptions } = require('./helpers/ux-browser');
const {createLocalApp} = require('./helpers/local-app');

(async () => {
  const app = await createLocalApp({httpPreview:true});
  const errors = [];
  let browser;
  async function visit(account,width,height) {
    const mobile = width < 760;
    const p = await browser.newPage({viewport:{width,height},...touchOptions(mobile),locale:'fr-FR'});
    p.setDefaultTimeout(9500);
    p.on('pageerror', e => errors.push(e.message));
    await p.route('**/*',r => r.request().url().startsWith(app.origin+'/') ? r.continue() : r.abort());
    await p.context().addCookies([{name:'np_session',value:(await app.cookie(account)).split('=')[1],
      url:app.origin,httpOnly:true}]);
    await p.goto(app.origin);
    await p.locator('#db-loader').waitFor({state:'detached'});
    return p;
  }
  async function confirm(p,action,accept=false) {
    const answer = p.waitForEvent('dialog').then(async d => {
      const message = d.message();
      if (accept) await d.accept(); else await d.dismiss();
      assert.match(message,/Abandonner les modifications/);
    });
    await Promise.all([answer, action()]);
  }
  async function eventEditor() {
    const p = await visit('mj',375,667);
    const modal = p.locator('#m-event');
    const create = p.locator('#p-events-c button[onclick="openEventModal()"]').first();
    const title = p.locator('#ev-nom'), description = p.locator('#ev-desc');
    const text = 'Prévoir une arrivée discrète.';
    const key = k => p.keyboard.press(k);
    const agenda = p.locator('#accueil.active .au-home-links [data-au-route="evenements"]');
    assert.equal(await p.locator('#accueil .au-spot').count(),0);
    await agenda.tap();
    await create.tap();
    await modal.locator('[role=dialog][aria-modal=true]').waitFor();
    await p.locator('#ev-save').tap();
    assert.match(await p.locator('#ev-audience').innerText(),/titre/);
    assert.equal(await p.locator('#ev-audience').getAttribute('aria-live'),'polite');
    assert.equal(await title.getAttribute('aria-invalid'),'true');
    assert.equal(await title.getAttribute('aria-describedby'),'ev-audience');
    await title.fill('Sous les nuages');
    assert.equal(await title.getAttribute('aria-describedby'),null);
    const limit = p.locator('#ev-max');
    await limit.fill('-1');
    await p.locator('#ev-save').tap();
    assert.equal(await limit.getAttribute('aria-describedby'),'ev-max-help ev-audience');
    assert.equal(await limit.evaluate(el => document.activeElement === el),true);
    await limit.fill('0');
    assert.equal(await limit.getAttribute('aria-invalid'),null);
    assert.equal(await limit.getAttribute('aria-describedby'),'ev-max-help');
    await p.locator('#ev-date').fill('2099-01-08T20:30');
    await p.locator('#ev-notify').focus();
    await key('Tab');
    await modal.locator('.mclose:focus').waitFor();
    await key('Shift+Tab');
    await modal.locator('#ev-notify:focus').waitFor();
    await description.fill(text);
    await confirm(p, () => key('Escape'));
    await confirm(p, () => modal.getByRole('button',{name:'Annuler'}).tap());
    await confirm(p, () => p.goBack());
    await p.waitForFunction(() => location.hash==='#evenements' && history.state.npDepth===1);
    await modal.locator('#ev-desc:focus').waitFor();
    assert.equal(await description.inputValue(), text);
    assert.equal(await title.inputValue(), 'Sous les nuages');
    await p.locator('#ev-save').tap();
    await modal.waitFor({state:'hidden'});
    const saved = p.locator('#p-events-c .np-agenda-card').filter({hasText:'Sous les nuages'});
    await saved.locator('h3:focus').waitFor();
    await saved.getByRole('status').filter({hasText:'Brouillon enregistré'}).waitFor();
    for (const locator of [saved.locator('h3'),saved.getByRole('status')]){
      const box = await locator.boundingBox();
      assert.ok(box.y>=0 && box.y+box.height<(await p.locator('#main-tabs').boundingBox()).y);
    }
    assert.equal((await app.read('events')).value[0].desc, text);
    await create.tap();
    await title.fill('À abandonner');
    await confirm(p, () => p.goBack(), true);
    await agenda.and(p.locator(':focus')).waitFor();
    assert.equal(await modal.isVisible(),false);
    assert.equal((await app.read('events')).value.length,1);
    await p.goForward();
    await create.tap();
    assert.equal(await title.inputValue(),'');
    await key('Escape');
    await p.locator('#p-events-c button[onclick="openEventModal()"]:focus').waitFor();
    assert.equal(await modal.isVisible(),false);
    await p.close();
    console.log('Agenda · validation, clavier, refus et confirmation du retour, sauvegarde et restauration du focus.');
  }
  async function bestiary() {
    const p = await visit('admin',1366,768);
    await p.locator('#team-btn').click();
    await p.locator('#drawer-staff-section [data-drawer-page=bestiaire-admin]').click();
    const edit = p.locator('.beast-admin-card').filter({hasText:'Loup'}).getByRole('button',{name:'Éditer'});
    await edit.click();
    const modal = p.locator('#m-editb');
    const note = modal.getByLabel('Notes admin');
    const previous = await note.inputValue();
    await note.fill('Une modification en cours');
    await confirm(p, () => p.mouse.click(10,100));
    assert.equal(await note.inputValue(),'Une modification en cours');
    await confirm(p, () => modal.locator('.mclose').click(),true);
    await p.waitForFunction(() => document.activeElement?.textContent.includes('Éditer') &&
      document.activeElement?.closest('.beast-admin-card'));
    await edit.click();
    assert.equal(await note.inputValue(),previous);
    await p.keyboard.press('Escape');
    await modal.waitFor({state:'hidden'});
    assert.ok(p.url().endsWith('#bestiaire-admin'));
    assert.equal(app.requests.filter(r => r.action==='set' && r.key==='beasts').length,0);
    await p.close();
    console.log('Bestiaire · clic extérieur, fermeture confirmée, retour du focus, aucune écriture.');
  }
  async function character() {
    const p = await visit('admin',375,667);
    await p.locator('#team-btn').tap();
    await p.locator('#drawer-staff-section [data-drawer-page=joueurs]').tap();
    const create = p.locator('.players-add-btn');
    const modal = p.locator('#m-addp');
    const importer = modal.getByRole('button',{name:'Importer / recadrer'});
    await create.tap();
    await p.locator('#np-n').fill('Nora');
    await p.locator('#np-c').selectOption('Croisé');
    await p.locator('#np-mj-profile').filter({hasText:'Nora'}).waitFor();
    for (const action of [() => p.keyboard.press('Escape'), () => p.goBack()]) {
      await importer.tap();
      await p.locator('#m-avatar-crop.open .mclose:focus').waitFor();
      await action();
      await p.locator('#m-avatar-crop').waitFor({state:'hidden'});
      await p.waitForFunction(() => location.hash==='#joueurs' && document.activeElement?.closest('#m-addp.open'));
      assert.equal(await importer.evaluate(el => el===document.activeElement),true);
      assert.equal(await p.locator('#np-n').inputValue(),'Nora');
    }
    await confirm(p, () => p.keyboard.press('Escape'),true);
    await p.locator('.players-add-btn:focus').waitFor();
    await create.tap();
    assert.equal(await p.locator('#np-n').inputValue(),'');
    assert.equal(await p.locator('#np-mj-profile').isVisible(),false);
    await p.keyboard.press('Escape');
    await modal.waitFor({state:'hidden'});
    assert.equal(app.requests.filter(r => r.action==='set' && r.key==='players').length,0);
    await p.close();
    console.log('Personnage · recadrage refermé seul par Échap et Retour, aperçu réinitialisé après abandon.');
  }
  try {
    browser = await engine.launch();
    await eventEditor();
    await bestiary();
    await character();
    assert.deepEqual(errors,[]);
    assert.deepEqual(app.errors,[]);
  } finally { await browser?.close(); await app.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
