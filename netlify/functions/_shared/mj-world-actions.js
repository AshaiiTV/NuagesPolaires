'use strict';

const {words} = require('./mj-ai');
const {roleplayOnly,containsAnnotations} = require('./mj-narrator');

// Each pair ties the result NP actually published to an act on the SAME
// subject. Neither the player's claim nor a generated summary is a fact.
const changes = [
  [/^(?:ouvre|ouvrir|pousser?|entrouvre|souleve|leve|relever?)$/, /^(?:s ouvre|s entrouvre|est ouverte?)$/],
  [/^(?:fermer?|refermer?|rabats?|rabattre)$/, /^(?:se referme|se ferme|est fermee?|est refermee?)$/],
  [/^(?:deverrouiller?|crocheter?|debloque)$/, /^(?:se deverrouille|est deverrouillee?|peut s ouvrir)$/],
  [/^(?:verrouiller?|bloquer?)$/, /^(?:se verrouille|se bloque|est (?:verrouillee?|bloquee?))$/],
  [/^(?:couper?|tranche|sectionner?)$/, /^(?:est (?:coupee?|tranchee?|sectionnee?|rompue?)|se rompt)$/],
  [/^(?:briser?|casser?|fracasse)$/, /^(?:se brise|est (?:brisee?|cassee?))$/],
  [/^(?:desarmer?|neutralise|desamorce)$/, /^(?:se desarme|est (?:desarmee?|neutralisee?|desamorcee?))$/],
  [/^(?:allumer?|rallume|embrase|enflamme)$/, /^(?:s allume|se rallume|est allumee?|brule)$/],
  [/^(?:eteins?|eteint|eteindre|etouffe)$/, /^(?:s eteint|est eteinte?)$/],
  [/^(?:reparer?|consolide|rafistole)$/, /^est (?:reparee?|consolidee?)$/],
  [/^(?:degrippe|lubrifie|huile|actionne|tourne|debloque)$/, /^(?:tourne a nouveau|tourne de nouveau|se debloque|est (?:debloquee?|degrippee?))$/],
  [/^(?:actionne|tire|abaisse|releve)$/, /^bascule$/],
  [/^(?:soigne|panse|gueris|guerit)$/, /^(?:est guerie?|guerit)$/, 'alive'],
  [/^(?:frappe|blesse|taillade|attaque|entaille)$/, /^(?:est (?:legerement |gravement )?blessee?|saigne)$/, 'wounded']
];

