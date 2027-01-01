# Activer le panel MJ de Nuages Polaires

Dans **Équipe → Panel MJ**, les MJ et administrateurs suivent les personnages et relisent les propositions du Veilleur. La préparation des scènes est automatique pour les comptes liés dans les salons et fils suivis. La commande `/mj` reste disponible pour intervenir immédiatement, préciser une consigne ou choisir un groupe. Les commandes manuelles et annonces de Serment conservent leur parcours de relecture.

## Mode autonome

Dans **Veille des scènes**, un administrateur choisit **Activer le MJ autonome**. Les nouvelles scènes des salons suivis deviennent autonomes. Les anciens brouillons restent privés. **Repasser en validation manuelle** coupe les prochaines publications automatiques, y compris les préparations encore en cours avant la dernière vérification. La collecte des statuts RP continue.

- Un personnage lié peut agir en RP sans commande. Une blessure explicite est prise en compte à la lecture. NP ne répond pas à la place d’un autre joueur. En cas d’ambiguïté entre deux groupes, la veille attend la suite.
- Après ouverture et fouille, le contenu dépend de la réserve, de la trousse, des provisions, de l’armurerie ou du sac exploré. Certaines récoltes donnent de l’eau, du bois ou des plantes. Résoudre un obstacle déjà établi par le passage précédent peut donner de l’expérience sans objet. Le récit du joueur et la narration générée ne fixent jamais le nombre de points.
- Le serveur accorde 1 à 5 XP pour une action admissible, avec un lot par personnage sur quinze minutes, tous salons confondus. Il ne distribue pas de doublon d’un objet déjà dans le sac. Le délai ne bloque pas l’habillage. Un geste explicite peut mettre ou retirer une pièce de tête, de torse ou de jambes si elle est disponible. L’arme reste protégée.
- Une tentative, un dialogue, une négation ou une action ambiguë ne suffit pas à gagner un objet. Les règles couvrent un catalogue limité. Le modèle rédige les autres réactions du monde et peut laisser les joueurs poursuivre. Les changements importants du monde ou des PNJ ne sont pas approuvés automatiquement.
- Avant l’envoi, le serveur vérifie à nouveau la scène, le dernier RP, les liaisons et le mode actif. Les changements de jeu et le reçu sont inscrits ensemble après confirmation de Discord. Un envoi incertain ne part pas une seconde fois. L’historique identifie les réponses de **MJ autonome**.

## Veille des scènes

1. Dans **Dossiers → Suivi Discord**, un administrateur lie les comptes et sélectionne chaque salon ou fil RP. Le suivi déjà configuré continue au prochain message admissible. Les anciens messages ne déclenchent aucune génération lors de la mise à jour.
2. Le Veilleur regroupe les fragments. Une lecture réussie doit confirmer au moins **8 secondes de calme** depuis la collecte du dernier RP admissible dans le salon. Une file chargée, les limites de Discord ou une panne peuvent allonger le délai.
3. Si un PNJ doit répondre, qu’une action demande un résultat observable ou qu’un arbitrage est attendu, le Veilleur prépare un passage. En mode autonome, NP publie les réponses admissibles et applique les changements autorisés sans passer par le panel. Si un autre joueur doit décider, il laisse la scène **En suspens**. La prochaine contribution RP relance l’examen. Une minute sans nouveau message ne déclenche aucun nouvel appel IA pour cette scène.
4. Dans **À traiter**, filtre les états, recherche un personnage ou un salon, puis vérifie la provenance et le dernier RP. Déplie **Veille des scènes** pour consulter la dernière lecture et les salons en attente. L’indicateur de configuration ne garantit pas la disponibilité des services externes.
5. En mode manuel, relis le passage, les messages et le repère privé. Tu peux modifier, demander une variante, sauvegarder ou archiver. **Vérifier l’envoi** présente le texte et les effets prévus. **Valider et envoyer sur Discord** est la seule action qui autorise la publication. Le repère, les sources et les scores restent privés.

Une nouvelle contribution du même groupe rend le brouillon automatique précédent obsolète. La nouvelle proposition le remplace dans la file et le texte déjà enregistré reste dans **Historique**. En cas de modification locale, copie ta version avant de changer de scène. Si la liaison change, si le suivi s’arrête ou si un message source est supprimé du dossier, la publication de la proposition concernée est bloquée. Juste avant d’envoyer un passage automatique validé, le serveur relit aussi les messages arrivés depuis le dernier relevé. En cas de doute, vérifie le salon. Les modifications et suppressions de messages sur Discord après collecte restent à corriger manuellement dans le dossier.

La détection utilise les groupes déjà établis et respecte une demande manuelle ciblée. Dans un salon où deux scènes s’entremêlent, le Veilleur peut demander de préciser le groupe. Utilise alors des fils distincts ou `/mj groupe:Iris, Nils`. Une demande manuelle plus récente pour la même scène garde la priorité. Une annonce de Serment conserve son propre parcours de validation.

**En cas d’erreur**, vérifie l’accès du bot et la configuration IA. **Relancer la préparation** permet de reprendre une génération échouée. Après un envoi incertain, vérifie Discord avant toute nouvelle demande manuelle. Le Veilleur ne rejoue jamais automatiquement cet envoi.

## Mémoire du monde

Dans **Équipe → Panel MJ → Monde**, les MJ et administrateurs partagent un registre par serveur Discord. Les quinze lieux reprennent les identifiants de l’Atlas. Le Veilleur utilise en priorité le lieu associé au salon ou au fil dans **Dossiers → Suivi Discord**. En détection automatique, il reconnaît un nom entier comme « la-taverne ». « Près de la taverne » reste sans correspondance. On peut associer plusieurs fils au même lieu. Le registre laisse les positions, les découvertes de l’Atlas et les droits des joueurs inchangés.

