'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { generateKeyPairSync, sign } = require('node:crypto');
const { readScene, sendApproved, registerGuildCommand } = require('../netlify/functions/_shared/mj-discord');

const guildId = '123456789012345678';
const channelId = '223456789012345678';
const appId = '323456789012345678';
const playerId = '423456789012345678';
const draftId = '523456789012345678';
const otherGuild = '623456789012345678';
const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const env = {
  DISCORD_PUBLIC_KEY: publicKey.export({ format: 'der', type: 'spki' }).subarray(-32).toString('hex'),
  DISCORD_APPLICATION_ID: appId, DISCORD_GUILD_ID: guildId, DISCORD_BOT_TOKEN: 'test-bot',
  NP_SITE_URL: 'https://exemple.invalid'
};
const previous = {};
let handle;

before(async () => {
  for (const [key, value] of Object.entries(env)) {
    previous[key] = process.env[key];
    process.env[key] = value;
  }
  ({ handleDiscordRequest: handle } = await import('../netlify/functions/discord-mj.mjs'));
});
after(() => {
  for (const [key, value] of Object.entries(previous)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

function request(payload, options = {}) {
  const body = JSON.stringify(payload);
  const timestamp = String(options.timestamp ?? Math.floor(Date.now() / 1000));
  const signature = sign(null, Buffer.from(timestamp + body), privateKey).toString('hex');
  return new Request('https://exemple.invalid/.netlify/functions/discord-mj', {
    method: 'POST', body,
    headers: { 'X-Signature-Ed25519': options.signature ?? signature, 'X-Signature-Timestamp': timestamp }
  });
}

function command() {
  return {
    type: 2, id: draftId, application_id: appId, guild_id: guildId, channel_id: channelId,
    channel: { name: 'lac-polaire' }, member: { user: { id: playerId }, permissions: '8' },
    data: { name: 'mj', type: 1, options: [{ name: 'consigne', type: 3, value: 'Le givre fond.' }] },
    token: 'interaction-token-test'
  };
}

test('PING exige une signature valide et une requête récente', async () => {
  assert.deepEqual(await (await handle(request({ type: 1 }))).json(), { type: 1 });
  assert.equal((await handle(request({ type: 1 }, { signature: '0'.repeat(128) }))).status, 401);
  const timestamp = Math.floor(Date.now() / 1000) - 320;
  assert.equal((await handle(request({ type: 1 }, { timestamp }))).status, 401);
});

test('une commande hors serveur, en DM, sans droit admin ou pour une autre app reste privée et sans effet', async () => {
  for (const changes of [
    { guild_id: otherGuild }, { guild_id: undefined }, { application_id: otherGuild },
    { member: { user: { id: playerId }, permissions: '2048' } }
  ]) {
    const response = await handle(request({ ...command(), ...changes }));
    const reply = await response.json();
    assert.equal(reply.type, 4);
    assert.equal(reply.data.flags, 64);
  }
});

test('la commande accuse réception immédiatement même si la mise en file attend', async t => {
  let release, work, saved;
  const queue = new Promise(resolve => { release = resolve; });
  const fetch = t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, 'https://discord.com/api/v10/webhooks/' + appId + '/interaction-token-test/messages/@original');
    assert.equal(init.method, 'PATCH');
    assert.match(JSON.parse(init.body).content, /Demande enregistrée/);
    assert.match(JSON.parse(init.body).content, new RegExp('brouillon=' + draftId + '#panel-mj'));
    return Response.json({});
  });
  const scene = command();
  scene.channel.id = channelId;
  delete scene.channel_id;
  const response = await handle(request(scene), { waitUntil(task) { work = task; } }, async job => {
    saved = job;
    await queue;
  });
  assert.deepEqual(await response.json(), { type: 5, data: { flags: 64 } });
  assert.deepEqual(saved, { id: draftId, guildId, channelId, channelName: 'lac-polaire',
    requestedBy: playerId, instruction: 'Le givre fond.' });
  assert.equal(fetch.mock.callCount(), 0);
  release();
  await work;
  assert.equal(fetch.mock.callCount(), 1);
  const headers = fetch.mock.calls[0].arguments[1].headers;
  assert.match(headers['User-Agent'], /^DiscordBot \(https:\/\/.+, [\d.]+\)$/);
  assert.equal(headers.Authorization, undefined);
});

test('un échec de mise en file est signalé dans la réponse privée', async t => {
  let work, message;
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    message = JSON.parse(init.body).content;
    return Response.json({});
  });
  await handle(request(command()), { waitUntil(task) { work = task; } },
    async () => { throw new Error('test'); });
  await work;
  assert.match(message, /n’a pas confirmé/);
});

