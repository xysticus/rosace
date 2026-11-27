// Les groupes de symétrie : fermeture de chaque table d'opérations (à une translation du réseau près), nombres d'opérations.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAPIERS_PEINTS, FRISES, reseau, matriceOp } from '../web/symetries.js';

const compose = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
// une translation est-elle dans le réseau (combinaison entière de a et b) ?
function dansReseau([x, y], { a, b }) {
  const det = a[0] * b[1] - a[1] * b[0];
  const u = (x * b[1] - y * b[0]) / det, v = (a[0] * y - a[1] * x) / det;
  return Math.abs(u - Math.round(u)) < 1e-9 && Math.abs(v - Math.round(v)) < 1e-9;
}
function ferme(ops, R) {
  const M = ops.map(o => matriceOp(o, R));
  for (const p of M) for (const q of M) {
    const c = compose(p, q);
    const trouve = M.some(m => [0, 1, 2, 3].every(i => Math.abs(m[i] - c[i]) < 1e-9) && dansReseau([c[4] - m[4], c[5] - m[5]], R));
    if (!trouve) return false;
  }
  return true;
}

test('les 17 papiers peints : tables fermées, nombres d\'opérations', () => {
  const attendu = { p1: 1, p2: 2, pm: 2, pg: 2, cm: 4, pmm: 4, pmg: 4, pgg: 4, cmm: 8, p4: 4, p4m: 8, p4g: 8, p3: 3, p3m1: 6, p31m: 6, p6: 6, p6m: 12 };
  assert.equal(Object.keys(PAPIERS_PEINTS).length, 17);
  for (const [nom, g] of Object.entries(PAPIERS_PEINTS)) {
    assert.equal(g.ops.length, attendu[nom], nom);
    assert.ok(ferme(g.ops, reseau(g.reseau, 1, 0.7, 75)), `${nom} n'est pas fermé`);
  }
});

test('les 7 frises : tables fermées (période 1 en x)', () => {
  assert.equal(Object.keys(FRISES).length, 7);
  const R = { a: [1, 0], b: [0, 1e6] }; // pas de période en y
  for (const [nom, g] of Object.entries(FRISES)) assert.ok(ferme(g.ops, R), `${nom} n'est pas fermée`);
});

test('p3m1 et p31m : les centres d\'ordre 3 sur les miroirs, ou non', () => {
  const R = reseau('hexagone', 1);
  const centre3 = [0.5, Math.sqrt(3) / 6]; // centre du triangle du réseau
  const surUnMiroir = g => PAPIERS_PEINTS[g].ops.filter(o => o.m).some(o => {
    const m = matriceOp(o, R), x = m[0] * centre3[0] + m[2] * centre3[1] + m[4], y = m[1] * centre3[0] + m[3] * centre3[1] + m[5];
    return Math.hypot(x - centre3[0], y - centre3[1]) < 1e-9;
  });
  assert.ok(surUnMiroir('p3m1')); assert.ok(!surUnMiroir('p31m'));
});

test('tuile périodique : le motif décalé d\'une période retombe sur lui-même ; pas de tuile pour un réseau oblique', async () => {
  const { tuileDuPavage } = await import('../web/symetries.js');
  const { OEUVRES, compile } = await import('../web/modele.js');
  const { developpePourImage, graineDeTexte, deroule } = await import('../web/moteur.js');
  assert.equal(tuileDuPavage({ groupe: 'p2', a: 1, b: 1, angle: 70 }), null);
  assert.deepEqual(tuileDuPavage({ groupe: 'p2', a: 1, b: 0.8, angle: 90 }), { largeur: 1, hauteur: 0.8 });
  for (const groupe of ['p4g', 'p6m', 'cmm', 'pg']) {
    const m = structuredClone(OEUVRES['3174']);
    m.medaillon.echelle = 0.4;
    m.tableau.disposition = 'pavage';
    m.tableau.pavage = { groupe, a: 1, b: 0.8, angle: 70, colonnes: 3, lignes: 3, identiques: true, tuile: true };
    const g = compile(m), t = tuileDuPavage(m.tableau.pavage);
    assert.deepEqual(g.cadre, [-t.largeur / 2, -t.hauteur / 2, t.largeur / 2, t.hauteur / 2], groupe);
    const r = developpePourImage(g, { graine: graineDeTexte('t'), largeur: 200, hauteur: Math.round(200 * g.format) });
    const centres = deroule(r).filter(x => x[24] > 1).map(x => [x[4], x[5]]);
    const cle = ([x, y]) => `${Math.round(x * 1000)},${Math.round(y * 1000)}`;
    const ensemble = new Set(centres.map(cle));
    // toute tour dont le centre est dans la tuile a sa sœur une période plus loin (dans les deux directions)
    const dedans = centres.filter(([x, y]) => Math.abs(x) < t.largeur / 2 && Math.abs(y) < t.hauteur / 2);
    assert.ok(dedans.length > 10, groupe);
    for (const [x, y] of dedans) {
      assert.ok(ensemble.has(cle([x + t.largeur, y])) && ensemble.has(cle([x, y + t.hauteur])), `${groupe} : (${x}, ${y}) sans sa sœur`);
    }
  }
});
