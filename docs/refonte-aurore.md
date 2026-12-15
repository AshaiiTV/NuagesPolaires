# Nuages Polaires · Aurore

## Essayer le site

Après `npm ci`, lancer `npm run preview:local` sous Node 24. Ouvrir l’adresse affichée et choisir **Espace joueur**. Les deux comptes de démonstration indiqués dans le terminal donnent accès à la fiche d’Alice et à l’administration.

Le serveur écoute uniquement sur la boucle locale et utilise la base PostgreSQL en mémoire des tests. La commande ne demande aucun accès de production. Les modifications disparaissent à l’arrêt du serveur. Pour que WebKit accepte la session de démonstration en HTTP, le serveur local adapte le cookie fictif et la redirection des ressources vers HTTPS. Les en-têtes de production restent inchangés. L’envoi de messages à Discord et les intégrations distantes ne font pas partie de cette démonstration.

## Parcours et composants

Sur ordinateur, le menu latéral suit la page active. Jusqu’à 760 px de large, les actions principales passent en bas de l’écran et les autres restent disponibles dans le menu. Le moteur de thèmes existant continue de gérer les neuf palettes. Les textes sur les photographies utilisent une couleur claire, quel que soit le thème.

| Zone | Fichiers à modifier |
| --- | --- |
| Navigation, en-tête, recherche et fenêtres | `index.html`, `assets/css/aurora.css`, `assets/js/main.js` |
| Visite, connexion, inscription et premiers pas | `assets/css/aurora-public.css`, `assets/css/polar-loader.css`, `assets/js/home-depth.js` |
| Tableau de bord connecté | `assets/js/aurora.js`, `assets/css/aurora-dashboard.css` |
| Serments, bestiaire, synopsis, règles et guide connecté | `assets/css/aurora-library.css`, `assets/js/beast-admin.js` |
| Personnage, journal, inventaire, compte, événements et archives | `assets/css/aurora-player.css` et feuilles propres à chaque vue |
| Outils de jeu et administration | `assets/css/aurora-staff.css` |

Le tableau de bord utilise le personnage lié au compte et le prochain événement visible. Les comptes sans personnage peuvent suivre le guide de liaison. Les raccourcis des maîtres de jeu et des designers utilisent les droits de la session. La recherche, accessible avec Ctrl+K ou ⌘K, inclut les entrées visibles des deux catalogues et les commandes disponibles pour le rôle actif.

## Vérification

- `npm run build` contrôle les scripts, exécute les tests et prépare `dist/`.
- `npm run test:browser` parcourt le site dans Chromium avec une base isolée. `node scripts/test-aurora-browser.js` permet de vérifier séparément les nouveaux parcours.
- La matrice des thèmes vérifie les contrastes sur fonds unis. Contrôler aussi visuellement les textes sur photographies et les panneaux translucides.

## Illustrations

Les trois images ont été produites avec ImageGen intégré puis converties en JPEG pour le site. Les polices, illustrations et feuilles de style sont servies localement. Les avatars et les images importées dans le bestiaire ont priorité sur les visuels proposés par défaut.

Les instructions de génération originales sont conservées ci-dessous pour pouvoir adapter les illustrations.

### [Paysage principal](../assets/images/aurore.jpg)

Édition du visuel de référence fourni pour la refonte.

```text
Edit target: the attached mockup. Deliver ONLY a full bleed cinematic landscape photograph for its hero background, with absolutely ALL text and ALL user interface completely removed. Output an ULTRAWIDE PANORAMIC 2.5:1 image of JUST the upper scenic part. Keep the beautiful detailed dark blue mountain lake landscape from the upper half across the entire new frame, closely matching its framing, values and photographic look. No thumbnails, controls, navigation, icons, captions, logos, frames, no words anywhere. Reconstruct the scene edge-to-edge behind all those elements. Left 35% very dark rising charcoal blue rocky mountainside in shadow, not plain black, perfect for adding a title later. In the center-right, the silvery ice-blue distant peaks and their reflections, luminous but soft jade green and lilac violet northern lights in gaps of magnificent white clouds against the deep starry indigo night. Slight blush on the horizon. Keep the single small seated adult traveler in a dark weathered hooded cloak seen from behind on their natural rocky outcrop quietly contemplating the fjord, full silhouette located at x=51%, head at 47% height, lower body ends at y=76% height. Leave room below the silhouette. Water appears from 53% of height. Subtle real light on edges of clothes. Very detailed stones, very natural light. No buildings, no artificial structures or city lights or boats. The last 16% at bottom is dark rugged rock. Only one continuous landscape photo, NOT a mockup.
```

