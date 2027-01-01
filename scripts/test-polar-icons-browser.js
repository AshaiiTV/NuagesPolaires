'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { createLocalApp } = require('./helpers/local-app');

(async () => {
  const app = await createLocalApp();
  let browser;
  try {
    const errors = [];
    browser = await chromium.launch();
    const page = await browser.newPage({ viewport:{width:1366,height:880}, reducedMotion:'reduce' });
    page.setDefaultTimeout(16000);
    await page.route('**/*', route => route.request().url().startsWith(app.origin + '/') ? route.continue() : route.abort());
    page.on('pageerror', err => errors.push(err.message));
    const find = selector => page.locator(selector);
    const count = async (selector, n) => assert.equal(await find(selector).count(), n, selector);
    await page.goto(app.origin);
    await find('#s-home .np-nav-login').waitFor();
    await count('.np-public-nav button:not(:has(> svg.np-picto))', 0);
    assert.deepEqual(await page.evaluate(() => ['__proto__','toString','"><script>',null].map(key => window.NPPolarIcons.svg(key))), ['', '', '', '']);

    // Login via the public form exercises private-shell restoration.
    await find('#s-home .np-nav-login').click();
    await find('#login-id').fill('Admin');
    await find('#login-pass').fill('Admin-audit-123!');
    await find('#login-pass').press('Enter');
    await find('.au-intro').waitFor();
    await count('#main-tabs button:visible > svg.np-picto', 5);
    await find('#team-btn').click();
    await find('#equipe.active #drawer-staff-section').waitFor();
    await count('#drawer-staff-section .drawer-item:visible', 6);
    await count('#drawer-staff-section :is([data-drawer-page=apparitions],[data-drawer-page=combat-mj])', 0);
    await count('#drawer-staff-section [data-drawer-page=archives]:visible', 1);
    await count('#drawer-staff-section .drawer-item:visible:not(:has(> .au-icon.np-picto))', 0);
    await page.keyboard.press('Escape');
    await find('#accueil.active').waitFor();
    await find('#au-search-btn').click();
    await find('#cmdk-list .cmdk-item').first().waitFor();
    await count('#cmdk-list .cmdk-item:not(:has(> .np-picto))', 0);
    await page.keyboard.press('Escape');
    await find('#main-tabs [data-app-tab="fiche"]').click();
    await count('#np-sheet-resources .np-picto:visible', 3);
    await find('.np-sheet-nav [aria-controls=np-sheet-inventory]').click();
    const equipmentArt = '#p-equip [data-inv-slot] svg.np-inv-art';
    await find(equipmentArt).first().waitFor();
    await count(equipmentArt, 4);
    for (const slot of ['helmet','chest','legs','weapon']) {
      await count('#p-equip [data-inv-slot="' + slot + '"] svg.np-inv-art[aria-hidden="true"]', 1);
    }
    for (const id of ['blesse','gel']) {
      await page.evaluate(id => _renderPlayerStatuses({id:'p_admin',statuts:[{id,desc:'✦ RP'}]},true), id);
      for (const scope of ['#p-statuts-content','#p-inv-statuts']) {
        await count(scope + ' strong > .np-picto[data-symbol="' + id + '"]', 1);
        await count(scope + ' svg', 1);
      }
      assert.equal(await find('#p-statuts-content li > span').textContent(), '✦ RP');
    }
    await page.setViewportSize({width:375,height:812});
    assert.ok(await find(equipmentArt).evaluateAll(nodes => nodes.length === 4 && nodes.every(node => {
      const { width, height } = node.getBoundingClientRect();
      return width >= 20 && width <= 64 && Math.abs(width - height) < 1;
    })), 'Les quatre illustrations de l’équipement conservent leurs proportions sur mobile');
    await find('#burger-btn').click();
    await find('#univers.active #drawer-world-section').waitFor();
    await count('#univers.active .drawer-item:visible', 6);
    await count('#univers.active .drawer-item:visible:not(:has(> .au-icon.np-picto))', 0);
    await count('#univers.active .drawer-item > svg ~ svg', 0);
    await count('svg.np-picto:not([aria-hidden="true"][focusable="false"])', 0);
    assert.deepEqual(errors, []);
    console.log('Pictogrammes vérifiés sur les menus, la recherche, la fiche et les statuts dynamiques.');
  } finally {
    if (browser) await browser.close();
    await app.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
