// Les exemples décrits par un graphe de boîtes, et le point d'entrée commun de la compilation d'un tableau (graphe ou panneaux).

import { BOITES, compileGraphe } from './graphe.js';
import { OEUVRES, compile, placementsSommets } from './modele.js';
import { cadreTuile } from './symetries.js';

// Compile un tableau : son graphe s'il en a un, sinon ses panneaux. Renvoie la grammaire (avec `format`).
export function compileTableau(m, graine = m.graine ?? '') {
  if (m.graphe) return compileGraphe(m.graphe, graine);
  return { ...compile(m, graine), format: m.tableau.format ?? 1 };
}

// La boîte de sortie d'un graphe (Grille ou Composition libre), et le rapport hauteur / largeur du tableau.
export const sortieDuGraphe = G => G.noeuds[G.sortie];
export function formatDuTableau(m) {
  // une tuile périodique impose son format (hauteur / largeur de la période)
  const P = m.graphe ? (sortieDuGraphe(m.graphe)?.type === 'pavageTableau' ? sortieDuGraphe(m.graphe).reglages : null)
    : m.tableau.disposition === 'pavage' ? m.tableau.pavage : null;
  const t = cadreTuile(P);
  if (t.format) return t.format;
  return (m.graphe ? sortieDuGraphe(m.graphe)?.reglages.format : m.tableau.format) || 1;
}
export const estTuile = m => formatDuTableau(m) && !!cadreTuile(m.graphe ? (sortieDuGraphe(m.graphe)?.type === 'pavageTableau' ? sortieDuGraphe(m.graphe).reglages : null)
  : m.tableau.disposition === 'pavage' ? m.tableau.pavage : null).cadre;

// --- construire un graphe -------------------------------------------------------------------------------------------------

export function constructeur() {
  const g = { noeuds: {}, liens: [] };
  let k = 0;
  const api = {
    // b(type, réglages, { entrée: id | [ids] }, [x, y])
    b(type, reglages = {}, entrees = {}, [x, y] = [0, 0]) {
      const id = `n${k++}`;
      g.noeuds[id] = { type, x, y, reglages: { ...structuredClone(BOITES[type].reglages), ...structuredClone(reglages) } };
      for (const [e, src] of Object.entries(entrees)) api.lie(src, id, e);
      return id;
    },
    lie(src, id, e) { [].concat(src).forEach((s, rang) => g.liens.push({ de: s, vers: id, entree: e, rang })); },
    sortie(id) { g.sortie = id; return g; },
    graphe: g,
  };
  return api;
}

// --- fleur simple : douze pétales en dégradé, un anneau, un cœur ---------------------------------------------------------

function fleur() {
  const c = constructeur();
  // le nombre de pétales, tiré une fois par figure (figé), et le pas du cercle : 360 / nombre
  const nb = c.b('nombre', { valeur: { choix: [8, 10, 12, 16] }, fige: true }, {}, [470, 330]);
  const pas = c.b('calcul', { op: 'div', a: 360 }, { 'reglage:b': nb }, [470, 170]);
  const petale = c.b('tour', { forme: 'PETALE', raison: 0.93, b: 0.05 }, {}, [40, 40]);
  const tr = c.b('transformer', { x: 0.42, s: 0.62, sy: 0.24 }, { motif: petale }, [260, 40]);
  const couronne = c.b('cercle', {}, { motif: tr, 'reglage:nombre': nb, 'reglage:pas': pas }, [700, 40]);
  const tAnneau = c.b('tour', { forme: 'ANNEAU', raison: 0.9, b: 0.06 }, {}, [40, 420]);
  const anneau = c.b('transformer', { s: 2.1, h: 30 }, { motif: tAnneau }, [260, 420]);
  const tCoeur = c.b('tour', { forme: 'CIRCLE', raison: 0.95, b: 0.04 }, {}, [40, 660]);
  const coeur = c.b('transformer', { s: 0.24, h: -40, b: 0.2 }, { motif: tCoeur }, [260, 660]);
  const emp = c.b('empiler', {}, { motifs: [couronne, anneau, coeur] }, [920, 360]);
  const med = c.b('medaillon', { rotation: { hasard: [0, 360] }, couleur: { h: { hasard: [300, 360] }, sat: 0.55, b: 0.85, a: 1 } },
    { motif: emp }, [1120, 360]);
  c.sortie(c.b('grille', { lignes: 3, colonnes: 3, pas: 2.4, marge: 0.3, fond: { h: 230, sat: 0.4, b: 0.15 } }, { medaillon: med }, [1340, 360]));
  return c.graphe;
}

