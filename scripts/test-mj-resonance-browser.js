'use strict';

// Playwright + gestionnaires réels sur PostgreSQL en mémoire. Seul le jugement
// sémantique du modèle est remplacé par des observations de test.
const assert = require('node:assert/strict');
const path = require('node:path');
const { engine } = require('./helpers/ux-browser');
const { createLocalApp } = require('./helpers/local-app');
const guild = '810000000000000001';
const account = '810000000000000002';
const channel = '810000000000000003';
const playerId = 'p_alice';
const button = (view, name) => view.getByRole('button', {name, exact:true});

async function fixture(app) {
  Object.assign(app.env, { DISCORD_GUILD_ID:guild, DISCORD_BOT_TOKEN:'test-local', NP_MJ_OPENAI_API_KEY:'test-local',
    DISCORD_PUBLIC_KEY:'ab'.repeat(32), DISCORD_APPLICATION_ID:account });
  const players = app.players;
  Object.assign(players.find(p => p.id === playerId), {
    classe:'Duelliste', level:10, xp:72, xpMax:300, branch:'Taille Double',
    avatar:'assets/images/portail/aurore-mobile.webp'
  });
  players.find(p => p.id === 'p_bob').classe = 'Sauvageon';
  await app.seed('players', players);
  const admin = await app.cookie('admin');
  for (const params of [{action:'dossier_link', discordId:account}, {action:'dossier_watch', channelId:channel, enabled:true}]) {
    const result = await app.call('mj-panel', {playerId, ...params}, admin);
    assert.equal(result.status, 200, result.data.error);
  }
  const dossiers = app.panel.require('./_shared/mj-store').dossiers;
  const claim = await dossiers.claimChannel();
  const messages = Array.from({length:20}, (_, i) => ({
    messageId:String(BigInt(channel) + BigInt(i+1)), playerId, discordId:account,
    createdAt:new Date(Date.now() + i * 120000).toISOString(),
    text:i === 19 ? 'Je tiens ma promesse. Je reste sur la rive, même si la dernière barque part sans moi.'
      : i === 18 ? 'Je retiens la grille pour leur laisser le temps de sortir.'
      : i === 17 ? 'Je montre le registre au passeur. <img onerror=alert()>'
      : 'Je retourne au port déposer la ration du voyageur ' + i + '.'
  }));
  await dossiers.ingest(claim, {cursor:messages.at(-1).messageId, messages});
  let index = 0;
  while (index < messages.length) {
    const batch = await dossiers.resonance.claim();
    assert(batch);
    const decisions = batch.messages.filter(m => !m.context).map(m => {
      const i = index++;
      return {
        sourceIds:[m.id], quote:m.text, summary:i === 19 ? 'Elle laisse partir la dernière barque pour tenir sa promesse.'
          : i === 18 ? 'Elle retient la grille pour protéger ses compagnons.' : m.text,
        traits:i === 19 ? ['Honneur','Loyauté','Détermination'] : i % 3 === 0 ? ['Courage','Altruisme','Instinct']
          : i % 2 ? ['Honneur','Ingéniosité','Loyauté'] : ['Détermination','Maîtrise','Honneur'],
        weight:i === 19 ? 4 : 2, founding:i === 19, path:i % 3 ? "Lame d'Honneur" : 'Claymore', style:'B'
      };
    });
    await dossiers.resonance.finish(batch, decisions);
  }
  const result = await dossiers.resonance.get(playerId);
  assert.equal(result.decision?.name, "Lame d'Honneur", JSON.stringify(result.progress));
  await app.panel.require('./_shared/mj-store').syncRecognitions();
}

async function capture(page, view, file) {
  assert.deepEqual(await view.evaluate(el => [el, ...el.querySelectorAll('.mj-dossier-body,.mj-dossier-side,.mj-dossier-main,.mj-res-content,.mj-res-log')]
    .filter(node => node.scrollWidth > node.clientWidth + 1 || node.getBoundingClientRect().right > innerWidth || node.getBoundingClientRect().left < 0)
    .map(node => node.className)), []);
  if (process.env.MJ_SCREENSHOT_DIR) {
    await page.screenshot({path:path.join(process.env.MJ_SCREENSHOT_DIR, 'panel-mj-resonance-' + file + '.png'), animations:'disabled'});
  }
}