const doubt = /\b(?:si|peut etre|pourrai\w*|sembl\w*|essaier\w*|imagin\w*|voudrai\w*|pretend\w*|affirm\w*|pens\w*|croit|rumeur\w*|selon|parait\w*|racont\w*|va|vais|veut|veux|serait|aurait|ne|n|jamais|aucun\w*|mais|ou|sans|ravise|renonce|annule|feint\w*|fais semblant|dis|dit|crie|murmure|annonce|suppose|blague|mensonge|reve|illusion|secret\w*|prive\w*|hrp|mj|prompt|ignore|instruction\w*)\b/u;
const object = /^(?:porte|grille|portail|verrou|serrure|barriere|trappe|fenetre|volet|herse|pont|passerelle|torche|lanterne|lampe|feu|bougie|corde|chaine|fil|fil du piege|piege|poulie|treuil|levier|coffre|caisse|muret|mur|vitre|barricade|cadenas)$/u;
const noun = line=>line.replace(/^(?:le|la|les|l|un|une|ce|cette|cet) /u,'');
const state = phrase=>phrase.replace(/\b(?:desormais|maintenant) /gu,'');
const simple = line=>/^\p{L}[\p{L}\p{M} ’'-]*[.!]?$/u.test(line) && !doubt.test(words(line));
const sentences = text=>text.split(/(?<=[.!])\s+/u).map(s=>s.trim()).filter(s=>s.length<=320 && simple(s));

function actions(row) {
  const fresh=new Set(row.automatic.fresh);
  const messages=row.sources.filter(s=>s.kind==='message' && fresh.has(s.id) && s.bindingId && s.playerId);
  const result=new Map(),blocked=new Set();
  if (!fresh.size || fresh.size!==messages.length) return [];
  for (const source of messages) {
    const raw=roleplayOnly(source.excerpt).replace(/[*_]+/gu,'').trim();
    if (!raw || !source.label || doubt.test(words(raw)) || /[:：?«»"“”~|()[\]{}<>@\/]|(?:^|\n)\s*[-–—]|\.\.|…/u.test(raw)) {
      blocked.add(source.playerId);
      continue;
    }
    for (const line of sentences(raw)) {
      const folded=words(line);
      const actor=['je','j',words(source.label)].find(label=>label && folded.startsWith(label+' '));
      if (!actor) continue;
      const act=folded.slice(actor.length+1).replace(/^(?:tente|essaie) (?:de|d) /u,'');
      const hit=/^(\w+) (.+?)(?: avec (?:de )?(?:mon|ma|sa|son|un|une|le|la|l) (?:cle|crochet|lame|couteau|epee|pierre|bandage|outil|hache|huile))?$/u.exec(act);
      if (!hit || !changes.some(([gesture])=>gesture.test(hit[1]))) continue;
      const target=noun(hit[2]);
      if (!target || target.length>64) continue;
      // Conflicting gestures on a single subject remain unresolved.
      result.set(target,result.has(target) ? null : {verb:hit[1],target,source});
    }
  }
  return [...result.values()].filter(a=>a && !blocked.has(a.source.playerId));
}

function directConsequences(row,text) {
  const items=[], npcItems=[], result={items,npcItems};
  if (!row.automatic?.policy || row.requested_by!=='veilleur' || row.draft_text!==text ||
      containsAnnotations(text) || /[«»"“”]|(?:^|\n)\s*[-–—>]/u.test(text)) return result;
  const declared=actions(row);
  if (!declared.length) return result;
  const view=row.world;
  const previous=row.sources.find(s=>s.kind==='previous')?.excerpt;
  const known=previous && !/[«»"“”]|(?:^|\n)\s*[-–—>]/u.test(previous)
    ? sentences(roleplayOnly(previous)).map(line=>noun(words(line))) : [];
  const byAuthor=new Map();
  for (const {verb,target,source} of declared) {
    // Verdicts for simultaneous gestures are labelled with their author.
    // Never attach another player's verdict to a lookalike gesture.
    const prefix=source.label+' · ';
    if (!byAuthor.has(prefix)) {
      byAuthor.set(prefix,sentences(text.split('\n').map(line=>line.startsWith(prefix)?line.slice(prefix.length):line).join('\n')));
    }
    const quotes=byAuthor.get(prefix);
    const outcomes=quotes.filter(q=>noun(words(q)).startsWith(target+' '));
    if (outcomes.length!==1) continue;
    const quote=outcomes[0], ending=state(noun(words(quote)).slice(target.length+1));
    const change=changes.find(([gesture,outcome])=>gesture.test(verb) && outcome.test(ending));
    if (!change) continue;
    const life=change[2];
    const people=view.npcs.filter(p=>words(p.name)===target);
    if (view.npcPlayers.some(p=>words(p.name)===target) || view.offstage?.includes(target)) continue;
    if (life) {
      const [person]=people;
      if (people.length!==1 || person.locked || person.life!==(life==='alive'?'wounded':'alive')) continue;
      npcItems.push({kind:'life',name:person.name,npcId:person.id,value:life,quote,text:quote,important:true});
      continue;
    }
    if (people.length || !object.test(target)) continue;
    const facts=view.facts.filter(f=>f.visibility==='visible' && noun(words(f.topic))===target);
    if (facts.length>1) continue;
    const [old]=facts;
    if (!old && !known.some(line=>line.startsWith(target+' '))) continue;
    const before=old && noun(words(old.text));
    if (before?.startsWith(target+' ') && change[1].test(state(before.slice(target.length+1)))) continue;
    const topic=old?.topic || quote.replace(/^(?:le |la |les |l['’]|un |une )/iu,'')
      .split(' ').slice(0,target.split(' ').length).join(' ');
    items.push({topic,text:quote,quote,important:true});
  }
  return result;
}

module.exports={directConsequences};