// --- les flocons alignés (3174), en graphe : un groupe « sommets », une récursion à huit versions --------------------------

function floconsAlignes() {
  const m = OEUVRES['3174'], c = constructeur();
  const sg = constructeur();
  const tg = sg.b('tour', m.tours.grande, {}, [40, 60]), tp = sg.b('tour', m.tours.petite, {}, [40, 330]);
  const places = placementsSommets('G', 'P').map((p, i) =>
    sg.b('transformer', { x: p.x, y: p.y, r: p.r, s: p.s }, { motif: p.tour === 'G' ? tg : tp }, [290, 20 + i * 150]));
  sg.sortie(sg.b('empiler', {}, { motifs: places }, [540, 230]));
  const sommets = c.b('groupe', { nom: 'sommets', graphe: sg.graphe }, {}, [40, 700]);
  const rec = c.b('recursion', {}, {}, [990, 860]);
  const suite = c.b('suite', { recursion: rec }, {}, [40, 1100]);
  const versions = m.medaillon.versions.map((v, i) => {
    const cc = v.couronnes[0], S = v.suite;
    return c.b('empiler', {}, { motifs: [
      c.b('cercle', { nombre: cc.copies, pas: cc.pas }, { motif: sommets }, [300, 20 + i * 260]),
      c.b('transformer', { s: S.echelle, r: S.rotation, z: S.z }, { motif: suite }, [300, 135 + i * 260]),
    ] }, [540, 90 + i * 260]);
  });
  c.lie(c.b('hasard', { poids: m.medaillon.versions.map(v => v.poids) }, { motifs: versions }, [770, 860]), rec, 'corps');
  const M = m.medaillon, T = m.tableau;
  const med = c.b('medaillon', { rotation: M.rotation, echelle: M.echelle, couleur: M.couleur }, { motif: rec }, [1210, 860]);
  c.sortie(c.b('grille', { lignes: T.lignes, colonnes: T.colonnes, pas: T.pas, marge: T.marge, fond: T.fond }, { medaillon: med }, [1430, 860]));
  return c.graphe;
}

// --- chemins : des pétales dessinés en SVG (comme dans Inkscape), un filet ondulé tracé, un cœur ------------------------------

function chemins() {
  const c = constructeur();
  const petale = c.b('chemin', { svg: 'M 0 0 C 30 -10 60 -40 100 0 C 60 40 30 10 0 0 Z', raison: 0.94, b: 0.06 }, {}, [40, 40]);
  const pose = c.b('transformer', { x: 0.25, s: 0.45 }, { motif: petale }, [280, 40]);
  const couronne = c.b('cercle', { nombre: 10, pas: 36 }, { motif: pose }, [520, 40]);
  // un filet : une vague fermée de 12 bosses, tracée, qui s'amincit vers sa ligne médiane
  const vague = Array.from({ length: 24 }, (_, i) => {
    const a = (i * Math.PI) / 12, r = i % 2 ? 46 : 50;
    return `${i ? 'L' : 'M'} ${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`;
  }).join(' ') + ' Z';
  const filet = c.b('chemin', { svg: vague, mode: 'tracer', epaisseur: 0.06, jointure: 'arrondie', raison: 0.85, b: 0.1 }, {}, [40, 330]);
  const tFilet = c.b('transformer', { s: 1.9 }, { motif: filet }, [280, 330]);
  const coeur = c.b('transformer', { s: 0.22, h: -60, b: 0.2 }, { motif: c.b('tour', { forme: 'CIRCLE', raison: 0.95, b: 0.04 }, {}, [40, 560]) }, [280, 560]);
  const emp = c.b('empiler', {}, { motifs: [tFilet, couronne, coeur] }, [760, 300]);
  const med = c.b('medaillon', { rotation: { hasard: [0, 36] }, couleur: { h: { hasard: [20, 60] }, sat: 0.6, b: 0.85, a: 1 } }, { motif: emp }, [960, 300]);
  c.sortie(c.b('grille', { lignes: 2, colonnes: 2, pas: 2.3, marge: 0.25, fond: { h: 210, sat: 0.45, b: 0.14 } }, { medaillon: med }, [1180, 300]));
  return c.graphe;
}

