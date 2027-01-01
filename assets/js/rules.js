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
    h+='<li>En cas de conflit, ouvre un ticket privé auprès du staff.</li></ul>';
    h+='<p>Dans les salons RP suivis, le bot peut mettre ta fiche à jour sans <code>/mj</code>. Certains extraits peuvent être traités par une IA. <a href="/confidentialite/" target="_blank" rel="noopener">Comprendre le suivi et tes droits (nouvel onglet)</a>.</p></div>';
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
  h+='<p><strong>Serments</strong> ouvre directement l’arbre, tout comme <strong>Les Serments</strong> sur l’accueil public. Vous pouvez y copier le lien d’une branche. Le MJ valide votre choix sur Discord.</p>';
  h+='<ul>';
  h+='<li>Le Serment reconnaît son porteur — ce lien est narrativement immuable et ne peut être ignoré en RP.</li>';
  h+='<li>Nul ne peut s\'approprier le Serment d\'un autre, même temporairement. L\'arme d\'un Serment qui ne vous appartient pas ne répond pas.</li>';
  h+='<li>À la mort d\'un personnage, son arme de Serment disparaît instantanément et sans trace.</li>';
  h+='<li>L’expérience du personnage fait progresser ses statistiques et ses techniques. Une branche de Serment basique peut être reconnue dès le niveau 2. Vous pouvez utiliser uniquement les capacités acquises sur votre fiche.</li>';
  h+='<li>Au niveau 1, vous avez <strong>30 PV, 50 EP et 20 EM</strong>. Chaque niveau gagné ajoute à ces réserves les gains de votre Serment.</li>';
  h+='<li><strong>À chaque niveau gagné, vous infligez plus de dégâts.</strong> Une attaque ordinaire inflige les dégâts de base de l’arme du Serment plus votre niveau. Chaque technique offensive suit sa propre progression linéaire dès son acquisition. Le montant affiché inclut déjà le niveau. Chaque technique précise ses coûts et ses effets secondaires.</li>';
  h+='<li>La Résonance et la validation du MJ déterminent les évolutions. Le niveau seul ne confère ni une nouvelle branche ni un nouveau rang. Une technique héritée continue de progresser.</li>';
  h+='</ul>';
  h+='<div class="hlbox">Dans l’arbre, le grand nombre indique le <strong>maximum théorique au niveau choisi</strong>. Le gain par niveau figure juste en dessous. Au niveau 6, le Duelliste atteint <strong>60 PV, 80 EP et 30 EM</strong>. Son arme inflige <strong>17 dégâts</strong> avant défense. Il gagne +6 PV, +6 EP, +2 EM et +1 dégât d’arme par niveau.</div>';
  h+='<p>À distance, l’Élan Tranchant du Duelliste inflige <strong>8, 11, 13 puis 16 dégâts</strong> aux niveaux 2 à 5, avant défense. Quand une technique frappe plusieurs fois, chaque frappe se calcule et se défend séparément.</p>';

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
    {t:"Serment",d:"Lien sacré entre un porteur et son arme liée. Le Serment reconnaît son porteur. Les dégâts de ses techniques offensives progressent à chaque niveau du personnage."},
    {t:"Arme du Serment",d:"Manifestation physique du lien entre le porteur et son Serment. Elle peut être invoquée ou renvoyée à volonté (1 EM). Elle ne peut pas être maniée par quelqu\'un d\'autre. À la mort du porteur, elle disparaît instantanément."},
    {t:"Progression linéaire",d:"Chaque technique offensive acquise gagne des dégâts à chaque niveau. Le jeu calcule la valeur au niveau actuel et arrondit à l’entier le plus proche, vers le haut en cas d’égalité. Les défenses et les effets de combat s’appliquent ensuite."},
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


  // Les deux derniers chapitres et les pages publiques partagent le même texte.
  h+='<div class="rsec"><h2>Mentions légales et transparence du site</h2>'+npLegalNotice()+'</div>';
  h+='<div class="rsec"><h2>Politique de confidentialité</h2>'+npPrivacyNotice()+'</div>';
  return h+'</div>';
}

