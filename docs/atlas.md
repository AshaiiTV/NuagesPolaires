# Atlas 3D

**Avant d’ajouter une région ou un lieu**, suivre [Créer une zone de l’Atlas](atlas-zones.md). La fiche de conception et les contrôles de livraison s’appliquent aussi aux maquettes, à la musique et aux cinématiques.

La vue d’ensemble et les futurs terrains rapprochés partagent les altitudes de `assets/js/cartes-lointains.js`. Les voiles du ciel de `cartes-aurores.js` sont aussi utilisés pour la lumière diffuse et les reflets. L’export autonome produit par `node scripts/export-atlas.js` se limite aux terres initiales.

## Lire la carte

À l’ouverture, cliquer sur **Forêt calme** pour cadrer ses cinq repères. Dans **Monde**, le panorama reste dégagé au repos. Survoler une région affiche son nom. En zoomant, un seul nom de région apparaît près du point visé par la molette ou le pincement. Il s’efface ensuite au profit des mini-zones proches et découvertes de cette région. Pour les régions liées à Discord, le titre correspond au nom du forum RP et les lieux à ses fils, selon le référentiel NP. Les lieux sans fil suivent le même découpage par région. Cliquer sur une région cadre ses repères. Sur téléphone, les noms trop proches laissent place à un repère tactile. La flèche permet de revenir à la vue d’ensemble.

Le bouton **+** rapproche la caméra du repère sélectionné ou du cœur de la région. La molette et le pincement suivent le point visé. Ces commandes ne modifient aucune découverte.

## Découvertes

### Brume et découvertes automatiques

La campagne commence dans la **Forêt calme**, avec ses cinq repères. La lisière du canyon s’appelle **Lisière sud** tant que le Canyon est caché. Chaque autre région et chacun des 55 petits lieux se découvrent séparément. La carte, les trajets, la recherche, le survol, les sons et les cinématiques suivent les découvertes de la campagne sans nouvelle publication du Compagnon.

Dans un salon suivi en mode autonome, NP peut arbitrer une arrivée explicite d’un personnage lié. Par exemple, « J’entre dans le Marais crasseux. » permet un arbitrage si le trajet est établi. Le nom de la destination doit correspondre à un lieu connu du serveur. Dans un salon associé à un repère central, une action physique réussie sur place peut aussi confirmer la présence. La découverte prend effet quand le serveur enregistre le reçu de la réponse positive de NP. Une mention, une question, un essai technique, une réponse incertaine ou la relecture d’une scène passée ne suffisent pas.

Les régions d’accès doivent être ouvertes. Un lieu voisin reste sous la brume tant que sa propre découverte n’est pas validée. **Remettre la brume** bloque la réouverture automatique de la cible. Pour annuler cette correction, la rouvrir manuellement. Les découvertes qui en dépendent réapparaissent alors si elles étaient déjà validées.

Le registre `assets/js/atlas-lieux.js` définit les dépendances dans `origins` et `siteParents`. Les fonctions du Compagnon et NP utilisent `requiredRegions` et `discoveryKey`. La campagne commencée en forêt utilise `np_atlas_rp_*`. L’absence de clé autorise la première découverte, `true` indique une validation et `false` une correction manuelle. Les anciennes sauvegardes restent séparées, sans reprise automatique des ouvertures antérieures. L’export hors ligne reste en forêt.

### Progression de la campagne

Dans **Exploration RP**, un joueur peut signaler une avancée depuis sa dernière position RP confirmée. Le serveur vérifie la région de départ. Une même activité ne peut servir qu’une fois, même si deux pistes partent de cette région ou si une demande est écartée. Une seule demande peut être en attente par piste.

Dans **Équipe → Suivi NP → Exploration RP**, le MJ peut valider deux étapes, **Premiers indices** puis **Passage repéré**. Un reflet dans la brume indique la progression sans ouvrir de passage. La confirmation révèle tout le secteur en un seul fondu. Le cadrage se resserre ensuite sur le lieu. Les commandes **Voir sur la carte** et **Régions** déplacent seulement la caméra. Le MJ peut aussi confirmer directement une arrivée jouée en RP. La seconde piste au nord dépend de la première découverte.

