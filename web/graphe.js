// Un tableau décrit par un graphe de boîtes reliées (à la manière des Geometry Nodes de Blender), et sa traduction en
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
import { cheminDepuisSVG, prepareChemin } from './chemins.js';
import { PAPIERS_PEINTS, FRISES, reseau as reseauDe, operationsParIndice, reglesPavage, cadreTuile } from './symetries.js';

// --- le catalogue ----------------------------------------------------------------------------------------------------------
// entrees : { nom: type } ; type 'motif', 'motif*' (plusieurs liens), 'motif?' (facultative) ; sortie : type de la sortie (ou null).
// Une Figure (boîte « medaillon » dans les fichiers) est un motif comme un autre (rotation, échelle, couleur de départ ou palette) :
// elle peut aller dans toute entrée de motif, et un tableau peut recevoir n'importe quel motif (sans Figure, la couleur part du noir,
// comme dans Context Free).
export const BOITES = {
  forme: { titre: 'Forme', famille: 'sources', entrees: {}, sortie: 'motif', reglages: { forme: 'CIRCLE', q: 0.8, alpha: 180 } },
  tour: { titre: 'Tour', famille: 'sources', entrees: {}, sortie: 'motif',
    reglages: { forme: 'TRIANGLE', taille: 1, raison: 0.99, z: 1, h: 0, sat: 0, b: 0.03, a: 0 } },
  chemin: { titre: 'Chemin', famille: 'sources', entrees: {}, sortie: 'motif',
    reglages: { svg: 'M 0 -50 C 45 -25 45 25 0 50 C -45 25 -45 -25 0 -50 Z', mode: 'remplir', epaisseur: 0.04, jointure: 'arrondie',
      extremite: 'arrondie', raison: 0.95, z: 1, h: 0, sat: 0, b: 0.04, a: 0 } },
  transformer: { titre: 'Transformer', famille: 'placer', entrees: { motif: 'motif' }, sortie: 'motif',
    reglages: { x: 0, y: 0, r: 0, s: 1, sy: null, z: 0, h: 0, sat: 0, b: 0, a: 0, absolu: false } },
  cercle: { titre: 'Répéter en cercle', famille: 'placer', entrees: { motif: 'motif' }, sortie: 'motif',
    reglages: { nombre: 6, pas: 60, decalage: 0, identiques: false } },
  ligne: { titre: 'Répéter en ligne', famille: 'placer', entrees: { motif: 'motif' }, sortie: 'motif',
    reglages: { nombre: 4, x: 1, y: 0, identiques: false } },
  grilleMotif: { titre: 'Répéter en grille', famille: 'placer', entrees: { motif: 'motif' }, sortie: 'motif',
    reglages: { colonnes: 3, lignes: 3, dx: 1, dy: 1, centrer: true } },
  sommets: { titre: 'Placer aux sommets', famille: 'placer', entrees: { motif: 'motif' }, sortie: 'motif',
    reglages: { nombre: 3, rayon: 0.5, decalage: 0, orienter: true } },
  symetrie: { titre: 'Symétrie', famille: 'placer', entrees: { motif: 'motif' }, sortie: 'motif',
    reglages: { groupe: 'diedral', ordre: 6, axe: 0, identiques: true } },
  pavage: { titre: 'Pavage', famille: 'placer', entrees: { motif: 'motif' }, sortie: 'motif',
    reglages: { groupe: 'p4m', a: 1, b: 1, angle: 70, colonnes: 5, lignes: 5, identiques: true } },
  frise: { titre: 'Frise', famille: 'placer', entrees: { motif: 'motif' }, sortie: 'motif',
    reglages: { groupe: 'pm11', trace: 'ligne', nombre: 8, pas: 1, largeur: 6, hauteur: 6, coins: true, identiques: true } },
  miroir: { titre: 'Miroir', famille: 'placer', entrees: { motif: 'motif' }, sortie: 'motif', reglages: { angle: 0 } },
  empiler: { titre: 'Empiler', famille: 'combiner', entrees: { motifs: 'motif*' }, sortie: 'motif', reglages: {} },
  hasard: { titre: 'Au hasard', famille: 'combiner', entrees: { motifs: 'motif*' }, sortie: 'motif', reglages: { poids: [] } },
  presence: { titre: 'Présence', famille: 'combiner', entrees: { motif: 'motif' }, sortie: 'motif', reglages: { probabilite: 0.5 } },
  recursion: { titre: 'Récursion', famille: 'recursion', entrees: { corps: 'motif' }, sortie: 'motif', reglages: { compteur: 0 } },
  suite: { titre: 'Suite (récursion)', famille: 'recursion', entrees: {}, sortie: 'motif', reglages: { recursion: null } },
  auBout: { titre: 'Au bout (compteur)', famille: 'recursion', entrees: { continuer: 'motif', fin: 'motif?' }, sortie: 'motif',
    reglages: { recursion: null } },
  groupe: { titre: 'Groupe', famille: 'recursion', entrees: {}, sortie: 'motif', reglages: { nom: 'groupe', graphe: null, parametres: {} } },
  entreeGroupe: { titre: 'Entrée du groupe', famille: 'recursion', entrees: {}, sortie: 'nombre', reglages: { nom: 'valeur', defaut: 1 } },
  rosace: { titre: 'Rosace (couches)', famille: 'fournies', entrees: {}, sortie: 'motif',
    reglages: { rosace: null, rosaces: {}, tours: {} } },
  flocon: { titre: 'Flocon à branches', famille: 'fournies', entrees: {}, sortie: 'motif', reglages: { branches: null, trait: null } },
  nombre: { titre: 'Nombre', famille: 'valeurs', entrees: {}, sortie: 'nombre', reglages: { valeur: 0, fige: false } },
  calcul: { titre: 'Calcul', famille: 'valeurs', entrees: {}, sortie: 'nombre', reglages: { op: 'plus', a: 0, b: 0, fige: false } },
  index: { titre: 'Index de copie', famille: 'valeurs', entrees: {}, sortie: 'nombre', reglages: {} },
  compteur: { titre: 'Compteur', famille: 'valeurs', entrees: {}, sortie: 'nombre', reglages: { recursion: null } },
  medaillon: { titre: 'Figure', famille: 'sorties', entrees: { motif: 'motif' }, sortie: 'motif',
    reglages: { rotation: 0, echelle: 1, couleur: { h: 0, sat: 0, b: 0, a: 1 }, palette: [] } },
  grille: { titre: 'Tableau en grille', famille: 'sorties', entrees: { medaillon: 'motif', decor: 'motif?' }, sortie: null,
    reglages: { lignes: 4, colonnes: 4, pas: 1.2, marge: 0.5, format: 1, recadrer: 0, fond: { h: 0, sat: 0, b: 0 } } },
  libre: { titre: 'Composition libre', famille: 'sorties', entrees: { medaillon: 'motif', decor: 'motif?' }, sortie: null,
    reglages: { nombre: 16, tailleMin: 0.5, tailleMax: 1.5, largeur: 12, hauteur: 12, ecart: 1.06, rayon: 1, marge: 0.3, format: 1,
      recadrer: 0, fond: { h: 0, sat: 0, b: 0 } } },
  pavageTableau: { titre: 'Pavage (tableau)', famille: 'sorties', entrees: { medaillon: 'motif', decor: 'motif?' }, sortie: null,
    reglages: { groupe: 'p4m', a: 1.2, b: 1.2, angle: 70, colonnes: 5, lignes: 5, identiques: true, tuile: false, marge: 0.2, format: 1, recadrer: 0,
      fond: { h: 0, sat: 0, b: 0 } } },
};
export const SORTIES = ['grille', 'libre', 'pavageTableau'];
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
    if (n.type === 'entreeGroupe' && !chemin) throw new ErreurGraphe(id, 'une Entrée du groupe ne sert que dans un groupe');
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
    } else if (l.entree.startsWith('param:')) {
      if (vers.type !== 'groupe' || !parametresDuGroupe(vers).some(p => p.nom === l.entree.slice(6))) {
        throw new ErreurGraphe(chemin + l.vers, `entrée de groupe inconnue : ${l.entree.slice(6)}`);
      }
      attendu = 'nombre';
    } else {
      attendu = BOITES[vers.type].entrees[l.entree]?.replace(/[*?]/, '');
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
      if (!type.endsWith('*') && !type.endsWith('?') && !arr[e]) throw new ErreurGraphe(chemin + id, `${BOITES[n.type].titre} : l'entrée « ${e === 'medaillon' ? 'motif' : e} » n'est pas reliée`);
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
  // chaque Suite (et chaque Au bout, chaque Compteur) est en amont du corps de sa Récursion
  for (const [id, n] of Object.entries(N)) {
    if (!VERS_RECURSION.has(n.type)) continue;
    const titre = BOITES[n.type].titre, rec = N[n.reglages.recursion];
    if (!rec || rec.type !== 'recursion') throw new ErreurGraphe(chemin + id, `${titre} ne désigne pas une Récursion`);
    if (!enAmont(G, n.reglages.recursion).has(id)) throw new ErreurGraphe(chemin + id, `${titre} doit être dans le corps de sa Récursion`);
    if (n.type !== 'suite' && !aUnCompteur(G, n.reglages.recursion)) {
      throw new ErreurGraphe(chemin + id, `${titre} : la Récursion ${n.reglages.recursion} n'a pas de compteur (réglage « compteur » > 0)`);
    }
  }
  if (G.sortie === undefined || !N[G.sortie]) throw new ErreurGraphe(chemin, 'pas de boîte de sortie');
}

