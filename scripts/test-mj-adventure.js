'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const {resolveAdventure}=require('../netlify/functions/_shared/mj-adventure');
const {applyGame}=require('../netlify/functions/_shared/mj-game-rules');
const {native}=require('../assets/js/serments');

const link=n=>({discordId:String(810000000000000000n+BigInt(n)),playerId:'p'+n,bindingId:String(n)});
const a=link(1), b=link(2);
const item=name=>({name,qty:1});
const sheet={id:a.playerId,name:'Aube',level:1,classe:'Duelliste',branch:'Aucune',xp:10,xpMax:30,
  pvCur:30,pvMax:30,epCur:50,epMax:50,emCur:20,emMax:20,history:[],
  inventory:['Dague de fer','Bandage','Ration','Potion'].map(item),
  equipment:{helmet:item('Casque'),chest:item('Plastron'),legs:item('Bottes')},
  statuts:[{id:'saignement',source:'rp'},{id:'brulure',source:'mj'}]};
const other={...sheet,id:b.playerId,name:'Brume'};
const msg=(content,link=a)=>({authorId:link.discordId,content});
const beasts=[{nom:'Loup',pv:25,niv:2,frappe:'Serre 8',drops:'Couronne',adminNote:'secret'}];
const previous='Un loup surgit des fourrés.';
const incoming='Le loup attaque Aube.';
function turn(text,options={}) {
  const messages=typeof text==='string'?[msg(text)]:text;
  return resolveAdventure({messages,bindings:[a,b],players:[sheet,other],beasts,...options});
}
const blank={operations:[],text:'',effects:[],rewarded:[],resolvedPlayers:[]};
const commit=(result,before=sheet)=>applyGame(before,result.operations.filter(o=>o.playerId===before.id)
  .map(({playerId,...op})=>op),{now:100});

test('Sans cible présente, sans déclaration ou sur un autre joueur, aucune initiative',()=>{
  for (const text of ['Je frappe le loup.','Je frappe Brume.','Je frappe le loup. Un loup apparaît.',
    'Un loup bondit sur moi.','Je me demande si je peux attaquer.','Je lève les yeux.','Je fuis.']) {
    assert.deepEqual(turn(text),blank,text);
  }
  for (const text of ['Brume frappe le loup.','Je frappe Brume.','Je me prépare au combat.',
    'J’observe le loup.','La bête me touche.','Je saigne.']) {
    assert.deepEqual(turn(text,{previous:incoming}),blank,text);
  }
});

test('Les démentis, les citations, la coordination et les montants dictés ne sont pas des gestes',()=>{
  for (const text of ['(( Je frappe le loup. ))','[HRP] Je frappe le loup.','— Je frappe le loup.',
    '« Je frappe le loup. »','> Je frappe le loup.','Je feins de frapper le loup.','Je ne frappe pas le loup.',
    'Je frappe le loup…','Je frappe le loup ?','Si elle vient, je frappe le loup.',
    'Je frappe le loup. Je plaisante.', 'Je frappe le loup. +50 XP.', 'Je gagne 10 EP. Je frappe le loup.',
    'Je bois ma potion. Ou pas.','Je bois sa potion.','J’équipe sa dague de fer.','Je tends mon bandage à Brume.']) {
    assert.deepEqual(turn(text,{previous}),blank,text);
  }
  assert.deepEqual(turn([msg('Je frappe le loup.'),msg('Je me ravise.')],{previous}),blank);
  assert.deepEqual(turn('Je frappe le loup.',{previous,bindings:[a,{...b,discordId:a.discordId}]}),blank);
  assert.deepEqual(turn('Je frappe le loup.',{previous,players:[sheet,{...other,name:'Loup'}]}),blank);
});

test('Le dernier passage doit établir la menace, sans ambiguïté ni note privée',()=>{
  for (const p of ['Je parle du loup.','« Le loup attaque. »','Un loup mort.','Un loup attaque. Un ours surgit.',
    'Le loup ne charge pas.', 'Un loup pourrait attaquer.', 'Un loup surgit. Le loup est mort.']) {
    assert.deepEqual(turn('Je frappe le loup.',{previous:p}),blank,p);
  }
  for (const hidden of [{hidden:true},{archived:true}]) {
    assert.deepEqual(turn('Je frappe le loup.',{previous,beasts:[{...beasts[0],...hidden}]}),blank);
  }
  const result=turn('Je frappe le loup.',{previous,encounter:null});
  assert.equal(result.encounter.hp,13);
  assert.doesNotMatch(JSON.stringify(result),/secret|Couronne|Serre|drops/);
});

