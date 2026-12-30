'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createLocalApp } = require('./helpers/local-app');
const { createDossierStore } = require('../netlify/functions/_shared/mj-dossiers');

const alice = 'p_alice';
const bob = 'p_bob';
const id = n => String(850000000000000000n + BigInt(n));
const author = id(20);
const port = id(30);
const bridge = id(31);
let app;

before(async () => { app = await createLocalApp(); });
after(async () => { await app?.close(); });

function fixture(guildId) {
  const players = structuredClone(app.players);
  const store = createDossierStore({ sql: app.sql, guild: () => guildId, readPlayers: () => players });
  const call = (action, params = {}, role = 'mj') => store.manage({ action, playerId: alice, ...params }, role);
  const watch = (enabled = true, channelId = port, cursor = id(100)) =>
    call('dossier_watch', { enabled, channelId, cursor, channelName: channelId === port ? 'port' : 'pont' }, 'admin');
  const link = (discordId = author, playerId = alice) => call('dossier_link', { discordId, playerId }, 'admin');
  const release = async () => app.sql`UPDATE np_mj_channels SET next_poll = now() WHERE guild_id = ${guildId}`;
  return { players, store, call, watch, link, release };
}

function message(n, options = {}) {
  return {
    messageId: id(n), discordId: author, playerId: alice, text: 'Elle ouvre la porte ' + n + '.',
    createdAt: new Date().toISOString(), ...options
  };
}

function observation(row, type = 'action') {
  return { id: row.id, type, text: row.text, quote: row.text };
}

const reference = row => ({ entryId: row.id, revision: row.revision });

test('Accès privé, lecture minimale des fiches et séparation des serveurs, même sans bot', async () => {
  const { players, store, call, link, watch } = fixture(id(1));
  for (const role of ['joueur', 'designer', null]) {
    for (const action of ['dossier', 'dossier_add', 'dossier_edit', 'dossier_delete', 'dossier_link', 'dossier_watch']) {
      await assert.rejects(call(action, {}, role), { panelStatus: 403 });
    }
  }
  for (const action of ['dossier_link', 'dossier_watch']) await assert.rejects(call(action), { panelStatus: 403 });
  await assert.rejects(call('dossier_add', { type:'rp', text:'source inventée' }), { panelStatus: 400 });
  await assert.rejects(call('dossier_add', { type:'action', text:'x'.repeat(2001) }), { panelStatus: 400 });
  await assert.rejects(call('dossier', { playerId:'absent' }), { panelStatus: 404 });
  for (const params of [{ before:'0' }, { before:'9223372036854775808' }, { category:'constructor' }, { search:'x'.repeat(101) }]) {
    await assert.rejects(call('dossier', params), { panelStatus: 400 });
  }
  const sheet = players.find(p => p.id === alice);
  sheet.mjProfile = { rank:'Novice' };
  sheet.avatar = 'https://i.imgur.com@elsewhere.invalid/tracker.png';
  assert.equal((await call('dossier')).avatar, '');
  sheet.avatar = 'data:image/svg+xml;base64,YQ==';
  assert.equal((await call('dossier')).avatar, '');
  sheet.avatar = 'assets/%2e%2e/.netlify/functions/db';
  assert.equal((await call('dossier')).avatar, '');
  sheet.avatar = 'assets/images/portrait.webp';
  assert.equal((await call('dossier')).avatar, sheet.avatar);
  sheet.avatar = 'https://i.imgur.com/portrait.webp';
  const admin = await link();
  assert.equal(admin.discordId, author);
  await assert.rejects(link(author, bob), { panelStatus: 409 });
  await assert.rejects(link('abc'), { panelStatus: 400 });
  await assert.rejects(watch(true, 'x'), { panelStatus: 400 });
  await watch();
  const view = await call('dossier_add', { type:'thought', text:'Une pensée privée.' });
  assert.equal(view.admin, false);
  assert.equal(view.avatar, sheet.avatar);
  assert.deepEqual(view.profile, sheet.mjProfile);
  assert.equal('discordId' in view, false);
  assert.doesNotMatch(JSON.stringify(view), /Journal alice|850000000000000020/);
  assert.equal((await store.bindings()).length, 1);
  assert.deepEqual(await store.bindings([]), []);
  assert.equal((await call('dossier', { playerId:bob })).entries.length, 0);
  assert.deepEqual(await store.recall([alice]), []);
  const other = fixture(id(2));
  assert.equal((await other.call('dossier')).entries.length, 0);
  assert.equal(await other.store.isWatched(port), false);
  assert.deepEqual(await other.store.bindings(), []);
  await assert.rejects(other.call('dossier_delete', reference(view.entries[0])), { panelStatus:409 });
  const local = fixture('');
  assert.equal((await local.call('dossier_add', { type:'other', text:'Note sans bot.' })).entries.length, 1);
  assert.equal(await local.store.claimChannel(), null);
  await assert.rejects(local.link(), { panelStatus:400 });
  assert.doesNotMatch(JSON.stringify(await app.sql`SELECT key, value FROM np_store`), /pensée privée|Note sans bot|850000000000000020/);
});

