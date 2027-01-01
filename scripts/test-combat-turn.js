'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const NPCombatTurn = require('../assets/js/combat-turn');
const NPCombatRange = require('../assets/js/combat-range');
const NPCombatEffects = require('../assets/js/combat-effects');
const NPCombatStatus = require('../assets/js/combat-status');
const NPSerments = require('../assets/js/serments');
const {native} = NPSerments;

const source = fs.readFileSync(require.resolve('../assets/js/main'), 'utf8');
function section(start, end) {
  const pos = source.indexOf(start), stop = source.indexOf(end, pos + 1);
  assert.ok(pos >= 0 && stop > pos, start);
  return source.slice(pos, stop);
}
const engine = new vm.Script([
  section('function csSet(', '// ── Archives'),
  section('function cActiveSummonForOwner(', 'function cExtractCurrentMobSkillDesc('),
  section('function cFindAutoInterpose(', 'async function combatEnd('),
  section('function cRestartDeclarations(', '// ── Référentiel central'),
  section('function combatSaveArc(', 'async function combatDeleteArchive('),
  section('function cTickStatuts(', '// ── Drop')
].join('\n'));
const noop = () => {};
function fight(...actors) {
  const fighters = actors.map((props, i) => ({
    name:'Unit '+i, type:i ? 'beast' : 'player', classe:'Duelliste', level:1, pvMax:200, pvCur:200,
    epMax:74, epCur:74, emMax:20, emCur:20, statuts:[], ...props
  }));
  const state = {active:false, round:1, fighters, order:[], log:[]};
  const context = vm.createContext({
    _cs:state, _csHist:[], NPCombatTurn, NPCombatStatus, NPCombatRange, NPCombatEffects, NPSerments,
    gp:()=>[], gpid:()=>null,
    cLog:message=>state.log.push({text:message}), notif:noop, can:()=>true,
    combatQueueFx:noop, combatPlayPendingFx:noop, rCombat:noop, setTimeout:noop,
    STATUT_EFFECTS:{}, getAllSD:()=>native
  });
  engine.runInContext(context);
  context.combatStart();
  const act = (fi, name, opts={}) => context.cDeclareAction(fi, name, opts);
  function resolve(){
    for(let i=0; state.phase==='declaration' && i<fighters.length; i++) act(state.order[state.turn],'passer');
    assert.equal(state.phase,'resolution');
    context.cResolveRound();
  }
  return {context,state,act,resolve,fighters};
}

for (const [ep,damage] of [[0,0],[6,12],[18,36]]) {
  test('Trois frappes demandées avec '+ep+' EP infligent '+damage+' dégâts', () => {
    const {act,resolve,fighters} = fight({epCur:ep},{});
    for(let i=0;i<3;i++) act(0,'frappe',{target:1});
    assert.equal(fighters[0].epCur,ep);
    resolve();
    assert.equal(fighters[0].epCur,0);
    assert.equal(fighters[1].pvCur,200-damage);
  });
}

test('Les actions supplémentaires sont réservées au faible qui les a ouvertes', () => {
  const {act,resolve,context,fighters} = fight({level:5},{level:5},{},{});
  for(const target of [2,1,1]) act(0,'frappe',{target});
  assert.equal(context.cActionsLeft(0),4);
  for(const target of [1,1,1,1,3]) assert.equal(act(0,'frappe',{target}),false);
  assert.equal(act(0,'esquive'),false);
  assert.equal(act(0,'capacite',{value:50,aoe:true,zone:1}),false);
  for(let i=0;i<4;i++) act(0,'frappe',{target:2});
  resolve();
  assert.deepEqual(fighters.map(f=>200-f.pvCur),[0,32,80,0]);
  assert.equal(fighters[0].epCur,32);
});

test('Les bonus ne se cumulent pas et chaque adversaire garde son propre plafond', () => {
  const {act,context} = fight({level:5},{level:4},{level:1});
  for(const target of [1,2,2,1]) act(0,'frappe',{target});
  assert.equal(context.cActionsMax(0),7);
  assert.equal(act(0,'frappe',{target:1}),false);
  assert.equal(context.cActionsLeft(0),3);
});

