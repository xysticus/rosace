// Le modèle d'un tableau, tel que l'interface l'édite, et sa compilation en grammaire pour moteur.js.
//
// Cinq étages, du plus grand au plus petit :
//
//   tableau   : grille de lignes × colonnes médaillons, au pas `pas` ; marge autour ; couleur du fond (absolue).
//   medaillon : rotation et couleur de départ (fixes ou au hasard), échelle ;
//               couronnes fixes, dessinées sous le médaillon, chacune avec sa couleur ;
//               versions, tirées au sort selon leur poids : chacune dessine une ou des couronnes, puis relance le médaillon
//               en plus petit (la « suite » : échelle, rotation, couche z, dérive de couleur). C'est la récursion.
//   couronne  : un motif répété `copies` fois, en tournant de `pas` degrés à chaque copie.
//   motifs    : chacun a une ou des versions tirées au sort ; une version = des tours posées (x, y, rotation, échelle).
//   tours     : une forme (triangle, disque, carré) redessinée en se réduisant (`raison`), un peu plus haut (z), avec une
//               couleur qui dérive : c'est ce qui fait les dégradés.
//
// Les valeurs marquées « valeur » acceptent un nombre, { choix: [...] } (un au hasard) ou { hasard: [min, max] }.
// Les couleurs sont en TSL de CFDG (teinte 0-360, saturation, luminosité, opacité dans [0, 1]) ; les dérives sont relatives :
// +0,1 rapproche de 1 de 10 % de la distance restante, -0,1 rapproche de 0.

export const FORMES = ['TRIANGLE', 'CIRCLE', 'SQUARE'];
export const NOMS_FORMES = { TRIANGLE: 'triangle', CIRCLE: 'disque', SQUARE: 'carré' };

// --- compilation -----------------------------------------------------------------------------------------------------

const regleMotif = nom => `motif:${nom}`;
const regleTour = nom => `tour:${nom}`;
const sansZeros = t => Object.fromEntries(Object.entries(t).filter(([, v]) => v !== 0 && v !== undefined));
// opacité absolue → ajustement depuis l'opaque (1) : a - 1
const ajusteOpacite = a => (typeof a === 'number' ? a - 1 : { plus: [a, -1] });

export function compile(m) {
  const T = m.tableau, M = m.medaillon;
  const regles = {
    START: [{ appels: [{ regle: 'ligne', repete: { n: T.lignes, t: { y: T.pas } } }] }],
    ligne: [{ appels: [{ regle: 'medaillon', repete: { n: T.colonnes, t: { x: T.pas } } }] }],
    medaillon: [{
      vars: { rotation: M.rotation },
      appels: [
        ...M.couronnesFixes.map(c => ({
          regle: regleMotif(c.motif), repete: { n: c.copies, t: { r: c.pas } },
          t: sansZeros({ s: c.echelle, r: { plus: [{ var: 'rotation' }, c.rotation] }, h: c.couleur.h, sat: c.couleur.sat, b: c.couleur.b }),
        })),
        { regle: 'flocon', t: sansZeros({
          s: M.echelle, r: { var: 'rotation' },
          h: M.couleur.h, sat: M.couleur.sat, b: M.couleur.b, a: M.couleur.a === 1 ? 0 : ajusteOpacite(M.couleur.a),
        }) },
      ],
    }],
    flocon: M.versions.map(v => ({
      poids: v.poids,
      appels: [
        ...v.couronnes.map(c => ({ regle: regleMotif(c.motif), repete: { n: c.copies, t: { r: c.pas } } })),
        { regle: 'flocon', t: sansZeros({
          s: v.suite.echelle, r: v.suite.rotation, z: v.suite.z,
          h: v.suite.h, sat: v.suite.sat, b: v.suite.b, a: v.suite.a,
        }) },
      ],
    })),
  };
  for (const [nom, versions] of Object.entries(m.motifs)) {
    regles[regleMotif(nom)] = versions.map(v => ({
      poids: v.poids,
      appels: v.placements.map(p => ({ regle: regleTour(p.tour), t: sansZeros({ x: p.x, y: p.y, r: p.r, s: p.s === 1 ? 0 : p.s }) })),
    }));
  }
  for (const [nom, t] of Object.entries(m.tours)) {
    regles[regleTour(nom)] = [{ appels: [
      { forme: t.forme, t: t.taille === 1 ? {} : { s: t.taille } },
      { regle: regleTour(nom), t: sansZeros({ s: t.raison, z: t.z, h: t.h, sat: t.sat, b: t.b, a: t.a }) },
    ] }];
  }
  return { depart: 'START', fond: fondCFDG(T.fond), marge: T.marge, regles };
}

