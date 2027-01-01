'use strict';

const { participants } = require('./mj-effects');
const { words } = require('./mj-ai');
const { roleplayOnly } = require('./mj-narrator');
const { gearSlot } = require('../../../assets/js/character-skins');

// Ce sont des suggestions pour le MJ. Ce module n'a accès à aucun stockage.
const limit = 20;
const reversal = /\b(?:feint\w*|bluff\w*|fai[st] (?:mine|semblant)|simule|pretends?|en fait non|finalement non|ou pas|pas vraiment|pour de faux|pour rire|c est faux|annule|me ravise|se ravise|(?:le|la|les) repose|plaisante\w*|mensonge|illusion|flashback|bait)\b/;

// À la différence des statuts, le nom original de l'objet doit rester lisible
// pour le MJ. Les citations gardent une barrière entre les deux bouts de phrase.
function* sentences(text) {
  if (typeof text !== 'string' || text.length > 8000) return;
  const prose = roleplayOnly(text).normalize('NFC')
    .replace(/^\s*>>>[\s\S]*/mu, '#')
    .replace(/~~~[\s\S]*?(?:~~~|$)|«[^»]*(?:»|$)|[„“][^”]*(?:”|$)|"[^"]*(?:"|$)|\([^)]*(?:\)|$)/gu, '#')
    .replace(/\x60{3}[\s\S]*?(?:\x60{3}|$)|\x60[^\x60]*(?:\x60|$)/gu, '#')
    .replace(/(?<!\p{L})['‘][\s\S]*?(?:['’](?!\p{L})|$)/gu, '#')
    .replace(/\[[^\]]*(?:\]|$)|~~[\s\S]*?(?:~~|$)|\|\|[\s\S]*?(?:\|\||$)/gu, '#')
    .replace(/[*_]+/gu, '')
    .replace(/\.{2,}/gu, '…')
    .replace(/^[ \t]*[-–—>].*$/gmu, '#')
    .replace(/[ \t\r]+$/gmu, '').replace(/(?<![.!?…#\n])\n+/gu, ' ');
  if (reversal.test(words(prose))) return;
  for (const line of prose.split('\n')) {
    if (/[.!?]\s*(?:dit|pense|crie|lance|répond|murmure|souffle|affirme|ajoute|s[’']exclame)-/iu.test(line)) continue;
    for (const part of line.split(/(?<=[.!?])\s+/u)) {
      if (/^\s*[-–—>]|[:：]/u.test(part)) break;
      const sentence = part.trim().replace(/[.!]$/u, '').trim().replace(/\s+/gu, ' ');
      if (sentence.length <= 240 && /^[\p{L}\p{M}\d '’×\-]+$/u.test(sentence)) yield sentence;
    }
  }
}

const counters = new Map([
  ['pv', 'hp'], ['point de vie','hp'], ['points de vie','hp'],
  ['xp', 'xp'], ['point d experience','xp'], ['points d experience','xp'],
  ['ep', 'ep'], ['em', 'em']
]);

function resource(verb, complement) {
  const match = /^([1-9]\d{0,5}) (.+)$/u.exec(complement);
  if (!match || Number(match[1]) > 100000) return;
  const kind = counters.get(words(match[2]));
  if (!kind) return;
  const loss = ['perd', 'depense', 'consomme'].includes(verb);
  if (kind === 'xp' && !['gagne', 'recoit', 'obtient'].includes(verb)) return;
  if (!loss && !['gagne', 'recupere', 'regagne', 'recoit', 'obtient'].includes(verb)) return;
  return { kind, qty: (loss ? -1 : 1) * Number(match[1]) };
}

const numbers = new Map(['un','deux','trois','quatre','cinq','six','sept','huit','neuf','dix']
  .map((word,i) => [word, i + 1]));
const uncertain = /\b(?:si|peut etre|presque|pas|sans|ne|non|aucune?|sauf|encore|avant|apres|jamais|demain|bientot|plus tard|hier|jadis|quand|des que|lorsque|finalement|tente|essaie|serait|pourrait|suppose|pense|imagine|crois|croit|reve|probablement|apparemment|eventuellement|quelques|plusieurs|environ|entre|chaque|soit|seulement|ou|et|mais|puis|pour|sur|dans|avec|vers|par|chez|aupres|contre|pendant|maintenant|qui|que|dont|dit|dis|parle|crie|murmure|hrp|ooc)\b/;
const notItem = /^(?:points?|experience|degats?|dommages?|coups?|blessures?|statuts?|niveaux?|recompenses?|bonus|malus|attaque|effets?|aide|force|courage|pouvoirs?|capacites?|competences?|sorts?|temps|vie|forme|conscience|souffle|fuite|route|direction|chemin|gorgees?|moitie|contenu|partie|reste|ordre|injonction)\b/;
const badQuantity = /^(?:des|les|mes|son|sa|ses|mon|ma|tes|ton|ta|leur|leurs|votre|vrai|fausse?|onze|douze|treize|quatorze|quinze|seize|vingt|trente|quarante|cinquante|soixante|cent|mille|dizaine|douzaine|poignee|x|un|une|le|la|de|du|peu)\b/;

function object(verb, complement, own) {
  let kind;
  if (['ramasse','recoit','recois','recupere','obtient','obtiens','cueille','recolte'].includes(verb)) kind = 'gain';
  if (['consomme','utilise','bois','boit','mange','avale'].includes(verb)) kind = 'consume';
  if (['equipe','enfile','revet','revets'].includes(verb)) kind = 'equip';
  if (['retire','desequipe','enleve','range'].includes(verb)) kind = 'unequip';
  if (!kind) return;
  const prefix = /^(?:(un|une|le|la|les|son|sa|ses|mon|ma|mes|du)\s+|l['’])/iu.exec(complement);
  const article = words(prefix?.[1] || '');
  if (own ? /^(son|sa|ses)$/.test(article) : /^(mon|ma|mes)$/.test(article)) return;
  const noun = complement.slice(prefix?.[0].length || 0);
  const amount = /^(?:([1-9]\d{0,2})\s*[x×]?|(deux|trois|quatre|cinq|six|sept|huit|neuf|dix))\s+/iu.exec(noun);
  if (amount && prefix && !/^(?:les|mes|ses)$/.test(article)) return;
  if (!amount && /^(?:les|mes|ses)$/.test(article) && ['gain','consume'].includes(kind)) return;
  const qty = amount ? Number(amount[1]) || numbers.get(words(amount[2])) : 1;
  if (qty < 1 || (qty > 1 && (kind === 'equip' || kind === 'unequip'))) return;
  const name = noun.slice(amount?.[0].length || 0);
  if (name.length > 100 || !/^\p{L}+(?:[ '’\-]\p{L}+)*$/u.test(name)) return;
  const label = words(name);
  if (uncertain.test(label) || notItem.test(label) || badQuantity.test(label) ||
      numbers.has(label.split(' ')[0]) || /\b(?:xp|pv|ep|em|a terre|au sol)\b/.test(label)) return;
  const slot = gearSlot(label.split(/ (?:de|d|des|du|au|aux|en|a) /,1)[0]);
  if (kind === 'unequip') {
    if (!slot) return;
    return /^(?:casque|plastron|jambieres|arme)$/.test(label) ? {kind,slot} : {kind,slot,name};
  }
  if (kind === 'equip') return slot ? {kind,name,slot} : {kind,name};
  if (kind === 'consume' && slot) return;
  return {kind, name, qty};
}

function parse(predicate, own) {
  const split = predicate.indexOf(' ');
  if (split < 1) return;
  const verb = words(predicate.slice(0, split));
  const complement = predicate.slice(split + 1);
  if (own ? /^(recoit|obtient|boit|revet)$/.test(verb) : /^(recois|obtiens|bois|revets)$/.test(verb)) return;
  return (!own && resource(verb, complement)) || object(verb, complement, own);
}

function gameProposals(text, bindings, players) {
  const names = new Map();
  for (const {link,labels} of participants(bindings,players)) {
    if (link.bindingId) for (const name of labels) names.set(name,link.playerId);
  }
  if (!names.size) return [];
  const proposals = [];
  for (const sentence of sentences(text)) {
    // Le nom complet prime sur le prénom. On ne fabrique pas d'expression
    // régulière à partir de la fiche du personnage.
    let subject;
    for (const match of sentence.matchAll(/ /g)) {
      const playerId = names.get(words(sentence.slice(0,match.index)));
      if (playerId) subject = {playerId, end:match.index+1};
    }
    if (!subject) continue;
    const proposal = parse(sentence.slice(subject.end),false);
    if (proposal) proposals.push({playerId:subject.playerId,...proposal});
    if (proposals.length >= limit) break;
  }
  return proposals;
}

function actionProposals(text, playerId) {
  if (typeof playerId !== 'string' || !playerId.trim()) return [];
  const proposals = [];
  for (const sentence of sentences(text)) {
    const me = /^(?:je |j['’])(.+)$/iu.exec(sentence);
    const proposal = me && parse(me[1],true);
    if (proposal) proposals.push({playerId,...proposal});
    if (proposals.length >= limit) break;
  }
  return proposals;
}

module.exports = {gameProposals, actionProposals};
