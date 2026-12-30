'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { inspectChannel, readBatch, analyseBatch } = require('../netlify/functions/_shared/mj-collector');

const guildId = '123456789012345678';
const channelId = '223456789012345678';
const discordId = '323456789012345678';
const otherId = '423456789012345678';
const cursor = '1234567890123456789';
const env = { DISCORD_GUILD_ID: guildId, DISCORD_BOT_TOKEN: 'bot-de-test' };
const previous = {};
const linkedAt = '2026-01-01T12:00:00.000Z';
const bindings = [{ playerId: 'iris', discordId, linkedAt }];
const channel = { id: channelId, guild_id: guildId, name: 'le-phare', type: 0 };
const claim = { guildId, channelId, cursor, bindings };
const messageId = n => String(BigInt(cursor) + BigInt(n));
const message = (n, extras) => ({
  id: messageId(n), channel_id: channelId, type: 0, timestamp: linkedAt,
  author: { id: discordId, username: 'nom-privé' }, content: 'Iris se lève.', ...extras,
});

before(() => {
  for (const [key, value] of Object.entries(env)) {
    previous[key] = process.env[key];
    process.env[key] = value;
  }
});
after(() => {
  for (const [key, value] of Object.entries(previous)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

function mockDiscord(t, handle, room = channel) {
  return t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.equal(opts.headers.Authorization, 'Bot bot-de-test');
    assert.equal(opts.method, 'GET');
    const base = 'https://discord.com/api/v10/channels/' + channelId;
    if (url === base) return Response.json(room);
    assert.ok(url.startsWith(base + '/messages?'));
    return handle(new URL(url).searchParams);
  });
}

test('activation limitée au serveur configuré, aux salons textuels et aux fils', async t => {
  const room = { ...channel };
  const calls = mockDiscord(t, () => assert.fail('aucun message ne doit être lu'), room);
  await assert.rejects(inspectChannel({ guildId: otherId, channelId }));
  await assert.rejects(readBatch({ ...claim, cursor: '0' }));
  assert.equal(calls.mock.callCount(), 0);
  for (const extra of [{ guild_id: otherId }, { id: otherId }, { type: 1 }, { type: 2 }, { type: 4 }, { type: 15 }]) {
    Object.assign(room, channel, extra);
    await assert.rejects(inspectChannel(claim), /Choisis un salon/);
    await assert.rejects(readBatch(claim), /Choisis un salon/);
  }
});

test('activation au dernier message ou à la date courante, sans import rétroactif', async t => {
  const room = { ...channel, type: 11 };
  let history = [message(8)];
  mockDiscord(t, params => {
    assert.equal(params.toString(), params.has('after') ? 'limit=100&after=' + cursor : 'limit=1');
    return Response.json(history);
  }, room);
  assert.deepEqual(await inspectChannel(claim), { channelName: 'le-phare', cursor: messageId(8) });
  history = [];
  const start = Date.now();
  const time = Number((BigInt((await inspectChannel(claim)).cursor) >> 22n) + 1420070400000n);
  assert.ok(time >= start && time <= Date.now());
  room.last_message_id = messageId(10);
  await assert.rejects(inspectChannel(claim), /Historique vide/);
  await assert.rejects(readBatch(claim), /Historique vide/);
});

test('les pages sont ordonnées sans arrondi et reprennent après la dernière ligne même ignorée', async t => {
  const batch = Array.from({ length: 103 }, (_, index) => message(index + 1));
  batch[99].author.bot = true;
  const checkpoints = [];
  mockDiscord(t, params => {
    assert.equal(params.get('limit'), '100');
    checkpoints.push(params.get('after'));
    return Response.json(batch.filter(row => BigInt(row.id) > BigInt(params.get('after'))).slice(0, 100).reverse());
  });
  const a = await readBatch(claim);
  const b = await readBatch({ ...claim, cursor: a.cursor });
  const c = await readBatch({ ...claim, cursor: b.cursor });
  assert.deepEqual(checkpoints, [cursor, messageId(100), messageId(103)]);
  assert.deepEqual([...a.messages, ...b.messages].map(m => m.messageId), batch.filter(m => !m.author.bot).map(m => m.id));
  assert.deepEqual(c, { cursor: b.cursor, messages: [] });
});

test('seuls les textes RP depuis la liaison entrent dans le dossier, sans apartés, profil, URL ou mention', async t => {
  const rp = 'Iris (( pause\n((privé)) )) repart. // aparté\nElle se retourne. https://exemple.invalid/a contact@exemple.fr <@' + otherId + '>\n**[HRP]**\nJe termine demain.';
  const long = 'a'.repeat(4000);
  mockDiscord(t, () => Response.json([
    message(-1), message(0), message(1, { timestamp: '2025-12-01T00:00:00Z' }),
    message(2, { type: 7 }), message(3, { webhook_id: otherId }),
    message(4, { author: { id: otherId, username: 'Iris' } }),
    message(5, { author: { id: discordId, system: true } }),
    message(6, { content: '((off))\n// suite' }), message(7, { content: 'OOC :\nsecret' }),
    message(8, { content: '', attachments: [{ url: 'https://example.invalid' }] }),
    message(9, { type: 19, content: rp }), message(9, { type: 19, content: rp }),
    message(10, { content: long }), message(11, { content: '<@' + discordId + '>' }),
  ]));
  const result = await readBatch(claim);
  assert.deepEqual(result, { cursor: messageId(11), messages: [
    { playerId: 'iris', discordId, messageId: messageId(9), createdAt: linkedAt,
      text: 'Iris   repart. \nElle se retourne. [lien] [adresse] [joueur]' },
    { playerId: 'iris', discordId, messageId: messageId(10), createdAt: linkedAt, text: long },
  ] });
  for (const invalid of [[], [{ ...bindings[0], linkedAt: null }], [...bindings, { ...bindings[0], playerId: 'nils' }]]) {
    assert.deepEqual((await readBatch({ ...claim, bindings: invalid })).messages, []);
  }
});

test('une page incohérente, un contenu masqué ou une limitation Discord ne produisent aucun point de reprise', async t => {
  let next;
  mockDiscord(t, () => next);
  for (const invalid of [message(2, { channel_id: otherId }), message(2, { guild_id: otherId }), message(2, { id: '42' })]) {
    next = Response.json([message(1), invalid]);
    await assert.rejects(readBatch(claim), /hors du salon/);
  }
  next = Response.json([message(1), message(2, { content: '' })]);
  await assert.rejects(readBatch(claim), /Message Content Intent/);
  next = new Response('diagnostic privé', { status: 429, headers: { 'retry-after': '4' } });
  await assert.rejects(readBatch(claim), { panelMessage: 'Discord limite les demandes. Réessaie dans 4 s.' });
});

function model(data, inspect = () => {}) {
  return { env: { NP_MJ_OPENAI_API_KEY: 'test-only', OPENAI_MODEL: 'analyse-test' }, fetchImpl: async (url, opts) => {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    inspect(JSON.parse(opts.body));
    return Response.json({ status: 'completed', output: [
      { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: JSON.stringify(data) }] },
    ] });
  } };
}

