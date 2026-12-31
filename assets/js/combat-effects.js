/* Effets d'équipement et de proximité à réévaluer pour chaque impact. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./combat-range'));
  else root.NPCombatEffects = factory(root.NPCombatRange);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (range) {
  'use strict';

  const slots = [
    {slot:'helmet', label:'Casque', pct:5},
    {slot:'chest', label:'Plastron', pct:10},
    {slot:'legs', label:'Jambières', pct:5}
  ];
  const text = value => typeof value === 'string' ? value.trim() : '';
  const keyOf = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').toLowerCase();
  const empty = /^(?:aucune?(?: equipement)?|non renseignee?|sans (?:arme|armure|equipement)|vide|[-–—])$/;
  const positive = n => Number.isFinite(n) ? n > 0 : /^\d+$/.test(text(n)) && Number.isSafeInteger(Number(n)) && Number(n) > 0;

  function pieceName(piece) {
    if (typeof piece === 'string') return text(piece);
    if (!piece || typeof piece !== 'object' || Array.isArray(piece)) return '';
    if (piece.broken === true || piece.disabled === true || piece.active === false ||
        piece.enabled === false || piece.equipped === false ||
        (piece.durability != null && !positive(piece.durability))) return '';
    return text(piece.name) || text(piece.nom) || text(piece.id);
  }

  function activeName(item) {
    const name = pieceName(item);
    return empty.test(keyOf(name)) ? '' : name;
  }

  function armor(equipment) {
    const byName = new Map();
    for (const part of slots) {
      const name = activeName(equipment?.[part.slot]);
      if (!name) continue;
      const key = keyOf(name);
      // Une pièce répétée sur une ancienne fiche ne protège qu'une seule fois.
      if ((byName.get(key)?.pct || 0) < part.pct) byName.set(key, {...part, name});
    }
    const parts = Array.from(byName.values());
    return {pct:parts.reduce((sum, part) => sum + part.pct, 0), parts};
  }

  function active(fighter, id) {
    return Array.isArray(fighter.statuts) && fighter.statuts.some(
      st => st?.id === id && (st.tours == null || positive(st.tours))
    );
  }

  function profile(fighters, fi) {
    const fighter = Array.isArray(fighters) ? fighters[fi] : null;
    const worn = armor(fighter?.isSummon ? null : fighter?.equipment);
    const inspire = [], renforce = [];
    const alive = positive(fighter?.pvCur);
    if (alive && text(fighter.type)) {
      fighters.forEach((source, i) => {
        if (source?.type !== fighter.type || !positive(source.pvCur) || range.distance(fighter, source) !== 0) return;
        if (active(source, 'inspire')) inspire.push(i);
        if (active(source, 'renforce')) renforce.push(i);
      });
    }
    const fragilise = alive && active(fighter, 'fragilise');
    return {
      armor:worn, inspire, renforce, fragilise,
      attackPct:inspire.length ? 10 : 0,
      defensePct:worn.pct + (renforce.length ? 10 : 0) - (fragilise ? 10 : 0)
    };
  }

  function hit(fighters, fi, ti, damage) {
    const attack = profile(fighters, fi), defense = profile(fighters, ti);
    const pct = attack.attackPct - defense.defensePct;
    const base = positive(damage) ? Number(damage) : 0;
    // Un seul arrondi après la défense active. Une esquive reste à zéro.
    return {base, attack, defense, pct, damage:base > 0 ? Math.max(1, Math.round(base * (100 + pct) / 100)) : 0};
  }

  return Object.freeze({activeName, armor, profile, hit});
});
