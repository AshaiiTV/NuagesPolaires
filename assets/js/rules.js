/* Contenu unique pour le portail et le règlement de l’espace joueur. */
function renderRegles(tid){
  document.getElementById(tid).innerHTML = npRulesContent(tid);
}

function npRulesContent(tid){
  var h='<div class="premium-doc premium-doc-rules">';

  // ── PRÉAMBULE ──
  h+='<div class="rsec">';
  h+='<div style="font-family:var(--fd);font-size:8px;letter-spacing:4px;color:var(--glacier);margin-bottom:8px;">NUAGES POLAIRES ☁️</div>';
  h+='<h2>Règlement Officiel du Serveur</h2>';
  if(tid==='hrp-content'){
    h+='<div class="hlbox rules-essentials"><strong>L’essentiel avant de jouer</strong>';
    h+='<ul><li>Respecte les autres joueurs et leur vie privée.</li>';
    h+='<li>Distingue ce que tu sais de ce que ton personnage connaît.</li>';
    h+='<li>En cas de conflit, ouvre un ticket privé auprès du staff.</li></ul></div>';
  }
  h+='<div class="quote">« Nul ne choisit son Serment. C\'est le Serment qui reconnaît son porteur. »</div>';
  h+='<div class="hlbox" style="margin-bottom:20px;"><strong>Ce document constitue la référence absolue pour tout membre du serveur Nuages Polaires.</strong> Il est mis à jour par l\'équipe staff. Toute modification fait l\'objet d\'une annonce officielle. L\'ignorance des règles ne constitue pas une excuse recevable.</div>';
  h+='<p>Nuages Polaires est un serveur de roleplay textuel sur Discord, construit autour d\'un univers original post-apocalyptique. L\'humanité a été projetée dans un futur lointain par le Dimenséa, une relique aux pouvoirs dimensionnels. Ceux qui ont survécu portent en eux une marque — un Serment — qui leur confère des capacités de combat uniques et évolutives.</p>';
  h+='<p>Ce serveur est un espace de création collaborative. Il n\'existe que par l\'investissement de ses membres. Il repose sur deux piliers fondamentaux : le respect humain hors jeu, et la cohérence narrative en jeu.</p>';
  h+='<p><strong>En rejoignant Nuages Polaires, vous acceptez l\'intégralité de ce règlement sans réserve.</strong></p>';
  h+='</div>';

  // ── PARTIE I — HRP ──
  h+='<div class="rsec">';
  h+='<h2>Partie I — Règlement Hors-Roleplay (HRP)</h2>';
  h+='<p>Les règles HRP s\'appliquent à tous les salons du serveur. Elles encadrent vos interactions en tant que personnes réelles, indépendamment de vos personnages.</p>';

  h+='<h3>I.1 — Respect mutuel et bienveillance</h3>';
  h+='<p>Le respect est la condition première de tout le reste. Sans lui, aucune communauté créative ne peut exister.</p>';
  h+='<ul>';
  h+='<li>Tout comportement irrespectueux, moquerie, humiliation publique ou harcèlement envers un membre — public ou en message privé — est strictement interdit.</li>';
  h+='<li>Les insultes, attaques personnelles, discours haineux fondés sur l\'origine, le genre, la sexualité, la religion, le handicap ou tout autre critère discriminatoire sont prohibés et entraînent une sanction immédiate.</li>';
  h+='<li>Les désaccords se règlent calmement, en ouvrant un ticket si un membre du staff doit être impliqué. Aucun conflit ne se règle dans les salons publics.</li>';
  h+='<li>La pression sociale ou l\'intimidation pour forcer un membre à agir contre sa volonté est traitée comme du harcèlement.</li>';
  h+='</ul>';
  h+='<div class="hlbox"><strong>Bonne foi attendue :</strong> Nuages Polaires est une communauté fondée sur la confiance. Nous supposons la bonne foi par défaut. Un comportement récidiviste ou délibérément nuisible sera toutefois traité comme tel.</div>';

  h+='<h3>I.2 — Confidentialité et vie privée</h3>';
  h+='<ul>';
  h+='<li>Il est interdit de divulguer des informations personnelles d\'un autre membre (nom, photo, localisation, données sensibles) sans son consentement explicite.</li>';
  h+='<li>Les captures d\'écran de messages privés ne peuvent être partagées qu\'avec l\'accord de la personne concernée, sauf signalement légitime au staff.</li>';
  h+='<li>Ne partagez pas vos propres informations sensibles publiquement — le staff ne vous le demandera jamais.</li>';
  h+='</ul>';

  h+='<h3>I.3 — Langue et communication</h3>';
  h+='<ul>';
  h+='<li>Le français est la langue officielle du serveur, dans tous les salons sans exception.</li>';
  h+='<li>Un niveau de langage correct est attendu. Les abréviations excessives qui nuisent à la compréhension sont à éviter dans les échanges sérieux.</li>';
  h+='<li>L\'argot et le langage informel sont tolérés dans les salons de discussion libre, mais restent soumis aux règles de respect.</li>';
  h+='</ul>';

  h+='<h3>I.4 — Contenus interdits</h3>';
  h+='<p>Sont strictement interdits dans tous les salons du serveur :</p>';
  h+='<ul>';
  h+='<li>Tout contenu NSFW : images, textes, liens à caractère sexuel, violent ou gore.</li>';
  h+='<li>Tout contenu à caractère politique ou religieux militant, susceptible de diviser ou d\'offenser.</li>';
  h+='<li>La désinformation, les rumeurs non vérifiées présentées comme des faits, et la manipulation de l\'opinion publique interne.</li>';
  h+='<li>Les contenus illégaux de toute nature (piratage, logiciels malveillants, contenus protégés sans droits, etc.).</li>';
  h+='</ul>';
  h+='<div class="warnbox"><strong>Zéro tolérance :</strong> Tout contenu relevant de la pédopornographie, de l\'apologie de la violence réelle ou du terrorisme entraîne un bannissement immédiat et définitif, sans avertissement préalable.</div>';

  h+='<h3>I.5 — Publicité et autopromotion</h3>';
  h+='<ul>';
  h+='<li>Toute forme de publicité pour d\'autres serveurs, projets, streams ou contenus personnels est interdite sans accord préalable du staff.</li>';
  h+='<li>Les demandes de partenariat se font exclusivement via l\'ouverture d\'un ticket partenariat.</li>';
  h+='<li>Le spam (messages répétitifs, flooding, messages vides de sens) est interdit dans tous les salons.</li>';
  h+='</ul>';

  h+='<h3>I.6 — Intégrité du serveur</h3>';
  h+='<ul>';
  h+='<li>Tout comportement visant à nuire techniquement au serveur — exploitation de failles, bots non autorisés, spam automatisé — est sanctionné par un bannissement immédiat.</li>';
  h+='<li>Les tentatives de manipulation du staff (fausses accusations, usurpation d\'identité, pression coordonnée) sont traitées avec la plus grande sévérité.</li>';
  h+='<li>Tout membre ayant connaissance d\'une menace pour la sécurité du serveur est encouragé à ouvrir un ticket pour le signaler au staff.</li>';
  h+='</ul>';

  h+='<h3>I.7 — Relations avec le staff</h3>';
  h+='<ul>';
  h+='<li>Le staff est bénévole. Il agit dans l\'intérêt de la communauté. Les décisions du staff sont souveraines, mais peuvent faire l\'objet d\'un recours calme et argumenté via un ticket.</li>';
  h+='<li>Le staff ne peut pas être contacté pour contourner une règle, obtenir un passe-droit ou faire pression sur un autre membre.</li>';
  h+='<li>Contester une décision publiquement de façon agressive est traité comme un comportement perturbateur.</li>';
  h+='</ul>';
  h+='</div>';

  // ── PARTIE II — RP ──
  h+='<div class="rsec">';
  h+='<h2>Partie II — Règlement Roleplay (RP)</h2>';
  h+='<p>Les règles RP encadrent vos interactions en tant que joueurs et personnages dans l\'univers de Nuages Polaires. Elles garantissent la cohérence narrative, l\'équité entre joueurs, et la qualité de l\'expérience collective.</p>';

  h+='<h3>II.1 — Principes fondamentaux du Roleplay</h3>';

  h+='<h4>II.1.a — Distinction IRP / HRP</h4>';
  h+='<p>L\'une des règles les plus importantes du jeu de rôle textuel est la séparation nette entre ce qui relève du personnage (In Roleplay / IRP) et ce qui vous appartient en tant que joueur (Hors Roleplay / HRP).</p>';
  h+='<ul>';
  h+='<li>Ce que vit votre personnage ne vous appartient pas personnellement. Un conflit entre deux personnages n\'est pas un conflit entre deux joueurs.</li>';
  h+='<li>Inversement, vos opinions personnelles ne doivent pas influencer les décisions de votre personnage de façon non justifiée par la fiction.</li>';
  h+='<li>Toute communication HRP en salon RP doit être clairement balisée : <em>(( message hors rp ))</em> ou <em>//message</em>.</li>';
  h+='</ul>';

  h+='<h4>II.1.b — Metagaming</h4>';
  h+='<p>Le metagaming consiste à utiliser des informations auxquelles votre personnage n\'a pas accès pour influencer ses actions dans le jeu.</p>';
  h+='<ul>';
  h+='<li>Votre personnage ne sait que ce qu\'il a appris IRP. Les informations vues dans d\'autres salons, dites HRP ou connues par d\'autres joueurs ne sont pas accessibles à votre personnage.</li>';
  h+='<li>Le metagaming est une faute grave qui déstabilise la fiction collective. Il est sanctionné selon sa gravité et sa récurrence.</li>';
  h+='</ul>';
  h+='<div class="warnbox"><strong>Exemples de metagaming :</strong> Agir comme si votre personnage connaissait le plan secret d\'un autre personnage, parce que vous l\'avez lu dans un salon auquel votre personnage n\'était pas présent. Utiliser le niveau ou les capacités d\'un personnage ennemi que vous avez vus dans un tableau de stats, mais que votre personnage n\'aurait aucune raison de connaître.</div>';

  h+='<h4>II.1.c — Connaissances IRP</h4>';
  h+='<p>Au fil de l\'aventure, votre personnage va découvrir des choses — des lieux, des créatures, des règles du monde, des vérités sur l\'univers. C\'est à vous, en tant que joueur, de décider ce que votre personnage retient, comprend ou ignore.</p>';
  h+='<ul>';
  h+='<li>Votre personnage est libre d\'intégrer ou non ce qu\'il vit. Certains personnages sont curieux, d\'autres méfiants, d\'autres encore refusent de comprendre ce qui les dépasse.</li>';
  h+='<li>Ce que vous avez vu ou lu en tant que joueur ne confère pas automatiquement une connaissance à votre personnage. L\'expérience IRP prime toujours sur ce que vous savez HRP.</li>';
  h+='</ul>';
  h+='<div class="hlbox"><strong>Ce que le narrateur impose :</strong> Certaines choses seront délibérément maintenues hors de portée de votre personnage — des mystères que le monde garde pour lui. Dans ces cas-là, le MJ vous le fera comprendre clairement. Ce flou n\'est pas une erreur — c\'est de la narration.</div>';

  h+='<h4>II.1.d — Godmodding et Powerplay</h4>';
  h+='<p>Ces deux pratiques brisent l\'équilibre du RP collaboratif en retirant aux autres joueurs leur capacité d\'agir librement.</p>';
  h+='<ul>';
  h+='<li><strong>Godmodding :</strong> jouer son personnage comme invincible, infaillible, ou incapable d\'être affecté par les actions des autres.</li>';
  h+='<li><strong>Powerplay :</strong> contrôler les actions, réactions ou émotions du personnage d\'un autre joueur sans son accord.</li>';
  h+='</ul>';
  h+='<p>Ces deux comportements sont interdits. En combat structuré, le système de règles officiel prévient mécaniquement ces dérives.</p>';

  h+='<h4>II.1.e — La mort du personnage</h4>';
  h+='<p>Sur Nuages Polaires, la mort est une réalité du monde. Elle n\'est pas un événement cosmétique ou symbolique : elle est une conséquence possible et légitime du combat. En rejoignant ce serveur, chaque joueur accepte que son personnage puisse mourir.</p>';
  h+='<div class="warnbox"><strong>Principe fondamental — La mort s\'accepte :</strong> Si le système dicte la mort de votre personnage — PV tombés à 0 dans un contexte où la mort est déclarée, décision narrative du staff, conséquence d\'un combat à mort accepté — vous êtes tenu de l\'accepter sans contestation. Refuser une mort dictée par le système est une infraction grave au règlement.</div>';
  h+='<ul>';
  h+='<li>Un personnage dont les PV tombent à 0 est déclaré KO par défaut. La mort n\'est prononcée que si le contexte du combat le justifie.</li>';
  h+='<li>Le contexte d\'un combat — simple duel, affrontement à mort, événement scénarisé — doit être établi avant son commencement.</li>';
  h+='<li>Un joueur dont le personnage meurt peut créer un nouveau personnage selon les procédures en vigueur.</li>';
  h+='<li>Tenter d\'éviter les conséquences d\'une mort prononcée par une fuite HRP (quitter le salon, déconnecter, ignorer la résolution) est sanctionné comme un refus de règle.</li>';
  h+='</ul>';

  h+='<h3>II.2 — L\'arrivée dans le monde</h3>';
  h+='<p>Chaque nouveau personnage arrive dans le monde de Nuages Polaires de la même façon, sans exception. Cette expérience est universelle — elle fait partie du lore vécu par tous les Élèves du Serment.</p>';
  h+='<div class="hlbox"><strong>Avant l\'arrivée, il y a l\'étouffement.</strong> Une sensation fugace, presque imperceptible — pas une douleur franche, plutôt une pression dans la gorge, un souffle qui se coupe une fraction de seconde trop longtemps. Puis rien. Le personnage s\'endort là où il se trouvait avant, ou tombe dans les pommes sans comprendre pourquoi. Quand il se réveille, tout a changé.</div>';
  h+='<ul>';
  h+='<li>Tout personnage débute le RP en se réveillant dans un environnement qu\'il ne reconnaît pas. Il n\'a aucune connaissance de ce monde.</li>';
  h+='<li>Aucun personnage n\'arrive avec des informations préalables sur le monde, les autres Élèves ou les dangers environnants. Ce que votre personnage sait, il doit l\'apprendre IRP.</li>';
  h+='<li>L\'étouffement est un souvenir commun à tous les Élèves du Serment. C\'est souvent le premier lien qui unit des inconnus.</li>';
  h+='</ul>';

  h+='<h3>II.3 — Création et cohérence du personnage</h3>';

  h+='<h4>II.3.a — Fiche personnage</h4>';
  h+='<ul>';
  h+='<li>Tout joueur doit disposer d\'une fiche personnage validée par le staff avant de participer au RP.</li>';
  h+='<li>La fiche doit comporter : nom, âge, Serment, statistiques de niveau, et présentation narrative minimale.</li>';
  h+='<li>Toute modification majeure du personnage doit être soumise au staff.</li>';
  h+='</ul>';

  h+='<h4>II.3.b — Changement de Serment</h4>';
  h+='<ul>';
  h+='<li><strong>Voie IRP — Par l\'aventure :</strong> un changement de Serment peut survenir au cours du RP si le parcours narratif du personnage le justifie organiquement. Ce processus doit être cohérent avec la fiction, construit avec le staff, et validé par lui avant d\'être joué.</li>';
  h+='<li><strong>Voie HRP — Correction administrative :</strong> possible uniquement si le personnage est encore au niveau 1. Dès le niveau 2, seule la voie narrative reste ouverte.</li>';
  h+='</ul>';
  h+='<div class="hlbox">Personnage de niveau 1 → changement HRP possible sur demande au staff. Niveau 2 et au-delà → changement uniquement par la voie RP, avec validation narrative du staff. Un changement de serment conserve le niveau et l’expérience du personnage.</div>';

  h+='<h4>II.3.c — Cohérence narrative</h4>';
  h+='<p>Un personnage doit agir en cohérence avec son histoire, ses capacités et son niveau. Les incohérences répétées et délibérées — pour gagner un avantage ou éviter des conséquences — sont traitées comme des infractions au règlement.</p>';

  h+='<h4>II.3.d — Les Serments</h4>';
  h+='<p>Chaque joueur est lié à un Serment unique, choisi lors de son intégration. Ce Serment définit son arme liée, ses capacités de combat et sa progression.</p>';
  h+='<ul>';
  h+='<li>Le Serment reconnaît son porteur — ce lien est narrativement immuable et ne peut être ignoré en RP.</li>';
  h+='<li>Nul ne peut s\'approprier le Serment d\'un autre, même temporairement. L\'arme d\'un Serment qui ne vous appartient pas ne répond pas.</li>';
  h+='<li>À la mort d\'un personnage, son arme de Serment disparaît instantanément et sans trace.</li>';
  h+='<li>Les capacités du serment se débloquent selon le niveau du personnage. Une seule expérience fait progresser ses statistiques et ses capacités. Utiliser une capacité non encore débloquée est considéré comme du cheating.</li>';
  h+='</ul>';

    // Mécanique II.4-II.8 → Système de jeu
  h+='<div class="hlbox" style="border-color:var(--glacier);margin-bottom:16px;">';
  h+='<strong>Statistiques, Interface, Combat, Progression &amp; Drops</strong><br>';
  h+='L\'ensemble des règles mécaniques — statistiques de base, interface du personnage, structure du combat, actions &amp; coûts, surcadençage, progression des Serments, gemmes et drops — est documenté intégralement dans l\'onglet <strong>Système de Jeu</strong>.</div>';
  h+='<div class="hlbox" style="margin-bottom:16px;"><strong>Pugilat :</strong> Tout personnage, quelle que soit sa classe ou son Serment, peut frapper à mains nues. Les dégâts d\'un coup de poing sont de <strong>3 + Niveau du porteur</strong>, coûtent 6 EP, et comptent comme une action standard.</div>';

  h+='<h3>II.4 — Thématiques sensibles et limites narratives</h3>';
  h+='<h4>II.4.a — Contenu adulte</h4>';
  h+='<ul>';
  h+='<li>Tout contenu érotique ou sexuellement explicite est interdit, y compris entre personnages adultes fictifs.</li>';
  h+='<li>La violence narrative est autorisée dans un cadre cohérent avec l\'univers (combat, tension dramatique). La torture gratuite ou la violence sadique hors contexte narratif est découragée et peut être refusée par le staff.</li>';
  h+='</ul>';
  h+='<h4>II.4.b — Sujets réels sensibles</h4>';
  h+='<ul>';
  h+='<li>Les allusions à des événements réels traumatisants utilisées de façon légère ou humoristique dans le RP sont interdites.</li>';
  h+='<li>Si une thématique difficile est abordée (deuil, trauma, maladie), elle doit l\'être avec sérieux et respect.</li>';
  h+='</ul>';
  h+='<h4>II.4.c — Bienséance entre joueurs</h4>';
  h+='<p>Si un joueur se sent mal à l\'aise avec la tournure d\'un RP, il peut ouvrir un ticket et le staff interviendra. Aucun joueur ne doit se sentir forcé de jouer quelque chose qui le met mal à l\'aise.</p>';
  h+='</div>';

  // ── PARTIE III — SANCTIONS ──
  h+='<div class="rsec">';
  h+='<h2>Partie III — Sanctions et Modération</h2>';
  h+='<p>Le staff applique les sanctions avec discernement et proportionnalité. L\'objectif est de préserver la communauté, pas de punir.</p>';
  h+='<table class="rtbl"><thead><tr><th>Sanction</th><th>Description</th><th>Infractions typiques</th></tr></thead><tbody>';
  h+='<tr><td><strong>Avertissement verbal</strong></td><td>Rappel de règle. Aucune sanction formelle.</td><td>Langage inapproprié isolé, maladresse, oubli de règle mineure.</td></tr>';
  h+='<tr><td><strong>Avertissement formel</strong></td><td>Note consignée. 3 avertissements → mute automatique.</td><td>Comportement irrespectueux, metagaming léger, spamming.</td></tr>';
  h+='<tr><td><strong>Mute temporaire</strong></td><td>Quelques heures à plusieurs jours selon gravité.</td><td>Conflit public, insultes légères, infractions RP répétées.</td></tr>';
  h+='<tr><td><strong>Kick</strong></td><td>Expulsion sans bannissement. Le membre peut revenir.</td><td>Comportement perturbateur persistant, non-respect d\'une décision staff.</td></tr>';
  h+='<tr><td><strong>Bannissement</strong></td><td>Exclusion définitive ou temporaire.</td><td>Harcèlement grave, triche délibérée, menace, contenu illégal.</td></tr>';
  h+='</tbody></table>';

  h+='<h3>Recours</h3>';
  h+='<p>Tout membre faisant l\'objet d\'une sanction peut formuler un recours via un ticket, de manière calme et argumentée, dans les 48 heures suivant la sanction. La décision finale du staff après recours est définitive. Contester publiquement une sanction entraîne automatiquement son aggravation.</p>';
  h+='</div>';

  // ── PARTIE IV — DISPOSITIONS FINALES ──
  h+='<div class="rsec">';
  h+='<h2>Partie IV — Dispositions Finales</h2>';

  h+='<h3>IV.1 — Évolution du règlement</h3>';
  h+='<ul>';
  h+='<li>Ce règlement est un document vivant. Le staff se réserve le droit de le modifier à tout moment.</li>';
  h+='<li>Toute modification majeure fait l\'objet d\'une annonce officielle. L\'absence de lecture d\'une mise à jour ne dispense pas de son application.</li>';
  h+='</ul>';

  h+='<h3>IV.2 — Évolution du système de combat</h3>';
  h+='<div class="hlbox">Nuages Polaires est un projet vivant. Le système de combat, aussi complet qu\'il puisse paraître aujourd\'hui, est susceptible d\'évoluer : rééquilibrages, ajouts de mécaniques, clarifications de règles. Les modifications font l\'objet d\'une annonce officielle. Aucune règle ne change en silence.</div>';

  h+='<h3>IV.3 — Transparence et avenir du serveur</h3>';
  h+='<p>Nuages Polaires fait le choix de la transparence. Les règles, les mécaniques de combat, les systèmes de progression, les documents officiels — tout est mis à disposition des joueurs. Le staff ne cache pas son fonctionnement : il le documente, l\'explique et le partage.</p>';
  h+='<div class="hlbox"><strong>La seule zone d\'ombre volontaire — les Serments à venir :</strong> Un seul pan du serveur restera délibérément flou. De nouveaux Serments sont prévus. Leurs capacités, leur identité, leur arme liée — rien de tout cela ne sera dévoilé à l\'avance. La découverte fait partie de l\'expérience.</div>';

  h+='<h3>IV.4 — Propriété intellectuelle et droits d\'usage</h3>';
  h+='<p>L\'ensemble des contenus produits dans le cadre de Nuages Polaires constitue une création originale. Cette protection s\'étend sans exception à : le lore et l\'univers, les mécaniques de jeu, les Serments, la communication du serveur, et les outils créés par le staff.</p>';
  h+='<div class="warnbox"><strong>Reproduction et modification interdites sans accord :</strong> Il est strictement interdit de copier, reproduire, adapter, modifier ou redistribuer tout ou partie de ces contenus sans l\'accord explicite et préalable du staff de Nuages Polaires. Pour toute demande d\'autorisation, ouvrez un ticket.</div>';

  h+='<h3>IV.5 — Zones grises et cas non prévus</h3>';
  h+='<p>Ce règlement ne peut pas couvrir l\'exhaustivité des situations pouvant se présenter. Dans tout cas non explicitement prévu, le staff évalue la situation selon l\'esprit du règlement. Une décision prise dans un cas non prévu fait jurisprudence pour les cas similaires futurs.</p>';

  h+='<h3>IV.6 — Acceptation du règlement</h3>';
  h+='<div class="warnbox" style="text-align:center;"><strong>En rejoignant le serveur Nuages Polaires ou en maintenant votre présence après publication de ce règlement, vous confirmez avoir lu, compris et accepté l\'intégralité des règles qui y figurent, sans réserve ni exception.</strong></div>';
  h+='</div>';

  // ── GLOSSAIRE ──
  h+='<div class="rsec">';
  h+='<h2>Glossaire — Termes du monde</h2>';
  h+='<div class="quote">« Comprendre le monde, c\'est déjà survivre un peu mieux. »</div>';
  var terms=[
    {t:"Dimenséa",d:"Relique aux pouvoirs dimensionnels, autrefois entre les mains de l\'Argonaute. Son changement de mains a déclenché le champ dimensionnel qui a projeté l\'humanité dans le futur. Elle est l\'origine de tout."},
    {t:"Élève du Serment",d:"Terme désignant les survivants qui portent un Serment. Ils forment une minorité parmi les rescapés de la projection dimensionnelle. Le Dimenséa a fait d\'eux ce qu\'ils sont."},
    {t:"Serment",d:"Lien sacré entre un porteur et son arme liée. Il ne se choisit pas — il reconnaît son porteur. Il se déploie à travers quatre paliers adaptés à son rang à mesure que le porteur s\'en montre digne."},
    {t:"Arme du Serment",d:"Manifestation physique du lien entre le porteur et son Serment. Elle peut être invoquée ou renvoyée à volonté (1 EM). Elle ne peut pas être maniée par quelqu\'un d\'autre. À la mort du porteur, elle disparaît instantanément."},
    {t:"Palier",d:"Seuil de progression d\'un Serment. Les paliers des serments basiques suivent les niveaux du personnage 2, 5, 7 et 10 ; ceux des aguerris suivent les niveaux 10, 13, 16 et 20. Le rang du serment est distinct du niveau du personnage. Chaque palier débloque ou transforme une capacité."},
    {t:"Gemme de Sang",d:"Fragment cristallin extrait des créatures vaincues. Il en existe trois grades : Blanche (+5 XP), Incarnate (+20 XP) et Écarlate (+50 XP). Consommée lors de la fusion, elle apporte de l’expérience au personnage et contribue à débloquer les capacités de son serment."},
    {t:"PV",d:"Points de Vie. Mesure la résistance vitale d\'un personnage. À 0, le personnage est KO (voire mort selon le contexte). Base Niv. 1 : 30 PV."},
    {t:"EP",d:"Énergie Physique. Carburant de toutes les actions physiques (frappes, esquives, déplacements, etc.). À 0, le personnage s\'effondre et est hors combat. Base Niv. 1 : 50 EP."},
    {t:"EM",d:"Énergie Magique. Carburant des capacités de Serment. À 0, les sorts et capacités échouent mais le personnage ne subit aucun effet physique. Base Niv. 1 : 20 EM."},
    {t:"IRP",d:"In Roleplay. Désigne ce qui se passe dans la fiction, du point de vue du personnage. Toutes les actions de combat, toutes les paroles et toutes les réactions appartenant à la narration sont IRP."},
    {t:"HRP",d:"Hors Roleplay. Désigne ce qui est dit ou fait en tant que joueur réel, en dehors de la fiction. Se balise avec (( )) ou // en salon RP."},
    {t:"MJ",d:"Maître Joueur. Membre du staff qui arbitre et narre les combats. Il valide les actions, applique les effets et décrit ce qui se passe réellement dans la scène. Sa narration fait foi."},
    {t:"Metagaming",d:"Utiliser des informations auxquelles votre personnage n\'a pas eu accès IRP pour influencer ses décisions. Faute grave."},
    {t:"Godmodding",d:"Jouer son personnage comme invincible, infaillible ou incapable d\'être affecté. Interdit."},
    {t:"Powerplay",d:"Contrôler les actions, réactions ou émotions du personnage d\'un autre joueur sans son accord. Interdit."},
    {t:"Surcadençage",d:"Forcer son corps au-delà de ses limites naturelles pour effectuer plus d\'actions par tour qu\'autorisé. Chaque action supplémentaire coûte un multiple croissant du coût EP de base."},
    {t:"Initiative",d:"Appartient au premier agresseur (première action offensive déclarée). Ne peut être ni perdue ni volée en cours de combat."},
    {t:"CAC",d:"Corps à Corps. Désigne un combat ou une action à portée de mêlée, nécessitant la proximité physique avec la cible."},
    {t:"L\'Argonaute",d:"Le plus grand héros du monde ancien. Il a perdu face à une puissance qu\'il croyait être le sommet des ténèbres — qui n\'était qu\'une avant-garde. Le Dimenséa lui a été arraché, déclenchant la projection de l\'humanité."},
    {t:"KO",d:"Knock Out. État d\'un personnage dont les PV sont tombés à 0. Le personnage est inconscient mais vivant. La mort n\'est prononcée que si le contexte le justifie."},
  ];
  h+='<div style="display:flex;flex-direction:column;gap:6px;margin-top:16px;">';
  terms.forEach(function(term){
    h+='<div style="display:flex;gap:16px;padding:12px 16px;background:var(--bg3);border:1px solid var(--border);border-left:3px solid var(--glacier-dim);">';
    h+='<div style="font-family:var(--fd);font-size:12px;letter-spacing:1px;color:var(--glacier);min-width:140px;flex-shrink:0;">'+term.t+'</div>';
    h+='<div style="font-size:13px;color:var(--dim);line-height:1.6;">'+term.d+'</div>';
    h+='</div>';
  });
  h+='</div>';
  h+='</div>';


  // ── MENTIONS LÉGALES ──
  h+='<div class="rsec">';
  h+='<h2>Mentions légales et transparence du site</h2>';
  h+='<div class="hlbox"><strong>Nuages Polaires est un site communautaire non commercial.</strong> Il sert à consulter l\'univers, gérer les comptes joueurs, suivre les personnages et administrer les outils de jeu liés au serveur Discord.</div>';
  h+='<h3>Éditeur du site</h3>';
  h+='<table><tbody>';
  h+='<tr><td><strong>Nom du site</strong></td><td>Nuages Polaires</td></tr>';
  h+='<tr><td><strong>Nature</strong></td><td>Projet communautaire de roleplay textuel, sans vente directe ni espace publicitaire.</td></tr>';
  h+='<tr><td><strong>Responsable de publication</strong></td><td>Fondateur / administration de Nuages Polaires, joignable via les canaux officiels du serveur Discord ou par ticket staff.</td></tr>';
  h+='<tr><td><strong>Contact</strong></td><td>Contacter le staff depuis le serveur Discord Nuages Polaires. Pour toute demande sensible, ouvrez un ticket afin de garder une trace datée.</td></tr>';
  h+='</tbody></table>';
  h+='<p class="muted">Si le projet venait à devenir professionnel, commercial, associatif déclaré ou rattaché à une structure juridique, ces informations seraient complétées avec l\'identité légale, l\'adresse, le numéro d\'immatriculation et les coordonnées obligatoires de la structure concernée.</p>';
  h+='<h3>Hébergement</h3>';
  h+='<table><tbody>';
  h+='<tr><td><strong>Hébergeur</strong></td><td>Netlify, Inc.</td></tr>';
  h+='<tr><td><strong>Adresse indiquée par Netlify</strong></td><td>101 2nd Street, San Francisco, CA 94105, États-Unis.</td></tr>';
  h+='<tr><td><strong>Service</strong></td><td>Hébergement, déploiement et fonctions serveur nécessaires au fonctionnement du site.</td></tr>';
  h+='</tbody></table>';
  h+='<h3>Propriété intellectuelle</h3>';
  h+='<p>L\'univers, les textes, les règles, les systèmes de progression, les Serments, les créatures, les visuels d\'interface et les outils propres à Nuages Polaires sont protégés par le droit d\'auteur dès leur création. Toute reprise substantielle, copie, adaptation, republication ou exploitation hors du serveur nécessite l\'accord explicite du staff.</p>';
  h+='<p>Les contributions créatives des membres publiées dans le cadre du serveur restent attachées à leurs auteurs, tout en autorisant Nuages Polaires à les afficher, archiver, modérer et utiliser dans le cadre normal du jeu, de la continuité narrative et de l\'administration du serveur.</p>';
  h+='<h3>Limitation de responsabilité</h3>';
  h+='<ul><li>Le site est fourni comme outil communautaire ; il peut évoluer, être interrompu temporairement ou contenir des erreurs malgré les vérifications.</li><li>Les règles de jeu, équilibrages, contenus narratifs et fonctionnalités peuvent être modifiés pour préserver la cohérence et la stabilité du serveur.</li><li>Chaque membre reste responsable des contenus qu\'il publie, de la confidentialité de son compte et du respect du règlement.</li></ul>';
  h+='</div>';


  // ── DONNÉES PERSO ──
  h+='<div class="rsec">';
  h+='<h2>Politique de confidentialité</h2>';
  h+='<div class="warnbox" style="margin-bottom:16px;"><strong>Bon réflexe :</strong> utilisez un mot de passe unique pour Nuages Polaires, différent de vos autres services. Évitez aussi d\'utiliser comme identifiant un pseudo que vous employez partout ailleurs.</div>';
  h+='<h3>Responsable du traitement</h3>';
  h+='<p>Le responsable du traitement est l\'administration de Nuages Polaires, représentée par le fondateur et le staff habilité. Les demandes relatives aux données personnelles doivent être adressées via un ticket staff sur le serveur Discord afin de permettre un suivi daté.</p>';
  h+='<h3>Principe général et base légale</h3>';
  h+='<p>Nuages Polaires applique un principe de minimisation : seules les données utiles au fonctionnement du site, du compte, du personnage, de la modération et de la sécurité du service doivent être conservées. Aucune donnée d\'identité civile n\'est demandée pour jouer.</p>';
  h+='<p>Les traitements reposent principalement sur l\'exécution du service demandé par le membre, l\'intérêt légitime de sécuriser et administrer la communauté, ainsi que le respect d\'obligations légales lorsqu\'une conservation est nécessaire.</p>';
  h+='<h3>Données collectées</h3>';
  h+='<p>Quand vous demandez une invitation ou une aide à la connexion, les administrateurs reçoivent votre nom d’utilisateur Discord, le type et la date de votre demande et, pour une aide à la connexion, votre pseudo du Compagnon. Ces informations leur servent à vous répondre sur Discord. La clôture efface la demande. Les demandes encore ouvertes expirent au bout de 7 jours et sont supprimées à la prochaine utilisation de la file.</p>';
  h+='<ul><li><strong>Pseudo de compte</strong> — identifiant de connexion et de gestion interne.</li><li><strong>Mot de passe</strong> — jamais stocké en clair ; il est haché et renforcé avant stockage. Le staff ne peut pas le lire.</li><li><strong>Données de personnage</strong> — nom, avatar éventuel, classe, niveau, statistiques, inventaire, historique, progression, appartenance aux Serments et éléments utiles au jeu.</li><li><strong>Données de modération et d\'administration</strong> — rôles, décisions staff, actions sensibles, suppressions, transferts, historiques de roll ou de combat lorsque ces éléments sont nécessaires au suivi.</li><li><strong>Données techniques de sécurité</strong> — journaux d\'authentification, horodatages, erreurs, actions administratives et, si nécessaire, adresse IP ou informations techniques associées à une connexion.</li><li><strong>Session technique</strong> — cookie sécurisé strictement nécessaire au maintien de la connexion.</li></ul>';
  h+='<p>Aucun e-mail, nom réel, numéro de téléphone, adresse postale ou document d\'identité n\'est requis pour créer un compte joueur classique.</p>';
  h+='<h3>Connexion facultative par Discord, Google ou Apple</h3>';
  h+='<p>Quand vous choisissez un de ces services, vous êtes redirigé vers sa page de connexion. Il reçoit la demande du Compagnon et votre navigateur lui transmet les données techniques habituelles de visite. Vous pouvez aussi continuer avec votre pseudo et votre mot de passe.</p>';
  h+='<p>Google autorise la lecture du profil de base et Discord celle du compte. Apple est interrogé sans demande de nom ni d’adresse e-mail. Pour retrouver votre compte, le Compagnon utilise uniquement l’identifiant stable fourni par le service. Il conserve son empreinte avec le nom du service et la référence de votre compte. Il ne conserve ni les jetons du fournisseur ni les photos, noms ou adresses e-mail de votre profil externe.</p>';
  h+='<p>La demande utilise un cookie temporaire et expire après dix minutes. L’association se fait dans <strong>Mon compte → Autres modes de connexion</strong>, avec confirmation du mot de passe du Compagnon. Vous pouvez la retirer au même endroit. Cette opération concerne la connexion au site et laisse votre fiche de jeu inchangée.</p>';
  h+='<h3>Finalités</h3>';
  h+='<ul><li>permettre la connexion au site et la gestion du compte ;</li><li>faire fonctionner les personnages, inventaires, progressions et sauvegardes ;</li><li>assurer la modération, la traçabilité des actions sensibles et la sécurité du service ;</li><li>prévenir les abus, intrusions, contournements de sanctions et utilisations malveillantes.</li></ul>';
  h+='<h3>Accès et confidentialité</h3>';
  h+='<ul><li>Les accès sont limités selon le rôle et le besoin de gestion.</li><li>Les mots de passe ne sont pas lisibles par le staff.</li><li>Les données ne sont ni revendues, ni publiquement diffusées, ni utilisées à des fins commerciales externes.</li><li>Les données peuvent être consultées par les administrateurs ou rôles habilités uniquement lorsque c\'est nécessaire à l\'administration, au support, à la modération ou à la sécurité.</li><li>Toute divulgation non autorisée d\'une donnée personnelle d\'un membre constitue une faute grave.</li></ul>';
  h+='<h3>Cookies et stockage local</h3>';
  h+='<ul><li><strong>Cookie de session</strong> — strictement nécessaire à l\'authentification ; il permet de rester connecté et n\'est pas utilisé pour de la publicité.</li><li><strong>Stockage local</strong> — utilisé pour mémoriser des préférences d\'interface, du cache technique et certains états d\'affichage afin d\'améliorer l\'expérience.</li><li><strong>Traceurs non essentiels</strong> — aucun traceur publicitaire ou de mesure marketing n\'est prévu. Si un outil soumis au consentement devait être ajouté, une information claire et un choix préalable seraient mis en place.</li></ul>';
  h+='<h3>Conservation</h3>';
  h+='<p>Les données de compte et de personnage sont conservées tant que le compte reste actif ou nécessaire au fonctionnement normal du serveur. Les données utiles à la cohérence narrative peuvent être archivées ou anonymisées lorsqu\'un compte quitte le service. Les journaux techniques et de sécurité sont conservés de manière limitée et proportionnée pour l\'audit interne, la protection du service et le traitement d\'un incident.</p>';
  h+='<h3>Sous-traitants et transferts</h3>';
  h+='<p>Le site utilise notamment Netlify pour l\'hébergement, le déploiement et certaines fonctions serveur. Selon l\'architecture technique de ces services, des données techniques peuvent transiter ou être hébergées hors Union européenne. Le site limite les données transmises à ce qui est nécessaire au fonctionnement du service.</p>';
  h+='<h3>Vos droits</h3>';
  h+='<ul><li><strong>Accès</strong> — demander la liste des données associées à votre compte.</li><li><strong>Rectification</strong> — demander la correction d\'une donnée inexacte.</li><li><strong>Effacement</strong> — demander la suppression du compte ; les données liées au compte joueur sont alors retirées, anonymisées ou conservées uniquement si une trace technique, de sécurité ou de modération reste strictement nécessaire.</li><li><strong>Opposition</strong> — s\'opposer à un traitement lorsque la situation le permet, notamment pour des éléments non indispensables au service.</li><li><strong>Limitation</strong> — demander le gel temporaire de certaines données pendant l\'examen d\'une demande.</li><li><strong>Sécurisation</strong> — demander un reset de mot de passe ou signaler tout soupçon d\'accès non autorisé.</li></ul>';
  h+='<p>Une réponse sera apportée dans un délai raisonnable après vérification de l\'identité du compte demandeur. En cas de désaccord persistant sur le traitement d\'une donnée personnelle, le membre peut contacter l\'autorité de contrôle compétente.</p>';
  h+='<h3>Responsabilités du membre</h3>';
  h+='<ul><li>Ne partagez jamais votre mot de passe.</li><li>Utilisez un mot de passe fort et distinct.</li><li>Évitez d\'utiliser le même identifiant que sur vos autres services publics.</li><li>Prévenez le staff rapidement en cas de doute sur une compromission de compte.</li></ul>';
  h+='<p style="color:var(--faint);font-style:italic;font-size:13px;margin-top:16px;">Mis à jour le 31 décembre 2026.</p>';
  h+='</div>';


  return h+'</div>';
}

