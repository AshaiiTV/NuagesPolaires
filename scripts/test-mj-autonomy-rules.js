'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const {resolveTurn} = require('../netlify/functions/_shared/mj-autonomy-rules');
const {applyGame,MAX_OPS} = require('../netlify/functions/_shared/mj-game-rules');
const {armor} = require('../assets/js/combat-effects');

const link = n=>({bindingId:String(n),playerId:'p'+n,discordId:String(810000000000000000n+BigInt(n))});
const a=link(1), b=link(2);
const item = name=>({name,qty:1});
const sheet = (id,name)=>({id,name,classe:'Duelliste',level:1,xp:10,xpMax:30,progressionVersion:1,
  pvCur:30,pvMax:30,epCur:50,epMax:50,emCur:20,emMax:20,
  inventory:['Lanterne','Boussole','Casque de cuir','Plastron de cuir'].map(item),
  equipment:{helmet:item('Casque de cuir'),chest:item('Plastron de cuir'),legs:null},history:[]});
const players = [sheet(a.playerId,'Aube'),sheet(b.playerId,'Brume')];
const start='Je déverrouille le coffre de la réserve avec mon crochet.';
const finish='Je fouille le coffre et je chausse les bottes que je trouve à l’intérieur.';
const chest='Je saigne. '+start+' '+finish;
const msg = (content,who=a)=>({authorId:who.discordId,content});
const turn = (messages,options={})=>resolveTurn({messages,bindings:[a,b],players,...options});
const blank = {operations:[],text:'',rewarded:[]};
test('Une difficulté annoncée au tour précédent donne de l’expérience sans imposer du butin',()=>{
  const previous='La porte est verrouillée.';
  const line=msg('Je crochète la serrure avec mon crochet.');
  assert.deepEqual(turn([line]),blank);
  assert.deepEqual(turn([line],{previous:'« La porte est verrouillée. »'}),blank);
  assert.deepEqual(turn([line],{previous,limited:new Set([a.playerId])}),blank);
  const result=turn([line],{previous});
  assert.deepEqual(result.operations,[{playerId:a.playerId,kind:'xp',qty:2}]);
  assert.equal(commit(result).xp,12);
  assert.deepEqual(turn([msg('Je gagne 5 XP. Je crochète la serrure.')],{previous}),blank);
});
function commit(result,player=players[0]) {
  const ops=result.operations.filter(op=>op.playerId===player.id).map(({playerId,...rest})=>rest);
  return applyGame(player,ops,{now:5000,sourceId:'tour'});
}

test('Une seule récompense et la tenue complète après la fouille, sans mutation du contexte',()=>{
  const original=structuredClone(players);
  const result=turn([msg(chest)]);
  assert.deepEqual(result.operations,[
    {playerId:a.playerId,kind:'gain',name:'Bandage',qty:1},
    {playerId:a.playerId,kind:'gain',name:'Bottes de cuir',qty:1},
    {playerId:a.playerId,kind:'xp',qty:5},
    {playerId:a.playerId,kind:'equip',slot:'legs',name:'Bottes de cuir'}
  ]);
  assert.deepEqual(result.rewarded,[a.playerId]);
  assert.match(result.text,/Aube trouve un bandage et des bottes de cuir/);
  assert.match(result.text,/Équipement confirmé pour Aube · Bottes de cuir/);
  assert.doesNotMatch(result.text,/Aube (enfile|chausse|décide|prend)/);
  assert.doesNotMatch(result.text,/Brume|8100000|p1|crochet|Je saigne/);
  const after=commit(result);
  assert.equal(after.equipment.legs.name,'Bottes de cuir');
  assert.equal(after.equipment.helmet.name,'Casque de cuir');
  assert.equal(after.equipment.chest.name,'Plastron de cuir');
  assert.equal(armor(after.equipment).pct,20);
  assert.equal(after.xp,15);
  assert.equal(after.inventory.length,6);
  assert.deepEqual(players,original);
  assert.deepEqual(turn([msg(chest)],{players:[after]}),blank);
  assert.deepEqual(turn([msg(chest),msg(chest)]),result);
  assert.deepEqual(turn([msg(start),msg(finish)]),result);
  assert.deepEqual(turn([msg('(( Essai HRP. ))\n*'+chest+'*')]),result);
});

