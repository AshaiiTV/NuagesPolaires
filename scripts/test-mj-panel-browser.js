'use strict';

const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { createLocalApp } = require('./helpers/local-app');

(async () => {
  const app = await createLocalApp();
  let browser;
  try {
    browser = await chromium.launch();
    // The sample must stay usable while both integrations are missing. Exercise
    // the real list handler here so no mock can accidentally swallow a send.
    const trial = await browser.newContext({viewport:{width:320,height:820},reducedMotion:'reduce'});
    await trial.addCookies([{name:'np_session', value:(await app.cookie('admin')).slice('np_session='.length), url:app.origin, httpOnly:true}]);
    const sample = await trial.newPage();
    sample.setDefaultTimeout(12000);
    await sample.route('https://**/*', route => route.abort());
    await sample.goto(app.origin + '/#panel-mj');
    await sample.getByText('Terminer la configuration').click();
    await sample.getByText('GPT-6 Luna · Analyse et mémoire des personnages').waitFor();
    await sample.getByText('GPT-6.1 Terra · Narration et variantes du Veilleur').waitFor();
    await sample.getByText('DISCORD_PUBLIC_KEY').waitFor();
    await sample.getByRole('button',{name:'Essayer une scène'}).click();
    const sampleText = sample.getByLabel('Réponse du MJ');
    assert.match(await sampleText.inputValue(), /deux tasses se cognent bord à bord/);
    await sampleText.fill('a'.repeat(2001));
    const preview = sample.getByRole('button',{name:'Aperçu de l’essai'});
    assert(await preview.isDisabled());
    await sampleText.fill('La lanterne s’éteint.');
    await sampleText.press('Control+s');
    await sample.getByText('Texte conservé pour cet essai.').waitFor();
    await preview.click();
    await sample.getByRole('dialog').getByText('La lanterne s’éteint.').waitFor();
    await sample.getByRole('button',{name:'Simuler l’envoi'}).click();
    await sample.getByText('Envoi simulé').waitFor();
    await sample.getByRole('button',{name:'Quitter l’essai'}).click();
    await sample.getByRole('button',{name:'Essayer une scène'}).waitFor();
    assert(app.requests.filter(r => r.name === 'mj-panel').every(r => r.action === 'list'));
    assert.equal(await sample.evaluate(()=>document.documentElement.scrollWidth > innerWidth),false);
    await trial.close();
    for (const [account, width] of [['mj', 1440], ['admin', 390], ['alice', 390], ['designer', 1440]]) {
      const ctx = await browser.newContext({viewport:{width, height:920}, reducedMotion:'reduce'});
      if (account !== 'mj') await ctx.addCookies([{name:'np_session', value:(await app.cookie(account)).slice('np_session='.length), url:app.origin, httpOnly:true}]);
      const page = await ctx.newPage();
      page.setDefaultTimeout(12000);
      const errors = [];
      page.on('pageerror', err => errors.push(err.message));
      await page.route('https://**/*', route => route.abort());
      let draft = {
        id:'1410000000000000000', channelName:'le-refuge', channelId:'42', status:'ready', revision:1,
        text:'La porte grince.', createdAt:'2026-11-30T12:00:00Z', instruction:'Décris le seuil.',
        sources:[{kind:'message', id:'4', label:'Élise', excerpt:'Je pousse la porte.', reason:'La porte se trouve à portée.'},
          {kind:'character', id:'6', label:'Élise', excerpt:'Classe Mizu'}]
      };
      const requests = [];
      const config = {ai:true, discord:true};
      let conflict = false;
      await page.route('**/.netlify/functions/mj-panel', async route => {
        const params = route.request().postDataJSON();
        requests.push(params);
        let result;
        if (params.action === 'list') {
          const newer = {...draft, id:'1410000000000000010', channelName:'le-lac', status:'ready', outdated:true};
          result = {drafts:account === 'mj' ? [newer, draft] : [draft], configuration:config};
        } else if (params.action === 'get') {
          if (params.id === draft.id) result = {draft};
          else {
            assert.equal(params.id, '1410000000000000010');
            result = {draft:{...draft, id:params.id, channelName:'le-lac', status:'ready', outdated:true}};
          }
        }
        else if (params.action === 'archive') {
          assert.equal(params.id, '1410000000000000010');
          result = {draft:{...draft, id:params.id, channelName:'le-lac', status:'archived', revision:params.revision+1}};
        }
        else if (params.action === 'register') result = {};
        else if (params.action === 'rewrite') result = {text:'Le vent emporte la flamme.'};
        else {
          assert(['save','publish'].includes(params.action));
          if (conflict) {
            conflict = false;
            return route.fulfill({status:409, json:{ok:false, error:'Brouillon modifié.'}});
          }
          assert.equal(params.revision, draft.revision);
          draft = {...draft, text:params.text, revision:draft.revision + 1, status:params.action === 'publish' ? 'sent' : 'ready'};
          result = {draft};
        }
        await route.fulfill({json:{ok:true, ...result}});
      });
      await page.goto(account === 'admin' ? app.origin : app.origin + '/?brouillon=1410000000000000000#panel-mj');
      if (account === 'mj') {
        await page.getByRole('button', {name:'Espace joueur'}).click();
        await page.locator('#login-id').fill('Maitre');
        await page.locator('#login-pass').fill('Maitre-audit-123!');
        await page.locator('button[onclick="loginUnified()"]').click();
      }
      await page.waitForFunction(() => window.CU && document.querySelector('#s-app.active'));
      if (account === 'admin') {
        await page.locator('#burger-btn').click();
        await page.locator('#drawer-staff-section').getByRole('button', {name:'Panel MJ'}).click();
      }
      if (account === 'alice' || account === 'designer') {
        await page.evaluate(() => switchTab('panel-mj', null));
        assert.equal(await page.locator('#panel-mj:visible').count(), 0);
        assert.equal(requests.length, 0);
      } else {
        const editor = page.getByLabel('Réponse du MJ');
        await editor.waitFor();
        assert.equal(requests.find(r=>r.action==='get').id, draft.id, 'Le lien Discord doit ouvrir la bonne scène.');
        assert.equal(await editor.inputValue(), draft.text);
        await page.getByText('Messages du RP (1)').waitFor();
        await page.getByText('La porte se trouve à portée.').waitFor();
        await page.getByText('Fiches de personnage (1)').click();
        await page.getByText('Classe Mizu').waitFor();
        await editor.fill('Une rafale éteint la bougie.');
        await page.getByRole('button', {name:'Actualiser'}).click();
        assert.equal(await editor.inputValue(), 'Une rafale éteint la bougie.');
        assert(requests.every(req => ['list','get'].includes(req.action)));
        await page.getByText('Proposer une variante avec l’IA').click();
        await page.getByLabel('Consigne de réécriture').fill('Raccourcis le passage.');
        await page.getByRole('button', {name:'Générer une variante'}).click();
        await page.getByText('Le vent emporte la flamme.').waitFor();
        assert.equal(await editor.inputValue(), 'Une rafale éteint la bougie.');
        await page.getByRole('button', {name:'Utiliser cette version'}).click();
        assert.equal(await editor.inputValue(), 'Le vent emporte la flamme.');
        assert.equal(requests.filter(req => ['save','publish'].includes(req.action)).length, 0);
        await editor.fill('Une rafale éteint la bougie.');
        const register = page.getByRole('button', {name:'Enregistrer /mj sur Discord'});
        if (account === 'admin') {
          await page.getByText('Réglages Discord et IA').click();
          await register.click();
          await page.getByText('La commande /mj est enregistrée sur le serveur Discord.').waitFor();
        } else {
          assert.equal(await register.count(), 0);
        }
        if (width === 390) {
          conflict = true;
          await page.getByRole('button', {name:'Enregistrer le brouillon'}).click();
          await page.getByText('Brouillon modifié.').waitFor();
          assert.equal(await editor.inputValue(), 'Une rafale éteint la bougie.');
          assert(await page.getByRole('button', {name:'Vérifier l’envoi'}).isDisabled());
          page.once('dialog', dialog => dialog.accept());
          await page.getByRole('button', {name:'Recharger le brouillon'}).click();
          await page.waitForFunction(() => document.querySelector('#mj-response')?.value === 'La porte grince.');
          await editor.fill('Une rafale éteint la bougie.');
        }
        await page.getByRole('button', {name:'Enregistrer le brouillon'}).click();
        await page.getByText('Brouillon enregistré.').waitFor();
        assert.equal(requests.filter(req => req.action === 'publish').length, 0);
        await editor.fill('Une silhouette apparaît derrière la porte.');
        await page.getByRole('button', {name:'Vérifier l’envoi'}).click();
        const dialog = page.getByRole('dialog');
        await dialog.getByText('Une silhouette apparaît derrière la porte.').waitFor();
        await page.keyboard.press('Escape');
        await dialog.waitFor({state:'hidden'});
        assert.equal(requests.filter(req => req.action === 'publish').length, 0);
        await page.getByRole('button', {name:'Vérifier l’envoi'}).click();
        await dialog.getByRole('button', {name:'Valider et envoyer sur Discord'}).click();
        await page.getByText('Réponse envoyée dans #le-refuge.').waitFor();
        assert.equal(requests.filter(req => req.action === 'publish').length, 1);
        assert.equal(draft.text, 'Une silhouette apparaît derrière la porte.');
        assert.equal(await page.locator('#mj-response').count(), 0);
        if (account === 'mj') {
          await page.getByRole('button',{name:/À traiter/}).click();
          await page.getByText('Une autre réponse a été envoyée', {exact:false}).waitFor();
          assert.equal(await page.getByRole('button',{name:'Vérifier l’envoi'}).count(),0);
          await page.getByRole('button',{name:'Archiver',exact:true}).click();
          await page.getByRole('button',{name:'Confirmer l’archivage'}).click();
          await page.getByText('Scène archivée dans l’historique.').waitFor();
          assert.equal(requests.filter(req => req.action === 'publish').length,1);
        }
        assert.equal(await page.locator('#panel-mj').evaluate(el => el.scrollWidth > el.clientWidth + 1), false);
        const cleared = await page.evaluate(async () => {
          await logout();
          return !document.querySelector('#p-mj-panel')?.textContent && !document.body.textContent.includes('Une silhouette apparaît derrière la porte.');
        });
        assert.equal(cleared, true);
      }
      assert.deepEqual(errors, []);
      await ctx.close();
      console.log('Panel MJ vérifié pour', account, 'à', width, 'px');
    }
  } finally {
    if (browser) await browser.close();
    await app.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
