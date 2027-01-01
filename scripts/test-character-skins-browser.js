'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, webkit } = require('playwright');
const { createLocalApp } = require('./helpers/local-app');

const output = path.join(__dirname, '..', 'test-results', 'character-skins');
const serments = ['Duelliste', 'Croisé', 'Flécheur', 'Arcaniste'];
const variants = { f:'feminin', m:'masculin', n:'neutre' };
const armor = { helmet:'Heaume de givre', chest:'Plastron du guet', legs:'Bottes des crêtes' };

async function inspect(app, engine, width, height) {
  const mobile = width < 768;
  const device = engine.name() + '-' + width;
  const players = structuredClone(app.players);
  Object.assign(players.find(p => p.id === 'p_alice'), {
    name:'Solstice', classe:'Duelliste', sexe:'feminin', equipment:{...armor, chest:null},
    inventory:[{ id:'chest', name:armor.chest, qty:1, category:'Équipement' }]
  });
  // Ancienne fiche sans champ sexe. Aucun indice de genre dans le nom ne doit influencer la silhouette.
  Object.assign(players.find(p => p.id === 'p_bob'), { name:'Aurélie', classe:'Flécheur' });
  await app.seed('players', players);
  const admin = await app.cookie('admin');
  let saved = await app.read('players');
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({
      viewport:{width,height}, reducedMotion:'reduce', locale:'fr-FR', isMobile:mobile, hasTouch:mobile,
      extraHTTPHeaders:{Connection:'close'}
    });
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    page.setDefaultTimeout(12000);
    await page.route('**/*', route => route.request().url().startsWith(app.origin + '/') ? route.continue() : route.abort());
    const find = selector => page.locator(selector);
    const activate = el => mobile ? el.tap() : el.click();
    const card = find('#np-sheet-equipment');
    const figure = card.locator('img.np-inv-figure');
    const doll = card.locator('.np-inv-doll');
    const outfit = card.locator('svg.np-inv-outfit');
    const detail = find('#np-inv-detail');

    async function inventory() {
      await find('#fiche.active').waitFor();
      await activate(find('.np-sheet-nav [aria-controls="np-sheet-inventory"]'));
      await card.waitFor();
      await figure.waitFor();
      await page.evaluate(() => document.fonts.ready);
    }

    async function check(key) {
      await page.waitForFunction(expected => {
        const image = document.querySelector('#np-sheet-equipment img.np-inv-figure');
        return image?.dataset.skin === expected && image.complete && image.naturalWidth > 0;
      }, key, { timeout:20000 });
      await figure.evaluate(img => img.decode());
      assert.ok(await figure.isVisible());
      const source = await figure.evaluate(img => [new URL(img.currentSrc).pathname,img.naturalWidth,img.naturalHeight]);
      assert.deepEqual(source,['/assets/images/silhouettes/'+key+'.webp',490,900], 'Illustration chargée pour '+key);
      assert.equal(await find('#np-inv-archetype, #np-sheet-equipment[data-family]').count(),0);
      const issues = await page.evaluate(() => {
        const layout = ['#np-sheet-inventory','#np-sheet-equipment','#p-equip','#p-equip [data-inv-slot]'];
        const issues = [];
        if (document.documentElement.scrollWidth > innerWidth + 1) issues.push('page');
        for (const el of document.querySelectorAll(layout.join(','))) {
          const box = el.getBoundingClientRect();
          if (!box.width || box.left < -1 || box.right > innerWidth+1 || el.scrollWidth > el.clientWidth+1) {
            issues.push(el.id || el.className);
          }
        }
        return issues;
      });
      assert.deepEqual(issues, [], 'Disposition de la fiche ' + key + ' sur ' + device);
      assert.equal(await find('#fiche :is(select,input,textarea,form,[contenteditable]), #p-inv-staff, #p-statuts-admin button').count(), 0);
      assert.equal(await card.locator('button:not([data-inv-read])').count(), 0);
      assert.equal(await card.locator('[data-inv-point]').count(), 4);
    }

    async function update(patch, waitForTimer = false) {
      assert.deepEqual(await app.read('players'), saved, 'Aucune écriture du joueur');
      const value = structuredClone(saved.value);
      Object.assign(value.find(p => p.id === 'p_alice'), patch);
      const response = await app.call('db', {action:'set',key:'players',value,expectedVersion:saved.version}, admin);
      assert.equal(response.status, 200);
      saved = await app.read('players');
      // La première mise à jour PC passe par le vrai minuteur. Les autres reproduisent une reconnexion.
      if (!waitForTimer) await page.evaluate(() => window.dispatchEvent(new Event('online')));
      // Un changement de Serment peut conserver exactement le même dessin.
      if (patch.classe) await page.waitForFunction(classe => gpid('p_alice').classe === classe, patch.classe, {timeout:20000});
    }

    // Attendre la projection de la fiche en cours sans simuler le moteur de rendu.
    async function worn(expected, capture) {
      await outfit.waitFor({state:'attached'});
      await page.waitForFunction(target => {
        const layers = document.querySelectorAll('#np-sheet-equipment svg.np-inv-outfit g[data-worn]');
        return layers.length === Object.keys(target).length && [...layers].every(({dataset:d}) =>
          d.tone && target[d.worn]?.[0] === d.kind && (!target[d.worn][1] || d.tone === target[d.worn][1]));
      }, expected, { timeout:20000 }).catch(async error => {
        const layers = await outfit.locator('g[data-worn]').evaluateAll(nodes =>
          nodes.map(n => [n.dataset.worn,n.dataset.kind,n.dataset.tone]));
        throw new Error(device+' • tenue attendue '+JSON.stringify(expected)+' • obtenue '+JSON.stringify(layers), {cause:error});
      });
      assert.deepEqual(await outfit.locator('g[data-worn]').evaluateAll(nodes =>
        nodes.map(n => n.dataset.worn).sort()), Object.keys(expected).sort(), 'Un calque par pièce active');
      if (!capture) return;
      await card.evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}));
      await page.screenshot({path:path.join(output,device+'-'+capture+'.png'),animations:'disabled'});
    }

    // Le retrait du seul calque doit changer le rendu, même si les repères et textes restent présents.
    async function painted(slot) {
      const pixels = await doll.screenshot({animations:'disabled'});
      const hidden = await doll.screenshot({
        animations:'disabled', style:'g[data-worn="'+slot+'"] { display:none !important }'
      });
      assert.ok(!pixels.equals(hidden), device+' • pièce invisible sur le mannequin • '+slot);
    }

    await page.context().addCookies([{
      name:'np_session', value:(await app.cookie('alice')).slice('np_session='.length), url:app.origin, httpOnly:true
    }]);
    await page.goto(app.origin+'/#fiche');
    await find('#db-loader').waitFor({state:'detached'});
    await inventory();
    await check('base-f');
    const initial = {helmet:['plate','frost'], legs:['leather','leather'], weapon:['sword','steel']};
    const full = {...initial, chest:['plate','steel']};
    await worn(initial,'base-f-partielle');
    assert.match(await find('#np-inv-armor').innerText(),/10\s*%/);
    await update({equipment:armor}, !mobile);
    await worn(full,'armure-complete');
    await check('base-f');
    assert.match(await find('#np-inv-armor').innerText(),/20\s*%/);
    await painted('chest');
    await painted('weapon');
    await painted('legs');
    for (const slot of ['helmet','chest','weapon','legs']) {
      const pin = card.locator('[data-inv-point="'+slot+'"]');
      const name = await card.locator('[data-inv-slot="'+slot+'"] .np-inv-value').innerText();
      if (mobile) await pin.tap();
      else await pin.press('Enter');
      await detail.waitFor();
      assert.equal(await detail.locator('#np-inv-name').innerText(), name, 'Repère '+slot);
      assert.equal(await detail.locator('input,select,textarea,form,[contenteditable]').count(),0);
      await activate(detail.locator('[data-inv-close]'));
      await detail.waitFor({state:'hidden'});
    }
    // Même Serment, une seule pièce modifiée à chaque étape.
    let equipment = {...armor};
    async function equip(slot, value) {
      equipment = {...equipment, [slot]:value};
      await update({equipment});
    }
    // Changer seulement la couleur doit invalider le dessin, y compris si le libellé est inchangé.
    const frost = await doll.screenshot({animations:'disabled'});
    const helmetIcon=card.locator('[data-inv-slot="helmet"] .np-inv-art');
    const beforeIcon=await helmetIcon.screenshot({animations:'disabled'});
    await equip('helmet',{name:armor.helmet,color:'gold'});
    await worn({...full,helmet:['plate','gold']},'heaume-or');
    assert.ok(!frost.equals(await doll.screenshot({animations:'disabled'})), 'La teinte doit changer le rendu');
    assert.ok(!beforeIcon.equals(await helmetIcon.screenshot({animations:'disabled'})), 'La teinte de l’icône doit suivre celle du mannequin');
    await equip('helmet','Capuche de soie rouge');
    const hood = {...full,helmet:['cloth','crimson']};
    await worn(hood,'capuche-rouge');
    await painted('helmet');
    await update({arme:'Arc du serment'});
    const bow = {...hood,weapon:['bow','leather']};
    await worn(bow,'arc');
    assert.match(await card.locator('[data-inv-slot="weapon"]').innerText(), /Arc du serment/);
    await equip('weapon',{name:'Hache de givre',durability:2});
    await worn({...hood,weapon:['axe']},'hache');
    assert.match(await card.locator('[data-inv-slot="weapon"]').innerText(), /Hache de givre/);
    await activate(card.locator('[data-inv-slot="weapon"]'));
    await detail.waitFor();
    assert.equal(await find('#np-inv-name').innerText(),'Hache de givre');
    await equip('weapon',null);
    await worn({helmet:hood.helmet,chest:hood.chest,legs:hood.legs});
    assert.equal(await find('#np-inv-name').innerText(),'Sans arme','La fiche de détail est actualisée pendant sa lecture');
    await activate(detail.locator('[data-inv-close]'));
    await detail.waitFor({state:'hidden'});
    await equip('legs',{name:armor.legs,durability:0});
    await worn({helmet:hood.helmet,chest:hood.chest},'bottes-brisees');
    assert.match(await find('#np-inv-armor').innerText(),/15\s*%/);
    assert.match(await card.locator('[data-inv-slot="legs"]').innerText(),/Hors d’usage/);
    await equip('chest',null);
    await worn({helmet:hood.helmet});
    await equip('helmet',null);
    await worn({},'sans-equipement');
    assert.match(await find('#np-inv-armor').innerText(),/aucune protection/i);
    await update({inventory:[{id:'arc',name:'Arc du serment',qty:1,category:'Équipement'}]});
    await find('#p-inv-c').getByText('Arc du serment',{exact:true}).waitFor();
    await worn({});
    await check('base-f');
    // L’absence de clé weapon autorise le repli sur la fiche puis sur l’arme du Serment.
    await update({equipment:{...armor,chest:null}});
    await worn({...initial,weapon:bow.weapon});
    await update({arme:''});
    await worn(initial);
    await update({sexe:'masculin'});
    await check('base-m');
    await update({classe:'Arcaniste'});
    await check('base-m');
    await worn({...initial,weapon:['orb']},'base-m-orbe');

    // Sans arme ni armure, seul le sexe du personnage différencie les bases.
    // Comparer les pixels décodés de la base sans inclure les repères et le paysage animé.
    const portraits = new Map();
    for (const [variant,sexe] of Object.entries(variants)) {
      const key = 'base-'+variant;
      for (const classe of serments) {
        await update({classe,sexe,equipment:{weapon:null}});
        await check(key);
        await worn({}, portraits.has(key) ? null : key+'-vide');
        assert.match(await find('#np-inv-armor').innerText(),/aucune protection/i);
        assert.equal(await outfit.locator('path, image, use').count(),0);
        const pixels = await figure.evaluate(img=>{
          const canvas=document.createElement('canvas');
          canvas.width=img.naturalWidth;
          canvas.height=img.naturalHeight;
          canvas.getContext('2d').drawImage(img,0,0);
          return canvas.toDataURL();
        });
        if (portraits.has(key)) {
          assert.ok(pixels===portraits.get(key), 'Le Serment change le mannequin vide • '+key+' • '+classe);
        } else {
          for (const [other, previous] of portraits) {
            assert.ok(pixels!==previous, 'Bases identiques pour '+key+' et '+other);
          }
          portraits.set(key,pixels);
        }
      }
      await update({equipment:{...armor,weapon:'Épée du serment'}});
      await check(key);
      await worn(full,key+'-equipee');
      assert.match(await find('#np-inv-armor').innerText(),/20\s*%/);
    }
    assert.equal(portraits.size,3);

    // Deux connexions sur le même document. L'inventaire et son aperçu ne doivent rien conserver du premier personnage.
    await page.evaluate(() => showScreen('s-login'));
    await find('#login-id').fill('Bob');
    await find('#login-pass').fill('Bob-audit-123!');
    await activate(find('#login-submit'));
    await page.waitForFunction(() => window.CU?.pid === 'p_bob' && document.querySelector('#s-app.active'));
    await page.evaluate(() => switchTab('fiche',null));
    await inventory();
    await check('base-n');
    await worn({weapon:['bow']},'base-n-sans-sexe');
    assert.doesNotMatch(await find('#np-sheet-inventory').innerText(), /Solstice|Heaume de givre|Plastron du guet|Bottes des crêtes/);
    assert.deepEqual(await page.evaluate(() => gp().map(p=>p.id)), ['p_bob']);
    assert.deepEqual(await app.read('players'), saved);
    assert.deepEqual(errors, []);
    await page.goto('about:blank');
    await page.context().close();
    console.log(device + ' OK • trois bases identiques entre Serments, armures et armes dynamiques, teintes, casse, retrait, sac, sessions et repères');
  } finally { await browser.close(); }
}

async function main() {
  fs.mkdirSync(output, {recursive:true});
  const app = await createLocalApp({httpPreview:true});
  try {
    const devices = [[chromium,1440,960],[webkit,390,844]];
    if (process.env.NP_SKINS_COMPACT === '1') devices.push([webkit,320,640]);
    for (const device of devices) await inspect(app,...device);
    const reads = new Set(['get','get_all','get_public_bundle','player_status','player_position','ping']);
    assert.deepEqual(app.requests.filter(r => r.name === 'db' && !reads.has(r.action)), []);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
