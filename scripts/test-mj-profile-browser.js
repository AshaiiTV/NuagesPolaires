'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');
const { createLocalApp } = require('./helpers/local-app');

async function capture(page, name) {
  if (!process.env.MJ_SCREENSHOT_DIR) return;
  await page.screenshot({path: path.join(process.env.MJ_SCREENSHOT_DIR, name), animations: 'disabled'});
}

async function fits(element) {
  const box = await element.evaluate(node => {
    const { left, right } = node.getBoundingClientRect();
    return { left, right, width: node.clientWidth, content: node.scrollWidth, viewport: innerWidth };
  });
  assert(box.width > 0 && box.content <= box.width + 1 && box.left >= -1 && box.right <= box.viewport + 1,
    'Débordement sur mobile ' + JSON.stringify(box));
}

async function checkProfile(block, serment, experience) {
  await block.filter({ hasText: serment }).waitFor();
  const description = (await block.innerText()).replace(/\s+/g, ' ');
  assert(description.includes(experience), description);
  const bar = block.getByRole('progressbar', {name: 'Expérience du personnage'});
  assert.equal(await bar.evaluate(el => el.value + ' / ' + el.max + ' XP'), experience);
  await fits(block);
  return description;
}

(async () => {
  let externalCalls = 0;
  const app = await createLocalApp({ fetchImpl: () => { externalCalls++; throw new Error('Appel externe inattendu'); } });
  let browser;
  try {
    // Une ancienne fiche, sans profil enregistré, doit aussi afficher son XP réelle.
    const players = (await app.read('players')).value;
    Object.assign(players.find(p => p.id === 'p_alice'), { classe: 'Croisé', level: 3, xp: 27, xpMax: 90 });
    await app.seed('players', players);
    browser = await chromium.launch();
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    await context.addCookies([{ name: 'np_session', value: (await app.cookie('admin')).slice('np_session='.length),
      url: app.origin, httpOnly: true }]);
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    page.on('pageerror', err => app.errors.push(err.message));
    await page.route('https://**/*', route => route.abort());

    await page.goto(app.origin + '/#joueurs');
    await page.locator('.players-add-btn').click();
    const modal = page.locator('#m-addp .modal');
    const preview = modal.locator('#np-mj-profile');
    await modal.locator('#np-n').fill('Nora');
    await modal.locator('#np-c').selectOption('Croisé');
    await checkProfile(preview, 'Croisé', '0 / 30 XP');
    await modal.locator('#np-c').selectOption('Duelliste');
    const expected = await checkProfile(preview, 'Duelliste', '0 / 30 XP');
    assert.match(expected, /Nora/);
    assert.doesNotMatch(expected, /Croisé/i);
    await fits(modal);
    await capture(page, 'np-prof-creation.png');
    await modal.getByRole('button', { name: 'Créer', exact: true }).click();
    await modal.waitFor({ state: 'hidden' });
    const nora = (await app.read('players')).value.find(p => p.name === 'Nora');
    assert.equal(nora.classe, 'Duelliste');

    // Relire la base après rechargement, sans Discord ni génération de scène.
    await page.goto(app.origin + '/#panel-mj');
    await page.reload();
    await page.getByRole('button', { name: 'Mémoire des personnages', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Mémoire des personnages' });
    const picker = dialog.locator('#mj-memory-player');
    const profile = dialog.locator('.mj-character-profile');
    await picker.selectOption({ label: 'Nora' });
    assert.equal(await checkProfile(profile, 'Duelliste', '0 / 30 XP'), expected);
    assert.equal(await picker.inputValue(), nora.id);
    await dialog.getByText('Aucun souvenir pour ce personnage.').waitFor();
    await fits(dialog);
    await capture(page, 'np-prof-memoire.png');
    await picker.selectOption('p_alice');
    await checkProfile(profile, 'Croisé', '27 / 90 XP');
    assert.doesNotMatch(await profile.innerText(), /Duelliste|Nora|Journal alice/i);
    await fits(dialog);
    assert(app.requests.filter(r => r.name === 'mj-panel').every(r => ['list', 'memories'].includes(r.action)));
    assert.equal(externalCalls, 0);
    assert.deepEqual(app.errors, []);
    console.log('Aperçu de création et profils MJ vérifiés à 390 px, sans Discord ni IA.');
  } finally {
    if (browser) await browser.close();
    await app.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