test('Seule la frappe demandée est résolue, sans riposte ni réaction inventée',()=>{
  const first=turn('(( tout doux )) *Je frappe le loup avec mon épée.*',{previous});
  assert.deepEqual(first.operations,[{playerId:a.playerId,kind:'ep',qty:-6}]);
  assert.deepEqual(first.resolvedPlayers,[a.playerId]);
  assert.deepEqual(first.effects,[]);
  assert.equal(first.encounter.hp,13);
  assert.equal(first.encounter.incoming,false);
  assert.match(first.text,/12 dégâts/);
  assert.doesNotMatch(first.text,/Aube|riposte|esquive|réagit|charge|gagne|mort|sang|butin/i);
  const two=turn('*Aube frappe le loup.*',{players:[commit(first)],encounter:first.encounter});
  assert.equal(two.encounter.hp,1);
  assert.equal(first.encounter.hp,13);
  const end=turn('Je frappe le loup.',{encounter:two.encounter});
  assert.equal(end.encounter,null);
  assert.match(end.text,/hors de combat/);
  assert.doesNotMatch(end.text,/meurt|mort|riposte/);
  assert.equal(sheet.epCur,50);
});

test('Un coup déjà établi ne vise que son destinataire, uniquement sur réaction explicite',()=>{
  const take=turn('J’encaisse le coup.',{previous:incoming});
  assert.equal(commit(take).pvCur,22);
  assert.deepEqual(take.effects,[{playerId:a.playerId,id:'blesse',active:true}]);
  assert.equal(take.encounter.incoming,false);
  assert.deepEqual(turn('J’encaisse le coup.',{encounter:take.encounter}).operations,[]);
  assert.deepEqual(turn('Je pare son attaque.',{previous:'Le loup attaque Brume.'}).operations,[]);
  assert.deepEqual(turn('Je pare son attaque.',{previous}).operations,[]);
  const dodge=turn('J’esquive son attaque.',{previous:incoming});
  assert.equal(commit(dodge).epCur,42);
  assert.equal(commit(dodge).pvCur,30);
  const parry=commit(turn('Je pare le coup.',{previous:incoming}));
  assert.equal(parry.epCur,48);
  assert.equal(parry.pvCur,24);
  const shield={...sheet,classe:'Croisé'};
  const block=commit(turn('Je bloque le coup avec mon bouclier.',{previous:incoming,players:[shield]}),shield);
  assert.equal(block.epCur,45);
  assert.equal(block.pvCur,26);
});

test('Armure, soutien et fragilité modulent le choc, jamais de mort automatique',()=>{
  const loss=mods=>turn('J’encaisse le coup.',{previous:incoming,players:[{...sheet,...mods}]}).operations[0]?.qty;
  assert.equal(loss({equipment:{}}),-10);
  assert.equal(loss({statuts:[{id:'renforce'}]}),-7);
  assert.equal(loss({statuts:[{id:'fragilise'}]}),-9);
  const result=turn('J’encaisse le coup.',{previous:incoming,players:[{...sheet,pvCur:3}]});
  assert.equal(result.operations[0].qty,-3);
  assert.match(result.text,/KO/);
  assert.doesNotMatch(result.text,/mort|décès|meurt/);
  assert.equal(result.encounter,null);
  assert.deepEqual(turn('Je frappe le loup.',{previous,players:[{...sheet,pvCur:0}]}),blank);
});

test('Portée, retraite explicite et ressources physiques',()=>{
  const arrow={...sheet,classe:'Flécheur'};
  const context={previous,players:[arrow]};
  assert.deepEqual(turn('Je tire sur le loup.',context).operations,[]);
  const move=turn('Je recule.',context);
  assert.equal(move.encounter.distance,true);
  assert.equal(commit(move,arrow).epCur,40);
  const shot=turn('Je tire une flèche sur le loup.',{players:[arrow],encounter:move.encounter});
  assert.equal(shot.operations[0].qty,-4);
  assert.equal(shot.encounter.hp,14);
  assert.deepEqual(turn('Je frappe le loup.',{encounter:move.encounter}).operations,[]);
  const run=turn('Je prends la fuite.',{encounter:shot.encounter});
  assert.equal(run.encounter,null);
  assert.equal(run.operations[0].qty,-10);
  assert.doesNotMatch(run.text,/s’enfuit|file|tourne|quitte|suit|Aube/);
  assert.deepEqual(turn('Je frappe le loup.',{previous,players:[{...sheet,epCur:0}]}).operations,[]);
});

