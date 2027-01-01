'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createLocalApp } = require('./helpers/local-app');
const { generateDraft, rewriteDraft, extractMemories } = require('../netlify/functions/_shared/mj-ai');

const guildId = '820000000000000001';
const channelId = '820000000000000002';
const discordId = '820000000000000003';
const otherId = '820000000000000004';
const playerId = 'p_alice';

function fakeModel(prompts) {
  return async (url, options) => {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    const request = JSON.parse(options.body);
    const prompt = JSON.parse(request.input);
    prompts.push(prompt);
    const note = prompt.sources.find(item => item.type === 'memory' && item.contenu.includes('boussole'));
    const answer = request.text.format.name === 'analyse_mj'
      ? { decision: 'intervenir', appuis: [{ ref: note?.ref || 'S1', fait: note ? 'La boussole est cabossée.' : 'La porte bouge.' }] }
      : request.text.format.name === 'souvenirs_mj' ? { souvenirs: [] } : { texte: 'La porte grince.' };
    return Response.json({ status: 'completed', output: [{
      type: 'message', role: 'assistant', content: [{ type: 'output_text', text: JSON.stringify(answer) }]
    }] });
  };
}

test('Une liaison prime sur le pseudo, les alias, les mentions et les huit premières fiches', async () => {
  const prompts = [];
  const options = { env: { NP_MJ_OPENAI_API_KEY: 'test-only' }, fetchImpl: fakeModel(prompts) };
  const players = Array.from({ length: 8 }, (_, i) => ({ id: 'p' + i, name: 'Nom' + i }));
  players.push({ id: playerId, name: 'Alice « Brume »', arme: 'Bâton secret' });
  const bindings = [{ playerId, discordId }];
  const outsider = { id: 'm1', author: 'Alice', authorAliases: ['Brume'], authorId: otherId, content: 'Je cherche Alice.' };
  const actor = { id: 'm2', author: 'Nom2', authorId: discordId, authorAliases: ['Nom3'], content: 'J’écoute.' };
  const unlinked = await generateDraft({ players, bindings, messages: [outsider, { ...actor, content: '// pause' }],
    readMemories: assert.fail }, options);
  assert.equal(unlinked.sources.length, 1);
  assert.equal(unlinked.sources[0].playerId, undefined);
  assert.doesNotMatch(JSON.stringify(prompts), /Bâton secret/);
  const messages = players.slice(0, 8).map((player, i) => ({
    id: 'autre' + i, author: player.name, content: 'Je regarde dehors.'
  }));
  const result = await generateDraft({ players, bindings, messages: [outsider, ...messages, actor],
    readMemories: async ids => {
      assert.equal(ids.length, 8);
      assert.equal(ids[0], playerId);
      return [{ id: 'dossier-1', playerId, fact: 'Elle possède une clef.' }];
    } }, options);
  assert.deepEqual(result.sources.filter(s => s.kind === 'message' && s.playerId === playerId).map(s => s.id), ['m2']);
  assert.equal(result.sources.find(s => s.id === 'autre2').playerId, 'p2');
  assert.equal(result.sources.find(s => s.id === 'm1').playerId, undefined);
  assert.ok(result.sources.some(s => s.kind === 'memory' && s.playerId === playerId));
  assert.doesNotMatch(JSON.stringify([result, prompts]), /82000000000000000[34]/);
});