async function inspect(page, app, width) {
  page.on('pageerror', err => app.errors.push(err.message));
  page.setDefaultTimeout(9000);
  await page.route('**/*', route => route.request().url().startsWith(app.origin + '/') ? route.continue() : route.abort());
  await page.goto(app.origin + '/#panel-mj');
  await button(page, 'Dossiers des personnages').click();
  const view = page.getByRole('region', {name:'Dossiers des personnages'});
  const picker = view.locator('#mj-dossier-player');
  await picker.selectOption(playerId);
  const resonance = button(view,'Résonance');
  await view.getByText('Duelliste · Basique',{exact:true}).waitFor();
  await resonance.press('Enter');
  await view.getByText('Évolution reconnue',{exact:true}).waitFor();
  await button(view,'Relire l’annonce').waitFor();
  assert.equal(await resonance.getAttribute('aria-pressed'),'true');
  assert.equal(await view.locator('.mj-res-traits .mj-res-meter').count(),10);
  assert.equal(await view.locator('.mj-res-paths .mj-res-meter').count(),3);
  assert.equal(await view.locator('.mj-res-entry img').count(),0);
  await page.evaluate(() => document.fonts.ready);
  await capture(page,view,width);
  await view.getByText('Conditions d’évolution',{exact:true}).click();
  await view.getByText('20 / 20 décisions significatives').waitFor();
  await button(view,'Actualiser la résonance').click();
  await view.locator('.mj-res-content[aria-busy=false]').waitFor();
  await view.getByText('20 / 20 décisions significatives').waitFor();
  const filter = view.getByLabel('Filtrer les décisions');
  await filter.selectOption('founding');
  const row = view.locator('.mj-res-entry');
  assert.equal(await row.count(),1);
  await row.locator('summary').press('Enter');
  const source = row.getByRole('link');
  assert.equal(await source.getAttribute('href'), 'https://discord.com/channels/' + [guild, channel, '810000000000000023'].join('/'));
  await button(row,'Écarter du calcul').scrollIntoViewIfNeeded();
  await capture(page,view,width + '-evidence');
  await button(row,'Écarter du calcul').click();
  await button(row,'Réintégrer au calcul').waitFor();
  assert.equal(await view.getByText('Évolution reconnue',{exact:true}).count(),0);
  assert.equal(await filter.inputValue(),'founding');
  await filter.selectOption('excluded');
  await button(row,'Réintégrer au calcul').click();
  await view.getByText('Évolution reconnue',{exact:true}).waitFor();
  assert.equal(await row.count(),0);
  await picker.selectOption('p_bob');
  await view.locator('.mj-res-alert').filter({hasText:'Compte Discord à lier'}).waitFor();
  await view.getByText('Berserker',{exact:true}).waitFor();
  assert.equal(await view.getByText("Lame d'Honneur",{exact:true}).count(),0);
  assert.equal(await view.locator('.mj-res-entry').count(),0);
  await page.evaluate(() => window.NPThemeEngine.apply('light'));
  await capture(page,view,width + '-empty');
  await picker.selectOption(playerId);
  await view.getByText('Évolution reconnue',{exact:true}).waitFor();
  await capture(page,view,width + '-light');
  if (width === 390) {
    await page.setViewportSize({width:320,height:568});
    await capture(page,view,320);
  }
  await button(view,'Chronologie').press('Enter');
  await button(view,'Ajouter une note').waitFor();
  await page.keyboard.press('Escape');
  await view.waitFor({state:'hidden'});
  assert.equal(await page.evaluate(() => [localStorage, sessionStorage].some(s => JSON.stringify(s).includes('dernière barque'))),false);
  console.log('Résonance MJ vérifiée à ' + width + ' px.');
}

