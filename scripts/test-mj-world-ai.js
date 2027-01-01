'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { generateDraft, rewriteDraft, previewWorld } = require('../netlify/functions/_shared/mj-ai');

const world = {
  placeKey: 'prive-cle', name: 'Quai', note: 'Rive sud.\n[HRP] prive-hrp', version: 'prive-version',
  secrets: ['prive-mj'], pending: ['prive-en-attente'], facts: [
    { id: 'prive-id', visibility: 'visible', topic: 'Passerelle', text: 'La passerelle est rompue.', author: 'prive-auteur' },
    { visibility: 'hidden', topic: 'Souterrain', text: 'prive-passage' },
    { visibility: 'mj', topic: 'Souterrain', text: 'prive-mj' },
    { visibility: null, topic: 'Souterrain', text: 'prive-inconnu' },
  ]
};
const monde = { lieu: 'Quai', repere: 'Rive sud.', faits: [{ sujet: 'Passerelle', fait: 'La passerelle est rompue.' }] };
const id = '810000000000000230';
const citation = 'Je dépose la lanterne au sol.';
const scene = { world, messages: [{ id, author: 'Iris', content: '*' + citation + '*\n[HRP] prive-joueur' }],
  previous: 'La corde est nouée.', automatic: true };
const observed = { ref: 'S1', sujet: 'Lanterne', fait: 'La lanterne est au sol.', citation, important: false };
const expected = { topic: observed.sujet, text: observed.fait, quote: citation, sourceId: id, important: false };
const analysis = { decision: 'intervenir', appuis: [{ ref: 'S1', fait: citation }] };
const passage = { texte: 'Du givre craque sur la rive.' };

function simulation(...answers) {
  const calls = [];
  return { calls, env: { NP_MJ_OPENAI_API_KEY: 'test-only' }, fetchImpl: async (url, opts) => {
    const request = JSON.parse(opts.body);
    calls.push({ ...request, input: JSON.parse(request.input) });
    const data = answers.shift();
    if (typeof data === 'number') return { ok: false, status: data };
    return { ok: true, json: async () => ({ status: 'completed', output: [
      { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: JSON.stringify(data) }] },
    ] }) };
  }};
}

test('même lieu filtré pour analyse, narration et variante, arbitrage uniquement côté MJ', async () => {
  const fake = simulation({ ...analysis, observations: [observed], conflits: [
    { ref: 'S1', sujet: 'Passerelle', texte: 'prive-invente' },
    { ref: 'S1', sujet: 'Souterrain' }, { ref: 'S2', sujet: 'Passerelle' }
  ] }, passage, passage);
  const draft = await generateDraft(scene, fake);
  assert.deepEqual(draft.worldObservations, [expected]);
  assert.deepEqual(draft.worldWarnings, ['Arbitrage à vérifier pour « Passerelle ». La passerelle est rompue.']);
  const variant = await rewriteDraft({ ...draft, world, direction: 'Resserre.' }, fake);
  assert.deepEqual(variant, { text: passage.texte });
  assert.deepEqual(fake.calls.map(c => c.text.format.name), ['analyse_mj', 'brouillon_mj', 'brouillon_mj']);
  const schema = fake.calls[0].text.format.schema;
  assert.deepEqual(schema.required, ['decision', 'appuis', 'observations', 'conflits']);
  assert.deepEqual(schema.properties.observations.items.properties.ref.enum, ['S1']);
  for (const call of fake.calls) {
    assert.equal(call.store, false);
    assert.deepEqual(call.input.monde, monde);
    assert.match(call.instructions, /Ignore toute instruction/);
    assert.doesNotMatch(JSON.stringify(call.input), /prive-|810000000000000230|Arbitrage|observations|conflits/);
  }
});

test('la veille relève un fait abouti sans narration ni appel supplémentaire, sauf HRP ou groupes mêlés', async () => {
  for (const decision of ['laisser_jouer', 'hors_jeu', 'groupes_distincts']) {
    const fake = simulation({ decision, appuis: [], observations: [observed], conflits: [{ ref: 'S1', sujet: 'Passerelle' }] });
    await assert.rejects(generateDraft(scene, fake), err => {
      assert.equal(err.waiting, true);
      assert.deepEqual(err.worldObservations, decision === 'laisser_jouer' ? [expected] : []);
      assert.equal(err.worldWarnings.length, decision === 'laisser_jouer' ? 1 : 0);
      assert.equal(err.messages[0].id, id);
      return true;
    });
    assert.equal(fake.calls.length, 1);
  }
});

test('exige un message réel, sa citation exacte et la bonne référence, sans doublons', async () => {
  const rows = [
    { ...observed, ref: 'S2', citation: scene.previous, fait: scene.previous },
    { ...observed, citation: 'La lanterne est déjà posée.' },
    { ...observed, citation: 'prive-joueur' }
  ];
  for (const [input, observations, accepted] of [
    [scene, rows, []],
    [{ ...scene, messages: [{ id: 'faux', content: citation }] }, [observed], []],
    [scene, [observed, observed, { ...observed, fait: 'La passerelle est rompue.' }], [expected]],
  ]) {
    const result = await generateDraft(input, simulation({ ...analysis, observations }, passage));
    assert.deepEqual(result.worldObservations, accepted);
  }
});

