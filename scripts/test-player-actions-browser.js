'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { createLocalApp } = require('./helpers/local-app');

function bounded(promise, label) {
  let timer;
  return Promise.race([promise, new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Timeout: ' + label)), 15000);
  })]).finally(() => clearTimeout(timer));
}

// Real browser + production handlers + an isolated PostgreSQL fixture. Error
// responses are intercepted only for the failure scenarios below.
(async () => {
  const app = await createLocalApp();
  const output = path.resolve(process.env.NP_TEST_OUTPUT || 'test-results/player-actions');
  fs.mkdirSync(output, { recursive: true });
  let browser;
  let page;
  let releasePending;
  const observations = [];
  const errors = [];
  const dbUrl = '**/.netlify/functions/db';
  try {
    const now = Date.now();
    const players = (await app.read('players')).value;
    const alice = players.find(player => player.id === 'p_alice');
    const bob = players.find(player => player.id === 'p_bob');
    alice.inventory = [{ id: 'potion', name: 'Potion boréale', category: 'Consommable', qty: 4 }];
    alice.history = [
      { ts: now - 2000, type: 'item', text: 'Équipement reçu', by: 'Maitre' },
      { ts: now - 1000, type: 'xp', text: 'XP de la dernière session', by: 'Maitre' }
    ];
    bob.inventory = [{ id: 'potion', name: 'Potion de Bob', category: 'Consommable', qty: 7 }];
    const admin=players.find(player=>player.id==='p_admin');
    admin.inventory=structuredClone(alice.inventory);
    admin.history=structuredClone(alice.history);
    admin.history.push({ ts:now-600, type:'xp', text:'Expédition terminée', by:'Maitre' });
    admin.statuts=[{id:'blesse',desc:'Contrôle de la fiche',source:'mj',posedBy:'MJ Discord',posedAt:now}];
    const linkedStaff = ['Maitre', 'Designer'];
    for (const pseudo of linkedStaff) {
      const account = app.accounts.find(entry => entry.pseudo === pseudo);
      account.pid = 'p_' + account.id;
      players.push({...structuredClone(admin), id:account.pid, name:pseudo, journal:'Journal '+pseudo});
    }
    await app.seed('accounts',app.accounts);
    alice.history.push({ts:now-500,type:'combat',text:'Combat sur la glace',by:'Maitre'});
    alice.equipment.helmet='Casque de voyage';
    alice.statuts=[{id:'blesse',desc:'Blessure légère',source:'mj',posedBy:'MJ Discord',posedAt:now}];
    alice.classe='Duelliste';
    alice.journal='Du haut du col, le camp est visible.\nRetour par le sentier du lac.';
    const originalBob = JSON.parse(JSON.stringify(bob));
    await app.seed('players', players);
    const visibleEvent = { id: 'expedition', nom: 'Expédition du navigateur', date: now + 86400000, type: 'exploration', desc: 'Rendez-vous au camp.', max: 3, hidden: false, inscrits: ['Bob'] };
    const hiddenEvent = { id: 'secret', nom: 'Événement masqué de test', date: now + 43200000, type: 'social', max: 0, hidden: true, inscrits: [] };
    const joined={...visibleEvent,id:'already',nom:'Au refuge',date:now+172800000,inscrits:['Alice','Bob']};
    await app.seed('events', [visibleEvent, hiddenEvent, joined]);
    const initialPlayers=await app.read('players'), initialEvents=await app.read('events');

    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror', error => errors.push(error.stack || error.message));
    await page.route('**/*', route => route.request().url().startsWith(app.origin+'/') ? route.continue() : route.abort());

    async function ready(pseudo = 'Alice') {
      await page.waitForFunction(name => window.CU && (CU.pseudo || CU.name) === name, pseudo);
      await page.waitForFunction(() => {
        const overlay = document.getElementById('login-transition-overlay');
        const flash = document.getElementById('lto-flash');
        return (!overlay || !overlay.classList.contains('active')) && (!flash || getComputedStyle(flash).opacity === '0');
      });
    }
    async function spyNotices() {
      await page.evaluate(() => {
        if (!window.__playerActionNoticeSpy) {
          const previous = window.notif;
          window.notif = function (message, type) {
            window.__playerActionNotices.push({ message, type });
            return previous.apply(this, arguments);
          };
          window.__playerActionNoticeSpy = true;
        }
        window.__playerActionNotices = [];
      });
    }
    async function login(pseudo) {
      await page.evaluate(() => showScreen('s-login'));
      await page.locator('#login-id').fill(pseudo);
      await page.locator('#login-pass').fill(pseudo + '-audit-123!');
      await page.locator('#login-submit').click();
      await ready(pseudo);
      await spyNotices();
    }
    async function reload(pseudo='Admin') {
      await page.reload({ waitUntil: 'load' });
      await ready(pseudo);
      await spyNotices();
    }
    async function chapter(name) {
      await page.locator('.np-sheet-nav [aria-controls=np-sheet-' + name + ']').click();
      await page.locator('#np-sheet-' + name + ':focus').waitFor();
    }
    async function personalSheet(pseudo) {
      const start = app.requests.length;
      await page.locator('#main-tabs [data-app-tab=fiche]').click();
      await page.locator('#fiche.active').waitFor();
      const sheet = page.locator('#fiche');
      assert.equal(await sheet.locator('#p-nom').innerText(), pseudo);
      assert.equal(await sheet.locator('#np-sheet-management').isVisible(), false);
      for (const name of ['resources','inventory','stories','oath']) {
        await chapter(name);
        assert.equal(await sheet.locator('input, textarea, select, form, [contenteditable], #p-inv-staff, #p-consume-card').count(),0);
        const unexpected = await sheet.locator('button').evaluateAll(nodes => nodes
          .filter(b => !b.closest('.np-sheet-nav, #p-hist-filters') && b.id !== 'np-sheet-archives')
          .filter(b => !b.matches('#np-sheet-inventory button[data-inv-read]:is([data-inv-slot], [data-inv-point], [data-inv-item], [data-inv-filter]), #np-inv-detail button[data-inv-read]:is([data-inv-close], [data-inv-browse])'))
          .map(b => b.outerHTML.slice(0,100)));
        assert.deepEqual(unexpected, [], pseudo + ' · ' + name);
        assert.doesNotMatch(await sheet.textContent(), /déclarer une consommation|enregistrer le journal|modifier le portrait/i);
      }
      assert.match(await sheet.locator('#p-journal-fiche-content .np-journal-reading').textContent(), /Journal/);
      assert.match(await sheet.locator('#p-inv-c').textContent(),/Potion boréale/);
      assert.match(await sheet.locator('#p-statuts-content').textContent(), /Blessé/);
      assert.equal(await page.evaluate(async () => {
        const pid = CU.pid;
        return typeof window.playerConsume === 'undefined' && !canManageSheet(pid)
          && !await addStatutFiche(pid) && !await removeStatutFiche(pid,0)
          && !await saveJournalFiche(pid) && !await saveJournal();
      }), true);
      assert.deepEqual(app.requests.slice(start).filter(r => r.name === 'db' &&
        (['patch_own_player','consume_own_item'].includes(r.action) || (r.key==='players' && r.action==='set'))), []);
    }
    async function adminState() {
      return (await app.read('players')).value.find(player => player.id === 'p_admin');
    }
    async function cachedAdmin() {
      return page.evaluate(() => gpid('p_admin'));
    }
    function responseFor(action) {
      const pending = page.waitForResponse(response => response.url().endsWith('/.netlify/functions/db') && response.request().postDataJSON()?.action === action);
      pending.catch(() => {});
      return pending;
    }
    async function clickAction(locator, action) {
      const response = responseFor(action);
      await locator.click();
      return response;
    }
    async function simulateFailure(action, run) {
      await spyNotices();
      const fail = route => route.request().postDataJSON()?.action === action
        ? route.fulfill({ status: 503, contentType: 'application/json', body: '{"ok":false,"error":"Échec de sauvegarde simulé"}' })
        : route.continue();
      await page.route(dbUrl, fail);
      try {
        assert.equal((await run()).status(), 503);
        await page.waitForFunction(() => __playerActionNotices.some(notice => notice.type === 'err'));
        assert.equal(await page.evaluate(() => __playerActionNotices.some(notice => notice.type === 'ok')), false);
      } finally {
        await page.unroute(dbUrl, fail);
      }
    }

    async function checkClosedMenu() {
      await page.locator('#univers.active').waitFor({state:'hidden'});
      assert.equal(await page.locator('#univers').isVisible(), false);
      assert.equal(await page.locator('#burger-btn').getAttribute('aria-current'), null);
      assert.equal(await page.locator('#mobile-drawer, #mobile-drawer-overlay').count(), 0);
    }

    await page.goto(app.origin, { waitUntil: 'load' });
    await page.waitForFunction(() => typeof window.loginUnified === 'function');
    await login('Alice');
    await page.evaluate(() => switchTab('accueil', null));
    assert.match(await page.locator('#p-accueil-c').textContent(), /Expédition du navigateur/);
    assert.doesNotMatch(await page.locator('#p-accueil-c').textContent(), /Événement masqué de test/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.screenshot({ path: path.join(output, 'home-desktop.png'), fullPage: true, animations: 'disabled' });
    await page.setViewportSize({ width: 390, height: 844 });
    await checkClosedMenu();
    await page.screenshot({ path: path.join(output, 'home-mobile.png'), fullPage: true, animations: 'disabled' });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await reload('Alice');
    await checkClosedMenu();
    await page.screenshot({ path: path.join(output, 'home-mobile-reload.png'), fullPage: true, animations: 'disabled' });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.locator('#burger-btn').click();
    const menu = page.locator('#univers.active');
    await menu.waitFor();
    assert.equal(new URL(page.url()).hash, '#univers');
    assert.equal(await page.getByRole('dialog').count(), 0);
    assert.ok(await menu.evaluate(el => {
      const box = el.getBoundingClientRect();
      return box.left >= -1 && box.top >= -1 && box.top < innerHeight &&
        box.right <= innerWidth+1 && el.scrollWidth <= el.clientWidth+1;
    }), 'Page Univers accessible sans débordement horizontal sur mobile');
    await page.screenshot({ path: path.join(output, 'home-mobile-menu.png'), fullPage: true, animations: 'disabled' });
    assert.equal(await menu.locator('[data-drawer-page]:visible').count(),6);
    await page.locator('#hdr-back').click();
    await page.locator('#accueil.active').waitFor();
    await checkClosedMenu();
    await page.locator('#accueil.active [data-au-route=journal]').click();
    await page.locator('#fiche.active #np-sheet-stories:focus').waitFor();
    await page.locator('#main-tabs [data-app-tab=evenements]').click();
    await page.locator('#p-events-c').waitFor({ state: 'visible' });
    await checkClosedMenu();
    await page.locator('#main-tabs [data-app-tab=accueil]').click();
    await page.locator('#p-accueil-c').waitFor({ state: 'visible' });
    await page.setViewportSize({ width: 1440, height: 1000 });
    observations.push('Login réel ; accueil et agenda cohérents ; navigation joueur desktop/mobile par vrais clics, sans débordement horizontal.');

    const noMutations = () => assert.deepEqual(app.requests.filter(r => r.name === 'db' &&
      ['set','delete','patch_own_player','set_event_participation','dismiss_notifications','consume_own_item'].includes(r.action)), []);
    async function readOnly(width, height) {
      await page.setViewportSize({width,height});
      const capture = async (label, selector) => {
        await page.locator(selector).scrollIntoViewIfNeeded();
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, label);
        await page.screenshot({path:path.join(output, label+'-'+width+'.png'),animations:'disabled'});
      };
      await page.evaluate(() => switchTab('accueil'));
      const shortcut = page.locator('#p-accueil-c [data-au-route="journal"]').first();
      assert.equal(await page.locator('#p-accueil-c [aria-label*="Écrire"]').count(), 0);
      await shortcut.click();
      const journal = page.locator('#p-journal-fiche-content');
      await journal.waitFor({state:'visible'});
      assert.equal(await journal.locator('.np-journal-reading').textContent(), alice.journal);
      assert.equal(await journal.locator('textarea,button,form,[contenteditable],em').count(), 0);
      assert.equal(await journal.locator('.np-journal-reading').evaluate(el => getComputedStyle(el).whiteSpace), 'pre-wrap');
      await capture('journal','#np-sheet-stories');
      await chapter('resources');
      assert.match(await page.locator('#p-statuts-content').innerText(),/Blessé/);
      await chapter('inventory');
      assert.match(await page.locator('#p-inv-statuts').innerText(),/Blessé/);
      assert.match(await page.locator('#p-inv-c').innerText(),/Potion boréale/);
      assert.match(await page.locator('#p-inv-c').innerText(),/×4/);
      assert.match(await page.locator('#p-equip').innerText(),/Casque de voyage/);
      assert.equal(await page.locator('#fiche :is(input,textarea,select,form,[contenteditable]), #p-csel, #p-cnote, #p-consume-card, #p-inv-staff, #fiche .np-sheet-avatar-edit, #fiche [onclick*="StatutFiche"]').count(),0);
      assert.doesNotMatch(await page.locator('#fiche').textContent(),/déclarer une consommation|enregistrer le journal|modifier le portrait/i);
      await page.locator('#p-hist-filters button').last().click();
      assert.equal(await page.locator('#p-hist-filters [aria-pressed=true]').count(),1);
      await page.locator('#p-hist-filters button').first().click();
      await capture('inventaire','#np-sheet-inventory');
      await page.evaluate(() => switchTab('evenements'));
      const agenda=page.locator('#p-events-c');
      await agenda.waitFor({state:'visible'});
      assert.match(await agenda.innerText(),/Expédition du navigateur/);
      assert.match(await agenda.textContent(),/Tu participes/);
      assert.match(await agenda.textContent(),/Bob/);
      assert.doesNotMatch(await agenda.textContent(),/Événement masqué|Rejoins le groupe|depuis l.agenda/);
      assert.equal(await agenda.locator('button,form,.np-agenda-actions').count(),0);
      await capture('agenda','#p-events-c .np-agenda-card:first-child');
      await page.evaluate(() => toggleNotifPanel());
      await page.locator('#notif-panel [data-notices]').waitFor({state:'visible'});
      assert.equal(await page.locator('#notif-panel [data-notices] > div').count(),alice.history.length);
      assert.equal(await page.locator('#notif-panel [data-notices] button,#notif-panel [data-own-player-action],#notif-panel [onclick*=Notif]').count(),0);
      assert.doesNotMatch(await page.locator('#notif-panel').innerText(),/effacer/i);
      await capture('notifications','#notif-panel');
      await page.keyboard.press('Escape');
      await page.locator('#evenements.active').waitFor();
      await page.evaluate(() => switchTab('archives'));
      await page.locator('.np-archives-toolbar input').fill('glace');
      await page.locator('.np-archive-item').click();
      assert.match(await page.locator('.np-archive-detail').innerText(),/glace/);
      assert.equal(await page.locator('.np-archive-tools').count(),0);
      await page.evaluate(() => openFirstSteps());
      const guide = await page.locator('#p-first-steps-c').textContent();
      assert.match(guide, /Tu joues sur Discord/);
      assert.match(guide, /Sur Discord, retrouve ton groupe et indique au maître du jeu ce que fait ton personnage/);
      assert.doesNotMatch(guide, /participer depuis|déclarer une consommation|inscription aux événements/);
      await page.locator('#hdr-profile').click();
      await page.locator('#del-account-open').waitFor({state:'visible'});
      assert.equal(await page.locator('#mp-old').isVisible(),false);
      await page.locator('#np-account-password-title').click();
      assert.equal(await page.locator('.np-account-password-card input:visible').count(),3);
      assert.equal(await page.locator('.np-account-view [onclick*="AvatarCrop"],button.np-account-avatar').count(),0);
      await page.evaluate(() => openSettings('collection'));
      await page.locator('.profile-collection-shell').waitFor({state:'visible'});
      const commands=await page.evaluate(() => getCommandItems().map(item=>item.id));
      for (const id of ['journal','inventory','archives','evenements','collection']) assert.ok(commands.includes(id),id);
      for (const id of ['combat-mj','panel-mj','joueurs','database','apparitions']) assert.ok(!commands.includes(id),id);
      await page.evaluate(() => { for(const tab of ['joueurs','combat-mj','panel-mj','database','apparitions']) switchTab(tab); });
      assert.equal(await page.locator(':is(#joueurs,#combat-mj,#panel-mj,#database,#apparitions).active').count(),0);
      for (const key of ['Space','Shift+Enter','Control+z']) await page.keyboard.press(key);
      const untouched=await page.evaluate(async () => {
        const pid=CU.pid;
        const detached=document.createElement('div');
        renderJournalReading({name:'Voyageur', journal:'<em>Note</em>'}, detached);
        if(detached.querySelector('em') || !detached.textContent.includes('<em>Note</em>')) return false;
        const snapshot=()=>JSON.stringify([CU.pid,gpid(pid),getEvents(),getLieux(),_cs,_csHist]);
        const before=snapshot();
        if(typeof window.playerConsume !== 'undefined') return false;
        await clearAllNotifs(pid); await deleteNotif(pid,gpid(pid).history[0].ts);
        await eventInscrit('expedition'); await eventDesinscrit('already');
        await saveJournalFiche(pid); await saveJournal(); await npJournal.save(pid);
        openAvatarCropFor(pid); openModal('m-drop'); openModal('m-event'); openModal('m-avatar-crop');
        await addStatutFiche(pid); await removeStatutFiche(pid,0); addNotifToPlayer(pid,'essai');
        openProgPanel(pid); oAI(pid); oRI(pid); await saveProgressionPlayer({...gpid(pid),xp:10});
        carteAddMode(); _openLieuModal(); await saveLieu(); await _toggleLieuVisible('camp');
        combatStart(); combatToggleFighter(pid,'player'); cDeclareAction(0,'pass'); combatResolve();
        combatNewFromArchive(); await combatSaveArchive(); await combatLoadArchive('x'); await combatDeleteArchive('x');
        await combatEnd(); await saveCombatArchives([]); await _migrateLegacyCombatArchivesForCurrentSession();
        loadPlayer('p_bob');
        try { await sv('players',[]); } catch { /* écriture refusée */ }
        return before===snapshot() && !document.querySelector('.moverlay.open');
      });
      assert.equal(untouched,true,'Les anciennes commandes ne changent ni la fiche ni le combat local');
      noMutations();
    }
    await readOnly(1440,1000);
    await readOnly(390,844);
    assert.deepEqual(await app.read('players'), initialPlayers);
    assert.deepEqual(await app.read('events'), initialEvents);
    observations.push('Joueur sur PC et mobile, fiche, journal, historique, agenda, notifications, archives, guide, compte et raccourcis en consultation. Aucune écriture de jeu.');

    await page.setViewportSize({width:1440,height:1000});
    await login('Designer');
    await personalSheet('Designer');
    await page.evaluate(() => loadPlayer('p_alice'));
    assert.equal(await page.locator('#p-nom').innerText(), 'Designer');
    assert.equal(await page.locator('#p-inv-staff').count(), 0);
    await login('Maitre');
    await personalSheet('Maitre');
    await page.evaluate(() => switchTab('evenements'));
    await page.locator('#p-events-c [onclick^="openEventModal"]').first().waitFor({state:'visible'});
    await page.evaluate(() => switchTab('combat-mj'));
    await page.locator('#panel-mj.active').waitFor({state:'visible'});
    assert.equal(await page.locator('#combat-mj.active').count(),0);
    await page.evaluate(() => loadPlayer('p_alice'));
    await chapter('inventory');
    assert.equal(await page.locator('#p-inv-staff, #shero-admin-btns, #p-statuts-admin button').count(),0);
    assert.equal(await page.locator('#journal-fiche-text').count(),0);
    await personalSheet('Maitre');
    observations.push('Suivi NP accessible et commandes manuelles de jeu absentes en consultation. Fiches personnelles du MJ et du designer en consultation.');
    await login('Admin');
    await personalSheet('Admin');
    await page.evaluate(() => switchTab('joueurs'));
    await page.locator('#pr-p_admin .player-view').click();
    await page.locator('#np-sheet-management').waitFor({state:'visible'});
    await chapter('stories');
    await page.locator('#p-journal-fiche-content .np-journal-reading').waitFor({state:'visible'});
    assert.equal(await page.locator('#journal-fiche-text').count(),0);
    assert.equal(await page.locator('#p-av button.np-sheet-avatar-edit').count(),1);
    await chapter('inventory');
    assert.equal(await page.locator('#p-inv-staff, #shero-admin-btns, #p-statuts-admin button').count(),0);
    assert.equal(await page.locator('#p-consume-card, #p-cnote, #p-csel').count(), 0);
    await personalSheet('Admin');
    await page.setViewportSize({width:390,height:844});
    await page.evaluate(() => loadPlayer('p_alice'));
    await page.locator('#np-sheet-management').waitFor({state:'visible'});
    await personalSheet('Admin');
    await reload();
    await personalSheet('Admin');
    await page.setViewportSize({width:1440,height:1000});
    assert.deepEqual(await app.read('players'), initialPlayers);
    assert.deepEqual(await app.read('events'), initialEvents);
    observations.push('Ma fiche en lecture seule après gestion de son propre personnage et de celui d’un joueur, sur PC et mobile.');

    await page.locator('#notif-bell').click();
    const knownSelector = `#notif-panel button[onclick="deleteNotif('p_admin',${now - 2000})"]`;
    let captured;
    const capture = new Promise(resolve => { captured = resolve; });
    const gate = new Promise(resolve => { releasePending = resolve; });
    let count = 0;
    const holdDismiss = async route => {
      if (route.request().postDataJSON()?.action === 'dismiss_notifications') {
        count++;
        captured();
        await gate;
      }
      await route.continue();
    };
    await page.route(dbUrl, holdDismiss);
    const firstResponse = responseFor('dismiss_notifications');
    await page.locator(knownSelector).dblclick();
    await bounded(capture, 'notification request intercepted');
    assert.equal(count, 1, 'Une seule requête lors du double clic.');
    assert.equal(await page.locator(knownSelector).isDisabled(), true);
    releasePending();
    releasePending = null;
    assert.equal((await firstResponse).status(), 200);
    await page.waitForFunction(ts => (gpid('p_admin').notifDeleted || []).includes(ts), now - 2000);
    await page.unroute(dbUrl, holdDismiss);
    assert.equal((await adminState()).history.length, 3, 'Masquer une notification conserve l’historique.');
    assert.deepEqual((await app.read('players')).value.find(player => player.id === 'p_bob'), originalBob);
    await reload();
    await page.locator('#notifications.active #notif-panel').waitFor();
    assert.equal(await page.locator(knownSelector).count(), 0);
    const beforeDismissFailure = await cachedAdmin();
    await simulateFailure('dismiss_notifications', () => clickAction(page.getByRole('button', { name: 'TOUT EFFACER', exact: true }), 'dismiss_notifications'));
    assert.deepEqual((await cachedAdmin()).notifDeleted, beforeDismissFailure.notifDeleted);
    assert.deepEqual((await adminState()).notifDeleted, beforeDismissFailure.notifDeleted);
    await reload();
    await page.locator('#notifications.active #notif-panel').waitFor();
    assert.equal((await clickAction(page.getByRole('button', { name: 'TOUT EFFACER', exact: true }), 'dismiss_notifications')).status(), 200);
    await page.waitForFunction(() => getPlayerNotifs('p_admin').length === 0);
    await reload();
    await page.locator('#notifications.active #notif-panel').waitFor();
    assert.match(await page.locator('#notif-panel').textContent(), /Aucune notification/);
    assert.equal((await adminState()).history.length, 3);
    await page.locator('#notif-bell').click();
    observations.push('Suppression individuelle et globale des notifications persistée ; refus API sans effacement local et historique conservé.');

    await page.evaluate(() => switchTab('evenements'));
    await page.locator('#p-events-c [onclick^="openEventModal"]').first().click();
    await page.locator('#m-event.open').waitFor({state:'visible'});
    await page.keyboard.press('Escape');
    observations.push('Administration des événements accessible au staff.');

    await reload();
    const concurrentPlayers = (await app.read('players')).value;
    concurrentPlayers.find(player => player.id === 'p_bob').journal = 'Modification concurrente conservée';
    const newNotice = {ts:now, type:'item', text:'Arrivée au camp', by:'Maitre'};
    concurrentPlayers.find(player => player.id === admin.id).history.push(newNotice);
    await app.seed('players', concurrentPlayers);
    await spyNotices();
    const beforeConflict = await cachedAdmin();
    const stale = responseFor('dismiss_notifications');
    assert.equal(await page.evaluate(() => clearAllNotifs(CU.pid)),false);
    assert.equal((await stale).status(), 409);
    await page.waitForFunction(() => __playerActionNotices.some(notice => notice.type === 'err'));
    assert.equal(await page.evaluate(() => __playerActionNotices.some(notice => notice.type === 'ok')), false);
    assert.deepEqual(await cachedAdmin(), beforeConflict);
    assert.deepEqual((await app.read('players')).value, concurrentPlayers);
    observations.push('Révision périmée. Aucun effacement local et modification concurrente intacte.');

    await reload();
    await page.evaluate(() => loadPlayer('p_admin'));
    await chapter('inventory');
    assert.equal(await page.locator('#p-inv-staff, #shero-admin-btns, #p-statuts-admin button').count(),0);
    let saved;
    const savedOnServer = new Promise(resolve => { saved = resolve; });
    const lateGate = new Promise(resolve => { releasePending = resolve; });
    const lateReply = async route => {
      if (route.request().postDataJSON()?.action !== 'dismiss_notifications') return route.continue();
      const response = await route.fetch();
      saved(response.status());
      await lateGate;
      await route.fulfill({ response });
    };
    await page.route(dbUrl, lateReply);
    await page.evaluate(() => {
      window.__lateDismissSettled = false;
      clearAllNotifs(CU.pid).finally(() => { window.__lateDismissSettled = true; });
    });
    assert.equal(await bounded(savedOnServer, 'delayed notification saved on server'), 200);
    await login('Bob');
    const bobBeforeLateReply = await page.evaluate(() => gpid('p_bob'));
    releasePending();
    releasePending = null;
    await page.waitForFunction(() => window.__lateDismissSettled);
    assert.equal(await page.evaluate(() => CU.pseudo), 'Bob');
    assert.deepEqual(await page.evaluate(() => gpid('p_bob')), bobBeforeLateReply);
    assert.equal(await page.evaluate(() => !!gpid('p_admin')), false);
    assert.deepEqual(await page.evaluate(() => __playerActionNotices), []);
    assert.doesNotMatch(await page.locator('body').innerText(), /La session a changé pendant le chargement/);
    assert.deepEqual((await adminState()).inventory, admin.inventory);
    assert.ok((await adminState()).notifDeleted.includes(now));
    assert.equal(app.requests.filter(r => r.action === 'consume_own_item').length,0);
    await page.unroute(dbUrl, lateReply);
    await page.evaluate(() => forceOpenOwnProfile());
    await chapter('stories');
    await page.locator('#p-journal-fiche-content .np-journal-reading').waitFor({state:'visible'});
    assert.equal(await page.locator('#p-csel,#p-cnote,#p-inv-staff,#journal-fiche-text,#p-statuts-admin button,#shero-admin-btns button').count(),0);
    assert.match(await page.locator('#p-inv-c').textContent(),/Potion de Bob/);
    observations.push('Réponse Admin retardée après connexion Bob ignorée : aucun cache ni message de la session précédente.');

    assert.deepEqual(errors, []);
    assert.deepEqual(app.errors, []);
    assert.deepEqual(app.requests.filter(request => request.key === 'np_syslog' && request.status >= 400), [], 'La connexion joueur ne doit pas tenter une écriture de journal réservée au staff.');
    fs.writeFileSync(path.join(output, 'results.json'), JSON.stringify({ observations, requests: app.requests, errors }, null, 2));
    console.log(observations.map(observation => 'OK ' + observation).join('\n'));
  } catch (error) {
    if (page) {
      await page.screenshot({ path: path.join(output, 'failure.png'), fullPage: true }).catch(() => {});
      console.error('Browser state:', await page.evaluate(() => ({ user: window.CU?.pseudo, record: document.getElementById('p-nom')?.textContent, managing: !!document.querySelector('#np-sheet-management:not([hidden])'), notices: window.__playerActionNotices, activeTab: document.querySelector('.tab-content.active')?.id })).catch(() => ({})));
    }
    throw error;
  } finally {
    if (releasePending) releasePending();
    if (browser) await browser.close();
    await app.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