test('Recherche littérale, pagination stable et révision concurrente des notes', async () => {
  const { call, store } = fixture(id(3));
  await app.sql`INSERT INTO np_mj_dossiers (guild_id, player_id, kind, body)
    SELECT ${id(3)}, ${alice}, 'action', 'Page ' || n FROM generate_series(1, 31) n`;
  const page = await call('dossier_add', { type:'knowledge', text:'Repère %_exact.' });
  assert.equal(page.hasMore, true);
  assert.equal(page.entries.length, 30);
  assert.deepEqual(page.counts, { action:31, knowledge:1 });
  const [note] = page.entries;
  assert.equal(note.messageId, null);
  assert.equal((await call('dossier', { search:'%_EXACT' })).entries.length, 1);
  assert.equal((await call('dossier', { search:'%_', category:'action' })).entries.length, 0);
  await call('dossier_add', { type:'emotion', text:'La joie.' });
  const end = await call('dossier', { before:page.entries.at(-1).id });
  assert.equal(end.hasMore, false);
  assert.equal(end.entries.length, 2);
  assert.equal(new Set([...page.entries, ...end.entries].map(e => e.id)).size, 32);
  const edit = { ...reference(note), type:'ability', text:'Voit la nuit.' };
  const races = await Promise.allSettled([call('dossier_edit', edit), call('dossier_edit', edit)]);
  assert.equal(races.filter(r => r.status === 'fulfilled').length, 1);
  assert.equal(races.find(r => r.status === 'rejected').reason.panelStatus, 409);
  await assert.rejects(call('dossier_delete', reference(note)), { panelStatus:409 });
  const [current] = await store.resolve([note.id, 'oops', '9223372036854775808']);
  assert.equal(current.revision, 2);
  assert.match(current.fact, /Voit la nuit/);
  assert.deepEqual(await fixture(id(4)).store.resolve([current.id]), []);
  assert.equal((await store.recall([alice, alice])).length, 3);
  assert.doesNotMatch(JSON.stringify(await store.recall([alice])), /joie/);
  await call('dossier_delete', reference(current));
  assert.deepEqual(await store.resolve([current.id]), []);
});

test('Une analyse tardive garde la date du RP dans la chronologie, la pagination et le rappel', async () => {
  const { call, store, watch, link } = fixture(id(10));
  await watch();
  await link();
  const rp = message(101);
  await store.ingest(await store.claimChannel(), {cursor:rp.messageId, messages:[rp]});
  const analysis = await store.claimAnalysis();
  await app.sql`INSERT INTO np_mj_dossiers (guild_id, player_id, kind, body, created_at)
    SELECT ${id(10)}, ${alice}, 'action', 'Jour ' || n, ${rp.createdAt}::timestamptz + n * interval '1 day'
    FROM generate_series(1,30) n`;
  const first = await call('dossier');
  assert.equal(first.entries[0].text, 'Jour 30');
  assert.equal(first.entries.at(-1).text, 'Jour 1');
  await store.finishAnalysis(analysis, [observation(analysis.messages[0])]);
  const page = await call('dossier', { before:first.entries.at(-1).id });
  assert.deepEqual(page.entries.map(e => e.type), ['action', 'rp']);
  assert.equal(new Date(page.entries[0].createdAt).toISOString(), rp.createdAt);
  assert.deepEqual((await call('dossier')).entries, first.entries);
  assert.deepEqual((await store.recall([alice])).map(r => r.fact), ['Action — Jour 30', 'Action — Jour 29', 'Action — Jour 28']);
  const foreign = await fixture(id(11)).call('dossier_add', { type:'action', text:'Autre serveur.' });
  assert.deepEqual((await call('dossier', { before:foreign.entries[0].id })).entries, []);
  const other = await call('dossier_add', { playerId:bob, type:'action', text:'Autre personnage.' });
  assert.deepEqual((await call('dossier', { before:other.entries[0].id })).entries, []);
});

