// Tests de la traduction des graphes de boîtes : node --test tests/*.test.js
// Les œuvres de la version 1, reconstruites en graphe, doivent donner exactement les mêmes tours.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { developpePourImage, graineDeTexte, TAILLE_TOUR, deroule } from '../web/moteur.js';
import { OEUVRES, EXEMPLES, compile, placementsSommets } from '../web/modele.js';
import { BOITES, compileGraphe, valide, ErreurGraphe } from '../web/graphe.js';
import { constructeur } from '../web/exemples_noeuds.js';

// --- construire un graphe ---------------------------------------------------------------------------------------------------

function graphe() {
  const g = { noeuds: {}, liens: [] };
  let k = 0;
  // b(type, réglages, { entrée: id | [ids] })
  g.b = (type, reglages = {}, entrees = {}) => {
    const id = `n${k++}`;
    g.noeuds[id] = { type, x: 0, y: 0, reglages: { ...structuredClone(BOITES[type].reglages), ...reglages } };
    for (const [e, src] of Object.entries(entrees)) g.lie(src, id, e);
    return id;
  };
  g.lie = (src, id, e) => [].concat(src).forEach((s, rang) => g.liens.push({ de: s, vers: id, entree: e, rang }));
  return g;
}
const propre = g => ({ noeuds: g.noeuds, liens: g.liens, sortie: g.sortie }); // sans les fonctions d'aide

// le motif « grande tour + trois petites aux sommets », dans un groupe (plusieurs versions : un Au hasard)
function groupeSommets(g, versions) {
  const sg = graphe();
  const empilers = versions.map(({ grande, petite }) => {
    const tg = grande && sg.b('tour', grande), tp = sg.b('tour', petite);
    return sg.b('empiler', {}, { motifs: placementsSommets(grande ? 'G' : null, 'P').map(p =>
      sg.b('transformer', { x: p.x, y: p.y, r: p.r, s: p.s }, { motif: p.tour === 'G' ? tg : tp })) });
  });
  sg.sortie = versions.length > 1 ? sg.b('hasard', { poids: versions.map(v => v.poids ?? 1) }, { motifs: empilers }) : empilers[0];
  return g.b('groupe', { nom: 'sommets', graphe: propre(sg) });
}

// une œuvre « cercles et récursion » de la version 1, en graphe
function oeuvreEnGraphe(m, groupe) {
  const g = graphe();
  const sommets = groupe(g);
  const rec = g.b('recursion');
  const suite = g.b('suite', { recursion: rec });
  const versions = m.medaillon.versions.map(v => {
    const c = v.couronnes[0], S = v.suite;
    return g.b('empiler', {}, { motifs: [
      g.b('cercle', { nombre: c.copies, pas: c.pas }, { motif: sommets }),
      g.b('transformer', { s: S.echelle, r: S.rotation, z: S.z, h: S.h, sat: S.sat, b: S.b, a: S.a }, { motif: suite }),
    ] });
  });
  g.lie(g.b('hasard', { poids: m.medaillon.versions.map(v => v.poids) }, { motifs: versions }), rec, 'corps');
  const M = m.medaillon;
  const med = g.b('medaillon', { rotation: M.rotation, echelle: M.echelle, couleur: M.couleur }, { motif: rec });
  const T = m.tableau;
  g.sortie = g.b('grille', { lignes: T.lignes, colonnes: T.colonnes, pas: T.pas, marge: T.marge, fond: T.fond }, { medaillon: med });
  return propre(g);
}

const tourDe = t => ({ forme: t.forme, taille: t.taille, raison: t.raison, z: t.z, h: t.h, sat: t.sat, b: t.b, a: t.a });

function memeImage(gramA, gramB, graine, nom) {
  const a = developpePourImage(gramA, { graine: graineDeTexte(graine), largeur: 500, hauteur: 500 });
  const b = developpePourImage(gramB, { graine: graineDeTexte(graine), largeur: 500, hauteur: 500 });
  assert.equal(a.nTours, b.nTours, `${nom} : nombre de tours`);
  assert.ok(a.nTours > 100, nom);
  for (let i = 0; i < a.tours.length; i++) {
    if (!Object.is(a.tours[i], b.tours[i])) assert.fail(`${nom} : tour ${Math.floor(i / TAILLE_TOUR)}, champ ${i % TAILLE_TOUR} : ${a.tours[i]} ≠ ${b.tours[i]}`);
  }
}

