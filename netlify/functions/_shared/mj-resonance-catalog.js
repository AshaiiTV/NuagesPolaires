'use strict';

// Les repères et les critères de choix restent dans le panel. Seuls l'arme
// et les deux acquis de la voie reconnue sont destinés à la fiche.
const TRAITS = [
  'Courage', 'Instinct', 'Maîtrise', 'Altruisme', 'Ambition',
  'Honneur', 'Ingéniosité', 'Détermination', 'Individualisme', 'Loyauté'
];

const families = Object.create(null);
const catalogue = Object.create(null);

function family(from, a, b) {
  const styles = { A: a, B: b };
  const paths = [];
  families[from] = { styles, paths };
  return (name, weapon, traits, signal, cue, first, second) => {
    paths.push({ name, traits: traits.split(' '), signal, cue });
    const skills = [first, second].map(([name, description], i) => ({ name, description, level: i ? 13 : 10 }));
    catalogue[name] = { from, weapon, skills };
  };
}

const duelliste = family('Duelliste',
  'Prend l’initiative et impose la distance du duel.',
  'Enchaîne deux gestes et exploite une défense déjà sollicitée.');
duelliste('Bretteur', 'Épée fine du serment', 'Ingéniosité Maîtrise Instinct',
  'Retourne une situation par une feinte ou une lecture des appuis.',
  'Un second reflet court sur le fil de la lame.',
  ['Feinte de Fer', 'Une défense coûte davantage d’EP. Sans défense, la frappe gagne en puissance.'],
  ['Pas Rompu', 'Une fois par tour, riposter après une esquive et se replacer à courte distance.']);
duelliste('Claymore', 'Claymore du serment', 'Courage Détermination Ambition',
  'Tient une position en infériorité ou s’engage de tout son poids pour ouvrir une brèche.',
  'Une vibration grave parcourt la garde de l’épée.',
  ['Posture Haute', 'Préparer une frappe lourde qui épuise les adversaires qui la bloquent.'],
  ['Fendre la Ligne', 'Traverser un blocage et retourner une partie de la protection contre la cible.']);
duelliste("Lame d'Honneur", 'Épée claire du serment', 'Honneur Loyauté Détermination',
  'Tient parole malgré un coût réel et une occasion de se dédire.',
  'Un mince trait blanc apparaît sur la garde de l’épée.',
  ['Duel Juré', 'Désigner un adversaire. Les dégâts augmentent contre lui et diminuent contre les autres jusqu’à la fin du duel.'],
  ['Sentence du Duel', 'Frapper la cible jurée et préparer la récupération d’EP à l’issue du duel.']);

const sauvageon = family('Sauvageon',
  'S’impose au contact face à plusieurs menaces.',
  'Risque de se désarmer pour atteindre une cible éloignée.');
sauvageon('Berserker', 'Hache écarlate du serment', 'Détermination Instinct Courage',
  'Continue malgré une blessure et accepte de s’exposer pour tenir.',
  'Un reflet rouge vif monte du manche de la hache.',
  ['Rage Sanglante', 'Les blessures reçues renforcent temporairement les attaques suivantes.'],
  ['Dernier Souffle', 'Sacrifier des PV pour renforcer une frappe en conservant au moins un PV.']);
sauvageon('Ravageur', 'Hache de fracture du serment', 'Ambition Courage Ingéniosité',
  'Exploite la force et le terrain pour détruire un obstacle ou une position.',
  'De fines veines minérales luisent sur le fer de la hache.',
  ['Fracture', 'Fragiliser le sol ou un obstacle destructible.'],
  ['Effondrement', 'Faire céder une fracture existante selon le terrain et l’arbitrage du MJ.']);
sauvageon('Meneur de Meute', 'Hache de ralliement du serment', 'Loyauté Altruisme Courage',
  'Organise les secours et la retraite, partage ses ressources et ne laisse personne en arrière.',
  'Un écho de voix graves résonne dans le manche de la hache.',
  ['Cri de Ralliement', 'Faciliter le déplacement des alliés vers un point de rassemblement.'],
  ['Dernier de la Meute', 'Couvrir la retraite en menaçant les adversaires lancés à la poursuite du groupe.']);