// Les boîtes qui désignent une Récursion (réglage `recursion`).
export const VERS_RECURSION = new Set(['suite', 'auBout', 'compteur']);

// Le compteur d'une Récursion, comme un paramètre `natural n` de CFDG 3 : le premier appel le reçoit (réglage « compteur »),
// chaque Suite le transmet diminué de 1 sans descendre sous 0 (`n _ 1`, permis en CFDG 3 pur), « Au bout » choisit selon lui.
const aUnCompteur = (G, id) => {
  const v = G.noeuds[id].reglages.compteur; // un nombre, ou une valeur au hasard ({ choix }, { hasard }), ou une valeur reliée
  return G.liens.some(l => l.vers === id && l.entree === 'reglage:compteur') || (typeof v === 'number' ? v > 0 : !!v);
};
const varCompteur = (G, id) => `n:${G.prefixe ?? ''}${id}`;
// sa valeur ici : la variable si le corps de la Récursion la transmet, sinon (aperçu d'une boîte seule) sa valeur de départ
function compteurIci(G, id, ctx, version) {
  const c = varCompteur(G, id);
  return ctx.transmis?.includes(c) ? { var: c } : { max: [0, { arrondi: valeur(G, id, 'compteur', ctx, version) }] };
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
  if (!SORTIES.includes(sortie.type)) throw new ErreurGraphe(G.sortie, 'la sortie doit être une Grille, une Composition libre ou un Pavage (tableau)');
  const T = sortie.reglages;
  const ctx = { regles: {}, fond: T.fond, faites: new Map(), compteur: 0, chemins: [] };
  const regles = ctx.regles;
  if (sortie.type === 'pavageTableau') {
    Object.assign(regles, reglesPavage(T, 'medaillon'));
  } else if (sortie.type === 'grille') {
    regles.START = [{ appels: [{ regle: 'ligne', repete: { n: T.lignes, t: { y: T.pas } } }] }];
    regles.ligne = [{ appels: [{ regle: 'medaillon', repete: { n: T.colonnes, t: { x: T.pas } } }] }];
  } else {
    regles.START = [{ appels: placementsLibres(T, graine).map(([x, y, s]) => ({ regle: 'medaillon', t: { x, y, s } })) }];
  }
  // ce que reçoit le tableau : une Figure (traduite comme en version 1), ou n'importe quel motif
  const idMed = arrivees(G, G.sortie).medaillon[0].de;
  if (G.noeuds[idMed].type === 'medaillon') regles.medaillon = versionsMedaillon(G, idMed, ctx);
  else {
    const version = {};
    version.appels = appelsDe(G, idMed, ctx, version);
    regles.medaillon = [version];
  }
  // un décor (fond, cadre) : un motif dessiné sous les figures, dans les coordonnées du tableau
  const decor = arrivees(G, G.sortie).decor?.[0]?.de;
  if (decor) {
    const version = {};
    // centré sur le tableau : une grille va de 0 à (colonnes - 1) × pas ; composition libre et pavage sont centrés sur l'origine
    const [cx, cy] = centreTableau(sortie.type, T), centre = cx || cy ? { x: cx, y: cy } : {};
    version.appels = appelsDe(G, decor, ctx, version).map(ap => enveloppe(ap, { ...centre, z: -100000 }));
    regles.START[0].appels.unshift({ regle: 'decor' });
    regles.decor = [version];
  }
  const tuile = sortie.type === 'pavageTableau' ? cadreTuile(T) : {};
  if (tuile.cadre) return { depart: 'START', fond: fondCFDG(T.fond), regles, chemins: ctx.chemins, ...tuile };
  return { depart: 'START', fond: fondCFDG(T.fond), marge: T.marge, format: T.format ?? 1, regles, chemins: ctx.chemins,
    ...(T.recadrer > 0 ? { recadre: T.recadrer, centre: centreTableau(sortie.type, T) } : {}) };
}

