# Progression commune du compagnon

Décision du 24 septembre 2026, intégrée à la version v297. Ce document décrit la fusion de l'XP du personnage et de son serment. Les anciennes fiches sont converties à la lecture ; les données converties sont persistées à leur prochaine sauvegarde autorisée.

## Règles de jeu

Le personnage possède un seul niveau et une seule barre d'expérience. Il commence au niveau 1 avec 0/30 XP. Le seuil pour passer au niveau suivant vaut `niveau × 30` ; l'XP excédentaire est conservée après chaque montée de niveau.

Les récompenses de combat et la fusion des Gemmes de Sang alimentent le même compteur. Les gemmes donnent toujours respectivement +5, +20 ou +50 XP selon leur type. La fusion retire les gemmes utilisées de l'inventaire ; elle est refusée si le stock est insuffisant. Le crédit d'XP et le retrait sont enregistrés dans la même sauvegarde de fiche : aucun des deux n'est annoncé comme confirmé si cette sauvegarde échoue. Les gains de PV, EP et EM utilisent les valeurs du serment effectif, y compris ses personnalisations. Les dégâts et les capacités de la branche utilisent le niveau du personnage.

### Lire l’arbre des Serments

**Serments** ouvre directement l’arbre, tout comme **Les Serments** sur l’accueil public. Choisis une arme, un sceau et un niveau. Le grand nombre indique le **maximum théorique au niveau choisi**, hors équipement et effets de combat. Le gain par niveau figure juste en dessous.

Au niveau 1, tous les personnages commencent avec **30 PV, 50 EP et 20 EM**. Pour chaque réserve, l’arbre calcule `base du niveau 1 + gain du Serment × (niveau − 1)`. Au niveau 6, le Duelliste a gagné cinq niveaux. Ses PV atteignent donc `30 + 6 × 5 = 60`.

| Duelliste | PV | EP | EM | Dégâts de l’arme |
|---|---:|---:|---:|---:|
| Niveau 6 | 60 | 80 | 30 | 17 |
| Gain par niveau | +6 | +6 | +2 | +1 |

**Copier le lien** permet de partager la branche affichée. L’exploration laisse ta fiche intacte. Le MJ valide ton choix sur Discord.

### Dégâts à chaque niveau

Une frappe ordinaire ou un tir inflige les dégâts de base de l’arme du Serment plus le niveau du personnage. Un coup de poing inflige 3 plus ce niveau. Ces valeurs s’entendent avant défense et modificateurs de combat.

Chaque technique offensive native acquise progresse dès le niveau suivant. Le catalogue fixe deux valeurs de référence par effet, aux niveaux 2 et 10 pour une branche basique, aux niveaux 10 et 20 pour une branche aguerrie. Ces deux points définissent une droite. Le gain continue au même rythme au-delà du second point.

Pour un niveau `n`, deux niveaux de référence `a` et `b` et deux montants `A` et `B` qui incluent déjà le niveau, la valeur vaut `arrondi(A + (n − a) × (B − A) / (b − a))`. L’arrondi se fait à l’entier le plus proche, vers le haut en cas d’égalité. On repart toujours des valeurs de référence, sans cumuler les arrondis ni ajouter le niveau une seconde fois.

| Duelliste, avant défense | Niv. 2 | Niv. 3 | Niv. 4 | Niv. 5 | Niv. 6 | Niv. 10 | Niv. 11 |
|---|---:|---:|---:|---:|---:|---:|---:|
| Frappe ordinaire | 13 | 14 | 15 | 16 | 17 | 21 | 22 |
| Élan Tranchant à distance | 8 | 11 | 13 | 16 | 18 | 28 | 31 |
| Taille Double, par frappe | 7 | 9 | 11 | 13 | 16 | 24 | 26 |

Au niveau 6, Taille Double inflige jusqu’à 32 dégâts. Les deux frappes de 16 se défendent séparément. Élan Tranchant et Taille Double sont deux choix de branche distincts.

Les coûts et bonus secondaires évoluent entre leurs deux références puis restent bornés. Les dégâts, les soins de Soin Enchaîné et les PV des invocations continuent de progresser. Une provocation et une marque de duel ne causent aucun dégât immédiat.

