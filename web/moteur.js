// Moteur de Rosace : développe une grammaire (règles à versions pondérées, à la manière de CFDG) en une liste de « tours ».
//
// Une tour est une primitive redessinée n fois, chaque fois transformée par une similitude T (échelle s, rotation θ autour de
// l'origine), avec un z et une couleur qui dérivent : c'est le motif `tower { TRIANGLE {} tower {z 1 s .99 b .03} }` des
// œuvres CFDG. Le moteur la reconnaît et ne la déroule pas : c'est le processeur graphique qui dessine ses n étages.
// Une primitive isolée est une tour à un seul étage.
//
// Le hasard est positionnel : chaque appel de règle reçoit une graine tirée de celle de son parent et de son rang. La structure
// de l'image ne dépend donc ni de la résolution (le seuil d'arrêt), ni de l'ordre de développement.
//
// Format de la grammaire (produite par modele.js à partir de ce que l'interface édite) :
//   depart : nom de la règle de départ
//   fond   : ajustement du fond depuis le blanc { h, sat, b }
//   marge  : marge autour de la boîte englobante, en unités ; cadre : [x0, y0, x1, y1] impose le cadrage
//   regles : { nom: [version, ...] }, une version = { poids (1 par défaut), vars, appels: [appel, ...] }
//   appel  : { regle: "nom" } ou { forme: "TRIANGLE" | "CIRCLE" | "SQUARE" },
//            t : ajustements { x, y, z, r, s (ou [sx, sy]), f, skew, h, sat, b, a }, dans l'ordre canonique de CFDG
//                (translation, rotation, échelle) quel que soit l'ordre d'écriture,
//            repete : { n, t, memeGraine } : n copies, la i-ème avec l'ajustement t appliqué i fois (« 4*{y 1.2} » ou
//                     « loop 4 [y 1.2] ») ; memeGraine : toutes les copies ont la même graine, donc les mêmes tirages
//                     (des copies identiques : les six bras d'un flocon),
//            params : { nom: valeur } transmis à la règle appelée, qui les lit comme des variables (CFDG 3 : shape f(x)) ;
//                     pour une tour d'anneau ou d'arc, params q et alpha donnent la forme (voir FORMES),
//            si : valeur ; l'appel n'a lieu que si elle est > 0,
//            avant : ajustement (ou liste) appliqué avant la répétition (un motif répété, puis transformé en bloc),
//            dans une répétition, la variable « #i » vaut le rang de la copie (0, 1, 2…),
//            t peut aussi être une liste d'ajustements, appliqués l'un après l'autre (CFDG : [[ ]]),
//            regle peut être { choix: [noms] } (une règle au hasard)
//   valeurs : nombre, { choix: [...] }, { hasard: [min, max] }, { var: "nom" }, { plus: [...] }, { fois: [...] },
//             { div: [a, b] }, { min: [...] }, { max: [...] }, { arrondi: v }, { mod: [a, b] }, { sin | cos: degrés },
//             { acos: x } (en degrés), { indice: [v0, v1, …], i: valeur } (l'élément de rang i)
//   couleurs absolues (pour peindre de la couleur du fond, par exemple) : hx, satx, bx, ax dans t

// Les formes, toutes dans le carré unité centré sur l'origine. Pétale (deux arcs, pointu aux deux bouts), goutte (pointue vers
// -x, ronde vers +x), losange, éventail (étroit vers -x), lance (base à -x, pointe à +x) : gabarits de rendu_gl.js.
// Anneau : rayon extérieur 0,5, intérieur 0,5 q ; arc : portion d'anneau de -alpha à +alpha (radians) autour de l'axe x.
// Pour ces deux-là, une tour amincit l'anneau vers sa ligne médiane au lieu de le rétrécir (relief).
// Chemin : une forme libre (chemins.js), désignée par son rang dans gram.chemins ; remplie, elle se resserre vers son centre de
// gravité ; tracée, elle s'amincit vers sa ligne médiane (q : demi-épaisseur).
export const FORMES = { TRIANGLE: 0, CIRCLE: 1, SQUARE: 2, PETALE: 3, GOUTTE: 4, LOSANGE: 5, EVENTAIL: 6, LANCE: 7, ANNEAU: 8, ARC: 9, CHEMIN: 10 };
export const ANNULAIRES = new Set([FORMES.ANNEAU, FORMES.ARC]);

