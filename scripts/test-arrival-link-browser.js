'use strict';

const assert = require('node:assert/strict');
const { chromium, webkit } = require('playwright');
const { createLocalApp } = require('./helpers/local-app');

const discordId = '820000000000000001';
const other = '820000000000000002';
const playerId = 'p_alice';
const button = (scope, name) => scope.getByRole('button', {name, exact:true});

async function scenario(browserType, mobile) {
  const app = await createLocalApp({httpPreview:true});
  const browser = await browserType.launch();
  try {
    Object.assign(app.env, { DISCORD_GUILD_ID:'820000000000000003', DISCORD_BOT_TOKEN:'test-local' });
    const accounts = app.accounts;
    const alice = accounts.find(a => a.id === 'alice');
    alice.pid = null;
    alice.pseudo = 'Autre nom';
    await app.seed('accounts', accounts);
    const ctx = await browser.newContext({
      viewport:mobile ? {width:375,height:720} : {width:1366,height:840},
      hasTouch:mobile, isMobile:mobile, reducedMotion:'reduce'
    });
    const admin = await app.cookie('admin');
    await ctx.addCookies([{ name:'np_session', value:admin.slice('np_session='.length), url:app.origin, httpOnly:true }]);
    const page = await ctx.newPage();
    page.setDefaultTimeout(12000);
    page.on('pageerror', err => app.errors.push(err.message));
    let outage = mobile;
    await page.route('**/*', async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== app.origin) return route.abort();
      if (outage && url.pathname.endsWith('/mj-panel') && request.postDataJSON().action === 'dossier_link') {
        outage = false;
        return route.abort();
      }
      return route.continue();
    });
    await page.goto(app.origin + '/#joueurs');
    await page.locator('#roster-link-sel-alice').waitFor();
    const card = page.locator('#pr-p_alice');
    async function manage() {
      const toggle = button(card, 'Gérer Alice');
      if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
      if (!await card.locator('.player-account').evaluate(el => el.open)) await card.locator('.player-account summary').click();
    }
    if (mobile) {
      await manage();
      await card.getByLabel('Compte lié à Alice').selectOption('alice');
      await button(card, 'Lier les comptes').click();
    } else {
      await page.locator('#roster-link-sel-alice').selectOption(playerId);
      await button(page.locator('#pending-accounts-list'), 'Lier les comptes').click();
    }
    const dialog = page.getByRole('dialog',{name:'Lier les comptes'});
    const input = dialog.getByLabel('Identifiant du compte Discord');
    const status = dialog.getByRole('status');
    const check = () => button(dialog,'Vérifier').click();
    const writes = () => app.requests.filter(r => ['admin_link_account','dossier_link'].includes(r.action));
    assert.equal(await input.inputValue(), '');
    assert.match(await dialog.innerText(), /Autre nom → Alice/);
    await input.fill('@Alice');
    await check();
    await status.filter({hasText:'numérique exact'}).waitFor();
    assert.equal(writes().length, 0);
    await input.fill(discordId);
    await check();
    const confirm = button(dialog, 'Confirmer les deux liaisons');
    await confirm.waitFor();
    assert.equal(writes().length, 0);
    assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1 &&
      el.getBoundingClientRect().right <= innerWidth && el.getBoundingClientRect().left >= 0));
    // Une liaison concurrente après la vérification interdit les deux écritures.
    const linkBob = id => app.call('mj-panel',{action:'dossier_link', playerId:'p_bob', discordId:id}, admin);
    assert.equal((await linkBob(discordId)).status, 200);
    await confirm.click();
    await status.filter({hasText:'autre personnage'}).waitFor();
    assert.equal(writes().length, 0);
    assert.equal((await linkBob('')).status, 200);
    if (!mobile) {
      await check();
      await confirm.waitFor();
      const current = (await app.read('accounts')).value;
      const rival = current.find(a => a.id === 'mj');
      rival.pid = playerId;
      await app.seed('accounts',current);
      await confirm.click();
      await status.filter({hasText:'déjà lié ailleurs'}).waitFor();
      assert.equal(writes().length,0);
      assert.equal((await app.read('accounts')).value.find(a => a.id === 'alice').pid,null);
      rival.pid = null;
      await app.seed('accounts',current);
    }
    await check();
    await confirm.click();
    if (mobile) {
      await status.filter({hasText:'Discord reste à vérifier'}).waitFor();
      assert.equal((await app.read('accounts')).value.find(a => a.id === 'alice').pid, playerId);
      assert.equal(await input.inputValue(), discordId);
      await button(dialog,'Fermer').click();
      await page.reload();
      await manage();
      await button(card,'Lier Discord à la fiche MJ').click();
      await input.fill(discordId);
      await check();
      await button(dialog,'Confirmer Discord').click();
    }
    await status.filter({hasText:'Les deux comptes sont liés'}).waitFor();
    assert.deepEqual(writes().map(r => r.action), ['admin_link_account','dossier_link']);
    const [binding] = await app.panel.require('./_shared/mj-store').dossiers.bindings();
    assert.equal(binding.discordId, discordId);
    assert.equal(binding.playerId, playerId);
    await button(dialog,'Fermer').click();
    await manage();
    await button(card,'Lier Discord à la fiche MJ').click();
    await input.fill(other);
    await check();
    await status.filter({hasText:'autre compte Discord'}).waitFor();
    await input.fill(discordId);
    await check();
    await status.filter({hasText:'déjà liés'}).waitFor();
    assert.equal(writes().length, 2);
    assert.deepEqual(app.errors, []);
    console.log(browserType.name(), mobile ? 'mobile' : 'PC', 'OK');
  } finally {
    await browser.close();
    await app.close();
  }
}

(async () => {
  await scenario(chromium, false);
  await scenario(process.env.NP_LINK_WEBKIT ? webkit : chromium, true);
})().catch(err => { console.error(err); process.exitCode = 1; });
