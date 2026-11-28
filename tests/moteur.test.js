// Tests du moteur : node --test (depuis la racine du dépôt)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { developpe, developpePourImage, graineDeTexte, analyse, ajuste, couleurDeFond, TAILLE_TOUR, deroule } from '../web/moteur.js';
import { OEUVRES, compile } from '../web/modele.js';
import { lisValeur, ecrisValeur } from '../web/valeurs.js';
import { encode, decode } from '../web/partage.js';

const PREREGLAGES = Object.fromEntries(Object.entries(OEUVRES).map(([id, m]) => [id, compile(m)]));

const empreinte = r => {
  let h = 0x811c9dc5;
  const u = new Uint32Array(r.tours.buffer, r.tours.byteOffset, r.tours.length);
  for (const x of u) h = Math.imul(h ^ x, 0x01000193) >>> 0;
  return h;
};

test('ajustements relatifs de CFDG', () => {
  assert.equal(ajuste(0, 0.1), 0.1);
  assert.equal(ajuste(0.5, 0.5), 0.75);
  assert.equal(ajuste(0.5, -0.5), 0.25);
  assert.equal(ajuste(1, -1), 0);
  const fond = couleurDeFond({ h: 182.4, sat: 0.273, b: -0.9 });
  assert.ok(Math.abs(fond.b - 0.1) < 1e-12 && Math.abs(fond.sat - 0.273) < 1e-12);
});

test('les tours des œuvres sont reconnues', () => {
  for (const [id, m] of Object.entries(OEUVRES)) {
    assert.deepEqual(Object.keys(analyse(PREREGLAGES[id])).sort(), Object.keys(m.tours).map(n => `tour:${n}`).sort(), id);
  }
  assert.equal(analyse(PREREGLAGES['3189'])['tour:grande'].P[0], 1.1); // TRIANGLE [s 1.1]
});

test('même graine, même résultat ; autre graine, autre résultat', () => {
  for (const [id, g] of Object.entries(PREREGLAGES)) {
    const a = developpePourImage(g, { graine: graineDeTexte(id), largeur: 400, hauteur: 400 });
    const b = developpePourImage(g, { graine: graineDeTexte(id), largeur: 400, hauteur: 400 });
    const c = developpePourImage(g, { graine: graineDeTexte(id + 'x'), largeur: 400, hauteur: 400 });
    assert.equal(empreinte(a), empreinte(b), id);
    assert.notEqual(empreinte(a), empreinte(c), id);
  }
});

test('le hasard ne dépend pas de la résolution', () => {
  // Les tirages sont positionnels : à seuil plus fin, les tours déjà présentes à seuil grossier sont les mêmes, au même rang
  // relatif (seuls leurs nombres d'étages changent, et de nouvelles tours apparaissent plus petites).
  const g = PREREGLAGES['3174'], graine = graineDeTexte('3174');
  const cle = r => {
    const s = new Set();
    for (let i = 0; i < r.nTours; i++) s.add(Array.from(r.tours.subarray(i * TAILLE_TOUR, i * TAILLE_TOUR + 6), x => x.toFixed(5)).join(','));
    return s;
  };
  const grossier = cle(developpe(g, { graine, seuil: 0.05 })), fin = cle(developpe(g, { graine, seuil: 0.002 }));
  for (const k of grossier) assert.ok(fin.has(k));
});

test('volume des œuvres à 800 px (non-régression)', () => {
  const attendu = { 1550: 1271524, 3174: 1140316, 3175: 2470238, 3182: 1123764, 3189: 1716063 };
  for (const [id, n] of Object.entries(attendu)) {
    const r = developpePourImage(PREREGLAGES[id], { graine: graineDeTexte(OEUVRES[id].graine), largeur: 800, hauteur: 800 });
    assert.equal(r.nPrims, n, id);
    assert.ok(!r.coupe);
  }
});

test('saisie des valeurs', () => {
  assert.equal(lisValeur('0,75'), 0.75);
  assert.equal(lisValeur('-0.019'), -0.019);
  assert.deepEqual(lisValeur('15 ; 30'), { choix: [15, 30] });
  assert.deepEqual(lisValeur('0,7 0,8'), { choix: [0.7, 0.8] });
  assert.deepEqual(lisValeur('0 à 30'), { hasard: [0, 30] });
  assert.deepEqual(lisValeur('-10..10'), { hasard: [-10, 10] });
  assert.equal(lisValeur('abc'), undefined);
  assert.equal(lisValeur('15 ; 30', { aleatoire: false }), undefined);
  for (const v of [0.86, { choix: [0.7, 0.8, 0.86] }, { hasard: [0, 360] }]) assert.deepEqual(lisValeur(ecrisValeur(v)), v);
});