// Nombre de flottants par tour dans le tableau de sortie (8 texels RGBA, lus par rendu_gl.js).
export const TAILLE_TOUR = 32;
// Disposition :
//  0- 5  M : matrice affine de l'appel (a b c d e f : x' = a x + c y + e, y' = b x + d y + f)
//  6-11  P : matrice propre de la primitive dans la règle de la tour
// 12-15  s, θ (radians), z0, dz
// 16-19  couleur de départ h (degrés), sat, b, alpha
// 20-23  dérive de couleur par étage dh, dsat, db, dalpha
// 24-27  n (étages), forme, taille de départ (unités), q (anneau, arc)
// 28-31  alpha (arc) ou 1 si chemin tracé, rang du chemin, centre de gravité du chemin (x, y)

export const ETAGES_MAX = 4095;

// ---------------------------------------------------------------------------------------------------------------------------
// Hachage et hasard

function fmix(h) {
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}
export function combine(a, b) {
  return fmix((Math.imul(a ^ 0x27d4eb2f, 0x165667b1) + Math.imul(b + 1, 0x9e3779b9)) | 0);
}
export function graineDeTexte(texte) {
  let h = 0x811c9dc5;
  for (const c of String(texte)) h = Math.imul(h ^ c.codePointAt(0), 0x01000193);
  return fmix(h);
}
// Tirages successifs d'un nœud : u(0), u(1)… dans [0, 1).
function tireur(graine) {
  let j = 0;
  return () => combine(graine, 0x40000000 + j++) / 4294967296;
}

// ---------------------------------------------------------------------------------------------------------------------------
// Valeurs : nombre, ou { choix: [...] } (un au hasard), { hasard: [min, max] }, { var: "nom" }, { plus: [v, ...] }, { fois: [v, ...] }

function evalue(v, tire, vars) {
  if (typeof v === 'number' || typeof v === 'string') return v;
  if (Array.isArray(v)) return v.map(x => evalue(x, tire, vars));
  if (v.choix) return evalue(v.choix[Math.floor(tire() * v.choix.length)], tire, vars);
  if (v.hasard) { const [a, b] = v.hasard; return a + (b - a) * tire(); }
  if (v.var !== undefined) {
    if (!(v.var in vars)) throw new Error(`variable inconnue : ${v.var}`);
    return vars[v.var];
  }
  if (v.plus) return v.plus.reduce((s, x) => s + evalue(x, tire, vars), 0);
  if (v.fois) return v.fois.reduce((s, x) => s * evalue(x, tire, vars), 1);
  if (v.div) { const [a, b] = v.div.map(x => evalue(x, tire, vars)); return b ? a / b : 0; }
  if (v.min) return Math.min(...v.min.map(x => evalue(x, tire, vars)));
  if (v.max) return Math.max(...v.max.map(x => evalue(x, tire, vars)));
  if (v.arrondi !== undefined) return Math.round(evalue(v.arrondi, tire, vars));
  if (v.indice) { // l'élément de rang i (modulo la longueur) : { indice: [v0, v1, …], i: valeur }
    const L = v.indice, i = Math.round(evalue(v.i, tire, vars));
    return evalue(L[((i % L.length) + L.length) % L.length], tire, vars);
  }
  if (v.sin !== undefined) return Math.sin(evalue(v.sin, tire, vars) * RAD);
  if (v.cos !== undefined) return Math.cos(evalue(v.cos, tire, vars) * RAD);
  if (v.acos !== undefined) return Math.acos(Math.max(-1, Math.min(1, evalue(v.acos, tire, vars)))) / RAD;
  if (v.mod) { const [a, b] = v.mod.map(x => evalue(x, tire, vars)); return b ? ((a % b) + b) % b : 0; }
  throw new Error(`valeur incomprise : ${JSON.stringify(v)}`);
}
const estConstante = v => typeof v === 'number' || (Array.isArray(v) && v.every(x => typeof x === 'number'));

// ---------------------------------------------------------------------------------------------------------------------------
// Matrices affines [a, b, c, d, e, f]