### Faire vivre un lieu

1. Dans **Lieux**, sélectionne la Taverne puis **Ajouter un fait**. Renseigne la rubrique « Accès au sous-sol » et le fait « Une chaîne ferme la trappe derrière le comptoir. » Choisis **Visible en scène** si les personnages présents peuvent le constater. Après confirmation, les prochains brouillons de ce lieu en tiennent compte. Aucun message ne part sur Discord.
2. À la prochaine scène, déplie le lieu pour voir les faits retenus par le Veilleur. Il peut signaler une incohérence, par exemple si quelqu’un descend directement au sous-sol. **Ouvrir la fiche du lieu** donne accès au registre complet.
3. Relis et corrige le passage puis choisis **Vérifier l’envoi**. Le Veilleur examine ce texte final. Une proposition comporte un extrait et, en cas de remplacement, l’état actuel de la rubrique. Les détails mineurs sont présélectionnés. Les changements importants, remplacements, corrections et ajouts manuels demandent une décision explicite pour chacun. Le jour RP est facultatif.
4. Si la chaîne cède, confirme le remplacement du fait. **Écarter** laisse le texte du message intact. Pour retrancher aussi la phrase du passage, choisis **Retour**, corrige le texte puis vérifie à nouveau. Si une alerte apparaît ou si l’analyse est indisponible, complète les faits à la main et confirme ta relecture.
5. Seul **Valider et envoyer sur Discord** autorise la publication. Le registre reçoit les changements retenus après confirmation de l’envoi par Discord, en même temps que les souvenirs et les statuts applicables. Un refus ou un envoi incertain laisse le lieu inchangé. En cas de doute, vérifie le salon avant de corriger le registre à la main.

Si un autre groupe a modifié ce lieu entre-temps, la publication du brouillon devenu obsolète est bloquée. Copie les passages à conserver, puis choisis **Réexaminer la scène** pour préparer un nouveau texte. Deux MJ ne peuvent pas valider simultanément deux états concurrents du même lieu.

### Secrets, décisions et chronologie

- **Secrets** conserve les faits **À découvrir**, **Personnages choisis** et **Secret MJ**. La liste des personnages informés est un repère pour les MJ. Ces faits, leurs indices et leurs conditions restent hors des données du monde envoyées au modèle. **Préparer un indice** permet de créer un fait visible distinct après relecture. Le secret reste privé.
- **À arbitrer** rassemble les suites prévues et les changements déjà accomplis par des personnages liés dans les salons suivis, même quand le Veilleur laisse jouer. Vérifie la citation et le lieu avant de confirmer, corriger ou écarter. La validation dans le registre est indépendante de Discord. Une proposition RP en attente cesse d’être utilisable si son message est retiré du dossier, si la liaison change ou si le suivi s’arrête.
- **Prévoir une suite** conserve un rappel, son éventuel déclencheur et son jour RP. L’écoulement du temps réel ne déclenche aucune conséquence. Le MJ décide du moment où le fait entre en vigueur.
- **Chronologie** présente les 200 dernières entrées du serveur, avec filtres par lieu et type et recherche par texte, personnage ou jour RP. Les secrets sont masqués par défaut. Les corrections conservent les anciennes versions. **Retirer** archive un fait et le sort du contexte actif. Un fait déjà validé reste dans le registre si sa source est ensuite retirée du dossier. Corrige-le ou retire-le aussi dans **Monde**.

La détection reste une aide à la relecture. Elle peut ignorer une phrase ambiguë ou une reformulation éloignée de sa citation. Le contexte retient au plus 12 faits visibles dans une enveloppe de 3 000 caractères, en privilégiant les mots de la scène et les faits récents. L’analyse d’une scène peut proposer jusqu’à trois observations RP. L’aperçu final accepte jusqu’à cinq faits. On peut compléter le registre directement.

Le serveur crée les tables privées au premier accès. Inclure `np_mj_world_places`, `np_mj_world_events`, `np_mj_world_secrets` et `np_mj_world_proposals` dans les sauvegardes avec les dossiers et `np_mj_drafts`. Une sauvegarde de `np_store` seul ne couvre pas le registre. Aucun nouveau jeton ni accès Discord supplémentaire n’est requis.

## PNJ persistants

Dans **Équipe → Panel MJ → PNJ**, les MJ et administrateurs partagent un registre privé par serveur. **Fiches** permet de retrouver un personnage par son nom ou son lieu. **À arbitrer** réunit les propositions tirées du RP. **Chronologie** présente les 300 dernières entrées du serveur, y compris les rencontres mentionnées dans une narration publiée.

### Créer un premier PNJ

1. Choisis **Créer un PNJ**. Pour essayer, imagine Mérén, marchand itinérant à la Taverne. Sélectionne un médaillon, son importance et son état. Dans **Voix et gestes**, écris « Compte ses pièces entre deux phrases. Vouvoie même ses amis. » Précise son objectif du moment. Le registre démarre vide.
2. Dans **Relations**, décris son attitude envers Iris et sa raison. Par exemple, « Prudent » et « Iris lui a rendu sa bourse sans expliquer où elle l’avait trouvée. » Ce lien va de Mérén vers Iris. Il ne dicte aucune réaction à Iris.
3. Dans **Souvenirs**, distingue une observation, des propos rapportés, une croyance, un mensonge ou une promesse. Si Iris accuse Nils d’un vol, enregistre « Iris accuse Nils » comme propos rapportés. La culpabilité de Nils reste à établir. Pour conserver une note privée, laisse l’autorisation du Veilleur décochée.
4. Dans **Secrets**, réserve le détail sensible au **Secret MJ**. Seul l’**Indice autorisé** peut orienter le Veilleur. Par exemple, « Mérén pose la main sur son collier quand on évoque le port. » Laisse l’indice vide pour garder le silence.