// Le centre du tableau : celui d'une grille (de 0 à (colonnes - 1) × pas), l'origine pour une composition libre ou un pavage.
export const centreTableau = (type, T) => (type === 'grille' ? [((T.colonnes - 1) * T.pas) / 2, ((T.lignes - 1) * T.pas) / 2] : [0, 0]);

// La Figure : une version par couleur de la palette (ou la couleur), qui applique rotation, échelle et couleur à son motif.
function versionsMedaillon(G, id, ctx) {
  const n = G.noeuds[id], R = n.reglages;
  const couleurs = R.palette?.length ? R.palette : [R.couleur];
  return couleurs.map(c => {
    const version = { poids: c.poids ?? 1, vars: { rotation: valeur(G, id, 'rotation', ctx, null) } };
    const exterieur = sansZeros({
      s: valeur(G, id, 'echelle', ctx, version), r: { var: 'rotation' },
      h: c.h, sat: c.sat, b: c.b, a: c.a === undefined || c.a === 1 ? 0 : (typeof c.a === 'number' ? c.a - 1 : { plus: [c.a, -1] }),
    });
    // un motif en couleur absolue (Transformer « couleur absolue ») ne reçoit pas la couleur de la figure : elle serait remplacée
    // aussitôt, et la tirer au hasard décalerait les tirages suivants
    const sansCouleur = Object.fromEntries(Object.entries(exterieur).filter(([k]) => !['h', 'sat', 'b'].includes(k)));
    version.appels = appelsDe(G, arrivees(G, id).motif[0].de, ctx, version)
      .map(ap => enveloppe(ap, [].concat(ap.t ?? [], ap.avant ?? []).some(t => t.hx !== undefined) ? sansCouleur : exterieur));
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
  else if (n.type === 'entreeGroupe') return { var: `p:${R.nom}` };
  else if (n.type === 'compteur') return compteurIci(G, R.recursion, ctx, version);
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
    case 'tour': case 'rosace': case 'flocon': case 'chemin':
      return [{ regle: regleDe(G, id, ctx) }];
    case 'recursion': { // le premier appel : avec son compteur, s'il en a un (un entier naturel)
      const ap = transmet({ regle: regleDe(G, id, ctx) }, ctx);
      if (!aUnCompteur(G, id)) return [ap];
      return [{ ...ap, params: { ...ap.params, [varCompteur(G, id)]: { max: [0, { arrondi: v('compteur') }] } } }];
    }
    case 'hasard': case 'medaillon':
      return [transmet({ regle: regleDe(G, id, ctx) }, ctx)];
    case 'groupe': { // les valeurs de ses entrées, calculées ici, deviennent les paramètres de sa règle
      const params = {};
      for (const p of parametresDuGroupe(n)) {
        const l = G.liens.find(x => x.vers === id && x.entree === `param:${p.nom}`);
        params[`p:${p.nom}`] = l ? expression(G, l.de, ctx, version) : (R.parametres?.[p.nom] ?? p.defaut);
      }
      // les compteurs des Récursions qui l'entourent traversent le groupe
      for (const c of ctx.transmis ?? []) if (c.startsWith('n:')) params[c] = { var: c };
      return [{ regle: regleDe(G, id, ctx), ...(Object.keys(params).length ? { params } : {}) }];
    }
    case 'suite': { // l'appel à soi-même ; avec un compteur, diminué de 1 sans descendre sous 0
      const ap = transmet({ regle: regleDe(G, R.recursion, ctx) }, ctx);
      if (!aUnCompteur(G, R.recursion)) return [ap];
      return [{ ...ap, params: { ...ap.params, [varCompteur(G, R.recursion)]: { max: [0, { plus: [compteurIci(G, R.recursion, ctx, version), -1] }] } } }];
    }
    case 'auBout': { // « continuer » tant que le compteur est positif, « fin » quand il vaut 0
      const c = compteurIci(G, R.recursion, ctx, version);
      const sous = (e, si) => {
        let aps = appelsDe(G, arr[e][0].de, ctx, version);
        if (aps.length !== 1 || aps[0].si !== undefined) aps = [transmet({ regle: regleEnveloppe(aps, ctx, version) }, ctx)];
        return aps.map(ap => ({ ...ap, si }));
      };
      return [...sous('continuer', c), ...(arr.fin ? sous('fin', { plus: [0.5, { fois: [-1, c] }] }) : [])];
    }
    case 'transformer': {
      // ordre des clés = ordre des tirages au hasard : échelle puis rotation, comme la version 1 (la transformation, elle, suit
      // toujours l'ordre canonique : translation, rotation, échelle)
      const t = sansZeros({ x: v('x'), y: v('y'), s: R.sy === null || R.sy === undefined ? (v('s') === 1 ? 0 : v('s')) : [v('s'), v('sy')],
        r: v('r'), z: v('z'), ...(R.absolu ? {} : { h: v('h'), sat: v('sat'), b: v('b') }), a: v('a') });
      // couleur absolue : teinte, saturation et luminosité remplacent celles reçues (au lieu de les faire dériver)
      if (R.absolu) Object.assign(t, { hx: v('h'), satx: v('sat'), bx: v('b') });
      return entree().map(ap => enveloppe(ap, t));
    }
    case 'symetrie': { // Cn : n rotations ; Dn : le motif et son reflet (axe d'angle `axe`), puis n rotations
      const n = v('ordre'), pasS = { div: [360, n] }, meme = R.identiques ? { memeGraine: true } : {};
      let aps = entree();
      if (R.groupe === 'diedral') aps = repeteAppels(aps, ctx, version, { n: 2, t: { f: v('axe') }, ...meme }, null);
      return repeteAppels(aps, ctx, version, { n, t: { r: pasS }, ...meme }, null);
    }
    case 'pavage': { // un groupe de papier peint : colonnes × lignes mailles, et dans chaque maille ses opérations
      const g = PAPIERS_PEINTS[R.groupe];
      if (!g) throw new ErreurGraphe(id, `groupe de pavage inconnu : ${R.groupe}`);
      const { a, b } = reseauDe(g.reseau, v('a'), v('b'), v('angle'));
      const meme = R.identiques ? { memeGraine: true } : {};
      const maille = repeteAppels(entree(), ctx, version, { n: g.ops.length, t: {}, ...meme }, null);
      maille[0] = { ...maille[0], t: [operationsParIndice(g.ops, { a, b }), ...[].concat(maille[0].t ?? []).filter(t => Object.keys(t).length)] };
      const [nc, nl] = [v('colonnes'), v('lignes')];
      const rangee = repeteAppels(maille, ctx, version, { n: nl, t: { x: b[0], y: b[1] }, ...meme }, null);
      // centré : décalé de la moitié de l'étendue du réseau, -((nc - 1)·a + (nl - 1)·b) / 2
      const demiA = { fois: [-0.5, { plus: [nc, -1] }] }, demiB = { fois: [-0.5, { plus: [nl, -1] }] };
      const centre = { x: { plus: [{ fois: [demiA, a[0]] }, { fois: [demiB, b[0]] }] }, y: { plus: [{ fois: [demiA, a[1]] }, { fois: [demiB, b[1]] }] } };
      return repeteAppels(rangee, ctx, version, { n: nc, t: { x: a[0], y: a[1] }, ...meme }, centre);
    }
    case 'frise': { // un groupe de frise le long d'une ligne, ou autour d'un rectangle (cadre)
      const g = FRISES[R.groupe];
      if (!g) throw new ErreurGraphe(id, `groupe de frise inconnu : ${R.groupe}`);
      const pas = v('pas'), meme = R.identiques ? { memeGraine: true } : {};
      const cellule = repeteAppels(entree(), ctx, version, { n: g.ops.length, t: {}, ...meme }, null);
      cellule[0] = { ...cellule[0], t: [operationsParIndice(g.ops, { a: [pas, 0], b: [0, 1] }), ...[].concat(cellule[0].t ?? []).filter(t => Object.keys(t).length)] };
      const ligne = n => repeteAppels(cellule, ctx, version, { n, t: { x: pas }, ...meme }, null);
      if (R.trace !== 'cadre') {
        const nb = v('nombre');
        return ligne(nb).map(ap => ({ ...ap, avant: [{ x: { fois: [-0.5, { plus: [nb, -1] }, pas] } }, ...[].concat(ap.avant ?? [])] }));
      }
      // cadre : les quatre côtés (le motif tourné vers l'intérieur), et les coins
      const W = v('largeur'), H = v('hauteur');
      const cote = (longueur, rot, dx, dy) => {
        const n = { max: [1, { arrondi: { div: [longueur, pas] } }] };
        return ligne(n).map(ap => ({ ...ap, avant: [{ x: dx, y: dy, r: rot }, { x: { fois: [-0.5, { plus: [n, -1] }, pas] } }, ...[].concat(ap.avant ?? [])] }));
      };
      const demi = x => ({ fois: [0.5, x] }), moinsDemi = x => ({ fois: [-0.5, x] });
      const cotes = [cote(W, 0, 0, moinsDemi(H)), cote(H, 90, demi(W), 0), cote(W, 180, 0, demi(H)), cote(H, 270, moinsDemi(W), 0)].flat();
      if (!R.coins) return cotes;
      const coins = entree().map(ap => enveloppe(ap, {}));
      const coin = (x, y, r) => coins.map(ap => ({ ...enveloppe(ap, { x, y, r }) }));
      return [...cotes, ...coin(moinsDemi(W), moinsDemi(H), 0), ...coin(demi(W), moinsDemi(H), 90), ...coin(demi(W), demi(H), 180), ...coin(moinsDemi(W), demi(H), 270)];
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
    case 'grilleMotif': { // les lignes (en y), puis les colonnes (en x) ; centrée : décalée de la moitié de son étendue
      const [nc, nl, dx, dy] = [v('colonnes'), v('lignes'), v('dx'), v('dy')];
      const lignes = repeteAppels(entree(), ctx, version, { n: nl, t: { y: dy } }, null);
      const centre = R.centrer ? { x: { fois: [-0.5, { plus: [nc, -1] }, dx] }, y: { fois: [-0.5, { plus: [nl, -1] }, dy] } } : null;
      return repeteAppels(lignes, ctx, version, { n: nc, t: { x: dx } }, centre);
    }
    case 'sommets': { // n copies aux sommets d'un polygone de rayon r ; sans « orienter », chaque copie garde son orientation
      const nb = v('nombre'), pasS = { div: [360, nb] }, d = v('decalage');
      const [ap] = repeteAppels(entree(), ctx, version, { n: nb, t: { r: pasS } }, d ? { r: d } : null);
      // posée à la distance r (et contre-tournée) dans la copie elle-même : le rang de copie #i n'est connu que là
      const pose = [{ x: v('rayon') }, ...(R.orienter ? [] : [{ r: { fois: [-1, { var: '#i' }, pasS] } }])];
      return [{ ...ap, t: [...pose, ...[].concat(ap.t ?? []).filter(t => Object.keys(t).length)] }];
    }
    case 'empiler':
      return arr.motifs.flatMap(l => appelsDe(G, l.de, ctx, version));
    case 'presence': { // un seul tirage pour tout le motif : s'il fait plusieurs appels, on le met dans une règle
      const si = { plus: [v('probabilite'), { fois: [-1, { hasard: [0, 1] }] }] };
      let aps = entree();
      if (aps.length !== 1) aps = [transmet({ regle: regleEnveloppe(aps, ctx, version) }, ctx)];
      return aps.map(ap => ({ ...ap, si: ap.si === undefined ? si : { min: [ap.si, si] } }));
    }
    default:
      throw new ErreurGraphe(id, `${BOITES[n.type].titre} ne dessine pas de motif`);
  }
}

// Répéter : une répétition sur l'appel d'entrée s'il est seul et sans répétition, sinon sur une règle qui le contient.
function repete(G, id, ctx, version, rep, avant) {
  return repeteAppels(appelsDe(G, arrivees(G, id).motif[0].de, ctx, version), ctx, version, rep, avant);
}
function repeteAppels(aps, ctx, version, rep, avant) {
  if (aps.length !== 1 || aps[0].repete || aps[0].avant || aps[0].si !== undefined) aps = [transmet({ regle: regleEnveloppe(aps, ctx, version) }, ctx)];
  const ap = { ...aps[0], repete: rep };
  return [avant ? { ...ap, avant } : ap];
}

// Dans un groupe qui a des entrées, les règles intérieures reçoivent ses paramètres (les variables d'une règle ne sont pas
// visibles dans les règles qu'elle appelle).
function transmet(ap, ctx) {
  if (!ctx.transmis?.length) return ap;
  return { ...ap, params: { ...ap.params, ...Object.fromEntries(ctx.transmis.map(n => [n, { var: n }])) } };
}

// Les entrées d'un groupe : ses boîtes « Entrée du groupe », dans l'ordre de leur position verticale.
export function parametresDuGroupe(n) {
  const N = n.reglages.graphe?.noeuds ?? {};
  return Object.values(N).filter(x => x.type === 'entreeGroupe').sort((a, b) => a.y - b.y)
    .map(x => ({ nom: x.reglages.nom, defaut: x.reglages.defaut }));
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
    case 'chemin': { // un chemin SVG, rempli ou tracé, et son relief (comme une tour : raison, couche, dérive)
      let operations;
      try { operations = cheminDepuisSVG(R.svg ?? ''); } catch (e) { throw new ErreurGraphe(id, e.message); }
      if (!operations.length) throw new ErreurGraphe(id, 'chemin vide');
      const rang = ctx.chemins.push(prepareChemin({ operations, mode: R.mode, epaisseur: R.epaisseur, jointure: R.jointure, extremite: R.extremite })) - 1;
      const forme = { forme: 'CHEMIN', chemin: rang, q: (R.epaisseur ?? 0.04) / 2, t: {} };
      ctx.regles[nom] = R.raison > 0 && R.raison < 1
        ? [{ appels: [forme, { regle: nom, t: sansZeros({ s: R.raison, z: R.z, h: R.h, sat: R.sat, b: R.b, a: R.a }) }] }]
        : [{ appels: [forme] }];
      break;
    }
    case 'recursion': { // avec un compteur, toutes les règles de son corps le transmettent (les Suites le lisent)
      const avant = ctx.transmis;
      if (aUnCompteur(G, id)) ctx.transmis = [...(avant ?? []), varCompteur(G, id)];
      ctx.regles[nom] = versionsDe(G, arrivees(G, id).corps[0].de, ctx);
      ctx.transmis = avant;
      break;
    }
    case 'hasard':
      ctx.regles[nom] = versionsDe(G, id, ctx);
      break;
    case 'medaillon': // une Figure placée dans un motif (par exemple répété en grille) : une version par couleur de la palette
      ctx.regles[nom] = versionsMedaillon(G, id, ctx);
      break;
    case 'groupe': { // ses règles intérieures voient ses entrées (et seulement les siennes)
      const sous = { ...R.graphe, prefixe: `${cle}/` }, avant = ctx.transmis;
      ctx.transmis = [...parametresDuGroupe(n).map(p => `p:${p.nom}`), ...(avant ?? []).filter(c => c.startsWith('n:'))];
      ctx.regles[nom] = versionsDe(sous, sous.sortie, ctx);
      ctx.transmis = avant;
      break;
    }
    case 'rosace': // boîte fournie : les rosaces de la figure de type rosace, derrière une règle (comme dans modele.js)
      ctx.regles[nom] = [{ appels: [{ regle: reglesRosaces({ rosaces: R.rosaces, tours: R.tours, fond: ctx.fond, principale: R.rosace, chemins: ctx.chemins }, `${nom}:`, ctx.regles) }] }];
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

// --- réorganisation ----------------------------------------------------------------------------------------------------------

// Hauteur estimée d'une boîte (comme noeuds.js la dessine repliée : les entrées et les réglages modifiés).
export function hauteurBoite(n) {
  const B = BOITES[n.type];
  const modifies = Object.entries(n.reglages).filter(([k, v]) =>
    (v === null || typeof v === 'number' || v?.choix || v?.hasard) && JSON.stringify(v) !== JSON.stringify(B.reglages[k])).length;
  return 30 + 24 * (Object.keys(B.entrees).length + modifies) + 22;
}

// Range les boîtes en colonnes : la sortie à droite, chaque boîte à gauche de celles qu'elle alimente (colonne = plus longue
// distance jusqu'à la sortie), et dans une colonne, chaque boîte à la hauteur moyenne de ses cibles, sans chevauchement.
// Les groupes sont rangés aussi.
export function range(G, { dx = 270, ecart = 24 } = {}) {
  const N = G.noeuds, ids = Object.keys(N);
  const cibles = {};
  for (const l of G.liens) (cibles[l.de] ??= []).push(l.vers);
  const couche = {};
  const profondeur = id => {
    if (couche[id] !== undefined) return couche[id];
    couche[id] = 0; // garde-fou contre une boucle
    const c = cibles[id] ?? [];
    return (couche[id] = c.length ? 1 + Math.max(...c.map(profondeur)) : 0);
  };
  ids.forEach(profondeur);
  const max = Math.max(0, ...Object.values(couche));
  for (let k = 0; k <= max; k++) {
    const colonne = ids.filter(id => couche[id] === k).map(id => {
      const c = (cibles[id] ?? []).filter(x => couche[x] < k);
      const voulu = c.length ? c.reduce((s, x) => s + N[x].y + hauteurBoite(N[x]) / 2, 0) / c.length - hauteurBoite(N[id]) / 2 : 0;
      return { id, voulu };
    }).sort((a, b) => a.voulu - b.voulu);
    let bas = -Infinity;
    for (const { id, voulu } of colonne) {
      const y = Math.max(voulu, bas + ecart);
      N[id].x = (max - k) * dx + 40;
      N[id].y = Math.round(y);
      bas = y + hauteurBoite(N[id]);
    }
  }
  const haut = Math.min(...ids.map(id => N[id].y));
  for (const id of ids) N[id].y += 60 - haut;
  for (const n of Object.values(N)) if (n.type === 'groupe' && n.reglages.graphe) range(n.reglages.graphe, { dx, ecart });
  return G;
}

// --- grouper, dégrouper ---------------------------------------------------------------------------------------------------

export function nouvelId(G) {
  let k = 0;
  while (`n${k}` in G.noeuds) k++;
  return `n${k}`;
}

// Met les boîtes `ids` dans un groupe ; renvoie l'identifiant du groupe. Les boîtes qui n'alimentent que la sélection y entrent
// aussi. Refusé (Error) si le groupe recevrait un lien de l'extérieur (un groupe n'a pas d'entrées), s'il a plusieurs sorties,
// ou s'il coupe une récursion de ses Suites.
export function grouperBoites(G, ids, nom = 'groupe') {
  const S = new Set(ids), titre = id => BOITES[G.noeuds[id].type].titre;
  if (!S.size) throw new Error('aucune boîte choisie');
  for (const id of S) {
    if (!['motif', 'nombre'].includes(BOITES[G.noeuds[id].type].sortie)) throw new Error(`${titre(id)} ne peut pas aller dans un groupe`);
  }
  for (let ajoute = true; ajoute;) { // les sources qui n'alimentent que la sélection
    ajoute = false;
    for (const l of G.liens) {
      if (S.has(l.vers) && !S.has(l.de) && G.liens.filter(x => x.de === l.de).every(x => S.has(x.vers))) { S.add(l.de); ajoute = true; }
    }
  }
  // un lien de motif venant de l'extérieur est refusé ; un lien de valeur devient une entrée du groupe
  const entrants = G.liens.filter(l => S.has(l.vers) && !S.has(l.de));
  const entrantMotif = entrants.find(l => BOITES[G.noeuds[l.de].type].sortie !== 'nombre');
  if (entrantMotif) throw new Error(`${titre(entrantMotif.vers)} (${entrantMotif.vers}) reçoit un motif de l'extérieur : un groupe n'a que des entrées de valeurs`);
  const sortants = G.liens.filter(l => S.has(l.de) && !S.has(l.vers));
  const origines = [...new Set(sortants.map(l => l.de))];
  if (origines.length > 1) throw new Error(`plusieurs boîtes du groupe alimentent l'extérieur (${origines.join(', ')}) : un groupe n'a qu'une sortie`);
  let sortie = origines[0];
  if (!sortie) {
    const finales = [...S].filter(id => !G.liens.some(l => l.de === id && S.has(l.vers)) && BOITES[G.noeuds[id].type].sortie === 'motif');
    if (finales.length !== 1) throw new Error('le groupe doit avoir une seule boîte finale de motif');
    sortie = finales[0];
  }
  if (BOITES[G.noeuds[sortie].type].sortie !== 'motif') throw new Error('la sortie d\'un groupe doit être un motif');
  for (const id of S) {
    const n = G.noeuds[id];
    if (VERS_RECURSION.has(n.type) && !S.has(n.reglages.recursion)) throw new Error(`${BOITES[n.type].titre} ${id} serait séparée de sa Récursion`);
    if (n.type === 'recursion') {
      for (const [k, m] of Object.entries(G.noeuds)) {
        if (VERS_RECURSION.has(m.type) && m.reglages.recursion === id && !S.has(k)) throw new Error(`la Récursion ${id} serait séparée de sa boîte ${k}`);
      }
    }
  }
  const membres = [...S].map(id => G.noeuds[id]);
  const x0 = Math.min(...membres.map(n => n.x)), y0 = Math.min(...membres.map(n => n.y));
  const noeuds = Object.fromEntries([...S].map(id => [id, { ...G.noeuds[id], x: G.noeuds[id].x - x0 + 40, y: G.noeuds[id].y - y0 + 60 }]));
  const gid = nouvelId(G);
  const sous = { noeuds, liens: G.liens.filter(l => S.has(l.de) && S.has(l.vers)), sortie };
  // une Entrée du groupe par source extérieure de valeur (nommée d'après le premier réglage qu'elle alimente)
  const entreeDe = {}, liensParam = [];
  for (const l of entrants) {
    if (!entreeDe[l.de]) {
      let base = l.entree.replace(/^reglage:|^param:/, ''), nomE = base, k = 2;
      while (Object.values(entreeDe).some(e => e.nom === nomE)) nomE = `${base}${k++}`;
      const eid = nouvelId(sous);
      const cible = noeuds[l.vers];
      sous.noeuds[eid] = { type: 'entreeGroupe', x: cible.x - 250, y: cible.y, reglages: { nom: nomE, defaut: 1 } };
      entreeDe[l.de] = { id: eid, nom: nomE };
      liensParam.push({ de: l.de, vers: gid, entree: `param:${nomE}`, rang: 0 });
    }
    sous.liens.push({ ...l, de: entreeDe[l.de].id });
  }
  G.noeuds[gid] = {
    type: 'groupe', x: Math.round(G.noeuds[sortie].x), y: Math.round(G.noeuds[sortie].y), reglages: { nom, graphe: sous, parametres: {} },
  };
  for (const id of S) delete G.noeuds[id];
  G.liens = G.liens.filter(l => !S.has(l.de) && !S.has(l.vers)).concat(sortants.map(l => ({ ...l, de: gid })), liensParam);
  return gid;
}

// Remet les boîtes d'un groupe dans le graphe (identifiants renouvelés) ; renvoie leurs identifiants.
export function degrouperBoite(G, gid) {
  const groupe = G.noeuds[gid], g = groupe.reglages.graphe, nouveaux = {};
  // chaque Entrée du groupe : la source extérieure reliée à cette entrée, sinon une boîte Nombre avec sa valeur
  const remplace = {};
  for (const [id, n] of Object.entries(g.noeuds)) {
    if (n.type !== 'entreeGroupe') continue;
    const l = G.liens.find(x => x.vers === gid && x.entree === `param:${n.reglages.nom}`);
    if (l) { remplace[id] = l.de; continue; }
    const k = nouvelId(G);
    G.noeuds[k] = { type: 'nombre', x: groupe.x - 600, y: groupe.y + n.y,
      reglages: { valeur: groupe.reglages.parametres?.[n.reglages.nom] ?? n.reglages.defaut, fige: false } };
    remplace[id] = k;
  }
  for (const id of Object.keys(g.noeuds)) {
    if (remplace[id]) continue;
    const k = nouvelId(G);
    nouveaux[id] = k;
    G.noeuds[k] = structuredClone(g.noeuds[id]); // réserve l'identifiant tout de suite
  }
  Object.assign(nouveaux, Object.fromEntries(Object.entries(remplace)));
  const x0 = Math.min(...Object.values(g.noeuds).map(n => n.x)), y0 = Math.min(...Object.values(g.noeuds).map(n => n.y));
  for (const [id, k] of Object.entries(nouveaux)) {
    if (remplace[id]) continue;
    const n = G.noeuds[k];
    n.x = groupe.x + n.x - x0 - 300; n.y = groupe.y + n.y - y0;
    if (VERS_RECURSION.has(n.type)) n.reglages.recursion = nouveaux[n.reglages.recursion] ?? n.reglages.recursion;
    void id;
  }
  const sortie = nouveaux[g.sortie];
  delete G.noeuds[gid];
  G.liens = G.liens.map(l => (l.de === gid ? { ...l, de: sortie } : l)).filter(l => l.vers !== gid)
    .concat(g.liens.map(l => ({ ...l, de: nouveaux[l.de], vers: nouveaux[l.vers] })));
  return Object.entries(nouveaux).filter(([id]) => !remplace[id]).map(([, k]) => k);
}
