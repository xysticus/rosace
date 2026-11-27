// Les chemins (CFDG : path, MOVETO, LINETO, ARCTO, CURVETO, CLOSEPOLY, FILL, STROKE ; SVG : M L H V Q T C S A Z) : géométrie pure,
// sans affichage. Voir etude_chemins_symetries.md.
//
// Un chemin : { operations: [...], mode: 'remplir' | 'tracer', epaisseur, jointure, extremite, limiteOnglet }
//   operations, en coordonnées absolues :
//     { op: 'M', x, y }  { op: 'L', x, y }  { op: 'Q', x1, y1, x, y }  { op: 'C', x1, y1, x2, y2, x, y }
//     { op: 'A', rx, ry, angle, grand, horaire, x, y }  { op: 'Z' }
//     (horaire : l'arc tourne dans le sens des aiguilles d'une montre, à l'écran, y vers le haut)
//   jointure : 'onglet' | 'arrondie' | 'biseau' ; extremite : 'plate' | 'arrondie' | 'carree'
//
// geometrieChemin() renvoie des triangles dont chaque sommet est [cx, cy, ox, oy] : le sommet dessiné est c + o × épaisseur/2.
// Pour un remplissage, o = 0 ; pour un trait, c est sur la ligne médiane et o un décalage (en demi-épaisseurs) : l'épaisseur se
// règle donc au dessin, sans refaire le découpage (et une tour peut amincir le trait, comme un anneau).

// --- aplatir : les courbes en lignes brisées --------------------------------------------------------------------------------

// Bézier quadratique ou cubique : subdivision tant que la courbe s'écarte de sa corde de plus que la tolérance.
function bezier(points, p, tol, prof = 0) {
  const n = p.length - 1, [x0, y0] = p[0], [x1, y1] = p[n];
  const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1e-12;
  const ecart = Math.max(...p.slice(1, n).map(([x, y]) => Math.abs((x - x0) * dy - (y - y0) * dx) / l));
  if (ecart <= tol || prof > 16) { points.push([x1, y1]); return; }
  // de Casteljau au milieu
  const niveaux = [p];
  while (niveaux.at(-1).length > 1) {
    const q = niveaux.at(-1);
    niveaux.push(q.slice(1).map((b, i) => [(q[i][0] + b[0]) / 2, (q[i][1] + b[1]) / 2]));
  }
  const gauche = niveaux.map(q => q[0]), droite = niveaux.map(q => q.at(-1)).reverse();
  bezier(points, gauche, tol, prof + 1);
  bezier(points, droite, tol, prof + 1);
}

// Arc SVG (extrémités) → centre, angles (algorithme de la recommandation SVG, annexe F.6.5), puis points.
function arc(points, [x1, y1], { rx, ry, angle = 0, grand = false, horaire = false, x: x2, y: y2 }, tol) {
  if (x1 === x2 && y1 === y2) return;
  rx = Math.abs(rx); ry = Math.abs(ry);
  if (!rx || !ry) { points.push([x2, y2]); return; }
  const phi = (angle * Math.PI) / 180, c = Math.cos(phi), s = Math.sin(phi);
  const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
  const xp = c * dx + s * dy, yp = -s * dx + c * dy;
  const lambda = (xp * xp) / (rx * rx) + (yp * yp) / (ry * ry);
  if (lambda > 1) { rx *= Math.sqrt(lambda); ry *= Math.sqrt(lambda); }
  const num = rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp, den = rx * rx * yp * yp + ry * ry * xp * xp;
  const fS = !horaire; // sens trigonométrique (angle croissant, y vers le haut)
  const k = (grand === fS ? -1 : 1) * Math.sqrt(Math.max(0, num / den));
  const cxp = (k * rx * yp) / ry, cyp = (-k * ry * xp) / rx;
  const cx = c * cxp - s * cyp + (x1 + x2) / 2, cy = s * cxp + c * cyp + (y1 + y2) / 2;
  const ang = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const t1 = ang(1, 0, (xp - cxp) / rx, (yp - cyp) / ry);
  let dt = ang((xp - cxp) / rx, (yp - cyp) / ry, (-xp - cxp) / rx, (-yp - cyp) / ry);
  if (!fS && dt > 0) dt -= 2 * Math.PI;
  if (fS && dt < 0) dt += 2 * Math.PI;
  const r = Math.max(rx, ry), pas = 2 * Math.acos(Math.max(-1, Math.min(1, 1 - tol / r))) || 0.1;
  const n = Math.max(2, Math.ceil(Math.abs(dt) / pas));
  for (let i = 1; i <= n; i++) {
    const t = t1 + (dt * i) / n, ex = rx * Math.cos(t), ey = ry * Math.sin(t);
    points.push(i === n ? [x2, y2] : [c * ex - s * ey + cx, s * ex + c * ey + cy]);
  }
}