// --- les œuvres de la version 1 ---------------------------------------------------------------------------------------------

test('3174 en graphe : exactement la même image que la version 1', () => {
  const m = OEUVRES['3174'];
  const G = oeuvreEnGraphe(m, g => groupeSommets(g, [{ grande: tourDe(m.tours.grande), petite: tourDe(m.tours.petite) }]));
  for (const graine of ['3174', 'autre', 'x9']) memeImage(compileGraphe(G, graine), compile(m, graine), graine, '3174');
});

test('3175 en graphe (motif à deux versions, disques) : la même image', () => {
  const m = OEUVRES['3175'], T = m.tours;
  const G = oeuvreEnGraphe(m, g => groupeSommets(g, [
    { grande: tourDe(T.grande), petite: tourDe(T.petite) }, { grande: tourDe(T.grandeRonde), petite: tourDe(T.petiteRonde) }]));
  memeImage(compileGraphe(G, '3175'), compile(m), '3175', '3175');
});

test('3189 en graphe (transparences, poids, valeurs au hasard) : la même image', () => {
  const m = OEUVRES['3189'], T = m.tours;
  const G = oeuvreEnGraphe(m, g => groupeSommets(g, [
    { grande: tourDe(T.grande), petite: tourDe(T.petite), poids: 1 }, { grande: null, petite: tourDe(T.petiteRonde), poids: 0.2 }]));
  for (const graine of ['3189', 'y']) memeImage(compileGraphe(G, graine), compile(m, graine), graine, '3189');
});

test('rosaces de pierre (boîte fournie Rosace, palette, composition libre) : la même image', () => {
  const m = EXEMPLES.pierre, M = m.medaillon, T = m.tableau;
  const g = graphe();
  const ros = g.b('rosace', { rosace: M.rosace, rosaces: m.rosaces, tours: m.tours });
  const med = g.b('medaillon', { rotation: M.rotation, echelle: M.echelle, couleur: M.couleur, palette: M.palette }, { motif: ros });
  g.sortie = g.b('libre', { ...T.libre, marge: T.marge, fond: T.fond }, { medaillon: med });
  memeImage(compileGraphe(propre(g), m.graine), compile(m), m.graine, 'pierre');
});

test('flocons à branches (boîte fournie Flocon) : la même image', () => {
  const m = EXEMPLES.flocon, M = m.medaillon, T = m.tableau;
  const g = graphe();
  const { trait, ...branches } = M.branches;
  const flo = g.b('flocon', { branches: M.branches, trait: m.tours[trait] });
  const med = g.b('medaillon', { rotation: M.rotation, echelle: M.echelle, couleur: M.couleur }, { motif: flo });
  g.sortie = g.b('grille', { lignes: T.lignes, colonnes: T.colonnes, pas: T.pas, marge: T.marge, fond: T.fond }, { medaillon: med });
  void branches;
  memeImage(compileGraphe(propre(g), m.graine), compile(m), m.graine, 'flocon');
});

// --- un graphe nouveau ------------------------------------------------------------------------------------------------------

function fleurSimple({ fige = false, index = false } = {}) {
  const g = graphe();
  const petale = g.b('tour', { forme: 'PETALE', raison: 0.93, b: 0.05 });
  const tr = g.b('transformer', { x: 0.4, s: 0.6, sy: 0.25 }, { motif: petale });
  if (fige !== null) g.lie(g.b('nombre', { valeur: { hasard: [0.3, 0.5] }, fige }), tr, 'reglage:x');
  if (index) { // taille = 0,3 + 0,05 × rang de la copie (deux calculs enchaînés)
    const fois = g.b('calcul', { op: 'fois', a: 0.05 }, { 'reglage:b': g.b('index') });
    g.lie(g.b('calcul', { op: 'plus', b: 0.3 }, { 'reglage:a': fois }), tr, 'reglage:s');
  }
  const couronne = g.b('cercle', { nombre: 12, pas: 30 }, { motif: tr });
  const anneau = g.b('transformer', { s: 2 }, { motif: g.b('tour', { forme: 'ANNEAU', raison: 0.9 }) });
  const coeur = g.b('transformer', { s: 0.2 }, { motif: g.b('tour', { forme: 'CIRCLE', raison: 0.95 }) });
  const med = g.b('medaillon', { couleur: { h: 330, sat: 0.6, b: 0.8, a: 1 } }, { motif: g.b('empiler', {}, { motifs: [couronne, anneau, coeur] }) });
  g.sortie = g.b('grille', { lignes: 2, colonnes: 2, pas: 2.4 }, { medaillon: med });
  return propre(g);
}

