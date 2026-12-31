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

  // Seules des formes et teintes prédéfinies passent au dessin, jamais du balisage de la fiche.
  function weaponKind(name) {
    if (/\b(?:claymore|espadon|epee a deux mains)\b/.test(name)) return 'claymore';
    if (/\b(?:rapier|rapiere|fleuret|epee fine)\b/.test(name)) return 'rapier';
    if (/\b(?:lightblade|epee claire|lame claire)\b/.test(name)) return 'lightblade';
    if (/\b(?:sword|epee|lame|sabre|katana)\b/.test(name)) return 'sword';
    if (/\b(?:axe|haches?|hachette)\b/.test(name)) return 'axe';
    if (/\b(?:shield|bouclier|pavois|ecu)\b/.test(name)) return 'shield';
    if (/\b(?:dagger|dagues?|poignard|couteau)\b/.test(name)) return 'dagger';
    if (/\b(?:spear|lance|pique|hallebarde|javelot)\b/.test(name)) return 'spear';
    if (/\b(?:crossbow|arbalete)\b/.test(name)) return 'crossbow';
    if (/\b(?:bow|arc)\b/.test(name)) return 'bow';
    if (/\b(?:gauntlet|gantelets?|poings?|cestes?)\b/.test(name)) return 'gauntlet';
    if (/\b(?:staff|baton|sceptre|baguette)\b/.test(name)) return 'staff';
    if (/\b(?:chain|chaines?|fouet|fleau)\b/.test(name)) return 'chain';
    if (/\b(?:orb|orbe|sphere|globe)\b/.test(name)) return 'orb';
    if (/\b(?:hammer|masse|marteau|maillet)\b/.test(name)) return 'hammer';
    if (/\b(?:focus|grimoire|talisman)\b/.test(name)) return 'focus';
  }

  function armorKind(name) {
    if (/\b(?:leather|cuir|peau|daim|fourrure)\b/.test(name)) return 'leather';
    if (/\b(?:cloth|tissu|etoffe|laine|soie|lin|toile|velours)\b/.test(name)) return 'cloth';
    if (/\b(?:plates?|mailles?|fer|acier|steel|iron|metal|bronze|mithril|cuivre|or|argent)\b/.test(name)) return 'plate';
    if (/\b(?:capuche|coiffe|robe|tunique|cape|manteau|turban|bonnet|bandeau|pantalon)\b/.test(name)) return 'cloth';
    if (/\b(?:bottes?|bottines?|souliers?|chaussures?|sandales?)\b/.test(name)) return 'leather';
  }

  function toneOf(name) {
    if (/\b(?:frost|givree?s?|glacee?s?|glaciale?s?|gel|gelee?s?|bleue?s?|blue|azur|saphir|cyan)\b/.test(name)) return 'frost';
    if (/\b(?:gold|or|doree?s?|jaunes?|soleil|ambre)\b/.test(name)) return 'gold';
    if (/\b(?:bronze|cuivre|airain|orange)\b/.test(name)) return 'bronze';
    if (/\b(?:crimson|red|rouges?|sang|rubis|ecarlates?|pourpre|feu|braises?|flammes?)\b/.test(name)) return 'crimson';
    if (/\b(?:pine|green|pin|verte?s?|emeraude|mousse|forets?|sylvestres?)\b/.test(name)) return 'pine';
    if (/\b(?:arcanes?|purple|violettes?|violets?|mauve|amethyste|astrale?s?|runiques?|runes?)\b/.test(name)) return 'arcane';
    if (/\b(?:shadow|black|noire?s?|ombres?|nuit|obsidienne|tenebres|sombres?)\b/.test(name)) return 'shadow';
    if (/\b(?:ivory|white|ivoire|blancs?|blanches?|neiges?|os|perles?)\b/.test(name)) return 'ivory';
    if (/\b(?:steel|iron|silver|acier|fer|argent|metal|grise?s?)\b/.test(name)) return 'steel';
    if (/\b(?:leather|brown|cuir|brune?s?|marron|daim|bois)\b/.test(name)) return 'leather';
  }

  const defaultTones = {
    leather:'leather', cloth:'shadow', bow:'leather', crossbow:'leather',
    staff:'arcane', orb:'arcane', focus:'arcane', gauntlet:'gold', lightblade:'ivory'
  };
  function describe(item, name, isWeapon) {
    const type = normalize(text(item?.kind) || item?.type);
    const material = normalize(text(item?.material) || text(item?.matiere) || item?.['matière']);
    const color = normalize(text(item?.tone) || text(item?.color) || item?.couleur);
    const label = normalize(name);
    const kind = isWeapon ? weaponKind(type) || weaponKind(label) || 'focus' :
      armorKind(type) || armorKind(material) || armorKind(label) || 'plate';
    const tone = toneOf(color) || toneOf(label) || toneOf(material) || defaultTones[kind] || 'steel';
    return {name,kind,tone};
  }

  function equippedWeapon(player, fallback) {
    // Un emplacement explicitement vide ou cassé bloque le retour de l'arme du Serment.
    const eq = player?.equipment;
    const actual = player?.arme;
    let item = fallback;
    if (eq && Object.hasOwn(eq,'weapon')) item = eq.weapon;
    else if (text(actual) || (actual && typeof actual === 'object')) item = actual;
    const name = effects.activeName(item);
    return name ? describe(item,name,true) : null;
  }

  const weaponFamilies = {
    sword:'lame', rapier:'lame', lightblade:'lame',
    claymore:'bastion', shield:'bastion', axe:'bastion', hammer:'bastion',
    dagger:'piste', spear:'piste', bow:'piste', crossbow:'piste',
    gauntlet:'astre', staff:'astre', chain:'astre', orb:'astre'
  };
  function armorFamily(name) {
    if (/\b(?:cuirasse|plates|mailles|heaume|lourde?)\b/.test(name)) return 'bastion';
    if (/\b(?:carquois|capuche|traque|chasse|pisteur|rodeur)\b/.test(name)) return 'piste';
    if (/\b(?:grimoire|runes?|arcanes?|mage|sorcier|astrale?)\b/.test(name)) return 'astre';
  }

  function outfit(player, fallback) {
    const armor = effects.armor(player?.equipment);
    const weapon = equippedWeapon(player,fallback);
    // La tenue du Serment reste en place sous chaque pièce, même en armure complète.
    const family = classFamily(normalize(text(player?.classe) || player?.class)) ||
      weaponFamilies[weapon?.kind] || armorFamily(normalize(weapon?.name)) ||
      armor.parts.map(part => armorFamily(normalize(part.name))).find(Boolean) || 'lame';
    const form = variant(player);
    const skin = {family, variant:form, key:family+'-'+form, label:labels[family]};
    const result = {skin,helmet:null,chest:null,legs:null,weapon};
    for (const {slot,name} of armor.parts) result[slot] = describe(player.equipment[slot],name,false);
    return result;
  }

  function pick(player, fallback) {
    return outfit(player,fallback).skin;
  }

  return Object.freeze({variant, pick, outfit});
});