// Seules les coordonnées destinées à être rendues publiques figurent ici.
const npEditor = 'Sacha Degouzon';
const npRightsEmail = 'sachad.d91@gmail.com';
function npRightsContact() {
  return '<a href="mailto:'+npRightsEmail+'">'+npRightsEmail+'</a>';
}

function npLegalNotice(){
  return `
    <div class="hlbox"><strong>Nuages Polaires</strong> est un jeu de rôle textuel sur Discord. Le Compagnon permet de découvrir le jeu, de lire sa fiche et de suivre son aventure.</div>
    <h3>Éditeur et directeur de la publication</h3>
    <p>${npEditor} édite ce site à titre personnel et non professionnel. Il est responsable des traitements de données du Compagnon.</p>
    <h3>Contact et signalement</h3>
    <p>Pour signaler un contenu, demander son retrait ou exercer vos droits, écrivez à ${npRightsContact()}. Vous pouvez le faire sans compte et sans accès à Discord.</p>
    <p>Précisez la page ou le salon, la date approximative et le motif de votre demande. Ajoutez votre pseudo si cela nous aide à vous retrouver. N’envoyez ni mot de passe, ni code de connexion, ni pièce d’identité spontanément.</p>
    <h3>Hébergement et stockage</h3>
    <p><strong>Netlify, Inc.</strong> héberge le site, ses fonctions et les fichiers temporaires de publication. Son adresse est 101 2nd Street, San Francisco, CA 94105, États-Unis. Téléphone <a href="tel:+14156911573">+1 415 691 1573</a>. <a href="https://www.netlify.com/legal/terms-of-use/">Coordonnées de Netlify</a>.</p>
    <p>La base de jeu utilise PostgreSQL via <a href="https://neon.com/platform-terms">Neon</a> (Neon, LLC, groupe Databricks). Adresse de contact du groupe Databricks, Inc., 160 Spear Street, Suite 1300, San Francisco, CA 94105, États-Unis.</p>
    <h3>Textes, images et contributions</h3>
    <p>Les créations originales restent la propriété de leurs auteurs respectifs. Avant de partager un portrait, un récit ou une vidéo, vérifiez que vous en avez le droit et que les personnes identifiables ont donné leur accord. Pour réutiliser une œuvre, respectez sa licence, les autorisations de l’auteur et les exceptions prévues par la loi.</p>
    <p>Les polices Cinzel, Cormorant Garamond et Manrope sont fournies sous licence libre SIL Open Font License. Consultez les licences de <a href="/assets/fonts/OFL-Cinzel.txt">Cinzel</a>, <a href="/assets/fonts/OFL-Cormorant-Garamond.txt">Cormorant Garamond</a> et <a href="/assets/fonts/OFL-Manrope.txt">Manrope</a>.</p>
    <p>Consultez le <a href="/reglement/">règlement du jeu</a>, la <a href="/confidentialite/">politique de confidentialité</a> et les informations sur les <a href="/cookies/">cookies et le stockage local</a>.</p>`;
}

