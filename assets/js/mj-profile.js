/* Le même profil est prévisualisé dans le formulaire et calculé côté serveur. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./serments'), require('./progression'));
  else root.NPMJProfile = factory(root.NPSerments, root.NPProgression);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (catalogue, progression) {
  'use strict';

  // These are cues for setting a scene, never facts about a player's past.
  const cues = {
    Duelliste: 'Un pas de trop, une seconde de retard. Chez le Duelliste, la distance et le rythme comptent autant que la force.',
    Bretteur: 'Le Bretteur joue sur les attentes. Un mouvement peut en annoncer un autre et laisser le premier en suspens.',
    Claymore: 'Le poids a son propre tempo. Les appuis et les traces au sol donnent la mesure de l’effort.',
    "Lame d'Honneur": 'Le duel crée un lien singulier entre deux adversaires, même au milieu de la foule.',
    Sauvageon: 'Ce Serment tient à l’instinct de survie. Le souffle, le terrain et l’espace disponible donnent du relief à la scène.',
    Croisé: 'La place tenue par le Croisé change ce qui reste à découvert et ce qui se trouve à l’abri.',
    Rôdeur: 'Aux marges du chemin, une porte entrebâillée ou un bruit couvert par la pluie peuvent faire toute la différence.',
    Traqueur: 'Les traces se lisent aussi dans les absences. Un silence ou une piste interrompue peuvent compter autant qu’une empreinte.',
    Flécheur: 'La patience et la vue portent loin. Les intervalles entre deux mouvements donnent sa mesure à la scène.',
    Elementaliste: 'Les éléments se répondent par contrastes. Quand la magie agit, le milieu peut en garder la trace.',
    Evocateur: 'La présence d’un compagnon invoqué peut se faire sentir par le poids, les sons et l’espace qu’il occupe.',
    Conjurateur: 'Le lien entre les êtres est au cœur de ce Serment. Une distance qui se creuse peut donner du poids à un geste d’entraide.',
    Arcaniste: 'La magie de l’Arcaniste évoque les fils invisibles qui tiennent les choses ensemble.',
  };

  function label(value, max = 80) {
    return typeof value === 'string' ? value.replace(/\s+/gu, ' ').trim().slice(0, max) : '';
  }
  function branchName(value) {
    return label(value).replace(/^Branche\s+[AB]\s*[—-]\s*/iu, '').trim();
  }
  function customCue(definition) {
    if (!definition) return '';
    const gains = [definition.pvN, definition.epN, definition.emN].map(Number);
    if (!gains.every(n => Number.isFinite(n) && n >= 0) || !Math.max(...gains)) return '';
    if (new Set(gains).size === 1) return 'La vitalité, l’énergie physique et la magie progressent au même rythme.';
    const labels = ['la vitalité', 'l’énergie physique', 'l’énergie magique'];
    const strongest = labels.filter((_, i) => gains[i] === Math.max(...gains));
    return 'Ce Serment développe surtout ' + strongest.join(' et ') + '.';
  }
  function awakening(player) {
    const award = player?.sermentEveille;
    if (!award || award.from !== player.classe || award.style !== player.branch || !(player.level >= 10) ||
        !label(award.name) || !Array.isArray(award.skills)) return null;
    return award;
  }
  // Keep the full progression on the server and on editable staff records.
  // The player's session and live read must agree even before a level-up.
  function earnedSheet(player) {
    if (!player?.sermentEveille) return player;
    const { sermentEveille, ...sheet } = player;
    const award = awakening(player);
    if (award) sheet.sermentEveille = { ...sermentEveille,
      skills: award.skills.filter(skill => [10, 13].includes(skill?.level) && skill.level <= player.level) };
    return sheet;
  }
  function build(player, custom = {}) {
    const serment = label(player.classe || player.class);
    const base = Object.hasOwn(catalogue.native, serment) ? catalogue.native[serment] : null;
    const override = custom && Object.hasOwn(custom, serment) ? custom[serment] : null;
    const definition = override && typeof override === 'object' ? override : base;
    const { level, xp, xpMax } = progression.normalizePlayer(player, definition);
    const branches = Array.isArray(definition?.branches) && definition.branches.length
      ? definition.branches : [definition?.bA, definition?.bB];
    const chosen = branchName(player.branch);
    const requested = chosen && chosen.toLowerCase() !== 'aucune';
    const matches = requested ? branches.filter(b => branchName(b?.nom).toLowerCase() === chosen.toLowerCase()) : [];
    const selected = matches.length === 1 ? matches[0] : null;
    const abilities = new Map();
    for (const step of selected ? catalogue.abilitiesAtLevel(selected, level) : []) {
      const name = label(step.nom, 64);
      if (!name) continue;
      const skill = { name, level: step.niv };
      // Seuls les effets calculés par le catalogue sont transmis au Veilleur.
      // Les descriptions libres et les notes du MJ restent dans le catalogue.
      if (step.values) {
        skill.cost = label(step.cout, 100);
        skill.effect = label(step.desc, 420);
      }
      abilities.set(name.toLowerCase(), skill);
    }
    const evolved = selected && awakening(player);
    if (evolved) {
      for (const step of evolved.skills) {
        const name = label(step?.name, 64);
        if (name && [10, 13].includes(step.level) && step.level <= level) {
          abilities.set(name.toLowerCase(), { name, level: step.level });
        }
      }
    }
    const focus = base ? cues[serment] : customCue(definition);
    return {
      serment: evolved ? label(evolved.name) : serment,
      rank: evolved ? 'Aguerri' : definition ? catalogue.rankLabel(serment, definition) : '',
      level, xp, xpMax, focus: focus || '',
      weaponDamage: definition?.dmg != null && Number.isFinite(Number(definition.dmg))
        ? catalogue.weaponDamage(definition, level) : null,
      branch: selected ? branchName(selected.nom) : '',
      branchUnknown: Boolean(requested && !selected), style: label(selected?.style, 50),
      abilities: [...abilities.values()].sort((a, b) => b.level - a.level).slice(0, 8),
    };
  }

  function progress(profile) {
    const { level, xp, xpMax } = profile;
    return 'Niveau ' + level + ' · ' + xp + ' / ' + xpMax + ' XP';
  }

  function training(profile) {
    const weapon = Number.isFinite(profile.weaponDamage) ? 'Arme du Serment · ' + profile.weaponDamage + ' dégâts. ' : '';
    if (profile.branchUnknown) return weapon + 'Branche à vérifier. Aucune capacité confirmée.';
    if (!profile.branch) return weapon + 'Aucune branche choisie.';
    const branch = [profile.branch, profile.style].filter(Boolean).join(' · ');
    if (!profile.abilities.length) return weapon + branch + ' · Aucune technique débloquée.';
    const skills = profile.abilities.map(skill => {
      if (!skill.effect) return skill.name + ' (niv. ' + skill.level + ')';
      const other = skill.name.toLowerCase() === profile.branch.toLowerCase() ? '' : skill.name;
      return [other, 'Effet au niveau ' + skill.level, skill.cost, skill.effect].filter(Boolean).join(' · ');
    });
    return weapon + branch + ' · ' + skills.join(' · ');
  }

  return { build, progress, training, awakening, earnedSheet };
});