function channel() { return Response.json({ id: channelId, guild_id: guildId }); }
function sceneMessage(id, extras) {
  return { id: String(BigInt(draftId) + BigInt(id)), channel_id: channelId, type: 0,
    author: { id: playerId, username: 'Joueur' }, content: 'RP ' + id, ...extras };
}

test('l’historique prend les textes des joueurs dans le salon, entre les deux repères', async t => {
  const after = String(BigInt(draftId) - 10n);
  const fetch = t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(init.headers.Authorization, 'Bot test-bot');
    if (url.endsWith('/channels/' + channelId)) return channel();
    assert.equal(url, 'https://discord.com/api/v10/channels/' + channelId + '/messages?limit=50&before=' + draftId);
    return Response.json([
      sceneMessage(0), sceneMessage(-1, { member: { nick: 'Aurore' }, type: 19 }),
      sceneMessage(-2, { webhook_id: appId }), sceneMessage(-3, { type: 7 }),
      sceneMessage(-4, { author: { bot: true } }), sceneMessage(-5, { content: '' }),
      sceneMessage(-6, { channel_id: otherGuild }), sceneMessage(-7, {content:'RP -7 // je reviens'}),
      sceneMessage(-8, {content:'(( Pause ))'}), sceneMessage(-9, {content:'// Pause'}), sceneMessage(-10)
    ]);
  });
  assert.deepEqual(await readScene({ guildId, channelId, before: draftId, after }), [
    { id: sceneMessage(-7).id, author: 'Joueur', authorId: playerId, content: 'RP -7' },
    { id: sceneMessage(-1).id, author: 'Aurore', authorAliases: ['Joueur'], authorId: playerId, content: 'RP -1' }
  ]);
  assert.equal(fetch.mock.callCount(), 2);
});

test('des robots très actifs ne masquent pas le dernier tour de RP et la lecture reste bornée', async t => {
  const cursors = [];
  t.mock.method(globalThis, 'fetch', async url => {
    if (url.endsWith('/channels/' + channelId)) return channel();
    if (url.endsWith('/members/' + playerId)) return Response.json({ user: { id: playerId }, nick: null });
    cursors.push(new URL(url).searchParams.get('before'));
    const page = cursors.length;
    return Response.json(Array.from({ length: 50 }, (_, index) =>
      sceneMessage(-((page - 1) * 50 + index + 1), page === 2 ? {} : { author: { bot: true } })));
  });
  const scene = await readScene({guildId, channelId, before:draftId});
  assert.deepEqual(cursors, [draftId, sceneMessage(-50).id]);
  assert.equal(scene.length, 40);
  assert.equal(scene[0].content, 'RP -90');
  assert.equal(scene[39].content, 'RP -51');
  cursors.length = 0;
  const next = await readScene({guildId, channelId, before:draftId, after:sceneMessage(-42).id});
  assert.deepEqual(next, []);
  assert.deepEqual(cursors, [draftId]);
});

test('les pseudos absents de l’historique sont résolus une fois pour chaque auteur du RP seulement', async t => {
  const author = { id: playerId, global_name: 'Alias', username: 'Compte' };
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (url.endsWith('/channels/' + channelId)) return channel();
    if (url.includes('/messages?')) return Response.json([
      sceneMessage(-1, { author }), sceneMessage(-2, { author }),
      sceneMessage(-3, { author: { id: appId, bot: true } }),
      sceneMessage(-4, { author: { id: otherGuild }, content: '(( HRP ))' }),
      sceneMessage(-5, { author: { id: draftId }, webhook_id: appId })
    ]);
    calls.push([url, init.method, init.headers.Authorization]);
    return Response.json({ user: { id: playerId }, nick: '[RP] Iris' });
  });
  const scene = await readScene({ guildId, channelId, before: draftId });
  assert.deepEqual(calls, [['https://discord.com/api/v10/guilds/' + guildId + '/members/' + playerId, 'GET', 'Bot test-bot']]);
  assert.deepEqual(scene, [-2, -1].map(n => ({
    id: sceneMessage(n).id, authorId: playerId, author: '[RP] Iris', authorAliases: ['Alias', 'Compte'], content: 'RP ' + n
  })));
});

