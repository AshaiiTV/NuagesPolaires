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

// Utiliser les fonctions du simulateur de production avec deux adversaires fictifs.
const source=fs.readFileSync(require.resolve('../assets/js/main'),'utf8');
function section(start,end){
  const pos=source.indexOf(start), stop=source.indexOf(end,pos+1);
  assert.ok(pos>=0 && stop>pos,start);
  return source.slice(pos,stop);
}
const engine=new vm.Script([
  section('function csSet(', '// ── Archives'),
  section('function cGetFighterPlayer(', 'async function combatEnd('),
  section('function cTickStatuts(', '// ── Drop')
].join('\n'));
const noop=()=>{};
function fight(classe,arm,level,custom){
  const def=NPSerments.native[classe], branch=custom||def[arm];
  const player={id:'p',classe,level};
  const fighters=[0,1,2].map(i=>({
    name:'Unit '+i, type:i?'beast':'player', pid:i?null:player.id, classe:i?'':classe,
    level, zone:1, pvMax:500,pvCur:500,epMax:100,epCur:100,emMax:100,emCur:100,statuts:[]
  }));
  const state={active:false,round:1,fighters,order:[],log:[]};
  const context=vm.createContext({
    _cs:state,_csHist:[], NPCombatTurn,NPCombatStatus,NPCombatRange,NPCombatEffects,NPSerments,
    gp:()=>[],gpid:id=>id===player.id?player:null, getAllSD:()=>NPSerments.native,
    getPlayerSermentBundle:()=>({def,branch}), can:()=>true, notif:noop,
    cLog:text=>state.log.push({text}), combatQueueFx:noop,combatPlayPendingFx:noop,rCombat:noop,
    setTimeout:noop,STATUT_EFFECTS:{}
  });
  engine.runInContext(context);
  context.combatStart();
  const act=(fi,name,opts={})=>context.cDeclareAction(fi,name,opts);
  const options=(left=context.cActionsLeft(0))=>context.cGetAbilityOptions(0,left);
  const play=(op,target=1)=>act(0,op.action,{...op,target});
  function resolve(){
    for(let i=0;state.phase==='declaration' && i<fighters.length;i++) act(state.order[state.turn],'passer');
    assert.equal(state.phase,'resolution');
    context.cResolveRound();
  }
  return {context,state,act,resolve,fighters,options,play,player};
}

test('Les 26 branches affichent et déclarent les valeurs de la fiche à chaque niveau, sans relire le texte',()=>{
  let count=0;
  for(const [classe,def] of Object.entries(NPSerments.native)){
    for(const arm of ['bA','bB']){
      const branch=def[arm], from=NPSerments.levelRange(branch)[0];
      const {context,player,fighters,options}=fight(classe,arm,from-1);
      assert.equal(options().length,0);
      for(let n=from;n<=25;n++){
        player.level=fighters[0].level=n;
        const row=NPSerments.atLevel(branch,n), v=row.values, ops=options();
        const label=classe+' '+row.id+' '+n;
        assert.ok(ops.length,label);
        for(const op of ops){
          assert.equal(op.level,n,label);
          assert.equal(op.descText,row.desc,label);
          if(!op.elementKey) assert.equal(op.emCost,v.emCost,label);
        }
        const fromNumbers=context.cBuildAbilityOptionsForPalier(context.cGetFighterSerment(0),
          {...row,nom:'Titre',cout:'999 EM',desc:'999 dégâts'},3);
        assert.deepEqual(Array.from(fromNumbers,op=>[op.value,op.emCost,op.healAmt]),
          Array.from(ops,op=>[op.value,op.emCost,op.healAmt]),label);
        const first=ops[0];
        switch(row.id){
          case 'elan': case 'tenue':
            assert.deepEqual(Array.from(ops,op=>op.value),[v.ranged,v.melee],label);break;
          case 'feu': case 'foudre':
            for(const op of ops){
              assert.equal(op.value,v[op.elementKey],label);
              assert.equal(op.emCost,v[op.elementKey+'Cost'],label);
            }
            break;
          case 'soin': case 'jugement':
            for(const left of [1,2,3]){
              const [op]=options(left);
              assert.equal(options(left).length,1,label);
              assert.equal(op.consumeActions,left,label);
              assert.equal(op.value??op.healAmt,(v.shots||v.heals)[left-1],label);
            }
            break;
          case 'tortue': case 'crabe':
            assert.equal(first.summon.dmg,v.damage,label);
            assert.equal(first.summon.pv,v.pv,label);
            assert.equal(first.summon.actCost,v.actCost,label);break;
          case 'posture': assert.equal(first.claymorePosture.damage,v.damage,label);break;
          case 'pas': assert.equal(first.riposteDamage,v.damage,label);break;
          case 'appel': assert.equal(first.perEnemyPvMax,v.perEnemyPvMax,label);break;
          case 'duel': assert.equal(first.duel.bonusPct,v.bonusPct,label);break;
          default:
            assert.equal(first.value,v.damage,label);assert.equal(first.hits,v.hits,label);
        }
      }
      count++;
    }
  }
  assert.equal(count,26);
});

