'use strict';

const assert = require('node:assert/strict');
const {test} = require('node:test');
const {applyGame, MAX_NAME, MAX_OPS} = require('../netlify/functions/_shared/mj-game-rules');
const {outfit} = require('../assets/js/character-skins');
const {armor} = require('../assets/js/combat-effects');

const sheet = (overrides = {}) => ({
  id:'p_test', name:'Personnage', classe:'Duelliste', level:1, xp:25, xpMax:30, progressionVersion:1,
  pvCur:24, pvMax:30, epCur:5, epMax:50, emCur:15, emMax:20,
  equipment:{helmet:null, chest:null, legs:null}, inventory:[], history:[], statuts:[{id:'gel'}],
  journal:'Texte conservé', ...overrides
});
const options = {now:1200, sourceId:'référence interne'};
const gain = (name,qty=1) => ({kind:'gain',name,qty});
const use = (name,qty=1) => ({kind:'consume',name,qty});
const equip = name => ({kind:'equip',name});
const takeOff = slot => ({kind:'unequip',slot});
const xp = qty => ({kind:'xp',qty});

test('Reprendre une arme du Serment rangée ne crée aucune copie ni nouvel objet', () => {
  const before=sheet({arme:'Épée du serment'});
  const bare=applyGame(before,[takeOff('weapon')]);
  const take={kind:'equip',slot:'weapon',name:before.arme};
  const restored=applyGame(bare,[take]);
  assert.equal(Object.hasOwn(restored.equipment,'weapon'),false);
  assert.deepEqual(restored.inventory,[]);
  assert.throws(()=>applyGame(bare,[{...take,name:'Arc de cristal'}]));
  assert.throws(()=>applyGame(restored,[take]));
});

test('Un lot est reproductible, sans mutation ni transmission de la source à la fiche', () => {
  const player = sheet(), original = structuredClone(player);
  const ops = [gain('Potions de soin',3),use('potion de soin'),gain('Clé du phare')];
  const result = applyGame(player, ops, options);
  assert.deepEqual(result,applyGame(player,ops,options));
  assert.deepEqual(result.inventory.map(i=>[i.category,i.qty]),[['Consommable',2],['Divers',1]]);
  assert.equal(result.history[1].itemId,result.inventory[0].id);
  assert.notEqual(result.inventory[0].id,result.inventory[1].id);
  assert.equal(result.history[0].ts,1200);
  assert.ok(!JSON.stringify(result).includes(options.sourceId));
  assert.deepEqual(result.statuts,player.statuts);
  assert.equal(result.journal,player.journal);
  assert.throws(()=>applyGame(player,[...ops,use('Potion de soin',3)]), /insuffisante/);
  assert.deepEqual(player,original);
});

test('L’identité exacte de la pile prévaut sur le pluriel et les doublons sont refusés', () => {
  const item={id:'a',name:'Gemme Écarlate',category:'Gemme',qty:5,desc:'Ancienne récompense'};
  const player=sheet({inventory:[item]});
  assert.deepEqual(applyGame(player,[gain('gemmes ecarlate')]).inventory,[{...item,qty:6}]);
  const plural={...item,id:'b',name:'Gemmes Écarlate'};
  assert.deepEqual(applyGame(sheet({inventory:[item,plural]}),[use('Gemme écarlate')]).inventory,[{...item,qty:4},plural]);
  const ambiguous=sheet({inventory:[item,{...item,id:'c',category:'Divers'}]});
  assert.throws(()=>applyGame(ambiguous,[use(item.name)]),/Plusieurs objets/);
  assert.throws(()=>applyGame(ambiguous,[gain(item.name)]),/Plusieurs objets/);
  assert.throws(()=>applyGame(sheet({inventory:[item,{...plural,id:'a'}]}),[use(item.name)]),/identifiant/);
  assert.throws(()=>applyGame(player,[use('Gemme de glace')]),/insuffisante/);
  assert.equal(applyGame(sheet(),[gain('Gemme Blanche')]).inventory[0].category,'Gemme');
  const helmets=applyGame(sheet(),[gain('Casques de cuir',2),equip('Casque de cuir')]);
  assert.equal(helmets.equipment.helmet.name,'Casques de cuir');
  assert.equal(helmets.inventory[0].qty,2);
});

test('La tenue référence le stock réel, ses matières et son état. Retirer le dernier exemplaire libère la pièce', () => {
  const item={id:'cuir',qty:2,name:'Plastron du guet',material:'cuir',tone:'or',category:'Équipement',durability:3};
  const player=sheet({inventory:[item]});
  const result=applyGame(player,[equip(item.name),gain('Arc de cristal'),equip('Arc de cristal'),use(item.name)]);
  assert.equal(armor(result.equipment).pct,10);
  assert.deepEqual(outfit(result).chest,{name:item.name,kind:'leather',tone:'gold'});
  assert.equal(outfit(result).weapon.kind,'bow');
  assert.deepEqual(result.inventory[0],{...item,qty:1});
  assert.equal(result.equipment.chest.qty,undefined);
  assert.equal(result.equipment.chest.durability,3);
  const after=applyGame(result,[takeOff('weapon'),use(item.name)]);
  assert.equal(outfit(after,'Épée du serment').weapon,null);
  assert.equal(armor(after.equipment).pct,0);
  assert.equal(after.inventory[1].qty,1);
  assert.equal(after.inventory[0].qty,0);
  assert.equal(applyGame(player,[takeOff('weapon')]).equipment.weapon,null);
  assert.throws(()=>applyGame(after,[takeOff('weapon')]));
  assert.throws(()=>applyGame(result,[{kind:'unequip',name:'Arc forgé',slot:'weapon'}]));
  assert.equal(applyGame(result,[{kind:'unequip',name:'Arc de cristal'}]).equipment.weapon,null);
});

