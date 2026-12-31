'use strict';

const assert = require('node:assert/strict');
const { test, before, after, beforeEach } = require('node:test');
const { createLocalApp } = require('./helpers/local-app');
const clone = value => JSON.parse(JSON.stringify(value));
let app, players, events, alice, mj, admin;

before(async () => { app = await createLocalApp(); });
after(async () => { if (app) await app.close(); });
beforeEach(async () => {
  players = clone(app.players);
  const owner = players.find(player => player.id === 'p_alice');
  owner.name = 'Personnage Alice';
  owner.inventory = [{ id: 'potion', name: 'Potion', category: 'Consommable', qty: 2, effect: '+20 PV', arbitrary: 'keep' }];
  owner.history = [101, 102, 103].map(ts => ({ ts, type: 'item', text: 'Message ' + ts, by: 'MJ' }));
  owner.notifDeleted = [101, 999];
  players.find(player => player.id === 'p_bob').inventory = [{ id: 'bob-only', qty: 4, name: 'Secret object' }];
  const future = Date.now() + 86400000;
  events = [
    { id: 'open', nom: 'Ouvert', date: future, max: 2, inscrits: ['Bob'], adminNotes: 'Staff secret', nested: { mjNote: 'Hidden note', label: 'Visible' }, arbitrary: 'keep' },
    { id: 'full', nom: 'Complet', date: future, max: 1, inscrits: ['Bob'] },
    { id: 'hidden', nom: 'Masqué', date: future, hidden: true, inscrits: ['Personnage Alice', 'Bob'] },
    { id: 'past', nom: 'Passé', date: Date.now() - 60000, inscrits: ['Personnage Alice', 'Bob'] },
    { id: 'undated', nom: 'Sans date', date: null, inscrits: [] },
    { id: 'legacy', titre: 'Ancien', dateTs: future, published: true, inscrits: [] },
    { id: 'legacy-hidden', titre: 'Ancien masqué', dateTs: future, published: false, inscrits: [] },
    { id: 'republished', titre: 'Republié', dateTs: future, published: false, hidden: false, inscrits: [] }
  ];
  // Exercise the same characters through a player session and through staff
  // sessions with their own linked characters. The designer stays unlinked.
  const accounts = clone(app.accounts);
  accounts.find(account => account.id === 'mj').pid = 'p_alice';
  accounts.find(account => account.id === 'admin').pid = 'p_bob';
  await app.seed('accounts', accounts);
  await app.seed('players', players);
  await app.seed('events', events);
  [alice, mj, admin] = await Promise.all(['alice', 'mj', 'admin'].map(id => app.cookie(id)));
});

async function action(name, fields, cookie = mj, expectedVersion) {
  const key = name === 'set_event_participation' ? 'events' : 'players';
  const revision = expectedVersion === undefined ? (await app.read(key)).version : expectedVersion;
  return app.call('db', { action: name, ...fields, expectedVersion: revision }, cookie);
}

test('Linked players can inspect their sheet, journal, inventory and notifications but cannot change game data', async () => {
  const own = players.find(p => p.id === 'p_alice');
  own.statuts = [{ id: 'blesse', desc: 'Blessé', posedBy: 'MJ Discord', posedAt: 123, source: 'mj' }];
  own.equipment.helmet = { id: 'helm' };
  await app.seed('players', players);
  const before = await app.read('players');
  const agenda = await app.read('events');
  const requests = [
    ['consume_own_item', { itemId: 'potion' }],
    ['dismiss_notifications', { timestamp: 102 }],
    ['dismiss_notifications', { all: true }],
    ['set_event_participation', { eventId: 'open', participating: true }],
    ['set_event_participation', { eventId: 'past', participating: false }],
    ['patch_own_player', { patch: { journal: 'Nouvelle entrée' } }],
    ['patch_own_player', { patch: { avatar: 'assets/avatar.png' } }],
    ['patch_own_player', { patch: { statuts: [], pvCur: 1, equipment: {} } }],
    ['set', { key: 'players', value: [{ ...own, statuts: [], equipment: {}, inventory: [] }] }],
    ['delete', { key: 'players' }]
  ];
  for (const [name, fields] of requests) {
    const response = await action(name, fields, alice);
    assert.equal(response.status, 403, name);
    assert.equal(response.data.code, 'PLAYER_READ_ONLY');
    assert.equal((await app.call('db', { action: name, ...fields, role: 'admin' }, alice)).status, 403);
  }
  const sheet = await app.call('db', { action: 'get', key: 'players', journalAccount: 'alice' }, alice);
  assert.equal(sheet.status, 200);
  assert.deepEqual(sheet.data.value, [own]);
  const statuses = await app.call('db', { action: 'player_status' }, alice);
  assert.deepEqual(statuses.data, { ok: true, playerId: own.id, statuts: own.statuts, version: before.version });
  assert.deepEqual(await app.read('players'), before);
  assert.deepEqual(await app.read('events'), agenda);
});