test('Réservations de salons, reprise sur erreur et délai Discord limité au serveur concerné', async () => {
  const { store, release, call, watch } = fixture(id(5));
  const other = fixture(id(6));
  await other.watch();
  await watch();
  const claims = await Promise.all([store.claimChannel(), store.claimChannel()]);
  assert.equal(claims.filter(Boolean).length, 1);
  const first = claims.find(Boolean);
  await release();
  assert.equal(await store.claimChannel(), null);
  await app.sql`UPDATE np_mj_channels SET expires = now() - interval '1 minute' WHERE guild_id = ${id(5)}`;
  const active = await store.claimChannel();
  assert.notEqual(active.lease, first.lease);
  await watch(true, bridge);
  await store.failChannel(first, 'Erreur périmée.', 900);
  const second = await store.claimChannel();
  assert.equal(second.channelId, bridge);
  await store.failChannel(active, 'Limite de lecture.', 240);
  await store.failChannel(second, 'Lecture interrompue.');
  assert.equal(await store.claimChannel(), null);
  const delays = await app.sql`SELECT next_poll > now() + interval '230 seconds' AS deferred
    FROM np_mj_channels WHERE guild_id = ${id(5)}`;
  assert.equal(delays.length, 2);
  assert.ok(delays.every(c => c.deferred));
  assert.equal((await other.store.claimChannel()).channelId, port);
  await watch(false, bridge);
  await release();
  const retry = await store.claimChannel();
  assert.equal(retry.cursor, first.cursor);
  assert.equal((await call('dossier')).channels[0].error, 'Limite de lecture.');
  await assert.rejects(store.ingest(retry, { cursor:id(99), messages:[] }), { panelStatus:400 });
  assert.equal(await store.ingest(retry, { cursor:id(102), messages:[] }), 0);
  assert.equal((await call('dossier')).channels[0].error, null);
  assert.equal(await store.claimChannel(), null);
});

test('Ingestion atomique, sources exactes, édition et suppression irréversible avec leurs annotations', async () => {
  const { store, release, call, link, watch } = fixture(id(7));
  await link();
  await watch();
  const claim = await store.claimChannel();
  const messages = [message(101), message(101), message(102, { discordId:id(21) }),
    message(103, { playerId:bob }), message(104, { createdAt:'2000-01-01T00:00:00.000Z' })];
  const page = { cursor:id(104), messages };
  assert.equal(await store.ingest(claim, page), 1);
  assert.equal(await store.ingest(claim, page), 0);
  const pending = await call('dossier');
  assert.equal(pending.pending, 1);
  const [rp] = pending.entries;
  assert.equal(rp.messageId, id(101));
  await assert.rejects(call('dossier_edit', { ...reference(rp), type:'other', text:'Modifié.' }), { panelStatus:409 });
  const lot = await store.claimAnalysis();
  const [row] = lot.messages;
  assert.deepEqual(Object.keys(row).sort(), ['id','name','playerId','text']);
  assert.equal(await store.claimAnalysis(), null);
  const annotations = [observation(row), observation(row), observation(row, 'rp'), observation(row, 'knowledge'),
    { ...observation(row), quote:'Autre source' }, { ...observation(row), id:'1234567890' }];
  await store.finishAnalysis(lot, annotations);
  await store.finishAnalysis(lot, annotations);
  const data = await call('dossier', { search:'Port' });
  assert.equal(data.pending, 0);
  assert.deepEqual(data.counts, { action:1, knowledge:1, rp:1 });
  const fact = data.entries.find(e => e.type === 'action');
  const otherFact = data.entries.find(e => e.type === 'knowledge');
  assert.equal(fact.channelId, port);
  assert.equal(fact.messageId, rp.messageId);
  assert.equal(fact.quote, rp.text);
  await call('dossier_edit', { ...reference(fact), text:'Elle ouvre.', type:'action' });
  const [updated] = (await call('dossier', { category:'action' })).entries;
  assert.equal(updated.text, 'Elle ouvre.');
  assert.equal(updated.quote, rp.text);
  assert.equal((await store.resolve([fact.id]))[0].revision, 2);
  await call('dossier_delete', reference(updated));
  assert.deepEqual((await call('dossier')).entries, [otherFact, rp]);
  await store.finishAnalysis(lot, annotations);
  assert.deepEqual((await call('dossier')).entries, [otherFact, rp]);
  await call('dossier_delete', reference(rp));
  assert.deepEqual((await call('dossier')).entries, []);
  assert.deepEqual(await store.resolve([fact.id, otherFact.id]), []);
  await watch(false);
  await watch(true, port, id(100));
  const resumed = await store.claimChannel();
  assert.equal(resumed.cursor, page.cursor);
  assert.equal(await store.ingest(resumed, page), 0);
  await release();
  assert.equal(await store.ingest(await store.claimChannel(), {cursor:id(105), messages:[message(105)]}), 1);
  const next = await store.claimAnalysis();
  await call('dossier_delete', reference((await call('dossier')).entries[0]));
  await store.finishAnalysis(next, [observation(next.messages[0])]);
  assert.deepEqual((await call('dossier')).entries, []);
});

