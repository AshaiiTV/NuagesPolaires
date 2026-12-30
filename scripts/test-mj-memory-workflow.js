'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createLocalApp } = require('./helpers/local-app');
const { approvedMemories, prepareMemory } = require('../netlify/functions/_shared/mj-memory');

const guildId = '820000000000000001';
const authors = { Alice: '820000000000000002', Bob: '820000000000000003' };

test('Un brouillon corrigé ne laisse aucune proposition obsolète, citation tronquée ou mention hors jeu', () => {
  const sources = [
    {kind:'character', id:'a', label:'Alice'},
    {kind:'character', id:'b', label:'Bob'},
    {kind:'message', id:'m1', playerId:'a', excerpt:'Je regarde le ciel.'},
    {kind:'message', id:'m2', playerId:'b', excerpt:'[HRP] Je reviens dans une heure.'}
  ];
  const text = 'Alice voit la lumière.';
  const empty = {sources, draft_text:text, memory_plan:prepareMemory({text})};
  assert.deepEqual(approvedMemories(empty), []);
  assert.deepEqual(approvedMemories({...empty, memory_plan:null}), []);
  const plan = prepareMemory({text, memories:[
    {playerId:'a', fact:'Alice a vu la lumière.', quote:text, sourceId:'mj'},
    {playerId:'b', fact:'Bob regarde le ciel.', quote:'Je regarde le ciel.', sourceId:'m1'}
  ]});
  const draft = {...empty, memory_plan:plan};
  assert.deepEqual(approvedMemories(draft).map(s => s.fact), ['Alice a vu la lumière.']);
  const edited = {...draft, draft_text:'La nuit tombe. Alice trouve une gemme. Bob voit Alice.'};
  assert.deepEqual(approvedMemories(edited), [
    {player_id:'a', position:1, fact:'Alice trouve une gemme.', quote:'Alice trouve une gemme.', source_id:'mj'}
  ]);
  sources[2].excerpt = 'Un mot '.repeat(60);
  assert.deepEqual(approvedMemories({...draft, draft_text:'Alice consulte https://example.com.'}), []);
});

