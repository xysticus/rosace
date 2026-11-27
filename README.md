# Rosace

Des tableaux de médaillons à symétrie centrale, dessinés dans le navigateur (Firefox, téléphone), à la manière des œuvres que
j'écrivais autrefois avec [Context Free](https://www.contextfreeart.org/) (CFDG).

Page : https://xysticus.github.io/rosace/

<p align="center"><img src="exemples/imgs/full_3182.jpg" alt="Tableau froid 2 : seize médaillons colorés" width="420"></p>

## État : prototype de rendu

- `web/moteur.js` développe une grammaire à la manière de CFDG (règles à versions pondérées, transformations, couleurs relatives,
  récursion arrêtée à 0,3 pixel) en une liste de **tours** : une tour est une forme redessinée en se réduisant, en dégradé. Le moteur
  la reconnaît et ne la déroule pas.
- `web/rendu_gl.js` dessine les tours en WebGL 2 instancié : c'est le processeur graphique qui déroule leurs étages (1 à 2,5 millions
  de formes par tableau, en quelques dizaines de millisecondes sur ordinateur).
- Le hasard est piloté par une **graine**, et il est positionnel : chaque médaillon, chaque branche a sa propre graine tirée de sa
  place dans l'arbre. La même graine donne la même image, quelle que soit la résolution.
- `web/prereglages.js` : les cinq œuvres d'origine, traduites. L'adresse de la page garde l'œuvre et la graine.

| œuvre | fichier d'origine |
|---|---|
| Tableau froid (galerie n° 1550) | `exemples/cfdg/TableauFroid.cfdg` |
| Flocons alignés (n° 3174) | `exemples/cfdg/FloconsAlignes5.cfdg` |
| Flocons alignés, fond blanc (n° 3175) | `exemples/cfdg/FloconsAlignes5(1).cfdg` |
| Tableau froid 2 (n° 3182) | `exemples/cfdg/TableauFroid2.cfdg` |
| Fleurs des champs (n° 3189) | `exemples/cfdg/FleursDesChamps2.cfdg` |

Le principe des tours vient de *Voronoi*, par AK (galerie Context Free n° 1288).

L'étude de faisabilité et la suite prévue (interface d'édition, flocon à branches) : [etude_faisabilite.md](etude_faisabilite.md).

## Lancer en local

```
python3 -m http.server 8765 -d web     # puis http://localhost:8765/
node --test tests/*.test.js            # tests du moteur
```

(Les modules JavaScript ne se chargent pas depuis `file://` : il faut un petit serveur.)

## Licences

Code sous licence MIT, œuvres et textes sous licence CC BY 4.0 : voir [LICENCES.md](LICENCES.md).
