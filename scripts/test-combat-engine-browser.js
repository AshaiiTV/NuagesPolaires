'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, webkit } = require('playwright');
const { createLocalApp } = require('./helpers/local-app');
const { mountCombatBench } = require('./helpers/combat-bench');

const output = path.join(__dirname, '..', 'test-results', 'combat');
const pass = '[data-combat-action="passer"]';
const hit = '[data-combat-action="frappe"]';

async function run(app, engine, width, height, mobile) {
  const name = engine.name() + '-' + width;
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport: { width, height }, isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce',
      extraHTTPHeaders: { Connection: 'close' }
    });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(7500);
    await page.route('**/*', route => new URL(route.request().url()).origin === app.origin ? route.continue() : route.abort());
    const locate = selector => page.locator(selector);

    async function open(id, tab) {
      await page.context().addCookies([{
        name: 'np_session', value: (await app.cookie(id)).slice('np_session='.length), url: app.origin, httpOnly: true
      }]);
      await page.goto(app.origin + '/#' + tab);
      await locate('#db-loader').waitFor({ state: 'detached' });
      await locate('#' + tab + '.active').waitFor();
    }
    const center = el => el.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
    async function click(el) {
      if (typeof el === 'string') el = locate(el);
      await center(el);
      if (mobile) await el.tap();
      else await el.click();
    }
    async function checkLayout(step, capture) {
      if (capture) {
        await center(locate(capture));
        await page.screenshot({ path: path.join(output, name + '-' + step + '.png'), animations: 'disabled' });
      }
      const overflows = await page.evaluate(() => {
        const scope = 'html,#combat-mj,#p-combat-mj-c,.sim-prep-grid,.sim-topbar,.sim-formation,.sim-fighter-card,' +
          '.sim-declare-panel,.sim-turn-budget,.sim-import-status,#p-combat-mj-c :is(button,input,select)';
        return Array.from(document.querySelectorAll(scope)).filter(el => {
          const box = el.getBoundingClientRect();
          return box.width && (el.scrollWidth > el.clientWidth + 1 || box.left < -1 || box.right > innerWidth + 1);
        }).map(el => [el.id || el.className || el.textContent.trim(), el.scrollWidth, el.clientWidth]);
      });
      assert.deepEqual(overflows, [], name + ' débordement horizontal ' + step);
    }

    // Une session joueur ne doit ni afficher les commandes MJ ni modifier le combat.
    await open('alice', 'fiche');
    await click('.np-sheet-nav [aria-controls="np-sheet-inventory"]');
    await locate('#np-sheet-inventory').waitFor();
    assert.match(await locate('#p-inv-c').textContent(), /Potion boréale/);
    const editable = '#fiche :is(input,textarea,select,form,[contenteditable]),#p-inv-staff,#p-consume-card,' +
      '#p-statuts-admin button,#np-sheet-inventory button:not([data-inv-read])';
    assert.equal(await locate(editable).count(), 0, 'La fiche et le sac restent en consultation');
    await checkLayout('fiche', '#p-inv-c');
    const blocked = await page.evaluate(() => {
      switchTab('combat-mj');
      combatToggleFighter('p_alice', 'player');
      combatStart();
      cDeclareAction(0, 'frappe', { target: 1 });
      combatResolve();
      return !_cs.fighters.length && !!document.querySelector('#accueil.active') &&
        !document.querySelector('#combat-mj.active,#panel-mj.active,[data-combat-action]');
    });
    assert.ok(blocked, 'Un ancien accès de combat revient à l’accueil du joueur');

    await page.goto('about:blank');
    await open('mj', 'panel-mj');
    await mountCombatBench(page, app);
    async function prepare(...names) {
      await page.evaluate(() => { _cs = combatBlankState(); rCombat('p-combat-mj-c'); });
      for (const fighter of names) await click(locate('.sim-select-row').filter({ hasText: fighter }));
      assert.deepEqual(await page.evaluate(() => _cs.fighters.map(f => f.name)), names);
      await checkLayout('préparation');
    }
    const start = () => click('[onclick="combatStart()"]');
    const actions = () => page.evaluate(() => (_cs.decl[0] || []).map(d => d.action));
    async function strike(target) {
      await locate('#decl-tgt-0').selectOption(String(target));
      await click(hit);
    }
    async function rejectStrike(target) {
      const before = await actions();
      const choice = locate('#decl-tgt-0');
      if (await choice.isVisible() && await choice.isEnabled()) await choice.selectOption(String(target));
      assert.ok(await locate(hit).isDisabled(), 'La frappe indisponible doit être désactivée');
      // Même une commande périmée issue d'un rendu précédent doit être refusée.
      await page.evaluate(t => cDeclareAction(0, 'frappe', { target: t }), target);
      assert.deepEqual(await actions(), before, 'Frappe invalide contre la cible ' + target);
    }
    async function resolve() {
      await click('[onclick="combatResolve()"]');
      await page.waitForFunction(() => _cs.round === 2 && _cs.phase === 'declaration');
      await checkLayout('résolution');
      return page.evaluate(() => _cs.fighters.map(f => ({ ep: f.epCur, pv: f.pvCur, zone: f.zone })));
    }

    await prepare('Alice', 'Loup');
    await start();
    await strike(1);
    assert.match(await locate('.sim-turn-budget').innerText(), /\b0 EP\b/);
    await checkLayout('energie', '.sim-declare-panel');
    await rejectStrike(1);
    await rejectStrike(1);
    assert.deepEqual(await actions(), ['frappe']);
    assert.equal(await page.evaluate(() => _cs.fighters[0].epCur), 6, 'Réservation sans débit anticipé');
    await click(pass);
    await click(pass);
    const exhausted = await resolve();
    assert.equal(exhausted[0].ep, 0);
    assert.equal(exhausted[1].pv, 88, 'Une seule frappe à 6 EP');
    await rejectStrike(1);
    await click(pass);

    await prepare('Bob', 'Loup', 'Ours');
    await start();
    await strike(1);
    await strike(2);
    await strike(2);
    assert.match(await locate('.sim-turn-budget').innerText(), /bonus contre Loup/i);
    await rejectStrike(2);
    await checkLayout('bonus', '.sim-declare-panel');
    await strike(1);
    await click(pass);
    await click(pass);
    await click(pass);
    const bonus = await resolve();
    assert.equal(bonus[1].pv, 68, 'Le bonus fonctionne sur le Loup');
    assert.equal(bonus[2].pv, 168, 'Les actions bonus ne passent pas sur l’Ours');
    assert.equal(bonus[0].ep, 50);

    await prepare('Admin', 'Loup');
    assert.equal(await locate('#sim-zone-0').inputValue(), '1');
    await locate('#sim-zone-1').selectOption('2');
    assert.deepEqual(await page.evaluate(() => _cs.fighters[0].statuts), []);
    await locate('#sim-import-id-0').selectOption('entrave');
    await locate('#sim-import-turns-0').fill('1');
    await locate('#notif.show').waitFor({ state: 'detached' });
    await checkLayout('statut', '.sim-import-status');
    await click('.sim-import-status button');
    await start();
    assert.deepEqual(await page.evaluate(() => _cs.fighters[0].statuts), [{ id: 'entrave', tours: 1, fromSheet: true }]);
    assert.equal(await page.evaluate(() => cActionsMax(0)), 2);
    await rejectStrike(1);
    await checkLayout('portee', '.sim-declare-panel');
    await click('[data-combat-move="2"]');
    assert.match(await locate('.sim-turn-budget').innerText(), /zone C[\s\S]*40 EP/i);
    assert.ok(await locate(hit).isEnabled(), 'Frappe disponible après déplacement au contact');
    await strike(1);
    assert.deepEqual(await actions(), ['deplacer', 'frappe']);
    await click(pass);
    const moved = await resolve();
    assert.equal(moved[0].ep, 34, '10 EP pour se déplacer puis 6 EP pour frapper');
    assert.equal(moved[1].pv, 88);
    assert.deepEqual(moved.map(f => f.zone), [2, 2]);
    await locate('#notif.show').waitFor({ state: 'detached' });
    await checkLayout('resolution', '.sim-declare-panel');
    assert.equal(await page.evaluate(() => cActionsMax(0)), 3, 'Fin de l’entrave après un tour');
    assert.deepEqual(await page.evaluate(() => gpid('p_admin').statuts.map(s => s.id)), ['entrave']);

    // Alice reste en zone B, seule la zone d'Admin doit être touchée.
    await prepare('Alice', 'Harfang', 'Admin');
    await locate('#sim-zone-2').selectOption('0');
    await start();
    await click(pass);
    await locate('#sim-aim-1').selectOption('0');
    await checkLayout('zone', '.sim-declare-panel');
    await click(locate('.sim-declare-panel button').filter({ hasText: "Onde d'écho" }));
    assert.deepEqual(await page.evaluate(() => [
      _cs.decl[1][0].palNom, _cs.decl[1][0].zone, cActionsLeft(1), _cs.fighters[1].epCur
    ]), ["Onde d'écho", 0, 1, 50]);
    assert.match(await locate('.sim-turn-budget').innerText(), /1 action[\s\S]*48 EP/i);
    await click(pass);
    await click(pass);
    const area = await resolve();
    assert.deepEqual(area.map(f => f.pv), [30, 100, 26], 'Seule la zone A reçoit les 4 dégâts');
    assert.equal(area[1].ep, 48, 'Le coût de la compétence de zone est payé une fois');
    await page.goto('about:blank');
    await page.context().close();
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
  console.log(name + ' OK • fiche, énergie, passage, bonus, portée, déplacement, statut, attaque de zone et largeur');
}

