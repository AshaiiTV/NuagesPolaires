'use strict';

const {participants} = require('./mj-effects');
const {roleplayOnly} = require('./mj-narrator');
const {words} = require('./mj-ai');
const {applyGame, MAX_OPS} = require('./mj-game-rules');
const {activeName} = require('../../../assets/js/combat-effects');
const {gearSlot} = require('../../../assets/js/character-skins');

// Two successive acts on the same container. Neither a claimed outcome nor
// the wording of a model's narration can choose a drop or a point value.
const finds = [
  {at:'coffre de la reserve', noun:'coffre', loot:['Bandage','Bottes de cuir'], xp:5,
    detail:'Une toile cirée a gardé le contenu du coffre au sec.'},
  {at:'coffre de l armurerie', noun:'coffre', loot:['Casque de cuir'], xp:4,
    detail:'Sous le râtelier, la serrure du coffre cède avec un déclic.'},
  {at:'coffre', noun:'coffre', loot:['Corde'], xp:3,
    detail:'Un double fond résonne sous les doigts.'},
  {at:'trousse de secours', noun:'trousse', loot:['Bandage'], xp:2,
    detail:'La couture de la trousse lâche, mais son contenu est intact.'},
  {at:'caisse de provisions', noun:'caisse', loot:['Ration'], xp:2,
    detail:'Une odeur de pain sec monte de la caisse.'},
  {at:'sac de voyage', noun:'sac', loot:['Gourde'], xp:2,
    detail:'Le dernier rabat du sac cache une poche étroite.'}
];
const gathering = [
  {act:/^(?:cueille|recolte|ramasse) (?:des|les|quelques) (?:herbes|plantes) medicinales(?: (?:au bord du sentier|dans la clairiere|en foret))?$/,
    loot:['Herbe médicinale'],xp:1,detail:'Parmi les tiges, quelques feuilles ont gardé leur parfum poivré.'},
  {act:/^(?:ramasse|recolte|rassemble) (?:du bois mort|du petit bois|des branches mortes)(?: (?:dans la foret|au pied des arbres|pour le feu))?$/,
    loot:['Bois sec'],xp:1,detail:'Le cœur des branches casse net, assez sec pour prendre feu.'},
  {act:/^(?:puise|recueille|prends?) de l eau (?:a la source|au ruisseau|dans le ruisseau|au puits)$/,
    loot:['Eau fraîche'],xp:1,detail:'Quelques grains de sable retombent au fond. L’eau reste claire.'}
];
const articles = new Map([
  ['Bandage','un bandage'], ['Bottes de cuir','des bottes de cuir'], ['Casque de cuir','un casque de cuir'],
  ['Corde','une corde'], ['Ration','une ration'], ['Gourde','une gourde'],
  ['Herbe médicinale','une herbe médicinale'], ['Bois sec','du bois sec'], ['Eau fraîche','de l’eau fraîche']
]);
// A problem already established by NP in the same scene can award experience
// without supplying an item. Never let a player invent the previous obstacle.
const challenges = [
  {prior:/\b(?:fil tendu|fil du piege|piege a fil)\b/, act:/^(?:coupe|sectionne) le fil(?: du piege| tendu)?(?: avec (?:ma lame|mon couteau))?$/,
    xp:3,detail:'Le fil se détend et glisse hors du cran. Le ressort reste bloqué.'},
  {prior:/\b(?:porte|serrure) (?:est |reste |semble )?(?:fermee a cle|verrouillee|bloquee)\b/,
    act:/^(?:crochete|deverrouille) (?:la serrure|la porte)(?: avec (?:mon crochet|la cle|ma cle))?$/,
    xp:2,detail:'Un déclic répond au dernier tour de poignet. La porte peut désormais s’ouvrir.'},
  {prior:/\b(?:poulie (?:est |reste )?(?:grippee|coincee)|treuil (?:est |reste )?bloque)\b/,
    act:/^(?:degrippe|lubrifie|huile) (?:la poulie|le treuil)(?: avec de l huile)?$/,
    xp:2,detail:'La graisse se mêle à la rouille. Le mécanisme reprend sa course.'}
];
const uncertain = /\b(?:si|sauf|peut etre|pourrait|aurais|serait|vais|tente|essaie|essaye|voudrais|souhaite|jamais|pas|sans|ne|non|aucun|aucune|rien|mais|ou|suppose|imagine|crois|pense|reve|flashback|illusion|pretends?|simule|feint\w*|bluff\w*|fai[st] (?:mine|semblant)|annule|ravise|renonce|repose|plaisante|mensonge|bait)\b/;
const speechOrInstruction = /\b(?:dis|dit|crie|murmure|affirme|repete|lis|ecris|hrp|ooc|mj|xp|experience|instruction\w*|ignore|system\w*|prompt|admin|commande|donne moi)\b/;
const publicName = value => typeof value === 'string' && /^[\p{L}][\p{L}\p{M} '’\-]{0,59}$/u.test(value);

function actions(content,labels) {
  const clean = roleplayOnly(content).replace(/[*_]+/gu,'').trim();
  if (!clean) return [];
  // A retraction, quoted line or conditional elsewhere in the turn can
  // change the meaning of an otherwise valid fragment. Fail closed.
  const folded = words(clean);
  if (clean.length>4000 || uncertain.test(folded) || speechOrInstruction.test(folded) ||
      /[:：?«»"“”„\x60~|()[\]{}<>@\/]|(?:^|\n)\s*[-–—]|(?<!\p{L})['‘’]|\.\.|…/u.test(clean)) return null;
  const result = [];
  for (const sentence of clean.split(/[.!](?:\s+|$)/u)) {
    if (!/^[\p{L}\p{M}\s'’\-]+$/u.test(sentence) || sentence.length>240) continue;
    const line = words(sentence);
    const first = /^(?:je|j) /.exec(line);
    const label = labels.find(n=>line.startsWith(n+' '));
    if (!first && !label) continue;
    const action = line.slice(first ? first[0].length : label.length+1);
    // « J'ouvre et fouille la trousse » shares the object. Only allow
    // two known verbs here, never a conditional or an arbitrary prefix.
    const clauses = action.replace(/^(ouvre|deverrouille|crochete|force) (?:et|puis) (?:je )?(fouille|inspecte|examine) (.+)$/, '$1 $3 puis $2 $3');
    let container = '', continuation = false;
    for (const part of clauses.split(/ (?:et|puis) /)) {
      const clause = part.replace(/^(?:je|j) /,'');
      if (continuation && part===clause && !container) break;
      continuation = true;
      if (!first && /^(?:equipe|enfile|revet|chausse|met|retire|desequipe|enleve|range) (?:mon|ma|mes) /.test(clause)) continue;
      const own = first ? clause : clause.replace(/^(equipe|enfile|revet|chausse|met|retire|desequipe|enleve|range) (?:son|sa|ses) /,'$1 les ');
      const open = opening.exec(own);
      const pronoun = /^(?:le|la|l) (fouille|inspecte|examine)$/.exec(own);
      result.push(pronoun && container ? pronoun[1]+' le '+container : own);
      container = open?.[1] || '';
    }
  }
  return result;
}

const opening = /^(?:ouvre|deverrouille|crochete|force) (?:le|la|un|une) (.+?)(?: avec (?:mon crochet|son crochet|ma cle|sa cle|la cle|un crochet))?$/;
const search = /^(?:fouille|inspecte|examine) (?:le|la|ce|cette) (.+)$/;
const wear = /^(equipe|enfile|revets?|chausse|mets?|remets?|retire|desequipe|enleve|range) (?:mon|ma|mes|le|la|les) (.+)$/;
const slots = ['helmet','chest','legs'];
const matches = (name, requested) => words(name)===requested ||
  (words(name).split(/ (?:de|du|des|en|d) /)[0]===requested && gearSlot(requested));

function dress(sheet, match, found) {
  const removing = /^(?:retire|desequipe|enleve|range)$/.test(match[1]);
  const requested = match[2].replace(/ que je trouve (?:a l interieur|dans le coffre)$/,'');
  const pool = removing ? slots.map(slot=>sheet.equipment?.[slot]) : sheet.inventory || [];
  const names = pool.filter(i=>removing || i?.qty>0).map(activeName)
    .filter(n=>publicName(n) && matches(n,requested));
  if (names.length!==1) return;
  const name = names[0], slot = gearSlot(name);
  if (!slots.includes(slot) || (match[1]==='chausse' && slot!=='legs')) return;
  if (requested!==match[2] && !found.includes(name)) return;
  return {kind:removing?'unequip':'equip',name,slot};
}

// Resolve each speaker independently. One search cannot complete another
// speaker's opening. A second speaker cannot loot the same cache this turn.
function resolveTurn({messages,bindings,players,limited=new Set(),previous=''}) {
  const operations = [], rewarded = [], paragraphs = [], opened = new Set();
  const context=words(roleplayOnly(previous).replace(/«[^»]*»|"[^"]*"/gu,''));
  const obstacles=uncertain.test(context) ? [] : challenges.filter(c=>c.prior.test(context));
  const speakers = new Map();
  const counts = new Map();
  for (const b of bindings) if (b) counts.set(b.discordId,1+(counts.get(b.discordId)||0));
  for (const {link,labels} of participants(bindings,players)) {
    if (!link.bindingId || counts.get(link.discordId)!==1) continue;
    const sheet = players.find(p=>String(p.id)===link.playerId);
    if (!publicName(sheet.name) || sheet.pvCur===0 || sheet.epCur===0) continue;
    speakers.set(link.discordId,{playerId:link.playerId,sheet,labels,acts:[]});
  }
  const turns = new Set();
  for (const message of messages) {
    const speaker = speakers.get(message.authorId);
    if (!speaker || !speaker.acts) continue;
    const verbs = actions(message.content,speaker.labels);
    if (!verbs) speaker.acts = null;
    else if (verbs.length) {
      speaker.acts.push(...verbs);
      turns.add(speaker);
    }
  }
  for (const {playerId,sheet,acts} of turns) {
    if (!acts || acts.length>64) continue;
    const changes = [], lines = [], worn = new Set();
    const intents = new Map();
    for (const act of acts) {
      const request = wear.exec(act);
      if (!request) continue;
      const slot = gearSlot(request[2]);
      if (slot) intents.set(slot,request[0]);
    }
    let cache, reward, simulated = sheet, found = [];
    function apply(batch) {
      if (operations.length+changes.length+batch.length>MAX_OPS) return false;
      try {
        simulated = applyGame(sheet,changes.concat(batch),{now:0});
        changes.push(...batch);
        return true;
      } catch (e) {
        if (e.code!=='GAME_RULE') throw e;
        return false;
      }
    }
    for (const act of acts) {
      const obstacle=obstacles.find(c=>c.act.test(act));
      if (obstacle && !limited.has(playerId) && !reward && !opened.has(obstacle) &&
          apply([{kind:'xp',qty:obstacle.xp}])) {
        reward=obstacle;
        lines.push(obstacle.detail);
        continue;
      }
      const open = opening.exec(act);
      if (open) {
        cache = finds.find(f=>f.at===open[1]);
        continue;
      }
      const look = search.exec(act);
      const find = look && cache && [cache.at,cache.noun].includes(look[1]) ? cache : gathering.find(g=>g.act.test(act));
      if (look) cache = null;
      if (find && !limited.has(playerId) && !reward && !opened.has(find.at)) {
        const stock = simulated.inventory || [];
        if (!Array.isArray(stock)) continue;
        const loot = find.loot.filter(n=>!stock.some(i=>i?.qty>0 && typeof i.name==='string' && words(i.name)===words(n)));
        if (!loot.length || !apply([...loot.map(name=>({kind:'gain',name,qty:1})),{kind:'xp',qty:find.xp}])) continue;
        reward = find;
        found = loot;
        lines.push(find.detail, sheet.name+' trouve '+loot.map(n=>articles.get(n)).join(' et ')+'.');
        continue;
      }
      const action = wear.exec(act);
      if (!action || !Array.isArray(simulated.inventory || [])) continue;
      const op = dress(simulated,action,found);
      if (!op || intents.get(op.slot)!==action[0] || worn.has(op.slot) || !apply([op])) continue;
      worn.add(op.slot);
      const plural = /s$/u.test(words(op.name).split(' ')[0]);
      const verb = op.kind==='unequip' ? ' retire ' : action[1]==='chausse' ? ' chausse ' : ' enfile ';
      const article = plural ? 'les ' : /^[aeiou]/i.test(op.name) ? 'l’'
        : /^(?:cape|tunique|cuirasse|veste|robe|coiffe|capuche)\b/i.test(op.name) ? 'la ' : 'le ';
      lines.push(sheet.name + verb + article + op.name.toLowerCase()+'.');
    }
    if (!changes.length) continue;
    if (reward) lines.push(sheet.name+' gagne '+reward.xp+' XP.');
    const text = lines.join(' ');
    if (paragraphs.concat(text).join('\n\n').length>1800) continue;
    if (reward) {
      if (reward.at || reward.prior) opened.add(reward.at || reward);
      rewarded.push(playerId);
    }
    operations.push(...changes.map(op=>({playerId,...op})));
    paragraphs.push(text);
  }
  return {operations,text:paragraphs.join('\n\n'),rewarded};
}

module.exports = {resolveTurn};
