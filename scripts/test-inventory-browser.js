'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { engine, touchOptions } = require('./helpers/ux-browser');
const { createLocalApp } = require('./helpers/local-app');

const output = path.resolve(process.env.NP_TEST_OUTPUT || 'test-results/inventory');
const slots = {helmet:'Heaume de givre', chest:'Plastron du guet', legs:'Bottes des crêtes', weapon:'Épée'};
const items = [
  {id:'baume', name:'Baume boréal', category:'Consommable', qty:3, desc:'Au creux du pot, quelques pétales bleus brillent encore sous la cire.'},
  {id:'herbe', name:'Menthe des neiges', category:'Consommable', qty:4},
  {id:'pain', name:'Pain du refuge', category:'Consommable', qty:2},
  {id:'cle', name:'Clé du phare', category:'Divers', qty:1, desc:'Une ancre est gravée sur le panneton.'},
  {id:'carte', name:'Parchemin des fjords', category:'Divers', qty:1},
  {id:'gemme', name:'Gemme Écarlate', category:'Gemme', qty:2},
  {id:'blanche', name:'Gemme Blanche', category:'Gemme', qty:7},
  {id:'arc', name:'Arc de cristal', category:'Arme', qty:1, color:'or'},
  {id:'fragment', name:'Fragment d’arc', category:'Matériau', qty:1},
  {id:'capuche', name:'Capuche de soie rouge', category:'Équipement', qty:1},
  {id:'mana', name:'Potion de mana', category:'Consommable', qty:1},
  {id:'vide', name:'Flacon épuisé', category:'Consommable', qty:0}
];

async function seed(app) {
  const alice = app.players.find(p => p.id === 'p_alice');
  Object.assign(alice, {
    name:'Solveig', classe:'Duelliste', level:6, xp:72, xpMax:180,
    inventory:items, equipment:{helmet:slots.helmet, chest:slots.chest, legs:slots.legs},
    statuts:[{id:'blesse',desc:'Égratignure à l’épaule',source:'mj',posedBy:'MJ',posedAt:Date.now()}],
    history:[
      {ts:Date.now()-960000, type:'item', text:'Ajout : 3× Baume boréal — Trouvé au refuge', by:'MJ'},
      {ts:Date.now()-240000, type:'item', text:'Ajout : Clé du phare — Reçue du gardien', by:'MJ'}
    ]
  });
  await app.seed('players', app.players);
}

async function checkLayout(page) {
  const overflow = await page.evaluate(() => {
    const elements = document.querySelectorAll('#np-sheet-inventory, #np-sheet-equipment, #p-equip, #p-inv-c, #np-inv-detail, #p-inv-c .iitm, #p-equip [data-inv-slot]');
    const issues = [];
    if (document.documentElement.scrollWidth > innerWidth + 1) issues.push('page');
    for (const el of elements) {
      if (!el.getClientRects().length) continue;
      const rect = el.getBoundingClientRect();
      if (rect.left < -1 || rect.right > innerWidth + 1 || el.scrollWidth > el.clientWidth + 1) {
        issues.push(el.id || el.textContent.trim().slice(0,40));
      }
    }
    return issues;
  });
  assert.deepEqual(overflow, [], 'Débordement à ' + page.viewportSize().width + ' px');
  assert.equal(await page.locator('#fiche :is(input,textarea,select,form,[contenteditable]), #p-inv-staff, #p-consume-card, #np-inv-detail :is(input,textarea,select,form,[contenteditable])').count(), 0);
  const unexpected = await page.locator('#np-sheet-inventory button, #np-inv-detail button').evaluateAll(nodes =>
    nodes.filter(el => !el.closest('#p-hist-filters') &&
      !el.matches('[data-inv-read]:is([data-inv-item],[data-inv-slot],[data-inv-point],[data-inv-filter]), #np-inv-detail [data-inv-read]:is([data-inv-close],[data-inv-browse])'))
      .map(el => el.outerHTML.slice(0,100)));
  assert.deepEqual(unexpected, []);
}