test('Élan Tranchant au niveau 6 distingue la frappe de loin, le contact et la simple attaque',()=>{
  for(const [zone,value] of [[1,22],[2,18]]){
    const {play,resolve,fighters,options}=fight('Duelliste','bA',6);
    fighters[1].zone=zone;
    const [far,near]=options();
    assert.equal(play(zone===1?far:near),false);
    play(zone===1?near:far);
    resolve();
    assert.equal(fighters[1].pvCur,500-value);
    assert.equal(fighters[0].emCur,94);
  }
  const {act,resolve,fighters}=fight('Duelliste','bA',6);
  act(0,'frappe',{target:1});resolve();
  assert.equal(fighters[1].pvCur,500-17);
});

test('Une seule dépense par rafale, un seul arrondi par impact',()=>{
  const {options,play,fighters,resolve}=fight('Rôdeur','bA',4);
  const [op]=options();
  assert.equal(op.value,7);
  play(op);resolve();
  assert.equal(fighters[1].pvCur,500-3*7);
  assert.equal(fighters[0].emCur,94);
});

test('Flèche de Jugement et Soin Enchaîné dépensent les actions ordinaires restantes sans consommer les bonus',()=>{
  for(const [classe,healing,value] of [['Flécheur',false,27],['Conjurateur',true,35]]){
    const {act,options,resolve,context,fighters}=fight(classe,'bB',6);
    fighters[1].level=4;
    fighters[2].zone=2;
    fighters[2].pvCur=100;
    if(healing) fighters[2].type='player';
    act(0,'frappe',{target:1});
    assert.equal(context.cActionsLeft(0),4);
    const [op]=options();
    assert.equal(op.consumeActions,2);
    act(0,op.action,{...op,target:2,healTarget:2});
    assert.equal(options().length,0);
    resolve();
    assert.equal(fighters[2].pvCur,healing?100+value:100-value);
  }
});

test('La foudre et l’eau ont leurs propres valeurs et coûts au niveau 3',()=>{
  const {options,play,fighters,resolve}=fight('Elementaliste','bB',3);
  const [thunder,water]=options();
  assert.deepEqual([thunder.emCost,water.emCost],[4,6]);
  play(thunder);play(water);resolve();
  assert.equal(fighters[1].pvCur,500-10-8);
  assert.equal(fighters[0].emCur,90);
});

test('Une invocation ne gagne pas une seconde fois le niveau du propriétaire',()=>{
  for(const [arm,action,damage] of [['bA','frappe',12],['bB','tir',13]]){
    const {act,play,options,resolve,context,fighters}=fight('Evocateur',arm,6);
    const [op]=options();
    play(op);resolve();
    const summon=fighters[3];
    assert.equal(summon.dmgBase,damage);
    assert.equal(context.cGetAbilityOptions(3,2).length,0);
    for(const fi of [0,1,2]) act(fi,'passer');
    if(action==='tir'){
      assert.equal(act(3,'frappe',{target:1}),false);
      fighters[1].zone=2;
    }
    act(3,action,{target:1});resolve();
    assert.equal(fighters[1].pvCur,500-damage);
    assert.equal(fighters[0].emCur,100-op.emCost-op.summon.actCost);
  }
});

test('La créature réserve son coût à l’évocateur et ne peut pas attaquer si les EM manquent',()=>{
  const {act,play,options,resolve,fighters}=fight('Evocateur','bA',6);
  const [op]=options();
  fighters[0].emCur=op.emCost+op.summon.actCost;
  play(op);resolve();
  for(const fi of [0,1,2]) act(fi,'passer');
  act(3,'frappe',{target:1});
  assert.equal(act(3,'frappe',{target:1}),false);
  resolve();
  assert.equal(fighters[1].pvCur,500-op.summon.dmg);
  assert.equal(fighters[0].emCur,0);
});