test('Un drain en cours de tour empêche une frappe déjà réservée', () => {
  const {act,resolve,fighters} = fight({},{epCur:8});
  act(0,'capacite',{value:3,target:1,epDrain:5});
  act(0,'passer');
  act(1,'frappe',{target:0});
  resolve();
  assert.deepEqual(fighters.map(f=>f.pvCur),[200,197]);
  assert.equal(fighters[1].epCur,0);
});

test('Un sort à plusieurs actions et plusieurs impacts coûte une seule fois, annulation comprise', () => {
  const {act,context,fighters,resolve} = fight({emCur:8},{});
  const spell = {value:4,hits:3,target:1,consumeActions:2,emCost:8};
  act(0,'capacite',spell);
  assert.equal(context.cActionsLeft(0),1);
  assert.equal(context.cTurnPlan(0).emCur,0);
  assert.equal(act(0,'capacite',{emCost:1,value:20,target:1}),false);
  context.cUndoLastDecl(0);
  assert.equal(context.cTurnPlan(0).emCur,8);
  act(0,'capacite',spell);
  resolve();
  assert.equal(fighters[0].emCur,0);
  assert.equal(fighters[1].pvCur,188);
});

test('Un ancien tour invalide ne donne ni soin gratuit ni dégâts supplémentaires', () => {
  const {state,context,fighters} = fight({level:5,epCur:12,emCur:0,pvCur:50},{level:5},{});
  state.phase='resolution';
  const hit = {action:'frappe',value:16,target:1,epCost:6};
  state.decl={0:[{...hit,target:2},{action:'soin',healAmt:10,emCost:8},hit,hit]};
  context.cResolveRound();
  assert.deepEqual(fighters.map(f=>f.pvCur),[50,184,184]);
});

test('Parer réserve deux EP et une réaction sans impact reste gratuite', () => {
  const {act,fighters,resolve} = fight({epCur:10},{});
  act(0,'parer');
  act(0,'esquive');
  act(0,'passer');
  act(1,'frappe',{target:0});
  resolve();
  assert.equal(fighters[0].pvCur,194);
  assert.equal(fighters[0].epCur,8);
});

test('Subir préserve la réaction suivante et le surcoût peut empêcher une esquive', () => {
  const {act,fighters,resolve} = fight({},{epCur:8});
  act(0,'frappe',{target:1});
  act(0,'capacite',{target:1,value:5,defenseExtraEp:1});
  act(0,'passer');
  act(1,'subit');
  act(1,'esquive');
  resolve();
  assert.equal(fighters[1].pvCur,183);
  assert.equal(fighters[1].epCur,0);
});

test('Une esquive à 8 EP annule exactement un coup lorsque le défenseur finit à zéro', () => {
  const {act,fighters,resolve} = fight({},{epCur:8});
  act(0,'capacite',{target:1,value:5,hits:2});
  act(0,'passer');
  act(1,'esquive');
  resolve();
  assert.equal(fighters[1].pvCur,195);
  assert.equal(fighters[1].epCur,0);
});

test('Le déplacement annoncé est pris en compte par le suivant et le pugilat vaut 3 + niveau', () => {
  const {act,resolve,fighters} = fight({},{});
  act(0,'deplacer',{zone:2});
  act(0,'passer');
  assert.equal(act(1,'frappe',{target:0}),false);
  act(1,'deplacer',{zone:2});
  act(1,'pugilat',{target:0});
  resolve();
  assert.deepEqual(fighters.map(f=>f.zone),[2,2]);
  assert.equal(fighters[0].pvCur,196);
  assert.equal(fighters[1].epCur,58);
});

test('Le tir à l’arc exige de la distance et coûte 4 EP', () => {
  const {act,resolve,fighters} = fight({classe:'Flécheur'},{});
  assert.equal(act(0,'tir',{target:1}),false);
  act(0,'deplacer',{zone:0});
  act(0,'tir',{target:1});
  resolve();
  assert.equal(fighters[1].pvCur,189);
  assert.equal(fighters[0].epCur,60);
});

test('Le recul effectif empêche une frappe au contact sans la facturer', () => {
  const {act,resolve,fighters} = fight({},{});
  act(0,'capacite',{target:1,value:8,repulse:true});
  act(0,'frappe',{target:1});
  resolve();
  assert.equal(fighters[1].zone,2);
  assert.equal(fighters[1].pvCur,192);
  assert.equal(fighters[0].epCur,74);
});

