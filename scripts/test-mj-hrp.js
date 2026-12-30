'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { roleplayOnly, containsAnnotations } = require('../netlify/functions/_shared/mj-narrator');
const { readScene } = require('../netlify/functions/_shared/mj-discord');
const { readBatch, analyseBatch } = require('../netlify/functions/_shared/mj-collector');

test('répliques, négations, gestes et pensées restent tels que joués', () => {
  for (const text of [
    'Non.', 'À toi !', '— Tu peux répondre ?', '« À ton tour ! »', '…',
    '*Je ne bouge pas.*', '**Non.**\n(Je ne dois pas céder.)',
    '(Il ne répondra jamais.)', 'Je ne réponds pas à son appel.',
    '*La barque (encore humide) tangue.*', 'Je tends la clé à <@123>.',
    'Un indice https://exemple.invalid/a', 'Il entre.\n***\nLa nuit tombe.',
  ]) {
    assert.equal(roleplayOnly(text), text, text);
    assert.equal(containsAnnotations(text), false, text);
  }
});

test('les pings et relances d’organisation ne constituent pas une action', () => {
  for (const text of [
    '<@123> <@!456> <@&789> !', '@ici ?', 'Petit ping <@123>', '<@123> À toi !',
    'À ton tour ! <@123>', 'À qui de RP ?', 'Qui doit rep ?', 'Je RP ce soir',
    '<@123> (peux-tu répondre ?)', 'Tu peux répondre au RP stp ?', 'AFK 10 min',
    '(Je répondrai plus tard)', '(Désolé, souci IRL.)', '(on attend le MJ)',
    'Qui est dispo pour RP ?', 'J’ai édité mon post', 'Je vais rep ce soir',
  ]) {
    assert.equal(roleplayOnly(text), '', text);
    assert.equal(containsAnnotations(text), true, text);
  }
});

test('les apartés locaux se terminent au délimiteur ou au saut de ligne', () => {
  for (const [mixed, expected] of [
    ['*La main se lève.*// pause\nNon.', '*La main se lève.*\nNon.'],
    ['Non. ((pause\n((suite)) encore))', 'Non.'],
    ['Non. ((pause\n[RP] pas de retour', 'Non.'],
    ['(HRP : reprise demain) *Il part.*', '*Il part.*'],
    ['[OOC: test] *Il part.*', '*Il part.*'],
    ['« Et toi ? »\n(je répondrai plus tard)\nSilence.', '« Et toi ? »\nSilence.'],
    ['(J’ai peur.) (AFK 5 min)', '(J’ai peur.)'],
  ]) {
    assert.equal(roleplayOnly(mixed), expected, mixed);
    assert.equal(containsAnnotations(mixed), true, mixed);
    assert.equal(roleplayOnly(expected), expected);
  }
});

test('une section hors jeu ne se rouvre que sur un retour explicite au RP', () => {
  for (const [mixed, expected] of [
    ['**[HRP]**\nOn boucle le RP : au revoir.', ''],
    ['OOC\nDemain.\nEncore un détail.', ''],
    ['Hors-jeu : annulation', ''],
    ['*Il sort.* (HRP) demain', '*Il sort.*'],
    ['*Il sort.* ( HRP ) demain', '*Il sort.*'],
    ['[ HRP ] demain\n[ RP ] Non.', 'Non.'],
    ['<@123> HRP demain\nSuite.', ''],
    ['*Il sort.* **HRP :** demain', '*Il sort.*'],
    ['[OOC] demain [/OOC] *Il part.*', '*Il part.*'],
    ['**[HRP]** demain\n**[RP]** *Il part.*', '*Il part.*'],
    ['*Il sort.*\nHRP : demain\n**RP :** *Il revient.*', '*Il sort.*\n*Il revient.*'],
  ]) {
    assert.equal(roleplayOnly(mixed), expected, mixed);
    assert.equal(containsAnnotations(mixed), true, mixed);
  }
});

test('/mj et les dossiers lisent la même fiction et ignorent les relances', async t => {
  const guildId = '123456789012345678';
  const channelId = '223456789012345678';
  const discordId = '323456789012345678';
  const linkedAt = '2026-01-01T12:00:00Z';
  const prefix = '12345678901234567';
  const ping = '<@423456789012345678>';
  const rows = ['*La porte claque.* // ' + ping, ping + ' à toi !', '(Je ne dois pas céder.)',
    'OOC : demain\n' + ping, '((pause))'].map((content, index) => ({
    id: prefix + (index + 1), type: 0, timestamp: linkedAt, channel_id: channelId,
    author: { id: discordId }, member: { nick: 'Iris' }, content,
  })).reverse();
  for (const [key, value] of Object.entries({ DISCORD_GUILD_ID: guildId, DISCORD_BOT_TOKEN: 'test' })) {
    const old = process.env[key];
    t.after(() => { if (old === undefined) delete process.env[key]; else process.env[key] = old; });
    process.env[key] = value;
  }
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.equal(opts.method, 'GET');
    const base = 'https://discord.com/api/v10/channels/' + channelId;
    if (url === base) return Response.json({ id: channelId, guild_id: guildId, type: 0 });
    assert.ok(url.startsWith(base + '/messages?'));
    return Response.json(rows);
  });
  const scene = await readScene({ guildId, channelId, before: prefix + '9' });
  const batch = await readBatch({ guildId, channelId, cursor: prefix + '0',
    bindings: [{ discordId, playerId: 'iris', linkedAt }] });
  const expected = ['*La porte claque.*', '(Je ne dois pas céder.)'];
  assert.deepEqual(scene.map(m => m.content), expected);
  assert.deepEqual(batch.messages.map(m => m.text), expected);
  assert.doesNotMatch(JSON.stringify(scene), /423456789012345678/);
  assert.equal(batch.cursor, rows[0].id);
  assert.deepEqual(await analyseBatch([{ id: 'm1', text: 'HRP : demain' }],
    { env: {}, fetchImpl: assert.fail }), []);
});