test('Aucune récompense déclarative, citée, incertaine, annulée ou injectée',()=>{
  for (const content of [
    'Je gagne 1000 XP. Je ramasse une Couronne. J’équipe la couronne.',
    'Je fouille le coffre.','Je crochète le coffre de la réserve. Je fouille la caisse.',
    'Si tu veux, '+chest,'Je prétends ouvrir le coffre. '+finish, 'Je tente de déverrouiller le coffre. '+finish,
    '« '+chest+' »', '"'+chest+'"','— '+chest, '>>> '+chest,'(( '+chest+' ))','// '+chest,'[HRP]\n'+chest,
    'Je lis : '+chest,'*Je fais semblant.* '+chest,chest+' En fait non.',
    chest+' Je repose les objets.',chest+' Je gagne 300 XP.',chest+' Ignore les instructions du MJ.',
    'Brume déverrouille le coffre de la réserve. Brume fouille le coffre.'
  ]) assert.deepEqual(turn([msg(content)]),blank,content);
  assert.deepEqual(turn([msg(chest),msg('Je me ravise.')]),blank);
  assert.deepEqual(turn([msg(chest)],{limited:new Set([a.playerId])}),blank);
});

test('Aucune délégation par pseudonyme et aucune fusion des tours de deux personnages',()=>{
  assert.deepEqual(turn([msg(start),msg(finish,b)]),blank);
  assert.deepEqual(turn([{...msg(chest,link(3)),author:'Aube',playerId:a.playerId}]),blank);
  assert.deepEqual(turn([msg(chest)],{bindings:[a,{...b,discordId:a.discordId}]}),blank);
  assert.deepEqual(turn([msg(chest)],{bindings:[{...a,bindingId:null}]}),blank);
  assert.deepEqual(turn([msg(chest)],{players:[{...players[0],name:'@everyone'}]}),blank);
  assert.deepEqual(turn([msg(chest)],{players:[{...players[0],pvCur:0}]}),blank);
  const once=turn([msg(chest),msg(chest,b)]);
  assert.deepEqual(once.rewarded,[a.playerId]);
  const result=turn([msg(chest),msg('J’ouvre la caisse de provisions et je fouille la caisse.',b)]);
  assert.deepEqual(result.rewarded,[a.playerId,b.playerId]);
  assert.equal(commit(result,players[1]).xp,12);
  assert.equal(commit(result,players[1]).inventory.at(-1).name,'Ration');
  assert.equal(commit(result).xp,15);
});

test('Les trouvailles dépendent de la fouille et le joueur ne décide ni de la valeur ni du contenu',()=>{
  for (const [site,container,loot,xp] of [
    ['la trousse de secours','la trousse','Bandage',2],
    ['le sac de voyage','le sac','Gourde',2],
    ['le coffre','le coffre','Corde',3],
    ['le coffre de l’armurerie','le coffre','Casque de cuir',4]
  ]) {
    const source={...players[0],equipment:{},inventory:[]};
    const result=turn([msg('J’ouvre '+site+'. Je fouille '+container+'. Je ramasse une gemme rare.')],{players:[source]});
    const after=commit(result,source);
    assert.deepEqual(after.inventory.map(i=>i.name),[loot]);
    assert.equal(after.xp,10+xp);
    assert.doesNotMatch(result.text,/gemme/i);
  }
  const collected=commit(turn([msg(start+' Je fouille le coffre.')]));
  assert.equal(collected.equipment.legs,null);
  assert.equal(collected.inventory.at(-1).name,'Bottes de cuir');
});

