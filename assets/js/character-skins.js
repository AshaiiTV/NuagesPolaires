/* Attribution visuelle de l’inventaire. Aucun choix n’est écrit dans la fiche. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./combat-effects'));
  else root.NPCharacterSkins = factory(root.NPCombatEffects);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (effects) {
  'use strict';

  const labels = {
    bastion: 'Bastion du givre',
    lame: 'Lame du couchant',
    piste: 'Piste des brumes',
    astre: 'Veille des astres'
  };
  const text = value => typeof value === 'string' ? value.trim() : '';
  const normalize = value => text(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[\s_’'\-]+/g, ' ');

  // La première donnée explicite prime, y compris « neutre » sur une fiche migrée.
  function variant(player) {
    const value = normalize(text(player?.sexe) || text(player?.sex) || text(player?.genre) || text(player?.gender));
    if (/^(?:f|fem|feminin|feminine|femme|fille|femelle|female|woman|girl)$/.test(value)) return 'f';
    if (/^(?:m|masc|masculin|homme|garcon|male|man|boy)$/.test(value)) return 'm';
    return 'n';
  }

  function classFamily(name) {
    if (/^(?:croisee?|claymore|sauvageon(?:ne)?|lourde?)$/.test(name)) return 'bastion';
    if (/^(?:duelliste|bretteur|bretteuse|lame d honneur)$/.test(name)) return 'lame';
    if (/^(?:rodeur|rodeuse|flecheur|flecheuse|traqueur|traqueuse)$/.test(name)) return 'piste';
    if (/^(?:elementaliste|evocateur|evocatrice|conjurateur|conjuratrice|arcaniste|mage|magicien|magicienne)$/.test(name)) return 'astre';
  }

  function itemFamily(name) {
    if (/\b(?:claymore|bouclier|pavois|hache|masse|marteau|cuirasse|plates|mailles|heaume|lourde?)\b/.test(name)) return 'bastion';
    if (/\b(?:arc|arbalete|dagues?|lance|carquois|capuche|traque|chasse|pisteur|rodeur)\b/.test(name)) return 'piste';
    if (/\b(?:orbe|grimoire|baton|baguette|chaine|poing americain|runes?|arcanes?|mage|sorcier|astrale?)\b/.test(name)) return 'astre';
    if (/\b(?:epee|rapiere|lame|sabre|fleuret|katana)\b/.test(name)) return 'lame';
  }

  function weaponFamily(item) {
    if (item?.broken || item?.disabled || item?.equipped === false || item?.active === false ||
        item?.enabled === false || (item?.durability != null && !(item.durability > 0))) return;
    return itemFamily(normalize(text(item) || text(item?.name) || text(item?.nom) || text(item?.id)));
  }

  function pick(player) {
    const armor = effects.armor(player?.equipment);
    // Pour un Serment inconnu, consulter l'arme portée, puis les pièces actives.
    const family = armor.pct === 20 ? 'bastion' :
      classFamily(normalize(text(player?.classe) || player?.class)) ||
      weaponFamily(player?.arme || player?.equipment?.weapon) ||
      armor.parts.map(part => itemFamily(normalize(part.name))).find(Boolean) || 'lame';
    const form = variant(player);
    return {family, variant:form, key:family+'-'+form, label:labels[family]};
  }

  return Object.freeze({variant, pick});
});