test('A linked designer receives only their own read-only sheet, without the MJ profile', async () => {
  const {value: accounts} = await app.read('accounts');
  const account = accounts.find(row => row.id === 'designer');
  const unlinked = await app.call('auth', {action: 'session_bundle'}, await app.cookie('designer'));
  assert.deepEqual(unlinked.data.data.players, []);
  account.pid = 'p_alice';
  await app.seed('accounts', accounts);
  players.find(row => row.id === account.pid).mjProfile = {notes:'MJ'};
  await app.seed('players', players);
  const original = await app.read('players');
  const cookie = await app.cookie('designer');
  const bundle = await app.call('auth', {action: 'session_bundle'}, cookie);
  assert.deepEqual(bundle.data.data.players.map(row => row.id), [account.pid]);
  assert.equal(bundle.data.data.players[0].mjProfile, undefined);
  for (const patch of [{journal:'Texte'}, {avatar:'assets/avatar.png'}]) {
    const refused = await action('patch_own_player', {patch}, cookie);
    assert.equal(refused.status, 403);
    assert.equal(refused.data.code, 'PLAYER_READ_ONLY');
  }
  assert.deepEqual(await app.read('players'), original);
});

test('Removing staff rights takes effect for the existing session immediately', async () => {
  const { value: accounts } = await app.read('accounts');
  accounts.find(account => account.id === 'mj').role = 'joueur';
  await app.seed('accounts', accounts);
  assert.equal((await action('patch_own_player', { patch: { journal: 'Note' } })).status, 403);
  assert.equal((await action('dismiss_notifications', { all: true })).status, 403);
  assert.equal((await action('set_event_participation', { eventId: 'open', participating: true })).status, 403);
  const read = await app.call('db', { action: 'get', key: 'players' }, mj);
  assert.deepEqual(read.data.value.map(p => p.id), ['p_alice']);
  assert.deepEqual((await app.read('players')).value, players);
  assert.deepEqual((await app.read('events')).value, events);
});

test('Legacy inventory declarations are refused for every role without changing inventory or history', async () => {
  const original = await app.read('players');
  const body = { action: 'consume_own_item', itemId: 'potion', note: 'Soin', expectedVersion: original.version };
  assert.equal((await app.call('db', body)).status, 401);
  for (const cookie of [alice, mj, admin, await app.cookie('designer')]) {
    for (const request of [
      body,
      { ...body, itemId: 'bob-only', pid: 'p_bob', qty: 4, history: [], pvCur: 999 },
      { ...body, expectedVersion: null },
      { action: 'consume_own_item' }
    ]) {
      const result = await app.call('db', request, cookie);
      assert.equal(result.status, 403);
      assert.equal(result.data.code, 'PLAYER_READ_ONLY');
    }
  }
  assert.deepEqual(await app.read('players'), original);
});