test('fleur simple : douze pétales, un anneau, un cœur par figure', () => {
  const r = developpePourImage(compileGraphe(fleurSimple({ fige: null })), { graine: 1, largeur: 400, hauteur: 400 });
  assert.equal(r.nTours, 4 * 14);
  assert.ok(!r.coupe);
});

test('valeur par copie ou figée', () => {
  // distance de chaque pétale au centre de sa figure (grille au pas 2,4 : centres en 0 et 2,4)
  const distances = G => {
    const r = developpePourImage(compileGraphe(G), { graine: 7, largeur: 400, hauteur: 400 });
    const d = new Set();
    for (let i = 0; i < r.nTours; i++) {
      const o = i * TAILLE_TOUR;
      if (r.tours[o + 25] !== 3) continue; // les pétales
      const e = r.tours[o + 4], f = r.tours[o + 5];
      d.add(Math.round(Math.hypot(e - Math.round(e / 2.4) * 2.4, f - Math.round(f / 2.4) * 2.4) * 1e4));
    }
    return d.size;
  };
  assert.ok(distances(fleurSimple({ fige: false })) > 40, 'par copie : chaque pétale tire sa distance');
  assert.equal(distances(fleurSimple({ fige: true })), 4, 'figée : une distance par figure (4 figures)');
});

test('index de copie : la taille varie d\'une copie à l\'autre', () => {
  const r = developpePourImage(compileGraphe(fleurSimple({ fige: null, index: true })), { graine: 1, largeur: 400, hauteur: 400 });
  const tailles = new Set();
  for (let i = 0; i < r.nTours; i++) if (r.tours[i * TAILLE_TOUR + 25] === 3) tailles.add(r.tours[i * TAILLE_TOUR + 26].toFixed(4));
  assert.equal(tailles.size, 12);
});

// --- validation -------------------------------------------------------------------------------------------------------------

