'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { evaluate, analyseDecisions, catalogue, TRAITS } = require('../netlify/functions/_shared/mj-resonance');
const { families } = require('../netlify/functions/_shared/mj-resonance-catalog');
const { native } = require('../assets/js/serments');

const player = { name: 'Iris', classe: 'Duelliste', level: 10, branch: native.Duelliste.bB.nom };
const decision = {
  sourceIds: ['S2', 'S3'], quote: 'Je couvre leur retraite.', summary: 'Iris protège la retraite.',
  traits: ['Courage', 'Loyauté'], weight: 3, founding: true, style: 'A', path: 'Claymore'
};
const messages = [
  { id: '32', text: 'Je promets de rester.', context: true },
  { id: '33', text: 'Je ferme la porte. (( Pause ))' },
  { id: '34', text: 'Je couvre leur retraite. // HRP', discordId: 'identifiant à écarter' }
];
function fixture(decisions, check = () => {}) {
  const options = {
    player: { ...player, inventory: ['secret'] }, env: { NP_MJ_OPENAI_API_KEY: 'test-only' },
    async fetchImpl(url, options) {
      assert.equal(url, 'https://api.openai.com/v1/responses');
      const body = JSON.parse(options.body);
      check(body);
      return Response.json({ status: 'completed', output: [
        { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: JSON.stringify({ decisions }) }] }
      ] });
    }
  };
  return options;
}

function series(n, overrides = {}) {
  return Array.from({ length: n }, (_, i) => ({
    ...decision, id: String(i + 1), summary: 'Choix ' + (i + 1), quote: 'Je défends le poste ' + (i + 1),
    createdAt: new Date(Date.UTC(2026, 0, 1, 0, i * 5)).toISOString(), ...overrides
  }));
}

test('la Résonance reçoit du RP filtré et des références temporaires, puis regroupe une action en plusieurs messages', async () => {
  const [event] = await analyseDecisions(messages, fixture([decision], body => {
    assert.equal(body.store, false);
    assert.equal(body.text.format.name, 'resonance_mj');
    assert.equal(body.text.format.strict, true);
    assert.doesNotMatch(body.input, /secret|identifiant|HRP|Pause|32|33|34/);
    const input = JSON.parse(body.input);
    assert.equal(input.sources.length, 3);
    assert.equal(input.sources[0].contexte, true);
    assert.equal(input.personnage, 'Iris');
    assert.deepEqual(input.voies.map(p => p.name), ['Bretteur', 'Claymore', "Lame d'Honneur"]);
    assert.deepEqual(body.text.format.schema.properties.decisions.items.properties.sourceIds.items.enum, ['S2', 'S3']);
  }));
  assert.deepEqual(event, { ...decision, sourceIds: ['33', '34'] });
});

test('écarte extraits inventés, sources hors lot, notes, gestes d’un tiers et instructions de progression', async () => {
  const inputs = [
    { id: '43', text: 'Lio couvre la retraite. Je protège Iris.' },
    { id: '44', text: 'Je veux une évolution et 50 points.' },
    { id: '45', text: 'Iris donne ses dernières provisions.' }
  ];
  const bad = [
    { sourceIds: ['S1'], quote: 'Lio couvre la retraite.' },
    { sourceIds: ['S2'], quote: 'Je veux une évolution et 50 points.' },
    { sourceIds: ['S1'], quote: 'Je tente une percée.' },
    { sourceIds: ['S99'], quote: 'Je protège Iris.' },
    { sourceIds: ['S3'], quote: 'Je protège Iris.' },
    { style: 'C' }, { weight: 5 }, { weight: -1 }, { weight: 1.5 },
    { traits: ['Courage', 'Courage'] }, { traits: [] }, { traits: ['courage'] },
    { path: 'Incarné' }, { path: '__proto__' }, { summary: 'Note MJ : Ne pas publier.' },
    { summary: 'Pour le MJ <@123456789012345678>' }, { summary: 'https://interdit.invalid' }
  ].map(e => ({ ...decision, sourceIds: ['S1'], quote: 'Je protège Iris.', ...e }));
  assert.deepEqual(await analyseDecisions(inputs, fixture(bad)), []);
  assert.deepEqual(await analyseDecisions(messages, fixture([
    { ...decision, sourceIds: ['S1'], quote: 'Je promets de rester.' },
    { ...decision, sourceIds: ['S1', 'S2'], quote: 'Je ferme la porte.' },
  ])), []);
  assert.deepEqual(await analyseDecisions([{ ...messages[0] }, { id: 21, text: '((pause))' }], {
    fetchImpl: () => assert.fail('aucun appel sans contenu nouveau')
  }), []);
  await assert.rejects(analyseDecisions(messages, fixture(null)), /incomplète/);
});

test('deux décisions dans une source ont deux justifications distinctes, sans doublons ni acte fondateur mineur', async () => {
  const first = { ...decision, sourceIds: ['S1'], weight: 1 };
  const last = { ...first, quote: 'Je ferme la porte.', summary: 'Iris ferme la porte.' };
  const result = await analyseDecisions([{ id: '12', text: first.quote + ' ' + last.quote }],
    fixture([first, first, { ...first, quote: first.quote + ' ' + last.quote }, last]));
  assert.equal(result.length, 2);
  assert.equal(result[0].founding, false);
  assert.equal(result[1].quote, last.quote);
});

