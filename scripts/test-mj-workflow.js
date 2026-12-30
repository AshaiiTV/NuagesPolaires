'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createLocalApp } = require('./helpers/local-app');

const guildId = '820000000000000001';
const channelId = '820000000000000002';
const id = '820000000000000100';
const postId = '820000000000000200';
const nextId = '820000000000000300';

function modelResponse(data) {
  return Response.json({
    status: 'completed',
    output: [{
      role: 'assistant', type: 'message',
      content: [{ type: 'output_text', text: JSON.stringify(data) }]
    }]
  });
}

test('Le MJ peut comparer une réécriture, sauvegarder, valider ou archiver une scène privée', async t => {
  const jobs = [];
  const prompts = [];
  const posts = [];
  const sceneReads = [];
  const appuis = [{ref: 'S1', fait: 'Alice a testé la glace.'}];
  const channel = 'https://discord.com/api/v10/channels/' + channelId;
  const app = await createLocalApp({
    async fetchImpl(url, options) {
      const endpoint = String(url);
      if (endpoint === app.origin + '/.netlify/functions/mj-generate-background') {
        jobs.push(JSON.parse(options.body));
        return new Response(null, {status: 202});
      }
      if (endpoint === channel) return Response.json({id: channelId, guild_id: guildId});
      if (endpoint === 'https://discord.com/api/v10/guilds/' + guildId + '/members/820000000000000003') {
        return Response.json({user: {id: '820000000000000003'}, nick: null});
      }
      if (endpoint.startsWith(channel + '/messages?')) {
        const before = new URL(endpoint).searchParams.get('before');
        sceneReads.push(before);
        return Response.json([{
          id: String(BigInt(before) - 1n), channel_id: channelId, type: 0,
          author: {id: '820000000000000003', username: 'Alice'},
          content: before === id ? 'Je teste la glace.' : 'Je tends ma corde.'
        }]);
      }
      if (endpoint === channel + '/messages' && options.method === 'POST') {
        posts.push(JSON.parse(options.body));
        return Response.json({id: postId, channel_id: channelId});
      }
      if (endpoint === 'https://api.openai.com/v1/responses') {
        const {model, input, text} = JSON.parse(options.body);
        const task = text.format.name;
        const prompt = JSON.parse(input);
        prompts.push({model, task, input, prompt});
        if (task === 'analyse_mj') return modelResponse({ decision: 'intervenir', appuis});
        if (task === 'brouillon_mj') return modelResponse({texte: prompt.direction ? 'Un craquement.' : 'La glace gémit.'});
        // A rate limit during extraction must not prevent the MJ's publication.
        if (task === 'souvenirs_mj') return new Response(null, {status: 429});
      }
      throw new Error('Appel inattendu dans la simulation.');
    }
  });
  t.after(() => app.close());
  const store = app.panel.require('./_shared/mj-store');
  const admin = await app.cookie('admin');
  const mj = await app.cookie('mj');
  const player = await app.cookie('alice');
  const call = (cookie, action, params = {}) => app.call('mj-panel', {id, action, ...params}, cookie);

  Object.assign(app.env, {
    DISCORD_APPLICATION_ID: '820000000000000004', DISCORD_GUILD_ID: guildId,
    DISCORD_PUBLIC_KEY: 'incorrecte', DISCORD_BOT_TOKEN: 'jeton-fictif'
  });
  const setup = await call(admin, 'list');
  assert.equal(setup.status, 200);
  assert.deepEqual(setup.data.configuration.missing.sort(), ['DISCORD_PUBLIC_KEY', 'NP_MJ_OPENAI_API_KEY']);
  const staff = await call(mj, 'list');
  assert.equal(staff.data.configuration.discord, false);
  assert.equal(staff.data.configuration.ai, false);
  assert.equal(Object.hasOwn(staff.data.configuration, 'missing'), false);
  assert.doesNotMatch(JSON.stringify([setup.data, staff.data]), /jeton-fictif|incorrecte/);
  assert.equal((await call(player, 'list')).status, 403);
  const review = {revision: 1, text: 'Une fêlure apparaît.', direction: 'Raccourcis la phrase.'};
  assert.equal((await call(mj, 'rewrite', review)).status, 503);
  assert.equal(prompts.length, 0);

  app.env.DISCORD_PUBLIC_KEY = 'ab'.repeat(32);
  app.env.NP_MJ_OPENAI_API_KEY = 'cle-fictive';
  async function prepare(draftId) {
    await store.enqueue({id: draftId, channelId, guildId, channelName: 'lac', requestedBy: 'admin-discord'});
    const job = jobs.shift();
    assert.equal(job.id, draftId);
    assert.ok(store.validJob(job));
    await store.generate(job.id);
    const result = await call(mj, 'get', {id: draftId});
    assert.equal(result.status, 200);
    assert.equal(result.data.draft.status, 'ready');
    return result.data.draft;
  }

  const original = await prepare(id);
  assert.equal(original.text, 'La glace gémit.');
  assert.equal(original.sources[0].reason, appuis[0].fait);
  assert.deepEqual(prompts[1].prompt.analyse, appuis);
  for (const {input} of prompts) {
    assert.match(input, /Je teste la glace/);
    assert.match(input, /Mizu/);
    assert.doesNotMatch(input, /Journal alice/);
  }
  review.revision = original.revision;
  assert.equal((await call(mj, 'rewrite', {...review, direction: '  '})).status, 400);
  for (const action of ['get', 'rewrite', 'save', 'archive', 'publish']) {
    assert.equal((await call(player, action, review)).status, 403);
  }
  assert.equal(prompts.length, 2);
  const alternate = await call(mj, 'rewrite', {...review, sources: [{excerpt: 'source injectée'}]});
  assert.equal(alternate.status, 200);
  assert.equal(alternate.data.text, 'Un craquement.');
  assert.match(prompts[2].input, /Une fêlure apparaît/);
  assert.match(prompts[2].input, /Raccourcis la phrase/);
  assert.match(prompts[2].input, /Je teste la glace/);
  assert.doesNotMatch(prompts[2].input, /source injectée/);
  assert.deepEqual(sceneReads, [id]);
  assert.deepEqual((await call(admin, 'get')).data.draft, original);

  const saved = await call(mj, 'save', {revision: original.revision, text: alternate.data.text});
  assert.equal(saved.data.draft.text, alternate.data.text);
  assert.equal((await call(admin, 'rewrite', review)).status, 409);
  assert.equal(prompts.length, 3);
  assert.equal(posts.length, 0);

  const approval = {revision: saved.data.draft.revision, text: 'Une ligne blanche fend la glace.'};
  const sent = await call(admin, 'publish', {...approval, channelId: '820000000000000999'});
  assert.equal(sent.data.draft.status, 'sent');
  assert.equal(sent.data.draft.messageId, postId);
  assert.equal((await call(mj, 'publish', approval)).status, 409);
  assert.equal(posts.length, 1);
  assert.equal(posts[0].content, approval.text);
  assert.equal(prompts[3].prompt.passage, approval.text);
  assert.doesNotMatch(prompts[3].input, /Un craquement|Raccourcis|Mizu|Alice a testé la glace/);

  const next = await prepare(nextId);
  assert.match(prompts[4].input, /Une ligne blanche fend la glace/);
  const {sources} = prompts[4].prompt;
  assert.deepEqual(sources.filter(s => s.type === 'message').map(s => s.contenu), ['Je tends ma corde.']);
  assert.deepEqual(sources.filter(s => s.type === 'memory').map(s => s.contenu),
    ['RP du personnage — « Je teste la glace. »']);
  const archived = await call(mj, 'archive', {id: nextId, revision: next.revision});
  assert.equal(archived.data.draft.status, 'archived');
  assert.equal(archived.data.draft.text, next.text);
  const replay = {id: nextId, revision: archived.data.draft.revision, text: next.text};
  assert.equal((await call(admin, 'publish', replay)).status, 409);
  const history = await call(admin, 'list');
  assert.deepEqual(history.data.drafts.map(draft => draft.status).sort(), ['archived', 'sent']);
  assert.doesNotMatch(JSON.stringify(history.data), /cle-fictive|jeton-fictif|Je tends ma corde/);
  assert.equal(posts.length, 1);
  assert.deepEqual(prompts.map(({task, model}) => [task, model]), [
    ['analyse_mj', 'gpt-6-luna'],
    ['brouillon_mj', 'gpt-6.1-terra'],
    ['brouillon_mj', 'gpt-6.1-terra'],
    ['souvenirs_mj', 'gpt-6-luna'],
    ['analyse_mj', 'gpt-6-luna'],
    ['brouillon_mj', 'gpt-6.1-terra'],
  ]);
});
