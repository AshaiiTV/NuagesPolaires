# Activer le panel MJ de Nuages Polaires

Un administrateur lance `/mj` dans le salon où les joueurs écrivent leur RP. Discord lui répond en privé avec un lien vers le brouillon. Sur le compagnon, un MJ ou un admin ouvre **Outils → Panel MJ**, consulte les extraits cités, puis peut modifier ou enregistrer le texte. **Valider et envoyer sur Discord** publie le texte affiché dans le salon d’origine. Les extraits et les notes de relecture restent dans le panel.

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
| `OPENAI_MODEL` | Facultatif. Le modèle par défaut est `gpt-4.1-mini` |

5. Redéploie le site sur Netlify pour appliquer les variables aux fonctions. Dans **General Information** sur Discord, colle l’adresse suivante dans **Interactions Endpoint URL**, puis enregistre-la.

   `https://nuages-polaires.netlify.app/.netlify/functions/discord-mj`

6. Connecte-toi au compagnon avec ton compte **admin**. Dans **Outils → Panel MJ**, clique sur **Enregistrer /mj sur Discord**. La commande est limitée au serveur configuré.

## Première scène

Écris quelques lignes de RP dans le salon, puis lance par exemple `/mj consigne:Décris ce qu’Iris découvre derrière la porte.` Tu peux nommer les personnages dans la consigne si les pseudos Discord diffèrent des noms des fiches. Le lien du bot ouvre le brouillon sur le site. Le MJ contrôle les sources, ajuste le passage et choisit le moment de l’envoyer. Discord affiche le message sous l’identité du bot.

## Contexte et consommation

La préparation démarre à la demande. Elle examine les 50 derniers messages du salon précédant la commande, garde jusqu’à 40 contributions textuelles humaines dans un budget de 12 000 caractères, et joint les données de jeu de huit fiches correspondantes au maximum. Les journaux personnels, avatars et comptes sont exclus. Les messages des bots et des webhooks sont ignorés. Sur une scène déjà traitée, la préparation reprend la dernière réponse effectivement publiée et les nouveaux messages depuis la commande correspondante. Une longue scène peut ainsi dépasser la fenêtre de lecture.

Les appels de génération utilisent l’API OpenAI et sa facturation. La clé reste dans les fonctions Netlify. Les brouillons et leurs références sont enregistrés dans la table privée `np_mj_drafts`.

Si une génération échoue, corrige la configuration puis utilise le bouton de relance. Si l’état d’un envoi est incertain, vérifie le dernier message du bot dans le salon. Le panel bloque un deuxième envoi de ce brouillon pour éviter de publier deux fois le même passage.
