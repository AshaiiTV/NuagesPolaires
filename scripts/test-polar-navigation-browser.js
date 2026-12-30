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

    const desktop = await visit('admin', 1280, 760, 'panel-mj');
    const key = name => desktop.keyboard.press(name);
    await desktop.locator('#dd-staff-btn').press('ArrowRight');
    await desktop.locator('#dd-staff-menu button:focus').waitFor();
    assert.match(await desktop.locator('#dd-staff-menu [aria-current=page]').innerText(), /Panel MJ/);
    await key('End');
    assert.match(await desktop.locator('button:focus').innerText(), /Administration/);
    await key('ArrowDown');
    assert.match(await desktop.locator('button:focus').innerText(), /Personnages/);
    await key('ArrowLeft');
    await desktop.locator('#dd-staff-btn:focus').waitFor();
    await desktop.locator('#dd-joueurs-btn').press('Enter');
    await key('b');
    assert.match(await desktop.locator('button:focus').innerText(), /Bestiaire/);
    await key('Home');
    await key('Shift+Tab');
    await desktop.locator('#dd-joueurs-btn:focus').waitFor();
    await key('ArrowRight');
    await key('End');
    await key('Tab');
    await desktop.locator('#main-tabs [data-app-tab=serments]:focus').waitFor();
    await desktop.locator('#dd-aventure-btn').press('Enter');
    await desktop.setViewportSize({width:390,height:844});
    await desktop.locator('#burger-btn:focus').waitFor();
    assert.equal(await desktop.locator('.nav-dropdown-menu.open').count(),0);
    const closed = () => desktop.waitForFunction(() =>
      document.getElementById('mobile-drawer').getBoundingClientRect().right <= 1);
    await closed();
    await desktop.locator('#burger-btn').click();
    const drawer = desktop.locator('#mobile-drawer');
    const staff = drawer.getByRole('button',{name:'Aller à la rubrique Staff'});
    await staff.click();
    const mj = drawer.locator('[data-drawer-page="panel-mj"]');
    assert.equal(await mj.getAttribute('aria-current'),'page');
    assert.equal(await mj.evaluate(button => {
      const r = button.getBoundingClientRect();
      return button.contains(document.elementFromPoint(r.x + r.width/2, r.y + r.height/2));
    }), true);
    await key('Escape');
    await desktop.locator('#burger-btn:focus').waitFor();
    await closed();
    await desktop.close();
    console.log('Menus ordinateur et mobile, focus, tabulation, destination et rotation vérifiés.');

    for (const role of ['alice','mj','designer']) {
      const p = await visit(role, 320, 640, 'accueil');
      await p.locator('#burger-btn').click();
      const menu = p.locator('#mobile-drawer:not([inert])');
      await menu.locator('.np-drawer-jumps').waitFor();
      const direct = menu.locator('[data-drawer-page=inventory]:visible');
      assert.equal(await direct.count(), role === 'alice' ? 1 : 0, role);
      assert.equal(await menu.locator('.np-drawer-jumps button:visible').count(), role === 'alice' ? 2 : 3);
      assert.equal(await menu.locator('.perm-admin:visible').count(), 0);
      assert.equal(await menu.evaluate(el => el.scrollWidth <= el.clientWidth + 1),true);
      if (role === 'alice') {
        await direct.click();
        await p.locator('#fiche.active #np-sheet-inventory:focus').waitFor();
        assert.equal(await p.locator('#p-inv-c [onclick*="playerConsume"]').count(),0);
      }
      await p.close();
    }
    assert.deepEqual(errors,[]);
    assert.deepEqual(app.errors,[]);
    console.log('Accès mobile 320 px et inventaire vérifiés pour joueur, MJ et designer.');
  } finally {
    await browser?.close();
    await app.close();
  }
})().catch(err => {console.error(err); process.exitCode = 1;});
