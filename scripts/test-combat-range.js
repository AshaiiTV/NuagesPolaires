'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {test} = require('node:test');
const range = require('../assets/js/combat-range');

const actor = (zone, type = 'player') => ({zone, type, pvCur:30});
const targets = (fighters, entry) => range.targets(fighters, 0, entry).map(pair => pair.ti);

test('Le navigateur et Node exposent le même moteur de placement', () => {
  const context = {};
  vm.runInNewContext(fs.readFileSync(require.resolve('../assets/js/combat-range'), 'utf8'), context);
  assert.deepEqual(Object.keys(context.NPCombatRange), Object.keys(range));
  assert.equal(context.NPCombatRange.label({}), 'B');
});

test('Archives sans placement et lectures successives sans mutation', () => {
  const fighters = [Object.freeze({type:'player',pvCur:25}), Object.freeze({type:'beast',pvCur:15})];
  assert.equal(range.position(fighters[0]), 1);
  assert.equal(range.distance(...fighters), 0);
  assert.deepEqual(targets(fighters, {action:'frappe',target:'1'}), [1]);
  assert.deepEqual(targets(fighters, {aoe:true}), [1]);
  assert.equal(range.position({zone:-1}), 1);
  assert.equal(range.position({zone:3}), 1);
});

test('Un déplacement franchit exactement une zone et ne touche pas aux ressources', () => {
  const f = {...actor(0),epCur:50};
  assert.equal(range.label(f), 'A');
  for (const zone of [null, undefined, '1', NaN, -1, 0, 0.5, 2, 3]) {
    assert.equal(range.move(f, zone), false);
    assert.equal(f.zone, 0);
  }
  assert.equal(range.move(f, 1), true);
  assert.equal(range.move(f, 2), true);
  assert.equal(range.label(f), 'C');
  assert.equal(range.move(f, 1), true);
  assert.deepEqual(f, {...actor(1),epCur:50});
  assert.equal(range.move({zone:1,pvCur:0}, 0), false);
});

test('Le recul respecte les deux bords et ne traverse jamais le lanceur', () => {
  for (const [from,to,after] of [[0,0,1],[1,1,2],[2,2,1],[0,1,2],[2,1,0],[1,0,0],[1,2,2],[0,2,2]]) {
    const attacker = actor(from), target = actor(to);
    assert.equal(range.push(attacker, target), after !== to);
    assert.equal(target.zone, after);
    assert.equal(attacker.zone, from);
  }
});

test('La résolution recontrôle la position après déplacement ou recul', () => {
  const fighters = [actor(0),actor(0,'beast')];
  const attack = {action:'frappe',target:1};
  const shot = {action:'tir',target:1};
  assert.deepEqual(targets(fighters, attack), [1]);
  assert.deepEqual(targets(fighters, shot), []);
  assert.equal(range.push(...fighters), true);
  assert.deepEqual(targets(fighters, attack), []);
  assert.deepEqual(targets(fighters, {action:'pugilat',target:1}), []);
  assert.deepEqual(targets(fighters, shot), [1]);
  assert.equal(range.move(fighters[1], 2), true);
  assert.equal(range.distance(...fighters), 2);
  assert.deepEqual(targets(fighters, shot), [1]);
});

test('Une capacité reste libre sauf indication de portée explicite', () => {
  const fighters = [actor(0), actor(2), actor(0)];
  const skill = {action:'capacite',target:1};
  assert.deepEqual(targets(fighters, skill), [1]);
  assert.deepEqual(targets(fighters, {...skill,rangeType:'cac'}), []);
  assert.deepEqual(targets(fighters, {...skill,rangeType:'distance'}), [1]);
  assert.deepEqual(targets(fighters, {...skill,rangeType:'distance',target:2}), []);
  assert.deepEqual(targets(fighters, {...skill,rangeType:'cac',target:2}), [2]);
});

test('Une zone touche uniquement ses occupants vivants, avec ou sans alliés', () => {
  const fighters = [actor(1),actor(1),actor(1,'beast'),actor(2,'beast'),{...actor(1,'beast'),pvCur:0},null];
  const area = {action:'capacite',aoe:true,zone:1};
  assert.deepEqual(range.targets(fighters,0,area), [{target:fighters[2],ti:2}]);
  assert.deepEqual(targets(fighters,{...area,aoeIncludesAllies:true}), [1,2]);
  assert.deepEqual(targets(fighters,{...area,zone:2}), [3]);
  assert.deepEqual(targets(fighters,{...area,zone:0}), []);
  assert.deepEqual(targets(fighters,{...area,zone:7}), []);
  assert.deepEqual(targets(fighters,{...area,rangeType:'distance'}), []);
  assert.equal(range.move(fighters[2], 0), true);
  assert.deepEqual(targets(fighters,area), []);
  assert.deepEqual(targets(fighters,{aoe:true}), [2,3]);
});

test('Aucune frappe sur soi, un KO ou une cible absente ou mal désignée', () => {
  const fighters = [actor(1),actor(1),{...actor(1),pvCur:0}];
  for (const target of [0,'0',2,3,null,undefined,'','1abc',-1,1.5]) {
    assert.deepEqual(targets(fighters, {action:'frappe',target}), []);
  }
  assert.deepEqual(targets(fighters, {action:'frappe',target:1}), [1]);
  fighters[0].pvCur = 0;
  assert.deepEqual(targets(fighters, {action:'frappe',target:1}), []);
});
