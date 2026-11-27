// Tests du moteur : node --test (depuis la racine du dépôt)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { developpe, developpePourImage, graineDeTexte, analyse, ajuste, couleurDeFond } from '../web/moteur.js';
import { PREREGLAGES } from '../web/prereglages.js';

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
  assert.deepEqual(Object.keys(analyse(PREREGLAGES['3174'])).sort(), ['little_tower', 'tower']);
  assert.deepEqual(Object.keys(analyse(PREREGLAGES['3175'])).sort(),
    ['little_tower', 'little_tower_round', 'tower', 'tower_round']);
  assert.equal(analyse(PREREGLAGES['3189']).tower.P[0], 1.1); // TRIANGLE [s 1.1]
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
  const attendu = { 1550: 1250610, 3174: 1210952, 3175: 2304750, 3182: 1123872, 3189: 1716078 };
  for (const [id, n] of Object.entries(attendu)) {
    const r = developpePourImage(PREREGLAGES[id], { graine: graineDeTexte(id), largeur: 800, hauteur: 800 });
    assert.equal(r.nPrims, n, id);
    assert.ok(!r.coupe);
  }
});