// Les sous-chemins aplatis : [{ points: [[x, y], ...], ferme }].
export function aplatit(operations, tol = 0.002) {
  const sous = [];
  let courant = null, pos = [0, 0], debut = [0, 0];
  const nouveau = () => { courant = { points: [[...pos]], ferme: false }; sous.push(courant); };
  for (const o of operations) {
    if (o.op === 'M') { pos = [o.x, o.y]; debut = [...pos]; nouveau(); continue; }
    if (!courant) nouveau();
    if (o.op === 'L') courant.points.push([o.x, o.y]);
    else if (o.op === 'Q') bezier(courant.points, [pos, [o.x1, o.y1], [o.x, o.y]], tol);
    else if (o.op === 'C') bezier(courant.points, [pos, [o.x1, o.y1], [o.x2, o.y2], [o.x, o.y]], tol);
    else if (o.op === 'A') arc(courant.points, pos, o, tol);
    else if (o.op === 'Z') { courant.ferme = true; pos = [...debut]; courant = null; continue; }
    else throw new Error(`opération de chemin inconnue : ${o.op}`);
    pos = [o.x, o.y];
  }
  // points répétés retirés ; un sous-chemin fermé ne répète pas son premier point
  for (const c of sous) {
    c.points = c.points.filter((p, i, t) => i === 0 || Math.hypot(p[0] - t[i - 1][0], p[1] - t[i - 1][1]) > 1e-12);
    if (c.ferme && c.points.length > 1 && Math.hypot(c.points[0][0] - c.points.at(-1)[0], c.points[0][1] - c.points.at(-1)[1]) <= 1e-12) c.points.pop();
  }
  return sous.filter(c => c.points.length > 1);
}

// --- remplir : découpage en triangles (méthode des oreilles, trous en règle pair-impair) ------------------------------------

