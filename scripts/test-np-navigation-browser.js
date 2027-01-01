'use strict';

const path = require('node:path');
const assert = require('node:assert/strict');
const {engine, touchOptions} = require('./helpers/ux-browser');
const {createLocalApp} = require('./helpers/local-app');

const team = ['panel-mj','joueurs','archives'];
const menus = {
  admin:[...team,'bestiaire-admin','serments-admin','database'],
  mj:team, designer:['bestiaire-admin'], alice:[], bob:[]
};
const retired = ['apparitions','combat-mj','arena'];
const routes = (locator, attr) => locator.evaluateAll((els, key) => els.map(el => el.dataset[key]), attr);

async function visit(browser, app, role, mobile) {
  const page = await browser.newPage({
    ...touchOptions(mobile), reducedMotion:'reduce',
    viewport:mobile ? {width:375,height:720} : {width:1440,height:900}
  });
  page.setDefaultTimeout(9000);
  page.on('pageerror', err => app.errors.push(role+' '+err.message));
  await page.route('**/*', route =>
    new URL(route.request().url()).origin === app.origin ? route.continue() : route.abort());
  await page.context().addCookies([{
    name:'np_session', value:(await app.cookie(role)).split('=')[1], url:app.origin, httpOnly:true
  }]);
  await page.goto(app.origin+'/#accueil');
  await page.locator('#db-loader').waitFor({state:'detached'});
  await page.locator('#accueil.active').waitFor();
  return page;
}

async function checkSheet(page, managed) {
  const sheet = page.locator('#fiche.active');
  await sheet.locator('#p-nom').filter({hasText:'Alice'}).waitFor();
  assert.equal(await sheet.locator('#np-sheet-management').isVisible(),managed);
  assert.match(await sheet.locator('#p-statuts-content').textContent(),/Entorse/);
  assert.match(await sheet.locator('#p-hist').textContent(),/Butin de test/);
  assert.match(await sheet.locator('#p-journal-fiche-content').textContent(),/Journal alice/);
  assert.equal(await sheet.locator('textarea, select, input, #p-statuts-content button, #p-hist button, #p-inv-staff').count(),0);
  assert.doesNotMatch(await sheet.textContent(),/Ajouter un objet|Retirer un objet|Modifier les statistiques|Changer de branche/);
  await fits(page);
}

async function fits(page) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth+1), 'Débordement sur '+page.url());
}

async function checkCreation(page, app, mobile) {
  const name = mobile ? 'Étoile du matin' : 'Étoile du soir';
  await page.locator('.players-add-btn').click();
  const modal = page.locator('#m-addp.open');
  await modal.locator('#np-n').fill(name);
  await modal.locator('#np-sexe').selectOption('neutre');
  await modal.locator('#np-c').selectOption('Croisé');
  await modal.locator('[onclick="addPlayer()"]').click();
  await modal.waitFor({state:'hidden'});
  const created = (await app.read('players')).value.find(p => p.name===name);
  assert.ok(created && created.sexe==='neutre' && created.classe==='Croisé');
  const row = page.locator('#pr-'+created.id);
  await row.locator('.player-manage').click();
  await row.getByRole('button',{name:'Silhouette'}).click();
  const appearance = page.locator('#m-edits.open');
  assert.equal(await appearance.locator('input,textarea').count(),0);
  assert.equal(await appearance.locator('select').count(),1);
  await appearance.locator('#es-sexe').selectOption('feminin');
  await appearance.getByRole('button',{name:'Enregistrer'}).click();
  await appearance.waitFor({state:'hidden'});
  const updated = (await app.read('players')).value.find(p => p.id===created.id);
  assert.deepEqual(updated, {...created,sexe:'feminin'}, 'La silhouette seule doit changer.');
}