Chaque modification confirmée dans le registre prend effet sans publication sur Discord. Une fiche peut contenir 100 relations et 150 souvenirs. **Verrouiller la fiche** laisse le PNJ intervenir avec ses acquis et réserve les changements aux MJ. Un PNJ disparu ou décédé reste consultable et sort des intervenants possibles.

### Relire une rencontre

Pour un salon ou un fil associé à un des quinze lieux de l’Atlas, le Veilleur recherche les noms cités, un rôle sans ambiguïté ou la suite d’un échange avec le même groupe. Déplie les **PNJ** de la scène pour vérifier les éléments retenus. **PNJ du lieu** ouvre le registre. Un homonyme, une présence contradictoire ou un témoin mal identifié mérite une vérification manuelle.

- **Pendant la veille**, le Veilleur peut signaler jusqu’à trois changements attestés par des extraits de RP, même s’il laisse jouer. Il peut aussi proposer une fiche pour un personnage nommé qui revient ou prend un engagement. Dans **À arbitrer**, vérifie la source et confirme, corrige ou écarte la proposition. Une source retirée du dossier, une liaison modifiée ou un suivi interrompu invalide les propositions concernées.
- **Avant l’envoi**, choisis **Vérifier l’envoi**. Le Veilleur analyse le passage final et présente jusqu’à trois conséquences pour les PNJ, à côté des faits du lieu. Un souvenir ordinaire ou une nuance mineure de relation peut être présélectionné. Confirme ou écarte individuellement les décisions importantes, dont les créations, promesses, ruptures, changements d’objectif, révélations, déplacements et changements d’état. Une correction exige aussi ta validation. Écarter une conséquence laisse la phrase intacte. Pour la retirer, reviens au texte et vérifie-le de nouveau.
- **Après ton accord**, seul **Valider et envoyer sur Discord** autorise la publication. Le registre applique les changements retenus à réception de la confirmation de Discord, avec les effets du lieu et des personnages. Un refus ou un envoi incertain laisse ces changements en attente de vérification humaine. Vérifie le salon avant toute correction. Si les fiches du lieu ont changé pendant la relecture, copie ton texte puis choisis **Réexaminer la scène**.

### Ce que le Veilleur peut reprendre

Le contexte retient au plus six PNJ et cinq souvenirs autorisés par PNJ, avec priorité aux promesses. Un souvenir autorisé sans destinataire peut guider une scène publique. Un souvenir lié à un personnage exige un tête-à-tête détecté avec lui. La détection des témoins repose sur les auteurs, le groupe et le texte.

Dans **Conséquences pour les PNJ**, décoche le rappel pour conserver un souvenir dans le registre sans le transmettre au Veilleur. La mention **Privé MJ** apparaît. Une révélation est privée par défaut. Ce réglage porte sur les rappels futurs de la fiche. Relis le passage destiné à Discord pour retirer toute phrase confidentielle avant l’envoi.

Les fiches enrichissent les appels de préparation et de vérification existants. Elles peuvent augmenter la quantité de texte traitée. Le serveur crée les tables privées au premier accès. Inclure `np_mj_npcs`, `np_mj_npc_events`, `np_mj_npc_proposals` et `np_mj_npc_scopes` dans les sauvegardes du panel. Aucun accès Discord supplémentaire n’est nécessaire.

## Essayer le panel

Quand le panel est vide, **Essayer une scène** ouvre une conversation fictive au pied d’un phare. Modifie le texte puis choisis **Aperçu de l’essai** et **Simuler l’envoi**. Ouvre **Mémoire des personnages** et passe d’Iris à Nils pour voir ce que chacun retient. **Quitter l’essai** efface les souvenirs fictifs et le brouillon local.

## Relier le serveur Discord

