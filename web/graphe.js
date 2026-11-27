// Le médaillon décrit par un graphe de boîtes reliées (à la manière des Geometry Nodes de Blender), et sa traduction en
// grammaire pour moteur.js. Voir etude_noeuds.md.
//
// Un graphe : { noeuds: { id: { type, x, y, reglages } }, liens: [{ de, vers, entree, rang }], sortie: id }.
//   - un lien va de la sortie de la boîte `de` à l'entrée `entree` de la boîte `vers` ; une entrée multiple (empiler, au hasard)
//     reçoit plusieurs liens, ordonnés par `rang` ;
//   - une entrée « reglage:x » remplace le réglage x de la boîte par une valeur calculée (boîtes Nombre, Calcul, Index) ;
//   - `sortie` : la boîte Grille ou Composition libre (graphe principal), ou la boîte dont la sortie est celle d'un groupe.
//
// Traduction : une boîte de motif ne crée pas forcément de règle. Transformer, Répéter en cercle, Empiler, Présence modifient ou
// assemblent les appels de leurs entrées ; seules Tour, Au hasard, Récursion, Groupe et les boîtes fournies (Rosace, Flocon)
// créent une règle. Ainsi un graphe qui décrit une œuvre de la version 1 donne le même arbre d'appels, donc les mêmes tirages
// (la graine d'un appel dépend de sa place dans l'arbre, pas du nom des règles) et exactement la même image.

import { placementsLibres, reglesRosaces, reglesFlocon, regleDeTour } from './modele.js';

// --- le catalogue ----------------------------------------------------------------------------------------------------------
// entrees : { nom: type } ; type 'motif', 'motif*' (plusieurs liens), 'medaillon' ; sortie : type de la sortie (ou null).
export const BOITES = {
  forme: { titre: 'Forme', famille: 'sources', entrees: {}, sortie: 'motif', reglages: { forme: 'CIRCLE', q: 0.8, alpha: 180 } },
  tour: { titre: 'Tour', famille: 'sources', entrees: {}, sortie: 'motif',
    reglages: { forme: 'TRIANGLE', taille: 1, raison: 0.99, z: 1, h: 0, sat: 0, b: 0.03, a: 0 } },
  transformer: { titre: 'Transformer', famille: 'placer', entrees: { motif: 'motif' }, sortie: 'motif',
    reglages: { x: 0, y: 0, r: 0, s: 1, sy: null, z: 0, h: 0, sat: 0, b: 0, a: 0 } },
  cercle: { titre: 'Répéter en cercle', famille: 'placer', entrees: { motif: 'motif' }, sortie: 'motif',
    reglages: { nombre: 6, pas: 60, decalage: 0, identiques: false } },
  ligne: { titre: 'Répéter en ligne', famille: 'placer', entrees: { motif: 'motif' }, sortie: 'motif',
    reglages: { nombre: 4, x: 1, y: 0, identiques: false } },
  miroir: { titre: 'Miroir', famille: 'placer', entrees: { motif: 'motif' }, sortie: 'motif', reglages: { angle: 0 } },
  empiler: { titre: 'Empiler', famille: 'combiner', entrees: { motifs: 'motif*' }, sortie: 'motif', reglages: {} },
  hasard: { titre: 'Au hasard', famille: 'combiner', entrees: { motifs: 'motif*' }, sortie: 'motif', reglages: { poids: [] } },
  presence: { titre: 'Présence', famille: 'combiner', entrees: { motif: 'motif' }, sortie: 'motif', reglages: { probabilite: 0.5 } },
  recursion: { titre: 'Récursion', famille: 'recursion', entrees: { corps: 'motif' }, sortie: 'motif', reglages: {} },
  suite: { titre: 'Suite (récursion)', famille: 'recursion', entrees: {}, sortie: 'motif', reglages: { recursion: null } },
  groupe: { titre: 'Groupe', famille: 'recursion', entrees: {}, sortie: 'motif', reglages: { nom: 'groupe', graphe: null } },
  rosace: { titre: 'Rosace (couches)', famille: 'fournies', entrees: {}, sortie: 'motif',
    reglages: { rosace: null, rosaces: {}, tours: {} } },
  flocon: { titre: 'Flocon à branches', famille: 'fournies', entrees: {}, sortie: 'motif', reglages: { branches: null, trait: null } },
  nombre: { titre: 'Nombre', famille: 'valeurs', entrees: {}, sortie: 'nombre', reglages: { valeur: 0, fige: false } },
  calcul: { titre: 'Calcul', famille: 'valeurs', entrees: {}, sortie: 'nombre', reglages: { op: 'plus', a: 0, b: 0, fige: false } },
  index: { titre: 'Index de copie', famille: 'valeurs', entrees: {}, sortie: 'nombre', reglages: {} },
  medaillon: { titre: 'Médaillon', famille: 'sorties', entrees: { motif: 'motif' }, sortie: 'medaillon',
    reglages: { rotation: 0, echelle: 1, couleur: { h: 0, sat: 0, b: 0, a: 1 }, palette: [] } },
  grille: { titre: 'Grille', famille: 'sorties', entrees: { medaillon: 'medaillon' }, sortie: null,
    reglages: { lignes: 4, colonnes: 4, pas: 1.2, marge: 0.5, format: 1, fond: { h: 0, sat: 0, b: 0 } } },
  libre: { titre: 'Composition libre', famille: 'sorties', entrees: { medaillon: 'medaillon' }, sortie: null,
    reglages: { nombre: 16, tailleMin: 0.5, tailleMax: 1.5, largeur: 12, hauteur: 12, ecart: 1.06, rayon: 1, marge: 0.3, format: 1,
      fond: { h: 0, sat: 0, b: 0 } } },
};
export const OPERATIONS = ['plus', 'moins', 'fois', 'div', 'min', 'max', 'mod', 'arrondi', 'sin', 'cos'];

