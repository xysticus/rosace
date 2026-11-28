# Rosace : étude des chemins et des groupes de symétrie

Écrit le 2026-11-28.

> **Vocabulaire (2026-11-28).** Rosace a commencé par des tableaux de médaillons ; il fait maintenant de tout. L'interface dit
> désormais **figure** pour ce que cette page appelle *médaillon* (la boîte « Médaillon » est devenue « Figure », les panneaux
> « Médaillon : départ » et « Médaillon : récursion » sont devenus « Figure : … »), et **cercle** pour *couronne* (« Couronnes
> fixes » → « Cercles fixes »). Les noms internes (clé `medaillon`, type de boîte) n'ont pas changé, pour que les liens et
> les fichiers déjà faits s'ouvrent toujours. Le texte ci-dessous garde les mots de l'époque.

Deux manques de Rosace par rapport à CFDG, les plus utiles pour les rosaces :

1. les **chemins** (`path` : `MOVETO`, `LINETO`, `ARCTO`, `CURVETO`, `CLOSEPOLY`, puis `FILL` ou `STROKE`) : des formes libres et
   des traits, au lieu des seules formes prédéfinies ;
2. les **groupes de symétrie** (`CF::Symmetry`, avec les groupes cycliques, diédraux, les 7 groupes de frise et les 17 groupes
   de papier peint) et le **dessin périodique** (`CF::Tile`).

## 1. Les chemins

### 1.1 Ce que fait CFDG

Un chemin est une forme définie par une suite d'opérations, appelée comme une règle (avec un ajustement), mais qui ne peut pas
appeler de règle elle-même :

- `MOVETO(x, y)` commence un sous-chemin ; `LINETO(x, y)` trace un segment ;
- `ARCTO(x, y, r)` (ou `rx, ry, angle`) : un arc de cercle ou d'ellipse, avec les options sens horaire et grand arc ;
- `CURVETO` : une courbe de Bézier quadratique (un point de contrôle) ou cubique (deux), et sa variante lisse, qui prolonge
  la tangente de la courbe précédente ;
- les mêmes en relatif (`MOVEREL`, `LINEREL`, `ARCREL`, `CURVEREL`) ; `CLOSEPOLY()` ferme le sous-chemin ;
- des boucles à l'intérieur du chemin, dont la transformation s'applique aux points suivants (une étoile en cinq lignes) ;
- puis `FILL` (règle pair-impair ou non nulle) ou `STROKE(épaisseur)` (jointures en onglet, arrondies ou biseautées,
  extrémités plates, arrondies ou carrées ; épaisseur transformée avec la forme, ou constante avec `CF::IsoWidth`) ; sans
  rien, le chemin est rempli.

C'est exactement le modèle des chemins SVG (`M L Q C A Z`) : **un chemin dessiné dans Inkscape se traduit tel quel.**

### 1.2 Comment l'intégrer au rendu

Le rendu actuel dessine des milliers de copies d'une même forme en une seule passe (instanciation), à partir d'un gabarit de
triangles. Un chemin peut garder ce principe : **on le découpe en triangles une seule fois**, puis toutes ses copies (et tous
les étages de ses tours) réutilisent ces triangles.

- **Courbes** : aplaties en lignes brisées, à une finesse choisie d'après la plus grande taille à l'écran d'une copie du
  chemin (connue après le développement de la grammaire) : nettes à l'impression A3 comme à l'écran.
- **Remplissage** : découpage en triangles par la méthode des oreilles (« ear clipping », environ 300 lignes, sans
  bibliothèque), qui gère les sous-chemins intérieurs comme des trous (règle pair-impair). Limite : un chemin qui se recoupe
  lui-même n'est pas traité exactement en règle non nulle (cas rare en dessin ornemental ; signalé).
- **Traits** : chaque segment devient une bande de triangles, avec ses jointures et ses extrémités, calculées une fois. Pour
  que l'épaisseur puisse varier sans refaire le découpage, on garde pour chaque sommet la ligne médiane et la normale : le
  nuanceur place le sommet à « médiane + normale × demi-épaisseur ». L'épaisseur constante à l'écran (`CF::IsoWidth`)
  devient alors un simple calcul dans le nuanceur.
