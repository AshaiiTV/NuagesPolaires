# Se connecter au Compagnon

Le compte du Compagnon reste la référence pour la fiche et les droits. À la première visite, lire le règlement et choisir un pseudo et un mot de passe. Pour ajouter un autre accès, se connecter, ouvrir **Mon compte → Connexion → Autres modes de connexion**, choisir le service et confirmer le mot de passe du Compagnon. Au prochain passage, choisir « Continuer avec » sur l’écran de connexion.

Pour retirer un accès, ouvrir le même volet et choisir « Dissocier ». Aucun compte n’est associé automatiquement à partir d’un pseudo, d’une adresse électronique ou d’une liaison Discord du MJ. Une récupération administrative du mot de passe retire les associations.

## Configuration en production

Définir les variables dans Netlify pour le contexte de production et le périmètre des fonctions. Conserver les secrets dans le coffre Netlify. Les adresses de retour partent de `NP_SITE_URL`, ici `https://nuages-polaires.netlify.app`. Respecter la barre oblique finale.

| Service | Retour à autoriser | Variables de la fonction |
| --- | --- | --- |
| [Discord](https://docs.discord.com/developers/topics/oauth2) | `https://nuages-polaires.netlify.app/connexion/discord/` | `DISCORD_APPLICATION_ID` et `DISCORD_OAUTH_PKCE_ONLY=true`, ou `DISCORD_CLIENT_SECRET` à la place du drapeau |
| [Google](https://developers.google.com/identity/openid-connect/openid-connect) | `https://nuages-polaires.netlify.app/connexion/google/` | `GOOGLE_CLIENT_ID` et `GOOGLE_CLIENT_SECRET` du client Web |
| [Apple](https://developer.apple.com/help/account/capabilities/configure-sign-in-with-apple-for-the-web/) | `https://nuages-polaires.netlify.app/connexion/apple/` | `APPLE_SERVICE_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` au format PEM de la clé de connexion Apple |

1. Enregistrer l’adresse dans le portail concerné. Dans Discord, utiliser l’application NP et sa rubrique OAuth2. Le jeton du bot est indépendant. Chez Google, configurer le consentement et l’audience du client Web. Chez Apple, associer le domaine à un identifiant de service rattaché à une app principale compatible.
2. Ajouter les variables de chaque service prêt à être utilisé, puis redéployer. L’écran de connexion propose uniquement les fournisseurs dont la configuration locale est complète. Tester l’association et le retour sur un compte de test avant d’annoncer la disponibilité.
3. En cas d’indisponibilité, retirer le drapeau ou une variable propre au service et redéployer. La connexion locale reste disponible.

## Vérification et conservation

Les autorisations sont limitées à `identify` pour Discord, `openid profile` pour Google et une demande de code sans nom ni e-mail pour Apple. La page de retour efface les paramètres de l’adresse et communique avec le serveur du Compagnon. Le serveur vérifie la demande, le navigateur, la durée de validité et, pour une association, la session initiale. La preuve est consommée une seule fois.

La table `np_login_links` contient le service, une empreinte de l’identifiant externe et la référence du compte. Aucun jeton externe n’est conservé. Les demandes dans `np_login_flows` expirent après dix minutes et sont purgées au prochain démarrage de connexion. La sauvegarde ciblée de `np_store` n’inclut pas les associations. Une sauvegarde de la base complète doit les inclure.

`npm test` couvre les échanges simulés, les règles de liaison et les sessions. `node scripts/test-oauth-browser.js` vérifie les parcours sur PC et mobile avec des services fictifs.