export class ErreurGraphe extends Error {
  constructor(noeud, message) { super(message); this.noeud = noeud; }
}

// --- validation ------------------------------------------------------------------------------------------------------------

// Les liens arrivant sur une boîte : { entree: [liens triés par rang] }.
function arrivees(G, id) {
  const r = {};
  for (const l of G.liens) if (l.vers === id) (r[l.entree] ??= []).push(l);
  for (const k in r) r[k].sort((a, b) => (a.rang ?? 0) - (b.rang ?? 0));
  return r;
}

export function valide(G, chemin = '') {
  const N = G.noeuds;
  for (const [id, n] of Object.entries(N)) {
    if (!BOITES[n.type]) throw new ErreurGraphe(chemin + id, `boîte inconnue : ${n.type}`);
  }
  for (const l of G.liens) {
    const de = N[l.de], vers = N[l.vers];
    if (!de || !vers) throw new ErreurGraphe(chemin + (de ? l.vers : l.de), 'lien vers une boîte absente');
    const sortie = BOITES[de.type].sortie;
    let attendu;
    if (l.entree.startsWith('reglage:')) {
      const cle = l.entree.slice(8);
      if (!(cle in BOITES[vers.type].reglages)) throw new ErreurGraphe(chemin + l.vers, `réglage inconnu : ${cle}`);
      attendu = 'nombre';
    } else {
      attendu = BOITES[vers.type].entrees[l.entree]?.replace('*', '');
      if (!attendu) throw new ErreurGraphe(chemin + l.vers, `entrée inconnue : ${l.entree}`);
    }
    if (sortie !== attendu) {
      throw new ErreurGraphe(chemin + l.vers, `${BOITES[de.type].titre} (${sortie}) ne peut pas aller dans « ${l.entree} » (${attendu})`);
    }
  }
  for (const [id, n] of Object.entries(N)) {
    const arr = arrivees(G, id);
    for (const [e, type] of Object.entries(BOITES[n.type].entrees)) {
      if (!type.endsWith('*') && (arr[e]?.length ?? 0) > 1) throw new ErreurGraphe(chemin + id, `plusieurs liens sur « ${e} »`);
      if (!type.endsWith('*') && !arr[e]) throw new ErreurGraphe(chemin + id, `${BOITES[n.type].titre} : l'entrée « ${e} » n'est pas reliée`);
      if (type.endsWith('*') && !arr[e]) throw new ErreurGraphe(chemin + id, `${BOITES[n.type].titre} : aucune entrée reliée`);
    }
    if (n.type === 'groupe') {
      if (!n.reglages.graphe) throw new ErreurGraphe(chemin + id, 'groupe vide');
      valide(n.reglages.graphe, `${chemin}${id}/`);
    }
  }
  // pas de cycle (une récursion passe par une boîte Suite, qui n'a pas d'entrée : ce n'est pas un cycle de liens)
  const etat = {};
  const visite = id => {
    if (etat[id] === 1) throw new ErreurGraphe(chemin + id, 'boucle dans le graphe : utiliser une Récursion');
    if (etat[id] === 2) return;
    etat[id] = 1;
    for (const l of G.liens) if (l.vers === id) visite(l.de);
    etat[id] = 2;
  };
  for (const id of Object.keys(N)) visite(id);
  // chaque Suite est en amont du corps de sa Récursion
  for (const [id, n] of Object.entries(N)) {
    if (n.type !== 'suite') continue;
    const rec = N[n.reglages.recursion];
    if (!rec || rec.type !== 'recursion') throw new ErreurGraphe(chemin + id, 'la Suite ne désigne pas une Récursion');
    if (!enAmont(G, n.reglages.recursion).has(id)) throw new ErreurGraphe(chemin + id, 'la Suite doit être dans le corps de sa Récursion');
  }
  if (G.sortie === undefined || !N[G.sortie]) throw new ErreurGraphe(chemin, 'pas de boîte de sortie');
}