const croise = family('Croisé',
  'Répond aux assauts en avançant bouclier en tête.',
  'Attire les menaces sur soi pour protéger les autres.');
croise('Bastion', 'Pavois du serment', 'Détermination Maîtrise Courage',
  'Tient une position pour préserver ce qui se trouve derrière.',
  'Une plaque de lumière s’étend au pied du bouclier.',
  ['Ancrage', 'Renoncer aux déplacements pour renforcer sa résistance.'],
  ['Mur Vivant', 'Protéger les alliés derrière le bouclier contre les attaques frontales.']);
croise('Justicier', 'Bouclier du jugement du serment', 'Honneur Détermination Courage',
  'Intervient contre un abus et poursuit le responsable d’une agression.',
  'Des lettres pâles affleurent à la surface du bouclier.',
  ['Témoignage', 'Marquer un adversaire surpris en train de blesser un allié.'],
  ['Contrecoup', 'Riposter si cet adversaire s’en prend à nouveau à un allié protégé.']);
croise('Égide', 'Bouclier de veille du serment', 'Altruisme Loyauté Instinct',
  'Escorte une personne vulnérable et accepte de prendre des coups à sa place.',
  'Un filament de lumière se détache du bord du bouclier.',
  ['Protection Liée', 'Absorber une partie des dégâts d’un allié proche désigné.'],
  ['Relève', 'Avec son accord, échanger sa place avec cet allié pour intercepter une attaque ciblée.']);

const rodeur = family('Rôdeur',
  'Presse la cible au contact par une succession rapide de coups.',
  'Lance et rappelle la dague à distance, hors de portée adverse.');
rodeur('Ombre', 'Dague voilée du serment', 'Maîtrise Individualisme Instinct',
  'Observe, utilise les angles morts et évite les combats superflus.',
  'L’ombre de la dague suit son mouvement avec un léger retard.',
  ['Effacement', 'Dissimuler sa présence après avoir rompu le contact visuel.'],
  ['Surgissement', 'Sortir de sa cache pour rejoindre une cible à revers.']);
rodeur('Danse-Lame', 'Dague courbe du serment', 'Instinct Courage Ambition',
  'Traverse la mêlée et rebondit de cible en cible.',
  'Le tranchant de la dague laisse une brève traînée rouge dans l’air.',
  ['Pas Croisé', 'Rejoindre un autre adversaire proche à coût réduit après une attaque.'],
  ['Ronde Écarlate', 'Enchaîner des frappes contre des adversaires différents.']);
rodeur('Saboteur', 'Dague dentelée du serment', 'Ingéniosité Maîtrise Détermination',
  'Neutralise les moyens d’action de l’adversaire en exploitant une faiblesse matérielle.',
  'De minces traits cuivrés se dessinent sur le dos de la dague.',
  ['Point Faible', 'Repérer une faiblesse exploitable dans une protection ou un mécanisme.'],
  ['Grain de Sable', 'Perturber temporairement un équipement ordinaire ou un dispositif accessible.']);

const traqueur = family('Traqueur',
  'Épuise sa proie au fil de l’affrontement.',
  'Impose une distance et repousse les adversaires trop proches.');
traqueur('Sentinelle', 'Lance de guet du serment', 'Loyauté Maîtrise Détermination',
  'Surveille les accès, anticipe les dangers et organise la garde.',
  'Une lueur immobile flotte à la pointe de la lance.',
  ['Ligne d’Arrêt', 'Préparer l’interception de la première menace franchissant une limite annoncée.'],
  ['Vigilance', 'Préparer une réaction pour protéger un allié dans la zone surveillée.']);
traqueur('Harponneur', 'Harpon du serment', 'Instinct Maîtrise Courage',
  'Cherche à retenir ou à ramener une cible vivante.',
  'Une boucle de lumière s’enroule autour de la hampe.',
  ['Harpon Lié', 'Entraver les déplacements d’une cible touchée au moyen d’un lien.'],
  ['Traction', 'Attirer la cible ou se rapprocher d’elle si son poids l’impose.']);
