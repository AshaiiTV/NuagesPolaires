# Créer une zone de l’Atlas

**Une région a son paysage, son thème musical et au moins cinq petits lieux. Chaque découverte se joue en RP.** Livrer le décor laisse la région et ses lieux sous la brume. La campagne décide de ce que chacun peut voir et entendre.

Utiliser cette fiche avant de dessiner, puis la liste de contrôle avant de livrer. Le [guide de fonctionnement](atlas.md) décrit les commandes, les droits et la fabrication des paquets.

## 1. Préparer la fiche dans l’atelier privé

Garder les noms, coordonnées, croquis et extraits inédits hors du dépôt public. Pour un petit lieu, remplir seulement les rubriques pertinentes et reprendre le thème de sa région. Pour un teaser, filmer le terrain du jeu sur une copie locale et limiter la révélation à ce qui a été autorisé.

| À renseigner | Décision attendue |
| --- | --- |
| Accès | Identifiant stable, région de départ, trajet, prérequis RP, frontière traversée |
| Paysage | Silhouette reconnaissable au dézoom, relief, source et destination des eaux, transition avec chaque voisin |
| Vie | Détail animé de jour, signature nocturne, réactions aux saisons et aux intempéries |
| Musique | Motif, instruments, sons proches et lointains, entrée depuis la région voisine, résolution à la découverte |
| Lieux | Une ligne par lieu avec sa clé, son raccord, son détail distinctif et sa piste de découverte |
| Survol | Plan large du bassin, dissipation simultanée, point culminant, cadrage final et sortie |
| Suite | Une zone de prolongement à préparer en privé, son accès futur et les raccords à préserver |

## 2. Dessiner un paysage qui se prolonge

- **Un seul monde en 3D.** Utiliser Three.js avec le rendu en relief de l’Atlas. Au loin, de près et dans le teaser, conserver les mêmes crêtes, vallées et cours d’eau. Reprendre les altitudes de `cartes-lointains.js`. Adoucir les confins par la brume et les nuages. Toute montagne annoncée doit exister sur le terrain.
- **Suivre l’eau de bout en bout.** Identifier la source, suivre la pente jusqu’au bassin ou à la sortie et vérifier les deux côtés de la frontière. Une cascade a un amont, une rupture de pente et un pied où l’eau se rassemble. Vérifier le raccord même si le voisin reste caché.
- **Traverser les biomes à hauteur de terrain.** Faire varier peu à peu densité et taille des arbres, espèces, sol, humidité et couleurs. Éviter les coupes en ligne droite, les arbres flottants et les rivières interrompues. Préserver les espaces vierges, sans monument ajouté pour remplir le cadre.
- **Donner vie au lieu.** Animer ce que le biome justifie, par exemple les feuillages au vent, les cascades, la brume basse et les nuages. De nuit, intégrer les lumières au paysage. Les aurores éclairent le ciel et se reflètent dans l’eau. Les lucioles et l’arbre lumineux gardent leur ancrage local.

## 3. Composer la découverte

1. Donner à chaque région un **thème original reconnaissable**. Ses lieux héritent de ce thème et ont chacun leur montée musicale. Au survol, fondre les thèmes selon la proximité et revenir à la harpe en vue d’ensemble.
2. Placer les ambiances d’après le terrain et l’heure. Écouter l’eau près des chutes, les oiseaux le jour et les sons nocturnes à la nuit tombée. Faire monter le vent avant l’orage, la pluie sur les feuilles, puis le tonnerre à distance. Garder les accents épiques de l’orage et féeriques des aurores.
3. **Synchroniser la musique avec la brume réellement levée.** Utiliser la fraction renvoyée par `discoveryFrame` dans `cartes.js` pour piloter `crescendo` dans `atlas-audio.js`. Attendre la première image. Partir d’un son feutré, ouvrir progressivement le filtre et le volume, laisser le thème dominer au dévoilement puis rendre la main au mix local. Vérifier aussi une lecture lente.
4. Sur l’accueil et la carte, garder la transition « Une nouvelle Zone de l’Atlas vient d’être découverte ». Préserver **Passer**, Échap, la relecture, le mouvement réduit et le choix du silence. Proposer l’activation du son si le navigateur la bloque. Suspendre la lecture quand la page est masquée.
5. Garder un seul curseur de volume général à côté du haut-parleur sur la carte et dans les cinématiques. Le crescendo respecte le niveau choisi, y compris zéro. Équilibrer la nature et la musique automatiquement.

## 4. Protéger la découverte et les sauvegardes

- **Avec NP**, enregistrer les parents de chaque destination dans `origins` ou `siteParents`. Vérifier que son titre unique est reconnu côté serveur, sans communiquer le catalogue au modèle. Tester sur une campagne fictive le refus, la confirmation d’arrivée avec reçu, la mise à jour sans rechargement et la priorité du masquage admin sur une nouvelle arrivée. Garder la Forêt calme accessible dès le départ.

