'use strict';

const { test } = require('node:test');
const { createHash } = require('node:crypto');
const { stagePart, takeVideo } = require('../netlify/functions/_shared/horibot-video');
const assert = require('node:assert/strict');
const { run, StudioError, MAX_REQUEST } = require('../netlify/functions/_shared/horibot');

const guildId = '123456789012345678';
const appId = '223456789012345678';
const channelId = '323456789012345678';
const messageId = '423456789012345678';
const otherId = '523456789012345678';
const categoryId = '623456789012345678';
const env = { DISCORD_GUILD_ID: guildId, DISCORD_APPLICATION_ID: appId, DISCORD_BOT_TOKEN: 'test-local' };
const channel = { id: channelId, guild_id: guildId, name: 'annonces', type: 5, parent_id: categoryId };
const embed = { title: 'Une aurore', description: 'Le jour se lève.', color: 0x112233, footer: { text: 'NP' } };
const publish = {
  action: 'publish', confirm: true, nonce: '12345678901234567890', channelId, embed, everyone: false, userIds: []
};
const routes = {
  '/users/@me': { id: appId, username: 'NP', bot: true },
  ['/guilds/' + guildId]: { id: guildId, name: 'Nuages Polaires' },
  ['/guilds/' + guildId + '/channels']: [
    channel, { type: 4, name: 'Serveur', id: categoryId, position: 0 },
    { type: 0, name: 'accueil', id: otherId }, { ...channel, type: 2 },
    { ...channel, type: 15 }, { ...channel, type: 11 }, { ...channel, guild_id: otherId }
  ],
  ['/channels/' + channelId]: channel,
  ['/channels/' + channelId + '/messages']: { id: messageId, channel_id: channelId, author: { id: appId } }
};

function mockDiscord(replacements = {}) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, ...init });
    const root = 'https://discord.com/api/v10';
    assert.ok(url.startsWith(root));
    assert.equal(init.redirect, 'error');
    assert.equal(init.headers.Authorization, 'Bot ' + env.DISCORD_BOT_TOKEN);
    const path = url.slice(root.length);
    const result = replacements[path] ?? routes[path];
    if (result instanceof Error) throw result;
    return result instanceof Response ? result : Response.json(result);
  };
  return { calls, fetchImpl, env };
}

test('liste triée des salons textuels et d’annonces du seul serveur configuré', async () => {
  const discord = mockDiscord();
  assert.deepEqual(await run({ action: 'channels', guildId: otherId, token: 'ignored' }, discord), {
    ok: true, guild: { id: guildId, name: 'Nuages Polaires' }, bot: { id: appId, name: 'NP' },
    channels: [{ id: otherId, name: 'accueil', category: '' }, { id: channelId, name: 'annonces', category: 'Serveur' }]
  });
  assert.equal(discord.calls.length, 3);
  assert.ok(discord.calls.every(call => call.method === 'GET'));
});

test('aucune requête pour un brouillon non confirmé, mal formé ou sans configuration', async () => {
  const discord = mockDiscord();
  await assert.rejects(run(publish, { ...discord, env: {} }), { status: 503 });
  const png = 'data:image/png;base64,';
  for (const changes of [
    { action: 'send' }, { confirm: 1 }, { nonce: '12' }, { nonce: '1'.repeat(25) },
    { channelId: '../../test' }, { everyone: 'true' }, { everyone: true, userIds: [otherId] },
    { userIds: [otherId + '> @everyone'] }, { userIds: Array(11).fill(otherId) },
    { embed: null }, { embed: { ...embed, color: -1 } }, { embed: { ...embed, title: '', description: ' ' } },
    { embed: { ...embed, title: 'x'.repeat(257) } }, { embed: { ...embed, description: 'x'.repeat(4097) } },
    { embed: { ...embed, footer: { text: 'x'.repeat(2049) } } },
    { embed: { ...embed, description: 'x'.repeat(4000), footer: { text: 'x'.repeat(2000) } } },
    { embed: { ...embed, image: { url: 'http://example.invalid' } } },
    { embed: { ...embed, image: { url: 'https://user:pass@example.invalid' } } },
    { file: { name: '../visuel.png', data: png } }, { file: { name: 'visuel.png', data: png + 'iVBORw0KGgo=!' } },
    { file: { name: 'visuel.png', data: png + 'Ym9uam91cg==' } },
    { file: { name: 'visuel.png', data: png + 'A'.repeat(4 * 1024 * 1024 + 4) } }
  ]) await assert.rejects(run({ ...publish, ...changes }, discord), error =>
    error instanceof StudioError && [400, 413].includes(error.status));
  assert.equal(discord.calls.length, 0);
});

test('blocage avant tout envoi si l’application, le serveur, le salon ou son type diffèrent', async () => {
  for (const response of [
    { '/users/@me': { ...routes['/users/@me'], id: otherId } },
    { '/users/@me': { ...routes['/users/@me'], bot: false } },
    ...[{ guild_id: otherId }, { id: otherId }, { type: 15 }, { type: 1 }].map(diff =>
      ({ ['/channels/' + channelId]: { ...channel, ...diff } }))
  ]) {
    const discord = mockDiscord(response);
    await assert.rejects(run(publish, discord), StudioError);
    assert.ok(discord.calls.every(call => call.method === 'GET'));
  }
});

