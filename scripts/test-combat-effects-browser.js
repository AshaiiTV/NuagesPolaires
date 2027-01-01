'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, webkit } = require('playwright');
const { createLocalApp } = require('./helpers/local-app');
const { mountCombatBench } = require('./helpers/combat-bench');

const output = path.join(__dirname, '..', 'test-results', 'combat-effects');
const armor = { helmet: 'Heaume de givre', chest: 'Plastron du guet', legs: 'Jambières de cuir' };
const inventory = Object.values(armor).map((name, i) => ({ id: 'pièce-' + i, name, category: 'Équipement', qty: 1 }));
const status = id => ({ id, source: 'mj' });

async function seed(app) {
  const players = app.players;
  for (const player of players) player.classe = 'Duelliste';
  Object.assign(players.find(p => p.id === 'p_alice'), { equipment: armor, inventory });
  players.find(p => p.id === 'p_admin').inventory = inventory;
  players.find(p => p.id === 'p_bob').statuts = [status('renforce'), status('inspire')];
  players.push({
    ...players.find(p => p.id === 'p_bob'), id: 'p_lyra', name: 'Lyra',
    statuts: [status('renforce'), status('fragilise')]
  });
  await app.seed('players', players);
  // La frappe de la créature vaut 17 + 1 de niveau. Une frappe de duelliste vaut 11 + 1.
  await app.seed('beasts', [{ id: 'loup', nom: 'Loup', niv: 1, pv: 100, ep: 80, frappe: '17', beh: 'Neutre' }]);
}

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
    const find = selector => page.locator(selector);
    const center = el => el.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
    async function click(el) {
      if (typeof el === 'string') el = find(el);
      await center(el);
      if (mobile) await el.tap();
      else await el.click();
    }
    async function checkLayout(step, focus) {
      if (focus) {
        await center(find(focus));
        await page.screenshot({ path: path.join(output, name + '-' + step + '.png'), animations: 'disabled' });
      }
      const overflow = await page.evaluate(() => {
        const scope = 'html,#combat-mj,#p-combat-mj-c,.sim-fighter-card,.sim-declare-panel,' +
          '[id^="sim-effects-"],[id^="sim-impact-"],#p-combat-mj-c :is(button,input,select)';
        return Array.from(document.querySelectorAll(scope)).filter(el => {
          const box = el.getBoundingClientRect();
          return box.width && (el.scrollWidth > el.clientWidth + 1 || box.left < -1 || box.right > innerWidth + 1);
        }).map(el => [el.id || el.className || el.textContent.trim(), el.scrollWidth, el.clientWidth]);
      });
      assert.deepEqual(overflow, [], name + ' débordement horizontal ' + step);
    }
    async function start(...names) {
      await page.evaluate(() => { _cs = combatBlankState(); rCombat('p-combat-mj-c'); });
      for (const fighter of names) await click(find('.sim-select-row').filter({ hasText: fighter }));
      assert.deepEqual(await page.evaluate(() => _cs.fighters.map(f => f.name)), names);
      await click('[onclick="combatStart()"]');
    }
    const pass = () => click('[data-combat-action="passer"]');
    async function strike(fi, ti, expected, capture) {
      await find('#decl-tgt-' + fi).selectOption(String(ti));
      const preview = '#sim-impact-' + fi;
      assert.match(await find(preview).innerText(), new RegExp('\\b' + expected + '\\s+dégâts', 'i'), name + ' aperçu de la frappe');
      assert.ok((await find('[data-combat-action="frappe"]').innerText()).toLowerCase().includes(expected+' dégâts'));
      if (capture) await checkLayout(capture, preview);
      await click('[data-combat-action="frappe"]');
    }
    async function resolve(round) {
      await click('[onclick="combatResolve()"]');
      await page.waitForFunction(n => _cs.round === n && _cs.phase === 'declaration', round + 1);
      await checkLayout('tour ' + round);
      return page.evaluate(() => _cs.fighters.map(f => f.pvCur));
    }

    await page.context().addCookies([{
      name: 'np_session', value: (await app.cookie('mj')).slice('np_session='.length), url: app.origin, httpOnly: true
    }]);
    await page.goto(app.origin + '/#combat-mj');
    await find('#db-loader').waitFor({ state: 'detached' });
    await find('#panel-mj.active').waitFor();
    await mountCombatBench(page, app);

    // Alice et Admin possèdent les mêmes objets. Seule Alice porte les trois pièces.
    await start('Loup', 'Alice', 'Admin');
    assert.match(await find('#sim-effects-1').innerText(), /20\s*%/);
    await click('#sim-effects-1 summary');
    const equipment = await find('#sim-effects-1 ul').innerText();
    for (const piece of Object.values(armor)) assert.ok(equipment.includes(piece), 'Pièce portée visible ' + piece);
    await checkLayout('armure', '#sim-effects-1');
    await strike(0, 1, 14);
    await strike(0, 2, 18);
    await pass();
    await pass();
    await pass();
    assert.deepEqual(await resolve(1), [100, 16, 12], 'Le sac seul ne réduit aucun dégât');

    // Au premier tour Bob soutient Alice. Sa sortie en zone C retire les deux bonus au second.
    await start('Bob', 'Loup', 'Alice');
    assert.match(await find('#sim-effects-2').innerText(), /renforc/i);
    assert.match(await find('#sim-effects-2').innerText(), /inspir/i);
    await click('#sim-effects-2 summary');
    assert.match(await find('#sim-effects-2 ul').innerText(), /Renforcé.*Bob.*zone B/i);
    assert.match(await find('#sim-effects-2 ul').innerText(), /Inspiré.*Bob.*zone B/i);
    await checkLayout('soutien', '#sim-effects-2');
    await pass();
    await strike(1, 2, 13, 'impact-protege');
    await pass();
    await strike(2, 1, 13);
    await pass();
    assert.deepEqual(await resolve(1), [30, 87, 17], 'Renforcé et Inspiré bénéficient à Alice');
    await click('[data-combat-move="2"]');
    await pass();
    assert.doesNotMatch(await find('#sim-effects-2').innerText(), /renforc|inspir/i, 'Les effets affichés suivent le mouvement annoncé');
    await strike(1, 2, 14, 'impact-apres-deplacement');
    await pass();
    await strike(2, 1, 12);
    await pass();
    assert.deepEqual(await resolve(2), [30, 75, 3], 'Les deux effets disparaissent dès que Bob change de zone');
    assert.deepEqual(await page.evaluate(() => _cs.fighters.map(f => f.zone)), [2, 1, 1]);
    assert.doesNotMatch(await find('#sim-effects-2').innerText(), /renforc|inspir/i);

    // Bob et Lyra donnent le même effet. La fragilité de Lyra neutralise uniquement sa propre protection.
    await start('Loup', 'Bob', 'Lyra', 'Alice');
    assert.match(await find('#sim-effects-2').innerText(), /fragilis/i);
    await checkLayout('fragilite', '#sim-effects-2');
    await strike(0, 3, 13);
    await strike(0, 2, 18);
    await pass();
    await pass();
    await pass();
    await pass();
    assert.deepEqual(await resolve(1), [100, 30, 12, 17], 'Renforcé ne se cumule pas et Fragilisé reste individuel');
    // Une aura temporaire du MJ s’applique sans toucher à la fiche de la source.
    await start('Loup','Admin','Alice');
    await find('#cst-sel-1').selectOption('renforce');
    await find('#cst-t-1').fill('1');
    await click('[onclick="combatAddStatut(1)"]');
    await strike(0,2,13);
    await pass();
    await pass();
    await pass();
    assert.deepEqual(await resolve(1),[100,30,17]);
    assert.doesNotMatch(await find('#sim-effects-2').innerText(),/renforc/i);
    await strike(0,2,14);
    await pass();
    await pass();
    await pass();
    assert.deepEqual(await resolve(2),[100,30,3]);

    // Changer la fiche depuis une autre session, entre la prévision et la résolution.
    await start('Loup', 'Alice');
    await find('#decl-tgt-0').selectOption('1');
    assert.match(await find('#sim-impact-0').innerText(), /14 dégâts/);
    await find('#cst-t-0').fill('7');
    const before=(await app.read('players')).value;
    const updated=structuredClone(before);
    const alice=updated.find(p=>p.id==='p_alice');
    alice.equipment.chest=null;
    await app.seed('players',updated);
    if(mobile) assert.ok(await page.evaluate(()=>cReadCombatSheets()));
    await page.waitForFunction(()=>document.querySelector('#sim-impact-0')?.innerText.includes('16 dégâts'),null,{timeout:21000});
    assert.equal(await find('#cst-t-0').inputValue(),'7','La synchronisation garde la saisie du MJ');
    assert.equal(await find('#decl-tgt-0').inputValue(),'1');
    await click('[data-combat-action="frappe"]');
    await pass();
    await pass();
    alice.equipment={helmet:null,chest:null,legs:null};
    alice.statuts=[status('fragilise')];
    await app.seed('players',updated);
    assert.deepEqual(await resolve(1),[100,10],'La résolution relit la fiche et applique Fragilisé, armure retirée');
    assert.match(await find('#clog-inner').innerText(),/Fragilisé.*18 → 20/);
    assert.deepEqual((await app.read('players')).value,updated);
    await app.seed('players',before);
    await page.goto('about:blank');
    await page.context().close();
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
  console.log(name + ' OK • armure, sac, soutiens proches, déplacement, fragilité, prévision et dégâts réels');
}

async function main() {
  fs.mkdirSync(output, { recursive: true });
  const app = await createLocalApp({ httpPreview: true });
  try {
    await seed(app);
    const initial = await app.read('players');
    const devices = [[chromium, 1440, 930, false], [webkit, 390, 844, true]];
    if (process.env.NP_COMBAT_COMPACT === '1') devices.push([webkit, 320, 640, true]);
    for (const device of devices) {
      await run(app, ...device);
      assert.deepEqual(await app.read('players'), initial, 'Le simulateur laisse les fiches intactes');
    }
    assert.deepEqual(app.requests.filter(r => r.name === 'db' &&
      ((r.key === 'players' && r.action === 'set') || ['patch_own_player', 'consume_own_item'].includes(r.action))), []);
    assert.deepEqual(app.errors, []);
  } finally {
    await app.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