// --- pavage et frise : un fond pavé (p4g) de pétales en SVG, une frise en cadre, des fleurs par-dessus ----------------------

function pavageEtFrise() {
  const c = constructeur();
  const petale = c.b('chemin', { svg: 'M 0 0 C 30 -10 60 -40 100 0 C 60 40 30 10 0 0 Z', raison: 0.9, b: 0.05 }, {}, [40, 40]);
  const pFond = c.b('transformer', { x: 0.18, r: 30, s: 0.3, absolu: true, h: 200, sat: 0.35, b: 0.32 }, { motif: petale }, [280, 40]);
  const fond = c.b('pavage', { groupe: 'p4g', a: 0.8, colonnes: 9, lignes: 9 }, { motif: pFond }, [520, 40]);
  const pCadre = c.b('transformer', { s: 0.22, absolu: true, h: 40, sat: 0.6, b: 0.85 }, { motif: petale }, [280, 300]);
  const cadre = c.b('frise', { groupe: 'pma2', trace: 'cadre', pas: 0.3, largeur: 6.6, hauteur: 6.6, coins: true }, { motif: pCadre }, [520, 300]);
  const decor = c.b('empiler', {}, { motifs: [fond, cadre] }, [760, 160]);
  // les fleurs : une couronne de pétales autour d'un cœur
  const pFleur = c.b('transformer', { x: 0.35, s: 0.6 }, { motif: petale }, [280, 560]);
  const couronne = c.b('symetrie', { groupe: 'diedral', ordre: 6, axe: 0 }, { motif: pFleur }, [520, 560]);
  const coeur = c.b('transformer', { s: 0.25, h: -40, b: 0.25 }, { motif: c.b('tour', { forme: 'CIRCLE', raison: 0.95, b: 0.04 }, {}, [40, 760]) }, [280, 760]);
  const fleur = c.b('empiler', {}, { motifs: [couronne, coeur] }, [760, 600]);
  const med = c.b('medaillon', { rotation: { hasard: [0, 60] }, couleur: { h: { hasard: [320, 360] }, sat: 0.6, b: 0.9, a: 1 } }, { motif: fleur }, [960, 600]);
  c.sortie(c.b('grille', { lignes: 3, colonnes: 3, pas: 2, marge: 0, recadrer: 7, fond: { h: 215, sat: 0.4, b: 0.12 } },
    { medaillon: med, decor }, [1180, 400]));
  return c.graphe;
}

// --- succulentes vues de dessus : des couronnes de feuilles charnues, de plus en plus petites, décalées d'un demi-pas -----------

