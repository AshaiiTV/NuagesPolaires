'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { publishedEffects, playerEffects } = require('../netlify/functions/_shared/mj-effects');

const players = [{ id: 'a', name: 'Iris du Lac' }, { id: 'b', name: 'Éole' }, { id: 'c', name: 'Lina' }];
const bindings = [
  { playerId: 'a', bindingId: '1', discordId: '810000000000000001' },
  { playerId: 'b', bindingId: '2', discordId: '810000000000000002' }
];
const publish = text => publishedEffects(text, bindings, players);
const message = (text, changes) => ({
  playerId: 'a', discordId: bindings[0].discordId, messageId: '810000000000000003', text, ...changes
});
const collect = text => playerEffects([message(text)], bindings, players);
const mj = (id, active = true) => ({ playerId: 'a', bindingId: '1', id, active });
const own = id => ({ playerId: 'a', messageId: message().messageId, id, active: true });

test('Une publication nomme la cible de la blessure, jamais un tiers hors scène', () => {
  for (const text of [
    'Iris du Lac est blessée à la jambe gauche.', 'La lame blesse Iris à la jambe.',
    '*Iris se blesse à l’épaule.*', 'Iris a été grièvement blessée au bras droit.',
    'La flèche a blessé Iris du Lac au flanc.', 'Iris subit une blessure au ventre.',
    'La porte claque. **Iris** s’est blessée ! Lina est blessée.'
  ]) assert.deepEqual(publish(text), [mj('blesse')], text);
  assert.deepEqual(publish('Éole saigne du nez. Iris est brûlée à la main. Lina est empoisonnée.'), [
    { playerId: 'b', bindingId: '2', id: 'saignement', active: true }, mj('brulure')
  ]);
});

test('Seul le dernier état explicite du passage compte, séparément par statut', () => {
  for (const text of [
    'Iris est guérie.', 'La plaie d’Iris se referme.', 'Iris a guéri de sa blessure.',
    'La blessure d’Iris du Lac est guérie.', 'Iris n’est plus blessée à la jambe.'
  ]) assert.deepEqual(publish(text), [mj('blesse', false)], text);
  assert.deepEqual(publish('Iris est blessée. Iris saigne. Iris est guérie. Iris saigne encore.'), [
    mj('blesse', false), mj('saignement')
  ]);
  assert.deepEqual(publish('Iris est guérie. Iris se blesse. Le saignement d’Iris cesse.'), [
    mj('blesse'), mj('saignement', false)
  ]);
});

test('Application et fin explicites des autres statuts par le MJ', () => {
  const states = {
    empoisonne: 'empoisonnée', brulure: 'brûlée', gel: 'gelée', etourdi: 'étourdie',
    entrave: 'entravée', aveugle: 'aveuglée', silence: 'réduite au silence',
    peur: 'terrifiée', fragilise: 'fragilisée', renforce: 'renforcée', inspire: 'inspirée'
  };
  for (const [id, label] of Object.entries(states)) {
    assert.deepEqual(publish('Iris est ' + label + '.'), [mj(id)], label);
    assert.deepEqual(publish('Iris n’est plus ' + label + '.'), [mj(id, false)], label);
  }
  assert.deepEqual(publish('Iris a peur. Iris cesse de saigner.'), [mj('peur'), mj('saignement', false)]);
  assert.deepEqual(publish('Iris n’a plus peur. Iris saigne.'), [mj('peur', false), mj('saignement')]);
});

test('Ni hypothèse, ni négation, ni tentative, ni sujet implicite, ni image figurée', () => {
  for (const text of [
    'Iris n’est pas blessée.', 'Iris ne saigne pas.', 'Iris n’est pas guérie.',
    'Iris n’est plus gravement blessée.', 'Iris est presque guérie.', 'Iris est partiellement guérie.',
    'Si Iris est blessée, elle recule.', 'Si elle échoue,\nIris est blessée.',
    'Si elle échoue\nIris est blessée.', 'Iris est blessée\nsi la flèche touche.',
    'Iris est blessée si le jet échoue.', 'Iris est peut-être blessée.', 'Iris est blessée ?',
    'Iris est blessée…', 'Iris est blessée...', 'La lame pourrait blesser Iris.',
    'Iris veut se blesser.', 'Iris tente de guérir Éole.', 'Iris feint d’être blessée.',
    'Iris dit que Lina est blessée.', 'Iris semble blessée.', 'Iris évite la blessure.',
    'Elle est blessée.', 'Iris recule. Il saigne.', 'Tu es blessé.', 'On est blessé.',
    'Iris est blessée dans son orgueil.', 'Iris brûle d’impatience.', 'Iris inspire profondément.',
    'Le sang d’Iris coule dans ses veines.', 'La blessure est guérie.', 'Iris soigne sa jambe.',
    'Iris est touchée.', 'Je suis blessée.', 'Iris se souvient de sa blessure.',
    'Iris et Éole sont blessés.', 'Irisia est blessée.', 'Le portrait d’Iris est brûlé.'
  ]) assert.deepEqual(publish(text), [], text);
});

