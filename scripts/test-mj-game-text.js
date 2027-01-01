'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const {gameProposals, actionProposals} = require('../netlify/functions/_shared/mj-game-text');

const players = [{id:'a',name:'Iris du Lac'}, {id:'b',name:'Éole'}, {id:'c',name:'Lina'}];
const bindings = [
  {playerId:'a',bindingId:'1',discordId:'810000000000000001'},
  {playerId:'b',bindingId:'2',discordId:'810000000000000002'}
];
const mj = text => gameProposals(text,bindings,players);
const own = text => actionProposals(text,'a');
const item = (kind,name,qty=1) => ({playerId:'a',kind,name,qty});

test('Les opérations suivent chaque phrase du MJ, avec le nom exact de la pièce et le bon destinataire', () => {
  const text = '*Iris ramasse 2 Potions de soin.* Iris boit une Potion de soin. Éole reçoit la Clé d’Argent. ' +
    '**Iris du Lac** équipe son Plastron de cuir. Iris retire son plastron. Iris perd 3 PV. Iris gagne 10 XP.';
  assert.deepEqual(mj(text), [
    item('gain','Potions de soin',2),item('consume','Potion de soin'),
    {playerId:'b',kind:'gain',name:'Clé d’Argent',qty:1},
    {playerId:'a',kind:'equip',name:'Plastron de cuir',slot:'chest'},
    {playerId:'a',kind:'unequip',slot:'chest'},
    {playerId:'a',kind:'hp',qty:-3},
    {playerId:'a',kind:'xp',qty:10}
  ]);
  assert.deepEqual(mj('Iris reçoit l’Élixir de l’aube. Iris ramasse trois Éclats de givre. Iris consomme 2× Éclats de givre.'), [
    item('gain','Élixir de l’aube'),item('gain','Éclats de givre',3),item('consume','Éclats de givre',2)
  ]);
  assert.deepEqual(own('Je ramasse les trois pièces.'),[item('gain','pièces',3)]);
});

test('Seule une quantité explicite de ressource dans la narration du MJ vaut une suggestion chiffrée', () => {
  for (const [phrase,kind,qty] of [
    ['perd 4 PV','hp',-4], ['récupère 3 points de vie','hp',3], ['regagne 1 point de vie','hp',1],
    ['dépense 2 EP','ep',-2], ['consomme 5 EM','em',-5], ['gagne 2 EM','em',2], ['récupère 7 EP','ep',7],
    ['gagne 15 points d’expérience','xp',15], ['reçoit 2 XP','xp',2]
  ]) assert.deepEqual(mj('Iris '+phrase+'.'), [{playerId:'a',kind,qty}],phrase);
  for (const phrase of ['perd 1 XP','perd 1 point','perd toute sa vie','gagne -4 XP','perd -1 PV',
    'récupère 100001 PV','gagne 10 XP par tour','consomme 0 EP','gagne 1.5 XP','perd 1,5 EM',
    'reçoit 3 blessures','reçoit 4 dégâts','reçoit 1 coup','récupère son souffle','reçoit du courage']) {
    assert.deepEqual(mj('Iris '+phrase+'.'),[],phrase);
  }
});

test('Sans validation, le texte du joueur ne suggère que ses propres gestes matériels', () => {
  assert.deepEqual(own('Je ramasse une Potion de soin. Je bois une Potion de soin. J’équipe mon arc.'),[
    item('gain','Potion de soin'),item('consume','Potion de soin'),
    {playerId:'a',kind:'equip',name:'arc',slot:'weapon'}
  ]);
  assert.deepEqual(own('J’utilise un Bandage. *Je bois une Potion de vie.* Je mange ma Ration.'), [
    item('consume','Bandage'),item('consume','Potion de vie'),item('consume','Ration')
  ]);
  for (const text of ['Éole ramasse une fiole.', 'Iris gagne 10 XP.', 'Je récupère 4 PV.', 'Je gagne 3 XP.',
    'Je reçois 30 points d’expérience.', 'Je consomme 2 EP.', 'Je regagne 12 EM.', 'Je dépense 7 EP.',
    'Je donne un élixir à Éole.', 'Je prends son casque.', 'Je retire son plastron.', 'Je déséquipe ses bottes.',
    'Je bois sa potion.', 'J’utilise mon épée.', 'J’équipe Éole avec une épée.', 'Je retire un parchemin.']) {
    assert.deepEqual(own(text),[],text);
  }
  assert.deepEqual(actionProposals('Je ramasse une clé.',''),[]);
  assert.deepEqual(mj('Je ramasse une clé.'),[]);
});

test('La silhouette et la proposition utilisent les mêmes emplacements', () => {
  for (const [name,slot] of [['Épée claire','weapon'],['Casque de givre','helmet'],['Robe de soie','chest'],['Bottes en cuir','legs']]) {
    assert.deepEqual(mj('Éole équipe '+name+'.'), [{playerId:'b',kind:'equip',name,slot}]);
    assert.deepEqual(own('Je retire '+name+'.'), [{playerId:'a',kind:'unequip',slot,name}]);
  }
  assert.deepEqual(own('Je déséquipe mon arme.'), [{playerId:'a',kind:'unequip',slot:'weapon'}]);
});

