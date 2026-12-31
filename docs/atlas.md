# Atlas 3D

La vue d’ensemble et les futurs terrains rapprochés partagent les altitudes de `assets/js/cartes-lointains.js`. Les voiles du ciel de `cartes-aurores.js` sont aussi utilisés pour la lumière diffuse et les reflets. L’export autonome produit par `node scripts/export-atlas.js` se limite aux terres initiales.

## Découvertes

Une confirmation MJ ou administrateur ouvre une scène pour la campagne. La fonction `atlas-nord` vérifie la découverte côté serveur avant de déchiffrer le seul script demandé. Les lectures ne modifient aucune découverte. Ne jamais valider une découverte sur le site en ligne pour tester une livraison.

## Fabrication

Les six fichiers sources restent dans l’atelier privé, à l’extérieur du dépôt public. Seul le paquet chiffré `netlify/functions/_shared/atlas-scenes.json` est versionné. Une livraison sans modification de ces scènes réutilise le paquet existant.

Pour remplacer un paquet, utiliser `node scripts/pack-atlas.js <dossier-prive>` avec une clé aléatoire de 32 octets encodée en base64, fournie via la variable d’environnement du script. La même variable doit être configurée comme secret des fonctions Netlify en production. Pour changer la clé, choisir un nouveau nom de variable dans le script et la fonction et conserver l’ancienne variable pour les retours arrière. Ne jamais écrire de clé dans le dépôt, les arguments du processus ou les journaux.

## Vérification

Les tests publics emploient des scènes fictives et une clé éphémère. Le paramètre d’environnement local `NP_ATLAS_FIXTURE_DIR` permet d’exécuter les mêmes tests sur les sources privées. Exécuter `npm run build`, puis `node scripts/test-atlas-discovery-browser.js` et `node scripts/test-atlas-horizon-browser.js` avec Chromium. Les tests utilisent une base en mémoire.