function enAmont(G, id, vus = new Set()) {
  for (const l of G.liens) if (l.vers === id && !vus.has(l.de)) { vus.add(l.de); enAmont(G, l.de, vus); }
  return vus;
}

// --- traduction ------------------------------------------------------------------------------------------------------------

const sansZeros = t => Object.fromEntries(Object.entries(t).filter(([, v]) => v !== 0 && v !== undefined && v !== null));
const fondCFDG = ({ h, sat, b }) => ({ h, sat, b: b - 1 });

// Traduit le graphe principal (sortie : Grille ou Composition libre). Renvoie la grammaire (comme modele.compile) et le format.
export function compileGraphe(G, graine = '') {
  valide(G);
  const sortie = G.noeuds[G.sortie];
  if (sortie.type !== 'grille' && sortie.type !== 'libre') throw new ErreurGraphe(G.sortie, 'la sortie doit être une Grille ou une Composition libre');
  const T = sortie.reglages;
  const ctx = { regles: {}, fond: T.fond, faites: new Map(), compteur: 0 };
  const regles = ctx.regles;
  if (sortie.type === 'grille') {
    regles.START = [{ appels: [{ regle: 'ligne', repete: { n: T.lignes, t: { y: T.pas } } }] }];
    regles.ligne = [{ appels: [{ regle: 'medaillon', repete: { n: T.colonnes, t: { x: T.pas } } }] }];
  } else {
    regles.START = [{ appels: placementsLibres(T, graine).map(([x, y, s]) => ({ regle: 'medaillon', t: { x, y, s } })) }];
  }
  const idMed = arrivees(G, G.sortie).medaillon[0].de;
  regles.medaillon = versionsMedaillon(G, idMed, ctx);
  return { depart: 'START', fond: fondCFDG(T.fond), marge: T.marge, format: T.format ?? 1, regles };
}

// Le médaillon : une version par couleur de la palette (ou la couleur), qui applique rotation, échelle et couleur à son motif.
function versionsMedaillon(G, id, ctx) {
  const n = G.noeuds[id], R = n.reglages;
  const couleurs = R.palette?.length ? R.palette : [R.couleur];
  return couleurs.map(c => {
    const version = { poids: c.poids ?? 1, vars: { rotation: valeur(G, id, 'rotation', ctx, null) } };
    const exterieur = sansZeros({
      s: valeur(G, id, 'echelle', ctx, version), r: { var: 'rotation' },
      h: c.h, sat: c.sat, b: c.b, a: c.a === undefined || c.a === 1 ? 0 : (typeof c.a === 'number' ? c.a - 1 : { plus: [c.a, -1] }),
    });
    version.appels = appelsDe(G, arrivees(G, id).motif[0].de, ctx, version).map(ap => enveloppe(ap, exterieur));
    if (!Object.keys(version.vars).length) delete version.vars;
    return version;
  });
}