traqueur('Limier', 'Lance de piste du serment', 'Ingéniosité Détermination Individualisme',
  'Suit les indices et déchiffre les habitudes d’une créature malgré les obstacles.',
  'Un dessin d’empreintes minuscules apparaît sur la hampe.',
  ['Empreinte', 'Marquer une créature rencontrée afin de reconnaître ses traces récentes.'],
  ['Chasse Patiente', 'Exploiter une habitude avérée de la cible après l’avoir observée.']);

const flecheur = family('Flécheur',
  'Couvre une zone avec une volée de flèches.',
  'Investit du temps pour ajuster un seul tir.');
flecheur('Franc-Tireur', 'Arc long du serment', 'Maîtrise Détermination Individualisme',
  'Attend une ouverture précise ou renonce à un tir dangereux pour autrui.',
  'Le frémissement de la corde s’arrête un instant.',
  ['Visée Absolue', 'Préparer un tir déclenché par une action précise de la cible.'],
  ['Flèche Perforante', 'Concentrer un tir pour traverser en partie une protection physique.']);
flecheur('Archer de Guerre', 'Arc de guerre du serment', 'Ambition Ingéniosité Maîtrise',
  'Coordonne les offensives et influence les mouvements d’une formation adverse.',
  'Plusieurs ombres se croisent sous la corde de l’arc.',
  ['Tir de Suppression', 'Rendre la traversée d’une zone plus dangereuse et coûteuse.'],
  ['Pluie de Fer', 'Préparer une volée différée dont la zone est visible à l’avance.']);
flecheur('Éclaireur', 'Arc de veille du serment', 'Loyauté Altruisme Ingéniosité',
  'Ouvre des itinéraires et avertit le groupe pour assurer sa sécurité.',
  'Une petite étincelle blanche s’attarde à la pointe de l’arc.',
  ['Flèche Balise', 'Marquer un emplacement visible qui sert de repère au groupe.'],
  ['Passage Sûr', 'Couvrir le déplacement d’un allié vers une position repérée.']);

const elementaliste = family('Elementaliste',
  'Alterne chaleur et froid pour accroître les dégâts ou fragiliser les défenses.',
  'Utilise foudre et eau pour redistribuer l’effort physique.');
elementaliste('Catalyseur', 'Poing serti de cristaux du serment', 'Ingéniosité Maîtrise Détermination',
  'Expérimente avec les réactions élémentaires et apprend de ses erreurs.',
  'Les gemmes du poing se renvoient un éclat bref.',
  ['Catalyse', 'Conserver brièvement une combinaison élémentaire déjà prête.'],
  ['Réaction en Chaîne', 'Propager une partie de la combinaison à une seconde cible proche.']);
elementaliste('Incarné', 'Gantelet vivant du serment', 'Instinct Ambition Courage',
  'S’expose aux éléments et explore les limites physiques de son pouvoir.',
  'Une lueur glisse des gemmes jusqu’aux jointures du gantelet.',
  ['Incarnation', 'Transformer temporairement une partie de son corps selon l’élément dominant.'],
  ['Surcharge', 'Libérer l’énergie accumulée au prix d’une période de vulnérabilité.']);
elementaliste('Harmoniste', 'Gantelet accordé du serment', 'Maîtrise Altruisme Loyauté',
  'Apaise les conflits et met sa maîtrise des éléments au service du groupe.',
  'Les gemmes battent un même rythme lumineux.',
  ['Résonance', 'Transmettre une propriété temporaire de son élément à un allié consentant.'],
  ['Équilibre Partagé', 'Renoncer à une part de la puissance offensive d’une combinaison au bénéfice du groupe.']);

const evocateur = family('Evocateur',
  'Confie au compagnon une mission de rempart ou d’interposition.',
  'Privilégie le tir à distance et les lignes de vue du compagnon.');
evocateur('Gardien du Pacte', 'Bâton du pacte du serment', 'Loyauté Altruisme Courage',
  'Veille à la survie du compagnon et refuse de le sacrifier inutilement.',
  'Les anneaux du bâton se resserrent en une coquille.',
  ['Pacte Protecteur', 'Absorber une partie des dégâts destinés à son invocation.'],
  ['Renforcement du Lien', 'Dépenser de l’EM pour réparer son compagnon encore vivant.']);
