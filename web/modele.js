import { graineDeTexte } from './moteur.js';
import { cheminDepuisSVG, prepareChemin } from './chemins.js';
import { reglesPavage, cadreTuile } from './symetries.js';

// Le modèle d'un tableau, tel que l'interface l'édite, et sa compilation en grammaire pour moteur.js.
//
// Cinq étages, du plus grand au plus petit :
//
//   tableau   : comment poser les figures (grille de lignes × colonnes au pas `pas`, composition libre, pavage) ; marge
//               autour ; couleur du fond (absolue).
//   medaillon : la figure (le nom de la clé date des débuts, quand Rosace ne faisait que des médaillons) : rotation et couleur
//               de départ (fixes ou au hasard), échelle ;
//               cercles fixes (`couronnesFixes`), dessinés sous la figure, chacun avec sa couleur ;
//               versions, tirées au sort selon leur poids : chacune dessine un ou des cercles de motifs, puis relance la figure
//               en plus petit (la « suite » : échelle, rotation, couche z, dérive de couleur). C'est la récursion.
//   couronne  : un cercle de motifs : un motif répété `copies` fois, en tournant de `pas` degrés à chaque copie.
//   motifs    : chacun a une ou des versions tirées au sort ; une version = des tours posées (x, y, rotation, échelle).
//   tours     : une forme (triangle, disque, carré) redessinée en se réduisant (`raison`), un peu plus haut (z), avec une
//               couleur qui dérive : c'est ce qui fait les dégradés.
//
// Une figure peut aussi être un flocon à branches (medaillon.type = 'branches', réglages dans medaillon.branches) : des bras
// identiques autour d'un cœur, portant des ramifications en paires symétriques, sur `profondeur` niveaux ; chaque segment est
// dessiné par une tour (le « trait »). Elle garde le départ (rotation, échelle, couleur) ; récursion, cercles et motifs ne
// servent pas.
//
// Les valeurs marquées « valeur » acceptent un nombre, { choix: [...] } (un au hasard) ou { hasard: [min, max] }.
// Les couleurs sont en TSL de CFDG (teinte 0-360, saturation, luminosité, opacité dans [0, 1]) ; les dérives sont relatives :
// +0,1 rapproche de 1 de 10 % de la distance restante, -0,1 rapproche de 0.

export const FORMES = ['TRIANGLE', 'CIRCLE', 'SQUARE'];
export const NOMS_FORMES = { TRIANGLE: 'triangle', CIRCLE: 'disque', SQUARE: 'carré', PETALE: 'pétale pointu', GOUTTE: 'goutte',
  LOSANGE: 'losange', EVENTAIL: 'éventail', LANCE: 'lance' };

// --- compilation -----------------------------------------------------------------------------------------------------


const regleMotif = nom => `motif:${nom}`;
const regleTour = nom => `tour:${nom}`;
const sansZeros = t => Object.fromEntries(Object.entries(t).filter(([, v]) => v !== 0 && v !== undefined));
// opacité absolue → ajustement depuis l'opaque (1) : a - 1
const ajusteOpacite = a => (typeof a === 'number' ? a - 1 : { plus: [a, -1] });
// petites briques d'expressions
const V = nom => ({ var: nom });
const fois = (...x) => ({ fois: x });
const plus = (...x) => ({ plus: x });
const div = (a, b) => ({ div: [a, b] });
const moins = (a, b) => plus(a, fois(-1, b));

// La couleur du fond, peinte en absolu (trous, pétales évidés).
const peintFond = F => ({ hx: F.h, satx: F.sat, bx: F.b, ax: 1 });

export function compile(m, graine = m.graine ?? '') {
  const T = m.tableau, M = m.medaillon;
  const regles = { ...disposition(m, graine), medaillon: versionsMedaillon(m) }, chemins = [];
  if (M.type === 'branches') compileBranches(m, regles);
  else if (M.type === 'rosace') compileRosaces(m, regles, chemins);
  else compileCouronnes(m, regles);
  for (const [nom, t] of Object.entries(m.tours)) regles[regleTour(nom)] = regleDeTour(t, regleTour(nom));
  const tuile = T.disposition === 'pavage' ? cadreTuile(T.pavage) : {};
  if (tuile.cadre) return { depart: 'START', fond: fondCFDG(T.fond), regles, ...(chemins.length ? { chemins } : {}), ...tuile };
  return { depart: 'START', fond: fondCFDG(T.fond), marge: T.marge, regles, ...(chemins.length ? { chemins } : {}),
    ...(T.recadrer > 0 ? { recadre: T.recadrer, centre: T.disposition === 'libre' || T.disposition === 'pavage' ? [0, 0]
      : [((T.colonnes - 1) * T.pas) / 2, ((T.lignes - 1) * T.pas) / 2] } : {}) };
}

// La règle d'une tour : sa forme, puis elle-même réduite (raison), un peu plus haut, la couleur dérivée.
export function regleDeTour(t, nom, forme = t.forme) {
  return [{ appels: [
    { forme, t: t.taille === 1 || t.taille === undefined ? {} : { s: t.taille } },
    { regle: nom, t: sansZeros({ s: t.raison, z: t.z, h: t.h, sat: t.sat, b: t.b, a: t.a }) },
  ] }];
}

// Disposition : grille, ou composition libre (des figures de tailles diverses posées au hasard sans se chevaucher, les plus
// grandes d'abord ; les positions dépendent de la graine).
function disposition(m, graine) {
  const T = m.tableau;
  if (T.disposition === 'pavage') return reglesPavage(T.pavage, 'medaillon');
  if (T.disposition !== 'libre') {
    return {
      START: [{ appels: [{ regle: 'ligne', repete: { n: T.lignes, t: { y: T.pas } } }] }],
      ligne: [{ appels: [{ regle: 'medaillon', repete: { n: T.colonnes, t: { x: T.pas } } }] }],
    };
  }
  return { START: [{ appels: placementsLibres(T.libre, graine).map(([x, y, s]) => ({ regle: 'medaillon', t: { x, y, s } })) }] };
}