test('Le narrateur reçoit uniquement un signe du personnage présent, sans ses affinités', async () => {
  const prompts = [];
  const options = { env: { NP_MJ_OPENAI_API_KEY: 'test-only' }, fetchImpl: fakeModel(prompts) };
  const players = [{ id: playerId, name:'Alice' },{id:'p_bob',name:'Bob'}];
  const messages = [{id:'m1',author:'Alice',authorId:discordId,content:'Je tends la main.'}];
  const input = {players,messages,bindings:[{playerId,discordId}],instruction:'Bob est absent.'};
  const cue = 'Une lueur court sur la garde.';
  let speakers;
  const draft = await generateDraft({...input, readResonance: async ids => {
    speakers = ids;
    return {playerId, cue, score:82, traits:['Honneur'], quote:'Parole privée.'};
  }},options);
  assert.equal(prompts[0].manifestationPossible,undefined);
  assert.deepEqual(speakers,[playerId]);
  const sheet = prompts[1].sources.find(s => s.type === 'character' && s.nom === 'Alice');
  assert.deepEqual(prompts[1].manifestationPossible,{fiche:sheet.ref,signe:cue});
  assert.doesNotMatch(JSON.stringify(prompts),/Honneur|Parole privée|p_alice|"score"/);
  assert.doesNotMatch(JSON.stringify(draft),/Honneur|Parole privée|court sur la garde|"score"/);
  await generateDraft({...input, readResonance:async()=>({playerId:'p_bob',cue})},options);
  assert.equal(prompts[3].manifestationPossible,undefined);
});

test('Deux homonymes liés présents sont distingués sans transmettre les identifiants', async () => {
  const prompts = [];
  const options = { env: { NP_MJ_OPENAI_API_KEY: 'test-only' }, fetchImpl: fakeModel(prompts) };
  const players = [{ id: 'secret-a', name: 'Iris' }, { id: 'secret-b', name: 'Iris' }];
  const bindings = [{ playerId: 'secret-a', discordId }, { playerId: 'secret-b', discordId: otherId }];
  const messages = bindings.map((link, i) => ({
    id: 'm' + i, author: 'Iris', authorId: link.discordId, content: i ? 'Je recule.' : 'Je frappe.'
  }));
  const scene = await generateDraft({ players, bindings, messages, readMemories: async ids =>
    ids.map((playerId, i) => ({ id: 'dossier-' + (i + 1), playerId, fact: i ? 'Une clef.' : 'Une arme.' }))
  }, options);
  await rewriteDraft({ ...scene, direction: 'Ralentis.' }, options);
  await extractMemories({ ...scene, players }, options);
  assert.equal(prompts.length, 4);
  for (const { sources } of prompts) {
    assert.deepEqual(sources.map(s => s.acteur), [1, 2, 1, 2, 1, 2]);
    assert.deepEqual(sources.filter(s => s.type === 'memory').map(s => s.contenu), ['Une arme.', 'Une clef.']);
  }
  assert.doesNotMatch(JSON.stringify(prompts), /secret-|dossier-|82000000000000000[34]/);
});