const IDENTITE = [1, 0, 0, 1, 0, 0];
function compose(m, n) { // m ∘ n
  return [
    m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}
const RAD = Math.PI / 180;

// Ajustements d'un appel, dans l'ordre canonique de CFDG (accolades en CFDG 2, crochets simples en CFDG 3) :
// translation, rotation, échelle, cisaillement, miroir. Renvoie { m, z, h, sat, b, a }.
function ajustement(t) {
  let m = IDENTITE;
  if (t.x || t.y) m = compose(m, [1, 0, 0, 1, t.x || 0, t.y || 0]);
  if (t.r) { const c = Math.cos(t.r * RAD), s = Math.sin(t.r * RAD); m = compose(m, [c, s, -s, c, 0, 0]); }
  if (t.s !== undefined) {
    const [sx, sy] = Array.isArray(t.s) ? t.s : [t.s, t.s];
    m = compose(m, [sx, 0, 0, sy, 0, 0]);
  }
  if (t.skew) {
    const [kx, ky] = t.skew;
    m = compose(m, [1, Math.tan(ky * RAD), Math.tan(kx * RAD), 1, 0, 0]);
  }
  if (t.f !== undefined) { // miroir par rapport à la droite d'angle f
    const c = Math.cos(2 * t.f * RAD), s = Math.sin(2 * t.f * RAD);
    m = compose(m, [c, s, s, -c, 0, 0]);
  }
  return { m, z: t.z || 0, h: t.h || 0, sat: t.sat || 0, b: t.b || 0, a: t.a || 0, hx: t.hx, satx: t.satx, bx: t.bx, ax: t.ax };
}

// Ajustement relatif de CFDG : vers 1 si d > 0, vers 0 si d < 0, d'une fraction |d| de la distance restante.
export const ajuste = (v, d) => (d > 0 ? v + d * (1 - v) : v + d * v);
function ajusteCouleur(c, aj) {
  return {
    h: aj.hx ?? (((c.h + aj.h) % 360) + 360) % 360,
    sat: aj.satx ?? ajuste(c.sat, aj.sat), b: aj.bx ?? ajuste(c.b, aj.b), a: aj.ax ?? ajuste(c.a, aj.a),
  };
}
// Couleur de départ de CFDG : noir opaque. Fond par défaut : blanc.
export const NOIR = { h: 0, sat: 0, b: 0, a: 1 };
export function couleurDeFond(fond = {}) {
  return ajusteCouleur({ h: 0, sat: 0, b: 1, a: 1 }, { h: fond.h || 0, sat: fond.sat || 0, b: fond.b || 0, a: fond.a || 0 });
}

function evalueT(t, tire, vars) {
  const r = {};
  for (const k in t) r[k] = evalue(t[k], tire, vars);
  return r;
}

// ---------------------------------------------------------------------------------------------------------------------------
// Analyse : quelles règles sont des tours ?

const CLES_PAS = new Set(['s', 'r', 'z', 'h', 'sat', 'b', 'a']);
const CLES_PRIM = new Set(['x', 'y', 'r', 's', 'skew', 'f', 'z']);

export function analyse(gram) {
  const tours = {};
  for (const [nom, versions] of Object.entries(gram.regles)) {
    if (versions.length !== 1) continue;
    const v = versions[0];
    if (v.vars || v.appels.length !== 2) continue;
    const prim = v.appels.find(a => a.forme), soi = v.appels.find(a => a.regle === nom);
    if (!prim || !soi || prim.repete || soi.repete || prim.si !== undefined || soi.si !== undefined) continue;
    if (Array.isArray(prim.t) || Array.isArray(soi.t) || typeof soi.regle !== 'string') continue;
    const tp = prim.t || {}, ts = soi.t || {};
    if (!Object.keys(ts).every(k => CLES_PAS.has(k) && estConstante(ts[k]) && !Array.isArray(ts[k]))) continue;
    if (!Object.keys(tp).every(k => CLES_PRIM.has(k) && estConstante(tp[k]))) continue;
    const s = ts.s === undefined ? 1 : ts.s;
    if (!(s > 0 && s < 1)) continue;
    tours[nom] = {
      forme: FORMES[prim.forme], P: ajustement(tp).m, zP: tp.z || 0,
      s, theta: (ts.r || 0) * RAD, dz: ts.z || 0,
      dh: ts.h || 0, dsat: ts.sat || 0, db: ts.b || 0, da: ts.a || 0,
      q: typeof prim.q === 'number' ? prim.q : 0.8, alpha: typeof prim.alpha === 'number' ? prim.alpha : Math.PI,
      chemin: typeof prim.chemin === 'number' ? prim.chemin : -1,
    };
  }
  return tours;
}

// ---------------------------------------------------------------------------------------------------------------------------
// Développement

const taille = m => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
function inverse(m) {
  const d = m[0] * m[3] - m[1] * m[2];
  return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d];
}
const egalCouleur = (a, b) => a.h === b.h && a.sat === b.sat && a.b === b.b && a.a === b.a;
// Des copies identiques : même couleur, même couche, mêmes paramètres, même taille (la matrice ne diffère que par un déplacement,
// une rotation ou un miroir).
function copiesIdentiques(k) {
  const d0 = Math.abs(k[0].M[0] * k[0].M[3] - k[0].M[1] * k[0].M[2]), p0 = JSON.stringify(k[0].p);
  return k.every(x => egalCouleur(x.c, k[0].c) && x.z === k[0].z && JSON.stringify(x.p) === p0
    && Math.abs(Math.abs(x.M[0] * x.M[3] - x.M[1] * x.M[2]) - d0) <= 1e-9 * Math.max(1e-300, d0));
}