test('Répliques, citations, pensées, corrections et apartés ne modifient aucune fiche', () => {
  for (const text of [
    '« Iris est blessée. Iris saigne. »', '« Elle tombe.\nIris saigne.\n»',
    '“Iris saigne.”', '"Iris est guérie."', "'Iris saigne.'", '‘Iris est blessée.’',
    '— Faux ! Iris est blessée.', '- Iris saigne.', 'Elle crie : Iris saigne.',
    'Iris est blessée ! dit-elle.', 'Elle imagine :\n\nIris saigne.', '[Pensée. Iris saigne. Fin.]',
    '~~Ancienne version. Iris saigne. Fin.~~', '||Secret. Iris saigne. Fin.||',
    'Elle pense :\nIris est blessée.', '(Iris est blessée.)', '> Iris est blessée.',
    '>>> Une citation.\nIris est blessée.', '`Iris saigne.`', '```\nIris saigne.\n```',
    '~~Iris saigne.~~', '((Iris est blessée.))', '[HRP] Iris est blessée.',
    'OOC : Iris est blessée.', '// Iris saigne.', 'Iris est « soi-disant » blessée.'
  ]) {
    assert.deepEqual(publish(text), [], text);
    assert.deepEqual(collect(text), [], text);
  }
  const mixed = '[HRP] Iris est guérie.\n[RP] *Iris saigne.* // Iris est blessée.';
  assert.deepEqual(publish(mixed), [mj('saignement')]);
  assert.deepEqual(collect(mixed), [own('saignement')]);
});

test('Un prénom ambigu, même hors groupe, ne suffit pas. Le nom complet unique suffit', () => {
  const sheets = [...players, { id: 'd', name: 'Íris du Pont' }, { id: 'e', name: 'Eole' }];
  const text = 'Iris saigne. Éole est blessé. Iris du Lac est étourdie.';
  assert.deepEqual(publishedEffects(text, bindings, sheets), [mj('etourdi')]);
  assert.deepEqual(playerEffects([message(text)], bindings, sheets), [own('etourdi')]);
  assert.deepEqual(publishedEffects('Iris du Lac est blessée.', bindings, [...sheets, { id: 'f', name: 'Iris du Lac' }]), []);
  assert.deepEqual(publishedEffects('Iris saigne.', bindings, [...players, { id: 'f', name: 'Mila « Iris »' }]), []);
  assert.deepEqual(playerEffects([message('Je saigne.')], bindings, sheets), [own('saignement')]);
});

test('Un joueur lié ne peut constater qu’un préjudice physique propre', () => {
  for (const text of [
    '*Je me blesse à la jambe.*', 'Je suis blessée.', 'Je me suis blessée à la main.',
    'Iris est blessée.', 'La lame blesse Iris à la jambe.', 'J’ai une blessure au bras.'
  ]) assert.deepEqual(collect(text), [own('blesse')], text);
  assert.deepEqual(collect('Je saigne du nez. Iris saigne. Je suis étourdie.'), [own('saignement'), own('etourdi')]);
  for (const text of [
    'Éole est blessé.', 'Je blesse Éole.', 'Je le blesse.', 'Elle saigne.', 'Je ne saigne pas.',
    'Je suis guérie.', 'Iris ne saigne plus.', 'Iris est renforcée.', 'Je suis inspirée.',
    'J’ai peur.', 'Je suis réduite au silence.', 'Je suis fragilisée.', 'Je voudrais me blesser.',
    '— Je suis blessée.', '« Je saigne. »', 'Je suis blessée ?', '// Je saigne.'
  ]) assert.deepEqual(collect(text), [], text);
});

test('Aucune attribution sans liaison unique et cohérente', () => {
  const first = bindings[0];
  for (const links of [
    [], [{ ...first, discordId: undefined }], [{ ...first, discordId: 'invalide' }],
    [first, { ...bindings[1], discordId: first.discordId }], [first, { ...bindings[1], playerId: 'a' }]
  ]) {
    assert.deepEqual(publishedEffects('Iris saigne.', links, players), []);
    assert.deepEqual(playerEffects([message('Je saigne.')], links, players), []);
  }
  assert.deepEqual(publishedEffects('Iris saigne.', [{ ...first, bindingId: '' }], players), []);
  assert.deepEqual(playerEffects([
    message('Je saigne.', { discordId: bindings[1].discordId }), message('Je saigne.', { playerId: 'b' }),
    message('Je saigne.', { messageId: '' }), message('Je saigne.', { discordId: undefined })
  ], bindings, players), []);
  assert.deepEqual(playerEffects([message('Je saigne.'), message('Je saigne.', { messageId: '810000000000000004' })],
    bindings, players), [own('saignement'), { ...own('saignement'), messageId: '810000000000000004' }]);
});