test('Loading the sheet cannot reassign a player, grant roles or declare an action', async () => {
  const before = await app.read('players');
  const fields = { accountId: 'alice', pid: 'p_bob', role: 'admin' };
  for (const name of ['admin_link_account', 'admin_set_pid', 'admin_unlink_account', 'admin_set_role']) {
    assert.equal((await app.call('auth', { action: name, ...fields }, alice)).status, 403, name);
  }
  const session = await app.call('auth', { action: 'session_bundle', ...fields }, alice);
  assert.equal(session.status, 200);
  assert.equal(session.data.role, 'joueur');
  assert.equal(session.data.pid, 'p_alice');
  assert.deepEqual(session.data.data.players, [players.find(p => p.id === 'p_alice')]);
  const invalid = { ...fields, itemId: 'potion', patch: { statuts: [], inventory: [] } };
  for (const name of ['player_status', 'player_position']) {
    assert.equal((await app.call('db', { action: name, ...invalid }, alice)).status, 400);
  }
  assert.deepEqual(await app.read('players'), before);
});

test('Staff actions require authentication, a linked existing character and a revision', async () => {
  for (const [name, fields] of [
    ['dismiss_notifications', { timestamp: 102 }],
    ['set_event_participation', { eventId: 'open', participating: true }]
  ]) {
    assert.equal((await app.call('db', { action: name, ...fields })).status, 401);
    assert.equal((await action(name, fields, await app.cookie('designer'))).status, 403);
    assert.equal((await app.call('db', { action: name, ...fields }, mj)).status, 428);
    assert.equal((await action(name, fields, mj, 'bad')).status, 428);
    assert.equal((await action(name, fields, mj, null)).status, 409);
  }
  await app.seed('players', players.filter(player => player.id !== 'p_alice'));
  assert.equal((await action('dismiss_notifications', { all: true })).status, 404);
  assert.equal((await action('set_event_participation', { eventId: 'open', participating: true })).status, 404);
});

test('Concurrent MJ inventory corrections still require a fresh revision and preserve other characters', async () => {
  const original = await app.read('players');
  const next = clone(original.value);
  const own = next.find(p => p.id === 'p_alice');
  own.inventory[0].qty -= 1;
  own.history.push({ ts: 104, type: 'item', text: 'Potion retirée', by: 'MJ' });
  const update = () => action('set', { key: 'players', value: next }, mj, original.version);
  const responses = await Promise.all([update(), update()]);
  assert.deepEqual(responses.map(response => response.status).sort(), [200, 409]);
  assert.equal(responses.find(response => response.status === 409).data.code, 'VERSION_CONFLICT');
  assert.equal((await update()).status, 409);
  assert.deepEqual((await app.read('players')).value, next);
  const reloaded = await app.call('db', { action: 'get', key: 'players' }, alice);
  assert.deepEqual(reloaded.data.value, [own]);
});

test('Notification dismissal merges relevant masks and leaves history and other characters intact', async () => {
  const first = await action('dismiss_notifications', { timestamp: 102 });
  assert.equal(first.status, 200);
  assert.deepEqual(first.data.value.find(p => p.id === 'p_alice').notifDeleted, [101, 102]);
  const expected = clone(players);
  expected.find(player => player.id === 'p_alice').notifDeleted = [101, 102];
  assert.deepEqual((await app.read('players')).value, expected);
  const all = await action('dismiss_notifications', { all: true });
  assert.equal(all.status, 200);
  expected.find(player => player.id === 'p_alice').notifDeleted = [101, 102, 103];
  assert.deepEqual((await app.read('players')).value, expected);
  const reloaded = await app.call('db', { action: 'get', key: 'players' }, alice);
  assert.deepEqual(reloaded.data.value[0].notifDeleted, [101, 102, 103]);
  assert.deepEqual(reloaded.data.value[0].history, players.find(player => player.id === 'p_alice').history);
});

test('Invalid or stale notification commands cannot hide unknown, other-player or future entries', async () => {
  const original = await app.read('players');
  for (const fields of [
    {}, { timestamp: '102' }, { timestamp: -1 }, { timestamp: 2.5 }, { timestamp: 102, all: true },
    { all: false }, { all: true, pid: 'p_bob' }, { all: true, notifDeleted: [999] }
  ]) assert.equal((await action('dismiss_notifications', fields)).status, 400);
  assert.equal((await action('dismiss_notifications', { timestamp: 999 })).status, 404);
  assert.deepEqual(await app.read('players'), original);
  const newer = clone(players);
  newer.find(player => player.id === 'p_alice').history.push({ ts: 104, text: 'Nouvelle notification' });
  await app.seed('players', newer);
  assert.equal((await action('dismiss_notifications', { all: true }, mj, original.version)).status, 409);
  assert.deepEqual((await app.read('players')).value, newer);
});