async function main() {
  fs.mkdirSync(output, { recursive: true });
  const app = await createLocalApp({ httpPreview: true });
  try {
    for (const p of app.players) p.classe = 'Duelliste';
    Object.assign(app.players.find(p => p.id === 'p_alice'), {
      epCur: 6, inventory: [{ id: 'potion', name: 'Potion boréale', category: 'Consommable', qty: 2 }]
    });
    Object.assign(app.players.find(p => p.id === 'p_bob'), { level: 5, xpMax: 150, epCur: 74, epMax: 74 });
    app.players.find(p => p.id === 'p_admin').statuts = [{ id: 'entrave', desc: 'Entravé', source: 'mj' }];
    await app.seed('players', app.players);
    await app.seed('beasts', [
      { id: 'faible', nom: 'Loup', niv: 1, pv: 100, ep: 50, beh: 'Neutre' },
      { id: 'fort', nom: 'Ours', niv: 5, pv: 200, ep: 50, beh: 'Neutre' },
      { id: 'zone', nom: 'Harfang', niv: 1, pv: 100, ep: 50, beh: 'Neutre',
        comp: "Onde d'écho — 4 dégâts de zone, 2 EP, 2 actions" }
    ]);
    const initial = await app.read('players');
    for (const device of [[chromium, 1440, 930, false], [webkit, 390, 844, true]]) {
      await run(app, ...device);
      assert.deepEqual(await app.read('players'), initial, 'Une simulation ne modifie aucune fiche');
    }
    assert.deepEqual(app.errors, []);
  } finally {
    await app.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
