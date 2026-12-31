/* Portée du simulateur MJ. Seuls move et push modifient la position d'un combattant. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NPCombatRange = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const zones = ['A', 'B', 'C'];
  const validZone = zone => Number.isInteger(zone) && zone >= 0 && zone < zones.length;

  // Les anciennes sauvegardes commencent au contact dans la zone centrale.
  const position = fighter => validZone(fighter?.zone) ? fighter.zone : 1;
  const label = fighter => zones[position(fighter)];
  const distance = (a, b) => Math.abs(position(a) - position(b));

  function move(fighter, zone) {
    if (!fighter || fighter.pvCur <= 0 || !validZone(zone) || Math.abs(zone - position(fighter)) !== 1) return false;
    fighter.zone = zone;
    return true;
  }

  function push(attacker, target) {
    if (!attacker || !target || attacker === target) return false;
    const from = position(attacker), to = position(target);
    // Au contact, repousser vers la zone libre adjacente. Au centre, privilégier C.
    const direction = from === to ? (to === 2 ? -1 : 1) : Math.sign(to - from);
    return move(target, to + direction);
  }

  function canReach(attacker, target, entry) {
    if (!attacker || !target || attacker === target || !entry) return false;
    // Une ancienne attaque de zone sans emplacement conserve sa portée initiale.
    if (entry.aoe && entry.zone != null && entry.zone !== position(target)) return false;
    const gap = distance(attacker, target);
    if (entry.action === 'frappe' || entry.action === 'pugilat') return gap === 0;
    if (entry.action === 'tir') return gap > 0;
    if (entry.rangeType === 'cac') return gap === 0;
    if (entry.rangeType === 'distance') return gap > 0;
    return true;
  }

  function targets(fighters, fi, entry) {
    const attacker = fighters[fi];
    if (!attacker || attacker.pvCur <= 0 || !entry) return [];
    const result = [];
    function consider(ti) {
      const target = fighters[ti];
      if (!target || target.pvCur <= 0 || !canReach(attacker, target, entry)) return;
      // Une cible désignée peut aussi être un personnage adverse dans un duel.
      if (entry.aoe && !entry.aoeIncludesAllies && target.type === attacker.type) return;
      result.push({target, ti});
    }
    if (entry.aoe) {
      fighters.forEach((_, ti) => consider(ti));
    } else {
      // Certains anciens sélecteurs enregistraient l'index sous forme de chaîne.
      const ti = entry.target;
      if (Number.isInteger(ti)) consider(ti);
      else if (typeof ti === 'string' && /^\d+$/.test(ti)) consider(Number(ti));
    }
    return result;
  }

  return Object.freeze({position, label, distance, move, push, canReach, targets});
});
