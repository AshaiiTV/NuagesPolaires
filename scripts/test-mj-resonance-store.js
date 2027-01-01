'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createLocalApp } = require('./helpers/local-app');
const { createDossierStore } = require('../netlify/functions/_shared/mj-dossiers');

const alice = 'p_alice';
const bob = 'p_bob';
const id = n => String(810000000000000000n + BigInt(n));
const pier = id(101);
const wood = id(102);
const author = id(201);
const other = id(202);
let app;

before(async () => { app = await createLocalApp(); });
after(async () => { await app?.close(); });

async function fixture(guildId) {
  const players = app.players.map(p => ({ ...p, level: 2, classe: 'Duelliste' }));
  const store = createDossierStore({ sql: app.sql, guild: () => guildId, readPlayers: () => players });
  const control = (action, options) => store.manage({ action, playerId: alice, ...options }, 'admin');
  const link = (discordId = author, playerId = alice) => control('dossier_link', { discordId, playerId });
  const watch = (enabled = true, channelId = pier) =>
    control('dossier_watch', { enabled, channelId, channelName: 'Quai', cursor: id(300) });
  const erase = entryId => control('dossier_delete', { entryId, revision: 1 });
  const send = async (texts, channelId = pier) => {
    await app.sql`UPDATE np_mj_channels SET next_poll = CASE WHEN channel_id = ${channelId}
      THEN now() ELSE now() + interval '1 minute' END WHERE guild_id = ${guildId}`;
    const claim = await store.claimChannel();
    const messages = texts.map((value, i) => ({
      text: typeof value === 'string' ? value : value.text, createdAt: new Date().toISOString(),
      playerId: value.playerId || alice, discordId: value.discordId || author,
      messageId: String(BigInt(claim.cursor) + BigInt(i + 1) + (channelId === wood ? 1000n : 0n))
    }));
    return store.ingest(claim, { messages, cursor: messages.at(-1).messageId });
  };
  await link();
  await watch();
  return { store, resonance: store.resonance, link, watch, send, erase, players };
}

function event(claim, fields) {
  const fresh = claim.messages.filter(m => !m.context);
  return {
    sourceIds: fresh.map(m => m.id), quote: fresh[0].text, summary: 'Reste pour tenir sa promesse.',
    traits: ['Honneur', 'Loyauté'], weight: 4, founding: true, style: 'B', path: "Lame d'Honneur", ...fields
  };
}

test('File autonome, preuve multi-message, persistance, attribution, correction et retrait', async () => {
  const { store, resonance, send, erase, players } = await fixture(id(1));
  assert.equal((await resonance.get(alice)).pending, 0);
  assert.equal(await send(['Je reste.', 'Je te l’avais promis.']), 2);
  // Dossier classification can finish before the Resonance worker.
  await store.finishAnalysis(await store.claimAnalysis(), []);
  const pending = await resonance.get(alice);
  assert.equal(pending.pending, 2);
  assert.equal(pending.decision, null);
  const claim = await resonance.claim();
  assert.equal(claim.messages.length, 2);
  assert.deepEqual(claim.player, {name: 'Alice', classe: 'Duelliste'});
  const evidence = event(claim);
  await resonance.finish(claim, [
    evidence, evidence, event(claim, { quote: 'Fausse citation.' }), event(claim, { sourceIds: ['999'] })
  ]);
  await resonance.finish(claim, [evidence]);
  const fresh = await createDossierStore({ sql: app.sql, guild: () => id(1), readPlayers: () => players }).resonance.get(alice);
  assert.equal(fresh.pending, 0);
  assert.equal(fresh.count, 1);
  assert.equal(fresh.events.length, 1);
  const [entry] = fresh.events;
  assert.deepEqual(entry.sourceIds, evidence.sourceIds);
  assert.equal(entry.channelId, pier);
  assert.equal(fresh.latestChannelId, pier);
  assert.equal(entry.sourceUrl, 'https://discord.com/channels/' + id(1) + '/' + pier + '/' + id(301));
  assert.notEqual(fresh.revision, pending.revision);
  assert.ok(fresh.traits.some(t => t.name === 'Honneur' && t.score > 0));
  assert.equal((await resonance.get(bob)).events.length, 0);
  assert.equal((await resonance.get(bob)).linked, false);
  assert.doesNotMatch(JSON.stringify((await app.read('players')).value), /promis|Honneur|Loyauté/);
  const foreign = await fixture(id(2));
  assert.equal((await foreign.resonance.get(alice)).events.length, 0);
  await assert.rejects(foreign.resonance.exclude(alice, entry.id, true), {panelStatus:409});
  await assert.rejects(resonance.exclude(bob, entry.id, true), {panelStatus:409});
  await assert.rejects(resonance.exclude(alice, entry.id, 'false'), {panelStatus:400});
  await assert.rejects(resonance.get('absent'), {panelStatus:404});
  const skipped = await resonance.exclude(alice, entry.id, true);
  assert.equal(skipped.count, 0);
  assert.equal(skipped.events[0].excluded, true);
  assert.notEqual(skipped.revision, fresh.revision);
  await assert.rejects(resonance.exclude(alice, entry.id, true), {panelStatus:409});
  assert.equal((await resonance.exclude(alice, entry.id, false)).count, 1);
  await erase(entry.sourceIds[1]);
  assert.equal((await resonance.get(alice)).events.length, 0);
  assert.equal((await resonance.get(alice)).count, 0);
  await send(['Je protège le quai.']);
  const next = await resonance.claim();
  await resonance.finish(next, [event(next)]);
  const last = await resonance.get(alice);
  assert.equal(last.count, 1);
  await erase(last.events[0].sourceIds[0]);
  assert.equal((await resonance.get(alice)).events.length, 0);
});