if (typeof module !== 'undefined' && module.exports) module.exports = npRulesContent;

function initRulesNavigation(panel){
  var menu=document.getElementById('hrp-section'), progress=document.getElementById('hrp-progress');
  var next=document.getElementById('hrp-next');
  var headings=Array.from(panel.querySelectorAll('.rsec h2'));
  var titles=['Préambule','Hors roleplay','Roleplay','Sanctions','Dispositions','Glossaire','Mentions légales','Confidentialité'];
  headings.forEach(function(heading,index){
    var title=titles[index] || heading.textContent;
    menu.add(new Option((index+1)+'/'+headings.length+' · '+title, String(index)));
  });
  // Use layout offsets so the entrance animation cannot change the active chapter.
  function position(heading){
    var distance=0;
    for(var el=heading;el&&el!==panel;el=el.offsetParent) distance+=el.offsetTop;
    return distance;
  }
  function update(){
    var last=0;
    var top=panel.scrollTop+parseFloat(getComputedStyle(panel).paddingTop)+2;
    headings.forEach(function(heading,index){
      if(position(heading)<=top) last=index;
    });
    menu.selectedIndex=last;
    var title=last===headings.length-1 ? 'Revenir au début' : 'Section suivante';
    if(next.textContent!==title) next.textContent=title;
    progress.value=100*panel.scrollTop/Math.max(1,panel.scrollHeight-panel.clientHeight);
  }
  function navigate(){
    panel.scrollTop=menu.selectedIndex ? position(headings[menu.selectedIndex])-parseFloat(getComputedStyle(panel).paddingTop) : 0;
    if(panel.parentElement.querySelector('.hrp-actions').getBoundingClientRect().bottom>innerHeight){
      menu.closest('nav').scrollIntoView({block:'start',behavior:'instant'});
    }
    update();
  }
  menu.onchange=navigate;
  next.onclick=function(){
    menu.selectedIndex=(menu.selectedIndex+1)%headings.length;
    navigate();
    panel.focus({preventScroll:true});
  };
  panel.addEventListener('scroll',update,{passive:true});
}
