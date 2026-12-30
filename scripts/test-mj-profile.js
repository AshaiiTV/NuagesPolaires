'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { build, training } = require('../assets/js/mj-profile');
const { native } = require('../assets/js/serments');
const { generateDraft } = require('../netlify/functions/_shared/mj-ai');
const { createLocalApp } = require('./helpers/local-app');

test('chaque Serment natif possède un repère distinct dès le premier niveau', () => {
  const hints = new Set();
  for (const classe of Object.keys(native)) {
    const profile = build({ classe, journal: 'secret', history: [{ text: 'secret' }] });
    assert.ok(profile.focus);
    hints.add(profile.focus);
    assert.deepEqual([profile.level, profile.xp, profile.xpMax, profile.abilities], [1, 0, 30, []]);
    assert.doesNotMatch(JSON.stringify(profile), /secret/);
  }
  assert.equal(hints.size, Object.keys(native).length);
});

test('la branche choisie et les seuils effectifs déterminent les seules capacités acquises', () => {
  const player = { classe: 'Duelliste', level: 4, xp: 119, xpMax: 120, branch: 'Taille Double' };
  const atFour = build(player);
  assert.deepEqual(atFour.abilities, [{ name: 'Taille Double', level: 2 }]);
  assert.match(training(atFour), /Palier acquis au niveau 2/);
  const five = build({ ...player, level: 5, xp: 0, branch: 'Branche B — Taille Double' });
  assert.equal(five.rank, 'Basique');
  assert.deepEqual(five.abilities, [{ name: 'Taille Double', level: 5 }]);
  assert.deepEqual(build({ ...player, level: 14, branch: 'Aucune' }).abilities, []);
  assert.deepEqual(build({ ...player, branch: 'Taille' }).abilities, []);
  const advanced = build({ classe: 'Bretteur', level: 9, branch: 'Pas Rompu' });
  assert.equal(advanced.rank, 'Aguerri');
  assert.deepEqual(advanced.abilities, []);
  assert.deepEqual(build({ classe: 'Bretteur', level: 10, branch: 'Pas Rompu' }).abilities,
    [{ name: 'Pas Rompu', level: 10 }]);
});

test('un Serment personnalisé suit sa propre progression et les deux anciens compteurs restent compatibles', () => {
  const custom = { Brise: { sermLevel: 'unique', pvN: 1, epN: 1, emN: 5, lore: 'privé', branches: [
    { nom: 'Alizés', style: 'Légèreté', paliers: [
      { niv: 7, nom: 'Orage' }, { niv: 3, nom: 'Souffle' }, { niv: 2, nom: 'Souffle' }, { niv: 5, nom: 'Bise' }
    ] },
    { nom: 'Rosée', paliers: [{ niv: 1, nom: 'Goutte' }] }
  ] } };
  const profile = build({ classe: 'Brise', branch: 'Alizés', level: 1, sLevel: 5, sXp: 25, sXpMax: 50 }, custom);
  assert.deepEqual([profile.level, profile.xp, profile.xpMax, profile.rank], [5, 75, 150, 'Singulier']);
  assert.match(profile.focus, /énergie magique/);
  assert.deepEqual(profile.abilities, [{ name: 'Bise', level: 5 }, { name: 'Souffle', level: 3 }]);
  assert.doesNotMatch(JSON.stringify(profile), /Orage|Goutte|privé/);
  custom.Brise.branches.push({ nom: 'Alizés', paliers: [{ niv: 1, nom: 'Goutte' }] });
  assert.equal(build({ classe: 'Brise', branch: 'Alizés' }, custom).branchUnknown, true);
});

test('création, progression et changement de Serment alimentent le profil privé avant tout RP', async t => {
  const app = await createLocalApp();
  t.after(() => app.close());
  const [admin, mj, alice] = await Promise.all(['admin', 'mj', 'alice'].map(id => app.cookie(id)));
  const write = (value, expectedVersion, cookie) => app.call('db', { action: 'set', key: 'players', value, expectedVersion }, cookie);
  const read = async (id, cookie = mj) => app.call('mj-panel', { action: 'memories', playerId: id }, cookie);
  const initial = await app.read('players');
  const added = {
    ...app.players[0], id: 'p_nora', name: 'Nora', classe: 'Duelliste', branch: 'Taille Double',
    journal: 'Secret de Nora', mjProfile: { focus: 'Profil falsifié', level: 90 }
  };
  const created = await write([...initial.value, added], initial.version, mj);
  assert.equal(created.status, 200);
  assert.doesNotMatch(JSON.stringify(created.data), /mjProfile|falsifié/);
  const snapshot = await app.read('players');
  assert.deepEqual(snapshot.value.at(-1).mjProfile, build(added));
  assert.deepEqual(snapshot.value[1], initial.value[1]);
  const first = await read(added.id);
  assert.equal(first.status, 200);
  assert.deepEqual(first.data.profile, snapshot.value.at(-1).mjProfile);
  assert.deepEqual(first.data.memories, []);
  assert.doesNotMatch(JSON.stringify(first.data), /Secret de Nora|falsifié/);
  assert.equal((await read(added.id, alice)).status, 403);
  const changed = created.data.value;
  Object.assign(changed.at(-1), { level: 5, xp: 55 });
  const advanced = await write(changed, created.data.version, mj);
  assert.equal(advanced.status, 200);
  assert.equal((await write(changed, created.data.version, admin)).status, 409);
  const profile = (await read(added.id)).data.profile;
  assert.deepEqual([profile.level, profile.xp, profile.xpMax], [5, 55, 150]);
  assert.deepEqual(profile.abilities, [{ name: 'Taille Double', level: 5 }]);
  assert.deepEqual((await app.read('players')).value.at(-1).mjProfile, profile);
  const prompts = [];
  const players = await app.panel.require('./db').companion.readStore('players', []);
  await generateDraft({ players, messages: [{ id: 'm1', author: 'Nora', content: 'Je regarde dehors.' }] }, {
    env: { NP_MJ_OPENAI_API_KEY: 'test-only' },
    fetchImpl: async (url, opts) => {
      const body = JSON.parse(opts.body);
      prompts.push(body);
      const data = body.model === 'gpt-6-luna' ? { decision: 'intervenir', appuis: [{ ref: 'S1', fait: 'Nora regarde dehors.' }] } : { texte: 'La rue est vide.' };
      return Response.json({status: 'completed', output: [{type: 'message', role: 'assistant',
        content: [{type: 'output_text', text: JSON.stringify(data)}]}]});
    }
  });
  assert.equal(prompts.length, 2);
  for (const prompt of prompts) {
    assert.match(prompt.input, /Duelliste.*55\/150.*Taille Double.*niveau 5.*distance et le rythme/);
    assert.doesNotMatch(prompt.input, /Secret de Nora|p_nora|falsifié|Élan Tranchant/);
  }
  const next = advanced.data.value;
  Object.assign(next.at(-1), { classe: 'Croisé', branch: 'Aucune' });
  assert.equal((await write(next, advanced.data.version, mj)).status, 403);
  assert.equal((await write(next, advanced.data.version, admin)).status, 200);
  const switched = (await read(added.id)).data;
  assert.equal(switched.profile.serment, 'Croisé');
  assert.deepEqual(switched.profile.abilities, []);
  assert.equal(switched.profile.xp, 55);
  assert.deepEqual(switched.memories, []);
  assert.doesNotMatch(JSON.stringify((await app.call('auth', {action: 'session_bundle'}, admin)).data), /mjProfile/);
});
