// Les groupes de symétrie du plan : les 17 groupes de papier peint et les 7 groupes de frise. Voir etude_chemins_symetries.md.
//
// Un groupe : son réseau (les vecteurs a et b, d'après les longueurs A, B et l'angle γ quand il est libre) et les opérations
// d'une maille. Une opération : x ↦ T + R(r)·[miroir]·x, où le miroir (m) est la réflexion d'axe horizontal (y ↦ -y), r un angle
// en degrés et T = u·a + v·b (u, v en fractions du réseau). Une réflexion d'axe d'angle φ s'écrit r = 2φ avec miroir.

const op = (r = 0, m = false, u = 0, v = 0) => ({ r, m, u, v });
const rotations = (n, m = false) => Array.from({ length: n }, (_, k) => op((360 * k) / n, m));
const diedre = n => [...rotations(n), ...Array.from({ length: n }, (_, k) => op((360 * k) / n, true))];
const centre = ops => [...ops, ...ops.map(o => ({ ...o, u: o.u + 0.5, v: o.v + 0.5 }))]; // réseau centré : la maille et son centre

// réseau : 'oblique' (A, B, γ libres), 'rectangle' (A, B), 'carre' (A), 'hexagone' (A, γ = 120°)
export const PAPIERS_PEINTS = {
  p1: { nom: 'p1 (translations seules)', reseau: 'oblique', ops: [op()] },
  p2: { nom: 'p2 (demi-tours)', reseau: 'oblique', ops: rotations(2) },
  pm: { nom: 'pm (miroirs parallèles)', reseau: 'rectangle', ops: [op(), op(180, true)] },
  pg: { nom: 'pg (symétries glissées)', reseau: 'rectangle', ops: [op(), op(180, true, 0, 0.5)] },
  cm: { nom: 'cm (miroirs, réseau centré)', reseau: 'rectangle', ops: centre([op(), op(180, true)]) },
  pmm: { nom: 'pmm (miroirs en croix)', reseau: 'rectangle', ops: diedre(2) },
  pmg: { nom: 'pmg (miroirs et glissées)', reseau: 'rectangle', ops: [op(), op(180), op(180, true, 0.5, 0), op(0, true, 0.5, 0)] },
  pgg: { nom: 'pgg (glissées en croix)', reseau: 'rectangle', ops: [op(), op(180), op(180, true, 0.5, 0.5), op(0, true, 0.5, 0.5)] },
  cmm: { nom: 'cmm (miroirs en croix, réseau centré)', reseau: 'rectangle', ops: centre(diedre(2)) },
  p4: { nom: 'p4 (quarts de tour)', reseau: 'carre', ops: rotations(4) },
  p4m: { nom: 'p4m (carré, miroirs)', reseau: 'carre', ops: diedre(4) },
  p4g: { nom: 'p4g (quarts de tour, miroirs décalés)', reseau: 'carre', ops: [...rotations(4), ...rotations(4).map(o => op(o.r - 90, true, 0.5, 0.5))] },
  p3: { nom: 'p3 (tiers de tour)', reseau: 'hexagone', ops: rotations(3) },
  p3m1: { nom: 'p3m1 (tiers de tour, centres sur les miroirs)', reseau: 'hexagone', ops: [...rotations(3), ...rotations(3).map(o => op(o.r + 60, true))] },
  p31m: { nom: 'p31m (tiers de tour, miroirs entre les centres)', reseau: 'hexagone', ops: [...rotations(3), ...rotations(3, true)] },
  p6: { nom: 'p6 (sixièmes de tour)', reseau: 'hexagone', ops: rotations(6) },
  p6m: { nom: 'p6m (hexagone, miroirs)', reseau: 'hexagone', ops: diedre(6) },
};

// Frises : un motif répété le long de l'axe x, de période A ; la bande est symétrique autour de y = 0.
export const FRISES = {
  p111: { nom: 'translations seules', ops: [op()] },
  p1a1: { nom: 'symétrie glissée', ops: [op(), op(0, true, 0.5)] },
  pm11: { nom: 'miroirs verticaux', ops: [op(), op(180, true)] },
  p1m1: { nom: 'miroir horizontal', ops: [op(), op(0, true)] },
  p112: { nom: 'demi-tours', ops: [op(), op(180)] },
  pma2: { nom: 'demi-tours et miroirs verticaux', ops: [op(), op(180), op(180, true, 0.5), op(0, true, 0.5)] },
  pmm2: { nom: 'miroirs en croix', ops: [op(), op(180), op(180, true), op(0, true)] },
};