class Sortie {
  constructor() { this.buf = new Float32Array(TAILLE_TOUR * 4096); this.n = 0; this.nPrims = 0; this.nDev = 0; this.mult = 1; }
  ajoute(M, P, s, theta, z0, dz, c, dh, dsat, db, da, n, forme, q = 0, alpha = 0, chemin = null) {
    if (this.n * TAILLE_TOUR >= this.buf.length) {
      const b = new Float32Array(this.buf.length * 2); b.set(this.buf); this.buf = b;
    }
    const o = this.n * TAILLE_TOUR, b = this.buf;
    b.set(M, o); b.set(P, o + 6);
    b[o + 12] = s; b[o + 13] = theta; b[o + 14] = z0; b[o + 15] = dz;
    b[o + 16] = c.h; b[o + 17] = c.sat; b[o + 18] = c.b; b[o + 19] = c.a;
    b[o + 20] = dh; b[o + 21] = dsat; b[o + 22] = db; b[o + 23] = da;
    b[o + 24] = n; b[o + 25] = forme; b[o + 26] = taille(compose(M, P)); b[o + 27] = q;
    b[o + 28] = alpha; b[o + 29] = 0; b[o + 30] = 0; b[o + 31] = 0;
    if (chemin) { // forme libre : demi-épaisseur, tracé ou rempli, rang, centre de gravité
      b[o + 27] = chemin.demi; b[o + 28] = chemin.trait ? 1 : 0; b[o + 29] = chemin.rang; b[o + 30] = chemin.centre[0]; b[o + 31] = chemin.centre[1];
    }
    this.n++; this.nPrims += n * this.mult; this.nDev += n; // formes dessinées (copies comprises), formes développées
  }
}

