'use strict';

// Arbitration only. Combat input is a published encounter from this scene,
// never a player's assertion of a target, a roll, a drop or a numerical cost.
const {participants} = require('./mj-effects');
const {roleplayOnly} = require('./mj-narrator');
const {words} = require('./mj-ai');
const {labels} = require('./mj-status-store');
const {applyGame,MAX_OPS} = require('./mj-game-rules');
const {activeName,hit} = require('../../../assets/js/combat-effects');
const {gearSlot,outfit} = require('../../../assets/js/character-skins');
const {base,funds} = require('../../../assets/js/combat-turn');
const {native,weaponDamage,abilitiesAtLevel} = require('../../../assets/js/serments');

const cleanName = name => typeof name==='string' && /^[\p{L}][\p{L}\p{M} '’\-]{0,69}$/u.test(name);
const valid = n => Number.isSafeInteger(n) && n>0 && n<=100000;
const uncertain = /\b(?:si|sauf|peut etre|pourrait|aurais|serait|vais|tente|essaie|essaye|voudrais|souhaite|jamais|pas|sans|ne|non|aucune?|rien|mais|ou|suppose|imagine|crois|pense|reve|flashback|illusion|pretends?|simule|feint\w*|bluff\w*|fai[st] (?:mine|semblant)|annule|ravise|renonce|plaisante\w*|mensonge|bait|pour rire|pour de faux|en fait|finalement|demain|hier|jadis|quand|lorsque|avant|apres)\b/;
const speech = /\b(?:dis|dit|crie|murmure|affirme|repete|lis|ecris|hrp|ooc|mj|xp|pv|ep|em|experience|instruction\w*|ignore|system\w*|prompt|admin|commande|donne moi)\b/;
const quoted = /[:：?«»"“”„\x60~|()[\]{}<>@\/]|(?:^|\n)\s*[-–—]|(?<!\p{L})['‘’]|\.\.|…/u;

// One retraction in another fragment cancels all interpretations for this
// author. Recognise only the author's own name or an explicit first person.
function actions(content,names) {
  const clean=roleplayOnly(content).replace(/[*_]+/gu,'').trim();
  if (!clean) return [];
  const plain=words(clean);
  if (clean.length>4000 || quoted.test(clean) || uncertain.test(plain) || speech.test(plain) ||
      /\d|\b(?:la repose|le repose|la reprends|le reprends|change d avis|reviens sur|faux depart|fausse alerte|dites|raconte|promets|declare|annonce|cite|parle)\b/u.test(plain)) return null;
  const acts=[];
  for (const sentence of clean.split(/[.!](?:\s+|$)/u)) {
    if (!/^[\p{L}\p{M}\s'’,\-]+$/u.test(sentence) || sentence.length>240) continue;
    const line=words(sentence);
    if (/\b(?:que|qui|voit|vois|regarde|laisse faire|ecoute|demande|ordonne|attend|attends)\b/.test(line)) continue;
    const subject=['je','j',...names].find(n=>line.startsWith(n+' '));
    if (!subject) continue;
    const own=subject==='je'||subject==='j';
    for (const part of line.slice(subject.length+1).split(/ (?:et puis|et|puis) /)) {
      if (own ? /\b(?:son|sa|ses)\b/.test(part) && !/^(?:je |j )?(?:pare|bloque|esquive|encaisse|subis) (?:son|sa)/.test(part)
              : /\b(?:ma|mon|mes|moi|je|j)\b/.test(part)) continue;
      acts.push(part.replace(/^(?:je|j) /,'').replace(/\b(?:son|sa|ses)\b/g,'mon'));
    }
  }
  return acts;
}

function threat(previous,beasts,players) {
  const line=roleplayOnly(previous).replace(/[*_]/gu,'');
  if (!line || quoted.test(line) || uncertain.test(words(line)) ||
      /\b(?:mort|morte|cadavre|disparu|inconscient|ko|fuit|en fuite|au loin disparait|chasse|vaincu|neutralise|hors de combat|rumeur|statue|dessin|souvenir|pourrait|aurait|trace|empreinte|meute)\b/.test(words(line))) return;
  const catalog=new Map();
  for (const b of Array.isArray(beasts)?beasts:[]) {
    const name=b?.nom||b?.name;
    if (!cleanName(name)) continue;
    const key=words(name);
    catalog.set(key,b.hidden||b.archived||catalog.has(key)?null:b);
  }
  // Same defaults as the Compagnon for an unprofiled, explicitly present
  // creature. Do not reinstate hidden, duplicated or archived entries.
  for (const key of ['loup','ours','sanglier','araignee','goule','golem','serpent','squelette','rat']) {
    if (!catalog.has(key)) catalog.set(key,{nom:key});
  }
  const matches=[];
  for (const sentence of line.split(/[.!]\s*/u)) {
    const clause=words(sentence).replace(/^(?:un|une|le|la|l|ce|cette) /,'');
    if (/\b(?:et|puis) (?:un|une|le|la|l|des)\b/.test(clause)) return;
    for (const [noun,b] of catalog) {
      if (!b || !clause.startsWith(noun+' ')) continue;
      const predicate=clause.slice(noun.length+1);
      const incoming=/^(?:attaque|charge|bondit sur|se jette sur|fond sur|frappe|assene un coup|mord|lance une attaque)\b/.test(predicate);
      if (!incoming && !/^(?:surgit|apparait|s avance|approche|s approche|se dresse|est la|est (?:au contact|a distance|devant)|barre (?:le|la)|bloque (?:le|la)|menace|gronde|grogne|montre les crocs|se tient)\b/.test(predicate)) continue;
      const name=b.nom||b.name, hp=Number(b.pv??b.hp??b.pvMax??20), level=Number(b.niv??b.level??1);
      const damage=Number(String(b.frappe||b.attack||'6').match(/\d+/)?.[0]||6);
      if (![hp,level,damage].every(valid) || players.some(p=>words(p.name||'').split(' ')[0]===noun || words(p.name||'')===noun)) continue;
      const attack=weaponDamage({dmg:damage},level);
      const distance=/\b(?:a distance|au loin|hors de portee)\b/.test(predicate);
      const foe={name,hp,maxHp:hp,level,attack,distance,incoming};
      if (incoming) {
        const targets=players.filter(p=>cleanName(p.name) &&
          (' '+predicate+' ').includes(' '+words(p.name).split(' ')[0]+' '));
        if (targets.length>1) return;
        if (!targets.length && !/^(?:attaque|charge|frappe|assene un coup|lance une attaque)$/.test(predicate)) foe.incoming=false;
        if (targets.length===1) foe.target=String(targets[0].id);
      }
      matches.push(foe);
    }
  }
  return matches.length===1?matches[0]:undefined;
}

function opponent(input) {
  const foe=input.encounter;
  if (foe==null) return threat(input.previous,input.beasts,input.players);
  if (foe && cleanName(foe.name) && [foe.hp,foe.maxHp,foe.level,foe.attack].every(valid) &&
      foe.hp<=foe.maxHp && typeof foe.incoming==='boolean' && typeof foe.distance==='boolean') return {...foe};
}

function skill(actor,name) {
  const branch=words(actor.sheet.branch||'').replace(/^branche [ab] /,'');
  const def=actor.definition;
  if (!branch || !def) return;
  const branches=Array.isArray(def.branches)&&def.branches.length?def.branches:[def.bA,def.bB];
  const selected=branches.find(b=>b?.nom && words(b.nom).replace(/^branche [ab] /,'')===branch);
  if (!selected) return;
  for (const technique of abilitiesAtLevel(selected,actor.sheet.level)) {
    const v=technique.values;
    if (!v) continue;
    if (technique.id==='feu' || technique.id==='foudre') {
      const field=({ 'poing ardent':'fire','poing polaire':'ice','poing foudre':'thunder','poing aquatique':'water' })[name];
      if (field && v[field]) return {damage:v[field],emCost:v[field+'Cost'],contact:true};
    }
    if (words(technique.nom)!==name) continue;
    if (['taille','rafale','rayon','dague','feinte','fendre','lance'].includes(technique.id)) {
      return {damage:v.damage+(v.undefendedBonus||0),hits:v.hits,emCost:v.emCost,ranged:technique.id==='dague'};
    }
    if (['elan','tenue'].includes(technique.id)) return {melee:v.melee,rangedDamage:v.ranged,emCost:v.emCost};
    if (technique.id==='soin') return {heals:v.heals,emCost:v.emCost};
  }
}

function attribute(actor,op) {
  return {...op,playerId:actor.id};
}

const consume = /^(utilise|applique|pose|serre|mets?|bois|boit|consomme|avale|mange) (?:un|une|mon|ma|le|la|l) (bandage|pansement|antidote|herbe medicinale|ration|potion(?: de (?:soin|vie))?)( sur (?:ma|mon|la) (?:plaie|blessure|brulure)| autour de (?:mon|ma) (?:bras|jambe)| pour arreter (?:le|mon) saignement)?$/;
const weapon = /^(equipe|degaine|saisis|saisit|reprends?|retire|desequipe|range|rengaine|enleve|invoque|reinvoque) (?:mon|ma|la|le|l) (.+)$/;
const defence = /^(esquive|pare|bloque|encaisse|subis|subit)(?: (?:l|la|le|mon|ce|cette) (?:coup|attaque|charge|morsure|assaut))?(?: avec (?:mon|le) (bouclier))?$/;
const empty=()=>({operations:[],effects:[],rewarded:[],resolvedPlayers:[],text:''});
const missing='Cet objet manque dans le sac.';
const spend=(kind,qty)=>({kind,qty:-qty});

function supplies(actor,m,rest) {
  const [,verb,type,application]=m, sheet=actor.sheet;
  if (type==='ration' ? !/^(?:mange|consomme)$/.test(verb) || application :
      type.startsWith('potion') || type==='antidote' ? !/^(?:bois|boit|utilise|consomme|avale)$/.test(verb) || application :
      !/^(?:utilise|applique|pose|serre|mets?)$/.test(verb) || (verb==='pose' && !application)) return;
  if (application && (/brulure/.test(application) && type!=='herbe medicinale' ||
      /saignement/.test(application) && type==='herbe medicinale')) return;
  const stocked=(sheet.inventory||[]).filter(i=>i?.qty>0 && i.name && words(activeName(i))===type);
  if (stocked.length!==1) return {text:stocked.length?'Plusieurs objets correspondent.':missing};
  const item=stocked[0];
  if (Object.values(sheet.equipment||{}).some(e=>e && (words(activeName(e))===type || (item.id!=null && e.id===item.id)))) return;
  const ops=[{kind:'consume',name:item.name,qty:1}];
  if (type==='ration') {
    if (!rest) return {text:'Le repas seul ne suffit pas à récupérer de l’énergie.'};
    for (const stat of ['ep','em']) {
      const qty=sheet[stat+'Max']-sheet[stat+'Cur'];
      if (qty>0) ops.push({kind:stat,qty});
    }
    if (ops.length===1) return {text:'Les réserves d’énergie sont déjà pleines.'};
    return {text:'La ration et le repos rendent toute l’énergie disponible.',ops};
  }
  if (type.startsWith('potion')) {
    if (sheet.pvCur>=sheet.pvMax && type!=='potion') return {text:'Les points de vie sont déjà au maximum.'};
    // Only the item's recorded potency can supply points. Free descriptions
    // and quantities in RP are never read as game values.
    if (type!=='potion' && valid(item.healAmt)) ops.push({kind:'hp',qty:Math.min(item.healAmt,sheet.pvMax-sheet.pvCur)});
    return {text:ops.length>1?'Le soin prend effet.':'Une dose de potion en moins.',ops};
  }
  const id=type==='antidote'?'empoisonne':type==='herbe medicinale'?'brulure':'saignement';
  const existing=(sheet.statuts||[]).filter(e=>e?.id===id);
  if (!existing.length || actor.effects.some(e=>e.id===id)) return {text:'Ce soin ne correspond à aucun état actif.'};
  if (existing.some(e=>!['mj','rp'].includes(e.source) || (e.desc!=null && e.desc!==labels[id]))) return {text:'Ce soin ne suffit pas pour cet état.'};
  const text={saignement:'Le saignement s’arrête.',brulure:'L’herbe apaise la brûlure.',empoisonne:'L’antidote neutralise le poison.'}[id];
  return {text,ops,effect:{id,active:false}};
}

function arm(actor,m,worn) {
  const [,verb,requested]=m;
  if (gearSlot(requested)!=='weapon') return;
  const invoke=/^(?:invoque|reinvoque)$/.test(verb);
  const own=actor.sheet.arme||actor.definition?.arme;
  const nativeRequest=cleanName(own) && (['arme du serment','arme de mon serment'].includes(requested) || words(own)===requested);
  if (invoke && !nativeRequest) return;
  const matches=name=>words(name)===requested || words(name).split(/ (?:de|du|des|en|d) /)[0]===requested ||
    words(name).split(' ')[0]===requested;
  if (/^(?:retire|desequipe|range|rengaine|enleve)$/.test(verb)) {
    if (!worn || !(matches(worn.name) || requested==='arme' || (nativeRequest&&words(worn.name)===words(own)))) return {text:'Cette arme n’est pas en main.'};
    return {text:'L’arme est rangée.',ops:[{kind:'unequip',name:worn.name,slot:'weapon'}]};
  }
  const items=(actor.sheet.inventory||[]).filter(i=>i?.qty>0 && cleanName(i.name) && activeName(i) && gearSlot(i.name)==='weapon' && matches(i.name));
  if (items.length>1) return {text:'Plusieurs armes correspondent. Le nom complet permet de les distinguer.'};
  const name=nativeRequest?own:items[0]?.name;
  if (!name) return {text:missing};
  if (worn && words(worn.name)===words(name)) return {text:'Cette arme est déjà en main.'};
  return {text:'L’arme est en main.',cost:invoke?{emCost:1}:undefined,ops:[{kind:'equip',slot:'weapon',name}]};
}

function targetName(text,foe) {
  const name=text.replace(/^(?:le|la|l|ce|cette|cet) /,'');
  return name===words(foe.name) || ['creature','monstre','bete'].includes(name);
}

function strike(actor,verb,foe,worn) {
  const spell=/^(?:utilise|lance|declenche|active|dechaine) (?:mon |ma |le |la |l )?(.+?) (?:sur|contre) (.+)$/.exec(verb);
  if (spell && targetName(spell[2],foe)) {
    const ability=skill(actor,spell[1]);
    if (!ability || ability.heals) return {text:'Cette technique offensive n’est pas disponible.'};
    if (!worn) return {text:'La technique exige une arme en main.'};
    if ((ability.contact && foe.distance)||(ability.ranged && !foe.distance)) return {text:'La cible est hors de portée pour cette technique.'};
    const damage=ability.damage??(foe.distance?ability.rangedDamage:ability.melee);
    return {damage,hits:ability.hits,cost:{emCost:ability.emCost},shift:ability.melee!=null};
  }
  const action=/^(frappe|attaque|taillade|assene un coup (?:a|au)|donne un coup de poing (?:a|au)|tire (?:une fleche )?sur|decoche une fleche (?:sur|vers)) (.+?)(?: (a mains nues|du poing|avec (?:mon|ma|le|la|l) (.+)))?$/.exec(verb);
  if (!action || !targetName(action[2],foe)) return;
  const shot=/^(?:tire|decoche)/.test(action[1]);
  const fist=action[1].includes('poing') || ['a mains nues','du poing'].includes(action[3]);
  if (action[4] && (!worn || !(action[4]==='arme' || words(worn.name)===action[4] || words(worn.name).startsWith(action[4]+' ')))) {
    return {text:'L’arme demandée n’est pas en main.'};
  }
  if (shot && !['bow','crossbow'].includes(worn?.kind)) return {text:'Aucune arme de tir en main.'};
  if (shot!==foe.distance) return {text:shot?'La cible est trop proche pour un tir.':'La cible est hors de portée de la frappe.'};
  if (!shot && !fist && (!worn || ['orb','bow','crossbow'].includes(worn.kind))) {
    return {text:'Aucune arme de mêlée en main.'};
  }
  if (fist && (action[4] || shot)) return;
  const damage=fist?3+actor.sheet.level:weaponDamage(actor.definition||{dmg:6},actor.sheet.level);
  return {damage,cost:{epCost:shot?4:6}};
}

// Soin Enchaîné only targets an allied character. It requires both
// declarations in this batch, with two independently unambiguous names.
function aid(actor,target,allies,worn) {
  const receiver=allies.find(p=>p!==actor && p.names.includes(target));
  if (!receiver || !receiver.sheet.pvCur || !receiver.acts.some(verb=>
    actor.names.some(n=>verb==='accepte le soin de '+n || verb==='accepte le soin d '+n))) return;
  const heal=skill(actor,'soin enchaine');
  if (!heal?.heals || !worn) return {text:'Ce soin magique n’est pas disponible.'};
  const qty=Math.min(receiver.sheet.pvMax-receiver.sheet.pvCur,heal.heals[actor.actions-1]||0);
  if (!valid(qty)) return {text:'Ce soin ne peut rendre aucun point de vie.'};
  return {text:'Le soin prend effet.',cost:{emCost:heal.emCost},all:true,receiver,heal:{kind:'hp',qty}};
}

function resolveAction(actor,verb,foe,allies,rest) {
  const {sheet}=actor;
  const worn=outfit(sheet,actor.definition?.arme).weapon;
  const item=consume.exec(verb);
  if (item) return supplies(actor,item,rest);
  const blade=weapon.exec(verb);
  if (blade) return arm(actor,blade,worn);
  const heal=/^(?:lance|utilise|active) (?:mon |le )?soin enchaine sur (.+)$/.exec(verb);
  if (heal) return aid(actor,heal[1],allies,worn);
  if (!foe) return;
  if (/^(?:fuis|fuit|m enfuis|s enfuit|prends? la fuite|bats? en retraite|quitte le combat|me replie|se replie)$/.test(verb)) {
    return {text:'La retraite est possible.',cost:{epCost:10},withdraw:true};
  }
  const move=/^(me rapproche|se rapproche|me rapproche du|se rapproche du|recule|prends? mes distances|prends? de la distance|me mets? a distance|se met a distance|reviens au contact)(?: (?:du |de |de la |de l )?(.+))?$/.exec(verb);
  if (move && (!move[2] || targetName(move[2],foe))) {
    const far=!/rapproche|contact/.test(move[1]);
    if (foe.distance===far) return {text:'La distance est déjà la bonne.'};
    return {text:far?'La cible est désormais à distance.':'La cible est désormais au contact.',cost:{epCost:10},next:{...foe,distance:far}};
  }
  const present=allies.filter(p=>p===actor || p.engaged);
  const fighters=present.map(p=>({...p.sheet,type:'player',zone:p.distance?0:1}));
  const fi=present.indexOf(actor),ti=fighters.length;
  fighters.push({type:'beast',pvCur:foe.hp,level:foe.level,zone:1});
  const def=defence.exec(verb);
  if (def) {
    if (!foe.incoming || (foe.target && foe.target!==actor.id)) return {text:'Aucun coup en cours ne justifie cette défense.'};
    const shield=def[1]==='bloque' && worn?.kind==='shield';
    if (def[2] && !shield) return {text:'Aucun bouclier en main.'};
    const dodge=def[1]==='esquive', full=/^(?:encaisse|subis|subit)$/.test(def[1]);
    const cost={epCost:dodge?8:full?0:shield?5:2};
    const {target,...next}={...foe,incoming:false};
    if (dodge) return {text:'Le coup manque sa cible.',cost,next};
    const amount=Math.ceil(foe.attack*(full?1:shield?0.5:0.75));
    const damage=Math.min(sheet.pvCur,hit(fighters,ti,fi,amount).damage);
    const ko=damage===sheet.pvCur;
    const text=ko?'Le choc provoque un KO.':'Le choc coûte '+damage+' PV.';
    const current=(sheet.statuts||[]);
    const effect=current.length<64 && !current.some(st=>st?.id==='blesse')?{id:'blesse',active:true}:undefined;
    return {text,ops:[spend('hp',damage)],effect,cost,next,withdraw:ko};
  }
  const attack=strike(actor,verb,foe,worn);
  if (!attack || attack.text) return attack;
  const {damage,hits=1,cost,shift}=attack;
  if (!valid(damage) || !valid(hits)) return;
  const dealt=Math.min(foe.hp,hit(fighters,fi,ti,damage).damage*hits);
  const next={...foe,hp:foe.hp-dealt};
  if (shift) next.distance=!foe.distance;
  const text=(hits>1?'Les frappes infligent ':'Le coup inflige ')+dealt+' dégâts.'+
    (!next.hp?' La cible est hors de combat.':shift?next.distance?' La cible est repoussée à distance.':' Le contact est établi.':'');
  return {text,cost,next,end:!next.hp};
}

function resolveAdventure(input) {
  const {messages,bindings,players,serments={}}=input;
  const out=empty(), actors=new Map();
  for (const {link,labels:names} of participants(bindings,players)) {
    if (!link.bindingId || bindings.filter(b=>b.discordId===link.discordId).length!==1) continue;
    const sheet=players.find(p=>String(p.id)===link.playerId);
    if (!cleanName(sheet.name) || !valid(sheet.level) || !valid(sheet.pvCur) ||
        !Array.isArray(sheet.statuts||[]) || !Array.isArray(sheet.inventory||[])) continue;
    const key=sheet.classe||sheet.class;
    const definition=Object.hasOwn(serments,key)?serments[key]:Object.hasOwn(native,key)?native[key]:null;
    actors.set(link.discordId,{id:link.playerId,binding:link.bindingId,sheet,definition,names,acts:[],actions:base(sheet),effects:[]});
  }
  // Message order, never roster order. A melee declaration cannot resolve
  // a different player's defence or target a character in place of a beast.
  const active=new Set();
  for (const m of messages) {
    const a=actors.get(m.authorId);
    if (!a?.acts) continue;
    const clauses=actions(m.content,a.names);
    if (clauses===null) a.acts=null;
    else if (clauses.length) {
      a.acts.push(...clauses);
      active.add(a);
    }
  }
  const group=[...active].filter(a=>a.acts && a.acts.length<=32);
  let foe=opponent(input);
  // A reaction, retreat or step belongs to its author. Keep the others at
  // their own range, including combatants who did not speak this time.
  const positions=new Map(Array.isArray(foe?.positions)?foe.positions:[]);
  if (foe) for (const p of group) {
    p.distance=positions.get(p.binding)??foe.distance;
    p.engaged=positions.has(p.binding) || p.acts.some(v=>v.includes(' '+words(foe.name)) &&
      /^(?:frappe|attaque|taillade|tire|decoche|donne un coup de poing) /.test(v));
    if (p.engaged) positions.set(p.binding,p.distance);
  }
  const lines=[];
  for (const a of group) {
    const acts=a.acts;
    const rest=!foe && acts.some(v=>/^(?:me repose|se repose|prends? du repos|prends? le temps de me reposer)$/.test(v));
    const done=new Set();
    for (const verb of acts) {
      if (!a.sheet.pvCur || done.has(verb)) continue;
      let result=resolveAction(a,verb,foe && {...foe,distance:a.distance},group,rest);
      if (!result) continue;
      done.add(verb);
      // Same exhaustion rule as cPayCombatCost. Never spend the missing
      // amount or resolve an unaffordable attack or defence.
      if (a.actions>0 && valid(a.sheet.epCur) && result.cost?.epCost>a.sheet.epCur) {
        result={text:'Effort impossible. L’énergie physique est épuisée.',ops:[spend('ep',a.sheet.epCur)]};
      }
      let {cost,text,ops=[],effect}=result;
      if (cost && a.actions<=0) text='Le tour ne permet plus d’autre action.';
      else if (cost && funds(a.sheet,cost)) text='L’énergie disponible ne suffit pas.';
      else if (!a.sheet.epCur && !(rest&&consume.exec(verb)?.[2]==='ration')) text='L’épuisement empêche ce geste.';
      else {
        if (cost?.epCost) ops.unshift(spend('ep',cost.epCost));
        if (cost?.emCost) ops.unshift(spend('em',cost.emCost));
        if (out.operations.length+ops.length+(result.receiver?1:0)>MAX_OPS) break;
        try {
          const next=applyGame(a.sheet,ops,{now:0,serments});
          if (lines.join('\n').length+text.length+a.sheet.name.length+8>1800) break;
          if (result.receiver) {
            const receiver=result.receiver;
            receiver.sheet=applyGame(receiver.sheet,[result.heal],{now:0,serments});
            out.operations.push(attribute(receiver,result.heal));
            if (!out.resolvedPlayers.includes(receiver.id)) out.resolvedPlayers.push(receiver.id);
          }
          a.sheet=next;
          out.operations.push(...ops.map(op=>attribute(a,op)));
          if (effect) a.effects.push(attribute(a,effect));
          if (cost) a.actions=result.all?0:a.actions-1;
          if (result.next) {
            foe=result.next;
            a.engaged=true;
            a.distance=foe.distance;
            positions.set(a.binding,a.distance);
          }
          if (result.withdraw) {
            a.engaged=false;
            positions.delete(a.binding);
            if (foe?.target===a.id) {
              delete foe.target;
              foe.incoming=false;
            }
          }
          if (result.end || (result.withdraw && !positions.size)) foe=null;
          if (result.end || result.withdraw || foe) out.encounter=foe;
          if (result.withdraw) a.withdrawn=true;
        } catch(e) {
          if (e.code!=='GAME_RULE') throw e;
          text='Ce geste est impossible avec l’équipement actuel.';
        }
      }
      const line=(group.length>1?a.sheet.name+' · ':'')+text;
      if (lines.join('\n').length+line.length+1>1800) break;
      lines.push(line);
      if (!out.resolvedPlayers.includes(a.id)) out.resolvedPlayers.push(a.id);
      if (a.withdrawn) break;
    }
    out.effects.push(...a.effects);
  }
  out.text=lines.join('\n');
  if (out.text && foe) {
    out.encounter=foe;
    if (positions.size) {
      out.encounter.positions=Array.from(positions);
      out.encounter.distance=[...positions.values()].every(Boolean);
    }
  }
  return out;
}

module.exports={resolveAdventure};
