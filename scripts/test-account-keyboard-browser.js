'use strict';

const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { createLocalApp } = require('./helpers/local-app');
const { mountCombatBench } = require('./helpers/combat-bench');

(async () => {
  const app = await createLocalApp();
  let browser;
  const errors = [];
  try {
    browser = await chromium.launch({ headless: true });
    async function accountPage(id) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
      await context.addCookies([{ name: 'np_session', value: (await app.cookie(id)).slice('np_session='.length), url: app.origin, httpOnly: true }]);
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      page.on('pageerror', error => errors.push(error.message));
      await page.route('https://**/*', route => route.abort());
      await page.goto(app.origin);
      await page.waitForFunction(() => !!window.CU);
      await page.waitForFunction(() => !document.getElementById('login-transition-overlay').classList.contains('active') && getComputedStyle(document.getElementById('lto-flash')).opacity === '0');
      await page.locator('#hdr-profile').and(page.getByRole('button',{name:/Mon compte et ma collection/})).press('Enter');
      await page.getByRole('button', { name: 'Ma collection', exact: true }).click();
      return page;
    }

    let page = await accountPage('alice');
    const card = id => page.locator('[data-theme-preview="' + id + '"]');
    const previews = page.locator('#profil [data-theme-preview]');
    await previews.first().waitFor();
    for (const preview of await previews.all()) {
      const name = await preview.locator('.theme-title').textContent();
      assert.equal(await preview.and(page.getByRole('button', { name })).count(), 1, 'Visible theme name in accessible name');
      assert.equal(await preview.and(page.getByRole('button', { name: /prévisualiser/i })).count(), 1);
    }
    async function equip(id, key) {
      await card(id).focus();
      const writesBefore = app.requests.filter(request => request.action === 'self_set_theme').length;
      await page.keyboard.press(key);
      await page.locator('#np-theme-preview-bar').waitFor({ state: 'visible' });
      assert.equal(app.requests.filter(request => request.action === 'self_set_theme').length, writesBefore, 'Keyboard preview does not persist the theme');
      const saved = page.waitForResponse(response => response.url().endsWith('/.netlify/functions/auth') && response.request().postDataJSON()?.action === 'self_set_theme');
      await page.locator('#np-theme-preview-apply').focus();
      await page.keyboard.press(key);
      assert.equal((await saved).status(), 200);
      await page.waitForFunction(theme => getCurrentAccount()?.selectedTheme === theme, id);
      assert.equal(await page.evaluate(() => _currentTheme), id);
      assert.equal(await page.locator('.np-theme-vault-card[data-theme-id="' + id + '"]').getAttribute('data-theme-state'), 'selected');
    }
    await equip('light', 'Enter');
    await equip('dark', 'Space');
    const savesBeforeLocked = app.requests.filter(request => request.action === 'self_set_theme').length;
    for (const key of ['Enter', 'Space']) {
      await card('green').focus();
      await page.keyboard.press(key);
      await page.locator('#np-theme-preview-bar').waitFor({ state: 'visible' });
      assert.equal(await page.evaluate(() => _currentTheme), 'dark');
      assert.equal(await page.locator('#np-theme-preview-apply:enabled').count(), 0);
      await page.locator('#np-theme-preview-cancel').focus();
      await page.keyboard.press(key);
    }
    assert.equal(app.requests.filter(request => request.action === 'self_set_theme').length, savesBeforeLocked);

    assert.equal(await page.locator('#profil [onclick*="openAvatarCrop"]').count(), 0);
    await page.evaluate(() => openAvatarCrop());
    assert.equal(await page.locator('#m-avatar-crop.open').count(), 0);
    await page.context().close();

    // The linked administrator can still edit the character portrait.
    const staff = await accountPage('admin');
    page = staff;
    const opener = page.getByRole('button', { name: 'Importer ou recadrer l’avatar', exact: true });
    await opener.focus();
    await page.keyboard.press('Enter');
    const modal = page.locator('#m-avatar-crop.open');
    await modal.waitFor();
    assert.equal(await modal.locator('[role="dialog"]').getAttribute('aria-modal'), 'true');
    const firstFocus = await page.evaluate(() => document.activeElement.className);
    assert.ok(firstFocus.includes('mclose'));
    await page.keyboard.press('Shift+Tab');
    assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), 'Appliquer');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.className), firstFocus);
    for (let step = 0; step < 22; step++) {
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => !!document.activeElement.closest('#m-avatar-crop.open')), true);
    }
    await card('light').focus();
    assert.equal(await page.evaluate(() => !!document.activeElement.closest('#m-avatar-crop.open')), true, 'Programmatic background focus is returned to the avatar dialog');
    await card('light').dispatchEvent('keydown', { key: 'Enter', bubbles: true });
    await card('light').evaluate(element => element.click());
    assert.equal(await page.evaluate(() => _currentTheme), 'dark');
    await page.keyboard.press('Escape');
    assert.equal(await modal.count(), 0);
    assert.equal(await opener.evaluate(element => document.activeElement === element), true);
    assert.equal(await page.locator('#profil.active').count(), 1, 'Escape closes the avatar dialog without closing the account page');
    await opener.click();
    await page.locator('#m-avatar-crop').getByRole('button', { name: 'Annuler', exact: true }).click();
    assert.equal(await opener.evaluate(element => document.activeElement === element), true);

    // The card itself also guards against other dialogs, beyond the avatar trap.
    await page.evaluate(() => openModal('m-editpass'));
    await card('light').dispatchEvent('keydown', { key: ' ', bubbles: true });
    await card('light').evaluate(element => element.click());
    assert.equal(await page.evaluate(() => _currentTheme), 'dark');
    await page.evaluate(() => closeModal('m-editpass'));

    await staff.evaluate(() => {
      window.__keyboardCombatCalls = { pass: 0, next: 0, undo: 0 };
      combatPassTurn = () => { __keyboardCombatCalls.pass++; };
      combatNextRound = () => { __keyboardCombatCalls.next++; };
      combatUndo = () => { __keyboardCombatCalls.undo++; };
      _cs.active = true;
    });
    async function calls() { return staff.evaluate(() => __keyboardCombatCalls); }
    await staff.locator('[data-theme-preview="light"]').focus();
    await staff.keyboard.press('Space');
    assert.deepEqual(await calls(), { pass: 0, next: 0, undo: 0 });
    await staff.evaluate(() => { if (document.activeElement) document.activeElement.blur(); });
    await staff.keyboard.press('Shift+Enter');
    await staff.keyboard.press('Control+z');
    assert.deepEqual(await calls(), { pass: 0, next: 0, undo: 0 }, 'Inactive simulator ignores global shortcuts');

    for (const oldRoute of ['combat-mj', 'arena', 'apparitions']) {
      await staff.evaluate(id => { switchTab(id); document.activeElement?.blur(); }, oldRoute);
      await staff.locator('#panel-mj.active').waitFor();
      assert.equal(await staff.locator('#combat-mj.active,#apparitions.active,[data-drawer-page="combat-mj"],[data-drawer-page="apparitions"]').count(), 0);
      await staff.keyboard.press('Space');
      await staff.keyboard.press('Shift+Enter');
      await staff.keyboard.press('Control+z');
      assert.deepEqual(await calls(), { pass: 0, next: 0, undo: 0 }, 'Ancien accès sans raccourcis de combat · ' + oldRoute);
    }
    // The following positive controls exercise the detached test renderer.
    await staff.evaluate(() => { _cs.active = false; });
    await mountCombatBench(staff, app);
    await staff.evaluate(() => { _cs.active = true; document.activeElement?.blur(); });
    await staff.keyboard.press('Space');
    await staff.keyboard.press('Shift+Enter');
    await staff.keyboard.press('Control+z');
    assert.deepEqual(await calls(), { pass: 1, next: 1, undo: 1 }, 'Raccourcis exercés dans le banc de test local');
    await staff.locator('#c-name').focus();
    await staff.keyboard.press('Space');
    await staff.keyboard.press('Control+z');
    await staff.locator('#main-tabs [data-app-tab=accueil]').focus();
    await staff.keyboard.press('Shift+Enter');
    assert.deepEqual(await calls(), { pass: 1, next: 1, undo: 1 }, 'Inputs and buttons retain their own keyboard actions');
    await staff.evaluate(() => {
      document.activeElement.blur();
      document.body.addEventListener('keydown', event => event.preventDefault(), { once: true });
    });
    await staff.keyboard.press('Space');
    assert.deepEqual(await calls(), { pass: 1, next: 1, undo: 1 }, 'An already-handled keyboard event is ignored');
    await staff.evaluate(() => openModal('m-editpass'));
    await staff.keyboard.press('Space');
    await staff.keyboard.press('Shift+Enter');
    await staff.keyboard.press('Control+z');
    assert.deepEqual(await calls(), { pass: 1, next: 1, undo: 1 }, 'An open dialog suspends simulator shortcuts');
    assert.deepEqual(errors, []);
    assert.deepEqual(app.errors, []);
    console.log('Clavier compte OK · thèmes, avatar, modales, anciens accès redirigés et simulation isolée en test.');
  } finally {
    if (browser) await browser.close();
    await app.close();
  }
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