test('mentions limitées à la sélection, contenu reconstruit, nonce et lien de confirmation', async () => {
  const image = { url: 'https://example.invalid/aurore.png' };
  for (const [changes, content, mentions] of [
    [{}, undefined, { parse: [], users: [] }],
    [{ everyone: true }, '@everyone', { parse: ['everyone'] }],
    [{ userIds: [otherId, otherId] }, '<@' + otherId + '>', { parse: [], users: [otherId] }]
  ]) {
    const discord = mockDiscord();
    const result = await run({
      ...publish, ...changes, content: '@everyone', allowed_mentions: { parse: ['roles'] },
      embed: { ...embed, image, url: 'https://example.invalid/ignored' }
    }, discord);
    assert.deepEqual(result, { ok: true, url: 'https://discord.com/channels/' + [guildId, channelId, messageId].join('/'), id: messageId });
    assert.deepEqual(discord.calls.map(call => call.method), ['GET', 'GET', 'POST']);
    const body = JSON.parse(discord.calls.at(-1).body);
    assert.equal(body.content, content);
    assert.deepEqual(body.allowed_mentions, mentions);
    assert.deepEqual(body.embeds, [{ ...embed, image }]);
    assert.equal(body.nonce, publish.nonce);
    assert.equal(body.enforce_nonce, true);
  }
});

test('le fichier joint utilise FormData, son type MIME et le lien attachment correspondant', async () => {
  for (const [name, type, signature] of [
    ['visuel.png', 'image/png', '89504e470d0a1a0a'], ['visuel.jpg', 'image/jpeg', 'ffd8ff'],
    ['visuel.webp', 'image/webp', '524946460000000057454250']
  ]) {
    const discord = mockDiscord();
    const data = 'data:' + type + ';base64,' + Buffer.from(signature, 'hex').toString('base64');
    await run({ ...publish, file: { name, data } }, discord);
    const { headers, body } = discord.calls.at(-1);
    assert.equal(headers['Content-Type'], undefined);
    assert.ok(body instanceof FormData);
    const message = JSON.parse(body.get('payload_json'));
    assert.equal(message.embeds[0].image.url, 'attachment://' + name);
    assert.deepEqual(message.attachments, [{ id: 0, filename: name }]);
    assert.equal(body.get('files[0]').type, type);
    assert.equal(body.get('files[0]').name, name);
  }
});

test('aucune répétition automatique ni fuite de détail Discord après un incident', async () => {
  for (const error of [new Error(env.DISCORD_BOT_TOKEN), new Response(env.DISCORD_BOT_TOKEN, { status: 429 }),
    new Response('non-JSON'), { id: otherId, channel_id: otherId }]) {
    const discord = mockDiscord({ ['/channels/' + channelId + '/messages']: error });
    await assert.rejects(run(publish, discord), e => e instanceof StudioError && !e.message.includes(env.DISCORD_BOT_TOKEN));
    assert.deepEqual(discord.calls.map(call => call.method), ['GET', 'GET', 'POST']);
  }
});

function mockStore() {
  const rows = new Map();
  return {
    rows,
    async set(key, blob, { metadata }) { rows.set(key, { metadata, data: await blob.arrayBuffer() }); },
    async getWithMetadata(key) { return rows.get(key) || null; },
    async delete(key) { rows.delete(key); }
  };
}

function videoUpload() {
  const size = 8632504;
  const bytes = Buffer.alloc(size, 42);
  bytes.writeUInt32BE(32, 0);
  bytes.write('ftypisom', 4);
  const video = { sha256: createHash('sha256').update(bytes).digest('hex'), size };
  const parts = [];
  const chunk = 3 * 1024 * 1024;
  for (let i = 0; i < size; i += chunk) {
    const data = bytes.subarray(i, i + chunk).toString('base64');
    parts.push({ action: 'video-part', index: parts.length, video, data });
  }
  return { bytes, video, parts };
}

test('vidéo : vérification des fragments, du compte, de la durée de validité et de l’intégrité', async () => {
  const store = mockStore();
  const { video, parts } = videoUpload();
  for (const changes of [
    { index: -1 }, { index: 3 }, { data: 'AAAA' }, { index: '0' },
    { video: { ...video, sha256: '../test' } }, { video: { ...video, size: 10485761 } },
    { data: Buffer.alloc(3 * 1024 * 1024).toString('base64') }
  ]) await assert.rejects(stagePart(store, 'a', { ...parts[0], ...changes }), StudioError);
  assert.equal(store.rows.size, 0);
  await stagePart(store, 'a', parts[0]);
  await assert.rejects(takeVideo(store, 'a', video), { status: 409 });
  await stagePart(store, 'a', parts[1]);
  await stagePart(store, 'a', parts[2]);
  await assert.rejects(takeVideo(store, 'b', video), { status: 409 });
  const first = [...store.rows.values()][0];
  new Uint8Array(first.data)[100] ^= 1;
  await assert.rejects(takeVideo(store, 'a', video), { status: 400 });
  first.metadata.expires = Date.now() - 1;
  await assert.rejects(takeVideo(store, 'a', video), { status: 409 });
});

