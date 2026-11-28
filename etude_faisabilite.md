# Rosace : étude de faisabilité

Écrit le 2026-11-27, complété le même jour avec les 5 fichiers `.cfdg` et leurs images. Mis à jour le 2026-11-28 : une sixième
œuvre (section 1), la comparaison avec Context Free lui-même et le rendu « comme Context Free » (section 9), l'organisation
réelle des fichiers (section 7), puis la grammaire hors contexte face au « bout » d'une récursion, avec l'exemple de l'arbre
(section 9 bis).

> **Vocabulaire (2026-11-28).** Rosace a commencé par des tableaux de médaillons ; il fait maintenant de tout. L'interface dit
> désormais **figure** pour ce que cette page appelle *médaillon* (la boîte « Médaillon » est devenue « Figure », les panneaux
> « Médaillon : départ » et « Médaillon : récursion » sont devenus « Figure : … »), et **cercle** pour *couronne* (« Couronnes
> fixes » → « Cercles fixes »). Les noms internes (clé `medaillon`, type de boîte) n'ont pas changé, pour que les liens et
> les fichiers déjà faits s'ouvrent toujours. Le texte ci-dessous garde les mots de l'époque.

But : un framework JavaScript, sans installation, qui tourne dans Firefox (ordinateur) et sur téléphone, pour
recréer des **tableaux de médaillons à symétrie centrale** à la manière des designs faits autrefois avec Context
Free (CFDG). La syntaxe CFDG n'est pas conservée : tout se choisit dans l'interface (motifs de base, combinaisons
et probabilités, couleurs, nombre de lignes et de colonnes). Le hasard est piloté par une **graine**.

Obligatoire : retrouver les 5 œuvres de la galerie ; ajouter un exemple de flocon à branches.

## 1. Les sources

| id galerie | fichier (`exemples/cfdg/`) | image (`exemples/imgs/`) | syntaxe | grille | fond |
|---|---|---|---|---|---|
| 1550 | `TableauFroid.cfdg` | `full_1550.jpg` | CFDG 2 | 8 × 8, pas 1,2 | bleu-noir |
| 3174 | `FloconsAlignes5.cfdg` | `full_3174.jpg` | CFDG 2 | 4 × 4, pas 1,2 | bleu-noir |
| 3175 | `FloconsAlignes5(1).cfdg` | `full_3175.jpg` | CFDG 2 | 6 × 6, pas 1,2 | blanc |
| 3182 | `TableauFroid2.cfdg` | `full_3182.jpg` | CFDG 3 | 4 × 4, pas 1 | noir |
| 3189 | `FleursDesChamps2.cfdg` | `full_3189.jpg` | CFDG 3 | 3 × 3, pas 1 | noir |
| 3200 | `seashellovePyramixNegative.cfdg` | `full_3200.jpg` | CFDG 3 | aucune (une seule composition) | blanc |

Correspondances établies d'après la grille et le fond de chaque image. La sixième, 3200 (ajoutée le 2026-11-28), sort du
cadre des tableaux de médaillons : une coquille en spirale qui se ramifie sans fin (deux récursions imbriquées, sans hasard),
variation sur *seashelllove* de minimaleye (n° 3197). Elle est décrite par un graphe de boîtes (voir `etude_noeuds.md`) et
posée dans un tableau en grille de 1 × 1. Les fichiers 1550, 3174 et 3175 citent
leur source : « Tower principles borrowed from id #1288, *Voronoi*, by AK, July 2008 ». Il faudra garder cette
mention dans le README.

## 2. Ce que les 5 œuvres ont en commun

Les cinq reposent sur **la même architecture à quatre étages**. C'est une bonne nouvelle : l'interface peut parler
ce langage-là plutôt que celui, général, de CFDG.

1. **La tour** (`tower`, `little_tower`, `tower_round`…) : une primitive (`TRIANGLE` ou `CIRCLE`) redessinée
   en boucle, chaque fois un peu plus petite (× 0,99 ou × 0,98), un peu plus haut (`z 1`), avec une luminosité qui
   dérive (`b ±0,01` à `±0,09`). La récursion s'arrête quand la forme fait moins de 0,3 pixel. Le résultat est un
   triangle ou un disque **en dégradé** vers son centre. C'est la brique visuelle de tout le reste.
