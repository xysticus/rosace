# Rosace : étude d'une programmation par nœuds

Écrit le 2026-11-27, après la version 1.

> **Vocabulaire (2026-11-28).** Rosace a commencé par des tableaux de médaillons ; il fait maintenant de tout. L'interface dit
> désormais **figure** pour ce que cette page appelle *médaillon* (la boîte « Médaillon » est devenue « Figure », les panneaux
> « Médaillon : départ » et « Médaillon : récursion » sont devenus « Figure : … »), et **cercle** pour *couronne* (« Couronnes
> fixes » → « Cercles fixes »). Les noms internes (clé `medaillon`, type de boîte) n'ont pas changé, pour que les liens et
> les fichiers déjà faits s'ouvrent toujours. Le texte ci-dessous garde les mots de l'époque.

But : composer un tableau en reliant des **boîtes** (nœuds) par des **liens**, à la manière des *Geometry Nodes* de Blender,
au lieu (ou en plus) des panneaux actuels. Chaque boîte fait une chose simple (une forme, une répétition en cercle, un tirage
au hasard, une récursion…) ; le graphe entier décrit le médaillon et le tableau.

## 1. Ce que l'on gagne, ce que l'on a déjà

Les panneaux de la version 1 figent trois architectures (couronnes et récursion ; flocon à branches ; rosace en couches). Tout
ce qui sort de ces cadres demande du code. Un graphe de nœuds les **décompose en briques libres** : on peut mettre un flocon
dans les satellites d'une rosace, faire tourner une couronne de pétales dans une récursion CFDG, répéter n'importe quoi en
cercle, en grille ou en miroir, et réutiliser un sous-graphe comme une nouvelle brique.

Bonne nouvelle : **le moteur sait déjà tout faire**. La grammaire de `moteur.js` (règles à versions pondérées, appels
transformés, répétitions, copies identiques, paramètres, variables, conditions, valeurs au hasard, récursion arrêtée au pixel)
est exactement le langage dans lequel un graphe de nœuds peut se traduire. Le rendu WebGL, la graine positionnelle, la galerie,
les liens, les formats et les exports restent tels quels. **Le travail est dans l'éditeur, pas dans le moteur.**

## 2. Correspondance avec les Geometry Nodes

