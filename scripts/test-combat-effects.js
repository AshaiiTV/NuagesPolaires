'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {test} = require('node:test');
const range = require('../assets/js/combat-range');
const effects = require('../assets/js/combat-effects');

const actor = (type, options = {}) => ({type, pvCur:30, zone:1, statuts:[], ...options});
const outfit = {helmet:'Heaume', chest:'Cotte de mailles', legs:'Bottes'};
const boosted = () => [{id:'inspire', tours:2}, {id:'renforce', tours:1}];

test('Le navigateur et Node partagent le même calcul et le même placement par défaut', () => {
  const context = {};
  for (const name of ['combat-range', 'combat-effects']) {
    vm.runInNewContext(fs.readFileSync(require.resolve('../assets/js/'+name), 'utf8'), context);
  }
  const fighters = [actor('player'), actor('beast', {equipment:outfit}),
    actor('player', {zone:undefined, statuts:boosted()})];
  const hit = context.NPCombatEffects.hit(fighters, 0, 1, 25);
  assert.deepEqual(JSON.parse(JSON.stringify(hit)), effects.hit(fighters, 0, 1, 25));
  assert.equal(hit.damage, 23);
});

test('Chaque emplacement porté compte selon son barème, sans interpréter noms et descriptions', () => {
  assert.deepEqual(effects.armor({
    helmet:'  Heaume +900  ', chest:{nom:'Cotte', desc:'100 % de réduction', effect:'+42'},
    legs:{id:'bottes'}, weapon:'Bouclier', inventory:[{name:'Casque'}]
  }), {pct:20, parts:[
    {slot:'helmet', label:'Casque', name:'Heaume +900', pct:5},
    {slot:'chest', label:'Plastron', name:'Cotte', pct:10},
    {slot:'legs', label:'Jambières', name:'bottes', pct:5}
  ]});
  assert.equal(effects.armor({helmet:{name:'Fer', nom:'Acier'}}).parts[0].name, 'Fer');
  assert.equal(effects.profile([actor('player', {inventory:[outfit]})], 0).armor.pct, 0);
});

test('Doublons de pièce, emplacements vides et protections inutilisables', () => {
  const repeated = effects.armor({helmet:' Étoffe du gel ', chest:{name:'étoffe du  GEL'}, legs:'Etoffe du gel'});
  assert.equal(repeated.pct, 10);
  assert.deepEqual(repeated.parts.map(p => p.slot), ['chest']);
  for (const entry of [null, 0, [], {}, false, {name:{}}, '—', 'Aucun', 'Aucune', 'Non renseignée',
    'Sans armure', 'Aucun équipement', '  ', {nom:'Tissu', broken:true}, {id:'steel', equipped:false},
    {name:'Peau', disabled:true}, {name:'Fer', active:false}, {name:'Fer', durability:0}]) {
    assert.deepEqual(effects.armor({chest:entry}), {pct:0, parts:[]});
  }
});

test('Le coup suivant tient immédiatement compte des pièces retirées ou cassées', () => {
  const fighters = [actor('beast'), actor('player', {equipment:{...outfit}})];
  const damage = () => effects.hit(fighters, 0, 1, 20).damage;
  assert.equal(damage(), 16);
  fighters[1].equipment.chest = null;
  assert.equal(damage(), 18);
  fighters[1].equipment.helmet = {name:'Heaume', durability:0};
  assert.equal(damage(), 19);
  fighters[1].equipment = {};
  assert.equal(damage(), 20);
  fighters[1].equipment = outfit;
  fighters[1].isSummon = true;
  assert.equal(damage(), 20);
});