test('Les analyses partagent la file par lots de six, sans doublon ni blocage après expiration', async () => {
  const { store, call, watch, link } = fixture(id(8));
  await watch();
  await link();
  const idle = createDossierStore({ sql:app.sql, guild:() => id(8), readPlayers:assert.fail });
  assert.equal(await idle.claimAnalysis(), null);
  const messages = Array.from({length:8}, (_, i) => message(i + 101));
  await store.ingest(await store.claimChannel(), { cursor:id(108), messages });
  const [a, b] = await Promise.all([store.claimAnalysis(), store.claimAnalysis()]);
  assert.deepEqual([a.messages.length, b.messages.length].sort(), [2,6]);
  assert.equal(new Set([...a.messages, ...b.messages].map(m => m.id)).size, 8);
  assert.equal(await store.claimAnalysis(), null);
  await store.finishAnalysis(a, null);
  assert.equal(await store.claimAnalysis(), null);
  await app.sql`UPDATE np_mj_dossiers SET available_at = now() - interval '1 minute' WHERE lease = ${b.lease}`;
  const retry = await store.claimAnalysis();
  assert.deepEqual(retry.messages, b.messages);
  await store.finishAnalysis(b, b.messages.map(m => observation(m)));
  assert.equal((await call('dossier')).pending, 8);
  await store.finishAnalysis(retry, []);
  assert.equal((await call('dossier')).pending, a.messages.length);
  assert.deepEqual(await store.recall([alice]), []);
});

test('Arrêt du salon et changement de liaison annulent les analyses, même réservées, sans effacer l’historique', async () => {
  const { store, call, watch, link, release } = fixture(id(9));
  await watch();
  await link();
  const initialWatch = await store.watchId(port);
  const [initialBinding] = await store.bindings();
  assert.equal(typeof initialWatch, 'string');
  assert.equal(typeof initialBinding.bindingId, 'string');
  const collect = async (n, discordId = author) => {
    await release();
    const claim = await store.claimChannel();
    return store.ingest(claim, { cursor:id(n), messages:[message(n, { discordId })] });
  };
  await collect(101);
  const running = await store.claimAnalysis();
  await collect(102);
  await release();
  const stale = await store.claimChannel();
  await watch(false);
  assert.equal(await store.isWatched(port), false);
  assert.equal(await store.watchId(port), null);
  assert.equal(await store.ingest(stale, { cursor:id(103), messages:[message(103)] }), 0);
  assert.equal((await call('dossier')).pending, 0);
  await watch(true, port, id(104));
  assert.notEqual(await store.watchId(port), initialWatch);
  await store.finishAnalysis(running, [observation(running.messages[0])]);
  assert.equal(await store.claimAnalysis(), null);
  assert.deepEqual((await call('dossier')).counts, { rp:2 });
  await collect(105);
  const loaded = await store.claimAnalysis();
  await store.finishAnalysis(loaded, [observation(loaded.messages[0])]);
  const [fact] = await store.recall([alice]);
  assert.match(fact.fact, /105/);
  await collect(106);
  const inFlight = await store.claimAnalysis();
  await collect(107);
  await link();
  assert.equal((await store.bindings())[0].bindingId, initialBinding.bindingId);
  assert.equal((await call('dossier')).pending, 2);
  await link(id(21));
  assert.notEqual((await store.bindings())[0].bindingId, initialBinding.bindingId);
  await store.finishAnalysis(inFlight, [observation(inFlight.messages[0])]);
  assert.equal(await store.claimAnalysis(), null);
  assert.deepEqual(await store.recall([alice]), []);
  assert.deepEqual(await store.resolve([fact.id]), []);
  assert.equal(await collect(108), 0);
  assert.equal(await collect(109, id(21)), 1);
  await link('');
  await link(id(21));
  assert.equal(await store.claimAnalysis(), null);
  const history = await call('dossier');
  assert.equal(history.pending, 0);
  assert.deepEqual(history.counts, { rp:6, action:1 });
});
