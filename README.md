# Nuages Polaires

Compagnon de jeu et portail de l’équipe de Nuages Polaires. Le rôle joueur consulte le jeu en lecture seule. La fiche et l’inventaire suivent les changements de statut sans rechargement. Les joueurs conservent la gestion de leur compte et leurs préférences d’affichage.

Le compagnon utilise un niveau et une barre d'XP communs aux statistiques et aux capacités du serment. La reprise des anciennes fiches conserve la progression la plus avancée. Règles et migration : [docs/fusion-xp.md](docs/fusion-xp.md).

## Démarrer

Node **24 LTS** et npm 10.9 ou supérieur sont nécessaires.

```bash
npm ci
npm run check
npm test
npm run build
```

`check` vérifie tous les scripts applicatifs et de test. `test` exécute les scénarios serveur et les requêtes PostgreSQL sur une base PGlite en mémoire, sans identifiants ni données réelles. `build` exécute ces contrôles puis copie uniquement l'HTML et les assets dans `dist/`.

Pour [découvrir la refonte Aurore](docs/refonte-aurore.md) avec des personnages fictifs et une base éphémère, lancer `npm run preview:local`. L’adresse locale et les accès de démonstration s’affichent dans le terminal.

Pour vérifier les parcours dans Chromium :

```bash
npx playwright install chromium
npm run test:browser
```

Le test démarre une application locale avec les véritables handlers serveur et une base fictive. Il couvre notamment connexion, journal, conflits de sauvegarde, XSS avatar, archives après rechargement, import et déconnexion. Captures dans `test-results/browser/`, dossier ignoré par Git.

## Structure

- `index.html` et `assets/js/` : application et modules front.
- `netlify/functions/auth.js` : authentification et gestion des comptes.
- `netlify/functions/db.js` : lectures filtrées et écritures autorisées/versionnées.
- `netlify/functions/_shared/` : persistance atomique partagée.
- `scripts/` : contrôles, tests locaux et génération du site statique.
- `docs/security-and-data.md` : contrat de sauvegarde, récupération et limites restantes.
- `docs/fusion-xp.md` : progression commune du compagnon et conversion des anciennes fiches.

## Configuration Netlify

La configuration versionnée utilise `npm run build`, publie `dist/` et garde les fonctions dans `netlify/functions/`.

Définir dans Netlify : `NETLIFY_DATABASE_URL`, `NP_JWT_SECRET` (au moins 32 caractères) et `NP_SITE_URL` (origine publique exacte). Voir `.env.example` et `docs/env-vars.md`. Ne jamais ajouter les vraies valeurs au dépôt.

Les variables `NP_ADMIN_PSEUDO`, `NP_ADMIN_PASSWORD` et `NP_ADMIN_RECOVERY` servent uniquement à la récupération contrôlée d'un accès admin. Les anciennes réinitialisations sans échéance doivent être renouvelées. Voir `docs/deploy-netlify.md` et `docs/infrastructure-review-2026-09-21.md` avant une mise en ligne.

## Sauvegardes

L'export JSON de l'interface est **partiel**. Les comptes qu'il contient sont des métadonnées, sans mots de passe, et sont ignorés à l'import. Une sauvegarde complète doit être faite côté PostgreSQL/Neon et sa restauration testée sur une base isolée.

Les conflits de version sont refusés par le serveur. Conserver son brouillon, recharger les données puis réappliquer la modification ; le client ne force pas l'écrasement d'une modification concurrente.

Les commandes `npm run backup:store -- --output <nouveau-fichier>` et `npm run backup:verify -- --input <fichier>` permettent un snapshot logique complet de `np_store` et une restauration de vérification locale. Voir `docs/backups.md` pour la connexion source explicite et les précautions de conservation.

## Connexion par Discord et Google

[Associer un compte, configurer les fournisseurs et vérifier les connexions](docs/connexions.md).

## Arbre des Serments

**Serments** ouvre directement l’arbre depuis l’accueil public ou le menu **Univers**. La carte **Les Serments** de l’accueil ouvre le même arbre. Choisis une arme puis un sceau et règle le niveau pour voir l’effet de la technique. Pour comparer deux styles, sélectionne une arme, choisis **Comparer**, puis une seconde arme. Le bouton de fermeture et la touche Échap ramènent à la vue précédente.

Le grand nombre indique le **maximum théorique au niveau choisi**. Le gain par niveau figure en dessous. Au niveau 1, tu as 30 PV, 50 EP et 20 EM. Au niveau 6, le Duelliste atteint **60 PV, 80 EP, 30 EM et 17 dégâts** avant défense. Il gagne +6 PV, +6 EP, +2 EM et +1 dégât d’arme par niveau. Le niveau s’ajoute aux dégâts de base de l’arme. Chaque technique suit [sa propre progression](docs/fusion-xp.md).

**Copier le lien** donne un accès direct à la branche affichée. **Copier mon choix** prépare un texte à partager avec le MJ. Rien n’est envoyé automatiquement. Le MJ valide ton choix sur Discord. Les évolutions et la Résonance restent liées au RP. Dans **Nouveau joueur** et **Changer de Serment**, les membres de l’équipe habilités peuvent reprendre un nom depuis l’arbre puis confirmer dans le formulaire habituel.

Le parcours se vérifie avec `npm run test:oath-tree` sur des comptes fictifs. Il couvre aussi les Serments personnalisés, la sélection du niveau, le clavier et le mobile.

## Panel MJ pour Discord

**Panel MJ → PNJ** conserve les voix, les relations, les souvenirs et les promesses des personnages récurrents. Le Veilleur propose des changements à partir des scènes. Le MJ vérifie les citations, arbitre les conséquences importantes et valide chaque publication. [Créer une fiche et relire une rencontre](docs/panel-mj.md#pnj-persistants).

**Panel MJ → Monde** réunit les 15 lieux RP de l’Atlas. Le Veilleur s’appuie sur les faits visibles et propose les changements à vérifier avec le texte final. Le MJ tranche les conséquences importantes et garde la main sur chaque envoi. [Utiliser la Mémoire du monde](docs/panel-mj.md#mémoire-du-monde).

Dans les salons et fils suivis, le Veilleur examine les nouvelles contributions RP des personnages liés à la première relecture confirmant huit secondes de calme. En mode autonome, NP répond sur Discord et applique les conséquences autorisées sur les fiches après confirmation de l’envoi. Un administrateur peut activer ou suspendre ce mode dans **Équipe → Panel MJ → Veille des scènes**. Les commandes manuelles et les annonces de Serment restent dans le parcours de relecture. La commande facultative `/mj` permet de préciser un groupe ou une consigne. [Configurer la veille et relire une scène](docs/panel-mj.md).