test('vidéo : pas d’envoi partiel, MP4 unique sans image, aucune mention et contrôle du retour Discord', async () => {
  const { bytes, video, parts } = videoUpload();
  const store = mockStore();
  const target = '/channels/' + channelId + '/messages';
  const discord = mockDiscord({ [target]: { ...routes[target], attachments: [{ filename: 'teaser.mp4', size: video.size }] } });
  const body = { ...publish, video };
  const deps = { ...discord, readVideo: v => takeVideo(store, 'admin', v) };
  await assert.rejects(run(body, discord), { status: 400 });
  await assert.rejects(run(body, deps), { status: 409 });
  for (const part of parts) {
    assert.ok(Buffer.byteLength(JSON.stringify(part)) <= MAX_REQUEST);
    await stagePart(store, 'admin', part);
  }
  await assert.rejects(run({ ...body, file: {} }, deps), { status: 400 });
  await assert.rejects(run({ ...body, embed: { ...embed, image: { url: 'https://example.invalid/i' } } }, deps), { status: 400 });
  assert.equal(discord.calls.length, 0);
  assert.equal((await run(body, deps)).id, messageId);
  assert.equal(store.rows.size, 0);
  const posts = discord.calls.filter(c => c.method === 'POST');
  assert.equal(posts.length, 1);
  const file = posts[0].body.get('files[0]');
  assert.equal(file.type, 'video/mp4');
  assert.ok(Buffer.from(await file.arrayBuffer()).equals(bytes));
  const message = JSON.parse(posts[0].body.get('payload_json'));
  assert.deepEqual(message.attachments, [{ id: 0, filename: 'teaser.mp4' }]);
  assert.deepEqual(message.allowed_mentions, { parse: [], users: [] });
  assert.deepEqual(message.embeds, [embed]);
  assert.equal(message.enforce_nonce, true);
  assert.equal(message.content, undefined);
  const missing = mockDiscord();
  await assert.rejects(run(body, { ...missing, readVideo: async () => bytes }), /vidéo non confirmée/);
  assert.equal(missing.calls.filter(call => call.method === 'POST').length, 1);
});

test('la fonction Compagnon exige un POST JSON de même origine et une session admin active', async t => {
  const origin = 'https://studio.invalid';
  for (const [key, value] of Object.entries({ ...env, NP_SITE_URL: origin, NP_JWT_SECRET: 'a'.repeat(40) })) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous; });
  }
  const { companion } = require('../netlify/functions/db');
  const { handler } = require('../netlify/functions/_shared/horibot-handler');
  const fetch = t.mock.method(globalThis, 'fetch', mockDiscord().fetchImpl);
  let caller;
  t.mock.method(companion, 'resolveCaller', async () => caller);
  const event = {
    httpMethod: 'POST', headers: { origin, 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ action: 'channels' })
  };
  for (const [changes, status] of [
    [{ httpMethod: 'GET' }, 405], [{ headers: { ...event.headers, origin: 'https://autre.invalid' } }, 403],
    [{ headers: { origin, 'content-type': 'text/plain' } }, 415], [{ body: 'x'.repeat(MAX_REQUEST + 1) }, 413],
    [{}, 401]
  ]) assert.equal((await handler({ ...event, ...changes })).statusCode, status);
  for (const role of ['player', 'mj']) {
    caller = { role };
    assert.equal((await handler({ ...event, body: JSON.stringify({ action: 'access' }) })).statusCode, 403);
    assert.equal((await handler(event)).statusCode, 403);
    assert.equal((await handler({ ...event, body: JSON.stringify(publish) })).statusCode, 403);
    assert.equal((await handler({ ...event, body: '{"action":"video-part"}' })).statusCode, 403);
  }
  caller = { role: 'admin' };
  assert.equal((await handler({ ...event, body: '{' })).statusCode, 400);
  const access = await handler({ ...event, body: JSON.stringify({ action: 'access' }) });
  assert.equal(access.statusCode, 200);
  assert.deepEqual(JSON.parse(access.body), { ok: true });
  assert.equal(fetch.mock.callCount(), 0);
  const result = await handler(event);
  assert.equal(result.statusCode, 200);
  assert.equal(result.headers['Cache-Control'], 'no-store');
  assert.equal(JSON.parse(result.body).guild.id, guildId);
  assert.equal(JSON.parse(result.body).videoUpload, true);
  assert.ok(!result.body.includes(env.DISCORD_BOT_TOKEN));
  assert.equal((await handler({ ...event, body: JSON.stringify(publish) })).statusCode, 200);
  const { default: entry } = await import('../netlify/functions/horibot.mjs');
  const response = await entry(new Request(origin + '/.netlify/functions/horibot', {
    method: 'POST', headers: event.headers, body: event.body
  }));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).videoUpload, true);
});