test('Les noms ambigus, les comptes incohérents et les tiers hors scène ne désignent personne', () => {
  const sheets = [...players,{id:'d',name:'Iris du Pont'},{id:'e',name:'Eole'}];
  assert.deepEqual(gameProposals('Iris reçoit une clé. Éole gagne 2 XP. Iris du Lac ramasse un sac.',bindings,sheets),[item('gain','sac')]);
  assert.deepEqual(gameProposals('Éole gagne 2 XP.',bindings,[...players,{id:'d',name:'Tom « Eole »'}]),[]);
  for (const links of [[],[{...bindings[0],bindingId:''}],[{...bindings[0],discordId:'mauvais'}],
    [bindings[0],bindings[0]], [bindings[0],{...bindings[1],discordId:bindings[0].discordId}]]) {
    assert.deepEqual(gameProposals('Iris reçoit une clé.',links,players),[]);
  }
  assert.deepEqual(mj('Lina ramasse une clé. Irisia gagne 4 XP. Il équipe son épée. Iris et Éole gagnent 4 XP.'),[]);
});

test('HRP, apartés, paroles, citations et pensées ne sont pas des décisions de jeu', () => {
  for (const text of [
    '« Iris gagne 10 XP. Je bois une potion. »','> Iris gagne 5 XP.', '>>> Elle murmure.\nIris ramasse une clé.',
    '[Pensée. Je bois une potion.]', '~~Iris ramasse une clé.~~', '||Je ramasse une pièce.||',
    '"Je ramasse un sac."', '“Iris ramasse une clé.”', '‘Je consomme une potion.’', "'Je bois mon élixir.'",
    'Elle annonce : Iris gagne 3 XP.', 'Elle prétend :\nJe bois la potion.', 'Iris gagne 2 XP ! dit-il.',
    '— Je bois une potion.', '- Une rumeur. Iris gagne 3 XP.', '((Je bois une potion.))', '[HRP] Je bois une potion.',
    'HRP : Iris gagne 10 XP.', '[OOC]\nIris gagne 3 XP.', '// Iris gagne 3 XP.', '(Je bois une potion.)',
    '\x60Iris gagne 8 XP.\x60','\x60\x60\x60\nJe bois une potion.\n\x60\x60\x60'
  ]) {
    assert.deepEqual(mj(text),[],text);
    assert.deepEqual(own(text),[],text);
  }
  assert.deepEqual(own('[HRP] Je bois le poison.\n[RP] *Je bois une Fiole bleue.* // Je bois une potion.'),[item('consume','Fiole bleue')]);
  assert.deepEqual(mj('[HRP] Iris perd 3 PV.\n[RP] Iris gagne 3 XP. // Iris perd 2 PV.'),[{playerId:'a',kind:'xp',qty:3}]);
});

test('Les conditions, feintes, rétractations, tentatives et doutes ne valident rien', () => {
  for (const text of [
    'Si elle réussit, Iris gagne 2 XP.', 'Si tout se passe bien\nIris gagne 2 XP.', 'Iris gagne 2 XP si la porte s’ouvre.',
    'Iris ne gagne pas 1 XP.', 'Iris gagne 2 XP ?','Iris gagne 3 XP…','Iris gagnera 10 XP.', 'Iris reçoit une clé ou une carte.',
    'Iris perd 2 PV. En fait non.', 'Iris reçoit une fiole. Elle se ravise.', 'Iris croit recevoir un casque.',
    'Je ne bois pas la potion.', 'Je vais boire une potion.', 'Je fais mine de boire une potion.',
    'Je bois une potion\nsi possible.', 'Je bois ma potion mais sans l’avaler.', 'Je bois une potion...','Je bois une potion ?',
    'Je ramasse une clé puis je la repose.', 'Je bois une potion. Je plaisante.', 'Je bois une potion pour de faux.',
    'Je feins de ramasser une clé.', 'Je ramasse peut-être une pièce.', 'Je bois une potion et je mange un fruit.',
    'Je ramasse la clé. Je la repose.', 'Je bois une potion. Ou pas.', 'Iris gagne 2 XP. Non, c’est une plaisanterie.',
    'Je bois une gorgée d’eau.', 'Je bois la moitié de la fiole.', 'Iris récupère la forme.'
  ]) {
    assert.deepEqual(mj(text),[],text);
    assert.deepEqual(own(text),[],text);
  }
});

test('Quantités, noms et nombre de propositions bornés. Les mentions ne sont jamais des objets.', () => {
  for (const name of ['0 pièces', '1000 pièces', '-2 pièces', '1.5 pièce', '1,5 pièce', '1 000 pièces', 'une @mention',
    'une douzaine de pièces', 'des pièces', 'les pièces', 'vingt-cinq pièces', 'les deux trois pièces',
    '<@810000000000000001>', '<b>Épée</b>', 'a'.repeat(101)]) {
    assert.deepEqual(own('Je ramasse '+name+'.'),[],name);
  }
  assert.equal(own('Je ramasse une pièce. '.repeat(30)).length,20);
  assert.deepEqual(own('Je ramasse une pièce. '.repeat(400)),[]);
});
