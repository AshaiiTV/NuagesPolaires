'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createLocalApp } = require('./helpers/local-app');
const { generateDraft, rewriteDraft } = require('../netlify/functions/_shared/mj-ai');
const groups = require('../netlify/functions/_shared/mj-groups');

const guildId = '820000000000000001', channelId = '820000000000000002';
const alice = '810000000000000001', bob = '810000000000000002', guest = '810000000000000003';
const id = n => String(820000000000000000n + BigInt(n));
const fake = result => Response.json({status: 'completed', output: [{
  type: 'message', role: 'assistant', content: [{type: 'output_text', text: JSON.stringify(result)}]
}]});
const intervene = { decision: 'intervenir', appuis: [{ref: 'S1', fait: 'La cloche bouge.'}] };

test('Un échange peut continuer sans le MJ, les conclusions inconnues bloquent aussi la rédaction', async () => {
  for (const decision of ['laisser_jouer', 'groupes_distincts', 'hors_jeu', 'inconnu', undefined]) {
    let calls = 0;
    await assert.rejects(generateDraft({messages: [{id: 'm', content: '« Tu viens avec moi ? »'}]}, {
      env: {OPENAI_API_KEY: 'test'},
      async fetchImpl(_, options) {
        calls++;
        const request = JSON.parse(options.body);
        assert.equal(request.text.format.name, 'analyse_mj');
        assert.equal(request.text.format.schema.properties.appuis.minItems, 0);
        return fake({decision, appuis: []});
      }
    }), error => Boolean(error.waiting) === ![undefined, 'inconnu'].includes(decision) && Boolean(error.panelMessage));
    assert.equal(calls, 1);
  }
});

test('Messages fragmentés, réponse directe et mention sont reliés en privé, y compris en variante', async () => {
  const prompts = [];
  const options = {env: {OPENAI_API_KEY: 'test'}, fetchImpl: async (_, opts) => {
    const request = JSON.parse(opts.body);
    prompts.push(JSON.parse(request.input));
    return fake(request.text.format.name === 'analyse_mj' ? intervene : {texte: 'La cloche résonne.'});
  }};
  const scene = await generateDraft({
    scoped: true, instruction: 'La cloche réagit.', players: [{id: 'a', name: 'Alice'}, {id: 'b', name: 'Bob'}],
    bindings: [{discordId: alice, playerId: 'a'}],
    messages: [
      {id: id(1), authorId: alice, content: 'Je pousse la cloche.'},
      {id: id(2), authorId: bob, content: '(( Demain ? ))'},
      {id: id(3), authorId: alice, content: '« Bob, tu la tiens ? »', replyTo: id(2)},
      {id: id(4), authorId: guest, author: 'Bob', content: 'Je tends la main.', replyTo: id(1), mentionIds: [alice, bob]}
    ], readMemories: async ids => { assert.deepEqual(ids, ['a']); return []; }
  }, options);
  assert.deepEqual(scene.sources.map(s => s.turn), [1,1,2,undefined]);
  assert.equal(scene.sources[2].replyTo, id(1));
  assert.equal(scene.sources[2].playerId, undefined);
  await rewriteDraft({...scene, direction: 'Plus bref.'}, options);
  assert.equal(prompts.length, 3);
  for (const {sources} of prompts) {
    assert.doesNotMatch(JSON.stringify(sources), /\d{17,20}|Demain/);
    assert.equal(sources[1].reponseA, undefined);
    assert.equal(sources[2].reponseA, 'S1');
    assert.deepEqual(sources[2].destinataires, ['S2']);
    assert.equal(sources[1].prise, 1);
    assert.equal(sources[2].prise, 2);
    assert.deepEqual(sources.filter(s => s.type === 'character').map(s => s.nom), ['Alice']);
  }
});

