'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { StudioError } = require('../netlify/functions/_shared/horibot');
const { run } = require('../netlify/functions/_shared/np-forums');
const atlas = require('../netlify/functions/_shared/np-lieux.json');

const guildId = '123456789012345678';
const appId = '223456789012345678';
const playerId = '323456789012345678';
const categoryId = '423456789012345678';
const botRole = '723456789012345678';
const env = { DISCORD_GUILD_ID: guildId, DISCORD_APPLICATION_ID: appId, DISCORD_BOT_TOKEN: 'test-local' };
const forumNames = ['⌈🏛️⌋-cité-en-ruines', '⌈🌳⌋-forêt-calme', '⌈🌿⌋-marais-crasseux', '⌈🏜️⌋-canyon'];
const canonical = id => 'https://discord.com/channels/' + guildId + '/' + id;

function mockStore() {
  const values = new Map();
  return {
    async get(key) { return structuredClone(values.get(key) ?? null); },
    async setJSON(key, value, options = {}) {
      if (options.onlyIfNew && values.has(key)) return { modified: false };
      values.set(key, structuredClone(value));
      return { modified: true };
    },
    async delete(key) { values.delete(key); }
  };
}

function mockServer({ botPermissions = '8' } = {}) {
  const guildPath = '/guilds/' + guildId;
  const bot = { id: appId, username: 'NP', bot: true };
  const category = { type: 4, name: '[✒️Salons RP✒️]', id: categoryId, guild_id: guildId };
  const forums = forumNames.map((name, i) => ({
    name, guild_id: guildId, id: String(500000000000000000n + BigInt(i)), type: 15, parent_id: categoryId,
    permission_overwrites: [{ id: guildId, type: 0, allow: '0', deny: '1024' },
      { id: appId, type: 1, allow: '1024', deny: '0' }]
  }));
  const threads = [], messages = new Map(), writes = [], unexpected = [];
  const store = mockStore();
  function addPost(forum, name, content, author = bot) {
    const id = String(600000000000000000n + BigInt(threads.length));
    const thread = { type: 11, guild_id: guildId, parent_id: forum.id, id, owner_id: author.id, name,
      thread_metadata: { archived: false, locked: false }, message_count: 1 };
    const message = { id, channel_id: id, author, content, type: 0 };
    threads.push(thread);
    messages.set(id, message);
    return { ...thread, message };
  }
  async function fetchImpl(url, options = {}) {
    const { method = 'GET', body } = options;
    const { origin, pathname } = new URL(url);
    const path = pathname.replace(/^\/api\/v10/, '');
    if (origin !== 'https://discord.com' || new Headers(options.headers).get('authorization') !== 'Bot ' + env.DISCORD_BOT_TOKEN) {
      unexpected.push('Hôte ou authentification incorrecte');
      return Response.json({}, { status: 401 });
    }
    const input = body ? JSON.parse(body) : null;
    if (method !== 'GET') writes.push({ path, method, input });
    const [, resource, id, action, messageId] = path.split('/');
    const thread = threads.find(t => t.id === id);
    const forum = forums.find(f => f.id === id);
    if (method === 'GET') {
      if (path === '/users/@me') return Response.json(bot);
      if (path === guildPath + '/channels') return Response.json([category, ...forums]);
      if (path === guildPath + '/threads/active') return Response.json({ threads, members: [], has_more: false });
      if (path === guildPath) return Response.json({ id: guildId, name: 'Nuages Polaires',
        roles: [{ id: guildId, name: '@everyone', permissions: '0' }, { id: botRole, name: 'Bot', permissions: botPermissions }] });
      if (path === guildPath + '/members/' + appId) return Response.json({ user: bot, roles: [botRole] });
      if (resource === 'channels' && !action && (thread || forum)) return Response.json(thread || forum);
      if (thread && path === '/channels/' + id + '/messages/' + id) return Response.json(messages.get(id));
    }
    if (method === 'POST' && forum && path === '/channels/' + id + '/threads') {
      return Response.json(addPost(forum, input.name, input.message.content), { status: 201 });
    }
    if (method === 'PATCH' && thread && messageId === id && path === '/channels/' + id + '/messages/' + id) {
      const message = messages.get(id);
      message.content = input.content;
      message.components = input.components;
      return Response.json(message);
    }
    unexpected.push(method + ' ' + path);
    return Response.json({}, { status: 404 });
  }
  const status = () => run({ action: 'forums-status' }, { env, fetchImpl, store });
  const step = () => run({ action: 'forums-step' }, { env, fetchImpl, store });
  return { forums, threads, messages, writes, unexpected, addPost, status, step, env, fetchImpl, store };
}