| Blender (Geometry Nodes) | Rosace |
|---|---|
| géométrie, instances | **motif** : un ensemble de formes posées (au bout du compte, des tours) |
| *Instance on Points*, *Grid*, *Curve Circle* | **Répéter** en cercle, en ligne, en grille ; **Placer** aux sommets d'un gabarit |
| *Transform Geometry* | **Transformer** (position, rotation, échelle, miroir, couleur, couche) |
| *Join Geometry* | **Empiler** (l'ordre des entrées est l'ordre des couches) |
| *Switch*, *Random Value* booléen | **Au hasard** (une entrée tirée selon des poids : les versions de CFDG) ; **Présence** |
| *Repeat Zone* | **Récursion** : le motif se redessine en plus petit jusqu'à moins d'un pixel (sans nombre de tours à fixer : c'est la force de CFDG) |
| champs (*fields*, losanges) | **valeur par copie** : réévaluée pour chaque copie (chaque pétale tire sa longueur) |
| valeur simple (ronds) | **valeur figée** : tirée une fois et partagée (les six bras identiques d'un flocon) |
| *Random Value* + *ID*, *Seed* | hasard positionnel : déjà là, chaque copie a sa graine selon sa place dans l'arbre |
| *Math*, *Map Range* | **Calcul** (+ − × ÷, min, max, arrondi, sin, cos…) |
| groupes de nœuds | **groupes** : un sous-graphe devient une boîte, avec ses entrées choisies |
| *Viewer* | **aperçu** : la sortie de la boîte sélectionnée, dessinée à part |

Différence de fond : les Geometry Nodes calculent une géométrie finie, étape par étape. Ici, le graphe se traduit en une
**grammaire paresseuse** : la récursion n'est dépliée qu'au rendu, jusqu'au pixel, à n'importe quelle résolution. On garde ce
qui fait la beauté de CFDG.

## 3. Le catalogue de boîtes proposé

Types de prises (couleur de la prise et du lien) : **motif**, **nombre**, **couleur**, **forme**. Une prise de nombre peut être
« par copie » (losange) ou « figée » (rond), comme dans Blender.

**Sources**
- *Forme* : triangle, disque, carré, pétale, goutte, losange, éventail, lance, anneau, arc → motif.
- *Tour* : une forme redessinée en se réduisant (raison, couche par étage, dérive de couleur) → motif. C'est le dégradé.

**Placer**
- *Transformer* : x, y, rotation, échelle (ou largeur et hauteur), miroir, couleur, couche.
- *Répéter en cercle* : nombre, pas, décalage, copies identiques ou variées.
- *Répéter en ligne*, *en grille*.
- *Miroir* : le motif et son reflet (symétrie diédrale avec *Répéter en cercle*).
- *Placer aux sommets* : un motif sur chaque sommet d'un polygone (le gabarit « grande + 3 aux sommets »).

**Combiner**
- *Empiler* : plusieurs motifs, dans l'ordre des couches.
- *Au hasard* : n entrées de motif, chacune avec un poids ; une est tirée à chaque passage.
- *Présence* : le motif est dessiné avec une probabilité.
- *Peindre du fond* : le motif peint de la couleur du fond (trous, évidements).

**Récursion et réutilisation**
- *Récursion* (une zone, comme la *Repeat Zone*) : la sortie de la zone est réinjectée en entrée, transformée (échelle < 1,
  rotation, couche, dérive). Les versions de CFDG sont une *Récursion* contenant un *Au hasard*.
- *Groupe* : un sous-graphe réutilisable ; un groupe peut s'appeler lui-même (satellites fractals).

**Valeurs**
- *Nombre*, *Couleur*, *Palette* (une couleur tirée selon des poids).
- *Aléatoire* : intervalle ou liste, par copie ou figé.
- *Calcul* : opérations, comme celles déjà dans le moteur.
- *Index* : le rang de la copie dans une répétition (pour alterner les couleurs, varier les tailles).

**Sorties**
- *Médaillon* : le motif final.
- *Grille* (lignes, colonnes, espacement) et *Composition libre* (nombre, tailles, zone, écart) : posent le médaillon ; avec
  le format, le fond et la marge, elles ferment le graphe. Le graphe décrit le médaillon ; ces boîtes de sortie suffisent pour
  le tableau, sans tout mettre en boîtes.

Les trois types de médaillons actuels deviennent des **groupes fournis** (Couronnes CFDG, Flocon, Rosace), ouvrables pour voir
comment ils sont faits. Les cinq œuvres d'origine et les exemples restent donc disponibles, et deviennent modifiables à un
niveau plus fin.

## 4. Deux exemples

Une fleur simple : douze pétales en dégradé, un anneau, un cœur.

```
[Forme : pétale] → [Tour : raison 0,93] → [Transformer : x 0,4, échelle 0,6 × 0,25] → [Répéter en cercle : 12] ─┐
[Forme : anneau] → [Tour : raison 0,9]  → [Transformer : échelle 2] ──────────────────────────────────────────────┼→ [Empiler] → [Médaillon]
[Forme : disque] → [Tour : raison 0,95] → [Transformer : échelle 0,2] ────────────────────────────────────────────┘
```

Les flocons alignés (3174), version nœuds : la récursion contient le tirage des versions.

```
              ┌──────────────── Récursion (suite : échelle 0,8 à 0,92, rotation 15 ou 30, couche +15) ───────────────┐
              │  [Groupe : quatre sommets] → [Répéter en cercle : 4 × 30°] ─┐                                         │
              │  [Groupe : quatre sommets] → [Répéter en cercle : 2 × 60°] ─┴→ [Au hasard : poids 1, 1] → (suite)    │
              └───────────────────────────────────────────────────────────────────────────────────────────────────────┘
                                                              ↓
                                  [Médaillon] → [Tableau : grille 4 × 4, pas 1,2]
```

## 5. Traduction du graphe en grammaire

Chaque boîte de motif devient une règle de la grammaire ; un lien de motif devient un appel ; une boîte de valeur devient une
expression (`{ hasard }`, `{ choix }`, `{ plus }`, `{ fois }`…) placée dans l'appel qui l'utilise. Les points délicats :

- **Par copie ou figé** : une valeur figée devient une variable de la règle appelante (tirée une fois, transmise en
  paramètre) ; une valeur par copie reste une expression dans l'appel (réévaluée à chaque copie). Le moteur fait déjà les deux.
- **Récursion** : la zone devient une règle qui s'appelle elle-même ; l'arrêt au pixel est automatique. Un cycle hors zone ou
  hors groupe est refusé (le lien ne se pose pas).
- **Copies identiques** : `memeGraine` du moteur.
- **Vérification des types** : un lien ne relie que des prises compatibles (un nombre peut aller dans une prise de couleur
  comme teinte, etc.) ; une boîte mal branchée est signalée en rouge, avec la raison.

Coût du calcul : la traduction est instantanée (quelques millisecondes), puis le moteur et le rendu actuels (≈ 50 ms). On peut
donc redessiner **à chaque modification**, comme aujourd'hui.

## 6. L'éditeur

Disposition proposée :

```
┌────────────────────────────── barre (tableau, graine, galerie, lien…) ──────────────────────────────┐
│ ┌───────────── graphe (déplacer, zoomer) ─────────────┐ ┌──── image ────┐                            │
│ │  [Forme]──▶[Tour]──▶[Répéter]──┐                    │ │               │                            │
│ │                                ├─▶[Empiler]─▶[Méd.] │ │   le tableau  │                            │
│ │  [Forme]──▶[Tour]──────────────┘                    │ │               │                            │
│ └─────────────────────────────────────────────────────┘ ├──── aperçu ───┤ (sortie de la boîte choisie)│
│                                                          │  réglages de  │                            │
│                                                          │ la boîte (les │                            │
│                                                          │  panneaux)    │                            │
└──────────────────────────────────────────────────────────┴───────────────┴────────────────────────────┘
```

- Boîtes en HTML (les réglages réutilisent les champs actuels : curseur + valeur, « 15 ; 30 », « 0 à 30 ») ; liens en SVG
  (courbes de Bézier). Déplacement et zoom du graphe au doigt (pincer) et à la souris.
- Ajouter une boîte : menu par catégories, ou tirer un lien dans le vide (le menu ne propose que les boîtes compatibles).
- Indispensables pour travailler confortablement : **annuler / rétablir**, copier / coller, sélection multiple, regrouper en
  groupe, réorganisation automatique du graphe.
- **Aperçu** de la boîte choisie (même mécanique que la galerie : un contexte WebGL hors écran).
- Le graphe s'enregistre dans le tableau (JSON) : lien, « Mes tableaux », export. Un graphe fait quelques kilo-octets
  compressé : le lien reste utilisable (Firefox accepte des adresses très longues), avec l'export JSON en secours.

**Téléphone** (décidé) : on n'y compose pas de graphe, ce serait ingérable sur un petit écran. On y règle seulement les
curseurs existants : l'image, et en dessous les réglages des boîtes du graphe (les mêmes champs que les panneaux actuels),
rangés par boîte. La composition (poser des boîtes, tirer des liens) se fait sur ordinateur.

**Bibliothèque ou code maison ?** (décidé : **un éditeur écrit pour Rosace**). Il existe des éditeurs de nœuds en
JavaScript (Drawflow, Rete.js, LiteGraph, Baklava), mais Rosace n'a aucune dépendance et les besoins sont précis (types de
prises, zones de récursion, groupes, aperçu) ; un éditeur maison, de l'ordre de 1 500 à 2 500 lignes, est plus sûr qu'une
bibliothèque à adapter.

## 7. Cohabitation avec les panneaux

- Un quatrième type de médaillon, « nœuds » ; les trois autres restent, avec leurs panneaux.
- **« Ouvrir en nœuds »** : tout tableau actuel se convertit en graphe (la conversion se programme type par type, à partir de
  ce que fait déjà `modele.js`). L'inverse n'est pas possible en général : un graphe libre ne rentre pas dans un panneau.
- Les œuvres d'origine et les exemples restent tels quels ; leur version en nœuds s'obtient par conversion.

## 8. Risques

- **Taille de l'éditeur** : c'est l'essentiel du travail (interactions, annuler, groupes, tactile). À contenir par un
  prototype réduit d'abord.
- **Lisibilité des grands graphes** : une rosace de pierre complète fait une quarantaine de boîtes. Les groupes et la
  réorganisation automatique sont nécessaires, pas des options.
- **Par copie / figé** : la notion la plus subtile (elle l'est aussi dans Blender). Il faut la rendre visible (forme des prises)
  et lui donner un défaut sûr par boîte.
- **Téléphone** : bon pour regarder et régler, limité pour composer.

Aucun risque technique bloquant côté moteur et rendu : la traduction vise une grammaire qui existe et qui est testée.

## 9. Étapes proposées

1. **Modèle du graphe et traduction en grammaire**, avec tests : la fleur simple, les flocons alignés (3174), une rosace de
   pierre, construits en graphe dans les tests, doivent donner les mêmes images que la version 1.
2. **Prototype d'éditeur** sur ordinateur : déplacer, zoomer, poser des boîtes, tirer des liens, régler, une douzaine de boîtes
   (Forme, Tour, Transformer, Répéter en cercle, Empiler, Au hasard, Présence, Récursion, Nombre, Aléatoire, Médaillon,
   Tableau), annuler / rétablir. Exemple : la fleur simple.
3. Groupes (et les trois types actuels fournis en groupes), aperçu de la boîte choisie, « Ouvrir en nœuds ».
4. Le reste du catalogue, réorganisation automatique, copier / coller.
5. Sur téléphone : les réglages des boîtes, rangés par boîte, sous l'image (pas de composition de graphe).

### 9 bis. Étape 1 faite (2026-11-27)

`web/graphe.js` : le catalogue des boîtes (forme, tour, transformer, répéter en cercle, en ligne, miroir, empiler, au hasard,
présence, récursion et suite, groupe, rosace et flocon fournis, nombre, calcul, index de copie, médaillon, grille,
composition libre), la validation (types des prises, entrées manquantes, boucles, suites hors de leur récursion, avec la boîte
fautive) et la traduction en grammaire. `tests/graphe.test.js` : **3174, 3175, 3189, les rosaces de pierre et les flocons
reconstruits en graphe donnent exactement les mêmes tours que la version 1** (comparaison bit à bit, plusieurs graines) ; plus
une fleur simple, valeurs par copie ou figées, index de copie, validation.

Clé de l'identité exacte : Transformer, Répéter, Empiler et Présence ne créent pas de règle, ils modifient ou assemblent les
appels de leurs entrées ; seules Tour, Au hasard, Récursion, Groupe et les boîtes fournies en créent une. Le graphe donne
alors le même arbre d'appels, donc les mêmes graines. Au moteur, deux ajouts : `avant` (un ajustement appliqué avant la
répétition : un motif répété puis transformé en bloc) et la variable `#i` (rang de la copie). Les neuf tableaux de la
version 1 sont inchangés (empreintes identiques avant et après).

Pas encore fait : 3182, dont les couronnes fixes ont leur propre couleur absolue alors que la boîte Médaillon applique sa
couleur à tout son motif ; il faudra une couleur absolue dans Transformer (le moteur l'a déjà : hx, satx, bx).

### 9 ter. Étape 2 faite (2026-11-27) : le prototype d'éditeur

`web/noeuds.js` (environ 600 lignes, sans bibliothèque). Un tableau qui a un graphe (`modele.graphe`) s'ouvre en « mode
nœuds » : sur ordinateur, le graphe à gauche, l'image et les réglages de la boîte choisie à droite ; sur écran étroit, pas de
graphe, mais la liste des boîtes avec leurs réglages (comme décidé).

- plan : déplacer (tirer le fond), zoomer (molette, autour du pointeur), « tout voir » ;
- boîtes : couleur par famille, prises colorées par type (motif, nombre, médaillon ; carrée pour une entrée multiple),
  réglages numériques dans la boîte avec une prise pour y brancher une valeur, comme dans Blender ; seuls les réglages
  modifiés ou reliés sont montrés, « … » déplie les autres ;
- liens : tirer d'une sortie vers une entrée ; tirer depuis une entrée reliée détache le lien (lâché dans le vide : supprimé) ;
  types incompatibles et boucles refusés, avec un message ;
- ajouter (menu par famille), choisir, supprimer (Suppr), annuler / rétablir (Ctrl+Z, Ctrl+Maj+Z, instantanés) ;
- groupes : double-clic pour entrer, fil d'Ariane pour revenir ;
- erreurs de traduction : la boîte fautive en rouge, le message en bas du graphe ;
- réglages de la boîte choisie : les champs des panneaux (curseur, « 15 ; 30 », « 0 à 30 », couleurs, choix).

Deux exemples : « Fleur (nœuds) » (nombre de pétales figé, pas = 360 / nombre par une boîte Calcul) et « Flocons alignés
(nœuds) » (groupe, récursion à huit versions). Essais dans le navigateur (`essais.html`) : lien tiré par de vrais événements
de pointeur, refus, valeur modifiée dans une boîte, annuler, rétablir, supprimer, boîte fautive, entrer dans un groupe.

### 9 quater. Étape 3 faite (2026-11-27)

- **« Ouvrir en nœuds »** (menu Plus) : tout tableau des panneaux devient un graphe équivalent (`conversion.js`) : un groupe
  par motif, une Récursion dont le corps est un Au hasard des versions, les couronnes fixes (Transformer en « couleur
  absolue », sous la répétition), les boîtes fournies Flocon et Rosace, la palette dans la boîte Médaillon, Grille ou
  Composition libre. Les neuf tableaux de la version 1 convertis redonnent la même image (testé : bit à bit, et 3182 à
  l'arrondi près). La boîte Médaillon n'applique plus sa couleur à un motif qui a la sienne en absolu.
- **Réorganisation automatique** (bouton « Réorganiser », et graphes convertis) : colonnes jusqu'à la sortie, chaque boîte à
  hauteur de ses cibles, sans chevauchement.
- **Aperçu de la boîte choisie** : ce qu'elle dessine, seule, en un médaillon ; seules les boîtes en amont (et la récursion
  d'une Suite) sont gardées, l'aperçu marche même si le reste du graphe est en chantier.
- **Boîtes fournies réglables** : la Rosace avec les panneaux des rosaces et des reliefs, le Flocon avec ses réglages.
- **Grouper / dégrouper** (Ctrl+G, Ctrl+Alt+G) : sélection multiple (Maj+clic, Maj+tirer un rectangle), déplacement et
  suppression d'ensemble ; les boîtes qui n'alimentent que la sélection entrent dans le groupe ; refus motivés (un groupe n'a
  pas encore d'entrées, une seule sortie, une récursion reste avec ses Suites). Grouper ajoute un niveau à l'arbre des appels :
  le style est le même, les tirages au hasard changent.
- Un test de syntaxe de tous les modules (`tests/syntaxe.test.js`) : `node --check` laissait passer une erreur.

### 9 quinquies. Étape 4 faite (2026-11-28)

- **Entrées de groupe** : une boîte « Entrée du groupe » (nom, valeur par défaut) ajoute une prise réglable à la boîte du
  groupe ; traduites en paramètres de la règle du groupe, transmis à ses règles intérieures (portée propre à chaque groupe).
  Grouper transforme un lien de valeur venant de l'extérieur en entrée (seuls les motifs extérieurs sont refusés) ; dégrouper
  rétablit les liens.
- **Copier, coller, dupliquer** (Ctrl+C, Ctrl+V, Ctrl+D, boutons) : le presse-papiers est gardé dans le navigateur, on colle
  aussi dans un autre tableau.
- **Répéter en grille** (colonnes × lignes, centrée ou non) et **Placer aux sommets** (polygone, copies tournées vers
  l'extérieur ou gardant leur orientation) ; **palette** de la boîte Médaillon réglable dans le panneau.
- **Téléphone** : la liste des réglages montre les groupes, leurs entrées et leurs boîtes intérieures, repliables ; chaque
  boîte s'y reconnaît à ses deux premiers réglages modifiés.

Le programme de l'étude est réalisé. Pistes pour la suite : des sorties de valeurs pour les groupes, des boîtes de couleur
(une couleur reliable comme un nombre), un mode « réglage rapide » qui expose sur la page les entrées du groupe principal.

## 10. Conclusion

**Faisable.** Le moteur, le rendu, la graine et tout l'outillage de la version 1 servent tels quels : un graphe de nœuds se
traduit directement dans la grammaire existante, récursion comprise (avec l'avantage, sur Blender, du détail infini jusqu'au
pixel). Le vrai chantier est l'éditeur graphique lui-même, à construire par étapes en commençant par la traduction et un
prototype d'une douzaine de boîtes.

## Décisions (2026-11-27)

- Le graphe décrit le **médaillon** ; des boîtes de sortie *Grille* (lignes, colonnes, espacement…) et *Composition libre*
  posent le médaillon dans le tableau.
- Sur **téléphone**, on ne compose pas de graphe : on règle seulement les curseurs existants des boîtes.
- **Éditeur écrit pour Rosace**, sans bibliothèque.
