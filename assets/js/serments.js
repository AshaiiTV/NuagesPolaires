/* Catalogue natif partagé par les fiches du compagnon et le panel MJ. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NPSerments = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var SD={
    "Duelliste":{arme:"Épée moyenne du serment",pvN:6,epN:6,emN:2,dmg:11,type:"Tranchant",
      lore:"Le Duelliste n'est pas appelé par la violence. Il est appelé par l'instant juste. Ce serment choisit les êtres capables de garder une ligne claire quand le combat devient confus, ceux qui savent que la victoire se joue parfois dans un demi-pas, une respiration retenue, un angle refusé. Son épée moyenne du serment ne cherche pas à impressionner : elle répond. Elle se place dans la main comme une décision ancienne, sobre, précise, presque familière. Le Duelliste est le combattant de la mesure et de l'exigence. Pas le plus brutal, pas le plus spectaculaire, mais celui qui transforme chaque mouvement en phrase nette. Face à lui, l'adversaire ne combat pas seulement une lame : il combat une lecture.",
      bA:{nom:"Branche A — L'Élan Tranchant",style:"Brutalité",
        descPhys:"De loin, le sol crisse sous une impulsion brusque. Le corps s'élance, bas, rapide, et la lame arrive avec lui — avant même que l'adversaire ait compris ce qui s'est passé. De près : aucun élan. La lame s'enfonce plein centre, et dans le même geste, le porteur pousse — bras, épaule, poids du corps. L'adversaire part en arrière, les pieds quittent le sol une fraction de seconde.",
        flavor:"Cette branche donne au Duelliste son autorité la plus simple : décider de la distance. De loin, il transforme l'espace en accélération. De près, il transforme l'impact en recul forcé. L'adversaire ne choisit plus vraiment où se tient le combat ; il découvre seulement où le Duelliste l'a déplacé.",
        progression:{"id":"elan","nom":"Élan Tranchant","emCost":6,"cost":"6 EM — 1 action","signature":"533-cln4ni"}},
      bB:{nom:"Branche B — Taille Double",style:"Fluidité",
        descPhys:"La lame trace une première ligne, puis revient sans pause dans l'autre sens. Deux mouvements qui n'en font qu'un — fluides, enchaînés, comme écrits d'avance.",
        flavor:"Taille Double n'est pas une pluie de coups. C'est une phrase en deux syllabes. La première oblige la défense à se révéler, la seconde punit l'espace qu'elle vient d'ouvrir. Le Duelliste ne frappe pas plus vite pour faire joli : il coupe le temps de réaction adverse en deux.",
        progression:{"id":"taille","nom":"Taille Double","emCost":5,"cost":"5 EM — 1 action","signature":"423-1apgmrf"}}},

    "Bretteur":{arme:"Épée fine du serment",pvN:5,epN:7,emN:3,dmg:12,type:"Tranchant",sermLevel:"seasoned",hidden:true,evolvesFrom:"Duelliste",
      lore:"Le Bretteur est ce que devient le Duelliste quand la maîtrise cesse d'être droite et devient insaisissable. Il ne cherche plus seulement l'ouverture : il la fabrique. Sa lame fine du serment vit dans les appuis, les feintes, les micro-reculs, les gestes qui ressemblent à des erreurs jusqu'à ce qu'il soit trop tard. Le Bretteur impose un rythme nerveux, presque insolent. Il provoque une défense, la déplace d'un souffle, puis frappe exactement là où l'adversaire vient de se trahir. On ne le tient jamais tout à fait. On croit l'avoir lu, et c'est souvent à cet instant précis qu'il a déjà changé de phrase.",
      bA:{nom:"Branche A — Feinte de Fer",style:"Précision",
        descPhys:"La lame part trop tôt, trop visible — presque volontairement. L'adversaire réagit, et c'est là que le vrai coup arrive, décalé d'un souffle, porté dans l'angle que la défense vient d'abandonner.",
        flavor:"Le Bretteur vend une erreur comme d'autres vendent une menace. Il donne à l'adversaire quelque chose à défendre, puis retire le sens du geste au dernier moment. La cible ne tombe pas dans un piège grossier ; elle tombe dans sa propre bonne réaction.",
        progression:{"id":"feinte","nom":"Feinte de Fer","emCost":6,"cost":"6 EM — 1 action","signature":"523-av34sm"}},
      bB:{nom:"Branche B — Pas Rompu",style:"Fluidité",
        descPhys:"Le Bretteur pivote au dernier instant. Le corps se décale, la lame accompagne le mouvement, et l'attaque adverse glisse dans le vide pendant qu'une ligne nette apparaît en retour.",
        flavor:"Pas Rompu n'est pas une fuite. C'est une disparition minuscule. Le Bretteur laisse l'attaque passer à l'endroit où il était, puis revient dans l'angle mort avec la cruauté tranquille de quelqu'un qui avait prévu le coup avant son départ.",
        progression:{"id":"pas","nom":"Pas Rompu","emCost":5,"cost":"5 EM — réaction","signature":"569-1yso40c"}}},

    "Claymore":{arme:"Claymore du serment",pvN:7,epN:4,emN:2,dmg:16,type:"Tranchant lourd",sermLevel:"seasoned",hidden:true,evolvesFrom:"Duelliste",
      lore:"Le Claymore naît quand un Duelliste renonce à la finesse comme unique réponse et choisit le poids. Ce serment ne récompense pas la vitesse : il récompense l'engagement total. Sa grande lame du serment impose une question simple à chaque adversaire : es-tu vraiment prêt à recevoir ça ? Le porteur avance peu, mais chaque pas change la géographie du combat. Il lève la lame comme on lève une menace, accepte d'être lisible, et transforme cette lisibilité en terreur. Le Claymore ne surprend pas par l'angle. Il prévient, puis frappe quand même. Sa force est là : l'adversaire voit venir le coup et doute malgré tout de pouvoir l'arrêter.",
      bA:{nom:"Branche A — Posture Haute",style:"Pression lourde",
        descPhys:"Le porteur remonte l'espadon au-dessus de l'épaule. La garde paraît ouverte, presque provocante, mais la lame suspendue annonce un coup si lourd que l'adversaire doit décider avant même qu'il parte.",
        flavor:"Posture Haute fait de la préparation une arme. Le Claymore annonce le danger, garde la lame suspendue, et force l'adversaire à vivre une seconde entière sous la promesse de l'impact. Ce n'est pas discret. C'est pire : c'est inévitable.",
        progression:{"id":"posture","nom":"Posture Haute","emCost":6,"cost":"6 EM — 1 action","signature":"655-jl2kw1"}},
      bB:{nom:"Branche B — Fendre la Ligne",style:"Brise-ligne",
        descPhys:"L'espadon part en arc large, lent, plein. Ce n'est pas une coupe élégante : c'est une masse de métal qui traverse la garde, les appuis et la certitude de tenir bon.",
        flavor:"Fendre la Ligne n'est pas fait pour courir après les fuyards. C'est une réponse aux gardes, aux fronts, aux certitudes. Le Claymore frappe là où l'ennemi pensait tenir, jusqu'à ce que la position cesse d'être une protection et devienne un piège.",
        progression:{"id":"fendre","nom":"Fendre la Ligne","emCost":7,"cost":"7 EM — 1 action","signature":"1055-y0d5v7"}}},

    "Lame d'Honneur":{arme:"Épée claire du serment",pvN:7,epN:5,emN:3,dmg:10,type:"Tranchant",sermLevel:"seasoned",hidden:true,evolvesFrom:"Duelliste",
      lore:"La Lame d'Honneur ne protège pas le monde entier. Elle choisit une cible et transforme ce choix en serment. Là où d'autres combattants dispersent leur attention, elle resserre le champ de bataille jusqu'à ce qu'il ne reste qu'un duel, une faute à punir, une promesse à tenir. Sa lame claire ne brille pas pour faire joli : elle désigne. Une fois le duel juré, la Lame d'Honneur devient terrifiante contre l'adversaire choisi et presque volontairement médiocre contre le reste. Ce n'est pas une faiblesse accidentelle, c'est le prix de sa foi. Elle gagne en puissance parce qu'elle accepte de n'avoir qu'une obsession.",
      bA:{nom:"Branche A — Duel Juré",style:"Duel",
        descPhys:"La Lame d'Honneur pointe une cible. Le monde ne disparaît pas, mais tout semble se resserrer entre deux corps, deux souffles, deux volontés. Chaque pas hors de ce duel paraît plus lourd, presque moins légitime.",
        flavor:"Duel Juré ferme la porte. L'EM investi devient une mise à prix spirituelle : il ne revient pas simplement avec le temps, parce qu'il appartient désormais à la promesse. La Lame d'Honneur gagne le droit de frapper sa cible comme une sentence, mais tout ce qui n'est pas cette cible devient secondaire, presque indigne de sa lame.",
        progression:{"id":"duel","nom":"Duel Juré","emCost":5,"cost":"5 EM — 1 action — EM non régénérable","signature":"891-1336w9m"}},
      bB:{nom:"Branche B — Sentence du Duel",style:"Exécution",
        descPhys:"La lame claire ne cherche plus les ouvertures générales. Elle revient toujours vers la même présence, le même angle, la même faute. Chaque coup ressemble moins à une attaque qu'à une ligne de plus dans une condamnation.",
        flavor:"Sentence du Duel est la partie la plus froide du serment. Pas de panache inutile, pas de grande protection héroïque : seulement la même cible, encore, jusqu'à rupture. Chaque frappe rappelle que la Lame d'Honneur a choisi son ennemi et que ce choix doit aller au bout.",
        progression:{"id":"sentence","nom":"Sentence du Duel","emCost":4,"cost":"4 EM — 1 action — cible jurée uniquement","signature":"812-dbtl0g"}}},
    "Sauvageon":{arme:"Hache à deux mains du serment",pvN:5,epN:8,emN:1,dmg:14,type:"Tranchant",
      lore:"Le Sauvageon est le serment de ceux qui ont appris à vivre avant d'apprendre à se tenir droits. Il ne leur offre pas la brutalité : il la reconnaît déjà là, enfouie dans les épaules, dans la mâchoire, dans cette façon d'avancer quand tout conseille de reculer. Sa hache à deux mains du serment est une évidence primitive, lourde, presque insultante dans sa simplicité. Elle ne promet ni élégance ni pardon. Elle promet que quelque chose va céder. Le Sauvageon n'est pas seulement fort : il est habité par une survie ancienne, une rage utile, une endurance qui donne l'impression que le monde l'a cogné longtemps sans réussir à le coucher.",
      bA:{nom:"Branche A — Spirale Brisante",style:"AOE",
        descPhys:"La hache s'abat sur le sol avec tout le poids du porteur. Le sol se fissure sous l'impact. Une onde de choc se propage en cercle — quiconque se tient à portée sent le sol lui échapper sous les pieds.",
        flavor:"Spirale Brisante est une décision sans nuance. Le Sauvageon ne demande pas au champ de bataille de se ranger proprement : il frappe le point qui doit exploser et accepte que tout ce qui traîne trop près paie le prix. C'est violent, dangereux, parfois sale, mais jamais hésitant.",
        progression:{"id":"spirale","nom":"Spirale Brisante","emCost":5,"cost":"5 EM — 1 action","signature":"377-1lmiyc5"}},
      bB:{nom:"Branche B — Lancer Bestial",style:"Précision",
        descPhys:"Aucune préparation. Aucun calcul apparent. Le Sauvageon saisit sa hache, pivote, et la lâche avec une force brute qui n'a rien d'élégant — et pourtant elle file droit, implacable, comme si la violence elle-même avait décidé de l'endroit où elle devait atterrir.",
        flavor:"Lancer Bestial transforme la hache en verdict. Le Sauvageon abandonne volontairement son arme pour envoyer toute sa force en ligne droite. Le risque fait partie de la beauté du geste : pendant un instant, il n'a plus rien en main, mais l'adversaire, lui, doit vivre avec ce qui vient de le percuter.",
        progression:{"id":"hache","nom":"Lancer Bestial","emCost":8,"cost":"8 EM — 1 action","signature":"351-cc767j"}}},

    "Croisé":{arme:"Bouclier du serment",pvN:8,epN:3,emN:2,dmg:6,type:"Contondant",
      lore:"Le Croisé est un refus. Refus de reculer, refus de céder la place, refus de laisser le chaos décider seul de ce qui tombe. Ce serment ne cherche pas les âmes douces ; il cherche celles qui portent déjà un devoir trop lourd et qui continuent malgré tout. Son bouclier du serment n'est pas un accessoire défensif. C'est une frontière mobile, un morceau de mur arraché au monde et confié à deux bras. Le Croisé avance avec une gravité presque cérémonielle. Quand il se place, il dit sans parler : ici, ça ne passe plus. Ses victoires ne sont pas toujours rapides, mais elles ont la solidité des choses qu'on n'a pas réussi à faire plier.",
      bA:{nom:"Branche A — Bash Cinglant",style:"Offensif",
        descPhys:"Le bouclier s'illumine d'une lueur jaunâtre, brève et sourde. Puis il part en travers — un choc brut, sans élégance. À chaque impact, quelque chose se renforce dans le Croisé — une résistance qui monte, comme si le combat lui-même nourrissait sa capacité à encaisser.",
        flavor:"Bash Cinglant rappelle que le bouclier n'est pas un objet passif. Chaque impact est une déclaration : le Croisé ne se contente pas d'encaisser, il répond avec le poids même de sa défense. Plus il frappe, plus son corps semble comprendre qu'il doit rester debout.",
        progression:{"id":"bash","nom":"Bash Cinglant","emCost":6,"cost":"6 EM — 1 action (CAC uniquement)","signature":"427-b7yo6y"}},
      bB:{nom:"Branche B — Appel du Bouclier",style:"Aggro",
        descPhys:"Le bouclier s'illumine d'une lueur jaunâtre, intense, presque aveuglante. Le Croisé le frappe contre le sol avec fracas. Il se dresse, immobile, regard fixe — et quelque chose dans cette lumière et cette posture dit aux ennemis que c'est lui, et lui seul, qu'ils doivent abattre.",
        flavor:"Appel du Bouclier n'est pas un cri pour attirer l'attention. C'est une injonction. Le Croisé devient le problème central de la scène, la cible qu'on ne peut plus ignorer. Chaque ennemi qui mord à l'appel renforce le mur qu'il essaie d'abattre.",
        progression:{"id":"appel","nom":"Appel du Bouclier","emCost":6,"cost":"6 EM — 1 action","signature":"458-10wrggn"}}},

    "Rôdeur":{arme:"Dague du serment",pvN:2,epN:5,emN:3,dmg:8,type:"Tranchant",
      lore:"Le Rôdeur appartient aux bords du monde : couloirs mal éclairés, routes secondaires, ruines où l'on entend trop tard le pas qui approche. Ce serment choisit les êtres qui survivent par mouvement, par silence, par instinct. Sa dague du serment n'a rien d'une arme glorieuse. Elle est courte, nerveuse, personnelle, faite pour apparaître au moment exact où l'adversaire croyait encore contrôler la distance. Le Rôdeur ne domine pas le combat, il l'échappe. Il glisse hors des prises, revient dans les angles morts, transforme la fragilité en vitesse. Le danger chez lui n'est pas massif : il est soudain.",
      bA:{nom:"Branche A — Rafale de Lames",style:"Mêlée",
        descPhys:"La dague ne s'arrête pas. Premier coup, deuxième, troisième — enchaînés sans temps mort, sans respiration. La main du Rôdeur disparaît dans une succession de gestes trop rapides pour être lus séparément.",
        flavor:"Rafale de Lames ne cherche pas le coup parfait. Elle noie la défense sous des décisions trop rapprochées. Trois entailles, trois urgences, une seule respiration pour comprendre. Le Rôdeur gagne parce que la cible n'a pas le temps de répondre correctement à tout.",
        progression:{"id":"rafale","nom":"Rafale de Lames","emCost":6,"cost":"6 EM — 1 action","signature":"430-1uct0ob"}},
      bB:{nom:"Branche B — Lancer Lié",style:"Distance",
        descPhys:"La dague quitte la main, frappe, et revient — comme si un fil invisible la ramenait. Le Rôdeur n'attend pas. La lame est déjà de retour avant même que l'adversaire ait compris qu'elle était partie.",
        flavor:"Lancer Lié donne au Rôdeur une menace impossible à confisquer. La dague part, mord, revient. L'adversaire ne peut pas compter sur la perte de l'arme pour respirer : elle est déjà revenue, comme une mauvaise nouvelle qui connaît le chemin.",
        progression:{"id":"dague","nom":"Lancer Lié","emCost":5,"cost":"5 EM — 1 action","signature":"353-2rblzr"}}},

    "Traqueur":{arme:"Lance du serment",pvN:2,epN:7,emN:2,dmg:8,type:"Tranchant",
      lore:"Le Traqueur ne chasse pas pour courir. Il chasse pour réduire les options. Ce serment reconnaît les esprits qui savent attendre, lire les habitudes, rendre chaque fuite un peu plus coûteuse que la précédente. Sa lance du serment n'est pas seulement une arme d'allonge ; c'est un compas froid, une manière de garder l'adversaire à la distance exacte où il souffre le plus. Le Traqueur ne cherche pas forcément la mort rapide. Il préfère l'épuisement, la pression, le terrain qui se referme. Face à lui, on a d'abord l'impression d'avoir encore le choix. Puis l'on comprend que ces choix étaient déjà prévus.",
      bA:{nom:"Branche A — Lance Drainante",style:"Épuisement",
        descPhys:"La lance entre, ressort. Mais quelque chose reste — une douleur sourde, diffuse, qui court dans les membres. La cible bouge encore, mais chaque geste lui coûte un peu plus qu'avant.",
        flavor:"Lance Drainante est une blessure qui continue de parler après l'impact. La cible bouge encore, mais chaque geste devient plus lourd, chaque défense moins naturelle. Le Traqueur ne vole pas seulement de l'énergie : il vole la durée du combat.",
        progression:{"id":"lance","nom":"Lance Drainante","emCost":5,"cost":"5 EM — 1 action","signature":"336-1mt5wjk"}},
      bB:{nom:"Branche B — Tenue de Ligne",style:"Contrôle",
        descPhys:"De loin : la lance se tend, précise, contrôlée. Elle atteint sans que le porteur ait bougé d'un pas. De près : la lance s'enfonce avec toute la puissance du Traqueur derrière elle, puis pousse — un mouvement brusque, sec, qui recrée la distance de force.",
        flavor:"Tenue de Ligne est la grammaire du Traqueur : loin, il atteint ; près, il repousse. Il ne gagne pas parce qu'il bouge davantage, mais parce qu'il impose à l'autre la distance exacte où la lance a raison.",
        progression:{"id":"tenue","nom":"Tenue de Ligne","emCost":5,"cost":"5 EM — 1 action","signature":"472-qjf63w"}}},

    "Flécheur":{arme:"Arc du serment",pvN:3,epN:5,emN:4,dmg:10,type:"Tranchant",
      lore:"Le Flécheur est le serment de ceux qui savent attendre sans faiblir. Il ne récompense pas seulement la bonne vue ou la main stable ; il récompense la capacité à garder le monde entier immobile dans sa tête jusqu'à ce que la cible devienne évidente. Son arc du serment n'est pas une arme de panique. C'est une ligne tendue entre patience et conséquence. Le Flécheur paraît souvent distant, presque absent du tumulte, mais cette distance est une concentration. Il voit les trajectoires, les erreurs d'appui, les secondes où l'ennemi cesse de protéger son propre avenir. Quand il tire, ce n'est pas pour participer au combat. C'est pour le corriger.",
      bA:{nom:"Branche A — Salve Aveugle",style:"AOE",
        descPhys:"Plusieurs flèches partent en même temps, en arc large. Elles ne cherchent pas une cible précise — elles saturent l'espace. Quiconque se trouve dans la zone reçoit.",
        flavor:"Salve Aveugle est le moment où le Flécheur renonce à la perfection pour contrôler une zone entière. Ce n'est pas élégant, pas propre, pas toujours confortable pour les alliés. Mais pendant quelques secondes, le terrain cesse d'appartenir à ceux qui s'y trouvent.",
        progression:{"id":"salve","nom":"Salve Aveugle","emCost":6,"cost":"6 EM — 1 action","signature":"361-15irkn1"}},
      bB:{nom:"Branche B — Flèche de Jugement",style:"Concentration",
        descPhys:"Le Flécheur s'immobilise. Tout le reste disparaît — le mouvement, le bruit, les alliés. Il ne reste que la cible et la corde tendue à l'extrême. Plus il attend, plus la flèche porte loin et fort. Quand elle part, c'est une sentence.",
        flavor:"Flèche de Jugement transforme l'attente en poids. Chaque action conservée devient de la tension dans la corde, du silence dans le bras, de la certitude dans le tir. Quand la flèche part enfin, elle porte avec elle tout ce que le Flécheur a refusé de faire avant.",
        progression:{"id":"jugement","nom":"Flèche de Jugement","emCost":8,"cost":"8 EM — coûte toutes les actions restantes du tour","signature":"450-1myuudd"}}},

    "Elementaliste":{arme:"Poing américain du serment serti de gemmes",pvN:4,epN:4,emN:4,dmg:7,type:"Contondant",
      lore:"L'Élémentaliste est choisi par les âmes capables de porter deux catastrophes contraires sans se déchirer. Ce serment ne donne pas le feu, la glace, la foudre ou l'eau à quelqu'un qui veut seulement faire du bruit. Il répond à ceux qui savent alterner, contenir, relâcher, reprendre. Son poing américain serti de gemmes ressemble moins à une arme qu'à un verrou posé sur des forces trop anciennes pour être aimables. Chaque gemme retient une humeur du monde. Chaque frappe ouvre une serrure différente. L'Élémentaliste paraît souvent calme parce qu'il doit l'être : s'il cesse de tenir l'équilibre, ce ne sont plus ses poings qui parlent, mais les éléments qui commencent à le manger vivant.\n\nRÈGLE UNIVERSELLE — LE COMPTEUR ÉLÉMENTAIRE : Quelle que soit la branche choisie, l'Élémentaliste obéit à une loi fondamentale — les éléments exigent l'alternance. Chaque utilisation consécutive d'un même élément fait monter un compteur interne. À ±2, switcher vers l'élément opposé déclenche une combinaison élémentaire. Le compteur revient à 0. Un troisième coup consécutif sans switcher applique un malus de −25% aux dégâts (puis −50%, −75%...). Le corps de l'Élémentaliste trahit toujours son état : à ±2, le dernier élément utilisé commence à recouvrir son corps — flammes, givre, crépitements ou humidité — de plus en plus visible et incontrôlable.",
      bA:{nom:"Branche A — Feu & Glace",style:"Équilibre offensif",
        descPhys:"Le poing s'embrase ou se couvre de givre à l'impact. Si le porteur insiste sans alterner, les flammes deviennent incontrôlables sur son bras, ou le givre commence à remonter sur ses articulations. Ce n'est plus lui qui contrôle — c'est l'élément qui le gagne.",
        flavor:"Feu & Glace est une danse dangereuse entre morsure et fracture. Le feu donne l'assaut, cher, violent, impatient. La glace répond plus sobrement, mais elle prépare les os, les plaques, les défenses à céder au mauvais moment. GIVRE-BRÛLURE transforme le froid accumulé en brûlure brutale ; EMBRASEMENT laisse la cible fissurée, prête à payer plus cher le prochain impact.",
        progression:{"id":"feu","nom":"Poing Ardent (6 EM) / Poing Polaire (4 EM)","emCost":6,"cost":"6 EM Feu / 4 EM Glace — 1 action CAC","signature":"616-svc2s4"}},
      bB:{nom:"Branche B — Foudre & Eau",style:"Équilibre d'accumulation",
        descPhys:"Le poing crépite ou s'humidifie à l'impact. Si le porteur abuse de la foudre, les crépitements remontent sous sa peau. L'eau en excès commence à peser, à perler, à s'épaissir autour de lui.",
        flavor:"Foudre & Eau ne cherche pas seulement à blesser : cette branche dérègle le souffle du combat. La foudre réveille le porteur, relance ses muscles, lui rend de l'élan. L'eau alourdit l'adversaire, s'infiltre dans ses appuis, rend chaque mouvement moins naturel. ÉLECTROCUTION recharge le corps ; NOYADE ÉLECTRIQUE vide celui d'en face. Le duel devient une circulation volée.",
        progression:{"id":"foudre","nom":"Poing Foudre (4 EM) / Poing Aquatique (6 EM)","emCost":4,"cost":"4 EM Foudre / 6 EM Eau — 1 action CAC","signature":"586-1gh7apu"}}},

    "Evocateur":{arme:"Bâton du serment orné de runes et d'anneaux",pvN:2,epN:3,emN:6,dmg:4,type:"Contondant",
      lore:"L'Évocateur n'est jamais complètement seul, même au milieu d'une pièce vide. Ce serment choisit les porteurs capables d'entendre une présence derrière le silence et de lui donner assez de forme pour qu'elle agisse. Il ne s'agit pas de dominer une créature comme un outil. Il s'agit de maintenir un pacte instable : appeler, nourrir, guider, puis assumer ce qui répond. Son bâton orné de runes et d'anneaux tinte parfois sans contact, comme si quelque chose testait déjà la solidité du lien. L'Évocateur ne porte pas toute sa puissance dans ses bras. Il la tient autour de lui, au bord du visible, prête à entrer en scène dès qu'il accepte d'en payer le prix.\n\nRÈGLES DES INVOCATIONS : Chaque invocation ne peut être appelée qu'une seule fois par combat. Si elle tombe, elle ne peut pas être réinvoquée. Les invocations agissent après leur porteur à chaque tour. Elles obéissent aux ordres gratuitement (sans action). En l'absence d'ordre, elles agissent de façon autonome. Elles ne peuvent pas surcadencer (2 actions max). Chaque action coûte de l'EM au porteur. Si le porteur n'a plus assez d'EM, l'invocation disparaît. Elles possèdent leurs propres PV — à 0, elles disparaissent définitivement.",
      bA:{nom:"Branche A — La Tortue Bipède",style:"Tank",
        descPhys:"Elle émerge lentement, comme tirée d'un espace qui n'existe pas tout à fait. Sa carapace est dense, presque minérale, parcourue de lignes lumineuses qui pulsent au rythme de son porteur. Elle ne grogne pas. Elle se place. Et quand elle frappe, c'est avec la lenteur pesante de quelque chose qui n'a jamais eu besoin d'être rapide pour être dévastateur.",
        flavor:"La Tortue Bipède est une promesse de rempart. Elle ne brille pas par la vitesse, mais par cette certitude calme de se placer là où le danger arrive. En l'absence d'ordre, elle protège d'instinct son porteur. Elle frappe peu, mais chaque coup rappelle que même une défense peut avoir des poings.",
        progression:{"id":"tortue","nom":"Tortue Bipède","emCost":10,"cost":"10 EM invoc / 6 EM par action","signature":"393-75j458"}},
      bB:{nom:"Branche B — Le Crabe Canon",style:"Distance",
        descPhys:"Il apparaît en claquant ses pinces — deux masses d'énergie condensée qui crépitent à chaque chargement. Son corps translucide laisse voir les flux d'énergie qui circulent en lui. Quand il tire, le recul le fait reculer d'un pas. Il n'a pas d'yeux à proprement parler — juste deux points lumineux fixés en permanence sur ce que son porteur veut abattre.",
        flavor:"Le Crabe Canon est une batterie nerveuse posée sur pattes. Fragile, bruyant, presque ridicule jusqu'au premier tir. Il n'a aucune noblesse de duel, aucune solution au corps à corps : toute son existence est un angle, une ligne, un recul violent après l'impact. En l'absence d'ordre, il vise la menace la plus proche du porteur et transforme la distance en pression constante.",
        progression:{"id":"crabe","nom":"Crabe Canon","emCost":10,"cost":"10 EM invoc / 6 EM par action","signature":"378-pvfb7j"}}},

    "Conjurateur":{arme:"Chaîne du serment",pvN:2,epN:2,emN:7,dmg:6,type:"Contondant",
      lore:"Le Conjurateur est le serment des liens qui refusent de rompre. Il choisit les porteurs capables de sentir ce qui lâche chez les autres avant que la chute soit visible : une respiration trop courte, une posture qui tremble, une volonté qui se fend. Sa chaîne du serment est froide, lourde, presque brutale, mais elle ne sert pas seulement à frapper. Chaque maillon est un passage. La douleur peut y circuler, la force aussi, la vie parfois. Le Conjurateur combat rarement pour prendre la lumière. Il combat pour que les autres restent dans la scène assez longtemps pour gagner. Là où le champ de bataille disperse, il rattache. Là où les corps cèdent, il insiste.",
      bA:{nom:"Branche A — Frappe Déchaînée",style:"Offensif",
        descPhys:"La chaîne siffle dans l'air et frappe avec une précision froide. Au moment de l'impact, un fil de lumière s'échappe du point de contact — invisible à l'œil non averti — et rejoint l'allié désigné. Ce n'est pas de la magie spectaculaire. C'est un transfert silencieux, presque médical.",
        flavor:"Frappe Déchaînée transforme l'offensive en circulation vitale. La chaîne blesse devant elle et rend ailleurs ce qu'elle vient d'arracher. Le Conjurateur ne choisit pas entre aider et frapper : il lie les deux gestes dans le même mouvement, comme si chaque impact ouvrait une veine de secours.",
        progression:{"id":"chaine","nom":"Frappe Déchaînée","emCost":5,"cost":"5 EM — 1 action","signature":"358-1f2zytg"}},
      bB:{nom:"Branche B — Soin Enchaîné",style:"Soin",
        descPhys:"Le Conjurateur s'immobilise. La chaîne cesse de siffler — elle pend, tendue, comme si elle retenait quelque chose d'invisible. Plus il attend, plus la lumière qui court le long des maillons s'intensifie. Quand il relâche, ce n'est pas un geste — c'est une libération. La lumière quitte la chaîne d'un coup et rejoint sa cible comme une vague. Ce qui était brisé se referme.",
        flavor:"Soin Enchaîné est le refus pur de laisser quelqu'un tomber. Le Conjurateur cesse presque de combattre pour tenir un seul lien à deux mains. Plus il sacrifie de temps, plus la chaîne accumule de lumière, jusqu'à relâcher une vague de réparation massive. Ce n'est pas rapide. C'est obstiné.",
        progression:{"id":"soin","nom":"Soin Enchaîné","emCost":12,"cost":"12 EM — coûte toutes les actions restantes du tour","signature":"446-1wk2y27"}}},

    "Arcaniste":{arme:"Orbe du serment",pvN:1,epN:1,emN:8,dmg:4,type:"Contondant (coup de poing pour les non-magiques)",
      lore:"L'Arcaniste voit les coutures. Là où les autres perçoivent un mur, un corps, une trajectoire, lui devine les fils qui tiennent tout cela ensemble et les tensions qui pourraient les défaire. Ce serment ne donne pas une magie spectaculaire par accident : il confie à son porteur le droit terrible de toucher à la structure même des choses. Son orbe renferme une lueur captive, calme en apparence, mais dense comme une étoile tenue sous verre. L'Arcaniste semble souvent absent parce qu'une partie de lui écoute le monde craquer à bas bruit. Quand il agit, le geste peut être presque délicat. Le résultat, lui, ne l'est jamais. Chez lui, la destruction n'est pas une perte de contrôle : c'est une correction appliquée à la réalité.",
      bA:{nom:"Branche A — Domaine Étoilé",style:"AOE Indéfendable",
        descPhys:"L'orbe s'illumine d'un blanc froid. Autour du porteur, l'air se troue — de petites perles lumineuses apparaissent, suspendues, presque silencieuses. Elles ne bougent pas. Elles attendent. Puis elles explosent toutes en même temps, dans un souffle sec et aveuglant.",
        flavor:"Domaine Étoilé ne vise pas une personne : il condamne un espace. Les défenses classiques n'ont rien à attraper, rien à parer, rien à bloquer. Il reste seulement une question : sortir à temps ou subir l'effondrement lumineux. Alliés et ennemis y sont traités avec la même indifférence cosmique.",
        progression:{"id":"domaine","nom":"Domaine Étoilé","emCost":8,"cost":"8 EM — 1 action","signature":"476-14a4o6a"}},
      bB:{nom:"Branche B — Rayon Étoilé",style:"Précision Défendable",
        descPhys:"L'orbe monte lentement, comme appelé. Au-dessus du porteur, une étoile prend forme — grande, presque tranquille, d'un blanc qui brûle les yeux sans prévenir. L'orbe s'aligne. Il n'y a pas d'hésitation. Le rayon part d'un seul coup, droit, absolu, comme si la distance entre le porteur et sa cible n'avait jamais existé. Ce qui est touché ne l'oublie pas.",
        flavor:"Rayon Étoilé est l'inverse du domaine : une seule ligne, une seule cible, une seule erreur possible. La puissance est monstrueuse, mais lisible. La cible peut tout tenter pour survivre. L'Arcaniste accepte ce risque parce qu'un rayon qui passe n'a plus besoin d'explication.",
        progression:{"id":"rayon","nom":"Rayon Étoilé","emCost":10,"cost":"10 EM — 1 action","signature":"431-zrhf8z"}}}
  };

  // Les deux nombres d'une droite sont des montants finaux, niveau inclus.
  // Une seule évaluation, puis un seul arrondi par impact (jamais sur le cumul).
  function levelNumber(value) {
    const n=Math.trunc(Number(value));
    return Number.isSafeInteger(n) && n>0 ? n : 1;
  }
  function weaponDamage(definition, level) {
    return (Number(definition?.dmg) || 0) + levelNumber(level);
  }
  function linear(first, last, offset, span) {
    return first + Math.round((last - first) * offset / span);
  }

  // La pente des dégâts continue après l'éveil. Coûts, pourcentages et
  // avantages secondaires gardent leurs bornes, même à très haut niveau.
  const techniques = {
    elan: (d) => ({
      values: {ranged:d(8,28), melee:d(12,32)},
      text: v=>`À distance, rejoins la cible et inflige ${v.ranged} dégâts. Au corps à corps, inflige ${v.melee} dégâts et repousse la cible à distance. Se rapprocher coûte une action de déplacement.`
    }),
    taille: (d) => ({
      values: {damage:d(7,24), hits:2},
      text: v=>`Deux frappes de ${v.damage} dégâts sur la même cible, soit ${v.damage*v.hits} au total. Chaque frappe exige une défense distincte.`
    }),
    feinte: (d,s) => ({
      values:{damage:d(18,40), defenseExtraEp:s(2,5), undefendedBonus:s(4,10)},
      text:v=>`Frappe de ${v.damage} dégâts. La défense coûte ${v.defenseExtraEp} EP supplémentaires. Sans défense, la cible subit ${v.undefendedBonus} dégâts de plus.`
    }),
    pas: (d,s,n) => ({
      values:{damage:d(15,34)},
      text:v=>`Après une esquive contre une attaque ciblée, riposte pour ${v.damage} dégâts, une fois par tour.`+
        (n>=13?' Tu peux te replacer à distance courte.':'')+
        (n>=16?' Ta prochaine attaque contre cette cible coûte 1 EP de moins.':'')+
        (n>=20?' La cible perd une action de déplacement ce tour.':'')
    }),
    posture: (d,s,n) => ({
      values:{damage:d(30,52), epCost:10, blockEpDrain:s(12,20), noReposition:n>=16, defenseChipPct:n>=20?25:0},
      text:v=>`Jusqu’au prochain tour, ta Frappe Haute coûte ${v.epCost} EP et inflige ${v.damage} dégâts. Si la cible bloque, elle perd ${v.blockEpDrain} EP${v.noReposition?' et ne peut pas se déplacer au prochain tour':''}.`+
        (v.defenseChipPct?' Sur une défense réussie, elle subit tout de même 25 % des dégâts.':'')
    }),
    fendre: (d,s,n) => ({
      values:{damage:d(20,42), defenseExtraEp:3, guardBonusDmg:s(0,4), noReposition:n>=16, nextDefenseTax:n>=20?2:0},
      text:v=>`Frappe de ${v.damage} dégâts. Le coup traverse le blocage et ajoute le montant que le blocage aurait retiré. Si la cible a déjà défendu ce tour, sa défense coûte 3 EP de plus.`+
        (v.guardBonusDmg?` Contre une garde, une parade ou une protection, ajoute ${v.guardBonusDmg} dégâts.`:'')+
        (v.noReposition?' Une défense réussie ne permet aucun replacement gratuit.':'')+
        (v.nextDefenseTax?' Si elle défend, sa prochaine défense coûte 2 EP de plus jusqu’à la fin du tour suivant.':'')
    }),
    duel: (d,s,n) => ({
      values:{bonusPct:s(40,90), penaltyPct:s(60,90), refundEp:n>=20?null:s(6,16)},
      text:v=>`Désigne une cible jusqu’à sa mort, la fin du combat ou une rupture validée par le MJ. Aucun dégât immédiat. Les dégâts augmentent de ${v.bonusPct} % contre elle et diminuent de ${v.penaltyPct} % contre les autres. À sa mort, récupère ${v.refundEp===null?'tous les EP dépensés':`jusqu’à ${v.refundEp} EP dépensés`} pendant ce duel, sans dépasser ton maximum.`
    }),
    sentence: (d,s,n) => ({
      values:{damage:d(20,42), duelBonus:s(4,14), refundEp:s(1,4), defenseExtraEp:n>=16?2:0},
      text:v=>`Frappe de ${v.damage} dégâts, plus ${v.duelBonus} contre la cible jurée, soit ${v.damage+v.duelBonus} au total avant le modificateur du duel. Marque ${v.refundEp} EP dépensés comme récupérables à sa mort.`+
        (v.defenseExtraEp?' Sa défense coûte 2 EP de plus.':'')+
        (n>=20?' Si le coup la tue, la récupération est immédiate.':'')
    }),
    spirale: d=>({
      values:{damage:d(10,30)},
      text:v=>`Frappe le sol. Toutes les entités au corps à corps, alliées comme ennemies, subissent ${v.damage} dégâts contondants.`
    }),
    hache: d=>({
      values:{damage:d(20,48)},
      text:v=>`Lance la hache sur une cible à distance pour ${v.damage} dégâts. Réinvoque ensuite l’arme pour 1 EM et 1 action ou va la récupérer en 2 actions.`
    }),
    bash: (d,s)=>({
      values:{damage:d(7,23), selfPvMaxBonus:s(3,10)},
      text:v=>`Le bouclier inflige ${v.damage} dégâts au corps à corps. Chaque coup réussi augmente tes PV maximum de ${v.selfPvMaxBonus} jusqu’à la fin du combat.`
    }),
    appel: d=>({
      values:{perEnemyPvMax:d(5,20)},
      text:v=>`Provoque tous les ennemis à portée et gagne ${v.perEnemyPvMax} PV maximum par monstre provoqué. L’effet dure un tour sur les monstres intelligents et persiste sur les agressifs. Désactivation sans action.`
    }),
    rafale: d=>({
      values:{damage:d(3,17), hits:3},
      text:v=>`Trois frappes de ${v.damage} dégâts sur la même cible, soit ${v.hits*v.damage} au total. Chaque frappe exige une défense distincte.`
    }),
    dague: d=>({
      values:{damage:d(7,27)},
      text:v=>`Lance la dague à distance pour ${v.damage} dégâts, hors corps à corps uniquement. Elle revient automatiquement et sans coût.`
    }),
    lance: (d,s)=>({
      values:{damage:d(6,26), epDrain:s(8,20)},
      text:v=>`La cible subit ${v.damage} dégâts et perd simultanément ${v.epDrain} EP.`
    }),
    tenue: d=>({
      values:{ranged:d(6,26), melee:d(12,38)},
      text:v=>`À distance, frappe à portée de lance pour ${v.ranged} dégâts. Au corps à corps, inflige ${v.melee} dégâts et repousse la cible à distance. Se rapprocher coûte une action de déplacement.`
    }),
    salve: d=>({
      values:{damage:d(9,25)},
      text:v=>`Toutes les entités dans la zone visée à distance, alliées comme ennemies, subissent ${v.damage} dégâts.`
    }),
    jugement: d=>({
      values:{shots:[d(9,29),d(16,38),d(22,48)]},
      text:v=>`Selon qu’il reste 1, 2 ou 3 actions, la flèche inflige respectivement ${v.shots[0]}, ${v.shots[1]} ou ${v.shots[2]} dégâts. Interdit en surcadençage.`
    }),
    feu: (d,s)=>({
      values:{fire:d(10,27), ice:d(7,24), fireCost:6, iceCost:4, comboDamage:d(9,34), briseArmure:s(10,30)},
      text:v=>`Feu inflige ${v.fire} dégâts et brûle. Glace inflige ${v.ice} dégâts et gèle. Givre-brûlure ajoute ${v.comboDamage} dégâts de brûlure. Embrasement ajoute ${v.briseArmure} dégâts au prochain coup reçu par la cible.`
    }),
    foudre: (d,s)=>({
      values:{thunder:d(8,25), water:d(6,20), thunderCost:4, waterCost:6, comboSelfEpGain:s(10,30), comboEpDrain:s(5,15)},
      text:v=>`Foudre inflige ${v.thunder} dégâts. Eau inflige ${v.water} dégâts contondants. Électrocution te rend ${v.comboSelfEpGain} EP. Noyade électrique retire ${v.comboEpDrain} EP à la cible.`
    }),
    tortue: (d,s)=>({
      values:{pv:d(10,38), damage:d(6,17), emCost:s(10,4), actCost:s(6,3)},
      text:v=>`La tortue a ${v.pv} PV et 2 actions par tour. Elle s’interpose automatiquement et inflige ${v.damage} dégâts contondants par frappe au corps à corps.`
    }),
    crabe: (d,s)=>({
      values:{pv:d(6,26), damage:d(7,18), emCost:s(10,4), actCost:s(6,3)},
      text:v=>`Le crabe a ${v.pv} PV et 2 actions par tour. Chaque tir inflige ${v.damage} dégâts contondants à distance. Il ne peut pas frapper au corps à corps.`
    }),
    chaine: (d,s)=>({
      values:{damage:d(6,20), healAmt:s(4,10)},
      text:v=>`Frappe pour ${v.damage} dégâts et rends ${v.healAmt} PV à un allié de ton choix pendant le même tour, sans action supplémentaire.`
    }),
    soin: d=>({
      values:{heals:[d(12,36),d(20,50),d(30,70)]},
      text:v=>`Selon qu’il reste 1, 2 ou 3 actions, rends respectivement ${v.heals[0]}, ${v.heals[1]} ou ${v.heals[2]} PV à un allié. Interdit en surcadençage.`
    }),
    domaine: d=>({
      values:{damage:d(16,44)},
      text:v=>`Toutes les entités dans la zone, alliées comme ennemies, subissent ${v.damage} dégâts. Ni esquive, ni parade, ni blocage. Seul un déplacement hors de la zone avant l’explosion permet d’y échapper.`
    }),
    rayon: d=>({
      values:{damage:d(22,56)},
      text:v=>`Le rayon inflige ${v.damage} dégâts à une cible précise. Elle peut esquiver, parer ou bloquer normalement.`
    })
  };

  // Les formulaires MJ historiques ont parfois sauvegardé une copie du catalogue
  // complet en ne changeant qu'une arme. Reconnaître la série intacte par son
  // contenu (ordre des propriétés JSON indifférent), sans réécrire la base.
  function legacyKey(rows) {
    const source=JSON.stringify(rows.map(p=>[p.niv,p.nom,p.cout,p.desc]));
    let sum=0;
    for(let i=0;i<source.length;i++) sum=(Math.imul(sum,31)+source.charCodeAt(i))|0;
    return source.length+'-'+(sum>>>0).toString(36);
  }
  const byId=new Map(), legacy=new Map();
  for(const definition of Object.values(SD)){
    for(const branch of [definition.bA,definition.bB]){
      const {id,nom,emCost,cost,signature}=branch.progression;
      const range=definition.sermLevel==='seasoned'?[10,20]:[2,10];
      byId.set(id,{id,nom,emCost,cost,range});
      legacy.set(signature,id);
      branch.progression=id;
    }
  }

  function resolveBranch(branch){
    if(!branch || branch.progression || !Array.isArray(branch.paliers) ||
        branch.paliers.length!==4 || !branch.paliers.every(p=>p && typeof p==='object')) return branch;
    const id=legacy.get(legacyKey(branch.paliers));
    if(!id) return branch;
    const {paliers,...copy}=branch;
    return {...copy,progression:id};
  }
  function customRows(branch){
    return (Array.isArray(branch?.paliers)?branch.paliers:[])
      .filter(p=>Number.isSafeInteger(Number(p?.niv)) && Number(p.niv)>0)
      .sort((a,b)=>a.niv-b.niv);
  }
  function levelRange(branch){
    branch=resolveBranch(branch);
    const def=byId.get(branch?.progression);
    if(def) return def.range.slice();
    const rows=customRows(branch);
    return rows.length?[Number(rows[0].niv),Number(rows[rows.length-1].niv)]:null;
  }
  // Seules les grandeurs qui progressent avec le porteur sont réglables.
  // Les références du MJ ne peuvent remplacer ni le texte ni une mécanique.
  const adjustable={
    damage:'Dégâts par coup',ranged:'À distance',melee:'Au contact',
    fire:'Feu',ice:'Glace',comboDamage:'Givre-brûlure',thunder:'Foudre',water:'Eau',
    shots:'Tir',heals:'Soin',perEnemyPvMax:'PV par ennemi',pv:'PV de la créature'
  };
  function references(branch){
    const def=byId.get(resolveBranch(branch)?.progression);
    if(!def) return [];
    const [start,end]=def.range;
    const first=evaluate(def,start).values, last=evaluate(def,end).values;
    const rows=[];
    for(const [key,label] of Object.entries(adjustable)){
      if(Array.isArray(first[key])){
        first[key].forEach((a,i)=>rows.push({key:key+i,label:label+' · '+(i+1)+' act.',first:a,last:last[key][i]}));
      }else if(Number.isFinite(first[key])){
        rows.push({key,label,first:first[key],last:last[key]});
      }
    }
    return rows;
  }
  function validReference(pair,span){
    return Array.isArray(pair) && pair.length===2 && pair.every(Number.isSafeInteger) &&
      pair[0]>=1 && pair[1]-pair[0]>=span;
  }
  function evaluate(def,niv,branch){
    const [start,finish]=def.range;
    if(niv<start) return null;
    const d=(a,b)=>linear(a,b,niv-start,finish-start);
    const s=(a,b)=>linear(a,b,Math.min(niv,finish)-start,finish-start);
    const {values,text}=techniques[def.id](d,s,niv);
    const v={emCost:def.emCost,...values};
    if(branch?.linear){
      const read=(key,base)=>{
        const pair=branch.linear[key];
        return validReference(pair,finish-start)?d(pair[0],pair[1]):base;
      };
      for(const key of Object.keys(v)){
        if(!Object.hasOwn(adjustable,key)) continue;
        v[key]=Array.isArray(v[key])?v[key].map((x,i)=>read(key+i,x)):read(key,v[key]);
      }
    }
    const cout=v.actCost===undefined?def.cost:`${v.emCost} EM à l’invocation · ${v.actCost} EM par action`;
    return {id:def.id,niv,nom:def.nom,cout,desc:text(v),values:v};
  }

  // Les créations du MJ peuvent contenir plusieurs vrais pouvoirs. Chaque nom
  // garde son niveau d'accès. Une formule explicite « X+Niv » peut comporter
  // plusieurs bases (portées, éléments). Interpoler les bases homologues,
  // sans prendre une durée, un pourcentage ou un coût pour des dégâts.
  function customAbilities(branch,niv){
    const groups=new Map();
    for(const row of customRows(branch)){
      const key=String(row.nom||'').trim().toLowerCase();
      if(!groups.has(key)) groups.set(key,[]);
      groups.get(key).push(row);
    }
    const result=[];
    const formulaPattern=/(\d+)\s*\+\s*niv(?:eau)?(?:\s*[×x*]\s*(\d+))?/gi;
    // L'ancien simulateur ajoutait aussi le niveau aux dégâts d'une attaque
    // simple écrite sans formule. Rendre ce gain explicite sur la fiche.
    const source=p=>{
      const desc=String(p.desc||'');
      if(/\+\s*niv/i.test(desc)) return desc;
      return desc.replace(/(^|[^\d+−-])(\d+)(?=\s+dégâts?\b)/i,'$1$2+Niv');
    };
    const terms=p=>Array.from(source(p).matchAll(formulaPattern));
    for(const series of groups.values()){
      const first=series[0],last=series[series.length-1];
      if(niv<first.niv) continue;
      const row=series.filter(p=>p.niv<=niv).pop();
      let formula=source(row);
      const from=terms(first),to=terms(last);
      if(last.niv>first.niv && from.length && from.length===to.length && from.length===terms(row).length){
        let index=0;
        formula=formula.replace(formulaPattern,(match,base)=>{
          const a=Number(from[index][1]),b=Number(to[index++][1]);
          return (b>=a?linear(a,b,niv-first.niv,last.niv-first.niv):Number(base))+match.slice(base.length);
        });
      }
      const amounts=[];
      const desc=formula.replace(formulaPattern,(_,base,times)=>{
        const factor=Number(times||1);
        const amount=amounts.length && factor>1 && /par frappe/i.test(formula)
          ?amounts[0]*factor:Number(base)+niv*factor;
        amounts.push(amount);
        return String(amount);
      });
      result.push({niv:amounts.length?niv:Number(row.niv),nom:row.nom,cout:row.cout,desc,formula,amounts});
    }
    return result;
  }

  function abilitiesAtLevel(branch,level){
    branch=resolveBranch(branch);
    const niv=levelNumber(level);
    const def=byId.get(branch?.progression);
    const current=def && evaluate(def,niv,branch);
    return [...(current?[current]:[]),...customAbilities(branch,niv)];
  }
  function atLevel(branch,level){
    const list=abilitiesAtLevel(branch,level);
    return list.find(item=>item.values) || list.sort((a,b)=>b.niv-a.niv)[0] || null;
  }

  var SERM_LEVELS={
    basic:"Basique",
    seasoned:"Aguerri",
    emeritus:"Émérite",
    singular:"Singulier",
    transcended:"Transcendé",
    corrupted:"Corrompu",
    other:"Autre"
  };
  var SERM_LEVEL_ALIASES={
    base:"basic",
    found:"singular",
    unique:"singular",
    evolved:"emeritus",
    expert:"emeritus",
    major:"transcended",
    divine:"transcended"
  };

  function rankKey(classe, definition) {
    var known = Object.prototype.hasOwnProperty.call(SD, classe);
    if (definition === undefined && known) definition = SD[classe];
    var raw = definition && definition.sermLevel;
    if (typeof raw === 'string') {
      if (Object.prototype.hasOwnProperty.call(SERM_LEVEL_ALIASES, raw)) return SERM_LEVEL_ALIASES[raw];
      if (Object.prototype.hasOwnProperty.call(SERM_LEVELS, raw)) return raw;
    }
    return known ? 'basic' : 'singular';
  }

  function rankLabel(classe, definition) {
    return SERM_LEVELS[rankKey(classe, definition)];
  }

  return { native: SD, atLevel, abilitiesAtLevel, weaponDamage, levelRange, resolveBranch, references, validReference,
    ranks: SERM_LEVELS, rankAliases: SERM_LEVEL_ALIASES, rankKey: rankKey, rankLabel: rankLabel };
});