Une confirmation de NP ou de l’équipe ouvre une scène pour la campagne. La fonction `atlas-nord` vérifie la découverte côté serveur avant de déchiffrer le seul script demandé. Les lectures ne modifient aucune découverte. Ne jamais valider une découverte sur le site en ligne pour tester une livraison.

### Petits lieux

Chaque région donne accès à au moins cinq pistes indépendantes. Les quatre régions centrales en proposent vingt-cinq au total, dont dix au Marais crasseux. Les régions à découvrir n’ajoutent leurs pistes qu’après confirmation. La découverte d’un lieu laisse les autres pistes dans la brume.

Dans **Exploration RP**, choisir le groupe de la région puis une piste numérotée. Les deux premières gardent leurs identifiants historiques `s01` à `s20`. Les trois suivantes occupent la série `s21` à `s50`. Les cinq pistes supplémentaires du Marais crasseux utilisent `s51` à `s55`. Une correction conserve les étapes et les demandes en attente. Les pistes centrales acceptent les signalements depuis une position RP reconnue. Pour les pistes extérieures sans position RP liée, NP peut valider une arrivée explicite. Le MJ peut aussi intervenir. Les lieux révélés se retrouvent dans **Régions**, dans la recherche et dans les cinématiques de l’accueil. Un filtre dans **Régions** regroupe les lieux par région d’origine et indique le nombre déjà découvert. Leur consultation ne déplace aucun personnage.

Les cartes ouvertes vérifient les changements toutes les 20 secondes. Une découverte en direct déclenche un survol de 7,2 secondes lorsque la vue est libre. **Passer** ou Échap termine la séquence. Le bouton de lecture dans **Régions** permet de la revoir sans modifier la campagne. Avec les animations en pause ou une préférence de mouvement réduit, une relecture cadre directement le lieu.

## Vue administrateur

La carte `#cartes` ne contient aucun outil de gestion, quel que soit le rôle. Dans **Administration → Atlas complet**, le menu **Lieux** filtre les lieux par région. Le bord nuageux marque la fin du terrain modélisé.

Dans **Administration → Atlas complet**, sélectionner une région ou un petit lieu, puis confirmer la levée ou la remise de la brume pour cette cible. Les prérequis restent obligatoires. Seul un administrateur peut remettre la brume. La correction retire aussi de la vue publique les lieux qui dépendent de la cible. Elle préserve leurs validations et la progression des pistes. Une carte déjà ouverte se met à jour à la synchronisation.

**Retour à la carte**, Échap ou le passage à un autre onglet ferment la vue privée et détruisent son contenu. La consultation laisse les découvertes, les pistes, les demandes et les lectures de cinématiques inchangées.

La fonction `atlas-admin` vérifie la session, l’origine et le rôle administrateur courant. Une requête GET fournit tous les décors dans un document séparé sans cache et une requête HEAD revérifie les droits toutes les trente secondes. Un refus ferme l’accès aux décors. Le rôle MJ seul ne donne pas accès à cette vue.

## Cinématique du menu

Après confirmation, l’accueil public et l’accueil connecté projettent la dernière région découverte. Une personne absente la retrouve à sa prochaine visite. Les autres écrans restent disponibles pour le jeu en cours. L’accueil vérifie les changements toutes les 20 secondes lorsqu’il est visible.

**Passer** et Échap ferment la projection. **Découvertes de l’atlas** la rouvre depuis le menu et les flèches permettent de parcourir les découvertes précédentes. Avec une session ouverte, **Explorer la région** cadre le lieu dans la carte sans rejouer le survol. La préférence de mouvement réduit affiche directement le plan final. **Revoir** permet de choisir la lecture animée.

La lecture `atlas_premieres` liste uniquement les ouvertures confirmées. La fin ou le passage volontaire de la séquence enregistre sa révision dans le navigateur pour un visiteur, ou via `atlas_seen` pour le compte courant. Aucun reçu de lecture ne change la découverte collective. Seuls la scène projetée et ses terrains nécessaires sont demandés.

