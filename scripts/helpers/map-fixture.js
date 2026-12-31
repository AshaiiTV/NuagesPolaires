'use strict';
const assert = require('node:assert/strict');
const { createLocalApp } = require('./local-app');
const { createDossierStore } = require('../../netlify/functions/_shared/mj-dossiers');
const id = n => String(830000000000000000n + BigInt(n));
const alice = 'p_alice', author = id(10), tree = id(20), inn = id(21);

// Deux salons et deux personnages fictifs. Seuls les appels à Discord et à la
// file de tâches sont simulés, le code de collecte et la base sont ceux du test.
async function createMapFixture() {
  const guildId = id(6), second = id(11);
  const queue = [], rooms = new Map([[tree, []], [inn, []]]);
  const local = await createLocalApp({httpPreview:true, async fetchImpl(url, options) {
    const {origin, pathname, searchParams} = new URL(url);
    if (origin === local.origin && pathname === '/.netlify/functions/mj-collect-background') {
      queue.push(JSON.parse(options.body));
      return new Response(null, {status:202});
    }
    const [, , , , channelId, part] = pathname.split('/');
    assert.equal(origin, 'https://discord.com');
    assert.equal(options.method, 'GET');
    assert(rooms.has(channelId));
    if (!part) return Response.json({id:channelId, guild_id:guildId, type:0,
      name:channelId === tree ? 'arbre-géant' : 'taverne'});
    assert.equal(part, 'messages');
    return Response.json(rooms.get(channelId).filter(m => m.id > searchParams.get('after')));
  }});
  Object.assign(local.env, {DISCORD_GUILD_ID:guildId, DISCORD_BOT_TOKEN:'test-local'});
  const sync = local.panel.require('./_shared/mj-sync');
  const [a, b] = await Promise.all(['alice','bob'].map(local.cookie));
  const store = createDossierStore({ sql:local.sql, guild:() => guildId, readPlayers:() => local.players });
  for (const [playerId, discordId] of [[alice, author], ['p_bob', second]]) {
    await store.manage({action:'dossier_link', playerId, discordId}, 'admin');
  }
  for (const channelId of rooms.keys()) {
    await store.manage({action:'dossier_watch', enabled:true, channelId, cursor:id(100),
      channelName:channelId === tree ? 'arbre-géant' : 'taverne'}, 'admin');
  }
  function say(n, channelId, who, content) {
    rooms.get(channelId).push({id:id(n), channel_id:channelId, author:{id:who}, type:0,
      timestamp:new Date().toISOString(), content});
  }
  const locationOf = async cookie => (await local.call('db', {action:'player_position'}, cookie)).data.position?.key;
  say(101, tree, author, 'Alice entre dans la clairière.');
  say(102, inn, second, 'Bob entre dans la salle.');
  say(103, inn, author, '// Je respire sous les branches.');
  say(104, inn, author, '« Je suis sur place. »');
  say(105, inn, author, 'Je pars à la taverne.');
  say(106, inn, author, '*Je fais semblant d’entrer.*');
  say(107, tree, second, 'Alice entre dans la clairière.');
  return { local, sync, queue, tree, inn, author, a, b, say, locationOf };
}
module.exports = { createMapFixture };