function succulentes() {
  const c = constructeur();
  // feuille charnue en spatule, base à gauche (x = 0), pointe à droite (x = 100) ; redessinée en s'éclaircissant : elle paraît bombée
  const svg = 'M 0 0 C 8 -10 40 -27 70 -25 C 87 -23 96 -10 100 0 C 96 10 87 23 70 25 C 40 27 8 10 0 0 Z';
  const feuille = c.b('chemin', { svg, raison: 0.87, z: 0.001, b: 0.065, sat: -0.035 }, {}, [40, 60]);
  // ombre portée : la même feuille, sombre, un peu plus grande, juste sous la couronne
  const ombre = c.b('transformer', { x: 0.02, s: 1.06, z: -0.3, b: -0.75, sat: -0.3 }, { motif: feuille }, [300, 220]);
  const charnue = c.b('empiler', {}, { motifs: [ombre, feuille] }, [540, 140]);
  // densité, tirée une fois par plante : nombre de feuilles par couronne et resserrement des couronnes
  const nb = c.b('nombre', { valeur: { choix: [5, 6, 7, 8, 9, 11, 13] }, fige: true }, {}, [540, 480]);
  const raison = c.b('nombre', { valeur: { hasard: [0.74, 0.88] }, fige: true }, {}, [540, 620]);
  const pas = c.b('calcul', { op: 'div', a: 360 }, { 'reglage:b': nb }, [780, 480]);
  const demiPas = c.b('calcul', { op: 'div', a: 180 }, { 'reglage:b': nb }, [780, 620]);
  const largeur = c.b('calcul', { op: 'div', a: 6.2 }, { 'reglage:b': nb }, [780, 340]); // plus fines quand elles sont nombreuses
  const pose = c.b('transformer', { x: 0.47, s: { hasard: [0.88, 1] }, r: { hasard: [-5, 5] }, h: { hasard: [-6, 6] } },
    { motif: charnue, 'reglage:sy': largeur }, [1020, 140]);
  const couronne = c.b('cercle', { nombre: 6, pas: 60 }, { motif: pose, 'reglage:nombre': nb, 'reglage:pas': pas }, [1260, 140]);
  const rec = c.b('recursion', {}, {}, [1740, 300]);
  const suite = c.b('suite', { recursion: rec }, {}, [1020, 760]);
  // la couronne suivante : plus petite, décalée d'un demi-pas, au-dessus, un peu plus claire et plus jaune vers le cœur
  const suivante = c.b('transformer', { z: 1, b: 0.035, h: { hasard: [-5, 2] }, r: { hasard: [-4, 4] } },
    { motif: suite, 'reglage:s': raison, 'reglage:r': demiPas }, [1260, 760]);
  c.lie(c.b('empiler', {}, { motifs: [couronne, suivante] }, [1500, 300]), rec, 'corps');
  const palette = [
    { nom: 'vert', h: { hasard: [95, 125] }, sat: { hasard: [0.35, 0.55] }, b: 0.5, a: 1, poids: 3 },
    { nom: 'bleu glauque', h: { hasard: [170, 200] }, sat: { hasard: [0.2, 0.35] }, b: 0.55, a: 1, poids: 2 },
    { nom: 'bleu', h: { hasard: [195, 215] }, sat: { hasard: [0.25, 0.4] }, b: 0.5, a: 1, poids: 1 },
    { nom: 'jaune pâle', h: { hasard: [55, 75] }, sat: { hasard: [0.25, 0.4] }, b: 0.68, a: 1, poids: 2 },
  ];
  const med = c.b('medaillon', { rotation: { hasard: [0, 360] }, palette, couleur: { h: 110, sat: 0.45, b: 0.5, a: 1 } }, { motif: rec }, [1980, 300]);
  c.sortie(c.b('libre', { nombre: 34, tailleMin: 0.45, tailleMax: 1.5, largeur: 12, hauteur: 12, ecart: 1, rayon: 1, marge: 0.2,
    fond: { h: 30, sat: 0.3, b: 0.16 } }, { medaillon: med }, [2220, 300]));
  return c.graphe;
}

// --- seashellove, pyramide en négatif (3200) : ni grille, ni hasard ; une coquille qui se ramifie sans fin ---------------------
// compartiment : une tour de triangles qui fonce en se réduisant ; sea : une spirale de compartiments ; seashell : une spirale
// de sea, chaque pas lançant une petite coquille sur le côté. Deux coquilles, la seconde petite, en haut à droite.