// fond absolu → ajustement depuis le blanc (fond par défaut de CFDG)
function fondCFDG({ h, sat, b }) { return { h, sat, b: b - 1 }; }

// Les motifs et tours utilisés (pour interdire la suppression d'un élément encore utilisé).
export function utilisations(m) {
  const motifs = new Set(), tours = new Set();
  for (const c of m.medaillon.couronnesFixes) motifs.add(c.motif);
  for (const v of m.medaillon.versions) for (const c of v.couronnes) motifs.add(c.motif);
  for (const versions of Object.values(m.motifs)) for (const v of versions) for (const p of v.placements) tours.add(p.tour);
  return { motifs, tours };
}

// --- briques pour construire des modèles -------------------------------------------------------------------------------

// Une grande tour au centre et trois petites (× 0,5) posées aux sommets du triangle : le motif des œuvres d'origine.
export function placementsSommets(grande, petite) {
  const p = [
    { tour: petite, x: 0, y: 0.291265, r: 180, s: 0.5 },
    { tour: petite, x: 0.25, y: -0.141745, r: 60, s: 0.5 },
    { tour: petite, x: -0.25, y: -0.141745, r: 60, s: 0.5 },
  ];
  return grande ? [{ tour: grande, x: 0, y: 0, r: 0, s: 1 }, ...p] : p;
}
export const nouvelleTour = (forme = 'TRIANGLE', raison = 0.99, b = 0.03) => ({ forme, taille: 1, raison, z: 1, h: 0, sat: 0, b, a: 0 });
export const nouvelleSuite = (echelle = 0.8, rotation = 15, z = 15) => ({ echelle, rotation, z, h: 0, sat: 0, b: 0, a: 0 });
export const couronne = (motif, copies) => ({ motif, copies, pas: copies === 4 ? 30 : copies === 8 ? 15 : 60 });
const version = (motif, copies, echelle, rotation, z, derive = {}) =>
  ({ poids: 1, couronnes: [couronne(motif, copies)], suite: { ...nouvelleSuite(echelle, rotation, z), ...derive } });

// --- les œuvres d'origine ------------------------------------------------------------------------------------------------

const FOND_FROID = { h: 182.4, sat: 0.273, b: 0.1 };
const NOIR = { h: 0, sat: 0, b: 0 };

const versionsAlignes = [
  version('sommets', 4, 0.8, 15, 15), version('sommets', 2, 0.83, 15, 15),
  version('sommets', 4, 0.82, 30, 15), version('sommets', 2, 0.77, 30, 15),
  version('sommets', 4, 0.91, 15, 15), version('sommets', 2, 0.8, 15, 15),
  version('sommets', 4, 0.9, 30, 50), version('sommets', 2, 0.92, 30, 50),
];
const departFroid = { rotation: 15, echelle: 1, couleur: { h: 182.4, sat: 0.02, b: 0.1, a: 1 }, couronnesFixes: [] };