test('Isolation par salon et personnage, reprise ordonnée, contexte non crédité deux fois', async () => {
  const { resonance, send, link, watch } = await fixture(id(3));
  await link(other, bob);
  await watch(true, wood);
  await send([...Array.from({ length: 7 }, (_, i) => 'Fragments ' + i), { text: 'Bob au quai.', playerId: bob, discordId: other }]);
  await send(['Alice dans les bois.'], wood);
  const claims = await Promise.all([resonance.claim(), resonance.claim(), resonance.claim(), resonance.claim()]);
  const first = claims.find(c => c?.messages.length === 6);
  assert.equal(first.playerId, alice);
  assert.equal(claims.find(c => c?.playerId === bob).messages[0].text, 'Bob au quai.');
  assert.ok(claims.some(c => c?.messages[0].text === 'Alice dans les bois.'));
  assert.equal(claims.filter(c => !c).length, 1);
  await resonance.finish(first, null);
  assert.equal(await resonance.claim(), null);
  const expire = () => app.sql`UPDATE np_mj_dossiers SET resonance_due = now()
    WHERE guild_id = ${id(3)} AND binding_id = ${first.bindingId} AND resonance_watch = ${first.watchId}
      AND resonance_due IS NOT NULL`;
  await expire();
  const running = await resonance.claim();
  assert.deepEqual(running.messages, first.messages);
  await expire();
  const newWork = await resonance.claim();
  await resonance.finish(running, [event(running)]);
  assert.equal((await resonance.get(alice)).count, 0);
  await resonance.finish(newWork, [event(newWork)]);
  const next = await resonance.claim();
  assert.deepEqual(next.messages.map(m => m.text), ['Fragments 3', 'Fragments 4', 'Fragments 5', 'Fragments 6']);
  assert.deepEqual(next.messages.map(m => m.context), [true, true, true, false]);
  await resonance.finish(next, [event(next, {sourceIds:[next.messages[0].id], quote:'Fragments 3'})]);
  assert.equal((await resonance.get(alice)).count, 1);
});

test('Suppression pendant une analyse, pause du salon, changement de compte, résultats tardifs', async () => {
  const { resonance, link, watch, send, erase } = await fixture(id(4));
  await send(['Rappel supprimé.']);
  const prior = await resonance.claim();
  await resonance.finish(prior, []);
  await send(['Retiré.', 'Conservé.']);
  const inFlight = await resonance.claim();
  await erase(prior.messages[0].id);
  await resonance.finish(inFlight, [event(inFlight)]);
  assert.equal((await resonance.get(alice)).pending, 2);
  const missing = await resonance.claim();
  await erase(missing.messages[0].id);
  await resonance.finish(missing, [event(missing)]);
  assert.equal((await resonance.get(alice)).pending, 1);
  assert.equal((await resonance.get(alice)).events.length, 0);
  const beforeStop = await resonance.claim();
  await watch(false);
  assert.equal((await resonance.get(alice)).active, false);
  await watch();
  await resonance.finish(beforeStop, [event(beforeStop)]);
  assert.equal(await resonance.claim(), null);
  await send(['Nouveau départ.']);
  const beforeChange = await resonance.claim();
  assert.equal(beforeChange.messages.length, 1);
  await link(other);
  await resonance.finish(beforeChange, [event(beforeChange)]);
  assert.equal((await resonance.get(alice)).events.length, 0);
  await send([{text: 'Après la liaison.', discordId: other}]);
  const valid = await resonance.claim();
  await resonance.finish(valid, [event(valid)]);
  assert.equal((await resonance.get(alice)).count, 1);
  await link('');
  await link(other);
  assert.equal((await resonance.get(alice)).events.length, 0);
});

test('Le suivi complet survit à la limite du journal récent et ne crédite pas un choix ancien en double', async () => {
  const { resonance, send } = await fixture(id(6));
  const events = Array.from({length:42}, (_, i) => 'Je ferme la porte numéro ' + i + '.');
  await send([...events, events[0]]);
  for (let claim; (claim = await resonance.claim());) {
    await resonance.finish(claim, claim.messages.filter(m => !m.context).map(m => event(claim, {
      sourceIds:[m.id], quote:m.text, summary:'Porte ' + m.id
    })));
  }
  const result = await resonance.get(alice);
  assert.equal(result.count, 42);
  assert.equal(result.events.length, 40);
  assert.equal(result.events[0].quote, events[0]);
  assert.equal(result.events[1].quote, events[41]);
  assert.equal(result.events.at(-1).quote, events[3]);
});