test('classement extractif par source et sans identifiants, même si le modèle tente de changer de personnage', async () => {
  const first = 'Iris pense au port.';
  const second = 'Nils ressent de la joie.';
  const messages = [
    { id: 'privé-1', playerId: 'compte-1', name: 'Iris', text: first + ' ((secret))' },
    { id: 'privé-2', playerId: 'compte-2', name: 'Nils', text: second + ' <@' + discordId + '>' },
  ];
  const one = { ref: 'S1', type: 'thought', citation: first };
  const two = { ref: 'S2', type: 'emotion', citation: second };
  const observations = [null, { ...one, ref: 'S2' }, { ...two, ref: 'S42' }, { ...one, type: 'rp' },
    { ...one, citation: 'secret' }, { ...one, citation: 'invention' }, { ...two, citation: '[joueur]' },
    { ...one, text: 'fait inventé', playerId: 'compte-2' }, one, two];
  const options = model({ observations }, body => {
    assert.equal(body.model, 'analyse-test');
    assert.equal(body.store, false);
    assert.equal(body.text.format.name, 'dossiers_mj');
    assert.equal(body.text.format.strict, true);
    assert.match(body.instructions, /explicitement/);
    assert.doesNotMatch(body.input, /compte-|privé-|secret|\d{17,20}/);
    assert.deepEqual(JSON.parse(body.input).sources, [
      { ref: 'S1', personnage: 'Iris', contenu: first },
      { ref: 'S2', personnage: 'Nils', contenu: second + ' [joueur]' },
    ]);
  });
  assert.deepEqual(await analyseBatch(messages, options), [
    { id: 'privé-1', type: 'thought', text: first, quote: first },
    { id: 'privé-2', type: 'emotion', text: second, quote: second },
  ]);
});

test('budget de classement borné et erreur récupérable si la réponse est incomplète', async () => {
  const phrases = ['Un.', 'Deux.', 'Trois.', 'Quatre.', 'Cinq.'];
  const source = { id: '55', name: 'Iris', text: phrases.join(' ') };
  const observations = phrases.map(citation => ({ ref: 'S1', type: 'speech', citation }));
  const options = model({ observations });
  assert.equal((await analyseBatch([source], options)).length, 4);
  assert.deepEqual(await analyseBatch([{ ...source, text: '((secret))' }], { env: {} }), []);
  await assert.rejects(analyseBatch(Array(7).fill(source), options), /Lot de messages/);
  await assert.rejects(analyseBatch([source], model({})), /incomplet/);
});