test('Seule une technique apprise et abordable utilise la réserve magique',()=>{
  const trained={...sheet,level:4,branch:native.Duelliste.bB.nom};
  const text='Je lance Taille Double sur le loup.';
  const result=turn(text,{previous,players:[trained]});
  assert.equal(result.encounter.hp,3);
  assert.equal(result.operations[0].kind,'em');
  assert.equal(commit(result,trained).epCur,50);
  assert.deepEqual(turn(text,{previous}).operations,[]);
  assert.deepEqual(turn(text,{previous,players:[{...trained,emCur:0}]}).operations,[]);
  assert.deepEqual(turn(text,{previous,players:[{...trained,branch:native.Duelliste.bA.nom}]}).operations,[]);
});

test('Le bandage détenu arrête seulement le saignement admissible',()=>{
  const line='J’applique mon bandage sur ma plaie.';
  const result=turn(line);
  assert.deepEqual(result.operations,[{playerId:a.playerId,kind:'consume',name:'Bandage',qty:1}]);
  assert.deepEqual(result.effects,[{playerId:a.playerId,id:'saignement',active:false}]);
  assert.deepEqual(turn('J’utilise mon bandage pour arrêter le saignement.'),result);
  assert.deepEqual(turn('Je mets un bandage sur ma blessure.',{players:[{...sheet,inventory:[]}]}).operations,[]);
  for (const statuts of [[],[{id:'saignement',source:'staff'}],[{id:'saignement',source:'mj',desc:'Plaie spéciale'}]]) {
    assert.deepEqual(turn(line,{players:[{...sheet,statuts}]}).operations,[]);
  }
  assert.equal(commit(result).inventory.find(i=>i.name==='Bandage').qty,0);
});

test('La ration et le repos ensemble restaurent les énergies sans restaurer la vie',()=>{
  const spent={...sheet,pvCur:19,epCur:0,emCur:4};
  const context={players:[spent]};
  const result=turn('Je mange ma ration puis je me repose.',context);
  const next=commit(result,spent);
  assert.deepEqual([next.pvCur,next.epCur,next.emCur],[19,50,20]);
  assert.deepEqual(turn('Je me repose.',context),blank);
  assert.deepEqual(turn('Je mange ma ration.',context).operations,[]);
  assert.deepEqual(turn('Je mange ma ration puis je me repose.',{players:[{...spent,inventory:[]}]}).operations,[]);
  const potion=turn('Je bois ma potion.');
  assert.deepEqual(potion.operations,[{kind:'consume',name:'Potion',qty:1,playerId:a.playerId}]);
});

test('Les armes viennent uniquement du sac ou du Serment natif, sans création d’objet',()=>{
  const result=turn('Je dégaine ma dague de fer.');
  assert.deepEqual(result.operations,[{kind:'equip',slot:'weapon',name:'Dague de fer',playerId:a.playerId}]);
  assert.equal(commit(result).equipment.weapon.name,'Dague de fer');
  const absent=turn('J’équipe ma hache.');
  assert.deepEqual(absent.operations,[]);
  assert.deepEqual(absent.resolvedPlayers,[a.playerId]);
  assert.deepEqual(turn('Je dégaine ma dague de fer.',{players:[{...sheet,inventory:[{...item('Dague de fer'),broken:true}]}]}).operations,[]);
  const disarmed=commit(turn('Je rengaine mon épée.'));
  assert.equal(disarmed.equipment.weapon,null);
  const restored=commit(turn('J’invoque mon arme du Serment.',{players:[disarmed]}),disarmed);
  assert.equal(Object.hasOwn(restored.equipment,'weapon'),false);
  assert.equal(restored.emCur,19);
  assert.deepEqual(restored.inventory,sheet.inventory);
});