test('la recherche des pseudos privilégie huit auteurs récents et cesse dès la limitation Discord', async t => {
  const messages = Array.from({ length: 10 }, (_, i) =>
    sceneMessage(-i - 1, { author: { id: String(BigInt(playerId) + BigInt(i)), username: 'Compte' + i } }));
  const calls = [];
  const signals = new Set();
  let limited = false;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (url.endsWith('/channels/' + channelId)) return channel();
    if (url.includes('/messages?')) return Response.json(messages);
    const id = url.split('/').pop();
    calls.push(id);
    signals.add(init.signal);
    if (calls.length === 1) return new Response(null, { status: 404 });
    if (limited) return new Response(null, { status: 429 });
    return Response.json({ user: { id }, nick: 'Iris' });
  });
  const read = () => readScene({ guildId, channelId, before: draftId });
  const scene = await read();
  assert.deepEqual(calls, messages.slice(0, 8).map(m => m.author.id));
  assert.equal(signals.size, 1);
  assert.ok([...signals][0] instanceof AbortSignal);
  assert.equal(scene[0].author, 'Compte9');
  assert.equal(scene.at(-2).author, 'Iris');
  assert.equal(scene.at(-1).author, 'Compte0');
  calls.length = 0;
  limited = true;
  const fallback = await read();
  assert.deepEqual(calls, messages.slice(0, 2).map(m => m.author.id));
  assert.deepEqual(fallback.map(m => m.author), messages.map(m => m.author.username).reverse());
});

test('les erreurs Discord donnent au MJ un diagnostic sans contenu brut du service', async t => {
  let answer = () => Response.json([sceneMessage(-1, {content:''})]);
  t.mock.method(globalThis, 'fetch', async url => url.endsWith('/channels/' + channelId) ? channel() : answer());
  const scene = () => readScene({guildId, channelId, before:draftId});
  await assert.rejects(scene(), {panelMessage:/Message Content Intent/});
  answer = () => new Response('private debug text', {status:403});
  await assert.rejects(scene(), {panelMessage:/lire son historique/});
  await assert.rejects(sendApproved({guildId,channelId,id:draftId,content:'Texte relu'}), {panelMessage:/écrire dans ce salon/});
  answer = () => new Response('private debug text', {status:429, headers:{'retry-after':'6.2'}});
  await assert.rejects(scene(), {panelMessage:'Discord limite les demandes. Réessaie dans 7 s.'});
});

test('la publication utilise le texte validé, le nonce du brouillon et neutralise les mentions', async t => {
  const postId = '723456789012345678';
  const content = 'Le MJ répond à @everyone.';
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (init.method === 'GET') return channel();
    assert.equal(url, 'https://discord.com/api/v10/channels/' + channelId + '/messages');
    assert.equal(init.method, 'POST');
    assert.deepEqual(JSON.parse(init.body), { content, allowed_mentions: { parse: [] }, nonce: draftId, enforce_nonce: true });
    return Response.json({ id: postId, channel_id: channelId });
  });
  assert.deepEqual(await sendApproved({ id: draftId, guildId, channelId, content }), { id: postId });
});

test('les refus certains restent distincts des envois au résultat indéterminé', async t => {
  const job = { id: draftId, guildId, channelId, content: 'RP' };
  let answer = () => channel();
  const fetch = t.mock.method(globalThis, 'fetch', (url, init) => answer(url, init));
  await assert.rejects(sendApproved({ ...job, content: 'a'.repeat(2001) }), { definitelyNotSent: true });
  await assert.rejects(sendApproved({ ...job, guildId: otherGuild }), { definitelyNotSent: true });
  assert.equal(fetch.mock.callCount(), 0);
  answer = () => Response.json({ id: channelId, guild_id: otherGuild });
  await assert.rejects(sendApproved(job), { definitelyNotSent: true });
  assert.equal(fetch.mock.callCount(), 1);
  for (const [status, definitelyNotSent] of [[403, true], [429, true], [502, false], [408, false]]) {
    answer = (_url, init) => init.method === 'GET' ? channel() : new Response(null, { status });
    await assert.rejects(sendApproved(job), { status, definitelyNotSent });
  }
  answer = (_url, init) => { if (init.method === 'GET') return channel(); throw new Error('test'); };
  await assert.rejects(sendApproved(job), { definitelyNotSent: false });
  answer = (_url, init) => init.method === 'GET' ? channel() : Response.json({});
  await assert.rejects(sendApproved(job), { definitelyNotSent: false });
});

test('le script enregistre uniquement la commande /mj du serveur avec le droit administrateur', async t => {
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, 'https://discord.com/api/v10/applications/' + appId + '/guilds/' + guildId + '/commands');
    assert.equal(init.method, 'POST');
    assert.match(init.headers['User-Agent'], /^DiscordBot \(https:\/\/.+, [\d.]+\)$/);
    const body = JSON.parse(init.body);
    assert.equal(body.name, 'mj');
    assert.equal(body.default_member_permissions, '8');
    assert.equal(body.options[0].name, 'consigne');
    return Response.json({ id: draftId });
  });
  await registerGuildCommand();
});