2. **Le motif** (`quatre_sommets`, `trois_sommets`) : une grande tour triangulaire et trois petites tours (× 0,5)
   posées aux trois sommets. Il existe parfois en deux versions tirées au sort : triangles ou ronds (3175), avec ou
   sans grande tour (3189, poids 1 contre 0,2).
3. **La couronne** : le motif répété en tournant. Ce sont 2 copies à 60° ou 4 copies à 30° ; c'est 8 copies à 15° dans 3189. Avec
   la symétrie d'ordre 3 du motif, ça donne des étoiles à 6, 12 ou 24 branches.
4. **Le médaillon** (`flocon`), récursif : une couronne, puis à nouveau un médaillon plus petit (× 0,5 à × 0,98),
   tourné de 15° ou 30°, placé au-dessus (`z 15`, `z 50`, `z 80`, `z 100`), avec un décalage de teinte (`h 105`,
   `h 180`…). **C'est ici qu'est le hasard** : 2 à 8 versions pondérées, qui varient le nombre de copies de la
   couronne, le facteur d'échelle et l'angle (`taille()` et `angle()` tirés parmi une liste en CFDG 3).

Et au-dessus, **le tableau** : une grille L × C de médaillons, chacun avec un angle de départ (fixe 15° ou tiré
dans [0, 30°)) et une couleur de départ (fixe, ou teinte tirée dans [0, 180) ou [0, 360)). Dans 3182, deux
couronnes fixes vert-jaune sont ajoutées sous chaque médaillon (l'« herbe » de l'image).

**Proposition pour l'interface :** ces cinq étages deviennent les cinq panneaux de réglage : *tours* (primitive,
raison, dérive de couleur), *motifs* (assemblage de tours), *couronnes* (motif, nombre de copies, angle),
*médaillon* (versions avec poids, échelle, rotation, teinte, couche), *tableau* (lignes, colonnes, pas, fond, angle
et couleur de départ fixes ou au hasard). Sous le capot, le moteur reste une petite grammaire générale décrite en
JSON, pour ne pas s'enfermer : on pourra ajouter d'autres briques (le flocon à branches, des chemins) sans le
réécrire.

## 3. Points de sémantique CFDG à reproduire fidèlement

Ils déterminent l'aspect, il faut les reproduire exactement :

- **Couleur de départ** : noir opaque (teinte 0, sat 0, lum 0, alpha 1). Fond par défaut : blanc (3175 :
  `background {}`).
- **Ajustements relatifs** : `hue` s'ajoute (modulo 360) ; `sat`, `b` et `alpha` déplacent la valeur vers 1 (si
  positifs) ou vers 0 (si négatifs) d'une fraction de la distance restante : `b 0.03` → b + 0,03 × (1 − b).
  C'est ce qui fait les dégradés vers le blanc des tours. Un `a -1` rend transparent (le carré « marge » de 1550,
  et le départ de 3189, que les `a .003` répétés rendent visible peu à peu : l'effet de halo flou).
- **Ordre de dessin** : trié par `z` (relatif, cumulé), puis par ordre de création. Les `z` des tours (+1 par
  étage) **s'entrelacent** avec ceux des médaillons emboîtés (+15, +50…) : le haut d'une grande tour passe
  au-dessus du médaillon suivant. Il faut donc un vrai tri global, pas un dessin médaillon par médaillon.
- **Primitives** : `TRIANGLE` équilatéral de côté 1 centré sur son centre de gravité, `CIRCLE` de diamètre 1,
  `SQUARE` de côté 1. Pas de chemins dans ces 5 œuvres.
- **Seuil d'arrêt** : 0,3 pixel, à la résolution du rendu. **Le nombre de formes dépend donc de la taille de
  l'image** (voir section 5).
- **Cadrage** : l'image est cadrée sur la boîte englobante de toutes les formes (y compris les transparentes : c'est
  à ça que servent les carrés invisibles de 1550, qui fixent les marges).
- **Fonctions CFDG 3** : `rand(n)`, `randint(n)`, `select(i, …)`, paramètre `natural`, `loop n [transfo]`, poids
  `rule .2`. Une fonction comme `taille()` est retirée à chaque appel.

