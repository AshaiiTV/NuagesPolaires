'use strict';

const { test, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const { createLocalApp } = require('./helpers/local-app');
const { createDossierStore } = require('../netlify/functions/_shared/mj-dossiers');
const { createMemoryStore } = require('../netlify/functions/_shared/mj-memory');

const alice = 'p_alice';
const bob = 'p_bob';
const id = n => String(870000000000000000n + BigInt(n));
const author = id(20);
const channel = id(30);
const manual = { id: 'gel', desc: 'Gel manuel', posedBy: 'MJ', posedAt: 123 };
let app, players, dossiers, memory, guildId, cookie;
let serial = 0;

before(async () => {
  app = await createLocalApp();
  app.env.DISCORD_GUILD_ID = id(1);
  assert.equal((await app.call('mj-panel', { action: 'list' }, await app.cookie('admin'))).status, 200);
});
after(async () => { await app?.close(); });

beforeEach(async () => {
  guildId = id(++serial);
  players = structuredClone(app.players);
  const own = players.find(p => p.id === alice);
  own.statuts = [manual];
  own.mjProfile = { private: 'Portrait privé' };
  own.inventory = [{ id: 'potion', name: 'Potion', qty: 2 }];
  await app.seed('players', players);
  await app.seed('accounts', app.accounts);
  cookie = await app.cookie('alice');
  const options = { sql: app.sql, guild: () => guildId, readPlayers: () => players };
  dossiers = createDossierStore(options);
  memory = createMemoryStore({ ...options, dossiers });
});

const read = (session = cookie, extra) => app.call('db', { action: 'player_status', ...extra }, session);
const status = async () => (await read()).data.statuts;
const watch = (channelId = channel, enabled = true) => dossiers.manage({
  action: 'dossier_watch', enabled, channelId, cursor: id(100), channelName: 'refuge'
}, 'admin');

async function link(playerId = alice, discordId = author) {
  await dossiers.manage({ action: 'dossier_link', playerId, discordId }, 'admin');
  const binding = (await dossiers.bindings()).find(b => b.playerId === playerId);
  return binding && { playerId, bindingId: binding.bindingId };
}

async function draft(n) {
  const [row] = await app.sql`
    INSERT INTO np_mj_drafts (id, guild_id, channel_id, channel_name, requested_by, status)
    VALUES (${id(++serial + 10000)}, ${guildId}, ${id(n)}, 'refuge', 'mj', 'sending') RETURNING id, revision`;
  return row;
}

const effect = (binding, name = 'blesse', active = true) => ({ ...binding, id: name, active });
const message = (n, fields) => ({
  messageId: id(n), discordId: author, playerId: alice,
  createdAt: new Date().toISOString(), text: 'Extrait privé.', ...fields
});
const rp = (n, name = 'blesse') => effect({ playerId: alice, messageId: id(n) }, name);
async function collect(messages, effects, claim) {
  if (!claim) await app.sql`UPDATE np_mj_channels SET next_poll = now() WHERE guild_id = ${guildId}`;
  return dossiers.ingest(claim || await dossiers.claimChannel(), { cursor: messages.at(-1).messageId, messages }, effects);
}

test('Lecture de la seule fiche liée à la session, sans autre champ ni données du MJ', async () => {
  players.find(p => p.id === alice).statuts = [{ ...manual, quote: 'Privé', bindingId: 'secret' }];
  await app.seed('players', players);
  assert.equal((await read(null)).status, 401);
  assert.equal((await read(await app.cookie('mj'))).status, 403);
  assert.equal((await read(cookie, { playerId: bob })).status, 400);
  assert.equal((await read(await app.cookie('admin'), { pid: alice })).status, 400);
  assert.deepEqual((await read(await app.cookie('bob'))).data.statuts, []);
  const answer = await read();
  assert.equal(answer.status, 200);
  assert.match(answer.headers['Cache-Control'], /no-store/);
  assert.deepEqual(answer.data, { ok: true, playerId: alice, statuts: [manual], version: (await app.read('players')).version });
  await app.seed('players', players.filter(p => p.id !== alice));
  assert.equal((await read()).status, 404);
  await app.seed('accounts', app.accounts.map(a => ({ ...a, sessionVersion: 1 })));
  assert.equal((await read()).status, 401);
});

test('Confirmation MJ unique, libellés fixes et guérison ciblée sans écraser un statut manuel', async () => {
  const a = await link();
  const b = await link(bob, id(21));
  const row = await draft(200);
  const effects = [effect(a), { ...effect(a), desc: 'Extrait privé' }, effect(a, 'gel'), effect(a, 'constructor'),
    effect(a, 'saignement'), effect(b, 'peur'), effect({ ...a, playerId: bob }, 'silence')];
  const entry = { player_id: alice, position: 1, source_id: 'mj', fact: 'Secret MJ', quote: 'Extrait privé' };
  assert.equal(await memory.confirm({ ...row, revision: 10 }, id(200), [entry], effects), undefined);
  assert.deepEqual(await status(), [manual]);
  const publish = () => memory.confirm(row, id(200), [entry], effects);
  const responses = await Promise.all([publish(), publish()]);
  assert.equal(responses.filter(Boolean).length, 1);
  assert.equal(responses.find(Boolean).status, 'sent');
  const [receipt] = await app.sql`SELECT count(*)::int AS total FROM np_mj_memories WHERE draft_id = ${row.id}`;
  assert.equal(receipt.total, 1);
  const after = await status();
  assert.deepEqual(after.map(s => s.id), ['gel', 'blesse', 'saignement']);
  assert.ok(Number.isSafeInteger(after[1].posedAt) && Math.abs(Date.now() - after[1].posedAt) < 60000);
  assert.deepEqual(after[1], { id: 'blesse', desc: 'Blessé', posedBy: 'MJ Discord', posedAt: after[1].posedAt, source: 'mj' });
  assert.deepEqual((await read(await app.cookie('bob'))).data.statuts.map(s => s.id), ['peur']);
  await memory.confirm(await draft(201), id(201), [], [effect(a, 'blesse', false), effect(a, 'gel', false)]);
  assert.deepEqual(await status(), [manual, after[2]]);
  const stored = (await app.read('players')).value;
  assert.deepEqual(stored.map(p => ({ ...p, statuts: [] })), players.map(p => ({ ...p, statuts: [] })));
  assert.doesNotMatch(JSON.stringify(stored), /Extrait privé|Secret MJ|bindingId|messageId/);
});

test('Une liaison retirée puis recréée interdit la mise à jour par un ancien brouillon', async () => {
  const a = await link();
  const row = await draft(210);
  await link(alice, '');
  const current = await link();
  assert.notEqual(current.bindingId, a.bindingId);
  const sent = await memory.confirm(row, id(210), [], [effect(a), effect({ playerId: alice }), effect({ ...a, bindingId: 1 })]);
  assert.equal(sent.status, 'sent');
  assert.deepEqual(await status(), [manual]);
  await memory.confirm(await draft(211), id(211), [], [effect(current)]);
  assert.equal((await status()).length, 2);
});

test('La correction manuelle d’un libellé automatique reste protégée et une fiche pleine garde ses autres statuts', async () => {
  const a = await link();
  await memory.confirm(await draft(215), id(215), [], [effect(a), effect(a, 'saignement')]);
  const { value } = await app.read('players');
  const list = value.find(p => p.id === alice).statuts;
  list[1].desc = 'Correction manuelle';
  while (list.length < 64) list.push({ ...manual, id: 'legacy-' + list.length });
  await app.seed('players', value);
  await memory.confirm(await draft(216), id(216), [], [
    effect(a, 'blesse', false), effect(a, 'saignement', false), effect(a, 'brulure'), effect(a, 'peur')
  ]);
  const after = await status();
  assert.equal(after.length, 64);
  assert.deepEqual(after.slice(0, -1), list.filter(s => s.id !== 'saignement'));
  assert.equal(after.at(-1).id, 'brulure');
});

test('Seule une insertion RP admise pose un statut, même après reprise ou arrêt du salon', async () => {
  await link();
  await watch();
  const claim = await dossiers.claimChannel();
  const [delay] = await app.sql`SELECT extract(epoch FROM next_poll - now())::int AS seconds
    FROM np_mj_channels WHERE guild_id = ${guildId}`;
  assert.ok(delay.seconds > 20 && delay.seconds <= 25);
  const first = message(101);
  const batch = [first, message(102, { discordId: id(21) }), message(103, { createdAt: '2000-01-01T00:00:00Z' })];
  const effects = [rp(101), rp(101), rp(101, 'gel'), rp(102, 'brulure'), rp(103, 'peur'), rp(104, 'entrave'),
    { ...rp(101), playerId: bob }, { ...rp(101, 'silence'), active: false }];
  assert.equal(await collect(batch, effects, claim), 1);
  const injury = { id: 'blesse', desc: 'Blessé', posedBy: 'RP', posedAt: Date.parse(first.createdAt), source: 'rp' };
  assert.deepEqual(await status(), [manual, injury]);
  assert.deepEqual((await read(await app.cookie('bob'))).data.statuts, []);
  assert.equal(await collect(batch, [rp(101, 'saignement')], claim), 0);
  await watch(id(31));
  const stale = await dossiers.claimChannel();
  assert.equal(await collect([message(101)], [rp(101, 'saignement')], stale), 0);
  await app.sql`UPDATE np_mj_channels SET next_poll = now() WHERE guild_id = ${guildId} AND channel_id = ${stale.channelId}`;
  const revoked = await dossiers.claimChannel();
  await watch(stale.channelId, false);
  assert.equal(await collect([message(105)], [rp(105, 'brulure')], revoked), 0);
  assert.deepEqual(await status(), [manual, injury]);
});

test('Un RP ne remplace pas un statut MJ et un ancien message ne rétablit pas une blessure guérie', async () => {
  const a = await link();
  await watch();
  await collect([message(101)], [rp(101)]);
  assert.equal((await status())[1].source, 'rp');
  await memory.confirm(await draft(102), id(102), [], [effect(a)]);
  const byMj = await status();
  assert.equal(byMj[1].source, 'mj');
  await collect([message(103)], [rp(103)]);
  assert.deepEqual(await status(), byMj);
  const heal = effect(a, 'blesse', false);
  await memory.confirm(await draft(110), id(110), [], [heal, effect(a, 'saignement', false)]);
  assert.deepEqual(await status(), [manual]);
  // The pending page reaches the server after the heal, with an earlier Discord ID.
  await collect([message(105), message(109)], [rp(109), rp(105), rp(105, 'saignement'), rp(109, 'brulure')]);
  assert.deepEqual((await status()).map(s => s.id), ['gel', 'brulure']);
  await collect([message(111), message(112)], [rp(112), rp(111), rp(112)]);
  assert.deepEqual((await status()).map(s => s.id), ['gel', 'brulure', 'blesse']);
  await memory.confirm(await draft(113), id(113), [], [effect(a), heal]);
  assert.deepEqual((await status()).map(s => s.id), ['gel', 'brulure']);
});

test('Les publications et les retraits d’inventaire par le MJ restent visibles pour le joueur en lecture seule', async () => {
  const a = await link();
  const rows = await Promise.all([draft(220), draft(221)]);
  const before = (await read()).data.version;
  const mj = await app.cookie('mj');
  const snapshot = async () => (await app.call('db', { action: 'get', key: 'players' }, mj)).data;
  const removePotion = ({ value, version }) => {
    const player = value.find(p => p.id === alice);
    player.inventory[0].qty -= 1;
    player.history.push({ ts: 456, type: 'item', text: 'Potion retirée', by: 'MJ' });
    return app.call('db', { action: 'set', key: 'players', value, expectedVersion: version }, mj);
  };
  const initial = await snapshot();
  const [inventory, first, second] = await Promise.all([
    removePotion(structuredClone(initial)),
    memory.confirm(rows[0], id(220), [], [effect(a)]),
    memory.confirm(rows[1], id(221), [], [effect(a, 'brulure')])
  ]);
  assert.equal(first.status, 'sent');
  assert.equal(second.status, 'sent');
  if (inventory.status === 409) assert.equal((await removePotion(await snapshot())).status, 200);
  else assert.equal(inventory.status, 200);
  assert.equal((await removePotion(initial)).status, 409);
  const stored = await app.read('players');
  const after = (await read()).data;
  assert.notEqual(after.version, before);
  assert.equal(after.version, stored.version);
  assert.deepEqual(after.statuts.map(s => s.id).sort(), ['blesse', 'brulure', 'gel']);
  const own = stored.value.find(p => p.id === alice);
  assert.equal(own.inventory[0].qty, 1);
  assert.equal(own.history.length, 1);
  assert.deepEqual(own.statuts, after.statuts);
  const visible = await app.call('db', { action: 'get', key: 'players' }, cookie);
  assert.equal(visible.data.value[0].inventory[0].qty, 1);
  assert.deepEqual(visible.data.value[0].statuts, after.statuts);
});

test('Un échec de mise à jour annule le reçu, le souvenir, la source et le curseur avec le statut', async () => {
  const a = await link();
  await watch();
  const row = await draft(230);
  const entry = { player_id: alice, position: 1, source_id: 'mj', fact: 'Fait', quote: 'Texte' };
  const claim = await dossiers.claimChannel();
  await app.sql`ALTER TABLE np_store ADD CONSTRAINT fixture_block CHECK (key <> 'players') NOT VALID`;
  try {
    await assert.rejects(memory.confirm(row, id(230), [entry], [effect(a)]), { code: '23514' });
    await assert.rejects(collect([message(105)], [rp(105)], claim), { code: '23514' });
  } finally {
    await app.sql`ALTER TABLE np_store DROP CONSTRAINT fixture_block`;
  }
  const [current] = await app.sql`SELECT status FROM np_mj_drafts WHERE id = ${row.id}`;
  assert.equal(current.status, 'sending');
  assert.deepEqual(await app.sql`SELECT id FROM np_mj_memories WHERE draft_id = ${row.id}`, []);
  assert.deepEqual(await app.sql`SELECT id FROM np_mj_dossiers WHERE guild_id = ${guildId}`, []);
  assert.deepEqual(await app.sql`SELECT * FROM np_mj_status_clock WHERE guild_id = ${guildId}`, []);
  assert.deepEqual(await status(), [manual]);
  assert.equal(await collect([message(105)], [rp(105)], claim), 1);
  assert.equal((await memory.confirm(row, id(230), [entry], [effect(a)])).status, 'sent');
  assert.equal((await status())[1].source, 'mj');
});

test('Un traitement sans effet fonctionne aussi dans une base MJ sans np_store', async () => {
  await link();
  await watch();
  const row = await draft(240);
  await app.sql`ALTER TABLE np_store RENAME TO fixture_store`;
  try {
    assert.equal(await collect([message(101)], []), 1);
    assert.equal((await memory.confirm(row, id(240), [])).status, 'sent');
  } finally {
    await app.sql`ALTER TABLE fixture_store RENAME TO np_store`;
  }
});