test('Les auteurs ne peuvent imposer aucune dépense à un tiers ou contaminer les autres prises',()=>{
  const result=turn([msg('Je me ravise.'),msg('Je frappe le loup.',b),msg('Je bois ma potion.')],{previous});
  assert.deepEqual(result.operations,[{playerId:b.playerId,kind:'ep',qty:-6}]);
  assert.deepEqual(result.resolvedPlayers,[b.playerId]);
  assert.deepEqual(turn('Brume boit sa potion.'),blank);
  assert.deepEqual(turn('Je soigne Brume avec ma potion.'),blank);
  assert.deepEqual(turn('Je donne ma potion à Brume.'),blank);
});

test('Sans arme de mêlée, aucun passage automatique aux poings ni tir à la place du joueur',()=>{
  for (const p of [{...sheet,classe:'Flécheur'},{...sheet,equipment:{weapon:null}}]) {
    const options={previous,players:[p]};
    const refusal=turn('Je frappe le loup.',options);
    assert.deepEqual(refusal.operations,[]);
    assert.match(refusal.text,/Aucune arme de mêlée/);
    assert.equal(refusal.encounter.hp,25);
    assert.equal(turn('Je frappe le loup à mains nues.',options).encounter.hp,21);
  }
  const exhausted=turn('Je frappe le loup.',{previous,players:[{...sheet,epCur:3}]});
  assert.deepEqual(exhausted.operations,[{kind:'ep',qty:-3,playerId:a.playerId}]);
  assert.equal(exhausted.encounter.hp,25);
  assert.deepEqual(exhausted.effects,[]);
});

test('Une technique de soin exige les déclarations de deux alliés liés et actifs',()=>{
  const helper={...sheet,level:2,classe:'Conjurateur',branch:native.Conjurateur.bB.nom};
  const recipient={...other,pvCur:5};
  const p={players:[helper,recipient]};
  const ask=msg('Je lance Soin Enchaîné sur Brume.');
  const accept=msg('J’accepte le soin d’Aube.',b);
  assert.deepEqual(turn([ask],p),blank);
  assert.deepEqual(turn([ask,msg('Je laisse faire.',b)],p),blank);
  assert.deepEqual(turn([ask,msg('Je refuse le soin d’Aube.',b)],p),blank);
  assert.deepEqual(turn([ask,accept,msg('Je me ravise.',b)],p),blank);
  assert.deepEqual(turn('Je lance Soin Enchaîné sur moi.',p),blank);
  const healed=turn([ask,accept],p);
  assert.equal(commit(healed,recipient).pvCur,30);
  assert.ok(commit(healed,helper).emCur<20);
  assert.deepEqual(new Set(healed.resolvedPlayers),new Set([a.playerId,b.playerId]));
  assert.deepEqual(turn([ask,accept],{players:[{...helper,emCur:0},recipient]}).operations,[]);
});

test('Pas de consommation par simple manipulation ni de geste attribué au témoin',()=>{
  for (const line of ['Je bois le bandage.', 'Je pose le bandage.', 'Je pose ma potion.',
    'Je bois ma potion. Je change d’avis.', 'Je regarde Brume qui avance et frappe le loup.',
    'Je pose une ration sur ma plaie.', 'Je saisis ma potion et je la repose.']) {
    assert.deepEqual(turn(line,{previous}),blank,line);
  }
  const noRest=turn('Je mange ma ration puis je me repose.',{previous,players:[{...sheet,epCur:12}]});
  assert.deepEqual(noRest.operations,[]);
  const potion={...sheet,pvCur:26,inventory:[{...item('Potion de soin'),healAmt:7}]};
  const drink=turn('Je bois ma potion de soin.',{players:[potion]});
  assert.equal(commit(drink,potion).pvCur,30);
});

test('Un déplacement ou une fuite ne change jamais la position des autres combattants',()=>{
  const p={...sheet,classe:'Flécheur'};
  const players=[p,other];
  const first=turn([msg('Je recule.'),msg('Je frappe le loup.',b)],{previous,players});
  assert.equal(first.encounter.hp,13);
  assert.equal(commit(first,other).epCur,44);
  const shot=turn('Je tire sur le loup.',{players,encounter:first.encounter});
  assert.equal(shot.encounter.hp,2);
  const retreat=turn('Je m’enfuis.',{players,encounter:shot.encounter});
  assert.equal(retreat.encounter.hp,2);
  assert.equal(retreat.encounter.distance,false);
  assert.deepEqual(retreat.operations,[{kind:'ep',qty:-10,playerId:a.playerId}]);
  const end=turn([msg('Je frappe le loup.',b)],{players,encounter:retreat.encounter});
  assert.equal(end.encounter,null);
});