## Musique

Chaque région possède son thème. Ses petits lieux le reprennent. À l’accueil et dans l’Atlas, la même progression du fondu de brume commande le volume et l’ouverture du filtre. Pendant le survol, le mix suit la distance, le jour, la nuit, les aurores et la météo.

Le curseur près du haut-parleur règle le volume général de 0 à 100 % sur la carte et dans les deux cinématiques. Monter le curseur active directement le son. À zéro, le haut-parleur rétablit le dernier niveau audible de la session. La carte équilibre automatiquement les ambiances et la musique.

La fonction `atlas-musique` vérifie la découverte effective de la région comme `atlas-nord` le fait pour son terrain. La remise de la brume sur la région coupe son thème protégé dès la synchronisation. Masquer un seul lieu laisse disponible le thème de sa région encore visible.

## Météo et saisons

L’horloge, les commandes jour et nuit, les saisons, la météo et le bulletin sont réservés à **Administration → Atlas complet**. La carte ordinaire et l’export autonome suivent toujours le cycle automatique. Le moteur calcule les mêmes fronts à partir de l’heure UTC de chaque appareil et les module selon le biome. Les saisons météorologiques changent le 1er mars, juin, septembre et décembre. Le cycle jour et nuit reste indépendant.

Une saison ou une météo choisie à la main ne modifie que la vue locale. **Revenir à la météo du monde** rétablit les deux réglages automatiques. La météo fonctionne aussi hors ligne. Elle ne modifie jamais la brume d’exploration.

## Fabrication

Les sources des régions à découvrir, de leurs thèmes et des petits lieux restent dans l’atelier privé, à l’extérieur du dépôt public. Dans `netlify/functions/_shared/`, seuls les paquets chiffrés `atlas-scenes.json`, `atlas-sites.json` et `atlas-musiques.json` sont versionnés pour ces contenus. Réutiliser les paquets inchangés.

Les paquets des lieux et des musiques utilisent le secret de fonctions `NP_ATLAS_SITES_V1`, distinct de celui des grandes scènes. Pour reconstruire un paquet, fournir le dossier complet de ses sources privées. La commande `node scripts/pack-atlas.js <dossier-prive> --sites` lit les fichiers `atlas-<id-lieu>.js`. La commande `node scripts/pack-atlas.js <dossier-prive> --music` lit les fichiers `<id-region>.mp3`. Chaque commande remplace uniquement le paquet concerné.

Pour remplacer le paquet des grandes scènes, utiliser `node scripts/pack-atlas.js <dossier-prive>` avec une clé aléatoire de 32 octets encodée en base64, fournie via la variable d’environnement du script. La même variable doit être configurée comme secret des fonctions Netlify en production. Pour changer la clé, choisir un nouveau nom de variable dans le script et la fonction et conserver l’ancienne variable pour les retours arrière. Ne jamais écrire de clé dans le dépôt, les arguments du processus ou les journaux.

## Vérification

Les tests publics emploient une campagne fictive, des sons de substitution et des clés éphémères. Les paramètres locaux `NP_ATLAS_FIXTURE_DIR`, `NP_ATLAS_SITE_FIXTURE_DIR` et `NP_ATLAS_MUSIC_FIXTURE_DIR` permettent de tester respectivement les grandes régions, les petits lieux et les thèmes sur les sources privées.

Avec Node 24 et Chromium installé pour Playwright, exécuter depuis la racine du Compagnon les commandes suivantes. Le motif inclut les contrôles de l’administration, du son et de l’immersion à mesure que la suite évolue.

```sh
npm run build
node --test --test-concurrency=1 "scripts/test-atlas-*-browser.js"
node scripts/test-map-position-browser.js
node scripts/test-map-live-browser.js
node scripts/export-atlas.js
```

Pour une contre-vérification du son avec Firefox, définir `NP_BROWSER=firefox` puis lancer `node scripts/test-atlas-audio-browser.js` et `node scripts/test-atlas-premiere-browser.js`.
