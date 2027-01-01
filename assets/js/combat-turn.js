/* Budget d'un tour. La déclaration réserve les coûts, seule la résolution les débite. */
(function(root, factory){
  if (typeof module === 'object' && module.exports) module.exports=factory(require('./combat-range'));
  else root.NPCombatTurn=factory(root.NPCombatRange);
})(typeof globalThis !== 'undefined' ? globalThis : this, function(range){
  'use strict';
  function base(fighter){
    if(fighter.isSummon) return fighter.actionsMax || 2;
    const ids=new Set((fighter.statuts||[]).map(st=>st?.id));
    return ids.has('etourdi') ? 1 : ids.has('entrave') ? 2 : 3;
  }
  function cost(action){
    return Math.max(1,Number(action.consumeActions)||1);
  }
  function attack(a){
    return a.kind==='attack' || ['frappe','pugilat','tir','frappe_dechainees'].includes(a.action) ||
      (a.action==='capacite' && (a.value>0 || a.hits>0 || a.aoe));
  }
  function reaction(a){
    return ['parer','bloquer','esquive','subit'].includes(a.action);
  }
  function targetIndex(a){
    return Number.isInteger(a.target) || (typeof a.target==='string' && /^\d+$/.test(a.target)) ? Number(a.target) : -1;
  }
  function advantage(fighter, target, a){
    if(fighter.isSummon || !attack(a) || a.aoe || !target || target.pvCur<=0 || target.type===fighter.type) return 0;
    return Math.max(0, Math.floor((fighter.level||1)-(target.level||1)));
  }

  function funds(fighter, action, extra=0){
    if(action.action==='passer' || action.action==='subit') return '';
    const ep=(action.epCost||0)+extra, em=action.emCost||0;
    if(!Number.isFinite(ep) || !Number.isFinite(em) || ep<0 || em<0) return 'Coût invalide.';
    if(fighter.epCur<=0) return 'Épuisement physique. Un repos et un repas sont nécessaires.';
    if(ep>fighter.epCur) return 'Énergie physique insuffisante. Il faut '+ep+' EP.';
    if(em>fighter.emCur) return 'Énergie magique insuffisante. Il faut '+em+' EM.';
    return '';
  }

  // Les actions ordinaires sont toujours consommées en premier. Le meilleur
  // écart plafonne le tour. Seules les attaques sur la cible qui a ouvert
  // un bonus peuvent ensuite l'utiliser, dans la limite de son propre écart.
  function plan(fighters, fi, actions, round, resolving=false){
    const fighter=fighters[fi];
    const state={base:base(fighter),max:base(fighter),used:0,bonusTargets:new Map(),
      epCur:fighter.epCur||0,emCur:fighter.emCur||0,zone:range.position(fighter),error:'',accepted:[]};
    const projected={...fighter};
    for(const entry of actions){
      if(entry.action==='annule') continue;
      const ti=targetIndex(entry), target=fighters[ti];
      const count=cost(entry);
      const next=state.used+count;
      const gap=advantage(fighter,target,entry);
      let error='';
      if(!Number.isSafeInteger(count) || next>state.max) error='Plus assez d’actions pour ce tour.';
      else if(entry.action!=='passer' && next>state.base &&
          (!gap || next-state.base>Math.min(gap,state.bonusTargets.get(ti)||0))){
        error='Ce bonus est réservé à la cible de niveau inférieur déjà attaquée.';
      } else if(attack(entry) && !entry.aoe && (!target || target===fighter || target.pvCur<=0)){
        error='Choisis une cible vivante autre que ce combattant.';
      } else if(!resolving){
        error=funds(state,entry);
        if(!error && entry.action==='deplacer' && entry.zone!=null){
          if(fighter.noFreeRepositionRound===round) error='Déplacement bloqué ce tour.';
          else if(!range.move(projected,entry.zone)) error='Choisis une zone voisine.';
        }
        if(!error && attack(entry) && !entry.aoe && !range.canReach(projected,target,entry)){
          error=entry.action==='tir' || entry.rangeType==='distance'
            ? 'Recule avant de tirer.' : 'Cette cible est hors de portée. Rapproche-toi d’abord.';
        }
      }
      if(error){
        state.error=error;
        break;
      }
      state.used=next;
      state.accepted.push(entry);
      state.zone=range.position(projected);
      state.epCur-=entry.epCost||0;
      state.emCur-=entry.emCost||0;
      if(gap){
        state.max=Math.max(state.max,state.base+gap);
        state.bonusTargets.set(ti,gap);
      }
    }
    state.left=Math.max(0,state.max-state.used);
    return state;
  }
  return Object.freeze({base,cost,attack,reaction,funds,plan});
});