evocateur('Symbiote', 'Bâton de communion du serment', 'Instinct Maîtrise Détermination',
  'Imite les gestes du compagnon et recherche son point de vue.',
  'Le bâton vibre au rythme d’une seconde respiration.',
  ['Fusion Partielle', 'Emprunter une propriété physique de son invocation.'],
  ['Communion', 'Fusionner temporairement avec son invocation. Elle cesse alors d’agir séparément.']);
evocateur('Maître des Familiers', 'Bâton des échos du serment', 'Ingéniosité Ambition Loyauté',
  'Délègue des missions à son compagnon et coordonne ses gestes avec le groupe.',
  'Chaque tintement du bâton est suivi d’un écho plus aigu.',
  ['Ordre Combiné', 'Préparer une action conjointe avec l’invocation.'],
  ['Écho du Pacte', 'Créer un fragment pour une tâche simple en utilisant les actions du compagnon.']);

const conjurateur = family('Conjurateur',
  'Associe un geste offensif et une aide immédiate.',
  'Se consacre entièrement au soin et prend le temps de le préparer.');
conjurateur('Tisseur de Vie', 'Chaîne de vie du serment', 'Altruisme Maîtrise Détermination',
  'Soigne, rassure et accompagne les blessés pour préserver chaque vie.',
  'Deux maillons de la chaîne se mettent à luire ensemble.',
  ['Lien Vital', 'Lier deux alliés consentants pour partager une partie des soins.'],
  ['Suture', 'Stabiliser un allié inconscient dans les conditions fixées par le MJ.']);
conjurateur('Expiateur', 'Chaîne d’offrande du serment', 'Honneur Courage Altruisme',
  'Assume une faute ou accepte une souffrance personnelle pour soulager un autre.',
  'Une teinte vermeille gagne les premiers maillons de la chaîne.',
  ['Transfert de Douleur', 'Prendre sur soi une partie d’une blessure récente subie par un allié.'],
  ['Offrande', 'Sacrifier des PV pour renforcer un soin en conservant au moins un PV.']);
conjurateur('Délieur', 'Chaîne des entraves du serment', 'Ingéniosité Détermination Loyauté',
  'Libère des captifs, combat les contraintes injustes et recherche des remèdes.',
  'Un maillon de la chaîne s’entrouvre puis se referme.',
  ['Rupture', 'Réduire ou dissiper une entrave affectant un allié.'],
  ['Extraction', 'Contenir temporairement une altération compatible dans la chaîne, selon l’arbitrage du MJ.']);

const arcaniste = family('Arcaniste',
  'Délimite et transforme une zone entière.',
  'Concentre la magie sur une cible unique et précise.');
arcaniste('Astromancien', 'Orbe céleste du serment', 'Maîtrise Détermination Ingéniosité',
  'Étudie le ciel, planifie ses actions et observe les phénomènes mystérieux.',
  'Une constellation minuscule tourne dans l’orbe.',
  ['Constellation', 'Placer des points de lumière pour préparer ses sorts.'],
  ['Chute Stellaire', 'Consumer ces points pour déclencher une manifestation différée.']);
arcaniste('Déchireur', 'Orbe fendu du serment', 'Ambition Instinct Ingéniosité',
  'S’aventure dans les anomalies spatiales et expérimente avec les distances.',
  'Une fente de lumière traverse le reflet de l’orbe.',
  ['Fissure Spatiale', 'Ouvrir une brève fissure locale qui infléchit la trajectoire d’un sort.'],
  ['Traversée', 'Franchir une courte distance entre deux points visibles et accessibles.']);
arcaniste('Scelleur', 'Orbe des sceaux du serment', 'Maîtrise Altruisme Loyauté',
  'Renonce à la destruction pour contenir un phénomène dangereux.',
  'Un cercle sombre se referme à la surface de l’orbe.',
  ['Sceau Arcanique', 'Atténuer une manifestation magique compatible.'],
  ['Confinement', 'Enfermer temporairement une énergie instable dans une zone délimitée.']);

module.exports = { catalogue, families, TRAITS };