test('Participation uses the linked character name and preserves all event attributes and other participants', async () => {
  const result = await action('set_event_participation', { eventId: 'open', participating: true });
  assert.equal(result.status, 200);
  assert.equal(result.data.key, 'events');
  const expected = clone(events);
  expected[0].inscrits.push('Personnage Alice');
  const stored = await app.read('events');
  assert.deepEqual(stored.value, expected);
  assert.equal(stored.version, result.data.version);
  assert.deepEqual(result.data.value, expected);
  const visible = (await app.call('db', { action: 'get', key: 'events' }, alice)).data.value;
  assert.equal(visible.some(event => event.id === 'hidden' || event.id === 'legacy-hidden'), false);
  assert.equal(visible[0].adminNotes, undefined);
  assert.deepEqual(visible[0].nested, { label: 'Visible' });
  assert.deepEqual(visible[0].inscrits, expected[0].inscrits);
  assert.equal(JSON.stringify(result.data).includes('Journal bob'), false);
  assert.deepEqual((await app.read('players')).value, players);
  const repeated = await action('set_event_participation', { eventId: 'open', participating: true });
  assert.equal(repeated.status, 200);
  assert.deepEqual((await app.read('events')).value, expected);
  const left = await action('set_event_participation', { eventId: 'open', participating: false });
  assert.equal(left.status, 200);
  assert.deepEqual((await app.read('events')).value, events);
});

test('Event restrictions reject hidden, past, undated, full and malformed participation requests', async () => {
  const original = await app.read('events');
  for (const fields of [
    { eventId: '', participating: true }, { eventId: 'open', participating: 1 },
    { eventId: 'open', participating: true, name: 'Bob' },
    { eventId: 'open', participating: true, pid: 'p_bob' },
    { eventId: 'open', participating: true, inscrits: [] },
    { eventId: 'open', participating: true, max: 99 }
  ]) assert.equal((await action('set_event_participation', fields)).status, 400);
  for (const eventId of ['absent', 'hidden', 'legacy-hidden']) {
    assert.equal((await action('set_event_participation', { eventId, participating: true })).status, 404);
  }
  for (const eventId of ['past', 'undated', 'full']) {
    assert.equal((await action('set_event_participation', { eventId, participating: true })).status, 409);
  }
  assert.deepEqual(await app.read('events'), original);
});

test('Linked staff can leave hidden and past events without disturbing anyone else', async () => {
  for (const eventId of ['hidden', 'past']) {
    assert.equal((await action('set_event_participation', { eventId, participating: false })).status, 200);
  }
  const expected = clone(events);
  for (const event of expected.filter(event => ['hidden', 'past'].includes(event.id))) event.inscrits = ['Bob'];
  assert.deepEqual((await app.read('events')).value, expected);
});

test('Homonymous characters cannot register or remove each other from legacy participant lists', async () => {
  players.find(player => player.id === 'p_bob').name = 'Personnage Alice';
  await app.seed('players', players);
  events[0] = { ...events[0], max: 3, inscrits: ['Personnage Alice', 'Autre participant'] };
  await app.seed('events', events);
  const original = await app.read('events');
  for (const cookie of [mj, admin]) {
    for (const participating of [true, false]) {
      const result = await action('set_event_participation', { eventId: 'open', participating }, cookie);
      assert.equal(result.status, 409);
      assert.equal(result.data.code, 'EVENT_UNAVAILABLE');
      assert.match(result.data.error, /Plusieurs personnages portent ton nom/);
      assert.deepEqual(await app.read('events'), original);
    }
  }
  assert.deepEqual((await app.read('players')).value, players);
});