test('Sortir de la zone en première action évite un impact et ne coûte qu’un déplacement', () => {
  const {act,resolve,fighters} = fight({zone:0},{},{},{zone:2});
  act(0,'capacite',{aoe:true,value:10,zone:1,undefendable:true});
  act(0,'passer');
  act(1,'deplacer',{zone:0});
  act(1,'frappe',{target:0});
  resolve();
  assert.deepEqual(fighters.map(f=>f.pvCur),[193,200,190,200]);
  assert.equal(fighters[1].zone,0);
  assert.equal(fighters[1].epCur,58);
});

test('Entrave et étourdissement expirent, une restauration garde la position et les réservations', () => {
  const {act,resolve,context,state} = fight({statuts:[{id:'entrave',tours:2},{id:'etourdi',tours:1}]},{});
  assert.equal(context.cActionsMax(0),1);
  act(0,'deplacer',{zone:2});
  const restored = JSON.parse(JSON.stringify(state));
  context.cHydrateCombatState(restored);
  assert.equal(restored.decl[0][0].zone,2);
  resolve();
  assert.equal(context.cActionsMax(0),2);
  assert.equal(state.fighters[0].zone,2);
  resolve();
  assert.equal(context.cActionsMax(0),3);
});

test('Modifier la formation ne saute aucun déclarant et la modification reste annulable', () => {
  const {act,context,state} = fight({},{},{});
  act(0,'passer');
  context.combatMovePos(2,1);
  assert.equal(state.turn,0);
  assert.deepEqual(Array.from(state.order),[2,0,1]);
  act(2,'passer');
  act(0,'passer');
  act(1,'passer');
  assert.equal(state.phase,'resolution');
  context.combatRemoveFighter(1);
  assert.deepEqual(Array.from(state.order),[1,0]);
  assert.equal(state.phase,'declaration');
  assert.equal(state.turn,0);
  context.combatUndo();
  assert.equal(context._cs.phase,'resolution');
  assert.equal(context._cs.fighters.length,3);
  assert.equal(context.cActionsLeft(2),0);
});

test('Le MJ peut mettre le déclarant KO sans bloquer la suite du tour', () => {
  const {context,state} = fight({pvCur:1},{},{});
  context.cAdj(0,'pv',-1);
  assert.equal(state.order[state.turn],1);
  context.cEditDecl(2);
  assert.equal(state.order[state.turn],1);
});

test('Sauvegarder puis reprendre un combat préserve la zone, la cible et le coût réservé', async () => {
  const {act,context,state} = fight({zone:0},{zone:1});
  let records=[];
  Object.assign(context,{
    combatArchiveOwnerKey:v=>v, combatArchiveCurrentOwner:()=>'mj',
    getCombatArchivesForOwner:()=>records, getAllCombatArchives:()=>records,
    combatIsInProgressState:arc=>arc.active, combatQueueAutosave:noop,
    saveCombatArchives:async arr=>{records=JSON.parse(JSON.stringify(arr));},
    combatArchiveFetchRecord:async (owner,id)=>records.find(arc=>arc.id===id)
  });
  act(0,'deplacer',{zone:1});
  act(0,'frappe',{target:1});
  await context.combatSaveArc();
  act(0,'passer');
  await context.combatLoadArchive(state.id);
  assert.equal(context._cs.turn,0);
  assert.equal(context._cs.fighters[0].zone,0);
  assert.equal(context.cTurnPlan(0).zone,1);
  assert.equal(context.cTurnPlan(0).epCur,58);
  assert.equal(context.cActionsLeft(0),1);
  act(0,'passer');
  act(1,'passer');
  context.cResolveRound();
  assert.equal(context._cs.fighters[0].epCur,58);
  assert.equal(context._cs.fighters[1].pvCur,188);
});

test('Reprise d’une ancienne archive sans positions ni ordre complet', () => {
  const {context,state} = fight({},{},{});
  delete state.fighters[0].zone;
  state.order=[1,1,0,8];
  state.decl={1:[{action:'passer',consumeActions:3}]};
  context.cHydrateCombatState(state);
  assert.equal(state.fighters[0].zone,1);
  assert.deepEqual(Array.from(state.order),[1,0,2]);
  assert.equal(state.turn,1);
});

