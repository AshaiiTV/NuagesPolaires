'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');
const { createLocalApp } = require('./helpers/local-app');

const preview = {
  players:[{playerId:'elise',name:'Élise',blocked:['gel']},{playerId:'nils',name:'Nils',blocked:[]}],
  statuses:[{id:'blesse',label:'Blessé'},{id:'peur',label:'Peur'},{id:'gel',label:'Gel'}],
  effects:[{playerId:'elise',id:'blesse',active:true},{playerId:'nils',id:'peur',active:false}]
};

async function checkEffects(page, requests, draft) {
  const dialog = page.getByRole('dialog');
  const back = dialog.getByRole('button', {name:'Retour'});
  const publish = dialog.getByRole('button', {name:'Valider et envoyer sur Discord'});
  const open = page.getByRole('button', {name:'Vérifier l’envoi'});
  const editor = page.getByLabel('Réponse du MJ');
  const text = 'Élise se blesse à la main. Nils reprend son calme.';
  await editor.fill(text);
  await open.click();
  await dialog.getByRole('alert').filter({hasText:'Aperçu indisponible.'}).waitFor();
  assert(await publish.isDisabled());
  await back.click();
  assert.equal(await editor.inputValue(), text);
  await open.click();
  const checkboxes = dialog.getByRole('checkbox');
  await checkboxes.first().waitFor();
  assert.equal(await checkboxes.count(), 2);
  assert.equal(await dialog.getByRole('checkbox',{name:/Nils.*Lever.*Peur/}).isChecked(), true);
  const last = requests.filter(r => r.action === 'preview_effects').at(-1);
  assert.deepEqual(last,{action:'preview_effects',id:draft.id,revision:draft.revision,text});
  await capture(page, 'confirmation', 'mj');
  await dialog.getByText('Ajouter ou modifier un effet').click();
  const actor = dialog.getByRole('combobox', {name:'Personnage',exact:true});
  const status = dialog.getByRole('combobox', {name:'Statut',exact:true});
  assert.equal(await actor.inputValue(), 'elise');
  assert.equal(await status.locator('option[value=gel]').evaluate(option => option.disabled), true);
  await dialog.getByRole('checkbox', {name:/Nils/}).uncheck();
  await actor.selectOption('nils');
  assert.equal(await status.locator('option[value=gel]').evaluate(option => option.disabled), false);
  await status.selectOption('gel');
  await dialog.getByRole('button', {name:'Lever',exact:true}).click();
  await dialog.getByRole('checkbox',{name:/Nils.*Lever.*Gel/}).waitFor();
  await actor.selectOption('elise');
  await status.selectOption('blesse');
  await dialog.getByRole('button', {name:'Lever',exact:true}).click();
  await dialog.getByRole('checkbox', {name:/Élise.*Lever.*Blessé/}).waitFor();
  await status.selectOption('blesse');
  await dialog.getByRole('button', {name:'Poser',exact:true}).click();
  assert.equal(await checkboxes.count(), 3);
  await capture(page,'effets','mj');
  if (page.viewportSize().width < 760) {
    const normal = page.viewportSize();
    await page.setViewportSize({width:320,height:680});
    assert(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    await publish.scrollIntoViewIfNeeded();
    assert(await publish.evaluate(el => el.getBoundingClientRect().bottom <= innerHeight));
    await page.setViewportSize(normal);
    for (const box of await checkboxes.all()) await box.uncheck();
    await dialog.getByText('Aucun changement prévu').waitFor();
    return [];
  }
  return [preview.effects[0],{playerId:'nils',id:'gel',active:false}];
}

async function capture(page, name, account) {
  const boxes = page.locator('#panel-mj, .mj-main, .mj-context, .mj-sources[open] ul, .mj-item, .mj-confirm[open]');
  assert(await boxes.evaluateAll(nodes => nodes.every(el => el.scrollWidth <= el.clientWidth + 1)), name);
  if (account !== 'mj' || !process.env.MJ_SCREENSHOT_DIR) return;
  const suffix = page.viewportSize().width < 760 ? '-mobile' : '';
  await page.screenshot({path:path.join(process.env.MJ_SCREENSHOT_DIR, 'panel-mj-' + name + suffix + '.png'), animations:'disabled'});
}

async function checkDiscussion(page, draft, account) {
  const selected = page.locator('.mj-item[aria-pressed=true]');
  assert.equal(await selected.locator('.mj-group').innerText(), 'Élise et Nils');
  await page.getByRole('button', {name:/#le-refuge.*Iris et Soren.*En suspens/}).waitFor();
  const main = page.locator('.mj-main');
  await main.getByText('Élise et Nils', {exact:true}).waitFor();
  const messages = page.locator('.mj-sources[data-kind=message]');
  await messages.getByText('Messages du RP (4)').waitFor();
  const turns = messages.getByRole('listitem');
  assert.equal(await turns.count(), 3);
  assert.equal(await turns.first().locator('strong').innerText(), 'Élise · 2 messages');
  await turns.first().getByText('La porte se trouve à portée.').waitFor();
  for (const source of draft.sources.filter(s => s.kind === 'message')) {
    const url = 'https://discord.com/channels/' + [draft.guildId, draft.channelId, source.id].join('/');
    assert.equal(await messages.locator('a[href="' + url + '"]').count(), 1);
  }
  assert.equal(await messages.locator('.mj-reply').count(), 1);
  const reply = turns.nth(1).getByRole('button', {name:'En réponse à Élise'});
  await reply.waitFor();
  await capture(page, 'groupes', account);
  if (page.viewportSize().width < 760) {
    await messages.scrollIntoViewIfNeeded();
    await capture(page, 'echanges', account);
    await reply.tap();
  } else await reply.click();
  assert(await turns.first().getByText('Nils, tu entends ça ?').evaluate(el => el.parentElement === document.activeElement));
}

async function checkWaiting(page, requests, waiting, account) {
  await page.getByRole('button',{name:/À traiter/}).click();
  const main = page.locator('.mj-main');
  await main.getByText('En suspens', {exact:true}).waitFor();
  await main.getByText('Conseil du MJ').waitFor();
  await main.getByText(waiting.error, {exact:true}).waitFor();
  assert.equal(await main.locator('.mj-warning, textarea, .mj-rewrite, .mj-preview').count(), 0);
  assert.deepEqual(await main.getByRole('button').allTextContents(), ['Archiver']);
  await main.scrollIntoViewIfNeeded();
  await capture(page, 'suspens', account);
  await main.getByRole('button', {name:'Archiver'}).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByText('Iris et Soren', {exact:true}).waitFor();
  await dialog.getByRole('button', {name:'Confirmer l’archivage'}).click();
  await page.getByText('Scène archivée dans l’historique.').waitFor();
  assert.deepEqual(requests.filter(r => r.id === waiting.id && r.action !== 'get'),
    [{action:'archive', id:waiting.id, revision:1}]);
}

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
    const localOnly = route => route.request().url().startsWith(app.origin + '/') ? route.continue() : route.abort();
    await sample.route('**/*', localOnly);
    await sample.goto(app.origin + '/#panel-mj');
    await sample.getByText('Terminer la configuration').click();
    await sample.getByText('GPT-6 Luna · Analyse et mémoire des personnages').waitFor();
    await sample.getByText('GPT-6.1 Terra · Narration et variantes du Veilleur').waitFor();
    await sample.getByText('DISCORD_PUBLIC_KEY').waitFor();
    await sample.getByRole('button',{name:'Essayer une scène'}).click();
    const sampleText = sample.getByLabel('Réponse du MJ');
    assert.match(await sampleText.inputValue(), /deux tasses se cognent bord à bord/);
    assert.equal(await sample.locator('.mj-group, .mj-reply, .mj-fragments').count(), 0);
    assert.equal(await sample.locator('.mj-sources[data-kind=message] li').count(), 2);
    await sampleText.fill('a'.repeat(2001));
    const trialPreview = sample.getByRole('button',{name:'Aperçu de l’essai'});
    assert(await trialPreview.isDisabled());
    await sampleText.fill('La lanterne s’éteint.');
    await sampleText.press('Control+s');
    await sample.getByText('Texte conservé pour cet essai.').waitFor();
    await trialPreview.click();
    await sample.getByRole('dialog').getByText('La lanterne s’éteint.').waitFor();
    assert.equal(await sample.locator('.mj-confirm .mj-group').count(), 0);
    await sample.getByRole('button',{name:'Simuler l’envoi'}).click();
    await sample.getByText('Envoi simulé').waitFor();
    await sample.getByRole('button',{name:'Quitter l’essai'}).click();
    await sample.getByRole('button',{name:'Essayer une scène'}).waitFor();
    assert(app.requests.filter(r => r.name === 'mj-panel').every(r => r.action === 'list'));
    assert.equal(await sample.evaluate(()=>document.documentElement.scrollWidth > innerWidth),false);
    await trial.close();
    for (const [account, width] of [['mj', 1440], ['mj', 390], ['admin', 390], ['alice', 390], ['designer', 1440]]) {
      const ctx = await browser.newContext({viewport:{width, height:width === 390 ? 844 : 920}, reducedMotion:'reduce', hasTouch:width === 390});
      if (account !== 'mj') await ctx.addCookies([{name:'np_session', value:(await app.cookie(account)).slice('np_session='.length), url:app.origin, httpOnly:true}]);
      const page = await ctx.newPage();
      page.setDefaultTimeout(12000);
      const errors = [];
      page.on('pageerror', err => errors.push(err.message));
      await page.route('**/*', localOnly);
      let draft = {
        id:'1410000000000000000', channelName:'le-refuge', channelId:'810000000000000010', status:'ready', revision:1,
        guildId:'810000000000000011', group:['Élise','Nils'], hasLinkedActors:account === 'mj',
        text:'La porte grince.', createdAt:'2026-11-30T12:00:00Z', instruction:'Décris le seuil.',
        sources:[{kind:'message', id:'810000000000000021', turn:1, label:'Élise', excerpt:'Je pousse la porte.', reason:'La porte se trouve à portée.'},
          {kind:'message', id:'810000000000000022', turn:1, label:'Élise', excerpt:'Nils, tu entends ça ?'},
          {kind:'message', id:'810000000000000023', turn:2, replyTo:'810000000000000022', label:'Nils', excerpt:'Oui. Des pas, derrière nous.'},
          {kind:'message', id:'810000000000000024', turn:3, replyTo:'6', label:'Élise', excerpt:'Je retiens mon souffle.'},
          {kind:'character', id:'6', label:'Élise', excerpt:'Classe Mizu'}]
      };
      const waiting = {...draft, id:'1410000000000000009', status:'waiting', group:['Iris','Soren'],
        text:'', instruction:'Que se passe-t-il devant le feu ?', sources:[],
        error:'Laisse Soren répondre à la question d’Iris avant de poursuivre la scène.'};
      const newer = {...draft, id:'1410000000000000010', channelName:'le-lac', status:'ready', outdated:true};
      const failed = {...draft, id:'1410000000000000011', channelName:'le-port', status:'failed',
        group:account === 'admin' ? ['<b>Iris</b>', 'Soren'.repeat(9)] : [],
        text:'', sources:[], error:'Préparation interrompue.'};
      const others = account === 'mj' ? [waiting, newer, failed] : [waiting, failed];
      const requests = [];
      const config = {ai:true, discord:true};
      let conflict = false;
      let releasePreview;
      await page.route('**/.netlify/functions/mj-panel', async route => {
        const params = route.request().postDataJSON();
        requests.push(params);
        let result;
        if (params.action === 'list') {
          result = {drafts:width === 1440 ? [waiting, draft, newer, failed] : [draft, ...others], configuration:config};
        } else if (params.action === 'get') {
          result = {draft:[draft, ...others].find(row => row.id === params.id)};
          assert(result.draft);
        }
        else if (params.action === 'archive') {
          const row = others.find(item => item.id === params.id);
          assert.equal(params.revision, row.revision);
          Object.assign(row, {status:'archived', revision:params.revision+1, outdated:false});
          result = {draft:row};
        }
        else if (params.action === 'register') result = {};
        else if (params.action === 'rewrite') result = {text:'Le vent emporte la flamme.'};
        else if (params.action === 'preview_effects') {
          const n = requests.filter(r => r.action === 'preview_effects').length;
          if (n === 1) await new Promise(resolve => { releasePreview = resolve; });
          if (n === 2) return route.fulfill({status:409,json:{ok:false,error:'Aperçu indisponible.'}});
          result = preview;
        }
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
        await page.getByRole('button', {name:'Se connecter à l’espace joueur',exact:true}).click();
        await page.locator('#login-id').fill('Maitre');
        await page.locator('#login-pass').fill('Maitre-audit-123!');
        await page.locator('#login-submit').click();
      }
      await page.waitForFunction(() => window.CU && document.querySelector('#s-app.active'));
      if (account === 'admin') {
        await page.locator('#team-btn').click();
        await page.locator('#drawer-staff-section').getByRole('button', {name:'Suivi NP'}).click();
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
        await checkDiscussion(page, draft, account);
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
        await dialog.getByText('Élise et Nils', {exact:true}).waitFor();
        assert.equal(await dialog.locator('.mj-preview').innerText(), 'Une silhouette apparaît derrière la porte.');
        if (draft.hasLinkedActors) {
          await dialog.getByText('Vérification des effets sur les fiches…').waitFor();
          assert(await dialog.getByRole('button', {name:'Valider et envoyer sur Discord'}).isDisabled());
          assert(await dialog.getByRole('button', {name:'Retour'}).isEnabled());
        } else assert.equal(await dialog.locator('.mj-effects').count(),0);
        await page.keyboard.press('Escape');
        await dialog.waitFor({state:'hidden'});
        assert.equal(requests.filter(req => req.action === 'publish').length, 0);
        let expected;
        if (draft.hasLinkedActors) {
          releasePreview();
          expected = await checkEffects(page, requests, draft);
        } else await page.getByRole('button', {name:'Vérifier l’envoi'}).click();
        const finalText = await editor.inputValue();
        await dialog.getByRole('button', {name:'Valider et envoyer sur Discord'}).click();
        await page.getByText('Réponse envoyée dans #le-refuge.').waitFor();
        assert.equal(requests.filter(req => req.action === 'publish').length, 1);
        const published = requests.find(req => req.action === 'publish');
        assert.deepEqual(published.effects, expected);
        assert.deepEqual(Object.keys(published).sort(), [...(expected ? ['effects'] : []),'action','id','revision','text'].sort());
        assert.equal(draft.text, finalText);
        assert.equal(await page.locator('#mj-response').count(), 0);
        await checkWaiting(page, requests, waiting, account);
        await page.getByRole('button',{name:/À traiter/}).click();
        if (account === 'mj') {
          await page.getByText('Une autre réponse a été envoyée', {exact:false}).waitFor();
          assert.equal(await page.getByRole('button',{name:'Vérifier l’envoi'}).count(),0);
          await page.getByRole('button',{name:'Archiver',exact:true}).click();
          await page.getByRole('button',{name:'Confirmer l’archivage'}).click();
          await page.getByText('Scène archivée dans l’historique.').waitFor();
          assert.equal(requests.filter(req => req.action === 'publish').length,1);
          await page.getByRole('button',{name:/À traiter/}).click();
        }
        await page.locator('.mj-main .mj-warning').filter({hasText:failed.error}).waitFor();
        await page.getByRole('button', {name:'Relancer la préparation'}).waitFor();
        assert.equal(requests.filter(r => r.action === 'preview_effects').length, account === 'mj' ? 3 : 0);
        if (account === 'admin') {
          const names = page.locator('.mj-main .mj-group');
          assert((await names.innerText()).includes(failed.group.join(' et ')));
          assert.equal(await names.locator('a, b').count(), 0);
          await capture(page, 'noms longs', account);
        } else assert.equal(await page.locator('.mj-detail .mj-group').count(), 0);
        assert.equal(await page.locator('#panel-mj').evaluate(el => el.scrollWidth > el.clientWidth + 1), false);
        const cleared = await page.evaluate(async text => {
          await logout();
          return !document.querySelector('#p-mj-panel')?.textContent && !document.body.textContent.includes(text);
        }, finalText);
        assert.equal(cleared, true);
      }
      assert.deepEqual(errors, []);
      await ctx.close();
      console.log('Suivi NP vérifié pour', account, 'à', width, 'px');
    }
  } finally {
    if (browser) await browser.close();
    await app.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
