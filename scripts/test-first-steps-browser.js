'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { engine, touchOptions } = require('./helpers/ux-browser');
const { createLocalApp } = require('./helpers/local-app');

async function exercise(browser, app, errors, width, height, id) {
  const page = await browser.newPage({
    viewport: { width, height }, ...touchOptions(width < 700), locale: 'fr-FR', reducedMotion: 'reduce'
  });
  page.setDefaultTimeout(9000);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => new URL(route.request().url()).origin === app.origin
    ? route.continue() : route.abort());
  if (id) await page.context().addCookies([{
    name: 'np_session', value: (await app.cookie(id)).slice('np_session='.length), url: app.origin, httpOnly: true
  }]);
  const kind = !id ? 'guest' : id === 'bob' ? 'pending' : 'linked';
  const guide = page.locator(id ? '#premiers-pas.active' : '#s-first-steps.active');
  const shot = async name => {
    if (process.env.NP_TEST_OUTPUT) await page.screenshot({
      path: path.join(process.env.NP_TEST_OUTPUT, [engine.name(), width, name].join('-') + '.png'),
      animations: 'disabled'
    });
  };
  await page.goto(app.origin);
  if (!id) await page.locator('.np-start-card').click();
  else if (id === 'bob') await page.locator('.au-primary[data-au-route="premiers-pas"]').click();
  else {
    await page.locator('#burger-btn').click();
    await page.locator('#univers.active [data-drawer-page="premiers-pas"]').click();
  }
  const status = guide.locator('[data-onboarding-state="' + kind + '"]');
  await status.waitFor();
  await page.evaluate(() => document.fonts.ready);
  const primary = status.locator('.is-primary');
  assert.equal(await primary.count(), 1);
  assert.ok(await primary.evaluate(el => el.getBoundingClientRect().height >= 44));
  assert.ok(await guide.locator('.np-steps-cards a[href="/confidentialite/"]').isVisible());
  assert.equal(await guide.locator('.np-steps-step').count(), 4);
  assert.equal(await guide.evaluate(el => document.documentElement.scrollWidth > innerWidth + 1 ||
    [...el.querySelectorAll('.np-steps-button, h1, h2, h3, p, blockquote')].some(item => {
      const box = item.getBoundingClientRect();
      return box.width && (box.left < -1 || box.right > innerWidth + 1);
    })), false, 'Aucun débordement à ' + width + ' px pour ' + kind);
  await shot(kind);
  if (!id) {
    await primary.click();
    assert.match(await page.locator('#help-explanation').innerText(), /manuellement/);
    assert.ok(await page.locator('#help-pseudo').isDisabled());
    await shot('invitation');
    await page.fill('#help-discord', '@guide_fictif');
    const sent = page.waitForRequest(r => r.url().endsWith('/auth') && r.postDataJSON().action === 'request_access_help');
    await page.locator('#help-submit').click();
    assert.deepEqual((await sent).postDataJSON(), { action:'request_access_help', kind:'invite', discord:'guide_fictif' });
    await page.locator('#help-result').filter({ hasText:'#modèle-fiche' }).waitFor();
    await page.locator('#help-close').click();
    await status.locator('.is-primary:focus').waitFor();
    assert.doesNotMatch(JSON.stringify(await page.context().storageState()), /guide_fictif/);
    await guide.getByRole('button', { name:'Lire le règlement HRP' }).click();
    await page.locator('#s-hrp.active .hrp-actions .btn-out').click();
    await guide.locator('h1').waitFor();
  } else if (id === 'bob') {
    await primary.press('Enter');
    await status.locator('details[open] p').filter({ hasText:'Bob' }).waitFor();
    await shot('ticket');
    const copy = status.getByRole('button', {name:'Copier le message'});
    await page.evaluate(() => {
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.ticketCopy = text;}}});
    });
    await copy.click();
    await status.getByRole('status').filter({hasText:'Message copié'}).waitFor();
    assert.equal(await page.evaluate(()=>window.ticketCopy), 'Bonjour, je joins ma fiche pour validation. Mon pseudo sur le Compagnon est Bob. Pouvez-vous m’indiquer où commencer à jouer ?');
    await page.evaluate(()=>{navigator.clipboard.writeText = async ()=>{throw new Error('Permission refusée');};});
    await copy.click();
    await status.getByRole('status').filter({hasText:'Sélectionne le message'}).waitFor();
    await primary.press('Space');
    assert.equal(await status.locator('details[open]').count(), 0);
    await guide.getByRole('button', { name:'Consulter mon compte' }).click();
    await page.locator('#profil.active .np-account-view').waitFor();
  } else {
    assert.match(await status.innerText(), /confirmer la liaison Discord/);
    await primary.click();
    await page.locator('#fiche.active').waitFor();
  }
  await page.close();
  console.log(engine.name(), width, kind, 'OK');
}

(async () => {
  const app = await createLocalApp({ httpPreview:true });
  const errors = [];
  let browser;
  try {
    app.accounts.find(account => account.id === 'bob').pid = null;
    await app.seed('accounts', app.accounts);
    await app.seed('players', app.players.filter(player => player.id !== 'p_bob'));
    browser = await engine.launch();
    for (const [width, height] of [[390,844], [1440,900], [320,568]]) {
      for (const id of [null, 'bob', 'alice']) await exercise(browser, app, errors, width, height, id);
    }
    assert.deepEqual(errors, []);
    assert.deepEqual(app.errors, []);
  } finally {
    if (browser) await browser.close();
    await app.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