async function inspect(app, browser, width, height, user = 'alice') {
  const mobile = width <= 768;
  const page = await browser.newPage({
    viewport:{width,height}, ...touchOptions(mobile), reducedMotion:'reduce', locale:'fr-FR'
  });
  page.setDefaultTimeout(9500);
  const find = selector => page.locator(selector);
  const detail = find('#np-inv-detail');
  const mark = async label => {
    if (width === 320 || width === 768) return;
    await page.screenshot({path:path.join(output, label+'-'+width+'.png'),animations:'disabled'});
  };
  const activate = async el => mobile ? el.tap() : el.click();
  async function read(el, text, {keyboard = false, screenshot = false, next, origin} = {}) {
    if (keyboard) await el.press('Enter');
    else await activate(el);
    await detail.waitFor();
    assert.ok((await detail.innerText()).includes(text), 'Fiche de lecture attendue pour ' + text);
    if (origin) assert.ok((await detail.innerText()).includes(origin), 'Dernier mouvement de cet objet');
    await checkLayout(page);
    if (screenshot) await mark('objet');
    if (next) {
      if (keyboard) await page.keyboard.press('ArrowRight');
      else await activate(detail.locator('button[data-inv-browse="1"]'));
      assert.ok((await detail.innerText()).includes(next));
      assert.ok(!(await detail.innerText()).includes(text));
      if (keyboard) await page.keyboard.press('ArrowLeft');
      else await activate(detail.locator('button[data-inv-browse="-1"]'));
      assert.ok((await detail.innerText()).includes(text));
      if (mobile) {
        const slide = (x,y) => detail.locator('#np-inv-detail-body').evaluate((el,[x,y])=>{
          const event=(type,props)=>el.dispatchEvent(Object.assign(new Event(type,{bubbles:true}),props));
          event('touchstart',{touches:[{clientX:160,clientY:120}]});
          event('touchend',{changedTouches:[{clientX:x,clientY:y}]});
        },[x,y]);
        await slide(96,280);
        assert.ok((await detail.innerText()).includes(text),'Défilement vertical préservé');
        await slide(45,115);
        assert.ok((await detail.innerText()).includes(next),'Balayage vers la gauche');
        await slide(275,114);
        assert.ok((await detail.innerText()).includes(text),'Balayage vers la droite');
      }
    }
    if (keyboard) await page.keyboard.press('Escape');
    else await activate(find('[data-inv-close]'));
    await detail.waitFor({state:'hidden'});
    await el.and(find(':focus')).waitFor();
  }

  try {
    page.on('pageerror', err => app.errors.push(err.message));
    await page.route('**/*', route => route.request().url().startsWith(app.origin + '/') ? route.continue() : route.abort());
    if (user === 'bob') await page.route('**/inventaire/sac/bag.webp', route=>route.abort());
    await page.context().addCookies([{
      name:'np_session', value:(await app.cookie(user)).slice('np_session='.length),
      url:app.origin, httpOnly:true, sameSite:'Strict'
    }]);
    await page.goto(app.origin+'/#fiche');
    await find('#db-loader').waitFor({state:'detached'});
    await find('#fiche.active').waitFor();
    const currentPlayer = () => page.evaluate(() => structuredClone(gpid(CU.pid)));
    const before = await currentPlayer();
    if (width === 768) await page.evaluate(() => NPThemeEngine.apply('light'));
    await activate(find('.np-sheet-nav [aria-controls=np-sheet-inventory]'));
    await find('#np-sheet-inventory:focus').waitFor();
    await find('#np-sheet-equipment .np-inv-figure').waitFor();
    // Firefox peut différer le début du chargement jusqu'à la frame suivante.
    await page.waitForFunction(()=>document.querySelector('#np-sheet-equipment .np-inv-figure')?.naturalWidth>0);
    await page.evaluate(async () => {
      await document.fonts.ready;
      await document.querySelector('#np-sheet-equipment .np-inv-figure').decode();
    });
    await checkLayout(page);
    const rows = find('#p-inv-c .iitm[data-inv-item]');
    const filters = find('button[data-inv-filter]');
    if (user === 'bob') {
      assert.equal(await rows.count(), 0);
      assert.equal(await filters.count(), 0);
      assert.doesNotMatch(await find('#np-sheet-inventory').innerText(), /Solveig|Baume boréal|Heaume de givre/);
      assert.match(await find('#p-inv-c').innerText(), /vide|aucun|rien/i);
      await find('#p-inv-c .np-inv-empty svg.np-inv-art path').first().waitFor({state:'attached'});
      await read(find('#p-equip button[data-inv-slot="helmet"]'), 'Aucun équipement');
      assert.match(await find('#np-inv-armor').innerText(),/aucune protection/i);
      await mark('vide');
    } else {
      await find('#p-inv-statuts').getByText('Blessé',{exact:true}).waitFor();
      assert.equal(await rows.count(), items.length - 1);
      assert.doesNotMatch(await find('#p-inv-c').textContent(), /Flacon épuisé/);
      assert.match(await find('#np-inv-armor').innerText(),/−20 %/);
      await mark('inventaire');
      const art = row => row.locator('svg.np-inv-art > image');
      for (const [index,file] of ['sac/potion','sac/herb','sac/food','sac/key','sac/scroll','sac/gem-crimson',
        'sac/gem-white','armes/bow','sac/crystal','helmet-cloth','sac/mana'].entries()) {
        assert.equal(await art(rows.nth(index)).getAttribute('href'),'./assets/images/inventaire/'+file+'.webp',items[index].name);
      }
      assert.match(await rows.nth(7).locator('.np-inv-art').evaluate(el=>getComputedStyle(el).filter), /sepia/);
      assert.equal(await art(find('[data-inv-slot="helmet"]')).getAttribute('href'),'./assets/images/inventaire/helmet-plate.webp');
      assert.equal(await find('[data-worn="helmet"]').getAttribute('data-kind'),'plate','La capuche dans le sac reste rangée');
      await activate(rows.nth(7));
      await detail.waitFor();
      assert.equal(await art(detail).getAttribute('href'),await art(rows.nth(7)).getAttribute('href'));
      await activate(find('[data-inv-close]'));
      await detail.waitFor({state:'hidden'});
      for (const [slot,label] of Object.entries(slots)) {
        const point = find('#np-sheet-equipment button[data-inv-point="'+slot+'"]');
        const button = find('#p-equip button[data-inv-slot="'+slot+'"]');
        assert.ok((await button.innerText()).includes(label), 'Équipement visible pour ' + slot);
        assert.equal(await button.locator('svg.np-inv-art').count(),1);
        if (slot !== 'weapon') {
          await read(point,'−'+(slot==='chest'?10:5)+' % de dégâts');
        }
        await read(point,label);
        await read(button,label,{keyboard:!mobile});
      }
      const potion = rows.filter({hasText:items[0].name});
      assert.equal(await potion.locator('.iiqty').innerText(), '×3');
      if (width === 390) {
        await find('.np-inv-pack').evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}));
        await mark('sac');
      }
      await read(potion,items[0].desc,{keyboard:!mobile, screenshot:true, origin:'Trouvé au refuge', next:items[1].name});
      const divers = filters.filter({hasText:/Divers/i});
      await activate(divers);
      assert.equal(await divers.getAttribute('aria-pressed'), 'true');
      const borders=await filters.evaluateAll(btns=>btns.map(btn=>getComputedStyle(btn).borderColor));
      assert.notEqual(new Set(borders).size,1,'Le filtre actif doit être visible');
      assert.equal(await find('#np-inv-total').textContent(), '2 objets');
      assert.equal(await find('#p-inv-c .iitm:visible').count(), 2);
      assert.equal(await potion.isVisible(), false);
      const key = rows.filter({hasText:items[3].name});
      await read(key,items[3].desc,{next:items[4].name, origin:'Reçue du gardien'});
      if (mobile) {
        await activate(filters.first());
      } else {
        // The global search must reveal an object even when a different category is selected.
        await find('#au-search-btn').click();
        await find('#cmdk-input').fill(items[0].name);
        await find('#cmdk-list .cmdk-item').filter({hasText:items[0].name}).click();
        await potion.and(find(':focus')).waitFor();
        assert.equal(await potion.evaluate(el => el.tabIndex), 0);
      }
      await potion.waitFor();
      await checkLayout(page);
      assert.equal(await find('#p-inv-c .iitm:visible').count(), items.length - 1);
      await activate(find('.np-sheet-nav [aria-controls=np-sheet-stories]'));
      await find('#np-sheet-stories:focus').waitFor();
      assert.equal(await detail.isVisible(),false);
    }
    assert.deepEqual(await currentPlayer(), before, 'La consultation ne doit pas modifier le personnage en mémoire');
    console.log(user, width+' px', mobile?'tactile':'souris et clavier', '— consultation vérifiée');
  } finally { await page.context().close(); }
}

(async () => {
  fs.mkdirSync(output, {recursive:true});
  const app = await createLocalApp({httpPreview:true});
  let browser;
  try {
    await seed(app);
    const initial = await app.read('players');
    browser = await engine.launch();
    for (const [width,height] of [[1440,1000],[390,844],[320,640],[768,1024]]) {
      await inspect(app,browser,width,height);
    }
    await inspect(app,browser,390,844,'bob');
    const reads = new Set(['get','get_all','get_public_bundle','player_status','player_position','ping']);
    assert.deepEqual(app.requests.filter(r => r.name === 'db' && !reads.has(r.action)), []);
    assert.deepEqual(await app.read('players'), initial, 'Aucune écriture de jeu');
    assert.deepEqual(app.errors, []);
    console.log('Inventaire et équipement en lecture seule. Aucune écriture de jeu.');
  } finally {
    await browser?.close();
    await app.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