// Développe la grammaire. seuil : taille minimale (en unités du dessin) d'un appel de règle, en dessous de laquelle on ne le
// développe pas (CFDG : 0,3 pixel). Renvoie { tours (Float32Array), nTours, nPrims, boite, zmin, zmax, coupe (false, ou
// 'formes' | 'regles' : le plafond atteint), charge }.
// Copies identiques : quand une répétition à même graine ne fait que déplacer, tourner ou refléter (sans changer la taille, la
// couleur, la couche ni les paramètres), seule la première copie est développée ; les autres sont des matrices C_i = M_i·M₀⁻¹
// appliquées à toute sa descendance (r.groupes), que le rendu dessine copie par copie. Avec copies: false, tout est déroulé
// (nécessaire pour trier les transparences).
// progres(n) : appelée de temps en temps avec le travail fait n (règles développées + tours produites), le même compte que
// `travail` dans le résultat.
export function developpe(gram, { graine = 0, seuil, maxPrims = 3e7, maxNoeuds = 2e6, tours = analyse(gram), copies = true, progres = null } = {}) {
  const sortie = new Sortie();
  // les chemins de la grammaire : { boite, centre, demi, trait } (préparés par prepareChemin, chemins.js)
  const cheminDe = k => {
    const c = gram.chemins?.[k];
    if (!c) throw new Error(`chemin inconnu : ${k}`);
    return { ...c, rang: k };
  };
  const pile = [{ regle: gram.depart, M: IDENTITE, c: NOIR, z: 0, g: graine >>> 0, p: null }];
  let coupe = false, noeuds = 0;
  const logSeuil = Math.log(seuil);

  const groupes = [], ouverts = []; // groupes de copies : { parent, debut, fin, matrices (copies 1..n-1), n }
  while (pile.length) {
    const nd = pile.pop();
    if (nd.fermeGroupe !== undefined) { // toute la descendance de la première copie est développée
      const gr = groupes[nd.fermeGroupe];
      gr.fin = sortie.n;
      ouverts.pop();
      sortie.mult /= gr.n;
      continue;
    }
    if (nd.ouvreGroupe !== undefined) {
      groupes[nd.ouvreGroupe].debut = sortie.n;
      ouverts.push(nd.ouvreGroupe);
      sortie.mult *= groupes[nd.ouvreGroupe].n;
    }
    const tour = tours[nd.regle];
    if (tour) { // la tour entière en un enregistrement
      const q = nd.p?.q ?? tour.q, alpha = nd.p?.alpha ?? tour.alpha;
      const ch = tour.forme === FORMES.CHEMIN ? cheminDe(tour.chemin) : null;
      // un anneau, un chemin tracé s'amincissent : c'est leur largeur (et non leur taille) qui fixe le nombre d'étages
      const t0 = taille(nd.M) * (ANNULAIRES.has(tour.forme) ? Math.max(1e-6, 1 - q) : ch?.trait ? Math.max(1e-6, 2 * ch.demi) : 1); // CFDG : taille de l'appel
      let n = Math.floor((logSeuil - Math.log(t0)) / Math.log(tour.s)) + 1;
      n = Math.max(1, Math.min(n, ETAGES_MAX));
      sortie.ajoute(nd.M, tour.P, tour.s, tour.theta, nd.z + tour.zP, tour.dz, nd.c,
        tour.dh, tour.dsat, tour.db, tour.da, n, tour.forme, q, alpha, ch);
      if (sortie.nDev > maxPrims) { coupe = 'formes'; break; } // le plafond porte sur ce que le moteur développe
      continue;
    }
    const versions = gram.regles[nd.regle];
    if (!versions) throw new Error(`règle inconnue : ${nd.regle}`);
    if (!versions.length) continue;
    if (++noeuds > maxNoeuds) { coupe = 'regles'; break; } // garde-fou : récursion qui ne rétrécit pas
    if (progres && (noeuds & 4095) === 0) progres(noeuds + sortie.n);
    const tire = tireur(nd.g);
    let v = versions[0];
    if (versions.length > 1) {
      const total = versions.reduce((s, x) => s + (x.poids ?? 1), 0);
      let u = tire() * total;
      for (v of versions) { u -= v.poids ?? 1; if (u < 0) break; }
    }
    const vars = { ...nd.p };
    if (v.vars) for (const k in v.vars) vars[k] = evalue(v.vars[k], tire, vars);

    const enfants = [];
    let rang = 0;
    for (const ap of v.appels) {
      if (ap.si !== undefined && !(evalue(ap.si, tire, vars) > 0)) continue;
      let M0 = nd.M, c0 = nd.c, z0 = nd.z;
      if (ap.avant) {
        for (const t of Array.isArray(ap.avant) ? ap.avant : [ap.avant]) {
          const aj = ajustement(evalueT(t, tire, vars));
          M0 = compose(M0, aj.m); c0 = ajusteCouleur(c0, aj); z0 += aj.z;
        }
      }
      const n = ap.repete ? Math.max(0, Math.round(evalue(ap.repete.n, tire, vars))) : 1;
      let Mr = IDENTITE, zr = 0, cRep = null;
      if (ap.repete) cRep = ajustement(evalueT(ap.repete.t || {}, tire, vars));
      let cBase = c0;
      const rangCommun = ap.repete?.memeGraine ? rang++ : -1;
      const enfantsAvant = enfants.length, toursAvant = sortie.n;
      const copiesCalculees = []; // pour reconnaître des copies identiques
      for (let i = 0; i < n; i++) {
        // réévalués à chaque tour de boucle, comme CFDG ; une liste d'ajustements s'applique dans l'ordre
        if (ap.repete) vars['#i'] = i;
        const ajs = (Array.isArray(ap.t) ? ap.t : [ap.t || {}]).map(t => ajustement(evalueT(t, tire, vars)));
        let M = compose(M0, Mr), c = cBase, z = z0 + zr;
        for (const aj of ajs) { M = compose(M, aj.m); c = ajusteCouleur(c, aj); z += aj.z; }
        const g = combine(nd.g, rangCommun >= 0 ? rangCommun : rang++);
        if (ap.forme) {
          const f = FORMES[ap.forme];
          const ch = f === FORMES.CHEMIN ? cheminDe(evalue(ap.chemin, tire, vars)) : null;
          const q = ap.q === undefined ? 0.8 : evalue(ap.q, tire, vars), alpha = ap.alpha === undefined ? Math.PI : evalue(ap.alpha, tire, vars);
          copiesCalculees.push({ M, c, z, p: [f, q, alpha, ch?.rang ?? -1] });
          sortie.ajoute(M, IDENTITE, 1, 0, z, 0, c, 0, 0, 0, 0, 1, f, q, alpha, ch);
        } else if (taille(M) >= seuil) {
          const regle = typeof ap.regle === 'string' ? ap.regle : evalue(ap.regle, tire, vars);
          const p = ap.params ? evalueT(ap.params, tire, vars) : null;
          copiesCalculees.push({ M, c, z, p: [regle, p] });
          enfants.push({ regle, M, c, z, g, p });
        }
        if (cRep) { Mr = compose(Mr, cRep.m); cBase = ajusteCouleur(cBase, cRep); zr += cRep.z; }
      }
      // des copies identiques (même graine, ne différant que par un déplacement de même taille) : une seule est développée
      if (copies && rangCommun >= 0 && copiesCalculees.length === n && n > 1 && copiesIdentiques(copiesCalculees)) {
        const M0i = inverse(copiesCalculees[0].M);
        const gid = groupes.length;
        groupes.push({ parent: ouverts.at(-1) ?? -1, n, matrices: copiesCalculees.slice(1).map(k => compose(k.M, M0i)), debut: 0, fin: 0 });
        if (ap.forme) { // une forme : on garde la première (les n formes dessinées sont déjà comptées)
          sortie.n = toursAvant + 1;
          Object.assign(groupes[gid], { debut: toursAvant, fin: toursAvant + 1 });
        } else { // une règle : la première copie ouvre le groupe, une marque le ferme après toute sa descendance
          const premier = enfants[enfantsAvant];
          enfants.length = enfantsAvant;
          enfants.push({ ...premier, ouvreGroupe: gid }, { fermeGroupe: gid });
        }
      }
    }
    for (let i = enfants.length - 1; i >= 0; i--) pile.push(enfants[i]); // ordre de création : en profondeur, dans l'ordre écrit
  }
  for (const gid of ouverts) groupes[gid].fin = sortie.n; // développement coupé : les groupes encore ouverts se referment là
  // les listes complètes des copies de chaque groupe : celles de son parent × les siennes (identité comprise)
  const completes = [];
  groupes.forEach((gr, i) => {
    const propres = [IDENTITE, ...gr.matrices], parent = gr.parent >= 0 ? completes[gr.parent] : [IDENTITE];
    completes[i] = parent.flatMap(Cp => propres.map(C => compose(Cp, C)));
  });
  const groupeDe = new Int32Array(sortie.n).fill(-1);
  groupes.forEach((gr, i) => { for (let t = gr.debut; t < gr.fin; t++) groupeDe[t] = i; }); // les groupes intérieurs, créés après, l'emportent

  // boîte englobante (étage 0 de chaque tour : les étages suivants sont emboîtés dedans) et étendue des z
  const b = sortie.buf, boite = [Infinity, Infinity, -Infinity, -Infinity];
  let zmin = Infinity, zmax = -Infinity;
  const SOMMETS = {
    [FORMES.TRIANGLE]: [[0, 1 / Math.sqrt(3)], [-0.5, -0.5 / Math.sqrt(3)], [0.5, -0.5 / Math.sqrt(3)]],
    [FORMES.SQUARE]: [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]],
  };
  // la boîte de la première copie de chaque groupe (ses propres tours) : le rendu saute les copies hors de la vue
  const boitesGroupes = groupes.map(() => [Infinity, Infinity, -Infinity, -Infinity]);
  for (let i = 0; i < sortie.n; i++) {
    const o = i * TAILLE_TOUR;
    const m0 = compose(Array.from(b.subarray(o, o + 6)), Array.from(b.subarray(o + 6, o + 12)));
    const bg = groupeDe[i] >= 0 ? boitesGroupes[groupeDe[i]] : null;
    for (const C of groupeDe[i] >= 0 ? completes[groupeDe[i]] : [IDENTITE]) {
    const avant = [...boite];
    if (bg) boite.splice(0, 4, Infinity, Infinity, -Infinity, -Infinity);
    const m = compose(C, m0);
    const forme = b[o + 25];
    if (forme === FORMES.CHEMIN) { // la boîte du chemin (élargie de la demi-épaisseur s'il est tracé)
      const c = gram.chemins[b[o + 29]], e = c.trait ? c.demi : 0, [x0, y0, x1, y1] = c.boite;
      for (const [x, y] of [[x0 - e, y0 - e], [x1 + e, y0 - e], [x1 + e, y1 + e], [x0 - e, y1 + e]]) {
        const X = m[0] * x + m[2] * y + m[4], Y = m[1] * x + m[3] * y + m[5];
        boite[0] = Math.min(boite[0], X); boite[2] = Math.max(boite[2], X);
        boite[1] = Math.min(boite[1], Y); boite[3] = Math.max(boite[3], Y);
      }
    } else if (forme === FORMES.CIRCLE || ANNULAIRES.has(forme)) {
      const rx = 0.5 * Math.hypot(m[0], m[2]), ry = 0.5 * Math.hypot(m[1], m[3]);
      boite[0] = Math.min(boite[0], m[4] - rx); boite[2] = Math.max(boite[2], m[4] + rx);
      boite[1] = Math.min(boite[1], m[5] - ry); boite[3] = Math.max(boite[3], m[5] + ry);
    } else {
      for (const [x, y] of SOMMETS[forme] ?? SOMMETS[FORMES.SQUARE]) { // autres gabarits : leur carré englobant
        const X = m[0] * x + m[2] * y + m[4], Y = m[1] * x + m[3] * y + m[5];
        boite[0] = Math.min(boite[0], X); boite[2] = Math.max(boite[2], X);
        boite[1] = Math.min(boite[1], Y); boite[3] = Math.max(boite[3], Y);
      }
    }
    if (bg) { // la boîte de cette copie : pour la première (C = identité), c'est celle du groupe ; puis on réunit
      if (C === IDENTITE || completes[groupeDe[i]][0] === C) for (let k = 0; k < 2; k++) { bg[k] = Math.min(bg[k], boite[k]); bg[k + 2] = Math.max(bg[k + 2], boite[k + 2]); }
      for (let k = 0; k < 2; k++) { boite[k] = Math.min(boite[k], avant[k]); boite[k + 2] = Math.max(boite[k + 2], avant[k + 2]); }
    }
    }
    const z0 = b[o + 14], z1 = z0 + (b[o + 24] - 1) * b[o + 15];
    zmin = Math.min(zmin, z0, z1); zmax = Math.max(zmax, z0, z1);
  }
  // charge : la part du plafond utilisée (formes développées ou règles), pour régler le seuil d'un tableau trop riche
  const charge = Math.max(sortie.nDev / maxPrims, noeuds / maxNoeuds);
  return { tours: sortie.buf.subarray(0, sortie.n * TAILLE_TOUR), nTours: sortie.n, nPrims: sortie.nPrims, boite, zmin, zmax, coupe, charge,
    travail: noeuds + sortie.n,
    chemins: gram.chemins ?? [], groupes, copies: completes, groupeDe, boitesGroupes };
}