test('Un regroupement retire les anciennes compositions communes, même en cas d’homonymie', () => {
  const links = [alice, bob].map((discordId,i) => ({discordId, bindingId: String(i+1), name: 'Alex'}));
  const select = str => groups.selectGroup(str, guildId, links, () => Error('ambigu'));
  assert.throws(() => select('Alex'), /ambigu/);
  const together = select(' <@' + alice + '>, <@!' + bob + '> ');
  assert.ok(groups.sameGroup(together, select('<@'+bob+'>,<@'+alice+'>')));
  const history = [{scene: select('<@'+alice+'>')}, {scene: together}];
  assert.equal(groups.resumeGroup(history, guildId, bob), null);
  assert.equal(groups.resumeGroup(history, guildId, alice), history[0].scene);
  assert.equal(groups.resumeGroup(history, guildId, guest), null);
});

test('Deux groupes imbriqués dans un salon gardent leurs propres réponses et effets, même après une relance', async t => {
  let decision = 'intervenir', send = 200, refused = false;
  const calls = [], publications = [], prompts = [];
  const app = await createLocalApp({fetchImpl: async (_, opts) => {
    const r = JSON.parse(opts.body);
    const task = r.text.format.name;
    prompts.push({task, ...JSON.parse(r.input)});
    if (task === 'souvenirs_mj') return fake({souvenirs: []});
    if (task === 'analyse_mj') return fake(decision === 'intervenir' ? intervene : {decision, appuis: []});
    return fake({texte: 'La cloche résonne.'});
  }});
  t.after(() => app.close());
  Object.assign(app.env, {DISCORD_GUILD_ID: guildId, OPENAI_API_KEY: 'test'});
  const discussion = [
    {id: id(50), authorId: alice, content: 'Je pousse la cloche.'},
    {id: id(55), authorId: bob, content: 'Je lance la barque.'}
  ];
  const {createStore} = app.panel.require('./_shared/mj-store');
  const store = createStore({
    dispatch: async () => {},
    readScene: async params => {
      calls.push(params);
      // Deliberately return interleaved speakers even if a filter was passed.
      return discussion.filter(m => !params.after || m.id > params.after);
    },
    sendApproved: async message => {
      if (refused) throw Object.assign(Error(), {definitelyNotSent:true});
      publications.push(message.content);
      return {id: id(send++)};
    }
  });
  const link = (playerId, discordId) => store.dossiers.manage({action:'dossier_link', playerId, discordId}, 'admin');
  await link('p_alice', alice);
  await link('p_bob', bob);
  const enqueue = (n, group) => store.enqueue({id: id(n), guildId, channelId, group, requestedBy: 'mj'});
  const prepare = async (n, group) => {
    await enqueue(n, group);
    await store.generate(id(n));
    return store.get(id(n));
  };
  const review = ({id, revision}, text, action='publish') => store.review({id, revision, text, action}, 'mj');
  const status = async user => (await app.call('db', {action:'player_status'}, await app.cookie(user))).data.statuts;
  for (const bad of ['', 'Alice,', 'Alice, Alice', 'introuvable', 'Bob, <@' + bob + '>']) {
    await assert.rejects(enqueue(99, bad), {panelStatus:400});
  }
  assert.equal((await store.list()).length, 0);
  const a = await prepare(100, 'Alice');
  const b = await prepare(105, '<@' + bob + '>');
  const both = await prepare(110, 'Alice, Bob');
  assert.equal(a.status, 'ready', a.error);
  assert.equal(calls[0].allowAuthor(bob), false);
  assert.equal(calls[0].allowAuthor(alice), true);
  assert.equal(a.group.join(''), 'Alice');
  assert.equal(b.group.join(''), 'Bob');
  assert.doesNotMatch(JSON.stringify([a, prompts.slice(0,2)]), /barque|Bob|bindingId|81000000000000000/);
  assert.doesNotMatch(JSON.stringify([b, prompts.slice(2,4)]), /cloche bougeait|Je pousse|Alice|bindingId/);
  assert.deepEqual(await status('alice'), []);
  const wound = 'Alice est blessée à la jambe. Bob est blessé.';
  assert.equal(a.hasLinkedActors, true);
  const preview = {action:'preview_effects', id:a.id, revision:a.revision, text:wound};
  assert.equal((await app.call('mj-panel', preview, await app.cookie('alice'))).status, 403);
  const response = await app.call('mj-panel', preview, await app.cookie('mj'));
  assert.equal(response.status, 200);
  assert.deepEqual(response.data.effects, [{playerId:'p_alice', id:'blesse', active:true}]);
  assert.equal(response.data.statuses.length, 13);
  assert.doesNotMatch(JSON.stringify(response.data), /bindingId|81000000000000000|Bob/);
  assert.equal(publications.length, 0);
  assert.deepEqual(await status('alice'), []);
  refused = true;
  const retry = await review(a, wound);
  assert.equal(retry.status, 'ready');
  assert.deepEqual(await status('alice'), []);
  refused = false;
  assert.equal((await review(retry, wound)).status, 'sent');
  assert.equal((await app.call('mj-panel', preview, await app.cookie('mj'))).status, 409);
  assert.deepEqual((await status('alice')).map(s => s.id), ['blesse']);
  assert.equal((await store.get(b.id)).outdated, false);
  assert.equal((await store.get(both.id)).outdated, true);
  await assert.rejects(review(both, 'Un coup de tonnerre.'), {panelStatus:409});
  const publish = {action:'publish', id:b.id, revision:b.revision, text:'La barque dérive.'};
  for (const effects of [response.data.effects, null, [{playerId:'p_bob',id:'inventé',active:true}]]) {
    await assert.rejects(store.review({...publish, effects}, 'mj'), {panelStatus:400});
    publish.revision = (await store.get(b.id)).revision;
  }
  assert.equal((await store.review({...publish, text:'Bob est blessé. La barque dérive.', effects:[]}, 'mj')).status, 'sent');
  assert.deepEqual(await status('bob'), []);
  discussion.push({id:id(210), authorId:alice, content:'Je serre le bandage.'});
  const next = await prepare(220);
  assert.equal(next.status, 'ready', next.error);
  assert.equal(next.group.join(''), 'Alice');
  assert.equal(calls.at(-1).after, a.id);
  assert.equal(next.sources.find(s => s.kind === 'previous').excerpt, wound);
  assert.doesNotMatch(JSON.stringify(next), /barque/);
  send = 230;
  const approved = {id:next.id, revision:next.revision, action:'publish', text:'La plaie se referme enfin.',
    effects:[{playerId:'p_alice', id:'blesse', active:false}]};
  assert.equal((await store.review(approved, 'mj')).status, 'sent');
  assert.deepEqual(await status('alice'), []);
  discussion.push({id:id(235), authorId:guest, content:'Je guette.'});
  const count = prompts.length;
  assert.equal((await prepare(240)).status, 'waiting');
  assert.equal(prompts.length, count);
  decision = 'laisser_jouer';
  const wait = await prepare(250, '<@'+guest+'>');
  assert.equal(wait.status, 'waiting');
  assert.match(wait.error, /joueur/);
  assert.equal(prompts.length, count+1);
  await assert.rejects(review(wait, 'Une réponse.'), {panelStatus:409});
  await assert.rejects(review(wait, undefined, 'retry'), {panelStatus:409});
  assert.equal((await review(wait, undefined, 'archive')).status, 'archived');
  decision = 'intervenir';
  discussion.push({id:id(255), authorId:alice, content:'Je me relève.'});
  const changed = await prepare(260, 'Alice');
  await link('p_alice', guest);
  await assert.rejects(review(changed, wound), {panelStatus:409, message:/liaison/});
  assert.equal(publications.length, 3);
  assert.deepEqual(app.errors, []);
});