function seashellove() {
  const c = constructeur();
  const compartiment = c.b('tour', { forme: 'TRIANGLE', raison: 0.98, z: 1, b: -0.015 }, {}, [40, 60]);
  const sea = c.b('recursion', {}, {}, [760, 60]);
  const suiteSea = c.b('suite', { recursion: sea }, {}, [40, 240]);
  const pasSea = c.b('transformer', { x: 0.2411, y: 0.8404, r: 17.5, s: 0.618 }, { motif: suiteSea }, [280, 240]);
  c.lie(c.b('empiler', {}, { motifs: [compartiment, pasSea] }, [520, 120]), sea, 'corps');
  const shell = c.b('recursion', {}, {}, [1240, 300]);
  const suiteShell = c.b('suite', { recursion: shell }, {}, [520, 420]);
  const grande = c.b('transformer', { x: -0.8126, y: 0.1601, r: -25.1421, s: 0.9473, z: 20 }, { motif: suiteShell }, [760, 360]);
  const petite = c.b('transformer', { x: -0.4421, y: -0.1653, r: -85.1421, s: 0.2361, z: 20 }, { motif: suiteShell }, [760, 560]);
  c.lie(c.b('empiler', {}, { motifs: [sea, grande, petite] }, [1000, 300]), shell, 'corps');
  const compo = c.b('empiler', {}, { motifs: [
    c.b('transformer', { r: 30 }, { motif: shell }, [1480, 240]),
    c.b('transformer', { x: 0.5, y: 2.4, r: -80, s: 0.18 }, { motif: shell }, [1480, 420]),
  ] }, [1720, 300]);
  const med = c.b('medaillon', { couleur: { h: 0, sat: 0, b: 1, a: 1 } }, { motif: compo }, [1960, 300]);
  c.sortie(c.b('grille', { lignes: 1, colonnes: 1, pas: 1, marge: 0.05, format: 0.88, fond: { h: 0, sat: 0, b: 1 } }, { medaillon: med }, [2200, 300]));
  return c.graphe;
}

// Les œuvres d'origine décrites par un graphe (elles s'ajoutent à celles de modele.js, décrites par panneaux).
export const OEUVRES_NOEUDS = {
  3200: { nom: 'Seashellove en négatif', fichier: 'seashellovePyramixNegative.cfdg', image: 'full_3200.jpg', graine: '3200', graphe: seashellove() },
};

// --- un arbre : une branche, et à son bout deux ou trois branches plus petites, ou des feuilles ; du brun au vert ----------------
// Deux façons de savoir qu'on est au bout d'un rameau, à comparer :
// - fin = 'hasard' : strictement hors contexte (CFDG 2) ; la fin est tirée au sort à chaque branche ;
// - fin = 'compteur' : un compteur transmis de branche en branche (le `natural n` de CFDG 3, diminué par `n _ 1`, permis en
//   mode pur) ; les feuilles viennent quand il atteint 0, toutes au même niveau, donc toutes petites.

