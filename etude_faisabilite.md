# Rosace : étude de faisabilité

Écrit le 2026-11-27, complété le même jour avec les 5 fichiers `.cfdg` et leurs images.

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

Correspondances établies d'après la grille et le fond de chaque image. Les fichiers 1550, 3174 et 3175 citent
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

Écarts connus avec Context Free, sans effet visible jusqu'ici : CFDG développe d'abord les formes les plus grandes, donc
à z égal ses petites formes passent devant les grandes ; ici, l'ordre de création suit l'ordre d'écriture, en profondeur.
Les marges autour de la grille sont réglées à la main par œuvre (`marge` dans `prereglages.js`).

## 6. Le flocon à branches (nouvel exemple)

Pas de fichier d'origine : il est à concevoir. Proposition : symétrie diédrale d'ordre 6 (D₆) ; une **branche** est
une tour allongée (losange ou triangle étiré) qui, à intervalles, fait naître deux sous-branches symétriques à ±60°,
réduites, et ainsi de suite (récursion), avec longueur et angle légèrement tirés au sort. Il utilise le même
moteur, avec une brique de plus : le miroir (`flip`) pour la symétrie de chaque branche. Il sert aussi à vérifier
que le moteur n'est pas enfermé dans le modèle des cinq premières œuvres.

## 7. Organisation proposée (comme braid-blackboard)

```
rosace/
  README.md, LICENSE, LICENCES.md, etude_faisabilite.md
  exemples/cfdg/            les 5 fichiers d'origine
  exemples/imgs/            les 5 rendus de la galerie (référence)
  web/
    index.html, rosace.css
    moteur.js               grammaire, versions pondérées, couleurs HSBA, générateur à graine → liste de tours
    rendu_gl.js             WebGL 2 instancié (tours déroulées par le processeur graphique)
    rendu_2d.js             repli Canvas 2D, export PNG
    travail.js              Web Worker (expansion, tri)
    interface.js            panneaux, adresse, préréglages
    prereglages.js          les 5 œuvres + le flocon à branches
    deploie.sh, publie.sh   (deploie.conf ignoré par git)
  tests/                    node --test : empreinte de chaque préréglage + graine
  .github/workflows/        publication GitHub Pages
```

- JavaScript en modules, **sans dépendance ni étape de construction** : on ouvre `index.html` et ça marche.
- Dépôt git local, poussé sur GitHub (commits signés `xysticus`) et sur le serveur personnel, avec `git publie`
  et un `deploie.conf` local ignoré par git, comme pour braid-blackboard.

## 8. Étapes

1. **Moteur** : grammaire JSON, versions pondérées, transformations, couleurs relatives exactes, z, graine ; sortie =
   liste de tours. Tests de reproductibilité. Traduction de 3174 en JSON à la main.
2. **Prototype de rendu WebGL 2** de 3174 ; mesures ordinateur et téléphone ; comparaison avec `full_3174.jpg`.
3. Les quatre autres œuvres (dont 3189 et son tri pour les transparences) ; graines figées.
4. Interface en cinq panneaux (téléphone d'abord : panneau repliable sous l'image) ; état dans l'adresse.
5. Flocon à branches.
6. Export PNG haute définition, Worker, rendu progressif ; publication.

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

## 9. Conclusion

**Faisable.** Les cinq œuvres utilisent un sous-ensemble réduit et homogène de CFDG (trois primitives, des tours en
dégradé, des couronnes, une récursion à versions pondérées, une grille). Il se traduit directement en JavaScript,
et il fournit tout naturellement le vocabulaire de l'interface.

Le seul vrai risque est **la performance** : 1 à 2,5 millions de formes par tableau. Le rendu par tours instanciées
en WebGL 2 y répond sur le papier ; il faut le confirmer tout de suite par un prototype mesuré sur téléphone.
La fidélité aux images d'origine sera celle du style (mêmes règles, mêmes couleurs, même ordre de dessin), avec une
graine figée par préréglage, mais pas celle des tirages exacts.

## Questions ouvertes

- Ces œuvres sont-elles les tiennes, et peut-on mettre les `.cfdg` et les images dans le dépôt public (avec la
  mention de *Voronoi*, #1288, par AK) ? Sous quelle licence ?
- Le flocon à branches : la proposition de la section 6 te convient-elle, ou as-tu une image en tête ?
- Nom du dépôt GitHub : `rosace` ?