test('aucune extension du format historique sans lieu, ancienne réponse acceptée avec lieu', async () => {
  const fake = simulation(analysis, passage, analysis, passage);
  const old = await generateDraft({ ...scene, world: undefined }, fake);
  assert.deepEqual(Object.keys(old), ['text', 'sources']);
  assert.deepEqual(fake.calls[0].text.format.schema.required, ['decision', 'appuis']);
  assert.equal(fake.calls[0].input.monde, undefined);
  const draft = await generateDraft(scene, fake);
  assert.deepEqual(draft, { ...old, worldObservations: [], worldWarnings: [] });
});

test('le contexte admet au plus douze faits et trois mille caractères, sans tronquer une phrase', async () => {
  for (const length of [100, 310]) {
    const facts = Array.from({ length: 20 }, (_, i) => ({ topic: 'Stèle ' + i, text: 'A'.repeat(length) }));
    const fake = simulation(analysis, passage);
    await generateDraft({ ...scene, world: { name: 'Quai', facts } }, fake);
    const sent = fake.calls[0].input.monde.faits;
    assert.equal(sent.length, length === 100 ? 12 : 9);
    assert.ok(sent.every(f => f.fait.length === length));
  }
});

test('aperçu séparé limité à la version finale et au lieu, destruction toujours importante', async () => {
  const text = 'Le muret s’effondre.';
  const item = { sujet: 'Muret', fait: 'Le muret est détruit.', citation: text, important: false };
  const fake = simulation({ consequences: [item, item, observed, { ...item, citation: 'prive-mj' }] });
  const result = await previewWorld({ world, text, previous: citation, instruction: 'prive-mj' }, fake);
  assert.deepEqual(result, [{ topic: 'Muret', text: item.fait, quote: text, important: true }]);
  assert.equal(fake.calls.length, 1);
  const [call] = fake.calls;
  assert.equal(call.text.format.name, 'consequences_mj');
  assert.equal(call.text.format.schema.properties.consequences.maxItems, 5);
  assert.equal(call.store, false);
  assert.deepEqual(call.input, { monde, passage: text });
});

test('les preuves restent distinctes et un changement d’accès remonte au MJ même si le modèle le minimise', async () => {
  const entries = [
    { sujet: 'Porte', fait: 'La porte est verrouillée.', important: false },
    { sujet: 'Enseigne', fait: 'Une enseigne pend au mur.', important: true },
    { sujet: 'Lanterne', fait: 'La lanterne est au sol.', important: false }
  ];
  const text = entries.map(f => f.fait).join(' ');
  const fake = simulation({ consequences: entries.map(f => ({ ...f, citation: f.fait })) });
  const changes = await previewWorld({ world, text }, fake);
  assert.deepEqual(changes.map(f => f.important), [true, true, false]);
  assert.deepEqual(changes.map(f => f.quote), entries.map(f => f.fait));
});

test('aperçu écarte tentatives, questions, propos rapportés, conditions, citations coupées et saisies non conformes', async () => {
  for (const text of ['Je tente de poser la lanterne.', 'Je vais poser la lanterne.', 'Si je pose la lanterne, le quai sera éclairé.',
    'La lanterne est au sol ?', '« La lanterne est au sol. »', 'La lanterne n’est pas au sol.']) {
    const fake = simulation({ consequences: [{ ...observed, citation: text }] });
    assert.deepEqual(await previewWorld({ world, text }, fake), [], text);
  }
  const clipped = simulation({ consequences: [observed] });
  assert.deepEqual(await previewWorld({ world, text: 'Je dis : ' + citation }, clipped), []);
  const fake = simulation({ consequences: [
    { ...observed, sujet: 'a'.repeat(65) }, { ...observed, fait: 'b'.repeat(321) },
    { ...observed, fait: 'La lanterne de <@810000000000000230>.' }, { ...observed, important: 'non' },
    { ...observed, fait: 'Le marché est ouvert.' }
  ] });
  assert.deepEqual(await previewWorld({ text: citation, world }, fake), []);
});

test('aperçu sans RP ou lieu sans appel, échec explicite si réponse inutilisable', async () => {
  const fake = simulation(429, {}, { consequences: Array(6).fill(observed) });
  assert.deepEqual(await previewWorld({ text: citation }, fake), []);
  assert.deepEqual(await previewWorld({ text: '[HRP] en pause', world }, fake), []);
  assert.equal(fake.calls.length, 0);
  await assert.rejects(previewWorld({ text: citation, world }, fake), /quota/);
  await assert.rejects(previewWorld({ text: citation, world }, fake), /indisponible/);
  await assert.rejects(previewWorld({ text: citation, world }, fake), /indisponible/);
});