function npPrivacyNotice(){
  return `
    <div class="hlbox"><strong>Votre personnage et vous.</strong> Le Compagnon relie le jeu sur Discord à votre fiche. Dans les salons de jeu suivis, le bot peut lire vos actions et modifier la fiche sans commande <code>/mj</code>. Certains extraits peuvent être traités par une intelligence artificielle.</div>
    <h3>Qui contacter ?</h3>
    <p>${npEditor}, éditeur du Compagnon, est responsable du traitement. Écrivez à ${npRightsContact()} pour toute question ou demande, même sans compte. <a href="/mentions-legales/#contact">Comment faire un signalement</a>.</p>
    <h3>Compte et connexion</h3>
    <p>La consultation des pages publiques est libre. L’accès à l’espace joueur nécessite un pseudo et un mot de passe. Le Compagnon utilise le pseudo et une empreinte sécurisée du mot de passe pour fournir l’accès demandé. L’inscription classique ne demande ni nom civil, ni téléphone, ni e-mail.</p>
    <p><strong>Discord et Google sont facultatifs.</strong> En choisissant un fournisseur, vous lui transmettez une demande de connexion et les données techniques de votre navigateur. Discord donne accès à l’identité du compte, Google au profil de base. Le Compagnon conserve pour la connexion une empreinte de l’identifiant stable, le nom du fournisseur et la référence du compte. Il ne conserve ni les jetons du fournisseur, ni sa photo de profil, son nom ou son e-mail.</p>
    <p>Pour retirer ce mode de connexion, ouvrez <strong>Mon compte → Autres modes de connexion</strong>. La liaison du personnage au bot de jeu est distincte. Pour la faire retirer, contactez l’équipe.</p>
    <h3>Quelles actions sur Discord arrivent sur la fiche ?</h3>
    <p>Pour faire fonctionner le jeu demandé, le Compagnon utilise les informations de votre fiche, les actions jouées et les décisions du maître de jeu (MJ). Les joueurs concernés peuvent voir les éléments partagés dans une scène, par exemple un effet de combat. Les dossiers de suivi sont réservés aux membres habilités de l’équipe.</p>
    <ul>
      <li><strong>Salons suivis.</strong> Lorsque le suivi est actif, le bot consulte plusieurs fois par minute les nouveaux messages des salons RP sélectionnés. Seuls les messages de jeu écrits une fois le suivi actif et le personnage lié à son auteur peuvent alors alimenter automatiquement son dossier, même sans <code>/mj</code>.</li>
      <li><strong>Contenu.</strong> Le dossier peut associer le texte, les identifiants Discord de l’auteur, du message et du salon, la date, le portrait, les paroles, les émotions exprimées et les relations du personnage. Sa position sur la carte est fictive. Le jeu ne demande pas votre position GPS.</li>
      <li><strong>Hors jeu.</strong> Un filtre cherche à exclure les messages hors rôle (HRP). Il peut se tromper. Une scène préparée manuellement peut aussi contenir les propos de participants sans fiche liée. Évitez les renseignements personnels ou sensibles dans les salons de jeu.</li>
      <li><strong>Aide par IA.</strong> Si elle est activée, l’équipe peut utiliser l’API d’OpenAI pour classer une action, produire un résumé ou préparer une réponse. Des extraits de scène, des noms de personnages, des fiches, des souvenirs et des consignes de jeu peuvent alors lui être transmis.</li>
    </ul>
    <p>En mode autonome, NP peut répondre directement dans le salon, sans relecture par l’équipe. Il indique si une action déclarée est réalisable ou en décrit le résultat immédiat. Chaque joueur garde le choix de ses gestes et de ses réactions. Les actions reconnues peuvent modifier les blessures, les ressources, le butin, l’équipement, l’expérience, le Serment ou la position du personnage. Ces effets concernent la partie. Vous pouvez demander à l’équipe une vérification humaine et une correction en indiquant le message concerné.</p>
    <h3>Pourquoi ces données sont-elles utilisées ?</h3>
    <ul>
      <li><strong>Jouer et gérer son compte.</strong> L’accès, la sauvegarde du personnage, l’inventaire et le suivi des actions nécessaires à la partie reposent sur l’exécution du service demandé. Sans liaison au bot, les messages ne sont pas automatiquement associés à votre fiche.</li>
      <li><strong>Préserver la cohérence des scènes.</strong> Le suivi narratif complémentaire, y compris les extraits de groupe et l’aide à la rédaction, repose sur l’intérêt légitime de l’équipe à assurer la continuité de la partie. Vous pouvez vous y opposer pour des raisons tenant à votre situation.</li>
      <li><strong>Assistance.</strong> Pour une invitation ou une récupération d’accès, les administrateurs ont besoin de votre nom d’utilisateur Discord et, en cas de récupération, de votre pseudo. Le type et la date de la demande leur permettent d’y répondre. Ces démarches se font à votre initiative, pour préparer ou exécuter le service.</li>
      <li><strong>Sécurité et modération.</strong> L’intérêt légitime de protéger les joueurs et les comptes justifie la limitation des tentatives et la journalisation des actions sensibles. Ces traces peuvent comprendre l’adresse IP, le navigateur, l’origine de la requête, le pseudo, le rôle, l’action et l’heure.</li>
      <li><strong>Demandes de droits.</strong> Pour respecter nos obligations légales, nous utilisons les coordonnées et informations que vous transmettez pour traiter la demande, vérifier si nécessaire votre identité et justifier la réponse.</li>
    </ul>
    <h3>Qui peut recevoir des données ?</h3>
    <p>Les administrateurs, MJ et modérateurs y accèdent selon leurs attributions. Les publications envoyées via HoriBot sont visibles des destinataires du salon choisi par l’équipe. Les messages et fichiers publiés sur Discord suivent aussi les règles de cette plateforme.</p>
    <p>Netlify fournit le site, ses fonctions et le stockage de fichiers. Neon fournit la base de jeu. Discord intervient pour les échanges avec le bot. Google et Discord interviennent pour la connexion si vous les choisissez. L’ouverture d’une image hébergée par Imgur lui communique notamment l’adresse IP du navigateur. Les demandes par e-mail transitent par Gmail.</p>
    <p>Ces services, dont OpenAI lorsque l’assistance est activée, peuvent traiter des données hors de l’Espace économique européen, notamment aux États-Unis. La décision d’adéquation européenne pour les États-Unis couvre uniquement les organismes certifiés pour les traitements concernés. En dehors de ce cadre, les garanties dépendent du prestataire et du contrat. Netlify et OpenAI décrivent notamment le recours aux clauses contractuelles types de la Commission européenne. Pour connaître les destinations et obtenir une copie des garanties applicables, écrivez à ${npRightsContact()}.</p>
    <p>Consultez les informations de <a href="https://www.netlify.com/privacy/">Netlify</a>, <a href="https://neon.com/privacy-policy">Neon</a>, <a href="https://discord.com/privacy">Discord</a>, <a href="https://policies.google.com/privacy?hl=fr">Google</a>, <a href="https://imgur.com/privacy">Imgur</a> et <a href="https://openai.com/fr-FR/policies/data-processing-addendum/">OpenAI</a>.</p>
    <h3>Combien de temps ?</h3>
    <ul>
      <li><strong>Compte et fiche.</strong> Jusqu’à la suppression du compte. Les moyens de connexion externes sont effacés lors de leur dissociation ou à la suppression du compte. Un accès temporaire de réinitialisation expire au bout d’une heure.</li>
      <li><strong>Assistance à la connexion.</strong> Les demandes sont effacées à leur clôture. Celles encore ouvertes expirent après sept jours et sont retirées à la prochaine utilisation de la file.</li>
      <li><strong>Sécurité.</strong> Les tentatives sont limitées sur quinze minutes, avec nettoyage lors des requêtes. Le journal d’audit conserve jusqu’aux 1 000 derniers événements. La durée dépend de l’activité.</li>
      <li><strong>Partie.</strong> Le journal et les archives de jeu sont plafonnés respectivement à 500 et 50 entrées. Les liaisons au bot, dossiers RP, souvenirs et brouillons restent conservés jusqu’à leur retrait par l’équipe. Aucune échéance automatique générale n’est appliquée.</li>
      <li><strong>Vidéos de l’équipe.</strong> Les fragments envoyés à HoriBot sont utilisables pendant quinze minutes. Ils sont retirés à la récupération du fichier. Un transfert interrompu peut laisser des fragments jusqu’à leur remplacement ou leur effacement.</li>
      <li><strong>Correspondance.</strong> Le temps de traiter la demande, puis, si nécessaire, de justifier la réponse ou de gérer une contestation.</li>
    </ul>
    <div class="hlbox"><strong>Supprimer votre compte</strong> retire votre compte, sa fiche et ses connexions externes. Les messages Discord, la liaison au bot de jeu, les dossiers RP, les souvenirs, les archives, les sauvegardes et les journaux suivent des circuits distincts. Pour demander aussi leur examen ou leur effacement, écrivez à ${npRightsContact()}.</div>
    <h3>Vos droits</h3>
    <p>Vous pouvez demander l’accès à vos données, leur rectification, leur effacement ou la limitation de leur traitement, ainsi que leur portabilité lorsque les conditions sont réunies. Vous pouvez vous opposer aux traitements fondés sur l’intérêt légitime pour des raisons tenant à votre situation. Quand un traitement repose sur votre consentement, vous pouvez le retirer à tout moment pour l’avenir.</p>
    <p>Indiquez les données concernées et, si utile, votre pseudo ou la date d’une scène. Si votre identité est incertaine, nous pourrons vous demander des précisions proportionnées. Nous répondons sous un mois à compter de la réception. En cas de demandes nombreuses ou complexes, nous pouvons prolonger ce délai de deux mois en vous expliquant pourquoi dans le premier mois.</p>
    <p>Vous pouvez <a href="https://www.cnil.fr/fr/plaintes">adresser une réclamation à la CNIL</a>. Pour les informations enregistrées sur votre appareil, consultez la page <a href="/cookies/">Cookies et stockage local</a>.</p>`;
}