test('Dossiers et souvenirs distincts dans une scène, relecture des corrections, retraits et déliaisons', async t => {
  const prompts = [];
  const app = await createLocalApp({ fetchImpl: fakeModel(prompts) });
  t.after(() => app.close());
  Object.assign(app.env, { DISCORD_GUILD_ID: guildId, NP_MJ_OPENAI_API_KEY: 'test-only' });
  const session = await app.cookie('mj');
  let speaker = discordId;
  const store = app.panel.require('./_shared/mj-store').createStore({
    dispatch: async () => {},
    readScene: async () => [{ id: 'm1', authorId: speaker, author: speaker === discordId ? 'Bob' : 'Alice',
      content: 'Je pousse la porte.' }],
    sendApproved: assert.fail
  });
  const manage = (action, data) => store.dossiers.manage({ action, playerId, ...data }, 'admin');
  const watch = enabled => manage('dossier_watch', { channelId, enabled, channelName: 'lac', cursor: '820000000000000010' });
  const link = discordId => manage('dossier_link', { discordId });
  await watch(true);
  await link(discordId);
  const note = (await manage('dossier_add', { type: 'ability', text: 'Elle sait utiliser une boussole.' })).entries[0];
  await manage('dossier_add', { type: 'thought', text: 'Pensée secrète.' });
  await manage('dossier_add', { type: 'emotion', text: 'Émotion secrète.' });
  const claim = await store.dossiers.claimChannel();
  const messageId = '820000000000000011';
  await store.dossiers.ingest(claim, { cursor: messageId, messages: [
    { playerId, discordId, messageId, text: 'Message intégral.', createdAt: new Date().toISOString() }
  ] });

  // Both unrelated sequences start at 1. Each reference must keep its own table.
  await store.list();
  const previous = '820000000000000020';
  await app.sql`INSERT INTO np_mj_drafts (id, guild_id, channel_id, channel_name, requested_by, status)
    VALUES (${previous}, ${guildId}, ${otherId}, 'bois', 'mj', 'sent')`;
  await app.sql`INSERT INTO np_mj_memories (guild_id, player_id, draft_id, position, fact, quote, message_id, pin_slot)
    VALUES (${guildId}, ${playerId}, ${previous}, 1, 'Souvenir historique.', 'Elle reprend sa route.', ${messageId}, 1)`;
  let nextId = 820000000000000030n;
  const draft = async (channel = channelId) => {
    const id = String(nextId++);
    await store.enqueue({ id, guildId, channelId: channel, requestedBy: 'mj' });
    await store.generate(id);
    const result = await store.get(id);
    assert.equal(result.status, 'ready', result.error);
    return result;
  };
  async function rewrite({ id, text, revision }) {
    const response = await app.call('mj-panel', { action: 'rewrite', id, text, revision, direction: 'Ralentis.' }, session);
    assert.equal(response.status, 200, response.data.error);
    return prompts.at(-1).sources.filter(s => s.type === 'memory').map(s => s.contenu);
  }
  const historical = ['Souvenir historique.'];
  const scene = await draft();
  const facts = scene.sources.filter(s => s.kind === 'memory');
  assert.equal(facts[0].id, note.id);
  assert.equal(facts[1].id, 'dossier-' + note.id);
  assert.match(facts[1].excerpt, /boussole/);
  assert.equal(scene.sources[0].playerId, playerId);
  const [stored] = await app.sql`SELECT sources FROM np_mj_drafts WHERE id = ${scene.id}`;
  assert.doesNotMatch(JSON.stringify(stored), /boussole|820000000000000003/);
  assert.doesNotMatch(JSON.stringify([scene, prompts]), /secrète|intégral|820000000000000003|linkedAt|bindingId|watchId/);
  assert.doesNotMatch(JSON.stringify(prompts), /p_alice|dossier-/);

  speaker = otherId;
  assert.equal((await draft()).sources.length, 1);
  assert.doesNotMatch(JSON.stringify(prompts.slice(-2)), /boussole|historique/);
  speaker = discordId;
  const elsewhere = await draft(otherId);
  assert.deepEqual(await rewrite(elsewhere), historical);
  assert.doesNotMatch(JSON.stringify(elsewhere), /boussole/);

  const edit = (revision, type) => manage('dossier_edit', {
    entryId: note.id, revision, type, text: 'Elle lit une carte.'
  });
  await edit(1, 'knowledge');
  assert.deepEqual(await rewrite(scene), [...historical, 'Connaissance — Elle lit une carte.']);
  await edit(2, 'thought');
  assert.deepEqual(await rewrite(scene), historical);
  await edit(3, 'knowledge');
  await watch(false);
  assert.deepEqual(await rewrite(scene), historical);
  await watch(true);
  assert.deepEqual(await rewrite(scene), historical);
  const resumed = await draft();
  assert.equal((await rewrite(resumed)).length, 2);
  await link('');
  assert.deepEqual(await rewrite(resumed), historical);
  await link(otherId);
  assert.deepEqual(await rewrite(resumed), historical);
  await link(discordId);
  assert.deepEqual(await rewrite(resumed), historical);
  const fresh = await draft();
  assert.equal((await rewrite(fresh)).length, 2);
  await manage('dossier_delete', { entryId: note.id, revision: 4 });
  assert.deepEqual(await rewrite(fresh), historical);
  assert.equal((await store.get(fresh.id)).sources.some(s => s.id.startsWith('dossier-')), false);
  assert.deepEqual(app.errors, []);
});
