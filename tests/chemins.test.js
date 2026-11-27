// Tests de la géométrie des chemins : node --test tests/*.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aplatit, geometrieChemin, cheminDepuisSVG } from '../web/chemins.js';

// les triangles d'une géométrie, à l'épaisseur w : [[x, y] × 3]...
function triangles(g, w = 0) {
  const t = [];
  for (let i = 0; i < g.nSommets; i += 3) {
    t.push([0, 1, 2].map(k => { const o = (i + k) * 4, s = g.sommets; return [s[o] + s[o + 2] * w / 2, s[o + 1] + s[o + 3] * w / 2]; }));
  }
  return t;
}
const aire = (g, w) => triangles(g, w).reduce((s, [a, b, c]) => s + Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2, 0);
const couvre = (g, w, [x, y]) => triangles(g, w).some(([a, b, c]) => {
  const s1 = (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
  const s2 = (c[0] - b[0]) * (y - b[1]) - (c[1] - b[1]) * (x - b[0]);
  const s3 = (a[0] - c[0]) * (y - c[1]) - (a[1] - c[1]) * (x - c[0]);
  return (s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0);
});
const carre = (c, h) => [{ op: 'M', x: c - h, y: c - h }, { op: 'L', x: c + h, y: c - h }, { op: 'L', x: c + h, y: c + h }, { op: 'L', x: c - h, y: c + h }, { op: 'Z' }];

test('remplir : carré, carré troué (dans les deux sens), cercle en deux arcs', () => {
  assert.ok(Math.abs(aire(geometrieChemin({ operations: carre(0, 0.5) })) - 1) < 1e-9);
  const trou = carre(0, 0.25);
  assert.ok(Math.abs(aire(geometrieChemin({ operations: [...carre(0, 0.5), ...trou] })) - 0.75) < 1e-9);
  const trouInverse = [trou[0], trou[3], trou[2], trou[1], trou[4]];
  assert.ok(Math.abs(aire(geometrieChemin({ operations: [...carre(0, 0.5), ...trouInverse] })) - 0.75) < 1e-9);
  const cercle = [{ op: 'M', x: 0.5, y: 0 }, { op: 'A', rx: 0.5, ry: 0.5, x: -0.5, y: 0 }, { op: 'A', rx: 0.5, ry: 0.5, x: 0.5, y: 0 }, { op: 'Z' }];
  const g = geometrieChemin({ operations: cercle }, { tolerance: 0.0005 });
  assert.ok(Math.abs(aire(g) - Math.PI / 4) < 0.002, `aire du cercle : ${aire(g)}`);
  assert.ok(Math.hypot(...g.centre) < 1e-6);
});

test('remplir : étoile concave (aire exacte du polygone)', () => {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? 0.2 : 0.5, a = Math.PI / 2 + (i * Math.PI) / 5;
    return [r * Math.cos(a), r * Math.sin(a)];
  });
  const ops = [{ op: 'M', x: pts[0][0], y: pts[0][1] }, ...pts.slice(1).map(([x, y]) => ({ op: 'L', x, y })), { op: 'Z' }];
  let exacte = 0;
  for (let i = 0; i < 10; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % 10]; exacte += (x0 * y1 - x1 * y0) / 2; }
  assert.ok(Math.abs(aire(geometrieChemin({ operations: ops })) - Math.abs(exacte)) < 1e-6); // sommets en flottants 32 bits
});

test('aplatir : une Bézier cubique reste à moins de la tolérance de la courbe', () => {
  const c = { x0: 0, y0: 0, x1: 0, y1: 1, x2: 1, y2: 1, x: 1, y: 0 };
  const tol = 0.001;
  const [{ points }] = aplatit([{ op: 'M', x: 0, y: 0 }, { op: 'C', x1: 0, y1: 1, x2: 1, y2: 1, x: 1, y: 0 }], tol);
  const B = t => [3 * (1 - t) ** 2 * t * c.x1 + 3 * (1 - t) * t * t * c.x2 + t ** 3 * c.x, 3 * (1 - t) ** 2 * t * c.y1 + 3 * (1 - t) * t * t * c.y2 + t ** 3 * c.y];
  const distSeg = ([px, py], [ax, ay], [bx, by]) => {
    const dx = bx - ax, dy = by - ay, u = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(px - ax - u * dx, py - ay - u * dy);
  };
  for (let t = 0; t <= 1; t += 0.01) {
    const p = B(t), d = Math.min(...points.slice(1).map((q, i) => distSeg(p, points[i], q)));
    assert.ok(d <= tol * 1.5, `écart ${d} à t = ${t}`);
  }
  assert.deepEqual(points.at(-1), [1, 0]);
});