export const OEUVRES = {
  1550: {
    nom: 'Tableau froid', fichier: 'TableauFroid.cfdg', image: 'full_1550.jpg', graine: '1550',
    tableau: { lignes: 8, colonnes: 8, pas: 1.2, marge: 1.2, fond: FOND_FROID },
    medaillon: { ...departFroid, versions: [
      version('sommets', 4, 0.5, 15, 50), version('sommets', 2, 0.5, 15, 50),
      version('sommets', 4, 0.5, 30, 50), version('sommets', 2, 0.5, 30, 50),
      version('sommets', 4, 0.7, 15, 50), version('sommets', 2, 0.7, 15, 50),
      version('sommets', 4, 0.7, 30, 50), version('sommets', 2, 0.7, 30, 50),
    ] },
    motifs: { sommets: [{ poids: 1, placements: placementsSommets('grande', 'petite') }] },
    tours: { grande: nouvelleTour('TRIANGLE', 0.99, 0.0099), petite: nouvelleTour('TRIANGLE', 0.98, 0.0098) },
  },
  3174: {
    nom: 'Flocons alignés', fichier: 'FloconsAlignes5.cfdg', image: 'full_3174.jpg', graine: '3174',
    tableau: { lignes: 4, colonnes: 4, pas: 1.2, marge: 0.53, fond: FOND_FROID },
    medaillon: { ...departFroid, versions: versionsAlignes },
    motifs: { sommets: [{ poids: 1, placements: placementsSommets('grande', 'petite') }] },
    tours: { grande: nouvelleTour('TRIANGLE', 0.99, 0.0299), petite: nouvelleTour('TRIANGLE', 0.98, 0.0898) },
  },
  3175: {
    nom: 'Flocons alignés, fond blanc', fichier: 'FloconsAlignes5(1).cfdg', image: 'full_3175.jpg', graine: '3175',
    tableau: { lignes: 6, colonnes: 6, pas: 1.2, marge: 0.5, fond: { h: 0, sat: 0, b: 1 } },
    medaillon: { ...departFroid, versions: versionsAlignes },
    motifs: { sommets: [
      { poids: 1, placements: placementsSommets('grande', 'petite') },
      { poids: 1, placements: placementsSommets('grandeRonde', 'petiteRonde') },
    ] },
    tours: {
      grande: nouvelleTour('TRIANGLE', 0.99, 0.0299), petite: nouvelleTour('TRIANGLE', 0.98, 0.0898),
      grandeRonde: nouvelleTour('CIRCLE', 0.99, 0.00299), petiteRonde: nouvelleTour('CIRCLE', 0.98, 0.00898),
    },
  },
  3182: {
    nom: 'Tableau froid 2', fichier: 'TableauFroid2.cfdg', image: 'full_3182.jpg', graine: '3182',
    tableau: { lignes: 4, colonnes: 4, pas: 1, marge: 0.49, fond: NOIR },
    medaillon: {
      rotation: { hasard: [0, 30] }, echelle: 0.81, couleur: { h: { hasard: [0, 360] }, sat: 1, b: 1, a: 1 },
      couronnesFixes: [
        { ...couronne('sommets', 4), echelle: 0.87, rotation: 0, couleur: { h: 112.3, sat: 0.555, b: 0.6731 } },
        { ...couronne('sommets', 4), echelle: 0.85, rotation: { choix: [15, 30] }, couleur: { h: 80, sat: 0.455, b: 0.5 } },
      ],
      versions: [
        version('sommets', 4, { choix: [0.7, 0.8, 0.86, 0.88] }, { choix: [15, 30] }, 50, { h: 107 }),
        version('sommets', 2, { choix: [0.7, 0.8, 0.86, 0.88] }, 30, 50, { h: 105 }),
      ],
    },
    motifs: { sommets: [{ poids: 1, placements: placementsSommets('grande', 'petite') }] },
    tours: { grande: nouvelleTour('TRIANGLE', 0.99, -0.019), petite: nouvelleTour('TRIANGLE', 0.98, -0.018) },
  },
  3189: {
    nom: 'Fleurs des champs', fichier: 'FleursDesChamps2.cfdg', image: 'full_3189.jpg', graine: '3189',
    tableau: { lignes: 3, colonnes: 3, pas: 1, marge: 0.03, fond: NOIR },
    medaillon: {
      rotation: { hasard: [0, 30] }, echelle: 1, couleur: { h: { hasard: [0, 180] }, sat: 0.6, b: 1, a: 0 },
      couronnesFixes: [],
      versions: [
        { ...version('sommets', 4, { choix: [0.95, 0.85, 0.74, 0.98] }, { choix: [15, 30] }, 100, { h: 180, sat: 0.08, a: 0.003 }) },
        { ...version('sommets', 2, { choix: [0.95, 0.85, 0.74, 0.98] }, { choix: [15, 30] }, 100, { h: 180, sat: 0.08, a: 0.003 }), poids: 0.1 },
        { ...version('sommets', 8, { choix: [0.95, 0.85, 0.74, 0.98] }, { choix: [15, 30] }, 80, { h: 187, sat: 0.08, a: 0.003 }) },
        { ...version('sommets', 2, { choix: [0.95, 0.85, 0.74, 0.98] }, { choix: [15, 30] }, 80, { h: 187, sat: 0.08, a: 0.003 }), poids: 0.2 },
      ],
    },
    motifs: { sommets: [
      { poids: 1, placements: placementsSommets('grande', 'petite') },
      { poids: 0.2, placements: placementsSommets(null, 'petiteRonde') },
    ] },
    tours: {
      grande: { ...nouvelleTour('TRIANGLE', 0.99, -0.019), taille: 1.1 },
      petite: { ...nouvelleTour('TRIANGLE', 0.98, -0.018), z: 5 },
      petiteRonde: { ...nouvelleTour('CIRCLE', 0.98, 0.018), z: 2 },
    },
  },
};

export const copie = m => structuredClone(m);
