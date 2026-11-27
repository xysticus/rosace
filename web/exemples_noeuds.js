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
  // le nombre de pétales, tiré une fois par médaillon (figé), et le pas de la couronne : 360 / nombre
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

export const EXEMPLES_NOEUDS = {
  pavageNoeuds: { nom: 'Pavage et frise (nœuds)', exemple: true, graine: 'pavage', graphe: pavageEtFrise() },
  cheminsNoeuds: { nom: 'Chemins (nœuds)', exemple: true, graine: 'chemins', graphe: chemins() },
  fleurNoeuds: { nom: 'Fleur (nœuds)', exemple: true, graine: 'fleur', graphe: fleur() },
  floconsNoeuds: { nom: 'Flocons alignés (nœuds)', exemple: true, graine: '3174', graphe: floconsAlignes() },
};