test('A malformed stored participant list or capacity is rejected instead of being overwritten', async () => {
  for (const badFields of [{ inscrits: { Bob: true } }, { max: -1 }, { max: 1.5 }, { max: 'unknown' }]) {
    const malformed = [{ ...events[0], ...badFields }];
    await app.seed('events', malformed);
    const result = await action('set_event_participation', { eventId: 'open', participating: true });
    assert.equal(result.status, 409);
    assert.equal(result.data.code, 'EVENT_UNAVAILABLE');
    assert.deepEqual((await app.read('events')).value, malformed);
  }
});

test('Legacy event dates and canonical publication overrides remain usable', async () => {
  for (const eventId of ['legacy', 'republished']) {
    assert.equal((await action('set_event_participation', { eventId, participating: true })).status, 200);
  }
  const stored = (await app.read('events')).value;
  for (const eventId of ['legacy', 'republished']) {
    const event = stored.find(event => event.id === eventId);
    assert.deepEqual(event.inscrits, ['Personnage Alice']);
    assert.deepEqual({ ...event, inscrits: [] }, events.find(event => event.id === eventId));
  }
});

test('Two concurrent registrations cannot overbook the last place, and stale retries preserve the winner', async () => {
  await app.seed('events', [{ ...events[0], max: 1, inscrits: [] }]);
  const version = (await app.read('events')).version;
  const responses = await Promise.all([mj, admin].map(cookie => action('set_event_participation', { eventId: 'open', participating: true }, cookie, version)));
  assert.deepEqual(responses.map(response => response.status).sort(), [200, 409]);
  const winnerIndex = responses.findIndex(response => response.status === 200);
  const stored = await app.read('events');
  assert.deepEqual(stored.value[0].inscrits, [winnerIndex === 0 ? 'Personnage Alice' : 'Bob']);
  const loser = winnerIndex === 0 ? admin : mj;
  const retry = await action('set_event_participation', { eventId: 'open', participating: true }, loser);
  assert.equal(retry.status, 409);
  assert.equal(retry.data.code, 'EVENT_FULL');
  assert.deepEqual(await app.read('events'), stored);
});

test('Public event reads consistently filter unpublished events and staff notes while staff retains the originals', async () => {
  const expectedIds = events.filter(event => !['hidden', 'legacy-hidden'].includes(event.id)).map(event => event.id);
  for (const cookie of [undefined, alice]) {
    const read = await app.call('db', { action: 'get', key: 'events' }, cookie);
    const bundle = await app.call('db', { action: 'get_public_bundle' }, cookie);
    assert.deepEqual(read.data.value.map(event => event.id), expectedIds);
    assert.deepEqual(bundle.data.data.events, read.data.value);
    assert.equal(read.data.value[0].adminNotes, undefined);
    assert.deepEqual(read.data.value[0].nested, { label: 'Visible' });
    assert.equal(read.data.version, (await app.read('events')).version);
  }
  for (const id of ['admin', 'mj', 'designer']) {
    const cookie = await app.cookie(id);
    const read = await app.call('db', { action: 'get', key: 'events' }, cookie);
    const all = await app.call('db', { action: 'get_all' }, cookie);
    assert.deepEqual(read.data.value, events);
    assert.deepEqual(all.data.data.events, events);
  }
});

test('Dedicated actions do not open generic player/event writes or accept revoked sessions', async () => {
  for (const key of ['players', 'events']) {
    const original = await app.read(key);
    assert.equal((await app.call('db', { action: 'set', key, value: [], expectedVersion: original.version }, alice)).status, 403);
    assert.deepEqual(await app.read(key), original);
  }
  const { value: accounts } = await app.read('accounts');
  accounts.find(account => account.id === 'mj').sessionVersion++;
  accounts.find(account => account.id === 'alice').sessionVersion++;
  await app.seed('accounts', accounts);
  assert.equal((await action('consume_own_item', { itemId: 'potion' }, alice)).status, 401);
  assert.equal((await action('consume_own_item', { itemId: 'potion' }, mj)).status, 401);
  assert.equal((await action('dismiss_notifications', { all: true })).status, 401);
  assert.equal((await action('set_event_participation', { eventId: 'open', participating: true })).status, 401);
  assert.deepEqual((await app.read('players')).value, players);
  assert.deepEqual((await app.read('events')).value, events);
  assert.deepEqual(app.errors, []);
});