test('Collecte sans commande, deux lectures pour un choix et un seul brouillon privé sans publication', async t => {
  const guildId = id(5);
  const pages = [];
  const jobs = [];
  const analyses = [];
  const unexpected = [];
  const local = await createLocalApp({ async fetchImpl(url, options) {
    const { origin, pathname } = new URL(url);
    if (origin === local.origin && pathname.endsWith('/mj-collect-background')) {
      jobs.push(JSON.parse(options.body));
      return new Response(null, {status:202});
    }
    if (origin === 'https://discord.com' && options.method === 'GET') {
      if (pathname.endsWith('/' + pier)) return Response.json({ id:pier, guild_id:guildId, type:0, name:'Quai' });
      if (pathname.endsWith('/' + pier + '/messages')) return Response.json(pages.shift() || []);
    }
    if (origin === 'https://api.openai.com' && pathname === '/v1/responses') {
      const body = JSON.parse(options.body);
      const input = JSON.parse(body.input);
      const task = body.text.format.name;
      if (task === 'resonance_mj') analyses.push(input);
      const response = task === 'resonance_mj' ? { decisions:[{
        sourceIds:['S1', 'S2'], quote:'J’enchaîne deux coups.', summary:'Enchaîne deux gestes au contact.',
        traits:['Maîtrise'], weight:3, founding:false, style:'B', path:'Bretteur'
      }] } : { observations:[] };
      return Response.json({status:'completed',output:[{
        type:'message',role:'assistant',content:[{type:'output_text',text:JSON.stringify(response)}]
      }]});
    }
    unexpected.push([options.method, pathname]);
    throw new Error('Requête imprévue.');
  }});
  t.after(() => local.close());
  Object.assign(local.env, { DISCORD_GUILD_ID:guildId, DISCORD_BOT_TOKEN:'test-only', NP_MJ_OPENAI_API_KEY:'test-only' });
  const sync = local.panel.require('./_shared/mj-sync');
  const store = local.panel.require('./_shared/mj-store');
  const character = local.players.find(p => p.id === alice);
  Object.assign(character, { classe:'Duelliste', level:2 });
  await local.seed('players', local.players);
  await store.dossiers.manage({ action:'dossier_link', playerId:alice, discordId:author }, 'admin');
  await store.dossiers.manage({ action:'dossier_watch', enabled:true, channelId:pier, channelName:'Quai', cursor:id(300) }, 'admin');
  const post = (n, content, uid = author) => ({
    id:id(n), type:0, channel_id:pier, author:{id:uid}, content, timestamp:new Date().toISOString()
  });
  pages.push([post(301,'Je feins une hésitation. ((secret HRP))'), post(302,'Je tourne le dos.', other)],
    [post(303,'J’enchaîne deux coups.')]);
  const advance = () => local.sql`UPDATE np_mj_channels SET next_poll = now()`;
  const pass = async () => {
    await advance();
    await sync.dispatch();
    await sync.handle(new Request('https://test.invalid/', {method:'POST', body:JSON.stringify(jobs.shift())}), advance);
  };
  await pass();
  await pass();
  assert.equal(analyses.length, 1);
  assert.equal(analyses[0].sources.length, 2);
  assert.doesNotMatch(JSON.stringify(analyses), /secret HRP|tourne le dos|810000000000|p_alice|Journal|test-only/);
  const query = { action:'resonance', playerId:alice };
  for (const role of ['alice','designer']) {
    assert.equal((await local.call('mj-panel', query, await local.cookie(role))).status, 403);
  }
  const mj = await local.cookie('mj');
  const ledger = await local.call('mj-panel', query, mj);
  assert.equal(ledger.status, 200);
  assert.equal(ledger.data.resonance.count, 1);
  assert.equal(ledger.data.resonance.decision?.kind, 'style');
  const drafts = await store.list();
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].recognition?.title, 'Taille Double');
  assert.equal(drafts[0].status, 'ready');
  assert.equal((await local.read('players')).value.find(p => p.id === alice).branch, 'Aucune');
  const exclude = { ...query, action:'resonance_exclude', eventId:ledger.data.resonance.events[0].id, excluded:true };
  assert.equal((await local.call('mj-panel', exclude, await local.cookie('alice'))).status, 403);
  assert.equal((await local.call('mj-panel', exclude, mj)).data.resonance.count, 0);
  await pass();
  assert.ok(!(await store.list()).some(d => d.status === 'ready'));
  assert.deepEqual(unexpected, []);
  assert.deepEqual(local.errors, []);
});
