'use strict';

const { words } = require('./mj-ai');
const { isSnowflake } = require('./mj-discord');
const { roleplayOnly } = require('./mj-narrator');

// Resolve names against *all* sheets before restricting the targets to the scene.
// Neither a Discord display name nor the closest spelling is an identity.
function participants(bindings, players) {
  const names = new Map(), sheets = new Map(), links = new Map(), accounts = new Map();
  for (const player of players) {
    if (!player?.id || typeof player.name !== 'string') continue;
    const full = words(player.name), first = full.split(' ')[0];
    if (!full) continue;
    const id = String(player.id), labels = new Set([full]);
    if (first.length >= 3) labels.add(first);
    sheets.set(id, sheets.has(id) ? null : labels);
    // An alias can make a given name ambiguous, but cannot select a target.
    const aliases = [...player.name.matchAll(/[«"(]([^»")]{2,50})[»")]/gu)].map(match => words(match[1]));
    for (const name of new Set([...labels, ...aliases])) {
      if (/^(?:je|j|tu|il|elle|iel|on|nous|vous|ils|elles|iels|moi|toi|lui|le|la|les|un|une)$/u.test(name)) continue;
      names.set(name, names.has(name) ? null : id);
    }
  }
  for (const link of bindings) {
    if (!link?.playerId) continue;
    if (accounts.has(link.discordId)) links.set(accounts.get(link.discordId), null);
    accounts.set(link.discordId, link.playerId);
    links.set(link.playerId, !links.has(link.playerId) && isSnowflake(link.discordId) ? link : null);
  }
  const targets = [];
  for (const [id, link] of links) {
    const labels = sheets.get(id);
    if (link && labels) targets.push({ link, labels: [...labels].filter(name => names.get(name) === id) });
  }
  return targets;
}

// Keep a barrier in place of speech, thoughts and code. Dropping those words
// altogether could join two unrelated fragments into a factual statement.
function* statements(text) {
  const narration = roleplayOnly(text)
    .replace(/^\s*>>>[\s\S]*/mu, '#')
    .replace(/```[\s\S]*?(?:```|$)|`[^`]*(?:`|$)|«[^»]*(?:»|$)|“[^”]*(?:”|$)|"[^"]*(?:"|$)|\([^)]*(?:\)|$)/gu, '#')
    .replace(/(?<!\p{L})['‘][\s\S]*?(?:['’](?!\p{L})|$)/gu, '#')
    .replace(/\[[^\]]*(?:\]|$)|~~[\s\S]*?(?:~~|$)|\|\|[\s\S]*?(?:\|\||$)/gu, '#')
    .replace(/[*_]+/gu, '')
    .replace(/\.{2,}/gu, '…')
    .replace(/^[ \t]*[-–—>].*$/gmu, '#')
    // A soft line break can separate a condition from its consequence.
    .replace(/[ \t\r]+$/gmu, '').replace(/(?<![.!?…#\n])\n+/gu, ' ');
  for (const line of narration.split('\n')) {
    if (/[.!?]\s*(?:dit|pense|crie|lance|répond|murmure|souffle|affirme|ajoute|s[’']exclame)-/iu.test(line)) continue;
    for (const part of line.split(/(?<=[.!?])\s+/u)) {
      if (/^\s*[-–—>]|[:：]/u.test(part)) break;
      const statement = part.trim().replace(/[.!]$/u, '');
      if (/^[\p{L}\p{M}\d '’\-]+$/u.test(statement)) yield words(statement);
    }
  }
}

// Deliberately closed vocabulary. A modifier, alternative, conditional or
// attribution outside this grammar leaves the sheet alone.
const states = [
  ['blesse', /^blessee?$/], ['empoisonne', /^empoisonnee?$/],
  ['brulure', /^brulee?$/], ['gel', /^gelee?$/],
  ['etourdi', /^etourdie?$/], ['entrave', /^entravee?$/],
  ['aveugle', /^aveuglee?$/], ['silence', /^reduite? au silence$/],
  ['peur', /^(?:terrifiee?|prise? de peur)$/], ['fragilise', /^fragilisee?$/],
  ['renforce', /^renforcee?$/], ['inspire', /^inspiree?$/]
];
const physical = new Set(['blesse', 'saignement', 'empoisonne', 'brulure', 'gel', 'etourdi', 'entrave', 'aveugle']);
const location = / (?:a la|a l|au|aux|du|de la|de l|des) (?:jambe|cuisse|mollet|genou|pied|cheville|bras|avant bras|poignet|main|doigt|epaule|tete|front|visage|joue|nez|oeil|œil|cou|torse|poitrine|ventre|flanc|dos|hanche)s?(?: droite?| gauche)?$/;

function consequence(predicate) {
  const state = /^(est|a ete|reste|n est plus) (.+)$/.exec(predicate);
  if (state) {
    const active = state[1] !== 'n est plus';
    const adjective = active ? state[2].replace(/^(?:desormais|legerement|gravement|grievement|profondement) /, '') : state[2];
    const id = states.find(([, pattern]) => pattern.test(adjective))?.[0];
    if (id) return { id, active };
  }
  if (/^(?:se blesse|s est blessee?|(?:a|subit|recoit) une blessure)$/.test(predicate)) return { id: 'blesse', active: true };
  if (/^(?:est (?:entierement |completement )?|a ete |a )guerie?(?: de (?:sa blessure|ses blessures))?$/.test(predicate)) return { id: 'blesse', active: false };
  if (/^(?:a|subit) une brulure$/.test(predicate)) return { id: 'brulure', active: true };
  if (/^(?:saigne(?: encore)?|se met a saigner|a un saignement)$/.test(predicate)) return { id: 'saignement', active: true };
  if (/^(?:ne saigne plus|cesse de saigner|a cesse de saigner)$/.test(predicate)) return { id: 'saignement', active: false };
  if (predicate === 'a peur' || predicate === 'n a plus peur') return { id: 'peur', active: predicate === 'a peur' };
  return null;
}

function namedEffect(sentence, name) {
  if (sentence.startsWith(name + ' ')) return consequence(sentence.slice(name.length + 1));
  if (sentence.endsWith(' ' + name) &&
      /^(?:la (?:lame|fleche|balle|griffe)|le (?:coup|trait|piege|projectile)) (?:blesse|a blesse)$/.test(sentence.slice(0, -name.length - 1))) {
    return { id: 'blesse', active: true };
  }
  const healed = /^la (?:blessure|plaie) (?:de |d )(.+) (?:est guerie|est refermee|s est refermee|se referme)$/.exec(sentence);
  if (healed?.[1] === name) return { id: 'blesse', active: false };
  const stopped = /^le saignement (?:de |d )(.+) (?:cesse|s arrete|s est arrete)$/.exec(sentence);
  if (stopped?.[1] === name) return { id: 'saignement', active: false };
  return null;
}

function selfEffect(sentence) {
  if (!/^(?:je |j )/.test(sentence)) return null;
  return consequence(sentence.replace(/^je me suis /, 's est ').replace(/^je me /, 'se ')
    .replace(/^je suis /, 'est ').replace(/^j ai /, 'a ').replace(/^je saigne\b/, 'saigne'));
}

function effects(text, targets, author) {
  if (!targets.length) return [];
  const last = new Map();
  for (const statement of statements(text)) {
    const sentence = statement.replace(location, '');
    for (const { labels, link } of targets) {
      const effect = (author && selfEffect(sentence)) || labels.map(name => namedEffect(sentence, name)).find(Boolean);
      if (!effect || (author && (!effect.active || !physical.has(effect.id)))) continue;
      if (sentence !== statement && !['blesse', 'saignement', 'brulure', 'gel'].includes(effect.id)) continue;
      const { playerId, bindingId } = link;
      const source = author ? { messageId: author.messageId } : { bindingId };
      last.set(playerId + ':' + effect.id, { playerId, ...source, ...effect });
    }
  }
  return [...last.values()];
}

function publishedEffects(text, bindings, players) {
  return effects(text, participants(bindings, players).filter(({ link }) => link.bindingId));
}

function playerEffects(messages, bindings, players) {
  const targets = participants(bindings, players);
  return messages.flatMap(message => {
    if (!message?.messageId) return [];
    const own = targets.filter(({ link }) => link.playerId === message.playerId && link.discordId === message.discordId);
    return effects(message.text, own, message);
  });
}

module.exports = { publishedEffects, playerEffects, participants };
