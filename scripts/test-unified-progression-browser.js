'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { createLocalApp } = require('./helpers/local-app');

// Exercise real browser controls, production handlers and isolated PostgreSQL.
// Discord delivery and the clock are simulated locally.
(async () => {
  const app = await createLocalApp({fetchImpl:async()=>{throw new Error('Offline');}});
  const output = path.resolve(process.env.NP_TEST_OUTPUT || 'test-results/unified-progression');
  fs.mkdirSync(output, { recursive: true });
  let browser;
  let page;
  const errors = [];
  const observations = [];

  function progression(player) {
    return { level: player.level, xp: player.xp, xpMax: player.xpMax, version: player.progressionVersion };
  }
  function assertUnified(player, expected) {
    assert.deepEqual(progression(player), { ...expected, version: 1 });
    for (const field of ['sLevel', 'sXp', 'sXpMax']) {
      assert.equal(Object.hasOwn(player, field), false, 'Le champ hérité ' + field + ' doit être retiré.');
    }
  }

  try {
    const players = (await app.read('players')).value;
    Object.assign(players.find(player => player.id === 'p_alice'), {
      classe: 'Duelliste',
      arme: 'Épée moyenne du serment',
      branch: "Branche A — L'Élan Tranchant",
      level: 2, xp: 15, xpMax: 60,
      sLevel: 4, sXp: 35, sXpMax: 40,
      pvMax: 36, pvCur: 20, epMax: 56, epCur: 30, emMax: 22, emCur: 15,
      inventory: [{ id: 'gemme-blanche', name: 'Gemme Blanche', category: 'Gemme', qty: 3 }],
      history: []
    });
    delete players.find(player => player.id === 'p_alice').progressionVersion;
    await app.seed('players', players);

    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror', error => errors.push(error.stack || error.message));
    await page.route('https://**/*', route => route.abort());

    async function ready(pseudo) {
      await page.waitForFunction(name => window.CU && (CU.pseudo || CU.name) === name, pseudo);
      await page.waitForFunction(() => {
        const overlay = document.getElementById('login-transition-overlay');
        const flash = document.getElementById('lto-flash');
        return (!overlay || !overlay.classList.contains('active')) && (!flash || getComputedStyle(flash).opacity === '0');
      });
    }
    async function login(pseudo) {
      await page.evaluate(() => showScreen('s-login'));
      await page.locator('#login-id').fill(pseudo);
      await page.locator('#login-pass').fill(pseudo + '-audit-123!');
      await page.locator('#login-submit').click();
      await ready(pseudo);
    }
    async function alice() {
      return page.evaluate(() => gpid('p_alice'));
    }
    async function storedAlice() {
      return (await app.read('players')).value.find(player => player.id === 'p_alice');
    }
    async function openProfile() {
      await page.evaluate(() => loadPlayer('p_alice'));
      await page.locator('#xp-v').waitFor({ state: 'visible' });
    }
    async function waitProgression(level, xp) {
      await page.waitForFunction(expected => {
        const player = gpid('p_alice');
        return player && player.level === expected.level && player.xp === expected.xp;
      }, { level, xp });
    }
    function saveResponse() {
      const promise = page.waitForResponse(response => {
        if (!response.url().endsWith('/.netlify/functions/db')) return false;
        const body = response.request().postDataJSON();
        return body && body.action === 'set' && body.key === 'players';
      });
      promise.catch(() => {});
      return promise;
    }
    async function assertTechnique(niv, ranged, melee) {
      await openProfile();
      await page.locator('.np-sheet-nav [aria-controls=np-sheet-oath]').click();
      const sheet=page.locator('#p-serm-c .sstats.serm-stats');
      const player=await alice();
      assert.deepEqual(await sheet.locator('[data-serm-stat]').allTextContents(),
        [player.pvMax,player.epMax,player.emMax,11+niv].map(String));
      assert.deepEqual(await sheet.locator('[data-serm-gain]').allTextContents(),['+6 / niv.','+6 / niv.','+2 / niv.','+1 / niv.']);
      const chosen = page.locator('#p-serm-c .np-sheet-branch.is-chosen');
      await chosen.waitFor();
      assert.match(await chosen.locator('.serm-palier-focus-top').textContent(), new RegExp('Niv. '+niv));
      const effect=await chosen.locator('.serm-palier-focus > p').textContent();
      assert.ok(effect.includes(ranged+' dégâts') && effect.includes(melee+' dégâts'));
      assert.ok((await chosen.locator('.serm-palier-next summary').textContent()).includes(String(niv+1)));
      const combat = await page.evaluate(() => {
        const previous = _cs;
        try {
          _cs = { fighters: [{ pid: 'p_alice', level: gpid('p_alice').level }] };
          const serment = cGetFighterSerment(0);
          return { level: serment.level, active: serment.paliers.map(a=>[a.niv,a.values.ranged,a.values.melee,a.desc]) };
        } finally { _cs = previous; }
      });
      assert.equal(combat.level, (await alice()).level);
      assert.deepEqual(combat.active, [[niv,ranged,melee,effect]], 'Une seule action chiffrée, identique sur la fiche et en combat.');
    }

    await page.goto(app.origin, { waitUntil: 'load' });
    await page.waitForFunction(() => typeof window.loginUnified === 'function');
    await login('Alice');
    assertUnified(await alice(), { level: 4, xp: 105, xpMax: 120 });
    await assertTechnique(4, 13, 17);
    assert.equal(await page.locator('#xp-b').count(), 1);
    assert.equal(await page.locator('#sxp-b, #p-sniv').count(), 0);
    assert.match(await page.locator('#xp-v').textContent(), /105\s*\/\s*120/);
    const migrated = await alice();
    await page.reload({ waitUntil: 'load' });
    await ready('Alice');
    assertUnified(await alice(), { level: 4, xp: 105, xpMax: 120 });
    for (const stat of ['pvMax', 'pvCur', 'epMax', 'epCur', 'emMax', 'emCur']) {
      assert.equal((await alice())[stat], migrated[stat], 'La migration ne doit pas appliquer deux fois les gains de ' + stat + '.');
    }
    observations.push('Ancienne fiche migrée au niveau 4. Fiche et combat concordent, sans second gain au rechargement.');

    await page.addScriptTag({ url: app.origin + '/assets/vendor/jspdf/jspdf.umd.min.js' });
    await page.evaluate(() => {
      const Original = window.jspdf.jsPDF;
      window.__progressionPdfText = [];
      window.jspdf.jsPDF = function (options) {
        const doc = new Original(options);
        const text = doc.text;
        doc.text = function (value) {
          window.__progressionPdfText.push(Array.isArray(value) ? value.join('\n') : String(value));
          return text.apply(this, arguments);
        };
        return doc;
      };
    });
    const downloadPromise = page.waitForEvent('download');
    assert.equal(await page.evaluate(() => exportFichePDF()), true);
    const download = await downloadPromise;
    await download.saveAs(path.join(output, 'Fiche_Alice.pdf'));
    const pdfText = await page.evaluate(() => __progressionPdfText);
    assert.doesNotMatch(pdfText.join('\n'), /XP Serment|XP Personnage|SERMENT NIV\./i);
    assert.doesNotMatch(pdfText.join('\n'), /palier/i);
    assert.match(pdfText.join(' ').replace(/\s+/g,' '), /Frappe · 15 dégâts.*13 dégâts.*17 dégâts/);
    assert.deepEqual(pdfText.filter(text=>/^\+\d+ \/ niv\.$/.test(text)),['+6 / niv.','+6 / niv.','+2 / niv.']);
    assert.ok(pdfText.includes('Frappe · 15 dégâts  (+1 / niv.)'));
    assert.equal(pdfText.filter(text => /105\s*\/\s*120\s*XP/.test(text)).length, 1);
    assert.ok(fs.statSync(path.join(output, 'Fiche_Alice.pdf')).size > 1000);
    observations.push('Vrai PDF téléchargé avec une seule progression 105/120 XP et aucun niveau ou compteur XP Serment.');

    await login('Admin');
    const openScaling=()=>page.evaluate(()=>openManagePaliers('Duelliste',0));
    const editor=page.locator('#m-palier-list .serm-reference-editor');
    await openScaling();
    await editor.locator('summary').click();
    const end=editor.locator('[data-ref=ranged] input').last();
    const save=editor.getByRole('button',{name:'Enregistrer'});
    await end.fill('14');
    await save.click();
    assert.ok(await editor.isVisible(),'Une pente insuffisante ne doit pas être enregistrée.');
    await end.fill('36');
    await save.click();
    await editor.waitFor({state:'hidden'});
    await openScaling();
    const preview=page.locator('#m-palier-list .serm-level-preview');
    await preview.locator('input').fill('6');
    assert.match(await preview.innerText(),/22 dégâts/);
    assert.deepEqual(await preview.locator('[data-serm-stat]').allTextContents(),['60','80','30','17']);
    assert.deepEqual(await preview.locator('[data-serm-gain]').allTextContents(),['+6 / niv.','+6 / niv.','+2 / niv.','+1 / niv.']);
    assert.deepEqual((await app.read('serments_custom')).value.Duelliste.branches[0].linear.ranged,[8,36]);
    await editor.locator('summary').click();
    await editor.getByRole('button',{name:'Valeurs d’origine'}).click();
    await save.click();
    await editor.waitFor({state:'hidden'});
    assert.equal((await app.read('serments_custom')).value.Duelliste.branches[0].linear,undefined);
    observations.push('Réglage MJ par portée, seuil minimal, persistance et restauration des valeurs natives validés.');
    await page.locator('#team-btn').click();
    await page.locator('#drawer-staff-section [data-drawer-page=joueurs]').click();
    const aliceCard = page.locator('#pr-p_alice');
    await aliceCard.waitFor();
    assert.equal(await aliceCard.getByRole('button',{name:'Progression',exact:true}).count(),0);
    assert.equal(await page.locator('#m-prog, #mcs-sel, #m-changebranch, #shero-admin-btns').count(),0);

    // Time advances only for the reward guard. Exercise real arbitration,
    // database writes and a refused Discord delivery, with no external I/O.
    const id=n=>String(830000000000000000n+BigInt(n));
    const playerId='p_alice',discordId=id(2),channelId=id(3);
    Object.assign(app.env,{DISCORD_GUILD_ID:id(1),DISCORD_BOT_TOKEN:'test',NP_MJ_OPENAI_API_KEY:'test'});
    const store=app.panel.require('./_shared/mj-store').createStore({
      readBatch:async()=>({messages:[]}),
      sendApproved:async m=>{
        if(m.id===id(60)) throw Object.assign(new Error('Refus Discord'),{definitelyNotSent:true});
        return {id:String(BigInt(m.id)+1n)};
      }
    });
    await store.dossiers.manage({action:'dossier_link',playerId,discordId},'admin');
    await store.dossiers.manage({action:'dossier_watch',channelId,enabled:true,cursor:id(5),channelName:'quai'},'admin');
    await store.setAutonomy(true);
    async function turn(n,text) {
      await app.database.exec("UPDATE np_mj_channels SET next_poll=now(); UPDATE np_mj_reward_claims SET claimed_at=now()-interval '16 minutes'");
      const claim=await store.dossiers.claimChannel();
      await store.dossiers.ingest(claim,{cursor:id(n),messages:[{messageId:id(n),text,playerId,discordId,createdAt:new Date().toISOString()}]});
      await app.database.exec("UPDATE np_mj_dossiers SET scene_due=now()-interval '1 second' WHERE scene_due IS NOT NULL; UPDATE np_mj_channels SET last_sync=now(),error=NULL");
      await store.syncScenes();
      return store.get(id(n));
    }
    const turns=['J’ouvre et fouille le coffre de la réserve.', 'J’ouvre et fouille le coffre de l’armurerie.',
      'J’ouvre et fouille le coffre.', 'Je cueille les plantes médicinales en forêt.', 'J’ouvre et fouille la caisse de provisions.'];
    for(const [i,text] of turns.entries()) {
      const row=await turn((i+1)*10,text);
      assert.equal(row.status,'sent',row.error||text);
      if(i<4)assertUnified(await storedAlice(),{level:4,xp:[110,114,117,118][i],xpMax:120});
    }
    const gained=await storedAlice();
    assertUnified(gained,{level:5,xp:0,xpMax:150});
    assert.equal(gained.inventory.find(i=>i.id==='gemme-blanche').qty,3);
    assert.equal(gained.branch,migrated.branch);
    assert.equal((await turn(60,'Je ramasse du bois mort.')).status,'ready');
    assert.deepEqual(await storedAlice(),gained,'Aucun gain si Discord refuse le message.');
    await page.reload({waitUntil:'load'});
    await ready('Admin');
    await assertTechnique(5,16,20);
    await login('Alice');
    await openProfile();
    assertUnified(await alice(),{level:5,xp:0,xpMax:150});
    assert.equal(await page.locator('#sxp-b, #p-sniv').count(),0);
    await page.setViewportSize({width:390,height:844});
    await page.screenshot({path:path.join(output,'fiche-progression-mobile.png'),fullPage:true,animations:'disabled'});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
    observations.push('XP attribuée par NP, niveau 5, branche et gemmes conservées. Aucun gain après un refus de Discord. Fiche relue sur mobile.');

    await page.setViewportSize({ width: 1440, height: 1000 });
    await login('Admin');
    const importResponse = saveResponse();
    page.once('dialog', dialog => dialog.accept());
    await page.evaluate(() => {
      const players = JSON.parse(JSON.stringify(gp()));
      const player = players.find(item => item.id === 'p_alice');
      Object.assign(player, {
        classe: 'Duelliste', level: 1, xp: 0, xpMax: 30,
        sLevel: 3, sXp: 15, sXpMax: 30,
        pvMax: 30, pvCur: 25, epMax: 50, epCur: 40, emMax: 20, emCur: 10
      });
      delete player.progressionVersion;
      const definition = Object.assign({}, getAllSD().Duelliste, { pvN: 11, epN: 9, emN: 7 });
      const data = { version: 2, players, serments_custom: { Duelliste: definition } };
      importDB({ files: [new File([JSON.stringify(data)], 'ancienne-progression.json', { type: 'application/json' })], value: '' });
    });
    assert.equal((await importResponse).status(), 200);
    await waitProgression(3, 45);
    const imported = await storedAlice();
    assertUnified(imported, { level: 3, xp: 45, xpMax: 90 });
    assert.deepEqual([imported.pvMax, imported.epMax, imported.emMax], [52, 68, 34]);
    assert.deepEqual([imported.pvCur, imported.epCur, imported.emCur], [47, 58, 24]);
    assert.equal((await app.read('serments_custom')).value.Duelliste.pvN, 11);
    await page.reload({ waitUntil: 'load' });
    await ready('Admin');
    assertUnified(await alice(), { level: 3, xp: 45, xpMax: 90 });
    assert.deepEqual([(await alice()).pvMax, (await alice()).epMax, (await alice()).emMax], [52, 68, 34]);
    observations.push('Import d’un ancien export : définition personnalisée chargée avant migration, progression 3 à 45/90 XP et gains PV/EP/EM personnalisés appliqués exactement une fois.');

    assert.deepEqual(errors, []);
    assert.deepEqual(app.errors, []);
    fs.writeFileSync(path.join(output, 'results.json'), JSON.stringify({ observations, requests: app.requests, errors }, null, 2));
    console.log(observations.map(observation => 'OK ' + observation).join('\n'));
  } catch (error) {
    if (page) {
      await page.screenshot({ path: path.join(output, 'failure.png'), fullPage: true, animations: 'disabled' }).catch(() => {});
      console.error('Browser state:', await page.evaluate(() => ({ user: window.CU, player: typeof gpid === 'function' && gpid('p_alice'), notices: window.__progressionNotices })).catch(() => ({})));
    }
    throw error;
  } finally {
    if (browser) await browser.close();
    await app.close();
  }
})().catch(error => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