function npCookieNotice(){
  return `
    <div class="hlbox"><strong>À quoi sert le stockage sur votre appareil ?</strong> Il maintient votre connexion et mémorise vos choix de lecture. Le Compagnon n’intègre pas de traceur publicitaire ni de mesure d’audience marketing.</div>
    <h3>Cookies de connexion</h3>
    <ul>
      <li><strong><code>np_session</code></strong> maintient votre connexion pendant la session du navigateur, ou jusqu’à 30 jours si vous choisissez de rester connecté. La déconnexion le retire. Votre navigateur peut restaurer la session au redémarrage.</li>
      <li><strong><code>__Host-np_oauth</code></strong> protège l’aller-retour vers Google ou Discord lorsque vous choisissez la connexion externe. Il expire au bout de dix minutes au maximum.</li>
    </ul>
    <p>Ces cookies techniques sont transmis en HTTPS et ne sont pas lisibles par les scripts de la page. Les bloquer peut empêcher la connexion. Les pages publiques restent lisibles sans compte.</p>
    <h3>Préférences et brouillons</h3>
    <p>Le stockage local du navigateur conserve notamment le thème, les préférences de lecture, le dernier onglet, le choix de mémoriser la connexion et des contenus publics en cache. Pour éviter de rejouer automatiquement une découverte de l’Atlas, le navigateur mémorise la version déjà vue de chaque région sur l’accueil public. Ce repère ne contient pas d’identifiant de compte ou d’appareil. Ces éléments peuvent rester jusqu’à leur remplacement ou à la suppression des données du site. Après connexion, le thème validé et les découvertes de l’Atlas déjà vues peuvent être associés au compte. Ces repères de lecture ne déplacent pas votre personnage.</p>
    <p>Les brouillons du journal des personnes habilitées à écrire utilisent le stockage de session de l’onglet. Ils sont normalement effacés à sa fermeture.</p>
    <p>Pour les membres de l’équipe qui utilisent le studio d’annonces HoriBot, le navigateur peut mémoriser le dernier modèle choisi et enregistrer les brouillons, y compris les visuels ajoutés, dans sa base locale IndexedDB. Ils restent sur l’appareil jusqu’à leur remplacement ou à l’effacement des données locales.</p>
    <h3>Effacer ces données</h3>
    <ol><li>Déconnectez-vous du Compagnon, surtout sur un appareil partagé.</li>
      <li>Dans les réglages de confidentialité de votre navigateur, ouvrez la liste des données des sites.</li>
      <li>Recherchez le domaine du Compagnon puis supprimez ses cookies et données locales. Vous risquez de perdre vos préférences locales et les brouillons non enregistrés.</li></ol>
    <p>Votre fiche et votre compte restent sur le serveur. Consultez la <a href="/confidentialite/">politique de confidentialité</a> pour exercer vos droits ou <a href="/mentions-legales/#contact">contacter l’éditeur</a>.</p>`;
}

npRulesContent.cookies = npCookieNotice;
npRulesContent.legal = npLegalNotice;
npRulesContent.privacy = npPrivacyNotice;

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