const aireSignee = p => { let a = 0; for (let i = 0; i < p.length; i++) { const [x0, y0] = p[i], [x1, y1] = p[(i + 1) % p.length]; a += x0 * y1 - x1 * y0; } return a / 2; };
function dedans([x, y], p) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i], [xj, yj] = p[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
const croix = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
function dansTriangle(p, a, b, c) {
  const e = 1e-12;
  return croix(a, b, p) > e && croix(b, c, p) > e && croix(c, a, p) > e;
}

// Relier un trou au contour extérieur par un pont (comme earcut), pour n'avoir qu'un polygone simple à découper.
function relie(exterieur, trou) {
  let im = 0;
  for (let i = 1; i < trou.length; i++) if (trou[i][0] > trou[im][0]) im = i;
  const M = trou[im];
  let meilleur = Infinity, ip = -1;
  for (let i = 0; i < exterieur.length; i++) {
    const a = exterieur[i], b = exterieur[(i + 1) % exterieur.length];
    if ((a[1] > M[1]) === (b[1] > M[1]) || a[1] === b[1]) continue;
    const x = a[0] + ((M[1] - a[1]) * (b[0] - a[0])) / (b[1] - a[1]);
    if (x >= M[0] && x < meilleur) { meilleur = x; ip = a[0] > b[0] ? i : (i + 1) % exterieur.length; }
  }
  if (ip < 0) return exterieur; // trou hors du contour : ignoré
  // un autre sommet de l'extérieur dans le triangle (M, I, P) masquerait P : on prend le plus proche du rayon
  const I = [meilleur, M[1]], P = exterieur[ip];
  let angleMin = Infinity;
  for (let i = 0; i < exterieur.length; i++) {
    const v = exterieur[i];
    if (i === ip || !(dansTriangle(v, M, I, P) || dansTriangle(v, M, P, I))) continue;
    const a = Math.abs(Math.atan2(v[1] - M[1], v[0] - M[0]));
    if (a < angleMin || (a === angleMin && v[0] < exterieur[ip][0])) { angleMin = a; ip = i; }
  }
  const tour = [...trou.slice(im), ...trou.slice(0, im), M];
  return [...exterieur.slice(0, ip + 1), ...tour, exterieur[ip], ...exterieur.slice(ip + 1)];
}

function oreilles(poly, sortie) {
  const idx = poly.map((_, i) => i);
  let garde = 0;
  while (idx.length > 3 && garde++ < 100000) {
    let coupe = false;
    for (let k = 0; k < idx.length; k++) {
      const a = poly[idx[(k + idx.length - 1) % idx.length]], b = poly[idx[k]], c = poly[idx[(k + 1) % idx.length]];
      if (croix(a, b, c) <= 1e-14) continue; // sommet rentrant (ou plat)
      let oreille = true;
      for (const j of idx) {
        const p = poly[j];
        if (p === a || p === b || p === c || (p[0] === a[0] && p[1] === a[1]) || (p[0] === b[0] && p[1] === b[1]) || (p[0] === c[0] && p[1] === c[1])) continue;
        if (dansTriangle(p, a, b, c)) { oreille = false; break; }
      }
      if (!oreille) continue;
      sortie.push(a, b, c);
      idx.splice(k, 1);
      coupe = true;
      break;
    }
    if (!coupe) { // polygone dégénéré (auto-intersections) : on retire un sommet plat pour avancer
      const k = idx.findIndex((_, k2) => croix(poly[idx[(k2 + idx.length - 1) % idx.length]], poly[idx[k2]], poly[idx[(k2 + 1) % idx.length]]) <= 1e-14);
      idx.splice(k >= 0 ? k : 0, 1);
    }
  }
  if (idx.length === 3 && croix(poly[idx[0]], poly[idx[1]], poly[idx[2]]) > 1e-14) sortie.push(poly[idx[0]], poly[idx[1]], poly[idx[2]]);
}

// Triangles d'un remplissage : les contours de profondeur paire sont pleins, ceux de profondeur impaire sont des trous.
export function remplit(sousChemins) {
  const contours = sousChemins.map(c => c.points).filter(p => p.length >= 3 && Math.abs(aireSignee(p)) > 1e-14);
  const profondeur = contours.map((p, i) => contours.filter((q, j) => j !== i && dedans(p[0], q)).length);
  const triangles = [];
  contours.forEach((p, i) => {
    if (profondeur[i] % 2) return;
    let ext = aireSignee(p) > 0 ? p : [...p].reverse(); // extérieur dans le sens direct
    const trous = contours.filter((q, j) => profondeur[j] === profondeur[i] + 1 && dedans(q[0], p))
      .map(q => (aireSignee(q) < 0 ? q : [...q].reverse()))
      .sort((a, b) => Math.max(...b.map(v => v[0])) - Math.max(...a.map(v => v[0])));
    for (const t of trous) ext = relie(ext, t);
    oreilles(ext, triangles);
  });
  return triangles;
}

// --- tracer : bandes, jointures, extrémités ---------------------------------------------------------------------------------

// Sommets [c, o] : le point de la ligne médiane et le décalage en demi-épaisseurs.
export function trace(sousChemins, { jointure = 'onglet', extremite = 'plate', limiteOnglet = 4, pasArrondi = Math.PI / 12 } = {}) {
  const tri = [];
  const T = (c, o1, o2, o3) => { tri.push([c, o1], [c, o2], [c, o3]); };
  const quad = (p, q, n) => {
    const m = [-n[0], -n[1]];
    tri.push([p, n], [p, m], [q, n], [q, n], [p, m], [q, m]);
  };
  const eventailOff = (c, a0, a1) => { // offsets unitaires de l'angle a0 à a1
    const n = Math.max(1, Math.ceil(Math.abs(a1 - a0) / pasArrondi));
    for (let i = 0; i < n; i++) {
      const u = a0 + ((a1 - a0) * i) / n, v = a0 + ((a1 - a0) * (i + 1)) / n;
      T(c, [0, 0], [Math.cos(u), Math.sin(u)], [Math.cos(v), Math.sin(v)]);
    }
  };
  for (const { points, ferme } of sousChemins) {
    const p = points, n = p.length, nSeg = ferme ? n : n - 1;
    if (nSeg < 1) continue;
    const dir = i => { const a = p[i], b = p[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
    const nor = t => [-t[1], t[0]];
    for (let i = 0; i < nSeg; i++) quad(p[i], p[(i + 1) % n], nor(dir(i)));
    // jointures aux sommets intérieurs (et à tous, si fermé)
    for (let i = ferme ? 0 : 1; i < (ferme ? n : n - 1); i++) {
      const t1 = dir((i - 1 + n) % n), t2 = dir(i), cr = t1[0] * t2[1] - t1[1] * t2[0], pr = t1[0] * t2[0] + t1[1] * t2[1];
      if (Math.abs(cr) < 1e-12 && pr > 0) continue; // tout droit
      const s = cr > 0 ? -1 : 1; // côté extérieur du virage
      const a = nor(t1).map(x => x * s), b = nor(t2).map(x => x * s);
      if (jointure === 'arrondie') {
        let a0 = Math.atan2(a[1], a[0]), a1 = Math.atan2(b[1], b[0]);
        if (s > 0 && a1 > a0) a1 -= 2 * Math.PI; // virage à droite : on tourne en sens indirect côté gauche
        if (s < 0 && a1 < a0) a1 += 2 * Math.PI;
        eventailOff(p[i], a0, a1);
      } else {
        const d = 1 + (a[0] * b[0] + a[1] * b[1]);
        const m = d > 1e-9 ? [(a[0] + b[0]) / d, (a[1] + b[1]) / d] : null;
        if (jointure === 'onglet' && m && Math.hypot(...m) <= limiteOnglet) { T(p[i], [0, 0], a, m); T(p[i], [0, 0], m, b); }
        else T(p[i], [0, 0], a, b); // biseau (ou onglet trop long)
      }
    }
    if (!ferme) { // extrémités
      for (const [c, t] of [[p[0], dir(0).map(x => -x)], [p[n - 1], dir(n - 2)]]) {
        const nn = nor(t);
        if (extremite === 'carree') { // le trait prolongé d'une demi-épaisseur
          const m = [-nn[0], -nn[1]], a = [nn[0] + t[0], nn[1] + t[1]], b = [m[0] + t[0], m[1] + t[1]];
          tri.push([c, nn], [c, m], [c, a], [c, a], [c, m], [c, b]);
        }
        else if (extremite === 'arrondie') { const a0 = Math.atan2(nn[1], nn[0]); eventailOff(c, a0, a0 - Math.PI); }
      }
    }
  }
  return tri;
}

// --- la géométrie d'un chemin -----------------------------------------------------------------------------------------------

export function geometrieChemin(chemin, { tolerance = 0.002 } = {}) {
  const sous = aplatit(chemin.operations, tolerance);
  const sommets = chemin.mode === 'tracer'
    ? trace(sous, chemin).map(([c, o]) => [c[0], c[1], o[0], o[1]])
    : remplit(sous).map(([x, y]) => [x, y, 0, 0]);
  const tous = sous.flatMap(c => c.points);
  const boite = tous.length ? [Math.min(...tous.map(p => p[0])), Math.min(...tous.map(p => p[1])), Math.max(...tous.map(p => p[0])), Math.max(...tous.map(p => p[1]))] : [0, 0, 0, 0];
  // centre de gravité de la surface remplie (ou des points, pour un trait)
  let ax = 0, ay = 0, aa = 0;
  for (let i = 0; i + 2 < sommets.length; i += 3) {
    const [a, b, c] = [sommets[i], sommets[i + 1], sommets[i + 2]];
    const ar = ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
    ax += ar * (a[0] + b[0] + c[0]) / 3; ay += ar * (a[1] + b[1] + c[1]) / 3; aa += ar;
  }
  const centre = chemin.mode !== 'tracer' && Math.abs(aa) > 1e-14 ? [ax / aa, ay / aa]
    : [(boite[0] + boite[2]) / 2, (boite[1] + boite[3]) / 2];
  return { sommets: new Float32Array(sommets.flat()), nSommets: sommets.length, boite, centre };
}

// --- import d'un chemin SVG (attribut d) ------------------------------------------------------------------------------------

// Traduit `d` en opérations absolues (M L Q C A Z) ; H, V deviennent L ; S et T, des C et Q au point de contrôle reflété.
// Avec `recadre`, le chemin est centré et mis à l'échelle dans le carré unité ([-0,5 ; 0,5]), et retourné verticalement
// (en SVG, y descend ; ici, il monte).
export function cheminDepuisSVG(d, { recadre = true } = {}) {
  let i = 0;
  const blanc = () => { while (i < d.length && /[\s,]/.test(d[i])) i++; };
  const nombre = () => {
    blanc();
    const m = /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?/.exec(d.slice(i));
    if (!m) throw new Error(`chemin SVG : nombre attendu à la position ${i}`);
    i += m[0].length;
    return Number(m[0]);
  };
  const drapeau = () => { blanc(); const c = d[i++]; if (c !== '0' && c !== '1') throw new Error(`chemin SVG : drapeau 0 ou 1 attendu à la position ${i - 1}`); return c === '1'; };
  const ops = [];
  let cmd = null, x = 0, y = 0, x0 = 0, y0 = 0, ctrl = null, ctrlQ = null;
  while (true) {
    blanc();
    if (i >= d.length) break;
    if (/[a-zA-Z]/.test(d[i])) cmd = d[i++];
    else if (!cmd) throw new Error('chemin SVG : il doit commencer par une commande (M)');
    const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase();
    const px = v => (rel ? x + v : v), py = v => (rel ? y + v : v);
    let pc = null, pq = null;
    if (C === 'M') { x = px(nombre()); y = py(nombre()); x0 = x; y0 = y; ops.push({ op: 'M', x, y }); cmd = rel ? 'l' : 'L'; }
    else if (C === 'L') { x = px(nombre()); y = py(nombre()); ops.push({ op: 'L', x, y }); }
    else if (C === 'H') { x = px(nombre()); ops.push({ op: 'L', x, y }); }
    else if (C === 'V') { y = py(nombre()); ops.push({ op: 'L', x, y }); }
    else if (C === 'C' || C === 'S') {
      let x1, y1;
      if (C === 'C') { x1 = px(nombre()); y1 = py(nombre()); } else { [x1, y1] = ctrl ? [2 * x - ctrl[0], 2 * y - ctrl[1]] : [x, y]; }
      const x2 = px(nombre()), y2 = py(nombre()), xe = px(nombre()), ye = py(nombre());
      ops.push({ op: 'C', x1, y1, x2, y2, x: xe, y: ye }); pc = [x2, y2]; x = xe; y = ye;
    } else if (C === 'Q' || C === 'T') {
      let x1, y1;
      if (C === 'Q') { x1 = px(nombre()); y1 = py(nombre()); } else { [x1, y1] = ctrlQ ? [2 * x - ctrlQ[0], 2 * y - ctrlQ[1]] : [x, y]; }
      const xe = px(nombre()), ye = py(nombre());
      ops.push({ op: 'Q', x1, y1, x: xe, y: ye }); pq = [x1, y1]; x = xe; y = ye;
    } else if (C === 'A') {
      // drapeau de balayage SVG : sens croissant des angles en y vers le bas, c'est-à-dire horaire à l'écran ; en coordonnées
      // brutes (y vers le bas), c'est le sens trigonométrique de nos calculs : horaire (y vers le haut) = non balayage
      const rx = nombre(), ry = nombre(), angle = nombre(), grand = drapeau(), balayage = drapeau();
      const xe = px(nombre()), ye = py(nombre());
      ops.push({ op: 'A', rx, ry, angle, grand, horaire: !balayage, x: xe, y: ye }); x = xe; y = ye;
    } else if (C === 'Z') { ops.push({ op: 'Z' }); x = x0; y = y0; cmd = null; }
    else throw new Error(`chemin SVG : commande inconnue « ${cmd} »`);
    ctrl = pc; ctrlQ = pq;
  }
  if (!recadre) return ops;
  // recadrer : boîte des points (extrémités et contrôles), centrée, plus grand côté = 1 ; y retourné
  const pts = ops.flatMap(o => [[o.x, o.y], [o.x1, o.y1], [o.x2, o.y2]]).filter(([a, b]) => a !== undefined && b !== undefined);
  if (!pts.length) return ops;
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const k = 1 / (Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) || 1);
  const X = v => (v - cx) * k, Y = v => -(v - cy) * k;
  return ops.map(o => {
    const r = { ...o };
    for (const [a, b] of [['x', 'y'], ['x1', 'y1'], ['x2', 'y2']]) if (o[a] !== undefined) { r[a] = X(o[a]); r[b] = Y(o[b]); }
    if (o.op === 'A') { r.rx = o.rx * k; r.ry = o.ry * k; r.angle = -o.angle; r.horaire = !o.horaire; }
    return r;
  });
}

// Ce que le moteur et le rendu ont besoin de savoir d'un chemin, préparé une fois : sa définition, sa boîte, son centre de
// gravité, sa demi-épaisseur et son mode.
export function prepareChemin(def) {
  const g = geometrieChemin(def, { tolerance: 0.005 });
  return { def, boite: g.boite, centre: g.centre, demi: (def.epaisseur ?? 0.05) / 2, trait: def.mode === 'tracer' };
}
