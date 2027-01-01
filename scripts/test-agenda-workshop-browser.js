'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { engine, chromium, touchOptions } = require('./helpers/ux-browser');
const { createLocalApp } = require('./helpers/local-app');

// Scenarios 11–15. All writes are handled by the isolated in-memory application.
(async () => {
  const app = await createLocalApp({httpPreview:true});
  const output = path.resolve(process.env.NP_TEST_OUTPUT || 'test-results/agenda-workshop');
  fs.mkdirSync(output, {recursive:true});
  const errors = [];
  async function capture(page, name) {
    await page.locator('#db-loader').waitFor({state:'detached'});
    await page.screenshot({path:path.join(output, 'mj-' + name + '.png'),animations:'disabled'});
  }
  let browser;
  async function visit(account, tab, width=1366, height=768, reducedMotion='no-preference') {
    const mobile = width < 761;
    const page = await browser.newPage({viewport:{width,height}, ...touchOptions(mobile),
      locale:'fr-FR', timezoneId:'Europe/Paris', reducedMotion});
    page.setDefaultTimeout(12000);
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route => route.request().url().startsWith(app.origin+'/') ? route.continue() : route.abort());
    await page.context().addCookies([{name:'np_session', value:(await app.cookie(account)).slice('np_session='.length),
      url:app.origin, httpOnly:true}]);
    await page.goto(app.origin + '/#' + tab);
    await page.locator('#' + tab + '.active').waitFor();
    return page;
  }
  async function workshop(width,height) {
    const page = await visit('admin', 'bestiaire-admin',width,height);
    await page.locator('#beast-admin-search-input').waitFor();
    await page.locator('#db-loader').waitFor({state:'detached'});
    await page.evaluate(() => document.fonts.ready);
    await page.locator('#bestiaire-admin').evaluate(el =>
      Promise.all(el.getAnimations().filter(a => a.animationName === 'tabFadeIn').map(a=>a.finished.catch(()=>{}))));
    assert.equal(await page.getByRole('button',{name:/Nouvelle créature/}).count(),1);
    assert.ok((await page.locator('.beast-admin-card .bnm').first().boundingBox()).y < height-100);
    const filters = page.locator('.beast-admin-advanced-filters summary');
    await filters.click();
    const status = page.locator('#beast-admin-filter-status');
    await status.selectOption('hidden');
    await page.locator('.beast-admin-card').filter({hasText:'Boss'}).waitFor();
    assert.equal(await page.locator('.beast-admin-card').filter({hasText:'Loup'}).count(),0);
    await page.getByRole('button',{name:'Réinitialiser les filtres'}).click();
    await filters.click();
    assert.equal(await status.inputValue(),'active');
    await page.locator('.beast-admin-tools summary').click();
    await page.getByRole('button',{name:'Zones d’apparition'}).waitFor();
    await page.locator('.beast-admin-tools summary').click();
    const edit = async text => {
      await page.locator('#beast-admin-search-input').fill('Loup');
      await page.locator('.beast-admin-card').filter({hasText:'Loup'}).getByRole('button',{name:'Éditer'}).click();
      const note = page.locator('#m-editb').getByLabel('Notes admin');
      assert.equal(await page.locator('#m-editb textarea[id^="eb-note"]').count(), 1);
      assert.equal(await note.inputValue(), text);
      // Reproduce keyboard focus through the sticky footer, without manually
      // revealing the textarea as a locator click or fill would do.
      await page.locator('#eb-de').focus();
      await page.keyboard.press('Tab');
      await page.waitForFunction(() => {
        const note = document.querySelector('#eb-note');
        const field = note.getBoundingClientRect();
        const label = note.labels[0].getBoundingClientRect();
        const panel = note.closest('.modal');
        const footer = panel.querySelector('.factions').getBoundingClientRect();
        return document.activeElement===note && label.top>=panel.getBoundingClientRect().top &&
          field.bottom<=footer.top-4 && field.width>panel.clientWidth*.8 &&
          note.contains(document.elementFromPoint(field.x+field.width/2,field.y+field.height/2));
      });
      assert.ok(await note.evaluate(el => parseFloat(getComputedStyle(el.labels[0]).fontSize)>=12));
      return note;
    };
    const note = await edit('SECRET STAFF'); // fixture only has legacy adminNotes
    for (const text of ['Rendez-vous au phare', '']) {
      await note.fill(text);
      await page.locator('#m-editb').getByRole('button',{name:'Enregistrer'}).click();
      await page.locator('#m-editb').waitFor({state:'hidden'});
      const stored = (await app.read('beasts')).value.find(b => b.id==='visible');
      assert.equal(stored.adminNote, text);
      assert.equal(stored.adminNotes, undefined);
      await page.reload();
      await edit(text);
      await capture(page, (text ? '15-note' : '15-effacement')+(width===1366?'':'-'+width));
    }
    await page.close();
    console.log('15 · Note héritée lue, modifiée et effacée après deux rechargements.');
  }
  async function eventEditor(motion) {
    await app.seed('events', []);
    await app.seed('np_syslog',[{action:'fixture',detail:'Entrée précédente',ts:1}]);
    await app.seed('players', app.players);
    const page = await visit('mj','evenements',375,667,motion);
    const modal = page.locator('#m-event');
    const events = async () => (await app.read('events')).value;
    const notifications = async () => (await app.read('players')).value.find(p => p.id==='p_alice').history.filter(h => h.type==='event');
    async function form(title,date) {
      await page.getByRole('button',{name:/Nouvel événement/}).first().tap();
      await page.locator('#ev-nom').fill(title);
      await page.locator('#ev-date').fill(date);
      await page.locator('#ev-desc').fill('Rendez-vous au pied du phare.');
      await page.waitForFunction(() => document.querySelector('#m-event .modal').getAnimations().every(a => a.playState !== 'running'));
      assert.equal(await page.locator('#ev-nom').inputValue(), title);
      assert.equal(await page.locator('#ev-desc').inputValue(), 'Rendez-vous au pied du phare.');
      for (const button of await modal.locator('.factions button:visible').all()) {
        assert.ok(await button.evaluate(el => {
          const r = el.getBoundingClientRect();
          return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth &&
            r.height >= 44 && el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        }), 'Bouton accessible sans défilement · ' + await button.innerText());
      }
    }
    async function save(label) {
      await modal.getByRole('button',{name:label,exact:true}).tap();
      await modal.waitFor({state:'hidden'});
    }
    const nextYear = new Date().getFullYear() + 1;
    await form('Expédition du navigateur',nextYear + '-01-08T21:30');
    await modal.locator('#ev-notify svg[aria-hidden=true]').waitFor();
    assert.match(await modal.locator('#ev-audience').innerText(),/cloche du Compagnon/);
    if(motion==='no-preference') {
      // On short screens WebKit may move focus beneath the pinned actions.
      for (const [width,height] of [[900,590],[320,640],[375,667]]) {
        await page.setViewportSize({width,height});
        await page.waitForFunction(([w,h]) => innerWidth===w && innerHeight===h, [width,height]);
        await modal.locator('#ev-max').focus();
        await page.keyboard.press('Tab');
        await page.waitForFunction(() => {
          const field = document.getElementById('ev-desc');
          const panel = field.closest('.modal');
          const footer = panel.querySelector('.factions').getBoundingClientRect();
          return document.activeElement===field && field.labels[0].getBoundingClientRect().top>=panel.getBoundingClientRect().top &&
            field.getBoundingClientRect().bottom<=footer.top-4 && panel.scrollWidth<=panel.clientWidth;
        });
      }
    }
    await capture(page, '13-publication');
    await save('Garder en brouillon');
    await page.waitForFunction(()=>_dbVersions.np_syslog && !_DB_WRITE_QUEUE.np_syslog);
    const log=(await app.read('np_syslog')).value;
    assert.equal(log[0].action,'event_cree');
    assert.equal(log.at(-1).action,'fixture');
    assert.ok((await events())[0].hidden);
    assert.equal((await notifications()).length,0);
    await page.reload();
    await page.getByRole('button',{name:/Modifier/}).first().tap();
    assert.equal(await page.locator('#ev-nom').inputValue(), 'Expédition du navigateur');
    await save('Publier et notifier');
    assert.equal((await events())[0].hidden,false);
    assert.equal((await notifications()).length,1);
    await form('Expédition silencieuse',nextYear + '-02-08T21:30');
    await save('Publier sans notifier');
    const confirmed=page.locator('.np-agenda-card').filter({hasText:'Expédition silencieuse'});
    await confirmed.getByRole('status').filter({hasText:'Événement publié'}).waitFor();
    for(const entry of [confirmed.locator('h3'),confirmed.getByRole('status')]){
      const box=await entry.boundingBox();
      assert.ok(box.y>=0 && box.y+box.height<(await page.locator('#main-tabs').boundingBox()).y);
    }
    assert.equal(await page.locator('#notif.show').count(),0);
    assert.equal(app.requests.filter(r=>r.key==='np_syslog' && r.status>=400).length,0);
    await form('Au phare','2026-01-08T21:30');
    assert.equal(await page.locator('#ev-notify').isVisible(), false);
    await capture(page, '13-archive');
    await save('Archiver sans notifier');
    assert.equal((await notifications()).length,1);
    assert.ok((await events()).every(e => !e.hidden));
    await page.close();
    const player = await visit('alice','evenements');
    await player.locator('#notif-bell').click();
    const panel = await player.locator('#notif-panel').innerText();
    assert.match(panel,/Expédition du navigateur/);
    assert.doesNotMatch(panel,/Expédition silencieuse|Au phare/);
    assert.equal(await player.locator('#notif-panel [data-own-player-action]').count(),0);
    await player.close();
    console.log('13 · Brouillon, publication avec ou sans alerte, archivage et cloche joueur · ' + motion);
  }
  async function panel(width,height) {
    const page = await visit('mj','panel-mj',width,height);
    await page.locator('.mj-welcome').filter({hasText:'#le-phare'}).waitFor();
    assert.doesNotMatch(await page.locator('.mj-welcome').evaluate(el=>getComputedStyle(el).backgroundImage),/url\(/);
    await page.getByRole('button',{name:'Essayer une scène'}).click();
    const response = page.getByLabel('Réponse du MJ');
    const text = 'La lumière du phare vacille dans la nappe de brouillard.';
    await response.fill(text);
    await response.press('Control+s');
    await page.getByText('Texte conservé pour cet essai.').waitFor();
    const preview = page.getByRole('button',{name:'Aperçu de l’essai'});
    await preview.click();
    const dialog = page.getByRole('dialog');
    assert.match(await dialog.innerText(), /#le-phare/);
    await dialog.getByText(text).waitFor();
    const back=await dialog.getByRole('button',{name:'Retour'}).boundingBox();
    const submit=await dialog.getByRole('button',{name:'Simuler l’envoi'}).boundingBox();
    assert.ok(width<761 ? back.y+back.height<=submit.y : back.x+back.width<=submit.x);
    await capture(page, '14-apercu-'+width);
    await page.keyboard.press('Escape');
    assert.equal(await response.inputValue(), text);
    await preview.click();
    await page.getByRole('button',{name:'Simuler l’envoi'}).click();
    await page.getByText('Envoi simulé').waitFor();
    assert.ok(app.requests.filter(r => r.name==='mj-panel').every(r => r.action==='list'));
    await page.close();
    console.log('14 · Aperçu, retour, salon et simulation locale vérifiés.');
  }
  const expedition = {id:'phare',nom:'Expédition du navigateur au phare boréal',type:'exploration',
    max:3,inscrits:[],date:Date.now()+86400000};
  async function attendance(width, height, motion) {
    await app.seed('events', [expedition,{...expedition,id:'sans-date',nom:'Départ à confirmer',date:null}]);
    const page = await visit('alice','accueil',width,height,motion);
    await page.locator('.au-spot').tap();
    const card = page.locator('.np-agenda-card').first();
    await page.locator('.np-agenda-card').nth(1).waitFor();
    assert.equal(await card.getAttribute('data-event-id'),'phare','La sortie sans date passe après le prochain rendez-vous');
    async function checkBar(phase) {
      const buttons = await page.locator('#main-tabs button:visible').evaluateAll(nodes => nodes.map(button => {
        const r = button.getBoundingClientRect();
        return button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      }));
      assert.deepEqual(buttons,[true,true,true,true,true],phase + ' · 5 cibles tactiles');
    }
    await card.waitFor();
    await page.locator('#db-loader').waitFor({state:'detached'});
    await page.waitForTimeout(450);
    const topBar = await page.locator('#main-tabs').boundingBox();
    assert.equal(await card.getByRole('button').count(),0);
    assert.match(await card.innerText(),/0\s*\/\s*3/);
    assert.match(await card.locator('.np-agenda-meta .np-agenda-places').innerText(),/3 places libres/);
    for (const selector of ['.np-agenda-date','.np-agenda-places','h3']) {
      const rect = await card.locator(selector).boundingBox();
      assert.ok(rect.y>=0 && rect.y+rect.height<=topBar.y, selector+' visible à l’ouverture · '+width);
    }
    await checkBar('Avant');
    // The group is supplied by the game. A player can only inspect its members.
    assert.equal(await page.evaluate(()=>eventInscrit('phare')),false);
    assert.deepEqual((await app.read('events')).value[0].inscrits,[]);
    await app.seed('events', [{...expedition,inscrits:['Alice']}]);
    await page.locator('#burger-btn').tap();
    await page.locator('#univers.active').waitFor();
    await page.reload();
    await page.locator('#univers.active [data-drawer-page=synopsis]').waitFor();
    assert.equal(new URL(page.url()).hash,'#univers');
    await page.locator('#hdr-back').tap();
    await page.locator('#evenements.active').waitFor();
    await card.locator('.np-agenda-participant-own').filter({hasText:/Alice.*toi/}).waitFor();
    assert.match(await card.innerText(),/1\s*\/\s*3/);
    await page.locator('#db-loader').waitFor({state:'detached'});
    assert.equal(await card.getByRole('button').count(),0);
    assert.match(await card.locator('.np-agenda-meta .np-agenda-places').innerText(),/2 places libres/);
    await capture(page,'11-lecture-' + width);
    await checkBar('Après rechargement');
    await page.close();
    console.log('11 · Agenda en lecture seule, groupe actualisé et 5 cibles tactiles · ' + width + ' · ' + motion);
  }
  async function withdraw() {
    const page = await visit('alice','evenements');
    const card = page.locator('.np-agenda-card');
    assert.match(await card.innerText(),/1\s*\/\s*3/);
    assert.equal(await card.getByRole('button').count(),0);
    assert.equal(await page.evaluate(()=>eventDesinscrit('phare')),false);
    assert.deepEqual((await app.read('events')).value[0].inscrits,['Alice']);
    assert.equal(app.requests.filter(r=>r.action==='set_event_participation').length,0);
    await app.seed('events', [expedition]);
    await page.reload();
    await card.waitFor();
    assert.equal(await card.getByRole('button').count(),0);
    assert.equal(await card.locator('.np-agenda-participant-own').count(),0);
    assert.match(await card.innerText(),/0\s*\/\s*3/);
    await card.scrollIntoViewIfNeeded();
    await capture(page, '12-annulation');
    await page.close();
    console.log('12 · 1/3 puis 0/3 après rechargement, sans intervention du joueur.');
  }
  async function dates() {
    await app.seed('events', [{...expedition, date:Date.parse('2026-12-16T20:30:00+01:00')}]);
    const page = await visit('mj','accueil',375,667);
    for (const [now, label] of [['2026-12-14T23:59','16 déc.'],['2026-12-15T00:01','Demain'],
      ['2026-12-15T19:13','Demain'],['2026-12-15T23:59','Demain'],['2026-12-16T00:01','Aujourd’hui'],['2026-12-16T20:01','Aujourd’hui']]) {
      await page.clock.setFixedTime(new Date(now+':00+01:00'));
      await page.evaluate(() => renderAccueil('p-accueil-c'));
      const agenda = page.locator('.au-home-links .au-spot[data-au-route="evenements"]');
      assert.equal(await page.locator('#accueil [data-au-route="evenements"]').count(),1);
      assert.equal(await agenda.locator('strong').innerText(),expedition.nom);
      const detail = agenda.locator('time');
      assert.equal(await detail.textContent(),label + ' à 20 h 30');
      assert.equal(await detail.getAttribute('datetime'),'2026-12-16T19:30:00.000Z');
      assert.match(await detail.getAttribute('title'),/16 décembre à 20:30/);
      if (label !== '16 déc.') assert.ok((await detail.getAttribute('aria-label')).includes(label));
      if (now.endsWith('19:13')) {
        await detail.scrollIntoViewIfNeeded();
        await capture(page,'13-demain');
      }
    }
    // Paris changes clocks in October. 00:01 to 23:59 on the next day exceeds 48 hours.
    assert.equal(await page.evaluate(() => NPAurora.eventDay(new Date(2026,9,25,23,59),new Date(2026,9,24,0,1))), 'Demain');
    await page.close();
    console.log('13 · Jour local, minuit et changement d’heure vérifiés sur la carte de l’agenda.');
  }
  try {
    browser = await engine.launch(engine === chromium && process.env.NP_CHROME ? {channel:'chrome'} : {});
    const beasts = (await app.read('beasts')).value;
    await workshop(1366,768);
    await app.seed('beasts',beasts);
    await workshop(390,844);
    for (const motion of ['no-preference','reduce']) {
      await eventEditor(motion);
      await attendance(320,640,motion);
      await attendance(375,667,motion);
    }
    await withdraw();
    await dates();
    await panel(1366,768);
    await panel(390,844);
    assert.deepEqual(errors,[]);
    assert.deepEqual(app.errors,[]);
  } finally {
    if (browser) await browser.close();
    await app.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