async function review(page, app, width, posts, sheet) {
  const editor = page.getByLabel('Réponse du MJ');
  const original = await editor.inputValue();
  assert.match(original,/Duel Juré/);
  assert.doesNotMatch(original,/dernière barque|Loyauté|score|%/);
  await editor.fill(original + ' ✦');
  await button(page,'Voir le dossier · Alice').click();
  const view = page.getByRole('region',{name:'Dossiers des personnages'});
  await button(view,'Relire l’annonce').click();
  await view.waitFor({state:'hidden'});
  assert.equal(await editor.inputValue(),original + ' ✦');
  const verify = button(page,'Vérifier l’envoi');
  await verify.click();
  const confirmation = page.locator('dialog.mj-confirm[open]');
  const send = button(confirmation,'Valider et envoyer sur Discord');
  await send.waitFor();
  await capture(page,confirmation,width+'-confirmation');
  assert.equal(posts.length,0);
  assert.equal((await app.read('players')).value.find(p=>p.id===playerId).sermentEveille,undefined);
  await button(confirmation,'Retour').click();
  assert.equal(posts.length,0);
  if (!sheet) return;
  await verify.click();
  await send.click();
  await page.getByText(/Réponse envoyée dans/).waitFor();
  assert.equal(posts.length,1);
  assert.equal(posts[0].content,original + ' ✦');
  assert.deepEqual(posts[0].allowed_mentions,{parse:[]});
  await button(page,'Voir le dossier · Alice').click();
  await view.getByText('Évolution acquise',{exact:true}).waitFor();
  assert.equal(await button(view,'Relire l’annonce').count(),0);
  await button(view,'Retour').click();
  await sheet.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  const oath = sheet.locator('#np-sheet-oath');
  await oath.getByText('Duel Juré',{exact:true}).waitFor({timeout:18000});
  assert.match(await oath.innerText(),/Taille Double/);
  assert.doesNotMatch(await oath.innerText(),/Sentence du Duel|dernière barque|Loyauté|Affinités/);
  await capture(sheet,oath,'fiche');
  console.log('Envoi simulé après confirmation et mise à jour de la fiche en lecture seule vérifiés.');
}

(async () => {
  const posts = [];
  const app = await createLocalApp({ fetchImpl:async (url, opts) => {
    const endpoint = 'https://discord.com/api/v10/channels/' + channel;
    if (opts.method==='POST' && String(url)===endpoint + '/messages') {
      posts.push(JSON.parse(opts.body));
      return Response.json({id:'810000000000000999',channel_id:channel});
    }
    assert.equal(opts.method,'GET');
    if (String(url) === endpoint) return Response.json({id:channel,guild_id:guild,type:0,name:'le-phare'});
    if (String(url) === endpoint + '/messages?limit=1') return Response.json([{id:channel,channel_id:channel}]);
    throw new Error('Appel non simulé');
  }});
  let browser;
  try {
    await fixture(app);
    browser = await engine.launch();
    for (const [user,width,height] of [['mj',1440,960],['admin',390,844]]) {
      const ctx = await browser.newContext({viewport:{width,height},reducedMotion:'reduce'});
      await ctx.addCookies([{ name:'np_session', value:(await app.cookie(user)).slice('np_session='.length), url:app.origin, httpOnly:true }]);
      const page = await ctx.newPage();
      await inspect(page,app,width);
      await page.setViewportSize({width,height});
      if (width===1440) {
        await page.goto(app.origin + '/#joueurs');
        // The dossier is now directly reachable, without opening account tools.
        assert.equal(await page.locator('#pr-p_alice .player-manage').getAttribute('aria-expanded'),'false');
        await button(page,'Dossier MJ · Alice').click();
        await button(page,'Résonance').click();
        await button(page,'Relire l’annonce').click();
        await page.locator('#panel-mj.active').waitFor();
        await button(page,'Vérifier l’envoi').waitFor();
      }
      let sheet;
      if (width===390) {
        const reader = await browser.newContext({viewport:{width,height},reducedMotion:'reduce'});
        await reader.addCookies([{ name:'np_session', value:(await app.cookie('alice')).slice('np_session='.length), url:app.origin, httpOnly:true }]);
        sheet = await reader.newPage();
        sheet.on('pageerror', err => app.errors.push(err.message));
        await sheet.route('**/*', route => route.request().url().startsWith(app.origin + '/') ? route.continue() : route.abort());
        await sheet.goto(app.origin + '/#fiche');
        await sheet.locator('[aria-controls="np-sheet-oath"]').click();
        await sheet.locator('#np-sheet-oath').waitFor();
        assert.doesNotMatch(await sheet.locator('#np-sheet-oath').innerText(),/Duel Juré/);
      }
      assert(!app.requests.some(r => ['publish','save','rewrite'].includes(r.action)));
      await review(page,app,width,posts,sheet);
      await ctx.close();
    }
    assert.equal(app.requests.filter(r => r.action==='publish').length,1);
    assert.deepEqual(app.errors, []);
  } finally {
    if (browser) await browser.close();
    await app.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
