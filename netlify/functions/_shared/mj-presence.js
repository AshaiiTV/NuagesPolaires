'use strict';

const { roleplayOnly } = require('./mj-narrator');
const { words } = require('./mj-ai');
const { places } = require('../../../assets/js/atlas-lieux');

// Le salon suivi est l’unique source de la position. La prose sert uniquement
// à écarter les annonces, citations, feintes et lieux contradictoires.
const knownPlaces = places.map(({key,name}) => ({key, label:' '+words(name)+' '}));
const deception = /\b(?:semblant|fein\w*|bluff\w*|ruse|leurre|illusion|mensonge|appat|bait|plaisante|pour rire|pour de faux|en fait non|finalement non|ou pas|pas vraiment|faux depart|fais mine|fait mine|tromper|croire|pretends?|simule|diversion|fausse piste|flashback)\b/;
const doubt = /\b(?:si|peut etre|demain|bientot|plus tard|hier|jadis|autrefois|souvenir|reve|vision|imagine|imaginons|pensee|en esprit|a distance|a travers|par radio|de loin|au loin|depuis|avant d|avant de|loin de|presque|pourrai[st]|aurai[st]|serai[st]|devrai[st]|pas encore|ne|jamais|sans entrer|sans y|pas de|pas a|pas du tout|tout a l heure|dans un instant|tout de suite|a l avenir|ce soir|des que|lorsque|quand)\b/;
const delay = /\b(?:dans|d ici|en) (?:\w+ ){0,3}(?:instant|moment|minute|min|seconde|heure|jour|nuit|semaine|mois|an)s?\b|\b(?:dans|a) \d+(?:h|min|s)\b|\b(?:d ici peu|d (?:un|une) (?:moment|instant|seconde|minute) a l autre|attendez moi|attends moi|garde[rz]? moi|j en ai pour)\b/;
const departure = /\b(?:vers|mi chemin|rebrousse chemin|en route|sur le chemin|en direction|en chemin|a destination|en partance|s apprete|m apprete|a l intention|sur le point|prete? a|essaie|tente|vais|va|allons|partir|quitter|rejoindre|direction|s eloigne|m eloigne|demi tour|prends? (?:la route|le chemin|la direction|un detour|la fuite|le sentier|la poudre))\b/;
const figurative = /\b(?:a la conclusion|a mes fins|a bout|a une decision|une question|a imaginer|a croire|a comprendre|sur ma decision|sur mes paroles|en contact|en jeu|dans un reve|a peine a)\b/;
const retraction = /\b(?:non (?:je |il |elle )?(?:rebrousse|reste|fais demi tour)|avant (?:meme )?le seuil|finalement je reste|pas pour de vrai|c est faux|annule|je retire)\b/;
const transmission = /\b(?:radio|message (?:enregistre|vocal)|voix enregistree|sur le billet|sur la lettre|par telepathie|au telephone|enregistrement)\b/;
const speech = /\b(?:dit|dis|repond|reponds|crie|annonce|pense|murmure|raconte|promets|promet|chuchote|ecrit|declare|ordonne|hurle|souffle)(?: je| elle| il| iel)?\b/;

// Seules les actions incarnées et les arrivées réalisées confirment un point.
// Pas de délai minimal entre deux présences, même pour un retour immédiat.
const arrival = /^(?:arrive|entre|rentre|reviens|revient|retourne|reapparais|reapparait|surgis|surgit|penetre|debouche|atteins|atteint|franchis|franchit|pose (?:les|le) pieds?|fais mon entree|fait son entree|fais irruption|fait irruption|arrivons|entrons|revenons|rentrons|de retour|me voila de retour|(?:viens|vient) d (?:arriver|entrer)|(?:viens|vient) de (?:revenir|rentrer)|(?:suis|est|sommes) (?:de nouveau |a nouveau )?(?:arrivee?s?|entree?s?|revenue?s?|rentree?s?|de retour|ici|sur place))\b/;
const gesture = /^(?:(?:m|s|me|se) (?:assois|assied|assieds|installe|accroupis|accroupit|arrete|agenouille|tiens|tient|adosse|appuie|abrite|redresse|releve|pose|penche|cache|tourne|etire|approche)|observe|regarde|contemple|scrute|inspecte|respire|attends?|reste|examine|fouille|ramasse|cueille|pousse|ouvre|referme|ferme|salue|souris|sourit|hoche|leve|depose|pose|retire|cherche|attrape|touche|saisis|saisit|prends?|bois|boit|mange|commande|tends?|ecoute|descends?|avance|marche|traverse|longe|grimpe|plonge|saute|esquive|frappe|brandis|brandit|degaine|tombe|dresse|allume|baisse|assois|entends?|sens|sent|vois|voit)\b/;

function isPresence(text, characterName, placeKey) {
  const name=typeof characterName==='string' ? words(characterName) : '';
  const narration=roleplayOnly(text)
    .replace(/^\s*>>>[\s\S]*/mu,'')
    .replace(/^[ \t*_]*[-–—>].*$/gmu,'')
    .replace(/```[\s\S]*?(?:```|$)|`[^`]*(?:`|$)|«[^»]*(?:»|$)|„[^“”]*(?:[“”]|$)|“[^”]*(?:”|$)|"[^"]*(?:"|$)|~~[\s\S]*?(?:~~|$)|\|\|[\s\S]*?(?:\|\||$)|\([^)]*(?:\)|$)/gu,' # ')
    .replace(/(?<!\p{L})['‘][\s\S]*?(?:['’](?!\p{L})|$)/gu,' # ');
  const whole=words(narration);
  if (!whole || deception.test(whole) || retraction.test(whole) || transmission.test(whole) || /\b(?:hrp|ooc)\b/.test(whole)) return false;
  for (const raw of narration.split(/(?<=[.!?…])\s+/u)) {
    if (raw.includes('?') || /^\s*[*_]*[-–—>]/.test(raw)) continue;
    const phrase=words(raw.split(/\s+et\s+(?:je\s+)?(?:murmure|dis|dit|crie|chuchote)\b/iu)[0])
      .replace(/^(?:je fais demi tour et |apres avoir fait demi tour |apres un detour |finalement |enfin |a nouveau |de nouveau )/,'');
    if (!phrase || [doubt,delay,departure,figurative,speech].some(pattern=>pattern.test(phrase))) continue;
    const first=phrase.replace(/^(?:je|j|nous) /,'');
    const named=name && phrase.startsWith(name+' ');
    const emote=/^\s*[*_]/.test(raw);
    if (!emote && /^(?:j arrive|je reviens|je retourne|je rentre)$/.test(phrase)) continue;
    const action=named ? phrase.slice(name.length+1) : first!==phrase ? first :
      phrase.startsWith('me voila de retour') ? phrase : emote ? phrase.replace(/^(?:il|elle|iel) /,'') : '';
    if (!action || /\b(?:arrive|entre|rentre|reviens|revient|suis|est|sommes) pas\b/.test(action)) continue;
    const mentioned=knownPlaces.filter(p=>(' '+action+' ').includes(p.label));
    if (mentioned.some(p=>p.key!==placeKey)) continue;
    const present=mentioned.length && /^(?:suis|est|sommes) (?:a|au|aux|dans|devant|sous|sur) /.test(action);
    if (present || arrival.test(action) || gesture.test(action)) return true;
  }
  return false;
}

module.exports={isPresence};