test('un tableau tient dans un lien', async () => {
  for (const m of Object.values(OEUVRES)) assert.deepEqual(await decode(await encode(m)), JSON.parse(JSON.stringify(m)));
});

test('garde-fou : une récursion qui ne rétrécit pas s\'arrête', () => {
  const m = structuredClone(OEUVRES['3174']);
  for (const v of m.medaillon.versions) { v.suite.echelle = 1; v.couronnes = []; }
  const r = developpePourImage(compile(m), { graine: 1, largeur: 200, hauteur: 200 });
  assert.ok(r.coupe);
});

test('flocon à branches : six bras identiques (même graine), ramifications en miroir', async () => {
  const { EXEMPLES } = await import('../web/modele.js');
  const m = structuredClone(EXEMPLES.flocon);
  m.tableau.lignes = m.tableau.colonnes = 1;
  m.medaillon.branches.coeur = 0;
  m.medaillon.branches.profondeur = 2;
  for (const graine of [1, 2, 3]) {
    const r = developpe(compile(m), { graine, seuil: 0.001, copies: false });
    assert.equal(r.nTours % 6, 0);
    const k = r.nTours / 6, cle = i => `${r.tours[i * TAILLE_TOUR + 24]}/${r.tours[i * TAILLE_TOUR + 26].toFixed(5)}`;
    for (let bras = 1; bras < 6; bras++) for (let i = 0; i < k; i++) assert.equal(cle(bras * k + i), cle(i));
    // avec les copies : un seul bras développé (et ses paires de ramifications en miroir aussi), un groupe de six copies
    const rc = developpe(compile(m), { graine, seuil: 0.001 });
    assert.ok(rc.nTours < k && deroule(rc).length === r.nTours);
    assert.ok(rc.groupes.some(g => g.n === 6));
  }
});

test('changer de type de médaillon, et revenir', async () => {
  const { changeType } = await import('../web/modele.js');
  const m = structuredClone(OEUVRES['3174']);
  changeType(m, 'branches');
  assert.ok(m.medaillon.branches && m.tours[m.medaillon.branches.trait].forme === 'SQUARE');
  assert.ok(developpePourImage(compile(m), { graine: 1, largeur: 300, hauteur: 300 }).nTours > 0);
  changeType(m, 'couronnes');
  assert.equal(JSON.stringify(compile(m).regles.flocon), JSON.stringify(compile(OEUVRES['3174']).regles.flocon));
  const { EXEMPLES } = await import('../web/modele.js');
  const f = structuredClone(EXEMPLES.flocon);
  changeType(f, 'couronnes');
  assert.ok(developpePourImage(compile(f), { graine: 1, largeur: 300, hauteur: 300 }).nTours > 0);
});

test('rosaces : les exemples se développent, sans plafond', async () => {
  const { EXEMPLES } = await import('../web/modele.js');
  for (const id of ['pierre', 'petales', 'glace']) {
    const m = EXEMPLES[id];
    const r = developpePourImage(compile(m), { graine: graineDeTexte(m.graine), largeur: 600, hauteur: 600 });
    assert.ok(deroule(r).length > 1000 && !r.coupe, id);
    assert.equal(compile(m).regles.medaillon.length, m.medaillon.palette.length, 'une version par couleur de la palette');
  }
});

test('composition libre : aucun chevauchement, et la graine décide', async () => {
  const { placementsLibres, EXEMPLES } = await import('../web/modele.js');
  const L = EXEMPLES.pierre.tableau.libre;
  const a = placementsLibres(L, 'x'), b = placementsLibres(L, 'x'), c = placementsLibres(L, 'y');
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
  assert.ok(a.length >= L.nombre * 0.8);
  for (let i = 0; i < a.length; i++) for (let j = 0; j < i; j++) {
    assert.ok(Math.hypot(a[i][0] - a[j][0], a[i][1] - a[j][1]) > L.ecart * L.rayon * (a[i][2] + a[j][2]) - 1e-9);
  }
});

test('arcs : la part de l\'anneau dans le disque limite', () => {
  // anneau de rayon médian 0,5 centré à 0,5 : coupé par le cercle de rayon 0,5 → cos φ ≤ (0,25 - 0,25 - 0,25) / 0,5 = -0,5
  const gram = { depart: 'A', regles: { A: [{ vars: { K: -0.5 }, appels: [{ forme: 'ARC', alpha: { fois: [Math.PI / 180, { plus: [180, { fois: [-1, { acos: { var: 'K' } }] }] }] } }] }] } };
  const r = developpe(gram, { graine: 1, seuil: 0.01 });
  assert.ok(Math.abs(r.tours[28] - Math.PI / 3) < 1e-6); // 180° - 120° = 60°
});