function arbre(fin = 'hasard') {
  const c = constructeur();
  // une branche : un rectangle en relief (une tour qui s'éclaircit vers son axe), de longueur L = 2,8, de y = 0 à y = L.
  // Pourquoi 2,8 : la récursion s'arrête quand son repère fait moins de 0,3 pixel ; un rectangle de largeur 0,12 L a la taille
  // (racine de l'aire) de son repère quand L ≈ 2,8. Rectangle et récursion s'arrêtent ensemble : pas de rameaux invisibles
  // développés pour rien (douze fois plus de calcul). La Figure ramène l'arbre à sa taille (échelle 1 / 2,8).
  const L = 2.8;
  const ecorce = c.b('tour', { forme: 'SQUARE', raison: 0.9, z: 0.001, b: 0.05 }, {}, [40, 60]);
  const branche = c.b('transformer', { y: L / 2, s: 0.12 * L, sy: 1.04 * L }, { motif: ecorce }, [280, 60]);
  const rec = c.b('recursion', fin === 'compteur' ? { compteur: { choix: [6, 7] } } : {}, {}, [1000, 300]);
  const suite = c.b('suite', { recursion: rec }, {}, [40, 360]);
  // à chaque niveau : plus vert, plus clair, plus saturé, avec un peu de hasard dans la teinte
  const derive = { z: 1, h: { hasard: [3, 11] }, sat: 0.035, b: 0.065 };
  const gauche = c.b('transformer', { y: 0.98 * L, r: { hasard: [8, 30] }, s: { hasard: [0.6, 0.78] }, ...derive }, { motif: suite }, [280, 260]);
  const droite = c.b('transformer', { y: 0.98 * L, r: { hasard: [-30, -8] }, s: { hasard: [0.6, 0.76] }, ...derive }, { motif: suite }, [280, 420]);
  const milieu = c.b('presence', { probabilite: fin === 'compteur' ? 0.45 : 0.25 }, {
    motif: c.b('transformer', { y: 0.98 * L, r: { hasard: [-6, 6] }, s: { hasard: [0.5, 0.64] }, ...derive }, { motif: suite }, [280, 580]),
  }, [520, 580]);
  const continuer = c.b('empiler', {}, { motifs: [branche, gauche, droite, milieu] }, [760, 300]);
  // Le bout d'un rameau. Hors contexte, une règle ne sait pas où elle est ni si elle est la dernière : la fin est tirée au sort
  // (« continuer », la branche et ses filles ; plus rarement « finir », trois feuilles en éventail et plus rien). Avec un
  // compteur, la boîte « Au bout » choisit « finir » quand il atteint 0.
  const limbe = c.b('tour', { forme: 'PETALE', raison: 0.9, z: 0.001, b: 0.05 }, {}, [40, 760]);
  // Au hasard, trois petites feuilles (0,6 L) : une fin précoce les met sur une grosse branche. Avec le compteur, le bout est
  // toujours au même niveau (6 ou 7 réductions, le rameau y mesure 7 à 11 % du tronc) : un bouquet de cinq grandes feuilles
  // (1,5 L), pour qu'elles se voient.
  const angles = fin === 'compteur' ? [-64, -32, 0, 32, 64] : [-38, 0, 38];
  const feuilles = angles.map((a, i) => { // une feuille posée par sa base au bout du rameau
    const l = (fin === 'compteur' ? 1.5 : 0.6) * L, rad = (a * Math.PI) / 180;
    return c.b('transformer', { x: (-Math.sin(rad) * l) / 2, y: (Math.cos(rad) * l) / 2, r: 90 + a,
      s: l, sy: (fin === 'compteur' ? 0.46 : 0.26) * L, z: 2, h: { hasard: [8, 32] }, sat: 0.25, b: 0.12 }, { motif: limbe }, [280, 700 + i * 120]);
  });
  const finir = c.b('empiler', {}, { motifs: feuilles }, [520, 800]);
  if (fin === 'compteur') c.lie(c.b('auBout', { recursion: rec }, { continuer, fin: finir }, [760, 560]), rec, 'corps');
  else c.lie(c.b('hasard', { poids: [0.92, 0.08] }, { motifs: [continuer, finir] }, [760, 560]), rec, 'corps');
  // au hasard, le tronc continue toujours (sinon, une fois sur douze, l'arbre ne serait qu'un bouquet de feuilles)
  const med = c.b('medaillon', { echelle: 1 / L, couleur: { h: 26, sat: 0.55, b: 0.3, a: 1 } },
    { motif: fin === 'compteur' ? rec : continuer }, [1240, 300]);
  // une ombre au sol, sous le tronc (le décor, dessiné sous l'arbre)
  const sol = c.b('transformer', { y: -0.03, s: 3, sy: 0.28, absolu: true, h: 40, sat: 0.18, b: 0.86 },
    { motif: c.b('tour', { forme: 'CIRCLE', raison: 0.93, b: -0.012 }, {}, [1000, 560]) }, [1240, 560]);
  c.sortie(c.b('grille', { lignes: 1, colonnes: 1, pas: 1, marge: 0.15, fond: { h: 45, sat: 0.12, b: 0.95 } },
    { medaillon: med, decor: sol }, [1480, 300]));
  return c.graphe;
}

export const EXEMPLES_NOEUDS = {
  pavageNoeuds: { nom: 'Pavage et frise (nœuds)', exemple: true, graine: 'pavage', graphe: pavageEtFrise() },
  cheminsNoeuds: { nom: 'Chemins (nœuds)', exemple: true, graine: 'chemins', graphe: chemins() },
  fleurNoeuds: { nom: 'Fleur (nœuds)', exemple: true, graine: 'fleur', graphe: fleur() },
  floconsNoeuds: { nom: 'Flocons alignés (nœuds)', exemple: true, graine: '3174', graphe: floconsAlignes() },
  succulentesNoeuds: { nom: 'Succulentes (nœuds)', exemple: true, graine: 'succulentes', graphe: succulentes() },
  arbreNoeuds: { nom: 'Arbre, fin au hasard (nœuds)', exemple: true, graine: 'chêne', graphe: arbre('hasard') },
  arbreCompteur: { nom: 'Arbre, feuilles au bout (nœuds)', exemple: true, graine: 'chêne', graphe: arbre('compteur') },
};
