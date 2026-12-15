# Revue locale du Compagnon

Sous Windows, ouvrir `Apercu.cmd` dans le dossier du projet. Dans un terminal, `npm run preview:local` produit le même résultat. Ouvrir l’adresse 127.0.0.1 affichée. Le port change à chaque démarrage.

La démo démarre sa propre base PostgreSQL en mémoire et utilise les fonctions locales. Les données, y compris les demandes d’aide, disparaissent à l’arrêt du processus. Ctrl+C arrête le serveur au premier plan. Aucun identifiant réel n’est nécessaire.

| Compte fictif | Mot de passe local | Parcours à essayer |
| --- | --- | --- |
| Alice | Alice-audit-123! | Journal, inventaire, participation, partage de branche |
| Maitre | Maitre-audit-123! | Préparation de partie et agenda |
| Admin | Admin-audit-123! | Bestiaire et demandes d’aide |

## Vérifications manuelles

- Sur un mobile en mode portrait puis paysage, ouvrir le règlement dès que le bouton apparaît. Choisir un chapitre, passer au formulaire puis revenir avec Retour ou Échap. Le même chapitre doit rester visible. Répéter depuis le guide et vérifier le retour à la carte d’origine.
- Si le serveur tarde après l’arrivée des fichiers du portail, l’écran d’attente commence à se retirer après deux secondes. On peut parcourir l’univers ou ouvrir le règlement. L’arrivée d’une session existante laisse la lecture en place. Ouvrir « Espace joueur » avec un formulaire vide permet alors de retrouver son compte. La saisie d’autres identifiants garde la priorité.
- Sur le portail public, ouvrir le guide et demander une invitation avec un nom Discord fictif. Vérifier la file dans Administration → Demandes avec Admin. Les administrateurs traitent les demandes manuellement. Vérifier l’identité indépendamment avant tout changement d’accès. Une clôture supprime la demande. Les demandes expirées après sept jours sont supprimées à la prochaine utilisation de la file.
- Essayer deux appuis sur Entrée pendant la connexion. La demande ne part qu’une fois. Sur un appareil partagé, laisser « Rester connecté 30 jours » décoché et se déconnecter après usage. La case active la conservation du cookie au-delà de la session du navigateur. Les réglages de restauration de session du navigateur peuvent aussi affecter les cookies de session.
- Avec Alice, saisir un texte dans Journal puis toucher Accueil, revenir et actualiser la page. Comparer les versions dans deux onglets. Un brouillon non envoyé est conservé dans cet onglet pour le compte et le personnage concernés. Une déconnexion confirmée efface les brouillons locaux.
- Dans l’inventaire, préparer un objet avec une note, changer de filtre et confirmer. Si le réseau coupe pendant une consommation, la reprise vérifie d’abord le stock. Quand il a changé et que le résultat reste incertain, il faut vérifier l’historique puis sélectionner à nouveau l’objet avant toute nouvelle consommation.
- Depuis le menu, utiliser Ctrl+K ou ⌘K pour chercher « Loup » ou « Domaine étoilé ». Ouvrir dans un autre onglet le lien de la branche et vérifier la position après Retour.
- Ouvrir la cloche depuis l’agenda en mode paysage. Tab permet d’atteindre ses commandes. Échap revient à la cloche en gardant l’agenda ouvert.
- Avec un compte organisateur, comparer le brouillon, les deux modes de publication et l’archivage d’une date passée. Modifier une fiche, faire Échap puis choisir de rester dans l’éditeur pour vérifier la conservation du texte. La simulation de l’aperçu Discord fait partie des tests automatisés.

## Rejouer les tests

Node.js 24 et les dépendances du projet sont nécessaires. Pour une nouvelle copie du dépôt, exécuter `npm ci` et `npx playwright install chromium webkit firefox`. Les tests se lancent depuis la racine du projet. Les variables de l’exemple utilisent PowerShell.

```powershell
if (Test-Path '../tmp/audit-ux/browser') {
    $env:PLAYWRIGHT_BROWSERS_PATH = (Resolve-Path '../tmp/audit-ux/browser').Path
}
npm run build
$env:NP_BROWSER = 'chromium'
npm run test:personas
npm run test:continuite
$env:NP_BROWSER = 'webkit'
npm run test:personas
npm run test:continuite
$env:NP_BROWSER = 'firefox'
npm run test:personas
npm run test:continuite
Remove-Item Env:NP_BROWSER
```

`npm run test:browser` inclut les régressions historiques, les vingt parcours et les essais de reprise. Définir `NP_TEST_OUTPUT` sur un répertoire différent pour chaque moteur afin de conserver les captures séparément.

| Script dans scripts/ | Personnes simulées |
| --- | --- |
| test-arrival-browser.js | Lina, Noé, Inès, Paul, Maëlle |
| test-journal-browser.js | Ana, Jules, Sarah, Yanis, Léa |
| test-agenda-workshop-browser.js | Rami, Zoé, Louis, Nora, Marc |
| test-navigation-ux-browser.js | Lise, Tom, Éva, Mehdi |
| test-oath-links-browser.js | Alix, Éva |

Les sept scripts de `test:continuite` complètent ces parcours.

| Script dans scripts/ | Situation reproduite |
| --- | --- |
| test-portal-browser.js | Première interaction pendant le chargement, session déjà ouverte et retour au chapitre |
| test-guest-history-browser.js | Retour et Suivant pendant une erreur ou une demande d’aide |
| test-connection-browser.js | Formulaire, double envoi, durée de session et reprise après identification |
| test-continuity-browser.js | Stockage restreint, navigation mobile et gestion des notifications |
| test-positions-browser.js | Retour au tableau de bord, au journal, aux réglages et aux demandes |
| test-action-recovery-browser.js | Réponse perdue sur une action d’inventaire ou d’agenda |
| test-dialogs-browser.js | Focus dans les dialogues, fermeture et modifications en cours |

La recette couvre les parcours de l’audit dans des navigateurs automatisés. Les dimensions mobiles sont simulées, de même que les coupures réseau et l’envoi à Discord. Pour les formats tactiles, Firefox utilise la même largeur et les mêmes gestes, sans le mode de simulation mobile de Chromium et WebKit. Les noms accessibles et la structure des pages sont contrôlés par programme. Une vérification humaine au lecteur d’écran et à la voix reste utile.