### Réglages de l’administrateur

Dans **Équipe → Atelier serments**, ouvre le Serment puis choisis **Progression → Régler la progression** sur la branche concernée. Les valeurs de référence incluent déjà le niveau. Pour une frappe à deux portées, règle séparément la distance et le contact. Pour une attaque multiple, indique le montant par coup. Il faut au moins un point de hausse par montée, soit un écart de 8 sur la plage basique et de 10 sur la plage aguerrie. **Valeurs d’origine** rétablit les références par défaut dans le formulaire. **Enregistrer** applique le réglage de la branche aux fiches qui l’utilisent, sans changer l’XP.

Pour une technique libre, écris par exemple « Frappe de 6+Niv dégâts ». Une formule unique progresse d’un point par niveau. Comme en combat, une attaque simple écrite « 6 dégâts » utilise 6 comme base avant l’ajout du niveau. Si plusieurs versions de même nom utilisent les mêmes formules dans le même ordre, la première et la dernière base définissent leur progression. Garde des bases croissantes. Les descriptions purement narratives restent à arbitrer par le MJ.

### Déblocage des capacités

Un personnage commence sans branche. Une branche basique peut être reconnue à partir du niveau 2. Atteindre le niveau 10 permet d’envisager une évolution, qui reste liée à la Résonance et à la validation du MJ. La technique héritée continue de progresser avec le personnage. Les capacités d’éveil ne sont disponibles qu’une fois acquises. Changer de Serment conserve le niveau et l’XP.

La fiche, les outils staff et le PDF présentent la même progression. Les formulaires de récompense distinguent seulement la source du gain : combat ou gemmes.

## Reprise des personnages existants

La règle validée par le propriétaire est de **conserver la progression la plus avancée**, sans additionner les deux anciennes XP.

1. Lire les anciennes progressions personnage (`level`, `xp`, `xpMax`) et serment (`sLevel`, `sXp`, `sXpMax`). Si l'XP atteint déjà un seuil, résoudre d'abord les niveaux acquis selon la courbe correspondante : personnage `niveau × 30`, serment `niveau × 10`, en tenant compte du premier seuil enregistré.
2. Retenir le niveau le plus élevé. À égalité de niveau, retenir la fraction d'XP la plus avancée vers le suivant.
3. Fixer le nouveau seuil à `niveau × 30`, puis y transposer la fraction retenue. Arrondir au point d'XP supérieur, avec un maximum de `seuil − 1` pour ne pas créer un niveau supplémentaire par arrondi.
4. Si le niveau retenu dépasse l'ancien niveau du personnage, ajouter les gains de statistiques correspondant à la différence, selon le serment effectif. Conserver les bonus/malus existants et le déficit de chaque ressource ; un personnage à 0 PV reste à 0 PV.
5. Enregistrer `progressionVersion: 1`. Cette marque empêche toute nouvelle fusion ou attribution répétée des gains lors d'un rechargement ou d'un import.

| Avant : personnage | Avant : serment | Après : progression commune |
|---|---|---|
| Niveau 5, 30/150 XP | Niveau 3, 20/30 XP | Niveau 5, 30/150 XP |
| Niveau 3, 60/90 XP | Niveau 5, 20/50 XP | Niveau 5, 60/150 XP |
| Niveau 5, 30/150 XP | Niveau 5, 30/50 XP | Niveau 5, 90/150 XP |

Le deuxième exemple augmente les statistiques pour les deux niveaux supplémentaires du personnage. La progression la moins avancée ne constitue pas une réserve d'XP à ajouter ultérieurement.

## Données et compatibilité

Les champs actifs sont `level`, `xp`, `xpMax` et `progressionVersion`. Le second triplet historique n'est plus un compteur de jeu. La conversion s'applique aux anciennes fiches et aux imports hérités ; une fiche déjà marquée version 1 garde sa progression commune, même si d'anciens champs subsistent dans une source historique.

La normalisation ne réécrit pas les sauvegardes historiques sur disque et ne modifie pas le texte des récompenses déjà enregistrées dans l'historique. Ces éléments peuvent donc encore mentionner l'ancien système. Les écritures des fiches continuent à utiliser les permissions et contrôles de version existants.