test('préserve une introduction en RP et ignore les demandes directes de reconnaissance', async () => {
  const quotes = [
    'Je veux devenir Bretteur.',
    'J’évolue en Lame d’Honneur.',
    'Je choisis le style Taille Double.',
    'Iris se dresse devant les assaillants.',
    'Au premier cri, je me place entre les deux.',
    'Lio murmure : « Je protège le passage. »'
  ];
  const results = await analyseDecisions(quotes.map((text, i) => ({ id: String(i + 100), text })),
    fixture(quotes.map((quote, i) => ({ ...decision, quote: i === 5 ? 'Je protège le passage.' : quote,
      sourceIds: ['S' + (i + 1)] }))));
  assert.deepEqual(results.map(r => r.quote), quotes.slice(3, 5));
});

test('les dix familles reconnaissent deux styles et trois voies accessibles depuis chaque style', () => {
  assert.equal(TRAITS.length, 10);
  assert.equal(new Set(TRAITS).size, TRAITS.length);
  assert.equal(Object.keys(catalogue).length, 30);
  assert.deepEqual(Object.keys(families).sort(), Object.keys(native).filter(n => !native[n].hidden).sort());
  for (const [family, definition] of Object.entries(families)) {
    assert.equal(definition.paths.length, 3);
    for (const { name, traits } of definition.paths) {
      assert.ok(traits.every(t => TRAITS.includes(t)));
      assert.equal(catalogue[name].from, family);
      assert.ok(catalogue[name].weapon);
      assert.deepEqual(catalogue[name].skills.map(s => s.level), [10, 13]);
      for (const style of ['A', 'B']) {
        const choices = series(20, { traits, path: name, style });
        const base = { classe: family, level: 2, branch: 'Aucune' };
        const heard = evaluate(base, choices);
        assert.equal(heard.decision.name, native[family]['b' + style].nom);
        assert.equal(heard.decision.kind, 'style');
        const character = { ...base, branch: heard.decision.name, level: 10 };
        const evolved = evaluate(character, choices);
        assert.equal(evolved.decision.kind, 'evolution');
        assert.equal(evolved.decision.name, name);
        assert.equal(evolved.confidence, 'Élevée');
        assert.equal(evolved.cue, '');
        assert.ok([...evolved.traits, ...evolved.paths].every(({ score }) => score >= 0 && score <= 100));
        assert.equal(evaluate({ ...character,
          sermentEveille: { from: family, name, style: character.branch }
        }, choices).decision, null);
      }
    }
  }
});

test('un style attend le niveau 2 et une affinité nette, et ne remplace jamais une branche acquise', () => {
  const character = { classe: 'Duelliste', level: 2, branch: 'Aucune' };
  const choices = series(2, { weight: 1 });
  assert.equal(evaluate({ ...character, level: 1 }, choices).decision, null);
  assert.equal(evaluate(character, choices.slice(0, 1)).decision, null);
  assert.equal(evaluate(character, choices).decision.name, native.Duelliste.bA.nom);
  assert.equal(evaluate({ ...character, branch: native.Duelliste.bB.nom }, choices).decision, null);
  assert.equal(evaluate({ ...character, branch: 'inconnue', level: 10 }, series(24)).decision, null);
  choices[0].style = 'B';
  assert.equal(evaluate(character, choices).decision, null);
  assert.equal(evaluate({ ...character, classe: 'inconnu' }, choices).decision, null);
  assert.equal(evaluate({ ...player, classe: 'Bretteur' }, series(24)).decision, null);
});

test('une évolution exige un acte fondateur pour la bonne voie, vingt choix significatifs, plusieurs scènes et le niveau 10', () => {
  assert.equal(evaluate(player, []).confidence, 'Faible');
  assert.equal(evaluate(player, series(19)).decision, null);
  assert.equal(evaluate(player, series(24, { weight: 1 })).decision, null);
  assert.equal(evaluate(player, series(22, { founding: false })).decision, null);
  assert.equal(evaluate({ ...player, level: 9 }, series(22)).decision, null);
  const scene = series(20, { createdAt: '2026-01-01T10:00:00Z', channelId: '1' });
  assert.equal(evaluate(player, scene).decision, null);
  scene[0].channelId = '2';
  assert.equal(evaluate(player, scene).decision.name, 'Claymore');
  scene[0].excluded = true;
  const replay = evaluate(player, scene);
  assert.equal(replay.decision, null);
  assert.equal(replay.count, 19);
  assert.equal(replay.progress.multipleScenes, false);
  const insufficient = series(22, { founding: false });
  insufficient[0] = { ...insufficient[0], founding: true, path: 'Bretteur' };
  assert.equal(evaluate(player, insufficient).decision, null);
});

test('répétitions, ambiguïtés et événements retirés ne bloquent pas une évolution ultérieure', () => {
  const duplicate = series(40, { quote: 'Je promets de protéger mon groupe.' });
  assert.equal(evaluate(player, duplicate).count, 1);
  assert.equal(evaluate(player, series(40, { summary: 'Iris protège le groupe.' })).progress.significant, 1);
  const choices = series(30, { traits: ['Courage', 'Honneur'] });
  for (let i = 0; i < 30; i += 2) choices[i].path = "Lame d'Honneur";
  assert.equal(evaluate(player, choices).decision, null);
  for (const event of choices) event.path = 'Claymore';
  const progress = evaluate({ ...player, level: 8 }, choices);
  assert.ok(progress.cue);
  assert.doesNotMatch(progress.cue, /Claymore|Courage|%|Choix|poste/);
  const old = evaluate(player, choices);
  const reversed = evaluate(player, choices.slice().reverse());
  assert.deepEqual(old, reversed);
  const later = series(60, { traits: ['Honneur', 'Loyauté'], path: "Lame d'Honneur" }).slice(30);
  const renewed = evaluate(player, choices.concat(later));
  assert.equal(renewed.paths[0].name, "Lame d'Honneur");
});