## 4. Graine et reproductibilité

- Générateur pseudo-aléatoire déterministe en JS pur (`sfc32` initialisé par un hachage de la graine) : même graine,
  même image, sur tous les navigateurs.
- Chaque case reçoit sa graine dérivée (`hache(graine, ligne, colonne)`) : changer la taille de la grille ne change
  pas les médaillons déjà là, et l'on peut « relancer » une seule case.
- Les tirages ne dépendent que de la graine, jamais d'un résultat flottant ; la récursion est bornée par un compte
  d'étages calculé à l'avance (log du seuil / log de la raison), pas par une comparaison flottante au fil de l'eau.
- **Tout l'état tient dans l'adresse** : un lien = une œuvre. Les 5 œuvres et le flocon à branches sont des
  préréglages nommés.

**Fidélité aux originaux.** Les règles, poids, couleurs, grilles, fonds et l'ordre de dessin seront identiques.
Les médaillons, eux, sont tirés au hasard : on ne retrouvera pas au pixel près **les mêmes tirages** que l'image
de la galerie (le générateur de Context Free est différent). On choisira pour chaque préréglage une graine dont le
rendu est proche de l'original, puis on la figera. Le banc d'essai comparera nos rendus aux images de
`exemples/imgs/` côte à côte.

## 5. Le vrai défi : le volume de formes

Estimation de l'espérance du nombre de primitives (script de comptage d'après les règles, seuil de 0,3 px, image
de 800 px) :

| œuvre | par médaillon | total |
|---|---|---|
| 1550 (8 × 8) | ≈ 20 000 | ≈ 1,3 million |
| 3174 (4 × 4) | ≈ 74 000 | ≈ 1,2 million |
| 3175 (6 × 6) | ≈ 65 000 | ≈ 2,4 millions |
| 3182 (4 × 4) | ≈ 70 000 | ≈ 1,1 million |
| 3189 (3 × 3) | ≈ 196 000 | ≈ 1,8 million |

Et c'est davantage à plus haute résolution : chaque tour gagne ≈ 70 étages à chaque doublement de la taille.
Pour une impression en 3000 px, on approche les 3 à 4 millions.

Conséquences :

- **Canvas 2D seul ne suffit pas sur téléphone** : un à deux millions d'appels de remplissage, c'est quelques
  secondes sur ordinateur, bien plus sur téléphone.