test('Feinte applique son bonus seulement sans défense et la Posture ne renforce qu’une frappe',()=>{
  const first=fight('Bretteur','bA',15);
  first.play(first.options()[0]);first.play(first.options()[0]);first.act(0,'passer');
  first.act(1,'esquive');first.resolve();
  assert.equal(first.fighters[1].pvCur,500-(29+7));
  assert.equal(first.fighters[1].epCur,100-8-4);
  const next=fight('Claymore','bA',15);
  next.play(next.options()[0]);next.resolve();
  next.act(0,'frappe',{target:1});next.act(0,'frappe',{target:1});next.resolve();
  assert.equal(next.fighters[1].pvCur,500-41-31);
  assert.equal(next.fighters[0].epCur,100-10-6);
});

test('Duel Juré ne blesse personne et modifie uniquement les coups suivants',()=>{
  const {act,play,options,resolve,fighters}=fight("Lame d'Honneur",'bA',10);
  const [mark]=options();
  assert.ok(!NPCombatTurn.attack(mark));
  play(mark);resolve();
  assert.equal(fighters[1].pvCur,500);
  assert.equal(fighters[0].emCur,95);
  act(0,'frappe',{target:1});act(0,'frappe',{target:2});resolve();
  const dmg=NPSerments.weaponDamage(NPSerments.native["Lame d'Honneur"],10);
  assert.equal(fighters[1].pvCur,500-Math.ceil(dmg*140/100));
  assert.equal(fighters[2].pvCur,500-Math.ceil(dmg*40/100));
  fighters[1].pvCur=1;
  act(0,'frappe',{target:1});resolve();
  assert.equal(fighters[0].epCur,100-18+6);
  assert.equal(fighters[0].duel,undefined);
});

test('La Sentence ne peut frapper une cible non jurée',()=>{
  const {play,options,fighters,resolve}=fight("Lame d'Honneur",'bB',10);
  const [sentence]=options();
  assert.equal(play(sentence),false);
  fighters[0].duel={targetCid:fighters[1]._cid,bonusPct:40,penaltyPct:60,refundEp:6,spentEp:0};
  assert.equal(play(sentence,2),false);
  play(sentence);resolve();
  assert.equal(fighters[1].pvCur,500-Math.ceil((20+4)*140/100));
});

test('Pas Rompu riposte une fois après esquive, jamais comme une frappe ordinaire',()=>{
  const {act,play,options,fighters,resolve}=fight('Bretteur','bB',10);
  const [op]=options();
  play(op);
  assert.equal(play(op),false);
  act(0,'passer');act(1,'frappe',{target:0});resolve();
  assert.equal(fighters[0].pvCur,500);
  assert.equal(fighters[0].emCur,95);
  assert.equal(fighters[1].pvCur,485);
});

test('Deux pouvoirs libres gardent leur accès et une formule +Niv est appliquée une seule fois',()=>{
  const custom={paliers:[
    {niv:2,nom:'Brise',cout:'4 EM',desc:'Frappe 5+Niv dégâts.'},
    {niv:5,nom:'Vent',cout:'5 EM',desc:'Frappe 9+Niv dégâts.'},
    {niv:10,nom:'Brise',cout:'4 EM',desc:'Frappe 13+Niv dégâts.'}
  ]};
  const {options}=fight('Duelliste','bA',6,custom);
  assert.deepEqual(Array.from(options(),op=>op.value),[15,15]);
  assert.match(options()[0].descText,/15 dégâts/);
});

test('Une ancienne attaque libre progresse aussi, une durée de garde ne crée pas de dégâts',()=>{
  const custom={paliers:[
    {niv:2,nom:'Trait',cout:'4 EM',desc:'Inflige 7 dégâts.'},
    {niv:2,nom:'Abri',cout:'3 EM',desc:'Protège un allié pendant 2 tours.'}
  ]};
  const {options}=fight('Duelliste','bA',4,custom);
  const [hit,utility]=options();
  assert.equal(hit.value,11);
  assert.match(hit.descText,/11 dégâts/);
  assert.equal(utility.kind,'utility');
  assert.equal(utility.value,undefined);
});
