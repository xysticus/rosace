# Rosace

Des tableaux génératifs (formes, répétitions, symétries, récursions, hasard à graine), dessinés dans le navigateur (Firefox,
téléphone), à la manière des œuvres que j'écrivais autrefois avec [Context Free](https://www.contextfreeart.org/) (CFDG). Rosace a
commencé par des tableaux de médaillons ; on y fait maintenant de tout.

Page : https://xysticus.github.io/rosace/ · guide : https://xysticus.github.io/rosace/guide.html

<p align="center"><img src="exemples/imgs/full_3182.jpg" alt="Tableau froid 2 : seize figures colorées" width="420"></p>

## Ce qu'on peut faire

- **Des formes** : triangle, disque, carré, pétale, goutte, losange, éventail, lance, anneau, arc, et des **chemins** libres
  (l'attribut `d` d'un chemin SVG, dessiné dans Inkscape par exemple), remplis ou tracés. Une **tour** redessine une forme en la
  réduisant, en dégradé : c'est le relief de presque tout.
- **Des répétitions et des symétries** : en cercle, en ligne, en grille, aux sommets d'un polygone ; symétries Cn et Dn ; les
  17 groupes de papier peint et les 7 frises, en fond, en cadre ou pour tout le tableau ; une **tuile périodique** qui se
  raccorde sans couture (papier peint, tissu, fond d'écran).
- **Des récursions** : une figure qui se redessine en plus petit, avec des versions tirées au sort selon leur poids, comme les
  règles de CFDG ; des ramifications (un arbre) ; et un **compteur** transmis d'un niveau au suivant, comme les paramètres
  `natural` de CFDG 3, pour savoir qu'on est au bout (y poser des feuilles, par exemple).
- **Le hasard** : toute valeur peut être fixe (`15`), choisie dans une liste (`15 ; 30`) ou dans un intervalle (`0 à 30`). Il
  dépend de la **graine** : la même graine donne la même image. **Galerie** montre le tableau avec d'autres graines.
- **Des générateurs tout faits** : la **rosace** en couches (disques, anneaux, pétales, perles, satellites, arcs…) et le
  **flocon à branches**.
- **Des dispositions** : grille, composition libre (tailles diverses, sans chevauchement), pavage ; formats carré, 16:9, 4:3,
  A4/A3, en portrait ou en paysage.

Un tableau se garde par son **lien** (l'adresse contient tout), dans « Mes tableaux » (ce navigateur) ou en fichier JSON ; le
menu **⋯** exporte une image PNG (2000 ou 4000 px, ou pour impression A4 ou A3 à 300 dpi).

## Deux façons de composer

**Les panneaux**, le modèle des œuvres d'origine (couronnes et récursion de CFDG, ici appelées cercles) :

- **Tableau** : comment poser les figures (grille, composition libre, pavage), marge, couleur du fond ;
- **Figure : départ** : le type de figure (cercles et récursion, flocon à branches, rosace), rotation, échelle, couleur ou
  palette ;
- **Figure : récursion** : les versions, tirées au sort ; chacune dessine des cercles de motifs puis relance la figure en plus
  petit (échelle, rotation, couche, dérive de couleur) ;
- **Cercles fixes** : dessinés une fois sous la figure ;
- **Motifs** : ce que répète un cercle : des tours posées (position, rotation, échelle), avec des versions au hasard ;
- **Tours** : une forme redessinée en se réduisant, en dégradé ;
- **Rosaces**, pour une figure de type rosace : la pile de couches.

**Le graphe de boîtes**, à la manière des Geometry Nodes de Blender (voir [etude_noeuds.md](etude_noeuds.md)) : sources,
placements, combinaisons, récursion (avec compteur facultatif et boîte « Au bout »), groupes, valeurs, sorties, reliés librement. Sur ordinateur, le graphe s'édite à gauche de
l'image ; sur téléphone, on règle ses boîtes en liste. « Ouvrir en nœuds » (menu ⋯) traduit n'importe quel tableau des
panneaux en graphe, avec la même image.

## Les œuvres d'origine et les exemples

Les six œuvres que j'avais publiées dans la galerie de Context Free, traduites (« voir l'original » les montre à côté) :

| œuvre | fichier d'origine |
|---|---|
| Tableau froid (galerie n° 1550) | `exemples/cfdg/TableauFroid.cfdg` |
| Flocons alignés (n° 3174) | `exemples/cfdg/FloconsAlignes5.cfdg` |
| Flocons alignés, fond blanc (n° 3175) | `exemples/cfdg/FloconsAlignes5(1).cfdg` |
| Tableau froid 2 (n° 3182) | `exemples/cfdg/TableauFroid2.cfdg` |
| Fleurs des champs (n° 3189) | `exemples/cfdg/FleursDesChamps2.cfdg` |
| Seashellove en négatif (n° 3200) | `exemples/cfdg/seashellovePyramixNegative.cfdg` |

Le principe des tours vient de *Voronoi*, par AK (galerie Context Free n° 1288) ; 3200 est une variation sur *seashelllove*,
par minimaleye (n° 3197).

Les exemples montrent le reste : flocons à branches, rosaces de pierre et de pétales, médaillons de glace (des flocons dans des
rosaces), rosaces libres (chemins), papier peint (p6m), et, en graphe, une fleur, des flocons alignés, des chemins, un pavage
avec sa frise, des succulentes, et deux arbres qui comparent deux façons de poser des feuilles au bout des rameaux (la fin
tirée au sort, hors contexte comme en CFDG 2 ; un compteur, comme les paramètres `natural` de CFDG 3). Le flocon reprend celui des vitres du tableau « hiver » d'un autre projet ; les rosaces sont la
version à plat des médaillons 3D d'un autre projet (pierre, verre et pétales).

## Fidèle à Context Free

Le moteur suit la sémantique de CFDG (couleurs relatives, ordre de dessin par `z`, arrêt à 0,3 pixel). Par défaut, le rendu
peint aussi **comme Context Free** : chaque forme se mélange au pixel selon la part qu'elle en couvre, l'une après l'autre, à
z égal la plus grande d'abord, avec l'arithmétique sur 8 bits de sa bibliothèque de dessin. C'est ce qui donne aux détails plus
petits qu'un pixel l'aspect des originaux. Le tout a été vérifié forme par forme contre `cfdg`, Context Free compilé depuis ses
sources (section 9 de [etude_faisabilite.md](etude_faisabilite.md)). La case « rendu comme Context Free », sous l'image, permet
de revenir au rendu ordinaire. Seuls les tirages au hasard diffèrent de ceux de la galerie (le générateur n'est pas le même).

## Comment c'est fait

- `web/moteur.js` développe une grammaire à la manière de CFDG (règles à versions pondérées, transformations, couleurs relatives,
  récursion arrêtée à 0,3 pixel) en une liste de **tours** : une tour est une forme redessinée en se réduisant, en dégradé. Le moteur
  la reconnaît et ne la déroule pas. Un tableau trop riche n'est jamais coupé : deux passes rapides estiment le travail, et le
  seuil d'arrêt est relevé juste assez.
- Le hasard est **positionnel** : chaque figure, chaque branche a sa propre graine tirée de sa place dans l'arbre. La même graine
  donne la même image, quelle que soit la résolution.
- `web/calcul.js` fait ce calcul dans un *worker* : la page reste vivante (un petit anneau tourne pendant le calcul), et un nouveau
  réglage interrompt le calcul en cours.
- `web/rendu_gl.js` dessine les tours en WebGL 2 instancié : c'est le processeur graphique qui déroule leurs étages (1 à 10 millions
  de formes par tableau). Les copies identiques (symétries, pavages) ne coûtent presque rien en rendu ordinaire.
- `web/modele.js` : le modèle « en panneaux » et sa compilation, cinq des œuvres d'origine et les exemples ; `web/graphe.js` et
  `web/noeuds.js` : le graphe de boîtes, sa traduction en grammaire et son éditeur ; `web/exemples_noeuds.js` : les exemples en
  graphe et l'œuvre 3200 ; `web/chemins.js`, `web/symetries.js` : chemins SVG, groupes de symétrie.

Les études : [faisabilité](etude_faisabilite.md), [programmation par nœuds](etude_noeuds.md),
[chemins et groupes de symétrie](etude_chemins_symetries.md). La grammaire hors contexte face au « bout » d'une récursion
(l'arbre, le compteur, ce que Context Free accepte en mode pur) : section 9 bis de l'étude de faisabilité.

## Lancer en local

```
python3 -m http.server 8765 -d web     # puis http://localhost:8765/
node --test tests/*.test.js            # tests du moteur, du modèle, du graphe, des chemins, des symétries
                                       # et http://localhost:8765/essais.html : essais de l'éditeur et de la galerie
```

(Les modules JavaScript ne se chargent pas depuis `file://` : il faut un petit serveur.)

## Licences

Code sous licence MIT, œuvres et textes sous licence CC BY 4.0 : voir [LICENCES.md](LICENCES.md).