// Les vecteurs du réseau.
export function reseau(nomReseau, A, B = A, gamma = 90) {
  const g = nomReseau === 'hexagone' ? 120 : nomReseau === 'oblique' ? gamma : 90;
  const b = nomReseau === 'carre' || nomReseau === 'hexagone' ? A : B;
  return { a: [A, 0], b: [b * Math.cos((g * Math.PI) / 180), b * Math.sin((g * Math.PI) / 180)] };
}

// Une opération en matrice affine [a b c d e f] (x' = a x + c y + e, y' = b x + d y + f), dans un réseau donné.
export function matriceOp(o, { a, b }) {
  const c = Math.cos((o.r * Math.PI) / 180), s = Math.sin((o.r * Math.PI) / 180), m = o.m ? -1 : 1;
  return [c, s, -s * m, c * m, o.u * a[0] + o.v * b[0], o.u * a[1] + o.v * b[1]];
}

// Les opérations d'une maille, choisies par le rang de la copie (#i) dans une répétition : un ajustement du moteur
// (translation, rotation, miroir par l'échelle [1, -1]).
export function operationsParIndice(ops, R) {
  const M = ops.map(o => ({ o, m: matriceOp(o, R) })), i = { var: '#i' };
  return {
    x: { indice: M.map(k => k.m[4]), i }, y: { indice: M.map(k => k.m[5]), i },
    r: { indice: M.map(k => k.o.r), i }, s: [1, { indice: M.map(k => (k.o.m ? -1 : 1)), i }],
  };
}

// La disposition « pavage » d'un tableau : colonnes × lignes mailles du groupe, chacune portant ses copies de la règle `regle`.
export function reglesPavage(P, regle) {
  const g = PAPIERS_PEINTS[P.groupe] ?? PAPIERS_PEINTS.p4m;
  const { a, b } = reseau(g.reseau, P.a, P.b, P.angle);
  const meme = P.identiques ? { memeGraine: true } : {};
  // tuile : assez de mailles tout autour pour que tout ce qui touche la tuile soit dessiné
  const nc = P.tuile ? Math.max(P.colonnes, 9) : P.colonnes, nl = P.tuile ? Math.max(P.lignes, 9) : P.lignes;
  const dA = -0.5 * (nc - 1), dB = -0.5 * (nl - 1);
  return {
    START: [{ appels: [{ regle: 'rangee', repete: { n: nc, t: { x: a[0], y: a[1] }, ...meme },
      avant: { x: dA * a[0] + dB * b[0], y: dA * a[1] + dB * b[1] } }] }],
    rangee: [{ appels: [{ regle: 'maille', repete: { n: nl, t: { x: b[0], y: b[1] }, ...meme } }] }],
    maille: [{ appels: [{ regle, repete: { n: g.ops.length, t: {}, ...meme }, t: operationsParIndice(g.ops, { a, b }) }] }],
  };
}

// La tuile périodique d'un pavage : un rectangle qui se raccorde sans couture à ses voisins (largeur, hauteur), ou null si le
// réseau n'a pas de période rectangulaire (oblique, sauf à angle droit). Hexagone : A × A√3 (a et 2b + a).
export function tuileDuPavage(P) {
  const g = PAPIERS_PEINTS[P.groupe];
  if (!g) return null;
  if (g.reseau === 'oblique' && Math.abs(P.angle - 90) > 1e-9) return null;
  if (g.reseau === 'hexagone') return { largeur: P.a, hauteur: P.a * Math.sqrt(3) };
  if (g.reseau === 'carre') return { largeur: P.a, hauteur: P.a };
  return { largeur: P.a, hauteur: P.b };
}

// Le cadre et le format d'une tuile (pour la grammaire), ou {} si pas de tuile.
export function cadreTuile(P) {
  const t = P?.tuile ? tuileDuPavage(P) : null;
  return t ? { cadre: [-t.largeur / 2, -t.hauteur / 2, t.largeur / 2, t.hauteur / 2], format: t.hauteur / t.largeur, marge: 0 } : {};
}