test('validation : types, entrées manquantes, boucles, suites hors de leur récursion', () => {
  const erreur = (G, re) => assert.throws(() => valide(G), e => e instanceof ErreurGraphe && re.test(e.message));
  let g = graphe();
  const n = g.b('nombre');
  const t = g.b('transformer', {}, { motif: n });
  g.sortie = t;
  erreur(propre(g), /ne peut pas aller/);

  g = graphe();
  g.sortie = g.b('cercle');
  erreur(propre(g), /n'est pas reliée/);

  g = graphe();
  const a = g.b('transformer'), b2 = g.b('transformer', {}, { motif: a });
  g.lie(b2, a, 'motif');
  g.sortie = b2;
  erreur(propre(g), /boucle/);

  g = graphe();
  const rec = g.b('recursion', {}, { corps: g.b('forme') });
  const s = g.b('suite', { recursion: rec });
  g.sortie = g.b('empiler', {}, { motifs: [rec, s] });
  erreur(propre(g), /dans le corps de sa Récursion/);

  assert.doesNotThrow(() => valide(fleurSimple()));
});

// --- « Ouvrir en nœuds » --------------------------------------------------------------------------------------------------

test('ouvrir en nœuds : chaque tableau de la version 1, converti en graphe, donne la même image', async () => {
  const { enNoeuds } = await import('../web/conversion.js');
  const { compileTableau } = await import('../web/exemples_noeuds.js');
  for (const [id, m] of Object.entries({ ...OEUVRES, ...EXEMPLES })) {
    const g = enNoeuds(m);
    valide(g.graphe);
    const a = developpePourImage(compileTableau(g), { graine: graineDeTexte(m.graine), largeur: 400, hauteur: 400 });
    const b = developpePourImage(compile(m), { graine: graineDeTexte(m.graine), largeur: 400, hauteur: 400 });
    assert.equal(a.nTours, b.nTours, `${id} : nombre de tours`);
    // 3182 : cercles fixes en couleur absolue, échelle compensée (même image, arrondis différents) ; les autres : identiques
    const tolerance = id === '3182' ? 1e-4 : 0;
    for (let i = 0; i < a.tours.length; i++) {
      if (Math.abs(a.tours[i] - b.tours[i]) > tolerance * Math.max(1, Math.abs(b.tours[i]))) {
        assert.fail(`${id} : tour ${Math.floor(i / TAILLE_TOUR)}, champ ${i % TAILLE_TOUR} : ${a.tours[i]} ≠ ${b.tours[i]}`);
      }
    }
  }
});

test('réorganisation : pas de chevauchement dans une colonne, la sortie à droite', async () => {
  const { enNoeuds } = await import('../web/conversion.js');
  const { hauteurBoite } = await import('../web/graphe.js');
  for (const m of [OEUVRES['3182'], OEUVRES['3189'], EXEMPLES.pierre]) {
    const G = enNoeuds(m).graphe, N = Object.values(G.noeuds);
    assert.equal(G.noeuds[G.sortie].x, Math.max(...N.map(n => n.x)));
    for (const a of N) for (const b of N) {
      if (a === b || a.x !== b.x) continue;
      assert.ok(a.y + hauteurBoite(a) <= b.y || b.y + hauteurBoite(b) <= a.y, 'deux boîtes se chevauchent');
    }
  }
});

// --- grouper, dégrouper ----------------------------------------------------------------------------------------------------

test('grouper puis dégrouper : graphe valide, même dessin (au hasard près)', async () => {
  const { grouperBoites, degrouperBoite } = await import('../web/graphe.js');
  const G = fleurSimple({ fige: null });
  const tr = Object.keys(G.noeuds).find(k => G.noeuds[k].type === 'cercle');
  const nTours = g => developpePourImage(compileGraphe(g), { graine: 1, largeur: 300, hauteur: 300 }).nTours;
  const avant = nTours(G), nb = Object.keys(G.noeuds).length;
  const gid = grouperBoites(G, [tr], 'couronne');
  valide(G);
  // le cercle entraîne le Transformer et la Tour qui n'alimentent que lui : 3 boîtes en une
  assert.equal(Object.keys(G.noeuds).length, nb - 2);
  assert.equal(Object.keys(G.noeuds[gid].reglages.graphe.noeuds).length, 3);
  assert.equal(nTours(G), avant);
  degrouperBoite(G, gid);
  valide(G);
  assert.equal(Object.keys(G.noeuds).length, nb);
  assert.equal(nTours(G), avant);
});

test('grouper : refus d\'une entrée extérieure, de deux sorties, d\'une récursion coupée', async () => {
  const { grouperBoites } = await import('../web/graphe.js');
  const { EXEMPLES_NOEUDS } = await import('../web/exemples_noeuds.js');
  let G = structuredClone(EXEMPLES_NOEUDS.floconsNoeuds.graphe);
  const type = t => Object.keys(G.noeuds).filter(k => G.noeuds[k].type === t);
  assert.throws(() => grouperBoites(G, [type('cercle')[0]]), /reçoit un motif de l'extérieur/); // le groupe « sommets » alimente aussi d'autres cercles
  assert.throws(() => grouperBoites(G, type('transformer').slice(0, 2)), /reçoit un motif|plusieurs boîtes/);
  assert.throws(() => grouperBoites(G, type('suite')), /séparée de sa Récursion/);
  G = structuredClone(EXEMPLES_NOEUDS.floconsNoeuds.graphe);
  const tout = Object.keys(G.noeuds).filter(k => !['medaillon', 'grille'].includes(G.noeuds[k].type));
  const gid = grouperBoites(G, tout, 'flocon');
  valide(G);
  assert.equal(Object.keys(G.noeuds).length, 3); // le groupe, la figure, la grille
  assert.ok(developpePourImage(compileGraphe(G), { graine: 1, largeur: 300, hauteur: 300 }).nTours > 1000);
  void gid;
});

// --- entrées de groupe ------------------------------------------------------------------------------------------------------

// un groupe « couronne » : six disques posés à la distance de son entrée « distance »
function grapheEntree({ lien = null, parametre } = {}) {
  const sg = graphe();
  const e = sg.b('entreeGroupe', { nom: 'distance', defaut: 0.4 });
  const tr = sg.b('transformer', { s: 0.2 }, { motif: sg.b('tour', { forme: 'CIRCLE', raison: 0.9 }), 'reglage:x': e });
  sg.sortie = sg.b('cercle', { nombre: 6, pas: 60 }, { motif: tr });
  const g = graphe();
  const gr = g.b('groupe', { nom: 'couronne', graphe: propre(sg), parametres: parametre === undefined ? {} : { distance: parametre } });
  if (lien !== null) g.lie(g.b('nombre', { valeur: lien }), gr, 'param:distance');
  const med = g.b('medaillon', { couleur: { h: 0, sat: 0, b: 1, a: 1 } }, { motif: gr });
  g.sortie = g.b('grille', { lignes: 1, colonnes: 1 }, { medaillon: med });
  return propre(g);
}
const distances = G => {
  const r = developpePourImage(compileGraphe(G), { graine: 1, largeur: 300, hauteur: 300 });
  return [...new Set(Array.from({ length: r.nTours }, (_, i) => Math.round(Math.hypot(r.tours[i * TAILLE_TOUR + 4], r.tours[i * TAILLE_TOUR + 5]) * 1000) / 1000))];
};

test('entrées de groupe : défaut, valeur réglée sur le groupe, valeur branchée', () => {
  assert.deepEqual(distances(grapheEntree()), [0.4]);
  assert.deepEqual(distances(grapheEntree({ parametre: 0.3 })), [0.3]);
  assert.deepEqual(distances(grapheEntree({ lien: 0.2, parametre: 0.3 })), [0.2]);
});

test('entrées de groupe : transmises à une récursion intérieure', () => {
  const sg = graphe();
  const e = sg.b('entreeGroupe', { nom: 'raison', defaut: 0.5 });
  const rec = sg.b('recursion');
  const suite = sg.b('suite', { recursion: rec });
  const corps = sg.b('empiler', {}, { motifs: [
    sg.b('tour', { forme: 'CIRCLE', raison: 0.9 }),
    sg.b('transformer', { x: 1 }, { motif: sg.b('transformer', {}, { motif: suite, 'reglage:s': e }) }),
  ] });
  sg.lie(corps, rec, 'corps');
  sg.sortie = rec;
  const nbTours = raison => {
    const g = graphe();
    const gr = g.b('groupe', { nom: 'chaine', graphe: propre(sg), parametres: { raison } });
    g.sortie = g.b('grille', { lignes: 1, colonnes: 1 }, { medaillon: g.b('medaillon', {}, { motif: gr }) });
    return developpePourImage(compileGraphe(propre(g)), { graine: 1, largeur: 300, hauteur: 300 }).nTours;
  };
  assert.ok(nbTours(0.8) > nbTours(0.4), 'une raison plus grande donne une chaîne plus longue');
});

test('grouper crée une entrée pour une valeur extérieure ; dégrouper rétablit le lien', async () => {
  const { grouperBoites, degrouperBoite } = await import('../web/graphe.js');
  const g = graphe();
  const nb = g.b('nombre', { valeur: 0.35 });
  const disque = g.b('tour', { forme: 'CIRCLE' });
  const a = g.b('transformer', { s: 0.2 }, { motif: disque, 'reglage:x': nb });
  const b = g.b('transformer', { s: 0.1 }, { motif: g.b('tour', { forme: 'SQUARE' }), 'reglage:y': nb }); // le Nombre sert aussi dehors
  const med = g.b('medaillon', {}, { motif: g.b('empiler', {}, { motifs: [a, b] }) });
  g.sortie = g.b('grille', { lignes: 1, colonnes: 1 }, { medaillon: med });
  const G = propre(g);
  const avant = distances(G);
  const gid = grouperBoites(G, [a]);
  valide(G);
  const sous = G.noeuds[gid].reglages.graphe;
  assert.equal(Object.values(sous.noeuds).filter(n => n.type === 'entreeGroupe').length, 1);
  assert.ok(G.liens.some(l => l.de === nb && l.vers === gid && l.entree === 'param:x'));
  assert.deepEqual(distances(G), avant);
  degrouperBoite(G, gid);
  valide(G);
  assert.ok(!Object.values(G.noeuds).some(n => n.type === 'entreeGroupe' || n.type === 'groupe'));
  assert.equal(G.liens.filter(l => l.de === nb).length, 2);
  assert.deepEqual(distances(G), avant);
});

test('une Entrée du groupe hors d\'un groupe est refusée', () => {
  const g = graphe();
  const e = g.b('entreeGroupe');
  const tr = g.b('transformer', {}, { motif: g.b('forme'), 'reglage:x': e });
  g.sortie = g.b('grille', { lignes: 1, colonnes: 1 }, { medaillon: g.b('medaillon', {}, { motif: tr }) });
  assert.throws(() => valide(propre(g)), /ne sert que dans un groupe/);
});

// --- Répéter en grille, Placer aux sommets ---------------------------------------------------------------------------------

function unMotif(boite, reglages) {
  const g = graphe();
  const m = g.b(boite, reglages, { motif: g.b('transformer', { s: 0.1, r: 20 }, { motif: g.b('tour', { forme: 'SQUARE', raison: 0.5 }) }) });
  g.sortie = g.b('grille', { lignes: 1, colonnes: 1 }, { medaillon: g.b('medaillon', {}, { motif: m }) });
  const r = developpePourImage(compileGraphe(propre(g)), { graine: 1, largeur: 300, hauteur: 300 });
  return deroule(r).map(t => t.slice(0, 6)); // copies comprises
}

test('Répéter en grille : colonnes × lignes, centrée', () => {
  const M = unMotif('grilleMotif', { colonnes: 3, lignes: 2, dx: 1, dy: 0.5, centrer: true });
  assert.equal(M.length, 6);
  const xs = [...new Set(M.map(m => Math.round(m[4] * 1e4) / 1e4))].sort((a, b) => a - b);
  const ys = [...new Set(M.map(m => Math.round(m[5] * 1e4) / 1e4))].sort((a, b) => a - b);
  assert.deepEqual(xs, [-1, 0, 1]);
  assert.deepEqual(ys, [-0.25, 0.25]);
});

test('Placer aux sommets : sur un cercle, orientées ou non', () => {
  const orientees = unMotif('sommets', { nombre: 5, rayon: 0.7, orienter: true });
  const droites = unMotif('sommets', { nombre: 5, rayon: 0.7, orienter: false });
  for (const M of [orientees, droites]) {
    assert.equal(M.length, 5);
    for (const m of M) assert.ok(Math.abs(Math.hypot(m[4], m[5]) - 0.7) < 1e-6);
  }
  const angles = M => new Set(M.map(m => Math.round(Math.atan2(m[1], m[0]) * 1e4)));
  assert.equal(angles(orientees).size, 5, 'orientées : cinq orientations');
  assert.equal(angles(droites).size, 1, 'non orientées : toutes comme l\'original');
});

// --- la boîte Chemin -------------------------------------------------------------------------------------------------------

test('boîte Chemin : relief (tour) ou forme seule, rempli ou tracé ; SVG invalide signalé', async () => {
  const { analyse, FORMES } = await import('../web/moteur.js');
  const avec = (reglages) => {
    const g = graphe();
    const ch = g.b('chemin', reglages);
    g.sortie = g.b('grille', { lignes: 1, colonnes: 1 }, { medaillon: g.b('medaillon', {}, { motif: ch }) });
    return propre(g);
  };
  const gram = compileGraphe(avec({ svg: 'M0 0 L10 0 L10 10 Z', raison: 0.9 }));
  assert.equal(gram.chemins.length, 1);
  assert.equal(Object.values(analyse(gram)).filter(t => t.forme === FORMES.CHEMIN).length, 1, 'le chemin à relief est une tour');
  const r = developpePourImage(gram, { graine: 1, largeur: 300, hauteur: 300 });
  assert.equal(r.nTours, 1); assert.ok(r.nPrims > 10);
  const seul = developpePourImage(compileGraphe(avec({ svg: 'M0 0 L10 0 L10 10 Z', raison: 0 })), { graine: 1, largeur: 300, hauteur: 300 });
  assert.equal(seul.nPrims, 1);
  const trace = compileGraphe(avec({ svg: 'M0 0 L10 0', mode: 'tracer', epaisseur: 0.1 }));
  assert.equal(trace.chemins[0].trait, true); assert.equal(trace.chemins[0].demi, 0.05);
  assert.throws(() => compileGraphe(avec({ svg: 'M0 0 X 3' })), e => e instanceof ErreurGraphe && /commande inconnue/.test(e.message) && e.noeud === 'n0');
});

test('Symétrie : Cn donne n copies tournées, Dn 2n copies dont n en miroir', () => {
  const C6 = unMotif('symetrie', { groupe: 'cyclique', ordre: 6 });
  const D6 = unMotif('symetrie', { groupe: 'diedral', ordre: 6, axe: 0 });
  assert.equal(C6.length, 6); assert.equal(D6.length, 12);
  const det = m => Math.sign(m[0] * m[3] - m[1] * m[2]);
  assert.ok(C6.every(m => det(m) > 0));
  assert.equal(D6.filter(m => det(m) < 0).length, 6, 'six copies en miroir');
});

// --- Pavage, Frise, décor, recadrage --------------------------------------------------------------------------------------

test('Pavage : mailles × opérations, copies identiques (une seule tour développée), centré', () => {
  const g = graphe();
  const motif = g.b('transformer', { x: 0.2, s: 0.1 }, { motif: g.b('tour', { forme: 'TRIANGLE', raison: 0.5 }) });
  const pav = g.b('pavage', { groupe: 'p4m', a: 1, colonnes: 3, lignes: 3 }, { motif });
  g.sortie = g.b('grille', { lignes: 1, colonnes: 1 }, { medaillon: g.b('medaillon', {}, { motif: pav }) });
  const r = developpePourImage(compileGraphe(propre(g)), { graine: 1, largeur: 300, hauteur: 300 });
  assert.equal(r.nTours, 1, 'une seule tour développée');
  const toutes = deroule(r);
  assert.equal(toutes.length, 9 * 8);
  const cx = toutes.reduce((s, t) => s + t[4], 0) / toutes.length, cy = toutes.reduce((s, t) => s + t[5], 0) / toutes.length;
  assert.ok(Math.abs(cx) < 1e-6 && Math.abs(cy) < 1e-6, 'centré sur l\'origine');
});

test('Frise : en ligne, et en cadre avec ses coins ; décor sous les figures ; recadrage', () => {
  const avec = (reglages, sortie = {}) => {
    const g = graphe();
    const motif = g.b('transformer', { s: 0.1 }, { motif: g.b('tour', { forme: 'TRIANGLE', raison: 0.5 }) });
    const fr = g.b('frise', reglages, { motif });
    const med = g.b('medaillon', {}, { motif: g.b('tour', { forme: 'CIRCLE', raison: 0.5 }) });
    g.sortie = g.b('grille', { lignes: 1, colonnes: 1, ...sortie }, { medaillon: med, decor: fr });
    return compileGraphe(propre(g));
  };
  const ligne = developpePourImage(avec({ groupe: 'pm11', nombre: 5, pas: 0.3 }), { graine: 1, largeur: 300, hauteur: 300 });
  assert.equal(deroule(ligne).length, 5 * 2 + 1, 'cinq cellules de deux, et la figure');
  const cadre = developpePourImage(avec({ groupe: 'p111', trace: 'cadre', pas: 0.5, largeur: 4, hauteur: 2, coins: true }), { graine: 1, largeur: 300, hauteur: 300 });
  assert.equal(deroule(cadre).length, 8 + 4 + 8 + 4 + 4 + 1, 'côtés 8, 4, 8, 4, quatre coins, la figure');
  const gram = avec({ groupe: 'p111', nombre: 3 }, { recadrer: 2 });
  assert.equal(gram.recadre, 2);
  const r = developpePourImage(gram, { graine: 1, largeur: 400, hauteur: 200 });
  assert.ok(Math.abs(r.vue.ppu - 200) < 1e-9, 'largeur 2 sur 400 px');
});

test('tous les exemples et œuvres en graphe se compilent et se développent', async () => {
  const { EXEMPLES_NOEUDS, OEUVRES_NOEUDS, compileTableau } = await import('../web/exemples_noeuds.js');
  const { developpePourImage } = await import('../web/moteur.js');
  for (const [cle, m] of Object.entries({ ...EXEMPLES_NOEUDS, ...OEUVRES_NOEUDS })) {
    const r = developpePourImage(compileTableau(m), { graine: m.graine, largeur: 300, hauteur: 300 });
    assert.ok(r.nTours > 0, `${cle} : rien de dessiné`);
  }
});

test('une Figure est un motif : répétée en grille dans un autre motif ; un tableau reçoit aussi un motif sans Figure', async () => {
  const { EXEMPLES_NOEUDS, compileTableau } = await import('../web/exemples_noeuds.js');
  const m = structuredClone(EXEMPLES_NOEUDS.succulentesNoeuds), G = m.graphe;
  const idMed = Object.keys(G.noeuds).find(k => G.noeuds[k].type === 'medaillon');
  G.noeuds.rep = { type: 'grilleMotif', x: 0, y: 0, reglages: { colonnes: 3, lignes: 3, dx: 2.2, dy: 2.2, centrer: true } };
  G.noeuds.gr = { type: 'grille', x: 0, y: 0, reglages: { lignes: 1, colonnes: 1, pas: 1, marge: 0.1, format: 1, recadrer: 0, fond: { h: 30, sat: 0.3, b: 0.16 } } };
  G.liens.push({ de: idMed, vers: 'rep', entree: 'motif', rang: 0 }, { de: 'rep', vers: 'gr', entree: 'medaillon', rang: 0 });
  G.sortie = 'gr';
  const r = developpePourImage(compileTableau(m), { graine: 'a', largeur: 300, hauteur: 300 });
  assert.ok(r.nTours > 0);
  // un motif sans Figure, directement dans la Grille
  const H = { noeuds: { t: { type: 'tour', x: 0, y: 0, reglages: { ...BOITES.tour.reglages, forme: 'CIRCLE', b: 0.1 } },
    g: { type: 'grille', x: 0, y: 0, reglages: { ...BOITES.grille.reglages, lignes: 2, colonnes: 2 } } },
  liens: [{ de: 't', vers: 'g', entree: 'medaillon', rang: 0 }], sortie: 'g' };
  assert.ok(developpePourImage(compileGraphe(H), { graine: 'a', largeur: 100, hauteur: 100 }).nTours > 0);
});

test('rendu comme Context Free : par défaut partout ; décoché, « Ouvrir en nœuds » le garde', async () => {
  const { OEUVRES_NOEUDS, EXEMPLES_NOEUDS } = await import('../web/exemples_noeuds.js');
  const { enNoeuds } = await import('../web/conversion.js');
  for (const m of [...Object.values(OEUVRES), ...Object.values(OEUVRES_NOEUDS), ...Object.values(EXEMPLES), ...Object.values(EXEMPLES_NOEUDS)]) {
    assert.ok(!m.renduOrdinaire && !('renduCF' in m), m.nom);
  }
  assert.equal(enNoeuds({ ...OEUVRES['3174'], renduOrdinaire: true }).renduOrdinaire, true);
  assert.ok(!('renduOrdinaire' in enNoeuds(OEUVRES['3174'])));
});

test('compteur de récursion (natural n de CFDG 3, n _ 1) : « Au bout » choisit la fin quand il atteint 0', () => {
  // une branche (un carré), deux filles ; au bout (compteur à 0), un disque ; compteur de départ 3 : niveaux 3, 2, 1 → 1 + 2 + 4
  // carrés ; niveau 0 → 8 disques
  const g = constructeur();
  const rec = g.b('recursion', { compteur: 3 });
  const suite = g.b('suite', { recursion: rec });
  const carre = g.b('forme', { forme: 'SQUARE' });
  const filles = [20, -20].map(r => g.b('transformer', { y: 1, r, s: 0.7 }, { motif: suite }));
  const continuer = g.b('empiler', {}, { motifs: [carre, ...filles] });
  const fin = g.b('forme', { forme: 'CIRCLE' });
  g.lie(g.b('auBout', { recursion: rec }, { continuer, fin }), rec, 'corps');
  const sortie = g.b('grille', { lignes: 1, colonnes: 1 }, { medaillon: rec });
  const G = g.sortie(sortie);
  const formes = deroule(developpePourImage(compileGraphe(G), { graine: 1, largeur: 400, hauteur: 400 })).map(t => t[25]);
  assert.equal(formes.filter(f => f === 2).length, 7, 'carrés');
  assert.equal(formes.filter(f => f === 1).length, 8, 'disques');
  // sans compteur, « Au bout » est refusé
  G.noeuds[rec].reglages.compteur = 0;
  assert.throws(() => compileGraphe(G), /n'a pas de compteur/);
});
