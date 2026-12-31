# Atlas 3D

La vue d’ensemble et les futurs terrains rapprochés partagent les altitudes de `assets/js/cartes-lointains.js`. Les voiles du ciel de `cartes-aurores.js` sont aussi utilisés pour la lumière diffuse et les reflets. L’export autonome produit par `node scripts/export-atlas.js` se limite aux terres initiales.

## Découvertes

Dans **Exploration RP**, un joueur peut signaler une avancée depuis sa dernière position RP confirmée. Le serveur vérifie la région de départ. Une même activité ne peut servir qu’une fois, même si deux pistes partent de cette région ou si une demande est écartée. Une seule demande peut être en attente par piste.

Le MJ peut valider deux étapes, **Premiers indices** puis **Passage repéré**. Une piste lumineuse s’allonge dans la brume sur la lisière publique. Les commandes **Voir sur la carte** et **Régions** déplacent seulement la caméra. Le MJ peut aussi confirmer directement une arrivée jouée en RP. La seconde piste au nord dépend de la première découverte et reste pilotée par le MJ.

Une confirmation MJ ou administrateur ouvre une scène pour la campagne. La fonction `atlas-nord` vérifie la découverte côté serveur avant de déchiffrer le seul script demandé. Les lectures ne modifient aucune découverte. Ne jamais valider une découverte sur le site en ligne pour tester une livraison.

Les cartes ouvertes vérifient les changements toutes les 20 secondes. Une découverte en direct déclenche un survol de 7,2 secondes lorsque la vue est libre. **Passer** ou Échap termine la séquence. Le bouton de lecture dans **Régions** permet de la revoir sans modifier la campagne. Avec les animations en pause ou une préférence de mouvement réduit, une relecture cadre directement le lieu.

## Cinématique du menu

Après confirmation, l’accueil public et l’accueil connecté projettent la dernière région découverte. Une personne absente la retrouve à sa prochaine visite. Les autres écrans restent disponibles pour le jeu en cours. L’accueil vérifie les changements toutes les 20 secondes lorsqu’il est visible.

**Passer** et Échap ferment la projection. **Découvertes de l’atlas** la rouvre depuis le menu et les flèches permettent de parcourir les découvertes précédentes. Avec une session ouverte, **Explorer la région** cadre le lieu dans la carte sans rejouer le survol. La préférence de mouvement réduit affiche directement le plan final. **Revoir** permet de choisir la lecture animée.

La lecture `atlas_premieres` liste uniquement les ouvertures confirmées. La fin ou le passage volontaire de la séquence enregistre sa révision dans le navigateur pour un visiteur, ou via `atlas_seen` pour le compte courant. Aucun reçu de lecture ne change la découverte collective. Seule la scène projetée est demandée, avec le premier terrain nord si le second en dépend.

## Météo et saisons

Ouvrir l’horloge pour consulter le bulletin des régions connues. En mode automatique, le moteur calcule les mêmes fronts à partir de l’heure UTC de chaque appareil et les module selon le biome. Les saisons météorologiques changent le 1er mars, juin, septembre et décembre. Le cycle jour et nuit reste indépendant.

Une saison ou une météo choisie à la main ne modifie que la vue locale. **Revenir à la météo du monde** rétablit les deux réglages automatiques. La météo fonctionne aussi hors ligne. Elle ne modifie jamais la brume d’exploration.

## Fabrication

Les six fichiers sources restent dans l’atelier privé, à l’extérieur du dépôt public. Seul le paquet chiffré `netlify/functions/_shared/atlas-scenes.json` est versionné. Une livraison sans modification de ces scènes réutilise le paquet existant.

Pour remplacer un paquet, utiliser `node scripts/pack-atlas.js <dossier-prive>` avec une clé aléatoire de 32 octets encodée en base64, fournie via la variable d’environnement du script. La même variable doit être configurée comme secret des fonctions Netlify en production. Pour changer la clé, choisir un nouveau nom de variable dans le script et la fonction et conserver l’ancienne variable pour les retours arrière. Ne jamais écrire de clé dans le dépôt, les arguments du processus ou les journaux.

## Vérification

Les tests publics emploient des scènes fictives et une clé éphémère. Le paramètre d’environnement local `NP_ATLAS_FIXTURE_DIR` permet d’exécuter les mêmes tests sur les sources privées. Exécuter `npm run build`, puis `node scripts/test-atlas-premiere-browser.js`, `node scripts/test-atlas-discovery-browser.js`, `node scripts/test-atlas-expeditions-browser.js` et `node scripts/test-atlas-horizon-browser.js` avec Chromium. Les tests utilisent une base en mémoire.