- **Avant confirmation**, seuls les indices autorisés peuvent apparaître. Aucun nom inédit, décor détaillé, épingle, résultat de recherche, itinéraire, bulletin, survol, cinématique ou son ne doit révéler la destination. La météo et le dézoom ne lèvent jamais la brume RP.
- **Heure et météo.** Réserver l’horloge, le choix du jour et de la nuit, la saison, les commandes météo et le bulletin à **Administration → Atlas complet**. Vérifier que `#cartes` conserve le cycle automatique sans aucun outil de gestion, même pour les administrateurs et MJ. Les validations de piste restent dans **Équipe → Suivi NP**.
- **À la confirmation**, vérifier côté serveur le rôle et tous les prérequis. Ouvrir tout le secteur en un fondu uniforme au rythme du thème, sans couloir ni trouée circulaire. Le relief et la brume suivent la même emprise. Contrôler le secteur isolé en dézoom maximal. Chaque lieu voisin conserve sa propre validation. Regarder, rejouer ou recentrer la carte ne déplace aucun personnage et ne valide aucune piste.
- **Dans Administration → Atlas complet**, permettre de sélectionner la cible puis de confirmer la levée ou la remise de la brume. La remise de la brume est réservée à l’administrateur. Masquer les dépendances, retirer les repères, interrompre la projection et le thème devenu inaccessible. Conserver les étapes et validations des dépendances pour la réouverture.
- **Sur la carte**, conserver une interface unifiée, de petits repères et le dézoom panoramique. Garder le plein écran, la disparition des commandes après inactivité, le survol limité aux découvertes et la reprise immédiate à la main. La caméra se pilote directement par gestes et au clavier. Ne pas réintroduire le menu Vue, le fond 2D, le bouton Relief, les grandes bannières ou un compas envahissant.

## 5. Étendre les données sans écraser un lieu

Dans `assets/js/atlas-lieux.js`, ajouter les clés libres à la fin de la liste de leur région, dans l’ordre des pistes. Garder les anciennes associations et les identifiants. Pour un secteur intérieur, utiliser le sol et le niveau d’eau existants avec `inset`. Un petit lieu ne devient pas automatiquement une position de voyage RP.

Dans `scripts/test-atlas-sites.js`, comparer les associations avec celles de la version précédente. Vérifier les trois conditions suivantes avant de tester les sauvegardes.

- Chaque liste de `siteGroups` contient au moins cinq clés.
- L’ensemble des clés distinctes a la même taille que la somme des longueurs des listes. Vérifier aussi la capacité de la texture du climat avec toutes les régions et tous les lieux ouverts.
- Pour chaque clé, `siteParents` renvoie la région attendue, y compris pour chaque lieu historique.

| Partie à contrôler | Points d’entrée |
| --- | --- |
| Clés, prérequis, droits et état de campagne | `atlas-lieux.js`, `main.js`, `netlify/functions/db.js`, `atlas-admin.js`, `atlas-nord.js`, `atlas-musique.js` |
| Relief, raccords, météo et cadrage | `cartes-maquette.js`, `cartes-lisieres.js`, `cartes-lointains.js`, `cartes-meteo.js`, `cartes.js` |
| Survol, menu, administration et son | `atlas-survol.js`, `atlas-premiere.js`, `atlas-inspection.js`, `atlas-audio.js` |
| Paquets et simulations | `scripts/pack-atlas.js`, `scripts/helpers/atlas-sample.js`, `scripts/helpers/local-app.js`, tests et export autonome |

Chercher les listes fermées, les expressions comme `z[1-5]` et les compteurs figés. Mettre à jour ensemble le client, le serveur et les tests. Conserver le refus des identifiants inconnus. Seuls les paquets chiffrés des scènes, lieux et thèmes inédits entrent dans le dépôt. L’export autonome reste limité au contenu initial public.

## 6. Vérifier avant livraison

Sur une **campagne fictive**, cocher les contrôles applicables. Utiliser les vraies créations de l’atelier local pour juger l’image et le son. Les scènes factices des tests publics servent à vérifier la logique.

- [ ] Comparer frontière, sommet et cours d’eau en plan large, en approche et au sol. Examiner le jour, la nuit, les intempéries et le retour au calme.
- [ ] Tester le parcours complet sur une carte déjà ouverte. Partir sous la brume, refuser une ouverture prématurée, révéler la région puis un seul lieu, masquer le lieu puis la région, rouvrir et vérifier les anciennes sauvegardes.
- [ ] Écouter le début, le milieu et la fin du dévoilement à l’accueil et dans l’Atlas. Rejouer, couper le son et remettre la brume en pleine montée. Vérifier qu’aucune piste protégée ne se charge en avance.
- [ ] Essayer souris, clavier et tactile sur ordinateur et mobile. Vérifier le zoom, le recentrage, le repère RP, le plein écran, la reprise du survol et la sortie de l’administration.
- [ ] Exécuter `npm run build` et les tests navigateur de l’Atlas indiqués dans le [guide](atlas.md#vérification). Inspecter les requêtes, `dist/` et le résultat de `node scripts/export-atlas.js` pour exclure toute fuite.
- [ ] Consigner les résultats et les contrôles non réalisés. Une livraison technique laisse la progression RP intacte. Aucune découverte de test sur la campagne réelle.