test('Les sources alliées incluent le porteur, sans cumul ni propagation aux ennemis', () => {
  const fighters = [
    actor('player', {statuts:[...boosted(), ...boosted()]}),
    actor('player', {statuts:boosted()}),
    actor('beast', {statuts:boosted()}),
    actor('player', {zone:0, statuts:boosted()}),
    actor('player', {pvCur:0, statuts:boosted()})
  ];
  const p = effects.profile(fighters, 0);
  assert.deepEqual(p.inspire, [0,1]);
  assert.deepEqual(p.renforce, [0,1]);
  assert.equal(p.attackPct, 10);
  assert.equal(p.defensePct, 10);
  assert.deepEqual(effects.profile(fighters, 2).renforce, [2]);
  assert.deepEqual(effects.profile(fighters, 4).inspire, []);
});

test('Recul, retour, expiration et KO modifient chaque impact sans recopier de statut', () => {
  const fighters = [actor('player'), actor('beast'), actor('player', {statuts:boosted()})];
  const source = fighters[2];
  const exchange = () => [effects.hit(fighters, 0, 1, 20).damage, effects.hit(fighters, 1, 0, 20).damage];
  assert.deepEqual(exchange(), [22,18]);
  assert.ok(range.push(fighters[1], source));
  assert.deepEqual(exchange(), [20,20]);
  assert.ok(range.move(source, 1));
  assert.deepEqual(exchange(), [22,18]);
  source.statuts.forEach(s => s.tours--);
  assert.deepEqual(exchange(), [22,20]);
  source.pvCur = 0;
  assert.deepEqual(exchange(), [20,20]);
  assert.deepEqual(fighters[0].statuts, []);
});

test('Fragilisé ne se transmet pas et se combine avant un unique arrondi', () => {
  const fighters = [actor('beast', {statuts:[{id:'inspire'}]}),
    actor('player', {equipment:outfit}), actor('player', {statuts:[{id:'fragilise'}, {id:'renforce'}]})];
  const hit = () => effects.hit(fighters, 0, 1, 12);
  assert.equal(hit().defense.fragilise, false);
  assert.equal(hit().defense.defensePct, 30);
  assert.equal(hit().damage, 10);
  fighters[1].statuts.push({id:'fragilise'}, {id:'fragilise'});
  assert.equal(hit().defense.defensePct, 20);
  assert.equal(hit().pct, -10);
  assert.equal(hit().damage, 11);
  fighters[1].equipment = {};
  fighters[2].statuts = [];
  assert.equal(hit().defense.defensePct, -10);
  assert.equal(hit().damage, 14);
});

test('Statuts expirés, invalides ou absents et dégâts nuls restent sans effet', () => {
  const fighters = [
    actor('player', {statuts:{id:'inspire'}}),
    actor('player', {statuts:[null, {}, false, {id:'inspire', tours:'x'}, {id:'renforce', tours:0},
      {id:'inspire', tours:-1}, {id:'renforce', tours:true}]}),
    null, actor('beast', {statuts:boosted(), equipment:outfit})
  ];
  assert.equal(effects.profile(fighters, 0).attackPct, 0);
  assert.equal(effects.profile(fighters, 1).defensePct, 0);
  assert.equal(effects.profile(null, 0).defensePct, 0);
  for (const value of [0, -1, null, NaN, Infinity, {}, '12 dégâts']) {
    assert.equal(effects.hit(fighters, 0, 3, value).damage, 0);
  }
  assert.equal(effects.hit(fighters, 0, 3, 0.1).damage, 1);
});

test('Lire les effets ne modifie ni la fiche ni les autres calculs', () => {
  const fighters = [actor('beast'), actor('player', {equipment:outfit, statuts:boosted()})];
  const original = structuredClone(fighters);
  const a = effects.hit(fighters, 0, 1, 12);
  a.defense.armor.parts[0].pct = 100;
  a.defense.renforce.pop();
  assert.deepEqual(fighters, original);
  const b = effects.hit(fighters, 0, 1, 12);
  assert.equal(b.defense.armor.parts[0].pct, 5);
  assert.deepEqual(b.defense.renforce, [1]);
  assert.equal(b.damage, 8);
});