- **SVG n'est pas réaliste** pour l'export complet (des centaines de Mo). Export **PNG** haute définition
  seulement. Un SVG « allégé » (en relevant le seuil d'arrêt) reste possible en option.
- **Solution retenue : WebGL 2 avec instanciation**, sans bibliothèque (déjà pratiqué dans braid-blackboard). Le moteur
  ne produit pas chaque triangle, il produit **des tours** : une tour = (matrice, couleur de départ, raison,
  dérive de luminosité, nombre d'étages, z de départ). Il y en a quelques dizaines de milliers seulement ; c'est le
  processeur graphique qui déroule les étages. Mémoire et calcul deviennent modestes, même sur téléphone.
- **L'ordre par z** : pour les œuvres opaques (1550, 3174, 3175, 3182), le tampon de profondeur fait le tri tout
  seul (z → profondeur, ordre de création → départage). Pour 3189 (transparences cumulées), il faut dessiner
  vraiment dans l'ordre : on déroule toutes les formes et on les trie sur le processeur (tri par base sur
  tableaux typés, quelques centaines de ms), dans un Web Worker.
- Repli Canvas 2D si WebGL 2 est absent : plus lent, avec seuil relevé.
- Rendu progressif : d'abord un aperçu à seuil grossier, puis l'image fine.

À valider en priorité par un **prototype de rendu d'une seule œuvre (3174)** en WebGL 2, mesuré sur ordinateur et
sur téléphone, avant de construire l'interface.

### 5 bis. Résultats du prototype (2026-11-27)

Le prototype (`web/`) rend **les cinq œuvres**, pas seulement 3174. Comparées côte à côte aux images de la galerie, elles
ont le même style, les mêmes dégradés, les mêmes couleurs et le même cadrage ; seuls les tirages diffèrent, comme prévu.

Mesures sur l'ordinateur de travail (Firefox, Radeon R9 200), image de 624 × 624 px :

| œuvre | tours | formes dessinées | moteur | préparation | processeur graphique | total |
|---|---|---|---|---|---|---|
| 1550 | 7 022 | 1,14 M | 19 ms | 6 ms | 17 ms | 42 ms |
| 3174 | 6 248 | 1,11 M | 18 ms | 5 ms | 18 ms | 41 ms |
| 3175 | 12 618 | 2,10 M | 34 ms | 11 ms | 53 ms | 98 ms |
| 3182 | 5 406 | 1,04 M | 16 ms | 5 ms | 17 ms | 38 ms |
| 3189 | 8 164 | 1,52 M | 27 ms | 125 ms | 55 ms | 207 ms |

Ce qui est acquis :

- **La performance n'est plus un risque sur ordinateur** : moins de 0,1 s pour les œuvres opaques. Le développement de la
  grammaire est si rapide (≈ 20 ms) que le Web Worker n'est pas nécessaire pour l'instant.
- **Le tampon de profondeur avec le test LEQUAL**, et un dessin dans l'ordre de création, reproduisent exactement l'ordre de
  CFDG pour les formes opaques. À z égal, c'est la dernière forme créée qui l'emporte.
- **Les transparences (3189)** : le tampon de profondeur donnait des bandes noires (une forme presque transparente cachait
  celles de z inférieur dessinées après elle). Le tri explicite par (z, ordre de création) règle le problème : l'image
  retrouve ses halos. Il coûte 125 ms de préparation (tri natif d'un tableau de flottants 64 bits) et **86 000 appels de
  dessin**, parce que triangles et disques alternent dans l'ordre trié. C'est le point à alléger pour le téléphone (dessiner
  les disques et les triangles avec le même nuanceur, pour n'avoir qu'un appel).
- **Hasard positionnel** : chaque appel de règle a sa graine, tirée de celle de son parent et de son rang. L'image a la
  même structure à toutes les résolutions (vérifié par un test), et le cadrage se calcule par une passe grossière avant la
  passe fine.

**Téléphone : validé** (2026-11-27). Sur le téléphone de l'auteur, tout fonctionne et le rendu est immédiat, 3189 compris : l'allègement
des appels de dessin pour les transparences n'est pas nécessaire pour l'instant.

Écarts connus avec Context Free à cette date, jugés sans effet visible : CFDG développe d'abord les formes les plus grandes,
donc à z égal ses petites formes passent devant les grandes ; ici, l'ordre de création suit l'ordre d'écriture, en profondeur.
Les marges autour de la grille sont réglées à la main par œuvre (`marge` dans `modele.js`). *Le premier écart s'est révélé
visible sur les halos de 3189, et l'anticrénelage en cachait un autre : voir la section 9.*

## 6. Le flocon à branches (nouvel exemple)

Pas de fichier d'origine : il est à concevoir. Proposition : symétrie diédrale d'ordre 6 (D₆) ; une **branche** est
une tour allongée (losange ou triangle étiré) qui, à intervalles, fait naître deux sous-branches symétriques à ±60°,
réduites, et ainsi de suite (récursion), avec longueur et angle légèrement tirés au sort. Il utilise le même
moteur, avec une brique de plus : le miroir (`flip`) pour la symétrie de chaque branche. Il sert aussi à vérifier
que le moteur n'est pas enfermé dans le modèle des cinq premières œuvres.

## 7. Organisation (comme braid-blackboard)

Proposée le 2026-11-27, telle qu'elle est le 2026-11-28 :

```
rosace/
  README.md, LICENSE, LICENCES.md, LICENSE-CC-BY-4.0.md
  etude_faisabilite.md, etude_noeuds.md, etude_chemins_symetries.md
  exemples/cfdg/            les 6 fichiers d'origine
  exemples/imgs/            les 6 rendus de la galerie (référence)
  web/
    index.html, rosace.css, guide.html (et ses captures, guide/)
    moteur.js               grammaire, versions pondérées, couleurs HSBA, hasard positionnel → liste de tours
    rendu_gl.js             WebGL 2 instancié (tours déroulées par le processeur graphique), rendu comme Context Free
    calcul.js               Web Worker : le calcul d'une image hors du fil de la page
    modele.js               le modèle « en panneaux » et sa compilation ; les 5 œuvres en grille, les exemples
    editeur.js, valeurs.js  les panneaux de réglage
    graphe.js, noeuds.js    le graphe de boîtes : sa traduction en grammaire, son éditeur
    exemples_noeuds.js      les exemples en graphe et l'œuvre 3200
    conversion.js           « Ouvrir en nœuds » : un tableau des panneaux traduit en graphe
    chemins.js, symetries.js  chemins SVG ; groupes de symétrie, papiers peints, frises
    interface.js, galerie.js, partage.js, dialogue.js
    essais.html             essais de l'éditeur dans le navigateur
    deploie.sh, publie.sh   (deploie.conf ignoré par git)
  tests/                    node --test : moteur, modèle, graphe, chemins, symétries, syntaxe des modules
  .github/workflows/        publication GitHub Pages
```

Pas de `rendu_2d.js` : le repli Canvas 2D n'a jamais été nécessaire (WebGL 2 est là partout où l'on a essayé). Les
préréglages sont dans `modele.js` et `exemples_noeuds.js` plutôt que dans un `prereglages.js`.

- JavaScript en modules, **sans dépendance ni étape de construction** : un petit serveur local suffit (les modules ne se
  chargent pas depuis `file://`).
- Dépôt git local, poussé sur GitHub (commits signés `xysticus`) et sur le serveur personnel, avec `git publie`
  et un `deploie.conf` local ignoré par git, comme pour braid-blackboard.

## 8. Étapes

1. **Moteur** : grammaire JSON, versions pondérées, transformations, couleurs relatives exactes, z, graine ; sortie =
   liste de tours. Tests de reproductibilité. Traduction de 3174 en JSON à la main. *Fait.*
2. **Prototype de rendu WebGL 2** de 3174 ; mesures ordinateur et téléphone ; comparaison avec `full_3174.jpg`. *Fait.*
3. Les quatre autres œuvres (dont 3189 et son tri pour les transparences) ; graines figées. *Fait.*
4. Interface en cinq panneaux (téléphone d'abord : panneau repliable sous l'image) ; état dans l'adresse. *Fait.*
5. Flocon à branches. *Fait.*
6. Export PNG haute définition, Worker, rendu progressif ; publication. *Fait, sauf le rendu progressif : le calcul se fait
   dans un Worker (2026-11-28), l'image précédente reste affichée et un petit anneau tourne pendant le calcul, ce qui suffit.*

### 8 bis. L'interface d'édition (2026-11-27)

Faite (étape 4). `web/modele.js` décrit un tableau par les cinq étages de la section 2 (tableau, médaillon et sa récursion,
couronnes fixes, motifs, tours) et le compile en grammaire pour le moteur ; les cinq œuvres y sont décrites, donc modifiables.
`web/editeur.js` en fait des panneaux repliables (téléphone d'abord : sous l'image ; sur grand écran : à côté). Choix faits :

- une seule zone de saisie par réglage, avec curseur : `15`, `15 ; 30` (au hasard parmi), `0 à 30` (au hasard entre) ;
- probabilités affichées en pourcentage à côté des poids ; renommer un motif ou une tour met à jour ses utilisations, et on ne
  peut pas supprimer ce qui est utilisé ;
- garde-fous : raison des tours ≤ 0,995, échelle de la suite < 1, plafond de formes et de nœuds (le moteur s'arrête et le dit) ;
- un tableau se retrouve par son lien (`#oeuvre=…&graine=…`, ou `#t=` + le modèle compressé, ≈ 700 caractères), par « Mes
  tableaux » (stockage du navigateur) ou par un fichier JSON ; export PNG 2000 ou 4000 px.

Les carrés invisibles de 1550 (qui fixaient le cadrage) sont remplacés par une marge équivalente.

### 8 ter. Le flocon à branches (2026-11-27)

Fait (étape 5), d'après le flocon des vitres du tableau « hiver » de poly-ia-test : six bras identiques autour d'un cœur (trois
plats croisés), 2 à 4 ramifications par branche entre 30 et 85 % de sa longueur, par paires à ±60°, de longueur 0,35 à 0,6 fois
ce qui reste de la branche. Ici, sur plusieurs niveaux si l'on veut (les ramifications en portent d'autres), et chaque segment
est une tour de carrés (dégradé glacé). C'est un second type de médaillon (`medaillon.type = 'branches'`), avec son panneau ;
on passe d'un type à l'autre sans perdre les réglages de l'autre.

Trois ajouts au moteur, généraux : les **paramètres de règle** (une branche reçoit sa longueur, comme `shape f(x)` en CFDG 3),
les **copies identiques** (`repete.memeGraine` : toutes les copies ont la même graine, donc les mêmes tirages : les six bras, et
chaque paire de ramifications avec son miroir) et le produit `fois` dans les valeurs. Coût : 16 flocons à un niveau ≈ 50 000
formes, 10 ms.

### 8 quater. Les rosaces (2026-11-27)

À plat, ce que font les médaillons 3D d'un autre projet (médaillons de pierre ; médaillons de verre à pétales), abstrait en un
troisième type de médaillon, `rosace` : une pile de couches de neuf types (disque, anneau, trou, pétales, perles, satellites,
rosace au centre, arcs, anneaux de pétales), chacune avec sa présence (probabilité), son relief (une tour : raison, couche,
dérive, appliquée à la forme de la couche) et sa dérive de couleur. Deux ordres de symétrie par rosace (pétales ; satellites),
tirés pour chaque rosace dessinée. Les satellites et la rosace du centre sont d'autres rosaces (ou la même : fractale).
Correspondances : cerclage et filet → anneaux ; rosette centrale → `centre` ; sous-médaillons, rayons et trous → `satellites`
(taille limitée à rho·sin(π/m)·0,78, comme dans l'original) ; arcs traversants → `arcs` (l'anneau décentré est coupé
analytiquement au cercle limite : |φ − 180°| ≤ 180° − acos((R² − d² − r²) / 2dr)) ; « moins les trous » → disques peints de la
couleur du fond ; pétales évidés → pétale intérieur peint du fond ; anneaux d'écailles du médaillon de verre → `anneauxPetales`
(une règle récursive : longueur, rayon, nombre de pétales et largeur calculés anneau par anneau, forme tirée par anneau).
Matières (or, argent, granite, gemmes…) → **palette** (le médaillon tire une couleur, selon des poids). Placement des
médaillons de tailles diverses sans chevauchement → **composition libre** (même algorithme : tailles triées, essais au hasard).

Ajouts au moteur : formes pétale (vesica), goutte, losange, éventail, lance (gabarits), anneau et arc (paramètres q, alpha ; leur
relief les amincit vers leur ligne médiane au lieu de les rétrécir) ; opérations div, min, max, arrondi, mod, sin, cos, acos ;
appels conditionnels (`si`) ; listes d'ajustements appliqués dans l'ordre ; règle tirée au sort ; couleurs absolues (hx, satx,
bx, ax). Coût : 20 rosaces ≈ 6 000 tours, 50 ms.

### 8 quinquies. Nœuds, chemins, symétries (2026-11-27 et 28)

Au-delà des panneaux, chacun avec sa propre étude :

- **le graphe de boîtes** (`etude_noeuds.md`), à la manière des Geometry Nodes : un tableau se compose en reliant des boîtes
  (sources, placements, combinaisons, récursion, groupes, sorties), traduites dans la même grammaire. « Ouvrir en nœuds »
  traduit n'importe quel tableau des panneaux. Sur téléphone, on ne règle que les boîtes, en liste ;
- **les chemins SVG et les groupes de symétrie** (`etude_chemins_symetries.md`) : formes libres remplies ou tracées, symétries
  Cn et Dn, les 17 papiers peints, les 7 frises, tuile périodique.

## 9. Fidélité à Context Free : la comparaison avec le logiciel (2026-11-28)

Le prototype avait été jugé à l'œil contre les images de la galerie. La sixième œuvre (3200) a montré la limite : ses petites
coquilles étaient des éventails gris là où l'original montre des rosaces rondes à bord sombre. Context Free 3.5.1 a été compilé
depuis ses sources (`cfdg` en ligne de commande, qui lit aussi les fichiers CFDG 2) pour comparer pour de bon. Sa sortie SVG
donne chaque forme, dans l'ordre de dessin, avec sa couleur et son opacité : on peut la confronter forme par forme à notre
développement.

**Le moteur est fidèle.** À la même échelle, mêmes formes (1 010 326 contre 1 010 331 pour 3200 ; 102 788 des deux côtés pour
un médaillon de 3189 au hasard fixé), mêmes couleurs, mêmes `z`, même arrêt à 0,3 pixel. Le code de Context Free (versions 2.2
et 3.4) confirme les choix de la section 3 : `s` à une valeur ne change pas `z` ; tri par `z`, puis ordre d'émission.

**Les écarts étaient dans la peinture des pixels :**

- **le mélange par couverture.** Context Free peint avec AGG : chaque forme se mélange au pixel selon la part qu'elle en
  couvre, l'une après l'autre (c ← c + (couleur − c) × couverture). Pour des milliers de formes emboîtées plus petites qu'un
  pixel, ce mélange successif fonce les détails ; notre anticrénelage (une moyenne exacte) donnait un gris uniforme. Prouvé en
  peignant les formes de Context Free lui-même des deux façons ;
- **l'ordre à `z` égal.** Context Free développe toujours la plus grande forme en premier ; à `z` égal, la plus petite finit
  dessus. Avec des `z` entiers (1 par étage de tour, 100 par niveau), les égalités entre niveaux d'une récursion sont fréquentes,
  et l'ordre de création faisait l'inverse : sans effet sur les formes opaques, mais il inversait la teinte dominante des halos
  transparents de 3189. L'ordre « `z`, puis taille décroissante » reproduit 97,8 % de la séquence de `cfdg` (10 % avant) ;
- **l'arithmétique sur 8 bits.** Opacité et canaux arrondis au 1/255, couleur prémultipliée : pour des couches d'opacité
  0,003, seuls les canaux forts laissent une trace. Effet léger.

**Le rendu « comme Context Free »** (`rendu_gl.js`) imite les trois : tout est dessiné dans l'ordre (z, taille décroissante),
trié par paquets en temps linéaire ; une forme de moins d'un pixel devient une tache de 2 × 2 pixels dont l'opacité vaut sa
surface ; une plus grande reçoit, pixel par pixel, la part qu'elle en couvre, tirée de la distance au bord de la forme entière ;
le mélange suit l'arithmétique d'AGG. Comparé à `cfdg` à 800 et 2 066 px, même aspect, à peine plus clair (gris moyen 190
contre 186). C'est le rendu par défaut de tous les tableaux ; une case permet de revenir au rendu ordinaire.

**Ce que la comparaison n'a pas changé :** les tirages au hasard diffèrent toujours de ceux de la galerie (générateur
différent), et `cfdg` cadre certaines œuvres avec de grandes marges (un réglage de rendu ; notre cadrage colle mieux aux images
de la galerie).