// Toutes les tours, copies comprises : la tour (Float32Array) avec sa matrice M remplacée par C·M (pour les essais).
export function deroule(r) {
  const res = [];
  for (let t = 0; t < r.nTours; t++) {
    const tour = r.tours.slice(t * TAILLE_TOUR, (t + 1) * TAILLE_TOUR), M = Array.from(tour.subarray(0, 6));
    for (const C of r.groupeDe?.[t] >= 0 ? r.copies[r.groupeDe[t]] : [IDENTITE]) {
      const u = tour.slice();
      u.set(compose(C, M), 0);
      res.push(u);
    }
  }
  return res;
}

export function aDesTransparences(r) {
  for (let t = 0; t < r.nTours; t++) {
    const o = t * TAILLE_TOUR, a = r.tours[o + 19], da = r.tours[o + 23];
    if (!(a <= 0 && da <= 0) && (a < 1 || da !== 0)) return true;
  }
  return false;
}

// Développe pour une image de largeur × hauteur pixels : une première passe grossière donne le cadrage (pixels par unité),
// la seconde applique le seuil de CFDG (0,3 pixel). Renvoie le résultat de developpe(), la vue { cx, cy, ppu } et `detail` :
// 1, ou le facteur par lequel le seuil a été multiplié pour tenir sous le plafond.
// Deux sondes rapides, moins détaillées (seuil × 8 et × 4), mesurent comment le travail et la charge croissent quand le seuil
// baisse (à peu près une puissance). D'où :
// - le travail attendu, pour l'avancement : progres({ etape, f }) avec f dans [0, 1] (ou null si inconnu) ;
// - l'image toujours complète : un tableau trop riche pour le plafond n'est pas coupé (le développement en profondeur ferait
//   disparaître des pans entiers) ; on relève d'emblée le seuil, ce qui ôte un peu de détail fin partout.
// toutDerouler : tout dérouler, sans copies identiques (le rendu comme Context Free dessine tout dans l'ordre des z).
export function developpePourImage(gram, { graine = 0, largeur, hauteur, seuilPx = 0.3, maxPrims = 3e7, toutDerouler = false,
  progres = null } = {}) {
  const tours = analyse(gram);
  const marge = gram.recadre ? 0 : gram.marge || 0;
  let boite;
  if (gram.cadre) {
    boite = gram.cadre;
  } else {
    progres?.({ etape: 'cadrage', f: null });
    const grossier = developpe(gram, { graine, seuil: 0.02, tours, maxPrims });
    boite = grossier.boite;
  }
  if (!(boite[2] > boite[0])) boite = [-1, -1, 1, 1]; // rien à dessiner
  if (gram.recadre) { // recadrer : une largeur imposée (la hauteur suit le format), centrée sur le dessin
    const [cx, cy] = gram.centre ?? [(boite[0] + boite[2]) / 2, (boite[1] + boite[3]) / 2]; // le centre du tableau, s'il est donné
    const w = gram.recadre / 2, h = (gram.recadre * hauteur) / largeur / 2;
    boite = [cx - w, cy - h, cx + w, cy + h];
  }
  const L = boite[2] - boite[0] + 2 * marge, H = boite[3] - boite[1] + 2 * marge;
  const ppu = Math.min(largeur / L, hauteur / H);
  let prevu = null, etape = 'calcul';
  const suivi = progres && (n => progres({ etape, f: prevu ? Math.min(0.99, n / prevu) : null }));
  const essai = (f, copies = !toutDerouler, avecSuivi = false) =>
    developpe(gram, { graine, seuil: (seuilPx * f) / ppu, tours, maxPrims, copies, progres: avecSuivi ? suivi : null });
  // les sondes ; si la plus grossière bute déjà sur le nombre de règles : une récursion qui ne rétrécit pas
  progres?.({ etape: 'estimation', f: null });
  const b = essai(8), a = b.coupe === 'regles' ? b : essai(4);
  let detail = 1;
  if (!a.coupe && !b.coupe && b.travail > 0) {
    const eC = Math.max(0.5, a.charge > b.charge && b.charge > 0 ? Math.log2(a.charge / b.charge) : 2);
    if (a.charge * 4 ** eC > 0.9) detail = Math.min(4, Math.max(1.1, 4 * (a.charge / 0.8) ** (1 / eC))); // viser 80 % du plafond
    const eT = Math.max(0.5, a.travail > b.travail ? Math.log2(a.travail / b.travail) : 2);
    prevu = a.travail * (4 / detail) ** eT;
  }
  let r = essai(detail, undefined, true);
  if (r.coupe && a.coupe !== 'regles') { // l'estimation était trop optimiste : on relève encore le seuil
    etape = 'calcul (détail réduit)';
    for (let i = 0; r.coupe && i < 4 && detail < 16; i++) {
      if (prevu) prevu *= 0.5;
      detail = Math.min(16, detail * 1.6);
      r = essai(detail, undefined, true);
    }
    if (r.coupe && !a.coupe) { detail = 4; r = a; }
  }
  // des transparences se trient forme par forme, copies comprises : on déroule alors tout
  if (!toutDerouler && r.groupes.length && aDesTransparences(r)) r = essai(detail, false);
  return { ...r, detail, vue: { cx: (boite[0] + boite[2]) / 2, cy: (boite[1] + boite[3]) / 2, ppu } };
}