// Un ajustement extérieur appliqué à un appel : dans `t` (en tête) s'il n'y a pas de répétition, sinon dans `avant`.
function enveloppe(ap, t) {
  if (!Object.keys(t).length) return ap;
  if (ap.repete || ap.avant) return { ...ap, avant: [t, ...(ap.avant ? [].concat(ap.avant) : [])] };
  const interieur = ap.t === undefined ? [] : [].concat(ap.t).filter(x => Object.keys(x).length);
  return { ...ap, t: interieur.length ? [t, ...interieur] : t };
}

// La valeur d'un réglage : la boîte de valeur reliée à « reglage:cle », sinon le réglage lui-même.
function valeur(G, id, cle, ctx, version) {
  const l = G.liens.find(x => x.vers === id && x.entree === `reglage:${cle}`);
  return l ? expression(G, l.de, ctx, version) : G.noeuds[id].reglages[cle];
}

// Une boîte de valeur en expression du moteur. Figée : une variable de la version qui l'utilise (tirée une fois par passage) ;
// sinon l'expression elle-même, réévaluée à chaque copie.
function expression(G, id, ctx, version) {
  const n = G.noeuds[id], R = n.reglages;
  let e;
  if (n.type === 'nombre') e = valeur(G, id, 'valeur', ctx, version);
  else if (n.type === 'index') return { var: '#i' };
  else if (n.type === 'calcul') {
    const a = valeur(G, id, 'a', ctx, version), b = valeur(G, id, 'b', ctx, version);
    e = {
      plus: { plus: [a, b] }, moins: { plus: [a, { fois: [-1, b] }] }, fois: { fois: [a, b] }, div: { div: [a, b] },
      min: { min: [a, b] }, max: { max: [a, b] }, mod: { mod: [a, b] }, arrondi: { arrondi: a }, sin: { sin: a }, cos: { cos: a },
    }[R.op];
    if (!e) throw new ErreurGraphe(id, `opération inconnue : ${R.op}`);
  } else throw new ErreurGraphe(id, 'ce n\'est pas une valeur');
  if (!R.fige || !version) return e;
  const nom = `v:${id}`;
  version.vars ??= {};
  if (!(nom in version.vars)) version.vars[nom] = e;
  return { var: nom };
}

// Les appels qui dessinent la sortie de la boîte `id`, dans la version `version` d'une règle.
function appelsDe(G, id, ctx, version) {
  const n = G.noeuds[id], R = n.reglages, arr = arrivees(G, id);
  const v = cle => valeur(G, id, cle, ctx, version);
  const entree = () => appelsDe(G, arr.motif[0].de, ctx, version);
  switch (n.type) {
    case 'forme':
      return [{ forme: R.forme, t: {}, ...(R.forme === 'ANNEAU' || R.forme === 'ARC' ? { q: v('q'), alpha: { fois: [Math.PI / 180, v('alpha')] } } : {}) }];
    case 'tour': case 'recursion': case 'groupe': case 'hasard': case 'rosace': case 'flocon':
      return [{ regle: regleDe(G, id, ctx) }];
    case 'suite':
      return [{ regle: regleDe(G, R.recursion, ctx) }];
    case 'transformer': {
      // ordre des clés = ordre des tirages au hasard : échelle puis rotation, comme la version 1 (la transformation, elle, suit
      // toujours l'ordre canonique : translation, rotation, échelle)
      const t = sansZeros({ x: v('x'), y: v('y'), s: R.sy === null || R.sy === undefined ? (v('s') === 1 ? 0 : v('s')) : [v('s'), v('sy')],
        r: v('r'), z: v('z'), h: v('h'), sat: v('sat'), b: v('b'), a: v('a') });
      return entree().map(ap => enveloppe(ap, t));
    }
    case 'miroir': // le motif, puis son reflet par rapport à la droite d'angle `angle`
      return repete(G, id, ctx, version, { n: 2, t: { f: v('angle') }, memeGraine: true }, null);
    case 'cercle': {
      const d = v('decalage');
      return repete(G, id, ctx, version, { n: v('nombre'), t: { r: v('pas') }, ...(R.identiques ? { memeGraine: true } : {}) },
        d ? { r: d } : null);
    }
    case 'ligne':
      return repete(G, id, ctx, version, { n: v('nombre'), t: sansZeros({ x: v('x'), y: v('y') }), ...(R.identiques ? { memeGraine: true } : {}) }, null);
    case 'empiler':
      return arr.motifs.flatMap(l => appelsDe(G, l.de, ctx, version));
    case 'presence': { // un seul tirage pour tout le motif : s'il fait plusieurs appels, on le met dans une règle
      const si = { plus: [v('probabilite'), { fois: [-1, { hasard: [0, 1] }] }] };
      let aps = entree();
      if (aps.length !== 1) aps = [{ regle: regleEnveloppe(aps, ctx, version) }];
      return aps.map(ap => ({ ...ap, si: ap.si === undefined ? si : { min: [ap.si, si] } }));
    }
    default:
      throw new ErreurGraphe(id, `${BOITES[n.type].titre} ne dessine pas de motif`);
  }
}

