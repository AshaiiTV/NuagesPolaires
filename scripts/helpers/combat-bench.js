'use strict';

const assert = require('node:assert/strict');

// Keep the real renderer, keyboard handlers, polling and in-memory database.
// The mount belongs only to this Playwright document on createLocalApp.
// No production route, permission or navigation function is overridden.
async function mountCombatBench(page, app) {
  const url = new URL(page.url());
  assert.equal(url.hostname, '127.0.0.1');
  assert.equal(url.origin, app.origin);
  assert.equal(await page.locator('#combat-mj.active,#apparitions.active,[data-combat-action],.sim-ui').count(), 0);
  await page.evaluate(() => {
    if (!can('manage_players') || _canUseTabNow('combat-mj') || _canUseTabNow('apparitions')) {
      throw new Error('Une session équipe sans accès aux anciennes pages est attendue.');
    }
    switchTab('accueil');
    const home = document.getElementById('accueil');
    const bench = document.createElement('section');
    bench.id = 'combat-mj';
    bench.className = 'tab-content active tab-popup-active';
    bench.dataset.testOnly = 'combat';
    const content = document.createElement('div');
    content.id = 'p-combat-mj-c';
    bench.append(content);
    document.getElementById('combat-mj')?.remove();
    home.classList.remove('active');
    home.after(bench);
    document.body.classList.add('tab-popup-open');
    document.getElementById('s-app').dataset.page = bench.id;
    rCombat(content.id);
    _startCombatMJPoll();
  });
  await page.locator('[data-test-only="combat"] .sim-ui').waitFor();
}

module.exports = { mountCombatBench };