export function placementsLibres(L, graine) {
  let g = graineDeTexte(`${graine}:disposition`);
  const hasard = () => { // mulberry32
    g = (g + 0x6d2b79f5) | 0;
    let t = Math.imul(g ^ (g >>> 15), 1 | g);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const tailles = Array.from({ length: Math.max(0, Math.round(L.nombre)) },
    () => L.tailleMin + (L.tailleMax - L.tailleMin) * hasard() ** 1.5).sort((a, b) => b - a);
  const poses = [], ax = L.largeur / 2, ay = L.hauteur / 2;
  for (const s of tailles) {
    const r = s * L.rayon;
    for (let essai = 0; essai < 500; essai++) {
      const x = -ax + r * 0.6 + hasard() * Math.max(0, 2 * ax - 1.2 * r);
      const y = -ay + r * 0.6 + hasard() * Math.max(0, 2 * ay - 1.2 * r);
      if (poses.every(([px, py, ps]) => Math.hypot(x - px, y - py) > L.ecart * (r + ps * L.rayon))) { poses.push([x, y, s]); break; }
    }
  }
  return poses;
}

// La figure : une version par couleur de la palette (tirée au sort selon les poids), ou la couleur de départ.
function versionsMedaillon(m) {
  const M = m.medaillon;
  const couleurs = M.palette?.length ? M.palette : [M.couleur];
  return couleurs.map(c => ({
    poids: c.poids ?? 1,
    vars: { rotation: M.rotation },
    appels: [
      ...(M.type === 'branches' || M.type === 'rosace' ? [] : M.couronnesFixes.map(f => ({
        regle: regleMotif(f.motif), repete: { n: f.copies, t: { r: f.pas } },
        t: sansZeros({ s: f.echelle, r: { plus: [{ var: 'rotation' }, f.rotation] }, h: f.couleur.h, sat: f.couleur.sat, b: f.couleur.b }),
      }))),
      { regle: 'flocon', t: sansZeros({
        s: M.echelle, r: { var: 'rotation' },
        h: c.h, sat: c.sat, b: c.b, a: c.a === undefined || c.a === 1 ? 0 : ajusteOpacite(c.a),
      }) },
    ],
  }));
}

function compileCouronnes(m, regles) {
  regles.flocon = m.medaillon.versions.map(v => ({
    poids: v.poids,
    appels: [
      ...v.couronnes.map(c => ({ regle: regleMotif(c.motif), repete: { n: c.copies, t: { r: c.pas } } })),
      { regle: 'flocon', t: sansZeros({
        s: v.suite.echelle, r: v.suite.rotation, z: v.suite.z,
        h: v.suite.h, sat: v.suite.sat, b: v.suite.b, a: v.suite.a,
      }) },
    ],
  }));
  for (const [nom, versions] of Object.entries(m.motifs)) {
    regles[regleMotif(nom)] = versions.map(v => ({
      poids: v.poids,
      appels: v.placements.map(p => ({ regle: regleTour(p.tour), t: sansZeros({ x: p.x, y: p.y, r: p.r, s: p.s === 1 ? 0 : p.s }) })),
    }));
  }
}

// Les nombres de ramifications possibles : un nombre, une liste, ou les entiers d'un intervalle.
function comptes(v) {
  if (typeof v === 'number') return [Math.max(0, Math.round(v))];
  if (v.choix) return v.choix.map(x => Math.max(0, Math.round(x)));
  const [a, b] = v.hasard, r = [];
  for (let k = Math.max(0, Math.ceil(Math.min(a, b))); k <= Math.floor(Math.max(a, b)); k++) r.push(k);
  return r.length ? r : [Math.max(0, Math.round(a))];
}

// Flocon à branches. Une branche de niveau d est dessinée dans son repère : origine à sa base, axe x le long d'elle, à l'échelle
// du flocon (rayon 1) ; elle reçoit sa longueur L en paramètre. Ses ramifications partent par paires symétriques (une copie et
// son miroir, de même graine) à la fraction p de sa longueur, avec la longueur longueur × (1 - p) × L.
function compileBranches(m, regles) {
  const B = m.medaillon.branches;
  reglesFlocon(B, '', regleTour(B.trait), regles);
}

// Les règles d'un flocon (`${pre}flocon`, `${pre}branche0`…), chaque segment dessiné par la règle `trait`.
export function reglesFlocon(B, pre, trait, regles) {
  // la largeur des bras peut être tirée au sort : une fois par flocon, puis transmise aux branches (W)
  regles[`${pre}flocon`] = [{ vars: { W: B.largeur }, appels: [
    ...(B.coeur > 0 ? [{ regle: trait, repete: { n: 3, t: { r: 60 } }, t: { r: 30, s: [B.coeur, B.coeurLargeur] } }] : []),
    { regle: `${pre}branche0`, repete: { n: B.bras, t: { r: 360 / B.bras }, memeGraine: true }, params: { L: 1, W: V('W') } },
  ] }];
  const L = { var: 'L' };
  for (let d = 0; d <= B.profondeur; d++) {
    const segment = { regle: trait, t: { x: { fois: [L, 0.5] }, s: [L, fois(V('W'), B.finesse ** d)] } };
    if (d === B.profondeur) { regles[`${pre}branche${d}`] = [{ appels: [segment] }]; continue; }
    regles[`${pre}branche${d}`] = comptes(B.nombre).map(n => {
      const vars = {}, appels = [segment];
      for (let j = 0; j < n; j++) {
        vars[`p${j}`] = B.position;
        vars[`l${j}`] = { fois: [B.longueur, { plus: [1, { fois: [-1, { var: `p${j}` }] }] }] };
        vars[`a${j}`] = B.angle;
        appels.push({
          regle: `${pre}branche${d + 1}`, repete: { n: 2, t: { f: 0 }, memeGraine: true },
          t: sansZeros({ x: { fois: [{ var: `p${j}` }, L] }, r: { var: `a${j}` }, h: B.derive.h, sat: B.derive.sat, b: B.derive.b, a: B.derive.a }),
          params: { L: { fois: [{ var: `l${j}` }, L] }, W: V('W') },
        });
      }
      return { poids: 1, vars, appels };
    });
  }
}

// --- rosaces -------------------------------------------------------------------------------------------------------------
//
// Une rosace (rayon 1) est une pile de couches, dessinées dans l'ordre (chacune au-dessus des précédentes). Deux ordres de
// symétrie, tirés pour chaque rosace dessinée : `petales` (pétales et perles) et `ordre` (satellites, rayons, arcs). Chaque
// couche a une présence (probabilité d'être dessinée), un relief (une tour : sa raison, sa couche, sa dérive) et une dérive de
// couleur. Types :
//   disque { rayon } · anneau { rayon, largeur } · trou { rayon } (peint de la couleur du fond)
//   petales { forme, nombre (vide : celui de la rosace), depart, longueur, largeur (× la largeur qui remplit le tour),
//             decalage (fraction du pas), moulinet (°), evide (épaisseur du contour, fraction de la largeur ; 0 : plein),
//             alterne (dérive de couleur d'un pétale sur deux) }
//   perles { nombre, rayon, taille, decalage }
//   satellites { rosace, rayon, taille (limitée pour qu'ils ne se touchent pas), decalage, trous, rayonsBord, rayonsCentre
//                (largeurs ; 0 : aucun), centre (d'où partent les rayons du centre), limite (où s'arrêtent ceux du bord) }
//   centre { rosace, taille, trou }
//   arcs { distance, rayon, largeur, decalage, opposes, limite } : anneaux décentrés, coupés au cercle `limite`
//   chemin { svg, mode, epaisseur, jointure, extremite, nombre, rayon, taille, decalage } : un chemin SVG (filet, motif libre)
//   (une couche de pétales peut aussi avoir la forme 'CHEMIN' et un svg : des pétales libres)
//   flocon { taille, rotation, branches (comme medaillon.branches, sans trait : le relief dessine les segments) }
//   anneauxPetales { formes, portee, longueur, raccourcissement, pas, fin, maxAnneaux, torsion, moulinet, densite, maxPetales,
//                    alterne, deriveAnneau (tirée pour chaque anneau si c'est une valeur au hasard) } : des anneaux de pétales de l'extérieur vers le centre, chacun par-dessus le précédent

export const FORMES_PETALES = ['PETALE', 'GOUTTE', 'LOSANGE', 'EVENTAIL', 'LANCE', 'TRIANGLE', 'CIRCLE', 'SQUARE'];
const Z_COUCHE = 1000;
const couleurRel = d => (d ? { h: d.h, sat: d.sat, b: d.b, a: d.a } : {});

function compileRosaces(m, regles, chemins) {
  const entree = reglesRosaces({ rosaces: m.rosaces, tours: m.tours, fond: m.tableau.fond, principale: m.medaillon.rosace, chemins }, '', regles);
  regles.flocon = [{ appels: [{ regle: entree }] }];
}

// Les règles des rosaces (noms préfixés par `pre`), et des reliefs qu'elles demandent ; renvoie la règle de la rosace principale.
// Sert à la figure de type rosace et à la boîte « Rosace » des graphes.
export function reglesRosaces({ rosaces, tours, fond, principale, chemins = [] }, pre, regles) {
  const F = fond, besoins = new Set();
  const regleRosace = nom => `${pre}rosace:${nom}`;
  const relief = (tour, forme) => { besoins.add(`${tour}|${forme}`); return `${pre}relief:${tour}|${forme}`; };
  // une couche dessinée par un chemin SVG : le chemin est déclaré (gram.chemins), et son relief est une forme CHEMIN
  const declareChemin = c => {
    const operations = cheminDepuisSVG(c.svg ?? '');
    if (!operations.length) throw new Error('chemin vide');
    return chemins.push(prepareChemin({ operations, mode: c.mode, epaisseur: c.epaisseur, jointure: c.jointure, extremite: c.extremite })) - 1;
  };
  const formeChemin = (rang, c) => ({ forme: 'CHEMIN', chemin: rang, q: (c.epaisseur ?? 0.04) / 2 });
  for (const [nom, R] of Object.entries(rosaces)) {
    const vars = { n: R.petales, dn: R.decalagePetales ?? 0, m: R.ordre, dm: R.decalageOrdre ?? 0 };
    const appels = [];
    R.couches.forEach((c, j) => {
      const p = `c${j}_`, z = j * Z_COUCHE, col = couleurRel(c.couleur);
      const si = c.presence === undefined || c.presence >= 1 ? undefined : moins(c.presence, { hasard: [0, 1] });
      const ajoute = a => appels.push(si === undefined ? a : { ...a, si });
      const pas = nb => div(360, nb);
      switch (c.type) {
        case 'disque':
          vars[p + 'r'] = c.rayon;
          ajoute({ regle: relief(c.relief, 'CIRCLE'), t: sansZeros({ z, s: fois(2, V(p + 'r')), ...col }) });
          break;
        case 'anneau':
          vars[p + 'r'] = c.rayon; vars[p + 'l'] = c.largeur;
          ajoute({ regle: relief(c.relief, 'ANNEAU'), t: sansZeros({ z, s: fois(2, V(p + 'r')), ...col }),
            params: { q: div(moins(V(p + 'r'), V(p + 'l')), V(p + 'r')) } });
          break;
        case 'trou':
          vars[p + 'r'] = c.rayon;
          ajoute({ forme: 'CIRCLE', t: { z, s: fois(2, V(p + 'r')), ...peintFond(F) } });
          break;
        case 'petales': {
          const nb = V(p + 'n');
          vars[p + 'n'] = c.nombre ?? V('n'); vars[p + 'r0'] = c.depart; vars[p + 'L'] = c.longueur;
          vars[p + 'k'] = c.largeur; vars[p + 'dec'] = c.decalage ?? V('dn'); vars[p + 'mou'] = c.moulinet ?? 0;
          vars[p + 'w'] = fois({ min: [div(fois(1.2, 2 * Math.PI, plus(V(p + 'r0'), fois(0.5, V(p + 'L')))), nb), fois(0.62, V(p + 'L'))] }, V(p + 'k'));
          vars[p + 'e'] = c.evide ?? 0;
          const geom = (dz, extra, l, w, couleur) => [
            { z: z + dz, r: plus(fois(V(p + 'dec'), pas(nb)), extra) },
            { x: V(p + 'r0'), r: V(p + 'mou') },
            { x: fois(0.5, V(p + 'L')), s: [l, w], ...couleur },
          ];
          const alt = c.alterne && (c.alterne.h || c.alterne.sat || c.alterne.b || c.alterne.a);
          // forme « chemin SVG » : des pétales libres
          const rangCh = c.forme === 'CHEMIN' ? declareChemin(c) : null;
          const regle = relief(c.relief, rangCh === null ? c.forme : `CHEMIN#${rangCh}|${(c.epaisseur ?? 0.04) / 2}`);
          if (!alt) {
            ajoute({ regle, repete: { n: nb, t: { r: pas(nb) } }, t: geom(0, 0, V(p + 'L'), V(p + 'w'), col) });
          } else {
            const pair = { arrondi: plus(fois(0.5, nb), 0.25) };
            ajoute({ regle, repete: { n: pair, t: { r: fois(2, pas(nb)) } }, t: geom(0, 0, V(p + 'L'), V(p + 'w'), col) });
            ajoute({ regle, repete: { n: moins(nb, pair), t: { r: fois(2, pas(nb)) } },
              t: geom(0, pas(nb), V(p + 'L'), V(p + 'w'), { ...col, ...sansZeros(couleurRel(c.alterne)) }) });
          }
          // évidé : le pétale intérieur, peint de la couleur du fond, au-dessus du relief
          const fw = { max: [0.014, fois(V(p + 'e'), V(p + 'w'))] };
          ajoute({ ...(rangCh === null ? { forme: c.forme } : formeChemin(rangCh, c)), si: si === undefined ? V(p + 'e') : { min: [V(p + 'e'), si] },
            repete: { n: nb, t: { r: pas(nb) } },
            t: geom(Z_COUCHE / 2, 0, moins(V(p + 'L'), fois(2, fw)), moins(V(p + 'w'), fois(2, fw)), peintFond(F)) });
          break;
        }
        case 'perles': {
          const nb = V(p + 'n');
          vars[p + 'n'] = c.nombre ?? V('n'); vars[p + 'r'] = c.rayon; vars[p + 'd'] = c.taille; vars[p + 'dec'] = c.decalage ?? 0;
          ajoute({ regle: relief(c.relief, 'CIRCLE'), repete: { n: nb, t: { r: pas(nb) } },
            t: [{ z, r: fois(V(p + 'dec'), pas(nb)) }, sansZeros({ x: V(p + 'r'), s: V(p + 'd'), ...col })] });
          break;
        }
        case 'satellites': {
          const mm = V('m'), rho = V(p + 'rho'), rs = V(p + 'rs');
          vars[p + 'rho'] = c.rayon; vars[p + 'dec'] = c.decalage ?? V('dm');
          vars[p + 'rs'] = { min: [c.taille, fois(rho, { sin: div(180, mm) }, 0.78)] };
          const tourne = dz => ({ z: z + dz, r: fois(V(p + 'dec'), pas(mm)) });
          if (c.trous) ajoute({ forme: 'CIRCLE', repete: { n: mm, t: { r: pas(mm) } }, t: [tourne(0), { x: rho, s: fois(2, rs), ...peintFond(F) }] });
          const bord = plus(rho, fois(0.92, rs)), dedans = moins(rho, fois(0.92, rs));
          if (c.rayonsBord) {
            ajoute({ regle: relief(c.relief, 'SQUARE'), repete: { n: mm, t: { r: pas(mm) } },
              t: [tourne(1), sansZeros({ x: fois(0.5, plus(bord, c.limite)), s: [moins(c.limite, bord), c.rayonsBord], ...col })] });
          }
          if (c.rayonsCentre) {
            ajoute({ regle: relief(c.relief, 'SQUARE'), repete: { n: mm, t: { r: pas(mm) } },
              t: [tourne(1), sansZeros({ x: fois(0.5, plus(dedans, c.centre)), s: [moins(dedans, c.centre), c.rayonsCentre], ...col })] });
          }
          ajoute({ regle: regleRosace(c.rosace), repete: { n: mm, t: { r: pas(mm) }, memeGraine: true },
            t: [tourne(Z_COUCHE / 2), sansZeros({ x: rho, s: rs, ...col })] });
          break;
        }
        case 'centre':
          vars[p + 't'] = c.taille;
          if (c.trou) ajoute({ forme: 'CIRCLE', t: { z, s: fois(2, V(p + 't')), ...peintFond(F) } });
          ajoute({ regle: regleRosace(c.rosace), t: sansZeros({ z: z + Z_COUCHE / 2, s: V(p + 't'), ...col }) });
          break;
        case 'arcs': {
          const mm = V('m'), d = V(p + 'd'), rr = V(p + 'rr'), wb = V(p + 'wb'), rm = moins(rr, fois(0.5, wb));
          vars[p + 'd'] = c.distance; vars[p + 'rr'] = c.rayon; vars[p + 'wb'] = c.largeur; vars[p + 'dec'] = c.decalage ?? 0;
          // partie de l'anneau (centre à distance d, rayon médian rm) dans le disque `limite` : |φ - 180°| ≤ alpha
          vars[p + 'K'] = div(moins(moins(c.limite * c.limite, fois(d, d)), fois(rm, rm)), fois(2, d, rm));
          vars[p + 'alpha'] = fois(Math.PI / 180, moins(180, { acos: V(p + 'K') }));
          const arc = extra => ({ regle: relief(c.relief, 'ARC'), repete: { n: mm, t: { r: pas(mm) } },
            t: [{ z, r: plus(fois(V(p + 'dec'), pas(mm)), extra) }, sansZeros({ x: d, r: 180, s: fois(2, rr), ...col })],
            params: { q: div(moins(rr, wb), rr), alpha: V(p + 'alpha') } });
          ajoute(arc(0));
          if (c.opposes) ajoute(arc(180));
          break;
        }
        case 'flocon': {
          const preF = `${pre}flocon:${nom}:${j}:`;
          vars[p + 'r'] = c.taille; vars[p + 'rot'] = c.rotation ?? 0;
          reglesFlocon(c.branches, preF, relief(c.relief, 'SQUARE'), regles);
          ajoute({ regle: `${preF}flocon`, t: sansZeros({ z, r: V(p + 'rot'), s: V(p + 'r'), ...col }) });
          break;
        }
        case 'chemin': { // un chemin SVG (filet, motif libre), rempli ou tracé, à un rayon, à une taille, répété autour du centre
          const rangCh = declareChemin(c), nb = V(p + 'n');
          vars[p + 'n'] = c.nombre ?? 1; vars[p + 'r'] = c.rayon ?? 0; vars[p + 't'] = c.taille ?? 1; vars[p + 'dec'] = c.decalage ?? 0;
          ajoute({ regle: relief(c.relief, `CHEMIN#${rangCh}|${(c.epaisseur ?? 0.04) / 2}`), repete: { n: nb, t: { r: pas(nb) } },
            t: [{ z, r: fois(V(p + 'dec'), pas(nb)) }, sansZeros({ x: V(p + 'r'), s: V(p + 't'), ...col })] });
          break;
        }
        case 'anneauxPetales': {
          const nomA = `${pre}anneaux:${nom}:${j}`;
          vars[p + 'P'] = c.portee; vars[p + 'L0'] = fois(V(p + 'P'), c.longueur);
          vars[p + 'tor'] = c.torsion; vars[p + 'mou'] = c.moulinet;
          ajoute({ regle: nomA, t: sansZeros({ z, ...col }),
            params: { tip: V(p + 'P'), k: 0, L0: V(p + 'L0'), P: V(p + 'P'), tor: V(p + 'tor'), mou: V(p + 'mou') } });
          regles[nomA] = [anneauDePetales(c, nomA, relief)];
          break;
        }
        default:
          throw new Error(`couche inconnue : ${c.type}`);
      }
    });
    regles[regleRosace(nom)] = [{ vars, appels }];
  }
  for (const b of besoins) { // un relief = le style d'une tour (raison, couche, dérive) appliqué à une forme choisie ailleurs
    const [nom, forme, demi] = b.split('|');
    if (!tours[nom]) continue;
    const r = regleDeTour({ ...tours[nom], taille: 1 }, `${pre}relief:${b}`, forme.startsWith('CHEMIN#') ? 'CHEMIN' : forme);
    if (forme.startsWith('CHEMIN#')) Object.assign(r[0].appels[0], { chemin: Number(forme.slice(7)), q: Number(demi) });
    regles[`${pre}relief:${b}`] = r;
  }
  return regleRosace(principale);
}

// Un anneau de pétales (paramètres : tip, k, L0, P, tor, mou), puis l'anneau suivant, plus près du centre et par-dessus.
function anneauDePetales(c, nomA, relief) {
  const nb = V('nb'), pasA = div(360, nb);
  const vars = {
    Lr: fois(V('L0'), moins(1, fois(c.raccourcissement, moins(1, div(V('tip'), V('P')))))),
    rho: moins(V('tip'), fois(0.95, V('Lr'))),
    tour: fois(2 * Math.PI, plus(V('rho'), fois(0.5, V('Lr')))),
    nb: { max: [6, { min: [c.maxPetales ?? 44, { arrondi: div(V('tour'), fois(c.densite, V('Lr'), 0.6)) }] }] },
    w: { max: [fois(0.18, V('Lr')), fois(1.2, div(V('tour'), nb))] },
    phi: plus(fois(V('k'), V('tor')), fois({ mod: [V('k'), 2] }, div(180, nb))),
    yaw: fois(V('mou'), plus(1, fois(0.1, V('k')))),
    forme: { choix: c.formes.map(f => relief(c.relief, f)) },
    suivant: moins(V('tip'), fois(V('Lr'), c.pas)),
  };
  const geom = (extra, couleur) => [
    { r: plus(V('phi'), extra) }, { x: V('rho'), r: V('yaw') }, sansZeros({ x: fois(0.5, V('Lr')), s: [V('Lr'), V('w')], ...couleur }),
  ];
  const alt = c.alterne && (c.alterne.h || c.alterne.sat || c.alterne.b || c.alterne.a);
  const appels = [];
  if (!alt) appels.push({ regle: V('forme'), repete: { n: nb, t: { r: pasA } }, t: geom(0, {}) });
  else {
    const pair = { arrondi: plus(fois(0.5, nb), 0.25) };
    appels.push({ regle: V('forme'), repete: { n: pair, t: { r: fois(2, pasA) } }, t: geom(0, {}) });
    appels.push({ regle: V('forme'), repete: { n: moins(nb, pair), t: { r: fois(2, pasA) } }, t: geom(pasA, couleurRel(c.alterne)) });
  }
  appels.push({
    regle: nomA, si: { min: [moins(V('suivant'), c.fin), moins(c.maxAnneaux - 1.5, V('k'))] },
    t: sansZeros({ z: Z_COUCHE / 2, ...couleurRel(c.deriveAnneau) }),
    params: { tip: V('suivant'), k: plus(V('k'), 1), L0: V('L0'), P: V('P'), tor: V('tor'), mou: V('mou') },
  });
  return { vars, appels };
}

// fond absolu → ajustement depuis le blanc (fond par défaut de CFDG)
function fondCFDG({ h, sat, b }) { return { h, sat, b: b - 1 }; }

// Les motifs et tours utilisés (pour interdire la suppression d'un élément encore utilisé).
export function utilisations(m) {
  const motifs = new Set(), tours = new Set();
  const rosaces = new Set();
  if (m.medaillon.type === 'branches') tours.add(m.medaillon.branches.trait);
  if (m.medaillon.type === 'rosace') rosaces.add(m.medaillon.rosace);
  for (const R of Object.values(m.rosaces ?? {})) {
    for (const c of R.couches) {
      if (c.relief) tours.add(c.relief);
      if (c.rosace) rosaces.add(c.rosace);
    }
  }
  for (const c of m.medaillon.couronnesFixes) motifs.add(c.motif);
  for (const v of m.medaillon.versions) for (const c of v.couronnes) motifs.add(c.motif);
  for (const versions of Object.values(m.motifs)) for (const v of versions) for (const p of v.placements) tours.add(p.tour);
  return { motifs, tours, rosaces };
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

// Réglages par défaut du flocon à branches (d'après le flocon des vitres du tableau hiver de poly-ia-test).
export const branchesParDefaut = trait => ({
  bras: 6, largeur: 0.07, coeur: 0.32, coeurLargeur: 0.2, profondeur: 1,
  nombre: { choix: [2, 3, 4] }, position: { hasard: [0.3, 0.85] }, longueur: { hasard: [0.35, 0.6] }, angle: 60, finesse: 0.8,
  derive: { h: 0, sat: 0, b: 0, a: 0 }, trait,
});
export const tourTrait = () => ({ forme: 'SQUARE', taille: 1, raison: 0.95, z: 1, h: 0, sat: -0.03, b: 0.05, a: 0 });

// --- rosaces : les couches par défaut, et les deux exemples (rosaces de pierre ; anneaux de pétales) ------------------

export const tourRelief = () => ({ forme: 'CIRCLE', taille: 1, raison: 0.9, z: 1, h: 0, sat: -0.02, b: 0.05, a: 0 });
const SANS = { h: 0, sat: 0, b: 0, a: 0 };
export const NOMS_COUCHES = {
  disque: 'disque', anneau: 'anneau', trou: 'trou (couleur du fond)', petales: 'pétales', perles: 'perles',
  satellites: 'satellites (rosaces autour)', centre: 'rosace au centre', arcs: 'arcs', anneauxPetales: 'anneaux de pétales',
  flocon: 'flocon à branches', chemin: 'chemin SVG (filet, motif libre)',
};
// un filet par défaut : une vague fermée de douze bosses
const VAGUE = Array.from({ length: 24 }, (_, i) => {
  const a = (i * Math.PI) / 12, r = i % 2 ? 46 : 50;
  return `${i ? 'L' : 'M'} ${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`;
}).join(' ') + ' Z';
export const PETALE_SVG = 'M 0 0 C 30 -10 60 -40 100 0 C 60 40 30 10 0 0 Z';
export function nouvelleCouche(type, relief, rosace) {
  const base = { type, presence: 1, relief, couleur: { ...SANS } };
  switch (type) {
    case 'disque': return { ...base, rayon: 0.12 };
    case 'anneau': return { ...base, rayon: 1, largeur: 0.09 };
    case 'trou': return { type, presence: 1, rayon: 0.3 };
    case 'petales': return { ...base, forme: 'PETALE', nombre: null, depart: 0.08, longueur: 0.65, largeur: 1, decalage: null,
      moulinet: 0, evide: 0, alterne: { ...SANS } };
    case 'perles': return { ...base, nombre: null, rayon: 0.66, taille: 0.07, decalage: 0.5 };
    case 'satellites': return { ...base, rosace, rayon: 0.6, taille: 0.2, decalage: null, trous: true, rayonsBord: 0.045,
      rayonsCentre: 0.04, centre: 0.28, limite: 0.92 };
    case 'centre': return { ...base, rosace, taille: 0.3, trou: true };
    case 'arcs': return { ...base, distance: { hasard: [0.45, 1.45] }, rayon: { hasard: [0.5, 1.2] }, largeur: { hasard: [0.035, 0.06] },
      decalage: { choix: [0, 0.5] }, opposes: false, limite: 0.92 };
    case 'chemin': return { ...base, svg: VAGUE, mode: 'tracer', epaisseur: 0.03, jointure: 'arrondie', extremite: 'arrondie',
      nombre: 1, rayon: 0, taille: 1.8, decalage: 0 };
    case 'flocon': {
      const { trait, ...branches } = branchesParDefaut(null);
      return { ...base, taille: 0.8, rotation: { hasard: [0, 60] }, branches };
    }
    case 'anneauxPetales': return { ...base, formes: ['PETALE', 'PETALE', 'PETALE', 'GOUTTE', 'LANCE', 'EVENTAIL', 'LOSANGE'],
      portee: 1, longueur: { hasard: [0.17, 0.27] }, raccourcissement: 0.5, pas: { hasard: [0.5, 0.68] }, fin: 0.16, maxAnneaux: 12,
      torsion: { choix: [0, 7.5, 11.25, 15, 22.5, 30, 45, 137.5] }, moulinet: { choix: [0, 0, 10, 18, -14, 28] }, densite: 1.1, maxPetales: 44,
      alterne: { ...SANS }, deriveAnneau: { ...SANS } };
    default: throw new Error(type);
  }
}
const couche = (type, reglages = {}) => ({ ...nouvelleCouche(type, 'relief', 'rosette'), ...reglages });

// Médaillon de pierre : filet, arcs traversants, satellites reliés par des rayons, rosette au centre, cerclage.
const ROSACES_PIERRE = {
  pierre: {
    petales: 12, decalagePetales: 0, ordre: { choix: [3, 4, 5, 6, 6, 7, 8, 9, 10] }, decalageOrdre: 0,
    couches: [
      couche('anneau', { rayon: 0.85, largeur: 0.028, presence: 0.45 }),
      couche('arcs'),
      couche('arcs', { presence: 0.33 }),
      couche('satellites', { rayon: { hasard: [0.52, 0.6] }, taille: { hasard: [0.14, 0.2] } }),
      couche('centre', { taille: { hasard: [0.26, 0.33] } }),
      couche('anneau', { rayon: 1, largeur: { hasard: [0.07, 0.115] } }),
    ],
  },
  rosette: {
    petales: { choix: [6, 7, 8, 9, 10, 12, 14, 16] }, decalagePetales: { choix: [0, 0.5] }, ordre: 6, decalageOrdre: 0,
    couches: [
      couche('anneau', { rayon: 1, largeur: 0.17 }),
      couche('petales', { depart: 0.08, longueur: 0.69, evide: { choix: [0, 0.2, 0.2] } }),
      couche('petales', { depart: 0.06, longueur: 0.36, largeur: 0.9, decalage: 0.5, presence: 0.75, evide: { choix: [0, 0.2, 0.2] } }),
      couche('perles', { rayon: 0.66, taille: 0.07, presence: 0.4 }),
      couche('disque', { rayon: 0.12 }),
    ],
  },
};

const PIERRES = [
  { nom: 'or', h: 44, sat: 0.65, b: 0.86, poids: 2 }, { nom: 'argent', h: 210, sat: 0.06, b: 0.82, poids: 2 },
  { nom: 'granite rose', h: 352, sat: 0.28, b: 0.72, poids: 1 }, { nom: 'marbre', h: 40, sat: 0.05, b: 0.94, poids: 1 },
  { nom: 'basalte', h: 220, sat: 0.12, b: 0.4, poids: 1 },
];
const GEMMES = [
  { nom: 'or', h: 44, sat: 0.7, b: 0.88, poids: 1 }, { nom: 'rubis', h: 350, sat: 0.8, b: 0.78, poids: 1 },
  { nom: 'émeraude', h: 145, sat: 0.7, b: 0.62, poids: 1 }, { nom: 'saphir', h: 220, sat: 0.75, b: 0.75, poids: 1 },
  { nom: 'améthyste', h: 280, sat: 0.5, b: 0.72, poids: 1 }, { nom: 'ambre', h: 35, sat: 0.85, b: 0.88, poids: 1 },
  { nom: 'turquoise', h: 175, sat: 0.6, b: 0.78, poids: 1 },
];
const libre = (tailleMin, tailleMax, nombre = 16) => ({ nombre, tailleMin, tailleMax, largeur: 12, hauteur: 12, ecart: 1.06, rayon: 1.05 });

const PIERRE = {
  nom: 'Rosaces de pierre', exemple: true, graine: 'pierre',
  tableau: { lignes: 4, colonnes: 4, pas: 2.2, marge: 0.3, fond: { h: 215, sat: 0.35, b: 0.13 }, disposition: 'libre', libre: libre(0.5, 1.75, 22) },
  medaillon: {
    type: 'rosace', rosace: 'pierre', rotation: { hasard: [0, 360] }, echelle: 1, couleur: { h: 44, sat: 0.65, b: 0.86, a: 1 },
    palette: PIERRES, couronnesFixes: [], versions: [],
  },
  rosaces: ROSACES_PIERRE, motifs: {}, tours: { relief: tourRelief() },
};

const PETALES = {
  nom: 'Rosaces de pétales', exemple: true, graine: 'fleur',
  tableau: { lignes: 4, colonnes: 4, pas: 2.2, marge: 0.3, fond: { h: 345, sat: 0.6, b: 0.2 }, disposition: 'libre', libre: libre(0.4, 1.3, 20) },
  medaillon: {
    type: 'rosace', rosace: 'fleur', rotation: { hasard: [0, 360] }, echelle: 1, couleur: { h: 44, sat: 0.7, b: 0.88, a: 1 },
    palette: GEMMES, couronnesFixes: [], versions: [],
  },
  rosaces: {
    fleur: {
      petales: 57, decalagePetales: 0, ordre: 6, decalageOrdre: 0,
      couches: [
        couche('perles', { rayon: 1.03, taille: 0.09, presence: 0.7, couleur: { h: 0, sat: -0.6, b: 0.6, a: 0 } }),
        couche('anneauxPetales', { alterne: { h: 0, sat: 0, b: -0.3, a: 0 },
          deriveAnneau: { h: { choix: [0, 0, 0, 40, -40, 150] }, sat: 0, b: { choix: [0, 0.15, -0.15] }, a: 0 } }),
        couche('disque', { rayon: 0.08, couleur: { h: 0, sat: 0.2, b: 0.3, a: 0 } }),
      ],
    },
  },
  motifs: {}, tours: { relief: { ...tourRelief(), raison: 0.92, b: 0.035 } },
};

// Médaillons de glace : une pièce de glace (dégradé) à pourtour en relief, un à trois flocons superposés.
const GLACES = [
  { nom: 'glace', h: 200, sat: 0.22, b: 0.78, poids: 3 }, { nom: 'givre bleu', h: 212, sat: 0.42, b: 0.8, poids: 2 },
  { nom: 'lavande', h: 262, sat: 0.28, b: 0.8, poids: 1 }, { nom: 'aurore rose', h: 338, sat: 0.26, b: 0.84, poids: 1 },
  { nom: 'menthe', h: 165, sat: 0.3, b: 0.8, poids: 1 }, { nom: 'or pâle', h: 42, sat: 0.3, b: 0.86, poids: 1 },
];
const neige = { h: 0, sat: -0.75, b: 0.75, a: 0 };
const flocon = (taille, presence) => ({ ...nouvelleCouche('flocon', 'neige'), taille: fois(taille, { hasard: [0.92, 1.04] }), presence,
  couleur: { ...neige }, branches: { ...nouvelleCouche('flocon').branches, largeur: { hasard: [0.06, 0.1] } } });
const GLACE = {
  nom: 'Médaillons de glace', exemple: true, graine: 'givre',
  tableau: { lignes: 4, colonnes: 4, pas: 2.2, marge: 0.3, fond: { h: 220, sat: 0.45, b: 0.14 }, disposition: 'libre', libre: libre(0.5, 1.75, 18) },
  medaillon: {
    type: 'rosace', rosace: 'piece', rotation: { hasard: [0, 360] }, echelle: 1, couleur: { h: 200, sat: 0.22, b: 0.78, a: 1 },
    palette: GLACES, couronnesFixes: [], versions: [],
  },
  rosaces: {
    piece: {
      petales: 6, decalagePetales: 0, ordre: 6, decalageOrdre: 0,
      couches: [
        { ...nouvelleCouche('disque', 'glace'), rayon: 1, couleur: { h: 0, sat: 0, b: -0.35, a: 0 } },
        { ...nouvelleCouche('anneau', 'pourtour'), rayon: 1, largeur: { hasard: [0.07, 0.11] } },
        flocon(0.8, 1), flocon(0.56, 0.5), flocon(0.36, 0.25),
      ],
    },
  },
  motifs: {},
  tours: {
    glace: { ...tourRelief(), raison: 0.985, b: 0.006, sat: -0.004 },
    pourtour: { ...tourRelief(), raison: 0.88, b: 0.07 },
    neige: { ...tourRelief(), raison: 0.93, b: 0.05 },
  },
};

const FLOCON = {
  nom: 'Flocons à branches', exemple: true, graine: 'neige',
  tableau: { lignes: 4, colonnes: 4, pas: 1.2, marge: 0.45, fond: { h: 222, sat: 0.6, b: 0.13 } },
  medaillon: {
    type: 'branches', rotation: { hasard: [0, 60] }, echelle: 0.5, couleur: { h: { hasard: [190, 215] }, sat: 0.35, b: 0.7, a: 1 },
    couronnesFixes: [], versions: [], branches: null,
  },
  motifs: {},
  tours: { trait: null },
};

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


// Passer d'un type de figure à l'autre : complète ce qui manque, sans rien effacer (on peut revenir en arrière).
export function changeType(m, type) {
  const M = m.medaillon;
  M.type = type;
  if (type === 'rosace') {
    m.rosaces ??= {};
    if (!Object.keys(m.rosaces).length) {
      if (!('relief' in m.tours)) m.tours.relief = tourRelief();
      Object.assign(m.rosaces, structuredClone(ROSACES_PIERRE));
      for (const R of Object.values(m.rosaces)) for (const c of R.couches) if (c.relief) c.relief = 'relief';
    }
    if (!M.rosace || !m.rosaces[M.rosace]) M.rosace = Object.keys(m.rosaces)[0];
  }
  if (type === 'branches' && !M.branches) {
    let trait = Object.keys(m.tours).find(n => m.tours[n].forme === 'SQUARE');
    if (!trait) { trait = 'trait' in m.tours ? 'trait2' : 'trait'; m.tours[trait] = tourTrait(); }
    M.branches = branchesParDefaut(trait);
  }
  if (type === 'couronnes') {
    if (!Object.keys(m.motifs).length) {
      for (const [n, t] of [['grande', nouvelleTour('TRIANGLE', 0.99, 0.03)], ['petite', nouvelleTour('TRIANGLE', 0.98, 0.09)]]) {
        if (!(n in m.tours)) m.tours[n] = t;
      }
      m.motifs.sommets = [{ poids: 1, placements: placementsSommets('grande', 'petite') }];
    }
    const motif = Object.keys(m.motifs)[0];
    if (!M.versions?.length) M.versions = [version(motif, 4, 0.8, 15, 15), version(motif, 2, 0.83, 30, 15)];
    M.couronnesFixes ??= [];
  }
}

FLOCON.medaillon.branches = branchesParDefaut('trait');
FLOCON.tours.trait = tourTrait();
// Les exemples (pas des œuvres d'origine) : le flocon à branches.
// Rosaces libres : des pétales dessinés en SVG (évidés), un filet ondulé tracé, des perles, un cœur.
const LIBRES = {
  nom: 'Rosaces libres (chemins)', exemple: true, graine: 'libres',
  tableau: { lignes: 4, colonnes: 4, pas: 2.2, marge: 0.3, fond: { h: 250, sat: 0.4, b: 0.13 }, disposition: 'libre', libre: libre(0.55, 1.5, 14) },
  medaillon: {
    type: 'rosace', rosace: 'libre', rotation: { hasard: [0, 360] }, echelle: 1, couleur: { h: 44, sat: 0.7, b: 0.88, a: 1 },
    palette: GEMMES, couronnesFixes: [], versions: [],
  },
  rosaces: {
    libre: {
      petales: { choix: [8, 10, 12] }, decalagePetales: 0, ordre: 6, decalageOrdre: 0,
      couches: [
        { ...nouvelleCouche('chemin', 'relief'), taille: 1.9, epaisseur: 0.035, couleur: { h: 0, sat: -0.3, b: 0.3, a: 0 } },
        { ...nouvelleCouche('petales', 'relief'), forme: 'CHEMIN', svg: PETALE_SVG, mode: 'remplir', depart: 0.1, longueur: 0.72, largeur: 1.4,
          evide: { choix: [0, 0.18] } },
        { ...nouvelleCouche('petales', 'relief'), forme: 'CHEMIN', svg: PETALE_SVG, mode: 'remplir', depart: 0.08, longueur: 0.4, largeur: 1.2,
          decalage: 0.5, couleur: { h: 30, sat: 0, b: 0.1, a: 0 } },
        { ...nouvelleCouche('perles', 'relief'), rayon: 0.88, taille: 0.06, nombre: 24, presence: 0.6 },
        { ...nouvelleCouche('disque', 'relief'), rayon: 0.1, couleur: { h: -30, sat: 0.1, b: 0.2, a: 0 } },
      ],
    },
  },
  motifs: {}, tours: { relief: { ...tourRelief(), raison: 0.92, b: 0.04 } },
};

// Papier peint : des flocons à branches, identiques, pavés selon le groupe hexagonal p6m.
const PAPIER = {
  nom: 'Papier peint (p6m)', exemple: true, graine: 'papier',
  tableau: { lignes: 4, colonnes: 4, pas: 1.2, marge: 0.2, fond: { h: 205, sat: 0.5, b: 0.18 }, disposition: 'pavage',
    pavage: { groupe: 'p6m', a: 1.15, b: 1.15, angle: 70, colonnes: 9, lignes: 7, identiques: true }, recadrer: 5.6 },
  medaillon: { ...FLOCON.medaillon, echelle: 0.5, rotation: 0, couleur: { h: 195, sat: 0.3, b: 0.85, a: 1 } },
  motifs: {}, tours: { trait: tourTrait() },
};

export const EXEMPLES = { flocon: FLOCON, pierre: PIERRE, petales: PETALES, glace: GLACE, libres: LIBRES, papier: PAPIER };