async function checkRole(browser, app, role, mobile) {
  const page = await visit(browser,app,role,mobile);
  try {
    // Changer de rubrique ne doit pas déplacer les repères permanents.
    const navigation = () => page.evaluate(async () => {
      await document.fonts.ready;
      return ['#main-tabs', '#main-tabs [data-app-tab=accueil]', '#au-search-btn', '#hdr-profile'].map(selector => {
        const el = document.querySelector(selector);
        const bounds = el.getBoundingClientRect();
        return [selector, Math.round(bounds.x), Math.round(bounds.y+ (el.closest('#main-tabs') ? 0 : scrollY)),
          Math.round(bounds.width), Math.round(bounds.height), getComputedStyle(el).borderRadius];
      });
    });
    const onHome = await navigation();
    const admin = role==='admin', staff = admin || role==='mj';
    const shot = async name=>{
      if(!process.env.NP_NAV_SCREENSHOTS || !admin) return;
      const file = (mobile?'mobile-':'pc-')+name+'.png';
      await page.screenshot({path:path.join(process.env.NP_NAV_SCREENSHOTS,file),animations:'disabled'});
    };
    const menu = page.locator('#drawer-staff-section [data-drawer-page]');
    assert.deepEqual(await routes(menu,'drawerPage'),menus[role]);
    assert.equal(await page.locator('#team-btn').isVisible(),!!menus[role].length);
    const commands = await page.evaluate(() => getCommandItems().map(({id,title})=>({id,title})));
    assert.ok(!commands.some(item => retired.includes(item.id)));
    assert.equal(commands.find(item=>item.id==='panel-mj')?.title, staff?'Suivi NP':undefined);
    assert.equal(commands.some(item=>item.id==='horibot'),admin);
    assert.equal(commands.some(item=>item.id==='database'),admin);
    const tiles = await routes(page.locator('#accueil .au-tile'),'auRoute');
    assert.ok(!tiles.some(id=>retired.includes(id)));
    await fits(page);
    if (staff) {
      assert.deepEqual(tiles,['panel-mj','joueurs',admin?'database':'archives']);
      assert.equal(await page.locator('#accueil .au-campaign').isVisible(),mobile);
      assert.equal(await page.locator('#accueil .au-tile:visible').count(),mobile ? 3 : 0);
      await shot('accueil');
      await page.keyboard.press('/');
      await page.locator('#cmdk-input').fill('Suivi NP');
      await page.locator('#cmdk-list .cmdk-item').filter({hasText:'Suivi NP'}).click();
      await page.locator('#panel-mj.active').waitFor();
      assert.deepEqual(await navigation(), onHome, 'Navigation stable entre accueil et suivi NP');
      await page.locator('#team-btn').click();
      await menu.locator('strong').filter({hasText:'Suivi NP'}).waitFor();
      assert.deepEqual(await navigation(), onHome, 'Navigation stable entre accueil et équipe');
      // Le registre existe déjà en arrière-plan. Son ouverture le remplace
      // après synchronisation, y compris si le compte n'a pas changé.
      const oldRow = await page.$('#pr-p_alice');
      await page.locator('#drawer-staff-section [data-drawer-page="joueurs"]').click();
      if (oldRow) {
        await page.waitForFunction(row => !row.isConnected,oldRow,{polling:50});
        await oldRow.dispose();
      }
      const row = page.locator('#pr-p_alice');
      await row.locator('.player-manage').click();
      assert.equal(await row.locator('.player-account').isVisible(),admin);
      assert.doesNotMatch(await row.innerText(),/Ajouter un objet|Retirer un objet|Statistiques|Progression/);
      assert.equal(await page.locator('#m-addi,#m-remi,#m-changeserm,#m-changebranch,#es-weapon,#es-pvc,#es-xp').count(),0);
      await fits(page);
      await shot('registre');
      if (admin) {
        await page.locator('#roster-link-sel-bob').waitFor();
        await checkCreation(page,app,mobile);
      }
      await row.locator('.player-dossier').click();
      const dossier = page.locator('section.mj-page.mj-dossiers');
      await dossier.getByRole('button',{name:'Retour',exact:true}).click();
      await row.locator('.player-view').click();
      await checkSheet(page,true);
      if (admin) {
        await page.evaluate(() => switchTab('accueil'));
        if (mobile) await page.locator('#accueil [data-au-route="database"]').tap();
        else {
          await page.locator('#team-btn').click();
          await page.locator('#drawer-staff-section [data-drawer-page="database"]').click();
        }
        const dashboard = page.locator('#database.active');
        await dashboard.locator('#p-admin-dashboard-c').waitFor();
        await fits(page);
        await shot('administration');
        await dashboard.getByRole('button',{name:'Gérer les comptes',exact:true}).click();
        assert.equal(await dashboard.locator('#db-tab-comptes').getAttribute('aria-pressed'),'true');
        await dashboard.locator('#db-tab-dashboard').click();
        await dashboard.getByRole('button',{name:'Personnages et liaisons'}).click();
        await page.locator('#joueurs.active').waitFor();
      }
    } else if (role==='designer') {
      await page.locator('#team-btn').click();
      await page.locator('#drawer-staff-section [data-drawer-page="bestiaire-admin"]').click();
      const disclosure=page.locator('#bestiaire-admin .beast-detail-toggle');
      await page.locator('#beast-admin-detail').waitFor({state:'attached'});
      if (mobile) {
        assert.ok(!await page.locator('#beast-admin-detail').isVisible());
        await disclosure.click();
      }
      await page.locator('#beast-admin-detail .beast-admin-detail-actions').waitFor();
      const catalog = page.locator('#bestiaire-admin.active');
      assert.ok(await catalog.locator('[onclick*="openEditBeast"]').count()>0);
      assert.equal(await catalog.locator('[onclick*="AddToCombat"],[onclick*="SendToCombat"]').count(),0);
      assert.doesNotMatch(await catalog.innerText(),/\+ Combat|\+3? Simu|simulateur/i);
      if (mobile) {
        await disclosure.click();
        await page.locator('#beast-admin-detail').waitFor({state:'hidden'});
      }
      await fits(page);
    } else if (role==='alice') {
      await page.locator('#accueil .au-primary').click();
      await checkSheet(page,false);
    } else if (role==='bob') {
      assert.equal(await page.locator('#accueil .au-primary').getAttribute('data-au-route'),'premiers-pas');
    }
    // Le retour de la fiche lance une lecture différée de l’Atlas. Le test
    // de signet détruit le document, y compris les requêtes tout juste lancées.
    const backOnHome = role==='alice' ? page.waitForResponse(response=>
      response.url().endsWith('/.netlify/functions/db') &&
      response.request().postDataJSON()?.action==='atlas_premieres'
    ).then(response=>response.finished()) : null;
    for (const id of retired) {
      await page.evaluate(id=>switchTab(id),id);
      await page.locator(staff?'#panel-mj.active':'#accueil.active').waitFor();
      assert.equal(await page.locator('#combat-mj.active,#apparitions.active').count(),0);
    }
    if (admin || role==='alice') {
      const bookmark = mobile?'apparitions':'combat-mj';
      await backOnHome;
      await page.goto(app.origin+'/?bookmark=1#'+bookmark);
      await page.locator('#db-loader').waitFor({state:'detached'});
      await page.locator(staff?'#panel-mj.active':'#accueil.active').waitFor();
      assert.equal(new URL(page.url()).hash,staff?'#panel-mj':'#accueil');
    }
    console.log(engine.name(),mobile?'mobile':'PC',role,'OK');
  } finally { await page.close(); }
}

(async () => {
  const app = await createLocalApp({httpPreview:true});
  let browser;
  try {
    const accounts = app.accounts;
    accounts.find(a=>a.id==='bob').pid = null;
    await app.seed('accounts',accounts);
    const players = app.players;
    Object.assign(players.find(p=>p.id==='p_alice'),{
      classe:'Croisé',
      statuts:[{id:'blesse',desc:'Entorse',source:'rp'}],
      history:[{ts:Date.now(),type:'item',text:'Butin de test',by:'NP'}]
    });
    await app.seed('players',players);
    browser = await engine.launch();
    for (const mobile of [false,true]) {
      for (const role of Object.keys(menus)) await checkRole(browser,app,role,mobile);
    }
    assert.deepEqual(app.errors,[]);
  } finally {
    await browser?.close();
    await app.close();
  }
})().catch(err => {console.error(err); process.exitCode = 1;});
