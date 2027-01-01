/* Le MJ choisit les statuts à reprendre. Leur durée appartient au combat. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NPCombatStatus = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function available(fighter, player, definitions) {
    if (fighter?.type !== 'player' || fighter.isSummon || !fighter.pid ||
        player?.id !== fighter.pid || !Array.isArray(player.statuts) || !definitions ||
        (fighter.statuts != null && !Array.isArray(fighter.statuts))) return [];

    const seen = new Set((fighter.statuts || []).map(status => status?.id));
    const ids = [];
    for (const status of player.statuts) {
      const id = status?.id;
      if (typeof id !== 'string' || !id || seen.has(id) || !Object.hasOwn(definitions, id) ||
          typeof definitions[id]?.label !== 'string' || !definitions[id].label.trim()) continue;
      seen.add(id);
      ids.push(id);
    }
    return ids;
  }

  function escape(value) {
    return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function render(fighter, fi, player, definitions) {
    if (!Number.isSafeInteger(fi) || fi < 0) return '';
    const ids = available(fighter, player, definitions);
    if (!ids.length) return '';
    const options = ids.map(id =>
      '<option value="' + escape(id) + '">' + escape(definitions[id].label) + '</option>'
    ).join('');
    return '<div class="sim-import-status" role="group" aria-label="Reprendre un statut pour ce combat">' +
      '<label>Statut de la fiche<select id="sim-import-id-' + fi + '">' + options + '</select></label>' +
      '<label>Tours<input id="sim-import-turns-' + fi + '" type="number" inputmode="numeric" min="1" max="10" value="2" required></label>' +
      '<button type="button" onclick="cImportStatus(' + fi + ')">Ajouter au combat</button></div>';
  }

  function importStatus(fighter, player, id, turns, definitions) {
    const duration = typeof turns === 'string' && /^\d+$/.test(turns) ? Number(turns) : turns;
    if (!Number.isInteger(duration) || duration < 1 || duration > 10) return false;
    // Relire la fiche au clic. Un soin ou un ajout manuel peut précéder la confirmation.
    if (!available(fighter, player, definitions).includes(id)) return false;
    fighter.statuts = (fighter.statuts || []).concat({ id, tours: duration });
    return true;
  }

  return { render, importStatus };
});