1. Dans le [portail développeur Discord](https://discord.com/developers/applications), ouvre l’application du compagnon ou crée-la. Dans **General Information**, relève **Application ID** et **Public Key**.
2. Dans **Bot**, active **Message Content Intent** et récupère le jeton du bot. Dans **Installation**, active **Guild Install** avec les scopes `bot` et `applications.commands`. Utilise le lien d’installation pour ajouter le bot au serveur de jeu.
3. Donne au bot les permissions **Voir le salon**, **Voir les anciens messages** et **Envoyer des messages** dans les salons de RP concernés. Pour jouer dans un fil, accorde également **Envoyer des messages dans les fils** et donne accès au fil. Les joueurs gardent leurs permissions habituelles. La commande exige la permission Discord **Administrateur** de la personne qui la lance.
4. Copie l’identifiant du serveur avec le mode développeur de Discord. Dans les [variables du projet Netlify](https://app.netlify.com/projects/nuages-polaires/configuration/env), renseigne les valeurs du tableau en contexte **Production**, avec accès **Functions**. Marque le jeton du bot et la clé OpenAI comme secrets.

| Variable | Valeur |
| --- | --- |
| `DISCORD_APPLICATION_ID` | Identifiant de l’application Discord |
| `DISCORD_PUBLIC_KEY` | Clé publique de vérification Discord |
| `DISCORD_GUILD_ID` | Identifiant du serveur de jeu |
| `DISCORD_BOT_TOKEN` | Jeton du bot Discord |
| `NP_MJ_OPENAI_API_KEY` | Clé API d’un projet OpenAI avec facturation API active |
| `OPENAI_MODEL` | Analyse et mémoire. Par défaut, `gpt-6-luna` |
| `OPENAI_NARRATION_MODEL` | Narration et variantes du Veilleur. Par défaut, `gpt-6.1-terra` |

5. Redéploie le site sur Netlify pour appliquer les variables aux fonctions. Dans **General Information** sur Discord, colle l’adresse suivante dans **Interactions Endpoint URL**, puis enregistre-la.

   `https://nuages-polaires.netlify.app/.netlify/functions/discord-mj`

6. Connecte-toi au compagnon avec ton compte **admin**. Dans **Équipe → Panel MJ**, ouvre les réglages Discord et IA. Si la configuration est incomplète, le panel indique les variables à corriger. Pour disposer de la commande manuelle facultative, clique sur **Enregistrer /mj sur Discord**. La commande est limitée au serveur configuré. La veille automatique peut fonctionner sans son enregistrement.

Si la commande était déjà installée, enregistre-la à nouveau après le déploiement pour afficher l’option `groupe`.

## Dossiers des personnages

Ouvre **Équipe → Panel MJ → Dossiers** et choisis une fiche. Le portrait, le Serment, le rang, l’expérience et les capacités acquises suivent la fiche du Compagnon. La chronologie réunit les lieux de la campagne. Tu peux filtrer les entrées par rubrique, chercher un mot ou un lieu, puis ouvrir le message source sur Discord si tu as accès au salon. **Souvenirs validés** ouvre la mémoire des scènes publiées.

**Ajouter une note** permet de consigner une apparence, une capacité, une connaissance, une parole, une pensée, une émotion, une relation, une action ou un autre fait. Une tentative peut échouer et un personnage peut mentir. Indique uniquement ce que la fiction établit. Réserve les pensées et les émotions à ce que le joueur a explicitement écrit pour son personnage. Ne consigne aucune interprétation sur la personne réelle.

Les notes manuelles fonctionnent aussi sans Discord. En l’absence de `DISCORD_GUILD_ID`, elles appartiennent à un espace distinct sans serveur. Configurer un serveur ensuite ne les transfère pas. Les dossiers, les liens de compte et les salons sont conservés dans les tables privées `np_mj_dossiers`, `np_mj_bindings` et `np_mj_channels`. Les sauvegardes limitées à `np_store` ne les couvrent pas.

### Accueillir un nouveau joueur

Dans **Premiers pas**, un visiteur peut demander une invitation. Un joueur inscrit retrouve son pseudo et un exemple de ticket pour faire valider sa fiche. Les connexions Google et Discord permettent de revenir sur le site. Le suivi du jeu dépend d’une liaison distincte.

Après validation du personnage, ouvre **Équipe → Personnages → Comptes à lier** en tant qu’administrateur. Choisis le compte et la fiche, puis **Lier les comptes**. Vérifie toi-même l’identité dans le ticket privé et copie l’identifiant numérique du titulaire depuis Discord. Le Compagnon vérifie le format et les associations existantes. Il ne prouve pas à qui appartient le compte.

Choisis **Vérifier**, relis le récapitulatif puis confirme. Si la connexion se coupe, reviens dans **Gérer → Compte, Discord et rôle**. Le dialogue relit les liaisons et propose de terminer celle qui manque. En cas de conflit, vérifie les titulaires avant de poursuivre. Indique ensuite au joueur le fil de son groupe et invite-le à actualiser sa fiche.

### Activer le suivi automatique

Le suivi démarre sans salon ni compte sélectionné. **Seul un administrateur du Compagnon peut les configurer.**

1. Informe les participants des salons concernés, du contenu conservé, des personnes qui y auront accès, du classement par IA et du moyen de demander une correction ou un retrait. Choisis des salons dédiés au RP. Garde le hors-jeu et les informations personnelles ailleurs.
2. Configure le serveur, le jeton du bot et **Message Content Intent**. Pour la lecture seule, le bot a besoin de voir le salon et son historique. L’envoi et l’enregistrement de `/mj` sont indépendants du suivi. Le site doit avoir sa base, son adresse de production `NP_SITE_URL` et son secret de session `NP_JWT_SECRET` d’au moins 32 caractères.
3. Dans le dossier, ouvre **Suivi Discord**. Copie l’identifiant du compte avec le mode développeur de Discord et choisis **Lier le compte** sur la bonne fiche. Un compte correspond à un personnage et réciproquement. Un pseudo, même identique, ne suffit pas pour la collecte.
4. Copie l’identifiant de chaque salon textuel ou fil RP, puis choisis **Suivre le salon**. Le serveur vérifie l’accès du bot et fixe le début de la lecture au dernier message présent, ou à l’heure actuelle si le salon est vide. Sélectionne chaque fil séparément. Le choix vaut pour tous les personnages liés du serveur.
5. Après déploiement, utilise **Actualiser** et consulte **Suivi Discord** pour contrôler la dernière lecture et les erreurs. Aucun historique antérieur à l’activation ou à la liaison n’est importé. Le suivi peut préparer des narrations et des annonces de Serment. Les scènes autonomes peuvent être publiées directement par NP.

### Ce que garde le dossier

Le bot consulte les pages de messages des salons sélectionnés. Il conserve le texte admissible des comptes liés, jusqu’à 4 000 caractères par contribution. Les bots, webhooks et pièces jointes sont écartés. Le même filtre sert au dossier et à `/mj`. Les apartés entre doubles parenthèses, les fins de ligne introduites par `//`, les mentions seules et les relances d’organisation reconnues sont retirés. Un en-tête HRP, OOC ou hors-jeu interrompt le texte conservé jusqu’à une reprise explicite, par exemple `[RP]`. Les pensées entre parenthèses restent possibles. Les liens, adresses électroniques et mentions reconnues sont masqués. Un échange hors jeu sans marqueur peut échapper au filtre.

Si une clé IA est configurée, le modèle d’analyse reçoit les textes filtrés avec les noms des personnages et des références temporaires. Il propose jusqu’à quatre extraits exacts par message, de 320 caractères chacun au maximum. Une citation peut être mal classée ou manquer de contexte. Vérifie la source avant de te fier au classement. Sans clé, les messages restent dans la rubrique **Messages RP** en attente du classement. En cas d’échec, la file est reprise ultérieurement.

**Modifier** corrige une note ou son classement en gardant la citation d’origine. Le message RP importé reste en lecture seule. **Supprimer** sur un message le retire du dossier avec ses observations. Supprimer une observation seule conserve le message. Les suppressions et modifications faites directement sur Discord après la lecture ne sont pas synchronisées. Les opérations du dossier laissent les messages Discord, les passages déjà rédigés et les souvenirs validés intacts. Vérifie-les séparément si un retrait les concerne aussi.

**Arrêter le suivi** suspend la lecture du salon pour tous. **Délier le compte** interrompt la collecte de ce personnage. L’historique reste consultable par le MJ. Les analyses en attente concernées sont annulées et les résultats tardifs ignorés. Une requête déjà transmise ne peut plus être retirée. Réactiver le salon repart du dernier message présent sans rattraper la pause.

### Résonance du Serment

Ouvre **Équipe → Panel MJ → Dossiers → Résonance** et sélectionne un personnage. Chaque nouveau message RP admissible d’un compte lié dans un salon ou un fil suivi entre dans l’analyse, même sans commande. Les salons déjà suivis continuent à partir de leur position actuelle. Les anciennes entrées du dossier ne sont pas réanalysées.

Le Veilleur cherche les décisions observables, y compris les décisions sociales. Il peut réunir plusieurs messages pour un seul geste ou distinguer des choix dans une même contribution. Il conserve une citation vérifiable pour chaque choix retenu. Une parole rapportée ou un sujet ambigu peuvent être écartés. Le classement peut manquer un geste ou mal interpréter son contexte.

- Les **dix traits** et les **trois affinités** restent privés. Chaque voie a son propre score sur 100. Les scores peuvent donc dépasser 100 une fois additionnés. Les dix choix les plus récents ont plus de poids. Les citations identiques ne comptent qu’une fois et les résumés répétitifs pèsent de moins en moins.
- Dans **Décisions récentes**, filtre les 40 dernières entrées par voie, trait ou acte fondateur. Déplie une ligne pour lire l’extrait et ouvrir le message source. **Écarter du calcul** et **Réintégrer au calcul** recalculent les scores sur tout l’historique lié. Supprimer un message de la chronologie retire aussi les choix qui s’appuyaient sur ce message. Ces corrections laissent les acquis publiés intacts.
- Le dossier ouvert consulte les changements toutes les 30 secondes quand il est visible. **Actualiser** force une nouvelle lecture. Une analyse en attente suspend la proposition. Les indices d’un style restent propres au Serment qui les a produits.

| Étape | Conditions initiales | Effet après envoi confirmé |
| --- | --- | --- |
| Style | Niveau 2 ou plus, aucun style acquis, poids d’au moins 2 et avance d’au moins 1 | La branche reconnue devient le style du personnage. |
| Évolution | Niveau 10 ou plus, style acquis, 20 décisions significatives, plusieurs scènes, acte fondateur pour la voie dominante, au moins 60 % et 10 points d’avance | Le personnage conserve sa technique, reçoit son arme et sa capacité de niveau 10. Une seconde capacité devient visible au niveau 13. |

Une décision significative pèse au moins 2 sur 4. Un acte fondateur exige un coût ou un risque explicite et un poids d’au moins 3. Deux salons distincts ou un intervalle d’au moins 30 minutes entre décisions significatives servent de repère pour les scènes. Les deux styles de chacune des dix familles donnent accès aux trois voies. Les gains de caractéristiques et les règles du simulateur de combat restent ceux de la famille de départ.

Une affinité nette peut suggérer au narrateur un signe discret, comme un reflet sur une lame. L’écriture de la scène reçoit uniquement ce signe pour un personnage présent. Le suivi prépare séparément un brouillon dans **À traiter**, destiné au dernier salon RP suivi du personnage. Une commande de scène ordinaire reste indépendante.

1. **Relire l’annonce** ouvre le texte modifiable. Contrôle le salon, le personnage et l’effet annoncé. Garde son nom et celui de l’acquis dans le texte.
2. **Vérifier l’envoi** montre le message public. **Retour** permet de le modifier. **Archiver** range le brouillon sans publication.
3. **Valider et envoyer sur Discord** déclenche une dernière vérification de la fiche, du suivi et des choix. La fiche change après la confirmation de Discord. En cas d’envoi incertain, vérifie le salon. Une modification concurrente peut demander une correction manuelle, signalée dans le panel.

Les décisions et leurs versions sont dans les tables privées `np_mj_resonance_events` et `np_mj_resonance_state`. Les données de reprise sont dans `np_mj_dossiers` et `np_mj_recognition_scan`. Les annonces restent dans `np_mj_drafts`. Inclure ces tables dans la sauvegarde de la campagne. Seuls les acquis officiels vont sur la fiche. Délier le compte écarte les décisions de cette liaison des calculs futurs.

### Utilisation dans un brouillon

Dans un salon suivi, seuls les personnages liés qui prennent part à la scène peuvent apporter des faits de dossier au Veilleur. Il reçoit jusqu’à trois faits récents par participant dans la limite commune de sept rappels, avec priorité aux souvenirs épinglés. Le texte intégral des sources du dossier, les pensées et les émotions sont exclus de ce rappel. Le RP du salon consulté par la commande reste une source directe de la scène.

Une correction ou une suppression est prise en compte à la relecture et lors d’une variante. Arrêter le suivi du salon du brouillon ou délier le compte invalide les références concernées, même après réactivation. Après un changement de compte, les anciens extraits automatiques restent dans l’historique du MJ et cessent d’alimenter les rappels. Relis toujours le passage rédigé avant publication.

## Première scène

Un personnage lié peut écrire « Je pousse la porte du phare et regarde à l’intérieur. » dans un salon suivi. Au prochain passage après le délai de calme, consulte **À traiter**. Pour une direction précise, lance par exemple `/mj consigne:Décris ce qu’Iris découvre derrière la porte.` Le lien privé de cette commande ouvre le brouillon sur le site.

- Dans **Contexte de la scène**, relis les messages, les extraits des fiches et la dernière réponse du MJ. Les notes en italique expliquent quels éléments ont guidé la proposition initiale. Clique sur le nom d’un intervenant pour ouvrir son message sur Discord.
- Modifie le passage puis utilise **Enregistrer le brouillon** ou le raccourci Cmd+S sur Mac, Ctrl+S sur PC. Pour comparer une autre formulation, ouvre **Proposer une variante avec l’IA**, indique la modification souhaitée puis clique sur **Générer une variante**. Tu gardes la main sur le choix du texte et son enregistrement.
- **Vérifier l’envoi** affiche le salon et le texte complet. **Retour** permet de le corriger. **Valider et envoyer sur Discord** publie uniquement le passage affiché, sous l’identité du bot.
- **Archiver** garde le brouillon dans **Historique** sans l’envoyer. Quand un autre MJ a déjà répondu à la scène, le panel bloque la publication des brouillons dépassés.

## Plusieurs groupes dans un salon

- Si deux scènes se croisent, lance par exemple `/mj groupe:Iris, Nils` pour l’une et `/mj groupe:Ena, Sol` pour l’autre. Utilise les noms complets de personnages liés ou des mentions Discord séparées par des virgules. Pour un homonyme, choisis la mention. Un participant sans liaison peut contribuer par son compte mentionné. Il garde un libellé générique et aucune fiche ne lui est attribuée.
- Le panel affiche le groupe dans la liste, la scène et la confirmation. Seuls ses intervenants alimentent le contexte, les fiches et les rappels. Le message public ne contient aucune étiquette de groupe. Chaque composition reprend sa dernière réponse validée et les contributions ultérieures à sa commande. Deux groupes disjoints gardent leurs brouillons. Une publication invalide les brouillons antérieurs ayant un participant commun et ceux qui concernaient tout le salon.
- Après publication d’un groupe, `/mj` seul recherche la dernière composition attestée pour l’auteur du dernier message RP. Le bot consulte jusqu’à 100 publications du salon et ne reprend aucune composition remplacée. Pour réunir, séparer ou réorienter les participants, précise la nouvelle composition. Le texte de la scène précédente reste à l’écart quand la composition change. Pour un personnage engagé simultanément dans deux scènes, utilise des fils Discord distincts.
- Les fragments successifs d’une prise de parole se lisent ensemble. Les réponses Discord et les mentions renvoient uniquement aux contributions retenues. Le Veilleur tient également compte des réponses implicites, des gestes et des lieux. Il laisse les joueurs décider de leur ordre et de leurs réactions.

**En suspens** signifie qu’un joueur peut encore répondre, que le groupe reste incertain ou que l’échange semble hors jeu. Le panel donne le motif en privé. Aucun passage à envoyer n’est préparé. Le suivi reprend automatiquement les échanges des personnages liés au prochain RP. Pour une scène manuelle hors suivi, relance `/mj` une fois la scène prête. Le Veilleur ne joue jamais pour un absent.

## Conséquences visibles sur la fiche

Lie chaque personnage à son compte Discord dans **Suivi Discord**. La fiche du joueur et son inventaire affichent ses statuts actifs.

**Le Compagnon est en lecture seule pour le rôle joueur.** Le joueur suit les événements, les récits, les statuts, le journal, les objets et l’équipement de son personnage. Il joue sur Discord. Il ne peut pas modifier la fiche, choisir une action ou une blessure, consommer des objets, gérer son équipement ou s’inscrire à un événement depuis le site. Les actions de jeu sont également bloquées par le serveur. La gestion du compte et les préférences d’affichage restent disponibles.

**Quand le MJ répond**, ouvre **Vérifier l’envoi**. La rubrique **Effets sur les fiches** relit le texte final, y compris les corrections et les variantes. Une phrase comme « Iris est blessée à la jambe. » propose **Blessé**. « Iris est guérie. » propose de lever ce statut. Décoche une proposition inexacte ou sélectionne **Ajouter ou modifier un effet** pour préciser le personnage et le statut. Tu peux poser ou lever chacun des treize statuts pour les personnages liés de la scène. Les statuts posés manuellement sur la fiche restent protégés. Seul le texte part sur Discord. Les modifications de fiche sont enregistrées avec la confirmation d’envoi, jamais à l’aperçu, à l’archivage, au refus ou en cas d’envoi incertain.

**Quand un joueur agit sans commande**, seuls les salons suivis et les comptes liés sont admissibles. Une narration directe comme « Je me blesse à la main. » peut poser un préjudice physique sur sa propre fiche. Une contribution de joueur ne peut ni guérir un personnage, ni lui attribuer un avantage, ni modifier un tiers. Une tentative, une négation, une réplique balisée et une hypothèse ne constituent pas une résolution. Le filtre repose sur des formulations simples. Une réplique sans guillemets ni tiret peut être prise pour une narration. Les formulations implicites peuvent lui échapper.

La collecte seule ne change ni le sac, ni l’équipement, ni les ressources, ni l’XP. Le texte Discord et les notes privées restent hors de la fiche. Un ancien message collecté après une guérison ne rétablit pas la blessure. La table privée `np_mj_status_clock` conserve le dernier repère traité par statut et personnage. Corrige le statut sur la fiche si le message est modifié ou supprimé après traitement.

### Sac, équipement et progression

Dans **Vérifier l’envoi**, relis les changements proposés pour les personnages liés du groupe. Les phrases explicites du passage MJ peuvent produire des suggestions déjà cochées. Par exemple, « Iris ramasse une Lanterne. Iris perd 3 PV. Iris gagne 5 XP. » donne trois changements distincts. Les gestes matériels racontés par un joueur restent décochés. Une tentative, un nom ambigu ou une formulation indirecte peuvent laisser la liste vide.

1. Vérifie les destinataires, les quantités et l’ordre des opérations. Une pièce doit être dans le sac pour pouvoir être équipée. Seul un administrateur peut changer l’arme.
2. Décoche, modifie ou ajoute un changement si nécessaire. Tu peux aussi corriger les PV, l’énergie physique (EP), l’énergie magique (EM) et attribuer de l’expérience. Le serveur vérifie le stock, les limites et les droits. Un passage accepte jusqu’à 32 changements.
3. Vérifie aussi les statuts, le lieu et les PNJ. Décoche une proposition pour en écarter l’effet. Pour changer la phrase publiée, reviens au texte et relance la vérification.
4. Après confirmation de l’envoi par Discord, contrôle les fiches. Si une fiche ou une liaison a changé avant l’envoi, actualise l’aperçu. Si le panel signale un conflit après publication, vérifie les personnages et corrige les écarts sans renvoyer le passage. Un refus ou un envoi incertain n’applique aucun changement du passage.

**Délai visé** — La fiche d’un joueur connecté dans un onglet visible interroge le serveur environ toutes les 5 secondes et à la reprise de l’onglet ou de la connexion. Le changement est donc normalement visible dans la minute, même sans recharger. Les délais de collecte, une file chargée, les limites de Discord, une coupure ou un onglet suspendu peuvent retarder l’affichage.

## Donner une direction au Veilleur

Luna relit les messages et relève jusqu’à quatre faits qui comptent pour la suite. Le Veilleur écrit avec Terra. Il peut vérifier les notes de Luna dans les extraits d’origine. Les notes restent dans le panel. Le brouillon et les variantes suivent les mêmes [repères de jeu](narrateur/univers.md).

Le Veilleur cherche dans les gestes et les objets de la scène de quoi donner une voix aux lieux et aux PNJ. Il laisse les joueurs choisir leurs réactions. En combat, l’action réalisable s’exécute sans jet. Précise dans la consigne les effets que tu as déjà arbitrés.

Tu peux laisser la consigne vide ou indiquer ce que le monde doit faire pendant ce tour.

- « La passeuse veut finir sa garde. Fais-la répondre en une réplique. »
- « Le départ de la barque est définitif. Donne à Ena un indice sur sa réservation. »
- « Garde les deux personnages au guichet. La lettre reste secrète. »

Le panel écarte les apartés entre `((` et `))` et les fins de ligne précédées de `//` avant d’identifier les intervenants. S’il ne reste que des apartés, la préparation s’arrête sans appel au modèle. Relis chaque proposition pour vérifier qu’elle respecte les secrets du salon. L’[atelier de narration](narrateur/atelier.md) propose cinq exemples de relecture.

## Profil du personnage

Dans **Joueurs → Nouveau joueur**, choisis un Serment pour voir le profil avant la création. Le personnage commence au niveau 1, à 0 / 30 XP, sans branche. Le serveur construit le profil en même temps que la fiche. Cette opération fonctionne sans Discord et sans appel à l’IA.

Dans **Panel MJ → Mémoire**, choisis une fiche pour consulter son rang de Serment, son niveau, son XP et ses capacités de branche, même avant sa première scène. Le profil suit la [progression commune](fusion-xp.md) et les personnalisations du catalogue. Le Veilleur reçoit les dégâts de l’arme et les effets chiffrés des techniques natives au niveau actuel. Ces valeurs incluent déjà le niveau. Il ne les divulgue pas en narration. Les descriptions libres du catalogue personnalisé restent hors de ce profil. Une branche absente ou ambiguë ne donne aucune capacité.

Un profil de Duelliste peut suggérer au Veilleur de prêter attention aux distances et au rythme. Le joueur reste libre du caractère, des réactions et du passé de son personnage. Seuls les événements joués peuvent créer des souvenirs.

Les anciennes fiches disposent du même profil à la lecture. Aucune ressaisie n’est nécessaire. Les prochains brouillons tiennent compte de la fiche à jour. Un brouillon déjà ouvert conserve le contexte de sa création.

## Mémoire des personnages

Chaque fiche conserve ses propres souvenirs d’un salon à l’autre sur le même serveur. Une fiche liée est réservée à son compte Discord dans tous les salons. Une mention, une consigne ou un pseudo identique ne suffit pas pour l’activer. Pour les fiches sans liaison, le Compagnon utilise les pseudos, par exemple `[RP] Iris`, ainsi que les prénoms ou alias uniques. Il écarte les rapprochements ambigus. Citer un personnage sans liaison peut faire apparaître sa fiche sans donner accès à ses souvenirs ni lui en créer.

Quand tu cliques sur **Valider et envoyer sur Discord**, Luna relit le texte retenu, corrections et variantes comprises. Elle peut proposer jusqu’à deux faits nouveaux par participant, par exemple une promesse, un indice découvert ou une blessure. Chaque proposition doit citer le message de ce personnage ou un extrait du passage du MJ qui le nomme. Les consignes, notes d’analyse et statistiques des fiches restent en dehors de cette étape.

Seule la confirmation de Discord déclenche l’enregistrement des souvenirs. Un brouillon archivé ou un envoi refusé ou incertain n’ajoute rien. Si Luna est indisponible pendant cette étape, le panel poursuit l’envoi. En cas de modification du brouillon, il peut alors conserver une courte citation de la version finale ou du dernier message du personnage. Sinon, il peut ne rien enregistrer.

Dans **Équipe → Panel MJ → Mémoire**, les MJ et administrateurs peuvent choisir un personnage, ouvrir le message source sur Discord et retrouver les souvenirs plus anciens. **Corriger** conserve la citation d’origine. **Épingler** donne la priorité à trois souvenirs au maximum par personnage. **Oublier** retire le souvenir des prochains rappels, y compris des sources d’une variante. Relis le texte déjà écrit si le fait y apparaissait. Les échanges Discord et les passages rédigés restent intacts.

## Contexte et consommation

Sur la version publiée, [la fonction planifiée](https://docs.netlify.com/build/functions/scheduled-functions/) `mj-collect-schedule` est configurée pour chaque minute. Avec les paramètres du bot et du site, elle adresse une demande signée à [la fonction de fond](https://docs.netlify.com/build/functions/background-functions/) `mj-collect-background`. Si le suivi est actif, celle-ci vise cinq passages espacés de 12 secondes. Chaque passage couvre au plus vingt salons à tour de rôle, quatre en parallèle, et une page de 100 messages par salon modifié. La préparation des scènes démarre dès le passage qui confirme le calme. Seules les blessures explicites admissibles sont immédiates. Les gains et équipements attendent la confirmation de Discord et, en mode manuel, la validation du MJ. Les statuts sont traités dès la lecture, indépendamment du classement IA qui traite au plus trois lots de six messages par déclenchement. La fréquence des lectures, la durée de la fonction de fond et les consultations de la fiche peuvent augmenter la consommation Netlify et de la base même sans nouveau message.

La veille examine au plus trois fenêtres de RP par passage, sans lancer deux préparations simultanées dans la même fonction. Elle utilise les messages filtrés des comptes liés dans le salon suivi, avec un maximum de 40 contributions et 12 000 caractères de RP pour le modèle. La commande manuelle parcourt jusqu’à trois pages de 50 messages avant la commande et applique les mêmes limites de contexte. Les messages des bots et des webhooks sont ignorés. La préparation reprend la dernière réponse publiée du groupe et les nouveaux messages depuis la demande correspondante. Une longue scène peut dépasser cette fenêtre de lecture.

Pour un essai, un administrateur peut lier une fiche fictive à l’identifiant de NP puis sélectionner **Démarrer un essai** dans son suivi Discord. Choisir un salon textuel privé `np-test-…` masqué à @everyone, encore hors suivi, et l’identifiant d’un auteur déjà lié. Pendant quinze minutes, seul cet auteur alimente la fiche fictive dans ce salon. Le panneau précise que NP y répond et applique les effets en autonomie, même si la campagne reste en mode manuel. La carte et le lien de son personnage de campagne restent inchangés. Les effets sur la fiche fictive sont réels. Après le contrôle, arrêter le suivi de ce seul salon et délier la fiche fictive.

Quand l’historique omet les pseudos du serveur, le bot les demande à Discord pour les huit auteurs les plus récents au maximum. Si Discord ne répond pas à temps, le compagnon utilise les noms disponibles dans les messages.

Le compagnon rapproche les noms dans la consigne et le RP des pseudos et des fiches. Il utilise jusqu’à huit fiches, écarte les prénoms ambigus et remplace les pseudos inconnus par des libellés comme « Joueur 1 ». Les journaux personnels, avatars et comptes sont exclus.

À chaque commande, le compagnon recherche dans la table privée `np_mj_memories` jusqu’à trois souvenirs épinglés et quatre autres par participant. Il garde deux places pour les événements récents et privilégie ensuite les mots repris dans les trois derniers messages du personnage. La sélection totale tient dans 3 600 caractères pour toute la scène. Les souvenirs transmis à l’IA sont consultables dans **Contexte de la scène → Souvenirs utilisés**.

Les deux modèles utilisent la même clé API, conservée dans les fonctions Netlify. Le projet OpenAI doit avoir accès aux deux modèles via l’API Responses. Les réglages du panel indiquent les modèles choisis. Seule une requête réelle permet de vérifier les accès du projet.

| Action | Appels à l’API OpenAI |
| --- | --- |
| Classer automatiquement les messages RP des comptes liés | Un appel au modèle d’analyse par lot de un à six textes, avec nouvelles tentatives possibles |
| Détecter les décisions de Serment | Jusqu’à trois appels supplémentaires par déclenchement, chacun sur un à six nouveaux textes du même personnage et du même salon, avec jusqu’à trois extraits de contexte. Les lots en échec sont repris ultérieurement. |
| Calculer les affinités, relire les preuves, préparer ou valider une annonce de Serment | Aucun appel IA supplémentaire |
| Examiner une scène automatique, demander un brouillon ou le relancer | Une analyse avec Luna, puis une rédaction avec Terra seulement si une intervention est indiquée |
| Repérer les statuts, vérifier les effets, actualiser la fiche | Aucun |
| Vérifier les conséquences sur le monde et les PNJ pour un lieu reconnu | Un appel commun au modèle d’analyse à chaque ouverture de l’aperçu du texte final |
| Consulter les registres, modifier une fiche PNJ, corriger un fait, prévoir une suite ou arbitrer une proposition RP | Aucun |
| Demander une variante | Une réécriture avec Terra à partir du texte en cours et des sources enregistrées |
| Valider un texte avec au moins un participant reconnu | Une extraction avec Luna avant la tentative d’envoi, même si Discord refuse ensuite le message |
| Essayer la scène fictive, ouvrir, corriger, enregistrer ou archiver un brouillon | Aucun |

Chaque appel est facturé selon le modèle et la quantité de texte. Les brouillons et leurs références sont enregistrés dans la table privée `np_mj_drafts`. Le panel affiche les 100 demandes les plus récentes en donnant priorité aux scènes à traiter.

Si une génération échoue, corrige la configuration puis utilise le bouton de relance. Si l’état d’un envoi est incertain, vérifie le dernier message du bot dans le salon. Le panel bloque un deuxième envoi de ce brouillon pour éviter de publier deux fois le même passage.