test('La mémoire suit chaque personnage après validation du MJ et confirmation de Discord', async t => {
  const jobs = [];
  const prompts = [];
  const posts = [];
  let scene;
  const app = await createLocalApp({
    async fetchImpl(url, options) {
      const endpoint = String(url);
      if (endpoint === app.origin + '/.netlify/functions/mj-generate-background') {
        jobs.push(JSON.parse(options.body));
        return new Response(null, {status: 202});
      }
      const {id, channelId, name, content, postStatus} = scene;
      const channel = 'https://discord.com/api/v10/channels/' + channelId;
      if (endpoint === channel) return Response.json({id: channelId, guild_id: guildId});
      if (endpoint === 'https://discord.com/api/v10/guilds/' + guildId + '/members/' + authors[name]) {
        return Response.json({user: {id: authors[name]}, nick: '[RP] ' + name});
      }
      if (endpoint.startsWith(channel + '/messages?')) {
        return Response.json([{
          id: String(BigInt(id) - 1n), channel_id: channelId, type: 0,
          author: {id: authors[name], username: 'compte-prive-' + authors[name]}, content
        }]);
      }
      if (endpoint === channel + '/messages' && options.method === 'POST') {
        const [row] = await app.sql`SELECT count(*)::int AS recorded FROM np_mj_memories WHERE draft_id = ${id}`;
        posts.push({content: JSON.parse(options.body).content, recorded: row.recorded, prompt: prompts.at(-1)});
        if (postStatus !== 200) return Response.json({}, {status: postStatus});
        return Response.json({id: String(BigInt(id) + 1n), channel_id: channelId});
      }
      if (endpoint === 'https://api.openai.com/v1/responses') {
        const {model, input, text} = JSON.parse(options.body);
        const task = text.format.name;
        const prompt = JSON.parse(input);
        prompts.push({task, model, ...prompt});
        let proposal;
        if (task === 'analyse_mj') {
          proposal = { decision: 'intervenir', appuis: [{ref: 'S1', fait: name + ' tend les mains.'}]};
        } else if (task === 'brouillon_mj') {
          proposal = {texte: name + ' reçoit une boussole.'};
        } else if (task === 'souvenirs_mj') {
          const sheet = prompt.sources.find(s => s.type === 'character' && s.nom === name);
          const citation = prompt.passage;
          proposal = {souvenirs: citation.startsWith(name + ' reçoit ') ? [{
            personnage: sheet.ref, source: 'mj', fait: citation.replace(' reçoit ', ' possède '), citation
          }] : []};
        }
        return Response.json({status: 'completed', output: [{
          role: 'assistant', type: 'message',
          content: [{type: 'output_text', text: JSON.stringify(proposal)}]
        }]});
      }
      throw new Error('Appel inattendu dans la simulation.');
    }
  });
  t.after(() => app.close());
  Object.assign(app.env, {
    DISCORD_APPLICATION_ID: '820000000000000004', DISCORD_GUILD_ID: guildId,
    DISCORD_PUBLIC_KEY: 'ab'.repeat(32), DISCORD_BOT_TOKEN: 'jeton-fictif',
    NP_MJ_OPENAI_API_KEY: 'cle-fictive'
  });
  const store = app.panel.require('./_shared/mj-store');
  // Simulate a companion with the pre-memory schema and a previously saved
  // scene. The next function instance migrates it in place.
  await store.list();
  await app.sql`ALTER TABLE np_mj_drafts DROP COLUMN memory_plan`;
  await app.sql`INSERT INTO np_mj_drafts (id, guild_id, channel_id, channel_name, requested_by, status, draft_text)
    VALUES ('820000000000000099', ${guildId}, '820000000000000090', 'col', 'admin', 'ready', 'La neige tombe.')`;
  const instance = store.createStore();
  assert.equal((await instance.get('820000000000000099')).text, 'La neige tombe.');
  await app.sql`ALTER TABLE np_mj_drafts DROP COLUMN scene`;
  assert.equal((await store.createStore().list()).length, 1);
  const [migrated] = await app.sql`SELECT draft_text, scene FROM np_mj_drafts WHERE id='820000000000000099'`;
  assert.deepEqual(migrated, {draft_text:'La neige tombe.', scene:{}});
  const mj = await app.cookie('mj');
  const admin = await app.cookie('admin');
  const call = (action, params = {}, cookie = mj) => app.call('mj-panel', {action, ...params}, cookie);
  async function panel(action, params, cookie) {
    const {status, data} = await call(action, params, cookie);
    assert.equal(status, 200, data.error);
    return data;
  }
  async function memories(playerId = 'p_alice') {
    const data = await panel('memories', {playerId});
    assert.equal(data.playerId, playerId);
    return data.memories;
  }
  // Each command starts in a fresh channel, so a previous MJ reply cannot
  // account for any detail carried over from an earlier scene.
  let nextId = 820000000000000100n;
  async function prepare(channelName, {name = 'Alice', content = 'Je tends les mains.', postStatus = 200} = {}) {
    const start = prompts.length;
    const channelId = String(nextId);
    const id = String(nextId + 10n);
    nextId += 100n;
    scene = {id, channelId, name, content, postStatus};
    await store.enqueue({id, guildId, channelId, channelName, requestedBy: 'admin-discord', instruction: 'Indication privée du MJ.'});
    const job = jobs.shift();
    assert.equal(job.id, id);
    assert.ok(store.validJob(job));
    await store.generate(job.id);
    const {draft} = await panel('get', {id});
    assert.equal(draft.status, 'ready', draft.error);
    assert.deepEqual(prompts.slice(start).map(p => p.task), ['analyse_mj', 'brouillon_mj']);
    return draft;
  }
  const review = ({id, revision, text}) => ({id, revision, text});
  const ref = ({id, playerId, revision}) => ({memoryId: id, playerId, revision});

  assert.equal((await call('memories', {}, null)).status, 401);
  const index = await panel('memories');
  assert.ok(index.characters.some(p => p.id === 'p_alice' && p.name === 'Alice'));
  assert.equal(index.playerId, index.characters[0].id);
  const discarded = await prepare('grotte');
  assert.equal(discarded.sources[0].playerId, 'p_alice');
  assert.doesNotMatch(JSON.stringify([discarded.sources, prompts[0]]), /compte-prive|820000000000000002/);
  assert.deepEqual(await memories(), []);
  assert.equal((await panel('archive', review(discarded))).draft.status, 'archived');
  assert.deepEqual(await memories(), []);
  assert.equal(prompts.length, 2);
  for (const [postStatus, expected] of [[403, 'ready'], [503, 'uncertain']]) {
    const draft = await prepare('falaise', {postStatus});
    assert.equal((await panel('publish', review(draft))).draft.status, expected);
    assert.deepEqual(await memories(), []);
  }

  const original = await prepare('port');
  assert.equal(original.text, 'Alice reçoit une boussole.');
  const text = 'Alice reçoit une lanterne.';
  const saved = await panel('save', {...review(original), text});
  assert.deepEqual(await memories(), []);
  assert.equal(prompts.at(-1).task, 'brouillon_mj');
  const approval = review(saved.draft);
  // Two staff members can validate concurrently. Only the winner pays for extraction.
  const approvals = await Promise.all([call('publish', approval, admin), call('publish', approval, mj)]);
  assert.deepEqual(approvals.map(result => result.status).sort(), [200, 409]);
  const sent = approvals.find(result => result.status === 200).data;
  assert.equal(sent.draft.status, 'sent');
  assert.equal(posts.at(-1).content, text);
  assert.equal((await call('publish', approval)).status, 409);
  assert.equal(posts.length, 3);

  const entries = await memories();
  assert.equal(entries.length, 1);
  const [entry] = entries;
  assert.equal(entry.playerId, 'p_alice');
  assert.equal(entry.fact, 'Alice possède une lanterne.');
  assert.equal(entry.quote, text);
  assert.doesNotMatch(JSON.stringify(entries), /boussole/);
  assert.equal(entry.channelId, original.channelId);
  assert.equal(entry.channelName, 'port');
  assert.equal(entry.guildId, guildId);
  assert.equal(entry.messageId, sent.draft.messageId);
  assert.equal(entry.pinned, false);
  assert.deepEqual(await memories('p_bob'), []);
  assert.equal((await call('forget_memory', {...ref(entry), playerId: 'p_bob'})).status, 409);
  app.env.DISCORD_GUILD_ID = '820000000000000005';
  assert.deepEqual(await memories(), []);
  assert.equal((await call('forget_memory', ref(entry))).status, 409);
  app.env.DISCORD_GUILD_ID = guildId;
  for (const role of ['alice', 'designer']) {
    const cookie = await app.cookie(role);
    for (const action of ['memories', 'edit_memory', 'pin_memory', 'forget_memory']) {
      const denied = await call(action, {...ref(entry), fact: 'Texte interdit.', pinned: true}, cookie);
      assert.equal(denied.status, 403);
      assert.doesNotMatch(JSON.stringify(denied.data), /lanterne/);
    }
  }

  const fact = 'Alice porte une lanterne de cuivre.';
  const edited = await panel('edit_memory', {...ref(entry), fact});
  const [corrected] = edited.memories;
  assert.equal(corrected.fact, fact);
  assert.equal(corrected.quote, entry.quote);
  assert.equal((await call('forget_memory', ref(entry))).status, 409);
  const pinned = await panel('pin_memory', {...ref(corrected), pinned: true}, admin);
  const [important] = pinned.memories;
  assert.equal(important.pinned, true);

  const other = await prepare('phare', {name: 'Bob', content: 'Je tends les mains vers Alice.'});
  assert.doesNotMatch(JSON.stringify([other.sources, ...prompts.slice(-2)]), /lanterne/);
  assert.equal((await panel('publish', review(other))).draft.status, 'sent');
  assert.deepEqual(prompts.at(-1).sources.filter(s => s.type === 'character').map(s => s.nom), ['Bob']);
  const [bob] = await memories('p_bob');
  assert.equal(bob.fact, 'Bob possède une boussole.');
  assert.equal(bob.quote, other.text);
  assert.deepEqual(await memories(), [important]);

  const recalled = await prepare('forêt');
  const [source] = recalled.sources.filter(s => s.kind === 'memory');
  assert.equal(source.playerId, 'p_alice');
  assert.equal(source.label, 'Alice');
  assert.equal(source.excerpt, fact);
  const recalledFacts = prompts.at(-2).sources.filter(s => s.type === 'memory').map(s => s.contenu);
  assert.deepEqual(recalledFacts, [fact]);
  const forgotten = await panel('forget_memory', ref(important));
  assert.deepEqual(forgotten.memories, []);
  assert.deepEqual(await memories(), []);
  assert.deepEqual(await memories('p_bob'), [bob]);
  // A rewrite of an already-open draft must also drop forgotten sources.
  const reloaded = await panel('get', {id: recalled.id});
  assert.doesNotMatch(JSON.stringify(reloaded.draft.sources), /lanterne/);
  await panel('rewrite', {...review(reloaded.draft), direction: 'Raccourcis la phrase.'});
  assert.doesNotMatch(JSON.stringify(prompts.at(-1)), /lanterne/);
  // An explicit empty extraction is authoritative, even if the MJ edited the text.
  await panel('publish', {...review(reloaded.draft), text: 'On frappe à la porte.'});
  assert.doesNotMatch(JSON.stringify(prompts.at(-1)), /lanterne/);
  assert.deepEqual(await memories(), []);
  const after = await prepare('plaine');
  assert.doesNotMatch(JSON.stringify([after.sources, ...prompts.slice(-2)]), /lanterne|boussole/);

  // The three pinned slots belong to Alice alone. Unpinning frees a slot.
  for (const [index, item] of ['une carte', 'un sac', 'une clé', 'un arc'].entries()) {
    const draft = index === 0 ? after : await prepare('marché');
    const sale = await panel('publish', {...review(draft), text: 'Alice reçoit ' + item + '.'});
    assert.equal(sale.draft.status, 'sent');
  }
  const recent = await memories();
  assert.equal(recent.length, 4);
  for (const item of recent.slice(0, 3)) {
    await panel('pin_memory', {...ref(item), pinned: true});
  }
  const fourth = {...ref(recent[3]), pinned: true};
  assert.equal((await call('pin_memory', fourth)).status, 409);
  const pinnedBob = await panel('pin_memory', {...ref(bob), pinned: true});
  assert.equal(pinnedBob.memories[0].pinned, true);
  const [first] = await memories();
  await panel('pin_memory', {...ref(first), pinned: false});
  const replaced = await panel('pin_memory', fourth);
  assert.equal(replaced.memories.filter(item => item.pinned).length, 3);
  assert.equal(replaced.memories.find(item => item.id === fourth.memoryId).pinned, true);

  // An old, unpinned reference resurfaces when this character brings it up
  // again. The same words in someone else's scene cannot retrieve it.
  for (const item of ['une amulette', 'un pendentif', 'un ruban', 'un sifflet', 'un bouclier']) {
    const draft = await prepare('caravane');
    await panel('publish', {...review(draft), text:'Alice reçoit ' + item + '.'});
  }
  const past = await prepare('bois', {content:'Je cherche les amulettes perdues.'});
  const recalledItems = past.sources.filter(s => s.kind === 'memory');
  assert.equal(recalledItems.length, 7);
  assert.equal(recalledItems.filter(s => s.excerpt.includes('amulette')).length, 1);
  assert.ok(recalledItems.some(s => s.excerpt.includes('bouclier')));
  assert.ok(recalledItems.some(s => s.excerpt.includes('sifflet')));
  const bobScene = await prepare('bois', {name:'Bob', content:'Je cherche les amulettes perdues.'});
  assert.doesNotMatch(JSON.stringify(bobScene.sources.filter(s => s.kind === 'memory')), /amulette/);
  // Only a publication attempt triggers Luna's memory pass. The Discord receipt
  // must still be outstanding when the proposed memories are checked.
  const extractions = prompts.filter(p => p.task === 'souvenirs_mj');
  assert.deepEqual(extractions, posts.map(post => post.prompt));
  assert.ok(posts.every(post => post.recorded === 0 && post.prompt.passage === post.content));
  const analyses = prompts.filter(p => p.task === 'analyse_mj');
  assert.equal(prompts.length, analyses.length * 2 + 1 + posts.length);
  assert.ok(prompts.every(p => p.model === (p.task === 'brouillon_mj' ? 'gpt-6.1-terra' : 'gpt-6-luna')));
  assert.doesNotMatch(JSON.stringify(prompts), /compte-prive|82000000000000000[23]|p_alice|p_bob/);
  assert.doesNotMatch(JSON.stringify(extractions), /Indication privée|Mizu|tend les mains\./);
});