- **Relief (tours)** : un chemin rempli se resserre vers son centre de gravité (calculé au découpage) ; un trait s'amincit
  vers sa ligne médiane, comme les anneaux aujourd'hui. Les deux donnent le dégradé de Rosace.
- **Rendu** : aujourd'hui les gabarits (128 sommets au plus) passent par des valeurs uniformes du nuanceur. Les chemins
  demandent des gabarits plus longs : ils iront dans une texture de sommets, chaque chemin y ayant sa plage. Le reste du rendu
  (ordre par z, transparences, couleurs) ne change pas.

**Coordonnées tirées au hasard.** En CFDG, un point de chemin peut être une expression au hasard : chaque appel dessine alors
un chemin différent, ce qui empêche de découper une seule fois. Proposition : en première version, les points d'un chemin sont
fixes (ou tirés une fois pour le tableau) ; la variété vient des ajustements (échelle, rotation, couleur) et des versions
(plusieurs chemins au hasard). Plus tard, on pourra mettre en cache les découpages par valeurs tirées, pour un nombre limité
de variantes.

### 1.3 Dans l'interface

- Une boîte **Chemin** (famille Sources) : sa liste d'opérations, chacune une ligne de réglages (« ligne vers x y »,
  « courbe vers x y, contrôles x₁ y₁ x₂ y₂ », « arc vers x y, rayon r »…), le choix remplir ou tracer (épaisseur,
  jointures, extrémités), et son aperçu.
- **Coller un chemin SVG** : on colle l'attribut `d` d'un chemin dessiné dans Inkscape (ou tout logiciel de dessin), Rosace le
  traduit en opérations et le recadre dans le carré unité. C'est la façon la plus naturelle pour un artiste de créer une forme.
- **Édition à la main** des points sur l'aperçu (tirer un point, une poignée de courbe) : utile, mais c'est un petit éditeur
  vectoriel ; à faire après le reste.