**Le volume, revu.** Les estimations de la section 5 tiennent pour les cinq tableaux. 3200 en demande davantage : 10,5 millions
de formes à 800 px, 38 millions à 2 000 px. Le moteur garde donc un plafond, mais l'image n'est plus jamais coupée (le
développement en profondeur faisait disparaître des pans entiers) : deux sondes rapides, moins détaillées (seuil × 8 et × 4),
mesurent comment le travail croît, et le seuil d'arrêt est relevé d'emblée juste assez (par exemple 0,8 pixel au lieu de 0,3
pour 3200 en 2 000 px). Le calcul se fait dans un Web Worker. Pour 3200 à 900 px : moteur 0,65 s, préparation 0,36 s,
processeur graphique 0,08 s. La parallélisation (plusieurs Workers, une branche de l'arbre chacun) est possible grâce au
hasard positionnel, mais sans besoin pour l'instant.

### 9 bis. Hors contexte : savoir qu'on est au bout (2026-11-28)

Rosace est devenu généraliste (l'interface dit maintenant « figure » et « cercle ») ; un **arbre** l'éprouve : une branche, et à
son bout deux ou trois branches plus petites, angles et échelles au hasard, la couleur passant du brun au vert d'un niveau à
l'autre. Quatre boîtes suffisent. Deux enseignements :

- **Le coût caché des formes fines.** Le moteur arrête une branche quand *son repère* fait moins de 0,3 pixel. Une branche
  étroite (largeur 0,12 de la longueur) disparaît trois niveaux avant l'arrêt : douze fois plus de règles pour rien (2 à 3 s au
  lieu de 0,4). Remède : dessiner dans un repère agrandi, que la Figure réduit, pour que forme et repère aient la même taille.
- **Le bout d'un rameau.** Pour y poser des feuilles, il faudrait savoir qu'on est au bout. Or une grammaire hors contexte ne
  le sait pas : une règle ignore sa profondeur, et l'arrêt dépend de la résolution, qu'elle ne peut pas lire. Deux réponses,
  publiées en deux exemples à comparer :
  - *la fin au hasard* (CFDG 2, strictement hors contexte) : la règle a deux versions, « continuer » (92 %) et « finir » (8 %,
    des feuilles et plus rien). Les feuilles viennent à toutes les hauteurs, parfois grandes sur une grosse branche ;
  - *un compteur*, le paramètre `natural n` de CFDG 3 : transmis de branche en branche, diminué de 1, les feuilles quand il
    atteint 0. Vérifié avec `cfdg` 3.5.1 : `branche(n - 1)` sur un `natural` exige `CF::Impure = 1` (le résultat pourrait être
    négatif) ; `branche(n _ 1)`, la soustraction « propre » qui s'arrête à 0, est acceptée en mode pur. Rosace fait la même
    chose : réglage « compteur » de la Récursion, chaque Suite le transmet par max(0, n − 1), boîte **Au bout** (« continuer »
    tant que n > 0, « fin » sinon), boîte **Compteur** (sa valeur). Les feuilles sont toutes au bout, à la même profondeur.

  Un piège de réglage, au passage : avec 9 à 11 niveaux, le dernier rameau ne mesure plus que 1 à 4 % du tronc, et des feuilles
  proportionnelles à leur branche tombent à un ou deux pixels. À 6 ou 7 niveaux, avec des feuilles 1,5 fois plus longues que le
  rameau, elles se voient.

## 10. Conclusion

**Faisable, et fait.** Les cinq œuvres utilisent un sous-ensemble réduit et homogène de CFDG (trois primitives, des tours en
dégradé, des couronnes, une récursion à versions pondérées, une grille). Il se traduit directement en JavaScript,
et il fournit tout naturellement le vocabulaire de l'interface. La sixième (3200) et l'arbre montrent que le moteur n'y est pas
enfermé : Rosace est devenu un outil généraliste, qui garde la sémantique de CFDG (y compris, avec le compteur, les paramètres
naturels de CFDG 3 en mode pur).

Le risque de **performance** est levé : le rendu par tours instanciées en WebGL 2 tient 1 à 10 millions de formes, sur
ordinateur comme sur téléphone. La fidélité aux images d'origine, d'abord celle du style (mêmes règles, mêmes couleurs, même
ordre de dessin), va maintenant jusqu'à la façon de peindre les pixels, vérifiée contre Context Free lui-même ; seuls les
tirages exacts diffèrent.

## Questions ouvertes

Les trois questions du 2026-11-27 sont réglées : les œuvres sont de l'auteur, publiées sous licence CC BY 4.0 avec la mention
de *Voronoi* (n° 1288, par AK) et de *seashelllove* (n° 3197, par minimaleye) ; le flocon à branches a été fait d'après le
tableau « hiver » de poly-ia-test ; le dépôt s'appelle `rosace`.

Restent ouvertes :

- le rendu comme Context Free reste un peu plus clair que `cfdg` (les taches de 2 × 2 pixels étalent les plus petites formes) ;
- les chemins SVG gardent le rendu ordinaire dans ce mode (pas de distance au bord pour une forme libre) ;
- un rendu progressif ou parallèle, si un jour un tableau paraît trop lent ;
- les paramètres de CFDG 3 au-delà du compteur (des nombres quelconques transmis et calculés d'un appel à l'autre), qui en
  Context Free demandent le mode impur.
