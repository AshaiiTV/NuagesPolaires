'use strict';

// Two real, isolated browser sessions and local PostgreSQL. Only the Discord
// and model boundaries are simulated. No database write between the two views.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');
const { createLocalApp } = require('./helpers/local-app');

async function main() {
  const guildId = '820000000000000001', channelId = '820000000000000002', discordId = '820000000000000003';
  const pledge = 'Mérén promet son aide à Alice.';
  const id = '820000000000000100', wound = 'La dalle cède. Alice est blessée à la jambe. Alice perd 3 PV. Alice ramasse une Lanterne. Alice gagne 5 XP. '+pledge;
  const deliveries = [], errors = [];
  const app = await createLocalApp({fetchImpl: async (target, options) => {
    const url = new URL(target);
    if (url.origin === app.origin && url.pathname.endsWith('/mj-generate-background')) return new Response(null, {status:202});
    if (url.hostname === 'api.openai.com') {
      const task = JSON.parse(options.body).text.format.name;
      assert.doesNotMatch(options.body,/relique factice/);
      const data = {
        analyse_mj: {decision:'intervenir', appuis:[{ref:'S1', fait:'Alice pose le pied sur la dalle.'}], observations:[], conflits:[]},
        consequences_mj: {consequences:[{sujet:'Sol',fait:'La dalle cède.',citation:'La dalle cède.',important:true}],
          changements_pnj:[{pnj:'N1',nom:'',cible:'P1',type:'promise',fait:pledge,citation:pledge,valeur:'',important:false}]},
        brouillon_mj: {texte:'La dalle cède.'}, souvenirs_mj: {souvenirs:[]}
      }[task];
      return Response.json({status:'completed',output:[{
        type:'message',role:'assistant',content:[{type:'output_text',text:JSON.stringify(data)}]
      }]});
    }
    if (url.hostname === 'discord.com') {
      if (url.pathname.endsWith('/channels/' + channelId)) return Response.json({id:channelId, guild_id:guildId});
      if (url.pathname.endsWith('/messages')) {
        if (options.method === 'POST') {
          deliveries.push(JSON.parse(options.body).content);
          return Response.json({id:'820000000000000120',channel_id:channelId});
        }
        return Response.json([{id:'820000000000000090',type:0,channel_id:channelId,author:{id:discordId},
          member:{nick:'Alice'},content:'Mérén, regarde ! Je pose le pied sur la dalle. (( Pause ))'}]);
      }
    }
    throw new Error('Requête imprévue dans la simulation.');
  }});
  let browser;
  try {
    Object.assign(app.env, {DISCORD_GUILD_ID:guildId, DISCORD_BOT_TOKEN:'test', NP_MJ_OPENAI_API_KEY:'test',
      DISCORD_APPLICATION_ID:'820000000000000009', DISCORD_PUBLIC_KEY:'a'.repeat(64)});
    const store = app.panel.require('./_shared/mj-store');
    app.players.find(p => p.id==='p_alice').inventory = [{id:'baume', name:'Baume', category:'Consommable', qty:2}];
    await app.seed('players', app.players);
    await store.dossiers.manage({action:'dossier_link', playerId:'p_alice', discordId}, 'admin');
    const npcs=()=>store.npcs({action:'npcs'});
    await store.npcs({action:'npc_save',confirmed:true,npc:{name:'Mérén',placeKey:'caserne',role:'Marchand',
      secret:'Une relique factice.',locked:false,life:'alive',rank:'major',portrait:'merchant',memories:[],relations:[]}});
    await store.enqueue({id,guildId,channelId,channelName:'caserne',requestedBy:'admin',group:'Alice'});
    await store.generate(id);
    const draft = await store.get(id);
    assert.equal(draft.status,'ready',draft.error);
    browser = await chromium.launch();
    async function open(who, width, location) {
      const context = await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});
      await context.addCookies([{name:'np_session',value:(await app.cookie(who)).split('=')[1],url:app.origin,httpOnly:true}]);
      const page = await context.newPage();
      page.setDefaultTimeout(20000);
      page.on('pageerror', err => errors.push(err.message));
      await page.route('**/*', route => route.request().url().startsWith(app.origin + '/') ? route.continue() : route.abort());
      await page.goto(app.origin + location);
      return page;
    }
    const player = await open('alice',390,'/#fiche');
    await player.locator('#p-statuts-content').getByText('Aucun statut actif.').waitFor();
    await player.locator('.np-sheet-nav [aria-controls=np-sheet-inventory]').click();
    const inventory = player.locator('#p-inv-statuts');
    await inventory.getByText('Aucun statut actif.').waitFor();
    await player.locator('#p-inv-c').getByText('Baume',{exact:true}).waitFor();
    const controls = player.locator('#p-csel:visible, #p-cnote:visible, button[onclick="playerConsume()"]:visible, #p-statuts-admin :is(button,input,select):visible');
    assert.equal(await controls.count(), 0);
    const panel = await open('admin',1440,'/?brouillon=' + id + '#panel-mj');
    await panel.getByLabel('Réponse du MJ').fill(wound);
    await panel.getByRole('button',{name:'Vérifier l’envoi'}).click();
    const dialog = panel.getByRole('dialog');
    await dialog.getByRole('button',{name:'Valider et envoyer sur Discord'}).waitFor();
    await dialog.locator('.mj-effect-choices').getByText(/Blessé/).waitFor();
    const world = () => store.world({action:'world',placeKey:'caserne'});
    const send = dialog.getByRole('button',{name:'Valider et envoyer sur Discord'});
    assert.ok(await send.isDisabled());
    await dialog.locator('.mj-fact:not(.mj-npc-fact)').getByLabel('Confirmer',{exact:true}).check();
    assert.ok(await send.isDisabled());
    await dialog.locator('.mj-npc-fact').getByLabel('Confirmer',{exact:true}).check();
    assert.equal((await npcs()).npcs[0].memories.length,0);
    assert.ok(await send.isEnabled());
    assert.equal((await world()).facts.length,0);
    assert.equal(deliveries.length,0);
    assert.deepEqual((await app.read('players')).value.find(p => p.id==='p_alice').statuts,[]);
    const started = Date.now();
    const posted = panel.waitForResponse(r => r.url().endsWith('/mj-panel') && r.request().postDataJSON().action === 'publish');
    await send.click();
    const result = await posted;
    const data = await result.json();
    assert.equal(data.draft?.status,'sent', data.error);
    assert.deepEqual(deliveries,[wound]);
    const confirmed = await world();
    assert.equal(confirmed.facts.length,1);
    assert.equal(confirmed.facts[0].text,'La dalle cède.');
    assert.equal(confirmed.facts[0].messageId,data.draft.messageId);
    const cast=await npcs();
    assert.equal(cast.npcs[0].memories[0].text,pledge);
    assert.equal(cast.npcs[0].memories[0].kind,'promise');
    assert.equal(cast.events[0].messageId,data.draft.messageId);
    await panel.getByRole('button',{name:'Registre des PNJ',exact:true}).click();
    const book=panel.locator('.mj-npcs[open]');
    await book.getByRole('button',{name:/^Souvenirs/}).click();
    await book.getByText(pledge,{exact:true}).first().waitFor();
    await book.getByRole('button',{name:'Fermer le registre des PNJ'}).click();
    await panel.getByRole('button',{name:'Mémoire du monde',exact:true}).click();
    const register = panel.locator('.mj-world[open]');
    await register.getByRole('button',{name:/^Caserne/}).click();
    await register.getByRole('heading',{name:'Sol',exact:true}).waitFor();
    await register.getByRole('button',{name:'Fermer la mémoire du monde'}).click();
    assert.equal(await player.locator('.mj-world,.mj-open-world,.mj-npcs,.mj-open-npcs').count(),0);
    await inventory.getByText('Blessé',{exact:true}).waitFor();
    await player.locator('#p-inv-c').getByText('Lanterne',{exact:true}).waitFor();
    assert.equal(await controls.count(), 0);
    if (process.env.MJ_SCREENSHOT_DIR) {
      await inventory.evaluate(element => element.scrollIntoView({block:'center',behavior:'instant'}));
      await player.screenshot({path:path.join(process.env.MJ_SCREENSHOT_DIR,'mj-inventaire-direct.png'),animations:'disabled'});
    }
    await player.locator('.np-sheet-nav [aria-controls=np-sheet-resources]').click();
    await player.locator('#p-statuts-content').getByText('Blessé',{exact:true}).waitFor();
    assert.match(await player.locator('#pv-v').textContent(),/27\s*\/\s*30/);
    assert.match(await player.locator('#xp-v').textContent(),/^5\s*\//);
    const elapsed = Date.now() - started;
    assert(elapsed < 60000);
    assert.equal(await controls.count(), 0);
    const snapshot = await app.read('players');
    const blocked = await app.call('db', {action:'consume_own_item',itemId:'baume',expectedVersion:snapshot.version}, await app.cookie('alice'));
    assert.equal(blocked.status,403);
    const alice = (await app.read('players')).value.find(p => p.id==='p_alice');
    assert.equal(alice.inventory[0].qty,2);
    assert.equal(alice.inventory[1].name,'Lanterne');
    assert.equal(alice.xp,5);
    assert.equal(alice.pvCur,27);
    assert.equal(alice.statuts[0].id,'blesse');
    assert.deepEqual(app.errors,[]);
    assert.deepEqual(errors,[]);
    console.log('Validation MJ → fiche et inventaire ouverts, deux sessions, ' + elapsed + ' ms.');
  } finally {
    await browser?.close();
    await app.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
