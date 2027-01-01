'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { build, training } = require('../assets/js/mj-profile');
const { native, atLevel, levelRange } = require('../assets/js/serments');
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

test('la branche choisie donne la valeur actuelle de la technique à chaque niveau', () => {
  const player = { classe: 'Duelliste', level: 4, xp: 119, xpMax: 120, branch: 'Taille Double' };
  const atFour = build(player);
  assert.equal(atFour.weaponDamage, 15);
  assert.equal(atFour.abilities.length, 1);
  assert.equal(atFour.abilities[0].level, 4);
  assert.match(training(atFour), /Taille Double .*Effet au niveau 4.*11\b/);
  const five = build({ ...player, level: 5, xp: 0, branch: 'Branche B — Taille Double' });
  assert.equal(five.rank, 'Basique');
  assert.equal(five.weaponDamage, 16);
  assert.match(training(five), /Taille Double .*Effet au niveau 5.*13\b/);
  assert.deepEqual(build({ ...player, level: 14, branch: 'Aucune' }).abilities, []);
  assert.deepEqual(build({ ...player, branch: 'Taille' }).abilities, []);
  const advanced = build({ classe: 'Bretteur', level: 9, branch: 'Pas Rompu' });
  assert.equal(advanced.rank, 'Aguerri');
  assert.deepEqual(advanced.abilities, []);
  assert.match(training(build({ classe: 'Bretteur', level: 10, branch: 'Pas Rompu' })), /Pas Rompu .*Effet au niveau 10.*15\b/);
});

test('les effets privés correspondent au catalogue sur les deux branches de chaque Serment, y compris au-delà du niveau de référence', () => {
  for (const [classe, definition] of Object.entries(native)) {
    for (const branch of [definition.bA, definition.bB]) {
      const [first, last] = levelRange(branch);
      assert.deepEqual(build({classe, level:first-1, branch:branch.nom}).abilities, []);
      for (let level = first; level <= last+1; level++) {
        const skill = atLevel(branch, level);
        const profile = build({classe,level,branch:branch.nom});
        assert.deepEqual(profile.abilities, [{name:skill.nom,level,cost:skill.cout,effect:skill.desc}]);
      }
    }
  }
});

test('les exemples du règlement public et du guide suivent les valeurs du profil MJ', () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync(require.resolve('../assets/js/rules.js'), 'utf8'), context);
  const levels = [2,3,4,5,6,10,11];
  const ranged = levels.map(n => atLevel(native.Duelliste.bA, n).values.ranged);
  const hits = levels.map(n => atLevel(native.Duelliste.bB, n).values.damage);
  const strikes = levels.map(level => build({classe:'Duelliste', level}).weaponDamage);
  for (const id of ['hrp-content', 'regles']) {
    const text = context.npRulesContent(id);
    assert.ok(text.includes(ranged.slice(0,3).join(', ') + ' puis ' + ranged[3] + ' dégâts'));
    assert.doesNotMatch(text, /quatre paliers|2, 5, 7 et 10/i);
  }
  const guide = fs.readFileSync(require.resolve('../docs/fusion-xp.md'), 'utf8');
  for (const row of [levels.map(n => 'Niv. '+n), strikes, ranged, hits]) {
    assert.ok(guide.includes('| ' + row.join(' | ') + ' |'));
  }
});

test('un Serment personnalisé suit sa propre progression et les deux anciens compteurs restent compatibles', () => {
  const custom = { Brise: { sermLevel: 'unique', pvN: 1, epN: 1, emN: 5, lore: 'privé', branches: [
    { nom: 'Alizés', style: 'Légèreté', paliers: [
      { niv: 7, nom: 'Orage' }, { niv: 3, nom: 'Souffle', desc: 'Texte privé', values:{damage:100} },
      { niv: 2, nom: 'Souffle' }, { niv: 5, nom: 'Bise' }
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
  assert.match(training(profile), /Taille Double .*Effet au niveau 5.*13\b/);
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
    assert.match(prompt.input, /Duelliste.*55\/150.*16 dégâts.*Taille Double.*niveau 5.*13\b.*distance et le rythme/);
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