- Dans les rosaces, deux couches nouvelles : **pétales libres** (la forme d'un pétale donnée par un chemin) et **filet** (un
  trait le long d'un cercle, d'un arc ou d'un chemin, avec relief).

## 2. Les groupes de symétrie

### 2.1 Ce que fait CFDG

`CF::Symmetry` applique un groupe d'isométries à tout le dessin : chaque forme est recopiée par chaque transformation du
groupe. CFDG connaît :

- les groupes **cycliques** C*n* (n rotations) et **diédraux** D*n* (n rotations et n miroirs), autour d'un centre ;
- les **7 groupes de frise** (motif répété le long d'une bande : translations, demi-tours, miroirs, symétries glissées) ;
- les **17 groupes de papier peint** (motif répété dans le plan) : p1, p2, pm, pg, cm, pmm, pmg, pgg, cmm, p4, p4m, p4g, p3, p3m1,
  p31m, p6, p6m, chacun avec son réseau (oblique, rectangulaire, rectangulaire centré, carré, hexagonal) et ses opérations.

`CF::Tile` rend le dessin **périodique** : une tuile qui se raccorde sans couture à ses voisines (les formes qui débordent
d'un bord reviennent par le bord opposé).

(Les noms exacts des réglages et leurs paramètres sont à vérifier dans la documentation de Context Free au moment de
l'écriture ; la géométrie des groupes, elle, est classique.)

### 2.2 Ce qu'a déjà Rosace, ce qui manque

- C*n* et D*n* : faisables aujourd'hui en combinant « Répéter en cercle » et « Miroir » (et les rosaces le font). Une boîte
  **Symétrie** unique les rendra plus simples à poser, avec le choix copies identiques (vraie symétrie) ou variées.
- Frises, papiers peints, tuiles : absents.

### 2.3 Comment l'intégrer

Un groupe de papier peint = un **réseau** (deux vecteurs de translation **a** et **b**) × les **opérations de la maille**
(rotations, miroirs, symétries glissées : de 1 pour p1 à 12 pour p6m). La grammaire de Rosace sait déjà l'exprimer :

- deux répétitions emboîtées le long de **a** et **b** (le nombre de mailles se déduit de la zone à couvrir) ;
- dans chaque maille, une copie du motif par opération, chacune un ajustement (rotation, miroir, translation) ;
- copies identiques (même graine) pour une vraie symétrie, ou variées.

Les 17 groupes et les 7 frises seront décrits par une table (réseau, opérations), vérifiée par des tests : par exemple, pour
chaque groupe, l'image transformée par chaque opération doit retomber sur elle-même.

**Tuile périodique** : le motif est dessiné aussi dans les mailles voisines (3 × 3), et la vue est cadrée exactement sur une
maille. On obtient une tuile qui se raccorde ; un export PNG « tuile » sert de papier peint, de tissu, de fond d'écran.

**Performance.** Un pavage multiplie les formes : 36 mailles × 12 opérations × un médaillon de 50 000 formes dépasse ce que le
moteur développe aujourd'hui. Mais des copies identiques ont les mêmes tours, à une transformation près. D'où une optimisation
qui servira partout (y compris aux six bras identiques d'un flocon) : **développer une seule fois une répétition à copies
identiques, et faire dessiner ses copies par le processeur graphique** (un second niveau d'instanciation : chaque tour est
dessinée une fois par copie, avec la matrice de la copie). Le coût devient celui d'un seul motif, plus le dessin.

### 2.4 Dans l'interface

- Boîte **Symétrie** (famille Placer) : C*n* ou D*n*, centre, copies identiques ou variées.
- Boîte de sortie **Pavage** (à côté de Grille et Composition libre) : le groupe (liste des 17, avec un petit schéma de chacun),
  les longueurs de **a** et **b** et leur angle quand le réseau le permet, la zone couverte ; on y branche le médaillon.
- Boîte **Frise** : un groupe de frise le long d'une bande, ou **autour du tableau** (un cadre ornemental : la frise suit les
  quatre côtés, les coins traités à part).
- Option **tuile périodique** dans le Pavage, et export « tuile ».
- Dans les panneaux (sans graphe), une disposition « pavage » à côté de « grille » et « composition libre ».

## 3. Étapes proposées

**Chemins**

1. Le modèle des chemins (opérations, remplir ou tracer), l'aplatissement des courbes, le découpage en triangles, les traits ;
   des tests de géométrie (aires, trous, jointures).
2. Le rendu : gabarits dans une texture, relief des chemins remplis et des traits, épaisseur constante.
3. La boîte Chemin, l'import d'un chemin SVG, l'aperçu ; les couches « pétales libres » et « filet » des rosaces.
4. Plus tard : édition des points à la souris ; variantes au hasard mises en cache.

**Symétries**

5. La boîte Symétrie (C*n*, D*n*).
6. Les répétitions identiques dessinées par le processeur graphique (l'optimisation ci-dessus), mesurée sur les flocons.
7. La table des 17 groupes et des 7 frises, avec ses tests ; la sortie Pavage ; la Frise, droite et en cadre.
8. La tuile périodique et son export.

Les deux chantiers sont indépendants ; l'optimisation de l'étape 6 profite aux deux (des chemins répétés en symétrie).

### 3 bis. Chemins : étapes 1 à 3 faites (2026-11-28)

- `web/chemins.js` : géométrie pure (aplatir les Bézier et les arcs, remplir par la méthode des oreilles avec les trous,
  tracer avec jointures et extrémités, sommets en ligne médiane + décalage), import d'un attribut `d` SVG ; testée (aires,
  courbes, coins, sens des arcs).
- Rendu : forme CHEMIN, découpage à un quart de pixel de la plus grande taille (cache), sommets dans une texture ; relief :
  un remplissage se resserre vers son centre de gravité, un trait s'amincit vers sa ligne médiane.
- Boîte **Chemin** dans le graphe (SVG collé, remplir ou tracer, épaisseur, jointures, extrémités, relief comme une tour) ;
  exemple « Chemins (nœuds) ».
- Rosaces : couche **chemin SVG** (filet, motif libre, répété autour du centre) et **pétales libres** (forme « chemin SVG »,
  évidés possibles) ; exemple « Rosaces libres (chemins) ».

Reste : l'édition des points à la souris (étape 4, plus tard).

### 3 ter. Symétries : étapes 5 à 7 faites (2026-11-28)

- **Boîte Symétrie** : Cn, Dn (axe du miroir réglable), copies identiques ou variées.
- **Copies identiques dessinées par le processeur graphique** : le moteur ne développe qu'une copie d'une répétition à
  même graine qui ne fait que déplacer, tourner ou refléter ; les autres sont des matrices appliquées à sa descendance
  (groupes emboîtables), et le rendu dessine chaque plage une fois par copie. Flocons 708 → 111 tours, rosaces de pierre
  6 548 → 2 302, papier peint p6m : 2,8 millions de formes pour 8 tours. Testé : mêmes formes qu'en déroulant tout.
  Transparences : tout est déroulé (tri par profondeur).
- **Les 17 papiers peints et les 7 frises** (`web/symetries.js`) : tables vérifiées par des tests (fermeture à une
  translation du réseau près, nombres d'opérations, p3m1 et p31m distingués). Dans une maille, une seule répétition dont
  chaque copie choisit son opération par son rang (valeur `{ indice }` du moteur) : les copies restent identiques.
- **Graphe** : boîtes Pavage (motif pavé, pour un fond) et Frise (en ligne, ou en cadre avec ses coins) ; sortie
  « Pavage (tableau) » ; les sorties ont une entrée facultative « décor » (fond, cadre), centrée sur le tableau, et un
  réglage « recadrer » (largeur de la vue) ; le panneau d'une sortie change de disposition en gardant ses liens.
- **Panneaux** : disposition « pavage (papier peint) » et réglage « recadrer ». Exemples « Papier peint (p6m) » et
  « Pavage et frise (nœuds) ».

### 3 quater. Étape 8 faite (2026-11-28) : la tuile périodique

Case « tuile périodique » d'un pavage (panneaux et sortie « Pavage (tableau) ») : la vue est cadrée exactement sur la période
rectangulaire du réseau (A × B ; A × A√3 pour l'hexagone ; pas de tuile pour un réseau oblique, sauf à angle droit), le
pavage étendu tout autour ; l'export PNG donne une tuile qui se raccorde sans couture, et la page la montre répétée sous
l'image pour juger du raccord. Testé : toute forme décalée d'une période retombe sur une autre (p4g, p6m, cmm, pg).

En chemin : le rendu ne dessine plus les copies hors de la vue (chaque groupe connaît la boîte de sa première copie) ; le
plafond de formes porte sur ce que le moteur développe, et les groupes encore ouverts à une coupure se referment.

Le programme de l'étude est réalisé, sauf l'édition des points d'un chemin à la souris (laissée pour plus tard).

## 4. Risques

- **Découpage des chemins** : les chemins qui se recoupent (règle non nulle) ne seront pas exacts en première version.
- **Coordonnées au hasard** dans les chemins : pas en première version (voir 1.2).
- **Volume des pavages** : sans l'optimisation de l'étape 6, un pavage de grands médaillons sera lent ; avec, il reste borné
  par le nombre de tours d'un motif.
- **Coins des frises en cadre** : un choix esthétique autant que technique (motif de coin dédié, ou frise qui tourne).

Aucun risque bloquant : les chemins se ramènent à des gabarits de triangles, que le rendu sait instancier ; les groupes de
symétrie se ramènent à des répétitions transformées, que la grammaire sait exprimer.

## 5. Décisions (2026-11-28)

- **Chemins** : l'import d'un chemin SVG (dessiné dans Inkscape) est la façon principale de créer une forme ; l'édition à la
  souris viendra plus tard.
- **Coordonnées au hasard** dans les chemins : pas nécessaires.
- **Pavages** : pour les trois usages (tableaux entiers, fonds sous les médaillons, cadres en frise).
- **On commence par les chemins.**