test('forums RP · contrôle sans publication, reprise puis quinze fiches NP avec 34 sorties sans mention', async () => {
  const server = mockServer();
  const { forums, writes, threads, messages } = server;
  // Un message du joueur a le même titre que le lieu à créer.
  const original = server.addPost(forums[0], 'Place centrale', 'Message du joueur', { id: playerId, bot: false });
  const initial = await server.status();
  assert.equal(initial.ok, true);
  assert.equal(initial.total, 15);
  assert.equal(initial.created, 0);
  assert.equal(initial.done, false);
  assert.equal(writes.length, 0);

  let progress = initial;
  for (let i = 0; i < 45 && !progress.done; i++) {
    const before = writes.length;
    progress = await server.step();
    assert.ok(writes.length <= before + 1);
    if (i === 6) {
      const checkpoint = writes.length;
      const resumed = await server.status();
      assert.equal(resumed.created, progress.created);
      assert.equal(writes.length, checkpoint);
    }
  }
  assert.equal(progress.done, true);
  assert.equal(progress.created, 15);
  assert.equal(progress.linked, 15);
  assert.equal(progress.places.length, 15);
  assert.equal(progress.forums.length, 4);
  assert.equal(writes.filter(w => w.method === 'POST').length, 15);
  assert.equal(threads.length, 16);
  assert.equal(messages.get(original.id).content, 'Message du joueur');
  assert.ok(writes.every(w => !w.path.includes(original.id)));
  for (const { method, input } of writes) {
    const message = method === 'POST' ? input.message : input;
    assert.deepEqual(message.allowed_mentions.parse, []);
    assert.equal(message.allowed_mentions.users?.length ?? 0, 0);
    assert.equal(message.allowed_mentions.roles?.length ?? 0, 0);
    assert.doesNotMatch(message.content, /@everyone|@here|<@/);
  }
  const targets = new Map();
  for (const [i, region] of atlas.entries()) {
    for (const place of region.lieux) {
      const found = threads.filter(t => t.name === place.name && t.owner_id === appId && t.parent_id === forums[i].id);
      assert.equal(found.length, 1, place.name);
      const url = canonical(found[0].id);
      assert.ok(progress.places.some(p => p.name === place.name && p.linked && p.url === url));
      targets.set(place.key, found[0].id);
    }
  }
  let links = 0;
  for (const place of atlas.flatMap(f => f.lieux)) {
    const { content, author, components } = messages.get(targets.get(place.key));
    assert.equal(author.id, appId);
    assert.ok(content.includes(place.accroche));
    assert.doesNotMatch(content, /https:/);
    assert.ok(components.length <= 5 && components.every(row => row.type === 1 && row.components.length <= 2));
    const buttons = components.flatMap(row => row.components);
    assert.ok(buttons.every(b => b.type === 2 && b.style === 5 && !b.custom_id));
    assert.deepEqual(buttons.map(b => b.label),place.sorties.map(s =>
      atlas.flatMap(f => f.lieux).find(p => p.key === s.key).name));
    const actual = buttons.map(b => b.url);
    const expected = place.sorties.map(s => canonical(targets.get(s.key)));
    assert.deepEqual(actual.sort(), expected.sort(), place.name);
    links += actual.length;
  }
  assert.equal(links, 34);
  const completed = writes.length;
  assert.equal((await server.status()).done, true);
  assert.equal((await server.step()).done, true);
  assert.equal(writes.length, completed);
  assert.deepEqual(server.unexpected, []);
});