test('Le soutien disparaît pendant la série si le porteur est repoussé, puis revient au contact', () => {
  const {act,resolve,fighters} = fight({},{},{statuts:[{id:'renforce',tours:3}]});
  act(0,'capacite',{target:1,value:20});
  act(0,'capacite',{target:2,value:2,repulse:true});
  act(0,'capacite',{target:1,value:20});
  resolve();
  assert.equal(fighters[1].pvCur,162);
  assert.equal(fighters[2].zone,2);
  act(0,'passer');
  act(1,'passer');
  act(2,'deplacer',{zone:1});
  resolve();
  act(0,'capacite',{target:1,value:20});
  resolve();
  assert.equal(fighters[1].pvCur,144);
  act(0,'capacite',{target:1,value:20});
  resolve();
  assert.equal(fighters[1].pvCur,124);
});

test('Le soutien cesse dès le KO et ne protège pas la cible du coup suivant', () => {
  const {act,resolve,fighters} = fight({},{},{pvCur:1,statuts:[{id:'renforce',tours:2}]});
  act(0,'frappe',{target:2});
  act(0,'frappe',{target:1});
  resolve();
  assert.equal(fighters[2].pvCur,0);
  assert.equal(fighters[1].pvCur,188);
});

test('Une pièce et un effet de fiche changés après la déclaration affectent les impacts sans être copiés', () => {
  const {act,resolve,fighters,context,state} = fight({pid:'hero'},{dmgBase:19});
  const player={id:'hero',equipment:{chest:'Plastron'},statuts:[{id:'inspire'}]};
  context.gp=()=>[player];
  act(0,'frappe',{target:1});
  act(0,'passer');
  act(1,'frappe',{target:0});
  player.equipment={helmet:'Casque',legs:'Jambières',chest:'Plastron'};
  player.statuts=[{id:'renforce'}];
  const before=JSON.stringify(player);
  resolve();
  assert.deepEqual(fighters.map(f=>f.pvCur),[186,188]);
  assert.equal(JSON.stringify(player),before);
  assert.equal(fighters[0].statuts.length,0);
  assert.equal(fighters[0].equipment,undefined);
  assert.ok(state.log.some(row=>/Armure −20 %.*Renforcé −10 %.*20 → 14/.test(row.text)));
});

test('Les protections suivent les défenses et ne changent ni le saignement ni le soin', () => {
  const {act,resolve,fighters} = fight({pvCur:150,statuts:[{id:'saignement',tours:2},{id:'renforce',tours:2}],
    equipment:{helmet:'Casque',legs:'Jambières',chest:'Plastron'}},{dmgBase:19});
  act(0,'bloquer');
  act(0,'soin',{healAmt:10});
  act(0,'esquive');
  act(1,'frappe',{target:0});
  act(1,'frappe',{target:0});
  resolve();
  assert.equal(fighters[0].pvCur,150,'150 + 10 de soin − 7 après blocage et protection − 0 après esquive − 3 saignement');
});

test('L’interposition déplace le calcul de l’armure sur la cible réelle', () => {
  const {act,resolve,fighters,context} = fight({pid:'hero'},{dmgBase:19},
    {isSummon:true,autoInterpose:true,ownerPid:'hero',pid:'hero',type:'player'});
  context.gp=()=>[{id:'hero',equipment:{chest:'Plastron'}}];
  act(0,'passer');
  act(1,'frappe',{target:0});
  resolve();
  assert.equal(fighters[0].pvCur,200);
  assert.equal(fighters[2].pvCur,180);
});

test('Chaque impact et les dégâts bonus directs sont réduits une seule fois', () => {
  const {act,resolve,fighters} = fight({},{equipment:{chest:'Plastron'}});
  act(0,'capacite',{target:1,value:20,hits:2,elementKey:'ice'});
  act(0,'capacite',{target:1,value:20,comboDamage:10,elementKey:'fire'});
  resolve();
  assert.equal(fighters[1].pvCur,200-3*18-9);
});