// Répéter : une répétition sur l'appel d'entrée s'il est seul et sans répétition, sinon sur une règle qui le contient.
function repete(G, id, ctx, version, rep, avant) {
  let aps = appelsDe(G, arrivees(G, id).motif[0].de, ctx, version);
  if (aps.length !== 1 || aps[0].repete || aps[0].avant || aps[0].si !== undefined) aps = [{ regle: regleEnveloppe(aps, ctx, version) }];
  const ap = { ...aps[0], repete: rep };
  return [avant ? { ...ap, avant } : ap];
}

function regleEnveloppe(appels, ctx, version) {
  const nom = `env:${ctx.compteur++}`;
  // les variables figées de la version englobante ne sont pas visibles dans la nouvelle règle : on les y recopie
  ctx.regles[nom] = [{ ...(version?.vars ? { vars: { ...version.vars } } : {}), appels }];
  return nom;
}

// La règle d'une boîte qui en crée une (une seule par boîte, même si elle est utilisée plusieurs fois).
function regleDe(G, id, ctx) {
  const cle = `${G.prefixe ?? ''}${id}`;
  if (ctx.faites.has(cle)) return ctx.faites.get(cle);
  const n = G.noeuds[id], R = n.reglages;
  const nom = `${n.type}:${cle}`;
  ctx.faites.set(cle, nom);
  switch (n.type) {
    case 'tour':
      ctx.regles[nom] = regleDeTour(R, nom);
      break;
    case 'recursion':
      ctx.regles[nom] = versionsDe(G, arrivees(G, id).corps[0].de, ctx);
      break;
    case 'hasard':
      ctx.regles[nom] = versionsDe(G, id, ctx);
      break;
    case 'groupe': {
      const sous = { ...R.graphe, prefixe: `${cle}/` };
      ctx.regles[nom] = versionsDe(sous, sous.sortie, ctx);
      break;
    }
    case 'rosace': // boîte fournie : les rosaces du médaillon de type rosace, derrière une règle (comme dans modele.js)
      ctx.regles[nom] = [{ appels: [{ regle: reglesRosaces({ rosaces: R.rosaces, tours: R.tours, fond: ctx.fond, principale: R.rosace }, `${nom}:`, ctx.regles) }] }];
      break;
    case 'flocon': {
      const trait = `${nom}:trait`;
      ctx.regles[trait] = regleDeTour(R.trait, trait);
      ctx.faites.set(cle, `${nom}:flocon`);
      reglesFlocon(R.branches, `${nom}:`, trait, ctx.regles);
      return `${nom}:flocon`;
    }
    default:
      throw new ErreurGraphe(id, `${BOITES[n.type].titre} ne crée pas de règle`);
  }
  return nom;
}

// Les versions d'une règle dont le corps est la boîte `id` : celles d'un Au hasard (une par entrée, avec son poids), sinon une.
function versionsDe(G, id, ctx) {
  const n = G.noeuds[id];
  if (n.type === 'hasard') {
    return arrivees(G, id).motifs.map((l, k) => {
      const version = { poids: n.reglages.poids?.[k] ?? 1 };
      version.appels = appelsDe(G, l.de, ctx, version);
      return version;
    });
  }
  const version = {};
  version.appels = appelsDe(G, id, ctx, version);
  return [version];
}
