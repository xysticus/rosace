// Tests du moteur : node --test (depuis la racine du dépôt)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { developpe, developpePourImage, graineDeTexte, analyse, ajuste, couleurDeFond } from '../web/moteur.js';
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
    for (let i = 0; i < r.nTours; i++) s.add(Array.from(r.tours.subarray(i * 28, i * 28 + 6), x => x.toFixed(5)).join(','));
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
    const r = developpe(compile(m), { graine, seuil: 0.001 });
    assert.equal(r.nTours % 6, 0);
    const k = r.nTours / 6, cle = i => `${r.tours[i * 28 + 24]}/${r.tours[i * 28 + 26].toFixed(5)}`;
    for (let bras = 1; bras < 6; bras++) for (let i = 0; i < k; i++) assert.equal(cle(bras * k + i), cle(i));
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