test('rosaces : couche chemin SVG et pétales libres', async () => {
  const { EXEMPLES } = await import('../web/modele.js');
  const m = EXEMPLES.libres, g = compile(m);
  assert.ok(g.chemins.length >= 3, 'un chemin par couche qui en dessine un');
  const r = developpePourImage(g, { graine: graineDeTexte(m.graine), largeur: 500, hauteur: 500 });
  assert.ok(r.nTours > 100 && !r.coupe);
  assert.ok(Array.from({ length: r.nTours }, (_, i) => r.tours[i * TAILLE_TOUR + 25]).some(f => f === 10), 'des formes CHEMIN');
});

test('copies identiques : exactement les mêmes formes dessinées qu\'en déroulant tout', async () => {
  const { EXEMPLES } = await import('../web/modele.js');
  const { EXEMPLES_NOEUDS, compileTableau } = await import('../web/exemples_noeuds.js');
  // appariement des tours (triées par position x), à 1e-5 près : C·M et la matrice directe diffèrent par l'arrondi
  const memes = (A, B) => {
    const tri = L => L.map(t => Array.from(t)).sort((u, v) => u[4] - v[4]);
    const a = tri(A), b = tri(B), pris = new Uint8Array(b.length);
    let j0 = 0;
    for (const t of a) {
      while (j0 < b.length && b[j0][4] < t[4] - 1e-5) j0++;
      let trouve = false;
      for (let j = j0; j < b.length && b[j][4] <= t[4] + 1e-5; j++) {
        if (pris[j] || t.some((x, k) => Math.abs(x - b[j][k]) > 1e-5 * Math.max(1, Math.abs(x)))) continue;
        pris[j] = 1; trouve = true; break;
      }
      if (!trouve) return false;
    }
    return true;
  };
  for (const [nom, gram] of [['flocon', compile(EXEMPLES.flocon)], ['pierre', compile(EXEMPLES.pierre)], ['glace', compile(EXEMPLES.glace)],
    ['fleur (nœuds)', compileTableau(EXEMPLES_NOEUDS.fleurNoeuds)]]) {
    const avec = developpe(gram, { graine: 5, seuil: 0.003 }), sans = developpe(gram, { graine: 5, seuil: 0.003, copies: false });
    const a = deroule(avec), b = deroule(sans);
    assert.equal(a.length, b.length, `${nom} : nombre de tours`);
    assert.ok(memes(a, b), `${nom} : mêmes tours`);
    assert.equal(avec.nPrims, sans.nPrims, `${nom} : formes dessinées`);
    assert.ok(avec.nTours <= sans.nTours);
    for (let i = 0; i < 4; i++) assert.ok(Math.abs(avec.boite[i] - sans.boite[i]) < 1e-5, `${nom} : cadrage`);
  }
});

test('image toujours complète : un tableau trop riche pour le plafond relève le seuil au lieu d\'être coupé', async () => {
  const { OEUVRES_NOEUDS, compileTableau } = await import('../web/exemples_noeuds.js');
  const g = compileTableau(OEUVRES_NOEUDS['3200']);
  const r = developpePourImage(g, { graine: 1, largeur: 800, hauteur: 704, maxPrims: 2e6 });
  assert.equal(r.coupe, false);
  assert.ok(r.detail > 1, 'seuil relevé');
  assert.ok(r.charge <= 1 && r.charge > 0.4, `charge ${r.charge}`);
  // la petite coquille, en haut à droite, est bien là (le développement coupé la perdait la première)
  assert.ok(r.boite[2] > 1, 'boîte complète');
  // sans plafond atteint : le seuil d'origine
  assert.equal(developpePourImage(g, { graine: 1, largeur: 200, hauteur: 176, maxPrims: 2e6 }).detail, 1);
});

test('avancement : des étapes, puis une fraction qui croît de 0 à 1', async () => {
  const { OEUVRES_NOEUDS, compileTableau } = await import('../web/exemples_noeuds.js');
  const vus = [];
  developpePourImage(compileTableau(OEUVRES_NOEUDS['3200']), { graine: 1, largeur: 400, hauteur: 352, progres: p => vus.push(p) });
  assert.ok(vus.some(p => p.etape === 'estimation'));
  const f = vus.filter(p => p.etape === 'calcul' && p.f !== null).map(p => p.f);
  assert.ok(f.length >= 3, `${f.length} points`);
  assert.ok(f.every((x, i) => x >= 0 && x <= 1 && (i === 0 || x >= f[i - 1])), 'croissante, dans [0, 1]');
  assert.ok(f.at(-1) > 0.5, `dernier point ${f.at(-1)}`);
});