test('tracer : aire d\'un segment selon l\'extrémité', () => {
  const seg = [{ op: 'M', x: 0, y: 0 }, { op: 'L', x: 1, y: 0 }];
  const w = 0.1;
  assert.ok(Math.abs(aire(geometrieChemin({ operations: seg, mode: 'tracer', extremite: 'plate' }), w) - 0.1) < 1e-9);
  assert.ok(Math.abs(aire(geometrieChemin({ operations: seg, mode: 'tracer', extremite: 'carree' }), w) - 0.11) < 1e-9);
  const ronde = aire(geometrieChemin({ operations: seg, mode: 'tracer', extremite: 'arrondie' }), w);
  assert.ok(Math.abs(ronde - (0.1 + Math.PI * 0.05 ** 2)) < 0.0002, `arrondie : ${ronde}`);
});

test('tracer : coins en onglet, arrondis, en biseau (couverture des points)', () => {
  const w = 0.1, coin = [0.5 + 0.045, 0.5 + 0.045], arrondi = [0.5 + 0.03, 0.5 + 0.03];
  const ch = jointure => geometrieChemin({ operations: carre(0, 0.5), mode: 'tracer', jointure });
  assert.ok(couvre(ch('onglet'), w, coin), 'onglet : le coin est plein');
  assert.ok(!couvre(ch('biseau'), w, coin), 'biseau : le coin est coupé');
  assert.ok(!couvre(ch('arrondie'), w, coin) && couvre(ch('arrondie'), w, arrondi), 'arrondie : entre les deux');
  for (const j of ['onglet', 'biseau', 'arrondie']) {
    assert.ok(couvre(ch(j), w, [0, 0.5]) && couvre(ch(j), w, [0, 0.54]) && !couvre(ch(j), w, [0, 0.56]) && !couvre(ch(j), w, [0, 0]), j);
  }
});

test('import SVG : absolu, relatif, H V, drapeaux d\'arc collés, S et T, recadrage', () => {
  const a = cheminDepuisSVG('M0 0 H10 V10 H0 Z'), b = cheminDepuisSVG('m 0,0 l 10 0 l0 10 h-10 z');
  assert.deepEqual(a.map(o => o.op), ['M', 'L', 'L', 'L', 'Z']);
  for (const [o, p] of a.slice(0, 4).map((o, i) => [o, b[i]])) { assert.ok(Math.abs(o.x - p.x) < 1e-12 && Math.abs(o.y - p.y) < 1e-12); }
  assert.ok(Math.abs(aire(geometrieChemin({ operations: a })) - 1) < 1e-9, 'recadré dans le carré unité');
  assert.equal(a[0].x, -0.5); assert.equal(a[0].y, 0.5); // (0, 0) en haut à gauche en SVG
  const s = cheminDepuisSVG('M0 0 C 0 10 10 10 10 0 S 20 -10 20 0', { recadre: false });
  assert.deepEqual([s[2].x1, s[2].y1], [10, -10], 'S : contrôle reflété');
  const t = cheminDepuisSVG('M0 0 Q 5 10 10 0 T 20 0', { recadre: false });
  assert.deepEqual([t[2].x1, t[2].y1], [15, -10], 'T : contrôle reflété');
  const arc = cheminDepuisSVG('M0 0a5 5 0 1010 0', { recadre: false });
  assert.equal(arc[1].op, 'A'); assert.equal(arc[1].grand, true); assert.equal(arc[1].x, 10);
});

test('import SVG : un arc à balayage 1 passe au-dessus à l\'écran (y vers le haut après import)', () => {
  // en SVG (y vers le bas), de (0,0) à (2,0), balayage 1 : sens horaire à l'écran, l'arc passe par le haut de l'écran
  const ops = cheminDepuisSVG('M0 0 A1 1 0 0 1 2 0');
  const [{ points }] = aplatit(ops, 0.001);
  const milieu = points[Math.floor(points.length / 2)];
  assert.ok(milieu[1] > 0.1, `le milieu de l'arc doit être en haut : y = ${milieu[1]}`);
});

test('remplir : un anneau en deux cercles d\'arcs (comme Inkscape), aire π(R² − r²)', () => {
  const g = geometrieChemin({ operations: cheminDepuisSVG('M 100 50 A 50 50 0 1 1 0 50 A 50 50 0 1 1 100 50 Z M 80 50 A 30 30 0 1 0 20 50 A 30 30 0 1 0 80 50 Z') },
    { tolerance: 0.0003 });
  const attendue = Math.PI * (0.5 ** 2 - 0.3 ** 2);
  assert.ok(Math.abs(aire(g) - attendue) < 0.002, `aire ${aire(g)} au lieu de ${attendue}`);
});