### [Univers](../assets/images/univers.jpg)

Neuf photographies disposées sur trois colonnes et trois lignes.

```text
An art resource for the French fantasy RPG Nuages Polaires. A single contact sheet texture atlas with EXACTLY 3 COLUMNS AND 3 ROWS of nine equal size cinematic widescreen film stills. Overall sheet landscape format 3:2, each panel 3:2. Images meet edge to edge, no gaps, no margins, no gutters, no text, no typographic elements, no inscriptions. The art direction is premium cinematic realism, understated, quiet, rich contrast, deep blacks with beautifully lit scenes of varying palettes, evening light and atmospheric magical realism. Every panel is its own artwork, never blend together. Focal points in the center of each image. TOP ROW from left to right: (1) wide romantic sunbeams through ancient lush green forest with golden dust; (2) warm weathered leather journal with folded pages, ink and a white feather lying on a rock in golden firelight at twilight, close up; (3) side profile portrait of a mysterious young adult brunette woman with long windswept hair in a dark blue traveler's cloak with high collar against a clear cyan dusk sky, bright soft rim light on cheekbone, majestic. SECOND ROW left to right: (4) three distant adult travelers in long cloaks walking a ridge toward snowy peaks under dramatic peach clouds; (5) breathtaking glowing silver wave of magical water spiraling around outstretched fingers of a single elegant hand against dark midnight blue, intricate underwater droplets; (6) portrait of an otherworldly imposing great white stag with branching antlers emerging from a teal misty forest, glowing eyes. BOTTOM ROW left to right: (7) intricate silver polyhedral roleplaying dice on midnight violet velvet with scattered gold dust, macro shot in raking bluish light; (8) dawn pink clouds and blue mountaintops, a vast sea of white clouds in a mountain valley, very high up; (9) ornate well worn antique brass compass with a windrose on stone at sunset, macro, soft golden background. No buildings, no text, no watermarks, no rounded corners, no framing. A single perfectly aligned three by three grid filling the entire canvas.
```

### [Serments et bestiaire](../assets/images/serments.jpg)

Trois colonnes et quatre lignes. Les dix premiers visuels correspondent aux Serments de départ et le loup sert d’illustration par défaut. Les Serments personnalisés conservent le paysage boréal.

```text
Create one cinematic texture atlas for Nuages Polaires, a French roleplaying world in the remote future when human constructions have almost entirely disappeared. A precise 3 column by 4 row contact sheet, 12 equal cinematic wide landscape photographs, all with aspect ratio 2:1, overall ratio of sheet 3:2 landscape. Edge-to-edge perfect grid of THREE COLUMNS and FOUR ROWS, no gutters, no borders, no labels, no writing. Each scene is entirely separate. Cinematic live-action magical realism with deep indigo northern dusk lighting, painterly atmospheric softness, dramatic rim light, realistic skin, rich textures, colored light. Sophisticated, grounded, a world of natural wilderness and auroras. First TEN are ten different close portraits of original wandering adult human fantasy archetypes. Wide framing each, with face at center, mid-height, tack sharp near eyes, elemental environment all around. No words or symbols. Top row left: poised dark-haired adult woman duelist with high collar looking left, cool blue light, mountain backdrop. Top middle: wild rugged broad-shouldered bearded man with tousled reddish hair in furs against orange firelit mist. Top right: resolute black woman with very short hair in brushed silver shoulder armor in a soft white-gold shaft of light. Second row left: a dark hooded mysterious male scout within a moss forest, green light. Second row center: a woman tracker with braided hair, rugged leather and fur collar, wintry forest at dawn, cool turquoise. Second row right: athletic windswept young adult man with auburn hair, looking towards a distant spot, autumn leaves in golden brown light. Third row left: magical woman with red hair surrounded by swirling ice and fire, bright contrasting blue and tangerine. Third row center: a silver haired man surrounded by translucent teal spirit wisps. Third row right: a dark-skinned woman with tight curls surrounded by spectral purple mist. Bottom row left: enigmatic arcanist in a deep blue cloak, soft blazing blue spherical light hovering next to their face reflected in their eyes. Bottom middle: wildlife photograph a wild silver wolf on a misty hillside with dark green pines in the background. Bottom right: moody wild coastal cliffs draped in grass above a dark ocean at a pink sunset. Absolutely no buildings, no modern technology, no weapons, no visible text anywhere. Each tile must read clearly as a high-end cinematic still when small in a gallery.
```