test('Un objet absent, inactif, cassé ou incompatible ne protège jamais la fiche', () => {
  const item={id:'casque',qty:1,name:'Heaume de givre'};
  for (const patch of [{qty:0},{durability:0},{disabled:true},{active:false},{broken:true},{category:'Consommable'}]) {
    assert.throws(()=>applyGame(sheet({inventory:[{...item,...patch}]}),[equip(item.name)]));
  }
  assert.throws(()=>applyGame(sheet(),[equip(item.name)]));
  assert.throws(()=>applyGame(sheet(),[gain(item.name),{...equip(item.name),slot:'chest'}]));
  assert.throws(()=>applyGame(sheet(),[gain(item.name),equip(item.name),equip(item.name)]));
  for (const name of ['Potion de soin','Fragment d’arc','Gemme violette','Caillou']) {
    assert.throws(()=>applyGame(sheet(),[gain(name),{...equip(name),slot:'helmet'}]));
  }
});

test('Les ressources sont bornées et les dépenses consignent le changement réel', () => {
  const player=sheet();
  const result=applyGame(player,[{kind:'hp',qty:-32},{kind:'em',qty:9},{kind:'ep',qty:-3}]);
  assert.deepEqual([result.pvCur,result.emCur,result.epCur],[0,20,2]);
  assert.deepEqual(result.history.map(h=>h.text),['PV 24 → 0','EM 15 → 20','EP 5 → 2']);
  assert.throws(()=>applyGame(sheet({pvCur:1000}),[{kind:'hp',qty:-1}]));
});

test('Le franchissement de plusieurs niveaux respecte le Serment, le KO et le profil acquis', () => {
  const player=sheet({pvCur:0,mjProfile:{extra:'conservé'},branch:"L'Élan Tranchant"});
  const earned=applyGame(player,[xp(70)],options);
  assert.deepEqual([earned.level,earned.xp,earned.xpMax],[3,5,90]);
  assert.deepEqual([earned.pvMax,earned.epMax,earned.emMax],[42,62,24]);
  assert.deepEqual([earned.pvCur,earned.epCur,earned.emCur],[0,62,24]);
  assert.deepEqual(earned.history.map(h=>h.type),['xp','level','level']);
  assert.equal(earned.mjProfile.level,3);
  assert.equal(earned.mjProfile.extra,'conservé');
  assert.equal(earned.mjProfile.weaponDamage,14);
  assert.equal(earned.mjProfile.abilities[0].level,3);
  assert.match(earned.mjProfile.abilities[0].effect,/\b11\b/);
  const custom=applyGame(sheet(),[xp(5)],{serments:{Duelliste:{pvN:8,epN:0}}});
  assert.deepEqual([custom.pvMax,custom.epMax,custom.emMax],[38,50,22]);
});

test('La migration du Serment historique ne crédite pas deux fois l’expérience', () => {
  const player=sheet({progressionVersion:0,sLevel:3,sXp:10,sXpMax:30});
  const next=applyGame(player,[xp(5)]);
  assert.deepEqual([next.level,next.xp,next.xpMax,next.progressionVersion],[3,35,90,1]);
  assert.equal(Object.hasOwn(next,'sXp'),false);
  assert.equal(next.pvCur,36);
  assert.equal(player.sXp,10);
});

test('Aucune élévation de droits ou donnée de fiche via une opération fabriquée', () => {
  const player=sheet();
  for (const op of [null, [], {kind:'constructor'}, {kind:'__proto__'},
    {...gain('Épée'),category:'Équipement',bonus:100}, {...gain('Épée'),playerId:'autre'},
    gain('<i>Faux</i>'), gain('a'.repeat(MAX_NAME+1)), gain(''), gain('A\nB'),
    gain('Item',0), gain('Item','42'), gain('Item',1000), use('Item',-1),
    xp(-1),xp(1.5),xp(Infinity),xp(100001),{kind:'em',qty:NaN}, {kind:'ep',qty:'1'},
    {kind:'hp',qty:0}, takeOff('__proto__'), {...xp(2),inventory:[]}
  ]) assert.throws(()=>applyGame(player,[op]),{code:'GAME_RULE'});
  assert.throws(()=>applyGame(player,Array(MAX_OPS+1).fill(xp(1))));
});

test('La limite du sac ne fait perdre aucun objet et les deux cents dernières entrées restent lisibles', () => {
  const inventory=Array.from({length:500},(_,id)=>({name:'Objet '+id,id,qty:1}));
  const player=sheet({inventory,history:Array.from({length:200},(_,i)=>({ts:i}))});
  assert.throws(()=>applyGame(player,[gain('Autre objet')]),/500/);
  const next=applyGame(player,[gain('Objet 0')],options);
  assert.equal(next.inventory[0].qty,2);
  assert.equal(next.history.length,200);
  assert.equal(next.history[0].ts,1);
  assert.equal(next.history[199].ts,options.now);
});
