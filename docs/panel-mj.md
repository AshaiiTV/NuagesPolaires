# Activer le panel MJ de Nuages Polaires

Un administrateur lance `/mj` dans le salon où les joueurs écrivent leur RP. Discord lui répond en privé avec un lien vers le brouillon. Sur le compagnon, un MJ ou un admin ouvre **Outils → Panel MJ** pour le relire.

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

6. Connecte-toi au compagnon avec ton compte **admin**. Dans **Outils → Panel MJ**, ouvre les réglages Discord et IA. Si la configuration est incomplète, le panel indique les variables à corriger. Une fois les réglages appliqués, clique sur **Enregistrer /mj sur Discord**. La commande est limitée au serveur configuré.

## Première scène

Écris quelques lignes de RP dans le salon, puis lance par exemple `/mj consigne:Décris ce qu’Iris découvre derrière la porte.` Tu peux nommer les personnages dans la consigne si les pseudos Discord diffèrent des noms des fiches. Le lien du bot ouvre le brouillon sur le site.

- Dans **Contexte de la scène**, relis les messages, les extraits des fiches et la dernière réponse du MJ. Les notes en italique expliquent quels éléments ont guidé la proposition initiale. Clique sur le nom d’un intervenant pour ouvrir son message sur Discord.
- Modifie le passage puis utilise **Enregistrer le brouillon** ou le raccourci Cmd+S sur Mac, Ctrl+S sur PC. Pour comparer une autre formulation, ouvre **Proposer une variante avec l’IA**, indique la modification souhaitée puis clique sur **Générer une variante**. Tu gardes la main sur le choix du texte et son enregistrement.
- **Vérifier l’envoi** affiche le salon et le texte complet. **Retour** permet de le corriger. **Valider et envoyer sur Discord** publie uniquement le passage affiché, sous l’identité du bot.
- **Archiver** garde le brouillon dans **Historique** sans l’envoyer. Quand un autre MJ a déjà répondu à la scène, le panel bloque la publication des brouillons dépassés.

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

Dans **Panel MJ → Mémoire des personnages**, choisis une fiche pour consulter son rang de Serment, son niveau, son XP et ses capacités de branche, même avant sa première scène. Le profil suit la [progression commune](fusion-xp.md) et les personnalisations du catalogue. Pour une même capacité, seul le dernier palier atteint figure dans le profil. Une branche absente ou ambiguë ne donne aucune capacité.

Un profil de Duelliste peut suggérer au Veilleur de prêter attention aux distances et au rythme. Le joueur reste libre du caractère, des réactions et du passé de son personnage. Seuls les événements joués peuvent créer des souvenirs.

Les anciennes fiches disposent du même profil à la lecture. Aucune ressaisie n’est nécessaire. Les prochains brouillons tiennent compte de la fiche à jour. Un brouillon déjà ouvert conserve le contexte de sa création.

## Mémoire des personnages

Chaque fiche conserve ses propres souvenirs d’un salon à l’autre sur le même serveur. Pour que le compagnon reconnaisse un intervenant, utilise son nom de personnage comme pseudo sur le serveur, par exemple `[RP] Iris`. Un prénom ou un alias unique de la fiche fonctionne aussi. Ce rapprochement repose sur les noms affichés. Si plusieurs fiches ou plusieurs auteurs correspondent, le compagnon écarte le rapprochement ambigu. Citer Iris dans une consigne ou dans le message d’un autre joueur peut faire apparaître sa fiche, sans donner accès à ses souvenirs ni lui en créer.

Quand tu cliques sur **Valider et envoyer sur Discord**, Luna relit le texte retenu, corrections et variantes comprises. Elle peut proposer jusqu’à deux faits nouveaux par participant, par exemple une promesse, un indice découvert ou une blessure. Chaque proposition doit citer le message de ce personnage ou un extrait du passage du MJ qui le nomme. Les consignes, notes d’analyse et statistiques des fiches restent en dehors de cette étape.

Seule la confirmation de Discord déclenche l’enregistrement des souvenirs. Un brouillon archivé ou un envoi refusé ou incertain n’ajoute rien. Si Luna est indisponible pendant cette étape, le panel poursuit l’envoi. En cas de modification du brouillon, il peut alors conserver une courte citation de la version finale ou du dernier message du personnage. Sinon, il peut ne rien enregistrer.

Dans **Outils → Panel MJ → Mémoire des personnages**, les MJ et administrateurs peuvent choisir un personnage, ouvrir le message source sur Discord et retrouver les souvenirs plus anciens. **Corriger** conserve la citation d’origine. **Épingler** donne la priorité à trois souvenirs au maximum par personnage. **Oublier** retire le souvenir des prochains rappels, y compris des sources d’une variante. Relis le texte déjà écrit si le fait y apparaissait. Les échanges Discord et les passages rédigés restent intacts.

## Contexte et consommation

La préparation démarre à la demande. Elle parcourt jusqu’à trois pages de 50 messages du salon avant la commande pour retrouver au plus 40 contributions humaines, dans une limite de 12 000 caractères de RP. Les messages des bots et des webhooks sont ignorés. Sur une scène déjà traitée, la préparation reprend la dernière réponse publiée et les nouveaux messages depuis la commande correspondante. Une longue scène peut dépasser cette fenêtre de lecture.

Quand l’historique omet les pseudos du serveur, le bot les demande à Discord pour les huit auteurs les plus récents au maximum. Si Discord ne répond pas à temps, le compagnon utilise les noms disponibles dans les messages.

Le compagnon rapproche les noms dans la consigne et le RP des pseudos et des fiches. Il utilise jusqu’à huit fiches, écarte les prénoms ambigus et remplace les pseudos inconnus par des libellés comme « Joueur 1 ». Les journaux personnels, avatars et comptes sont exclus.

À chaque commande, le compagnon recherche dans la table privée `np_mj_memories` jusqu’à trois souvenirs épinglés et quatre autres par participant. Il garde deux places pour les événements récents et privilégie ensuite les mots repris dans les trois derniers messages du personnage. La sélection totale tient dans 3 600 caractères pour toute la scène. Les souvenirs transmis à l’IA sont consultables dans **Contexte de la scène → Souvenirs utilisés**.

Les deux modèles utilisent la même clé API, conservée dans les fonctions Netlify. Le projet OpenAI doit avoir accès aux deux modèles via l’API Responses. Les réglages du panel indiquent les modèles choisis. Seule une requête réelle permet de vérifier les accès du projet.

| Action | Appels à l’API OpenAI |
| --- | --- |
| Préparer un brouillon ou le relancer sur une scène lisible | Une analyse avec Luna puis une rédaction avec Terra |
| Demander une variante | Une réécriture avec Terra à partir du texte en cours et des sources enregistrées |
| Valider un texte avec au moins un participant reconnu | Une extraction avec Luna avant la tentative d’envoi, même si Discord refuse ensuite le message |
| Essayer la scène fictive, ouvrir, corriger, enregistrer ou archiver un brouillon | Aucun |

Chaque appel est facturé selon le modèle et la quantité de texte. Les brouillons et leurs références sont enregistrés dans la table privée `np_mj_drafts`. Le panel affiche les 100 demandes les plus récentes en donnant priorité aux scènes à traiter.

Si une génération échoue, corrige la configuration puis utilise le bouton de relance. Si l’état d’un envoi est incertain, vérifie le dernier message du bot dans le salon. Le panel bloque un deuxième envoi de ce brouillon pour éviter de publier deux fois le même passage.