test('forums RP · forum public ou mauvais type refusés avant tout envoi', async () => {
  for (const overrides of [{ permission_overwrites: [] }, { type: 0 }, { guild_id: playerId }]) {
    const server = mockServer();
    Object.assign(server.forums[0], overrides);
    await assert.rejects(server.step(), StudioError);
    assert.deepEqual(server.writes, []);
    assert.deepEqual(server.unexpected, []);
  }
});

test('forums RP · le droit de voir les forums ne suffit pas pour y créer les fiches', async () => {
  const server = mockServer({ botPermissions: '0' });
  await assert.rejects(server.step(), StudioError);
  assert.deepEqual(server.writes, []);
  assert.deepEqual(server.unexpected, []);
});

test('forums RP · un verrou détenu par une autre exécution interdit tout envoi et reste en place', async () => {
  const server = mockServer();
  let claims = 0, releases = 0;
  server.store.setJSON = async (key, value, options) => {
    if (options?.onlyIfNew === true) claims++;
    return { modified: false };
  };
  server.store.delete = async () => { releases++; };
  await assert.rejects(server.step(), StudioError);
  assert.equal(claims, 1);
  assert.equal(releases, 0);
  assert.deepEqual(server.writes, []);
  assert.deepEqual(server.unexpected, []);
});

test('forums RP · réponse Discord perdue après création, reprise sans deuxième publication du lieu', async () => {
  const server = mockServer();
  let interrupted = false;
  const fetchImpl = async (url, options) => {
    const response = await server.fetchImpl(url, options);
    if (!interrupted && options?.method === 'POST') {
      interrupted = true;
      throw new Error('Connexion interrompue après réception par Discord');
    }
    return response;
  };
  await assert.rejects(run({ action: 'forums-step' }, { ...server, fetchImpl }), StudioError);
  assert.equal(interrupted, true);
  assert.equal(server.threads.length, 1);
  const first = server.threads[0];
  await server.step();
  assert.equal(server.threads.filter(t => t.name === first.name).length, 1);
  assert.deepEqual(server.unexpected, []);
});

test('forums RP · le navigateur ne peut imposer ni salon, ni contenu, ni mention', async () => {
  const server = mockServer();
  for (const extra of [{ channelId: playerId }, { content: 'Autre texte' }, { allowed_mentions: { parse: ['everyone'] } }]) {
    await assert.rejects(run({ action: 'forums-step', ...extra }, server), { status: 400 });
  }
  assert.deepEqual(server.writes, []);
});

test('forums RP · temporisation Discord avant la limite et après un refus, reprise sans doublon', async () => {
  const server = mockServer();
  let limited = true;
  const fetchImpl = async (url, opts) => {
    if (url.endsWith('/threads/active')) {
      if (limited) return Response.json({ retry_after: 12.5 }, { status: 429 });
      const response = await server.fetchImpl(url,opts);
      response.headers.set('X-RateLimit-Remaining','0');
      response.headers.set('X-RateLimit-Reset-After','5.2');
      return response;
    }
    return server.fetchImpl(url,opts);
  };
  const step = () => run({action:'forums-step'}, { ...server, fetchImpl });
  await assert.rejects(step(),e => e.status === 429 && e.retryMs >= 12500);
  assert.equal(server.writes.length,0);
  limited = false;
  assert.ok((await step()).delayMs >= 5200);
  assert.equal(server.writes.length,1);
});

test('forums RP · si le texte ou l’auteur du premier message change, aucun lien ne remplace le message', async () => {
  for (const changes of [{ content: 'Autre texte du MJ' }, { author: { id: playerId, bot: false } }]) {
    const server = mockServer();
    for (let i = 0; i < 15; i++) await server.step();
    const original = server.messages.get(server.threads[0].id);
    Object.assign(original, changes);
    const before = structuredClone(original);
    await assert.rejects(server.step(), { status: 409 });
    assert.equal(server.writes.length, 15);
    assert.deepEqual(server.messages.get(before.id), before);
    assert.deepEqual(server.unexpected, []);
  }
});
