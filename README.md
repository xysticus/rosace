# Rosace

Des tableaux génératifs (formes, répétitions, symétries, récursions, hasard à graine), dessinés dans le navigateur (Firefox,
téléphone), à la manière des œuvres que j'écrivais autrefois avec [Context Free](https://www.contextfreeart.org/) (CFDG). Rosace a
commencé par des tableaux de médaillons ; on y fait maintenant de tout.

Page : https://xysticus.github.io/rosace/ · guide : https://xysticus.github.io/rosace/guide.html

<p align="center"><img src="exemples/imgs/full_3182.jpg" alt="Tableau froid 2 : seize figures colorées" width="420"></p>

## Utilisation

Choisir un tableau (une des six œuvres d'origine, un exemple, ou un des siens), puis tout régler dans les panneaux :

- **Tableau** : comment poser les figures (grille, composition libre, pavage), marge, couleur du fond ;
- **Figure : départ** : rotation, échelle et couleur que reçoit chaque figure ;
- **Figure : récursion** : les versions, tirées au sort selon leur poids ; chacune dessine des cercles de motifs puis relance la
  figure en plus petit (échelle, rotation, couche, dérive de couleur) ;
- **Cercles fixes** : dessinés une fois sous la figure ;
- **Motifs** : ce que répète un cercle : des tours posées (position, rotation, échelle), avec des versions au hasard ;
- **Tours** : une forme (triangle, disque, carré) redessinée en se réduisant, en dégradé.

Une figure peut aussi être un **flocon à branches** (exemple « Flocons à branches ») : des bras identiques autour d'un cœur,
des ramifications par paires symétriques, sur un ou plusieurs niveaux ; nombre, position, longueur et angle des ramifications
peuvent être tirés au sort, et chaque segment est dessiné par une tour. Il reprend le flocon des vitres du tableau « hiver »
d'un autre projet (polyèdres).

**Graphe de boîtes** (voir [etude_noeuds.md](etude_noeuds.md)) : un tableau peut aussi se composer en reliant des
boîtes, à la manière des Geometry Nodes de Blender (exemples « Fleur (nœuds) » et « Flocons alignés (nœuds) ») ; sur
ordinateur, le graphe s'édite à gauche de l'image ; sur téléphone, on règle seulement ses boîtes. « Ouvrir en nœuds » (menu
⋯) traduit n'importe quel tableau en graphe, avec la même image.

**Chemins** (formes libres, comme les `path` de CFDG) : on colle l'attribut `d` d'un chemin SVG (dessiné dans Inkscape, par
exemple), rempli ou tracé (épaisseur, jointures, extrémités), avec son relief ; dans le graphe (boîte Chemin) et dans les
rosaces (couche « chemin SVG » pour les filets et motifs libres, pétales libres). Exemples « Chemins (nœuds) » et « Rosaces
libres (chemins) ».

**Symétries** : boîte Symétrie (Cn, Dn) ; les 17 groupes de papier peint et les 7 frises, en fond (Pavage), en cadre (Frise)
ou pour tout le tableau (disposition « pavage », aussi dans les panneaux). Les copies identiques sont dessinées par le
processeur graphique : un pavage de millions de formes reste instantané. Une **tuile périodique** se raccorde sans couture (papier
peint, tissu, fond d'écran) : l'export PNG la donne, et la page la montre répétée. Exemples « Papier peint (p6m) » et « Pavage et frise
(nœuds) ».

Une figure peut enfin être une **rosace** (exemples « Rosaces de pierre » et « Rosaces de pétales ») : une pile de couches
(disques, anneaux, pétales pleins ou évidés de cinq formes, perles, satellites qui sont eux-mêmes des rosaces, reliés par des
rayons, rosace au centre, arcs traversants coupés au cerclage, anneaux de pétales tordus d'un anneau au suivant). Chaque couche
a sa probabilité d'être dessinée, son relief et sa couleur. Une **palette** fait tirer à chaque figure une de ses couleurs, et
la **composition libre** pose des figures de tailles diverses au hasard, sans qu'elles se chevauchent. C'est la version à plat
des médaillons 3D d'un autre projet (pierre, verre et pétales). Une couche peut aussi être un **flocon à branches** : c'est ce que
montre l'exemple « Médaillons de glace » (une pièce de glace en dégradé, son pourtour en relief, un à trois flocons superposés).

Une valeur peut être fixe (`15`), choisie au hasard dans une liste (`15 ; 30`) ou dans un intervalle (`0 à 30`). Le hasard
dépend de la **graine** : 🎲 en tire une autre. Le bouton **Lien** copie une adresse qui contient tout le tableau ;
**Enregistrer** le garde dans « Mes tableaux » (dans ce navigateur) ; **⋯** exporte une image PNG (2000 ou 4000 px, ou pour
impression A4 ou A3 à 300 dpi) ou le tableau en JSON, et importe un JSON. Le tableau peut être carré, en 16:9, 4:3, A4/A3,
en portrait ou en paysage (réglage « format » du panneau Tableau). **Galerie** montre le tableau avec d'autres graines, en vignettes : un clic prend la
graine, ☆ la garde dans le tableau (elle suit le lien et l'enregistrement).

## Comment c'est fait

- `web/moteur.js` développe une grammaire à la manière de CFDG (règles à versions pondérées, transformations, couleurs relatives,
  récursion arrêtée à 0,3 pixel) en une liste de **tours** : une tour est une forme redessinée en se réduisant, en dégradé. Le moteur
  la reconnaît et ne la déroule pas.
- `web/calcul.js` fait ce calcul dans un *worker* : la page reste vivante (un petit anneau tourne pendant le calcul), et un nouveau réglage
  interrompt le calcul en cours.
- `web/rendu_gl.js` dessine les tours en WebGL 2 instancié : c'est le processeur graphique qui déroule leurs étages (1 à 10 millions
  de formes par tableau). Par défaut, il peint comme Context Free (mélange de chaque forme selon sa couverture du pixel, même
  ordre de dessin), vérifié contre le logiciel lui-même : voir la section 9 de [etude_faisabilite.md](etude_faisabilite.md).
- Le hasard est piloté par une **graine**, et il est positionnel : chaque figure, chaque branche a sa propre graine tirée de sa
  place dans l'arbre. La même graine donne la même image, quelle que soit la résolution.
- `web/modele.js` : le modèle d'un tableau (ce que l'interface édite) et cinq des œuvres d'origine, traduites (la sixième, 3200,
  est un graphe de boîtes : `web/exemples_noeuds.js`).

| œuvre | fichier d'origine |
|---|---|
| Tableau froid (galerie n° 1550) | `exemples/cfdg/TableauFroid.cfdg` |
| Flocons alignés (n° 3174) | `exemples/cfdg/FloconsAlignes5.cfdg` |
| Flocons alignés, fond blanc (n° 3175) | `exemples/cfdg/FloconsAlignes5(1).cfdg` |
| Tableau froid 2 (n° 3182) | `exemples/cfdg/TableauFroid2.cfdg` |
| Fleurs des champs (n° 3189) | `exemples/cfdg/FleursDesChamps2.cfdg` |
| Seashellove en négatif (n° 3200, en graphe dans `web/exemples_noeuds.js`) | `exemples/cfdg/seashellovePyramixNegative.cfdg` |

Le principe des tours vient de *Voronoi*, par AK (galerie Context Free n° 1288).

L'étude de faisabilité : [etude_faisabilite.md](etude_faisabilite.md).

## Lancer en local

```
python3 -m http.server 8765 -d web     # puis http://localhost:8765/
node --test tests/*.test.js            # tests du moteur, du modèle, des liens
                                       # et http://localhost:8765/essais.html : essais de l'éditeur et de la galerie
```

(Les modules JavaScript ne se chargent pas depuis `file://` : il faut un petit serveur.)

## Licences

Code sous licence MIT, œuvres et textes sous licence CC BY 4.0 : voir [LICENCES.md](LICENCES.md).