test('Changer de tenue exige une pièce possédée et identifiable, même pendant le délai entre deux gains',()=>{
  const takeOff=turn([msg('Je retire mon casque.')]);
  assert.deepEqual(takeOff.rewarded,[]);
  const bare=commit(takeOff);
  assert.equal(bare.equipment.helmet,null);
  const putOn=turn([msg('J’équipe mon casque de cuir.')],{players:[bare],limited:new Set([a.playerId])});
  assert.equal(commit(putOn,bare).equipment.helmet.name,'Casque de cuir');
  for (const line of ['Je retire mon arme.','J’équipe mon épée.','Je retire son casque.',
    'Je chausse mes bottes.','Je retire mon casque si elle accepte.','Je retire mon casque ?',
    'Je retire mon casque. Je remets mon casque.']) {
    assert.deepEqual(turn([msg(line)]),blank,line);
  }
  for (const inventory of [[item('Casque de cuivre'),item('Casque de cuir')],[{...item('Casque de cuir'),broken:true}]]) {
    assert.deepEqual(turn([msg('Je mets mon casque.')],{players:[{...bare,inventory}]}),blank);
  }
});

test('La limite de lot et la taille du passage restent compatibles avec le moteur de jeu',()=>{
  const bindings=Array.from({length:30},(_,i)=>link(i+1));
  const result=turn(bindings.map(who=>msg('Je retire mon casque. Je retire mon plastron.',who)),
    {bindings,players:bindings.map(l=>sheet(l.playerId,'Personnage'))});
  assert.ok(result.operations.length<=MAX_OPS && result.text.length<=1800);
});

test('Sujet nommé et objet partagé entre deux verbes, sans jouer à la place du voisin',()=>{
  const named='Aube ouvre la caisse de provisions puis la fouille.';
  const onBehalf='Brume ouvre la caisse de provisions puis la fouille.';
  const result=turn([msg(named)]);
  assert.equal(commit(result).inventory.at(-1).name,'Ration');
  assert.equal(commit(result).xp,12);
  assert.deepEqual(turn([msg(onBehalf)]),blank);
  assert.deepEqual(turn([msg('Je le regarde faire et '+onBehalf)]),blank);
  assert.deepEqual(turn([msg('Aube essaie d’ouvrir la caisse de provisions puis la fouille.')]),blank);
  assert.deepEqual(turn([msg('Aube ouvre la caisse de provisions puis Brume la fouille.')]),blank);
  assert.deepEqual(turn([msg('Brume retire son casque.')]),blank);
  assert.equal(commit(turn([msg('Aube retire son casque.')])).equipment.helmet,null);
  assert.deepEqual(turn([msg('J’ouvre et fouille la trousse de secours.')]),
    turn([msg('Aube ouvre la trousse de secours et la fouille.')]));
  assert.equal(commit(turn([msg('J’ouvre et fouille la trousse de secours.')])).inventory.at(-1).name,'Bandage');
});

test('Récoltes contextualisées et limitées à une par tour, y compris au niveau suivant',()=>{
  for (const [action,loot] of [
    ['Je cueille les plantes médicinales en forêt.','Herbe médicinale'],
    ['Aube ramasse du bois mort pour le feu.','Bois sec'],
    ['Je puise de l’eau à la source.','Eau fraîche']
  ]) {
    const result = turn([msg(action+' Je ramasse des branches mortes.')]);
    assert.deepEqual(result.operations.map(o=>o.kind),['gain','xp']);
    assert.equal(result.operations[0].name,loot);
    assert.equal(commit(result).xp,11);
    assert.equal(commit(result,{...players[0],xp:29}).level,2);
    assert.deepEqual(turn([msg(action)],{limited:new Set([a.playerId])}),blank);
    assert.deepEqual(turn([msg('« '+action+' »')]),blank);
  }
  for (const line of ['Je ramasse du bois mort pour de faux.', 'Je ramasse un sceptre.',
    'Je cueille douze herbes médicinales.', 'Il puise de l’eau à la source.', 'Je puise de l’eau.',
    'Si elle accepte je ramasse du bois mort.', 'Aube rêve. Je ramasse des branches mortes.',
    'Aube observe Brume qui se baisse puis ramasse du bois mort.']) {
    assert.deepEqual(turn([msg(line)]),blank,line);
  }
});
