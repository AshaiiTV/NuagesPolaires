'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { render, importStatus } = require('../assets/js/combat-status');

const defs = { entrave: { label: 'Entravé' }, gel: { label: 'Gel' }, blesse: { label: 'Blessé' } };
const sheet = Object.freeze({
  id: 'hero',
  statuts: Object.freeze([
    Object.freeze({ id: 'entrave', desc: 'Note privée', posedBy: 'Auteur privé', tours: 8 }),
    Object.freeze({ id: 'entrave' }),
    Object.freeze({ id: 'gel' }),
    null, { id: 'inconnu' }, { id: 'toString' }
  ])
});
const hero = () => ({ type: 'player', pid: sheet.id, statuts: [{ id: 'gel', tours: 5 }] });

test('La préparation propose uniquement les statuts disponibles et ne déclenche aucun effet', () => {
  const fighter = hero();
  const html = render(fighter, 2, sheet, defs);
  assert.equal(html.match(/<option /g)?.length, 1);
  assert.match(html, /<option value="entrave">Entravé<\/option>/);
  assert.doesNotMatch(html, /Note privée|Auteur privé|inconnu|toString|Blessé|Gel/);
  assert.match(html, /Statut de la fiche<select id="sim-import-id-2"/);
  assert.match(html, /Tours<input id="sim-import-turns-2"[^>]+min="1" max="10"/);
  assert.match(html, /onclick="cImportStatus\(2\)"/);
  assert.deepEqual(fighter, hero());
});

test('Seuls l’identifiant et la durée choisie passent au combat, sans écraser un statut manuel', () => {
  const fighter = hero();
  assert.equal(importStatus(fighter, sheet, 'gel', '1', defs), false);
  assert.equal(importStatus(fighter, sheet, 'entrave', '3', defs), true);
  assert.equal(importStatus(fighter, sheet, 'entrave', 9, defs), false);
  assert.deepEqual(fighter.statuts, [{ id: 'gel', tours: 5 }, { id: 'entrave', tours: 3 }]);
  assert.equal(render(fighter, 2, sheet, defs), '');
  fighter.statuts[1].tours--;
  assert.equal(sheet.statuts[0].tours, 8);
});

test('La confirmation revérifie le lien, le statut présent et les éventuels doublons', () => {
  const fighter = hero();
  const updated = { id: sheet.id, statuts: [{ id: 'gel' }] };
  assert.ok(render(fighter, 0, sheet, defs));
  assert.equal(importStatus(fighter, updated, 'entrave', 2, defs), false);
  for (const id of ['blesse', 'inconnu', 'toString', '', null]) {
    assert.equal(importStatus(fighter, sheet, id, 2, defs), false);
  }
  fighter.statuts.push({ id: 'entrave', tours: 10 });
  assert.equal(importStatus(fighter, sheet, 'entrave', 2, defs), false);
  assert.deepEqual(fighter.statuts, [{ id: 'gel', tours: 5 }, { id: 'entrave', tours: 10 }]);
});

test('Une invocation, une créature ou une fiche sans lien ne peuvent transmettre de statut', () => {
  for (const [fighter, player] of [
    [{ ...hero(), isSummon: true }, sheet], [{ ...hero(), type: 'beast' }, sheet],
    [hero(), { ...sheet, id: 'other' }], [hero(), undefined], [hero(), { id: sheet.id }],
    [undefined, sheet], [{ type: 'player' }, { statuts: sheet.statuts }]
  ]) {
    assert.equal(render(fighter, 0, player, defs), '');
    assert.equal(importStatus(fighter, player, 'entrave', 2, defs), false);
  }
});

test('La durée de combat est comprise entre un et dix tours entiers', () => {
  for (const turns of [null, true, undefined, [], 0, -1, 11, 1.5, Infinity, NaN, '', '2.5', '2t', '1e1']) {
    const fighter = hero();
    assert.equal(importStatus(fighter, sheet, 'entrave', turns, defs), false);
    assert.deepEqual(fighter, hero());
  }
  for (const turns of [1, '10']) {
    const fighter = { type: 'player', pid: sheet.id };
    assert.equal(importStatus(fighter, sheet, 'entrave', turns, defs), true);
    assert.deepEqual(fighter.statuts, [{ id: 'entrave', tours: Number(turns) }]);
  }
});

test('Les champs du sélecteur restent du texte et son gestionnaire utilise un indice numérique', () => {
  const id = 'x" onclick="alert(1)';
  const html = render(hero(), 0, { id: sheet.id, statuts: [{ id }] }, { [id]: { label: '<b>Test & essai</b>' } });
  assert.match(html, /&lt;b&gt;Test &amp; essai&lt;\/b&gt;/);
  assert.doesNotMatch(html, /<b>|" onclick="alert/);
  assert.equal(render(hero(), '0);alert(1)', sheet, defs), '');
});
