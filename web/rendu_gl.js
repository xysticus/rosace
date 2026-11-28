// Rendu WebGL 2 des tours produites par moteur.js, sans bibliothèque.
//
// Les tours sont rangées dans une texture de flottants (7 texels par tour). Chaque instance dessinée est un couple (tour, étage) ;
// le nuanceur de sommets lit la tour, calcule la matrice M · Tᵏ · P (T : similitude échelle s, rotation θ), la couleur dérivée
// k fois (forme close des ajustements relatifs de CFDG) et le z.
//
// Ordre de dessin : CFDG trie par z, puis par ordre de création. Ici, le tampon de profondeur reçoit le z (plus grand z = devant),
// avec le test LEQUAL, et les instances sont dessinées dans l'ordre de création : à z égal, la dernière créée l'emporte.
// C'est exact pour les formes opaques. Dès qu'une forme est transparente, le tampon de profondeur ne convient plus (une forme
// presque transparente cacherait celles de z inférieur dessinées après elle) : on trie alors toutes les instances.
//
// Rendu « comme Context Free » (option) : Context Free peint avec AGG, qui mélange chaque forme au pixel selon la part qu'elle en
// couvre, l'une après l'autre (c ← c + (couleur − c) × couverture). Pour des milliers de formes plus petites qu'un pixel,
// emboîtées, ce mélange successif fonce les détails (les petites rosaces de ses œuvres), là où une moyenne exacte (notre
// anticrénelage) donne un gris uniforme. On l'imite : tout est dessiné dans l'ordre des z ; une forme de moins de SEUIL_CF
// pixels devient une tache de 2 × 2 pixels (poids bilinéaires autour de son centre) dont l'opacité vaut sa surface en pixels ;
// une plus grande est dessinée sur son contour élargi de 1,5 pixel, et chaque pixel reçoit la part qu'elle en couvre, tirée de
// la distance au bord de la forme entière (triangle, carré, cercle, anneau, arc, gabarit ; un chemin garde le rendu ordinaire).
// Et l'arithmétique d'AGG sur 8 bits : opacité et canaux arrondis au 1/255, couleur prémultipliée (arrondie elle aussi), puis
// mélange p ← q + p (1 − α). Pour des couches presque transparentes (les halos de Fleurs des champs), seuls les canaux forts
// laissent une trace : le mélange en est plus saturé, comme chez Context Free.
// Et son ordre : à z égal, Context Free dessine d'abord la plus grande forme (il développe toujours la plus grande en premier),
// la plus petite finit dessus ; l'ordre de création ferait l'inverse entre niveaux d'une récursion (z entiers : égalités
// fréquentes), ce qui change la couleur des halos transparents.

import { TAILLE_TOUR, FORMES, ANNULAIRES } from './moteur.js';
import { geometrieChemin } from './chemins.js';

const LARGEUR_TEX = 2048; // texels par ligne
const TEXELS_TOUR = TAILLE_TOUR / 4;
const COTES_CERCLE = 40;
const SEGMENTS_ANNEAU = 72;
const MAX_GABARIT = 128; // sommets (triangles) d'un gabarit de forme ; WebGL 2 garantit au moins 256 vecteurs uniformes

// Gabarits des formes 3 à 7, dans le carré unité, en éventail de triangles depuis l'origine (formes étoilées par rapport à elle).
function eventail(contour) {
  const t = [];
  for (let i = 0; i < contour.length; i++) t.push(0, 0, ...contour[i], ...contour[(i + 1) % contour.length]);
  return new Float32Array(t);
}
export const GABARITS = (() => {
  const petale = [], goutte = [];
  // pétale : deux arcs de cercle (vesica de largeur moitié de sa longueur), étiré au carré unité ; échantillonné à pas réguliers
  // le long de l'arc (en angle) : à pas réguliers en x, les segments près des pointes étaient longs et se voyaient en biais
  const N = 20, Rc = 0.625, c0 = Rc - 0.25, a0 = Math.asin(0.5 / Rc);
  for (let i = 0; i <= N; i++) {
    const a = -a0 + (2 * a0 * i) / N;
    petale.push([Rc * Math.sin(a), Math.max(0, 2 * (Rc * Math.cos(a) - c0))]);
  }
  for (let i = N - 1; i > 0; i--) { const [x, y] = petale[i]; petale.push([x, -y]); }
  for (let i = 0; i < 2 * N; i++) { // goutte : x = -cos t, y = sin t · sin(t/2), pointe vers -x
    const t = (2 * Math.PI * i) / (2 * N);
    goutte.push([-0.5 * Math.cos(t), (0.5 / 0.7698) * Math.sin(t) * Math.sin(t / 2)]);
  }
  return {
    [FORMES.PETALE]: eventail(petale),
    [FORMES.GOUTTE]: eventail(goutte),
    [FORMES.LOSANGE]: eventail([[-0.5, 0], [0, -0.5], [0.5, 0], [0, 0.5]]),
    [FORMES.EVENTAIL]: eventail([[-0.5, -0.18], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.18]]),
    [FORMES.LANCE]: eventail([[-0.5, -0.5], [0.5, 0], [-0.5, 0.5]]),
  };
})();
for (const g of Object.values(GABARITS)) if (g.length / 2 > MAX_GABARIT) throw new Error('gabarit trop long');
// aire de chaque forme dans le carré unité (pour l'opacité d'une tache) ; un chemin : une moitié de son carré, à peu près
const AIRES = { [FORMES.TRIANGLE]: Math.sqrt(3) / 4, [FORMES.SQUARE]: 1, [FORMES.CIRCLE]: Math.PI / 4, [FORMES.CHEMIN]: 0.5 };
for (const [f, g] of Object.entries(GABARITS)) {
  let a = 0;
  for (let i = 0; i < g.length; i += 6) a += Math.abs((g[i + 2] - g[i]) * (g[i + 5] - g[i + 1]) - (g[i + 4] - g[i]) * (g[i + 3] - g[i + 1])) / 2;
  AIRES[f] = a;
}
const SEUIL_CF = 1; // pixels : en dessous, une forme est peinte en tache (rendu comme Context Free)
const PAQUET = 1 << 18; // instances par appel de dessin (évite les très longs appels, mal tolérés sur téléphone)

const VS = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D uTours;
uniform vec4 uVue;      // centre (x, y), échelle vers l'espace de découpe (x, y)
uniform vec2 uZ;        // zmax, 1 / (zmax - zmin + 1)
uniform int uForme;
uniform vec2 uGab[${MAX_GABARIT}];
uniform sampler2D uChemins; // sommets des chemins : [cx, cy, ox, oy] (ligne médiane, décalage en demi-épaisseurs)
uniform int uDebut;         // premier sommet du chemin dessiné
uniform vec3 uCopieA, uCopieB; // la copie dessinée (groupe de copies identiques) : x' = A·(x, y, 1), y' = B·(x, y, 1)
uniform int uCF;            // 1 : rendu comme Context Free (petites formes en taches)
uniform float uPpu;         // pixels par unité
uniform float uAire;        // aire de la forme dans le carré unité (triangle, carré, cercle, gabarit, chemin)
uniform vec2 uTaille;       // largeur, hauteur de l'image en pixels
in uvec2 aInst;         // tour, étage
out vec4 vCouleur;
flat out vec3 vTache;   // tache : centre (pixels de la fenêtre), opacité ; z = -1 : forme ordinaire ; z = -2 : couverture
out vec2 vLocal;        // couverture : position dans la forme (avant P)
flat out vec4 vAnneau;  // couverture d'un anneau ou d'un arc : milieu, demi-largeur, angle de départ, angle d'arrivée

vec4 lit(int t, int j) { int i = t * ${TEXELS_TOUR} + j; return texelFetch(uTours, ivec2(i % ${LARGEUR_TEX}, i / ${LARGEUR_TEX}), 0); }

float derive(float v0, float d, float k) {
  if (k == 0.0 || d == 0.0) return v0;
  return d > 0.0 ? 1.0 - (1.0 - v0) * pow(1.0 - d, k) : v0 * pow(1.0 + d, k);
}
vec3 hsb(float h, float s, float v) {
  vec3 k = mod(vec3(5.0, 3.0, 1.0) + h / 60.0, 6.0);
  return v - v * s * clamp(min(k, 4.0 - k), 0.0, 1.0);
}
vec2 sommet(int v) {
  if (uForme >= ${FORMES.PETALE} && uForme <= ${FORMES.LANCE}) return uGab[v];
  if (uForme == ${FORMES.TRIANGLE}) {
    float a = radians(90.0 + 120.0 * float(v));
    return vec2(cos(a), sin(a)) / sqrt(3.0);
  }
  if (uForme == ${FORMES.SQUARE}) {
    int c = v < 3 ? v : v - 2; // 0 1 2, 1 2 3
    return vec2((c == 1 || c == 3) ? 0.5 : -0.5, c >= 2 ? 0.5 : -0.5);
  }
  int tri = v / 3, coin = v - tri * 3;
  if (coin == 0) return vec2(0.0);
  float a = 6.28318530718 * float(tri + coin - 1) / float(${COTES_CERCLE});
  return 0.5 * vec2(cos(a), sin(a));
}

void main() {
  int t = int(aInst.x);
  float k = float(aInst.y);
  vec4 t0 = lit(t, 0), t1 = lit(t, 1), t2 = lit(t, 2), t3 = lit(t, 3), t4 = lit(t, 4), t5 = lit(t, 5), t6 = lit(t, 6), t7 = lit(t, 7);
  vec2 p, c0 = vec2(0.0); // c0 : centre de la forme (pour une tache)
  float e = pow(t3.x, k), a = t3.y * k, aire = uAire * e * e, taillePx = t6.z * e * uPpu;
  float milieu = 0.0, demi = 0.0, a0 = 0.0, a1 = 0.0;
  if (uForme == ${FORMES.ANNEAU} || uForme == ${FORMES.ARC}) {
    // anneau ou arc : quadrilatères successifs ; une tour l'amincit vers sa ligne médiane (relief)
    int seg = gl_VertexID / 6, c = gl_VertexID - seg * 6;
    int ds = (c == 2 || c == 4 || c == 5) ? 1 : 0;
    bool ext = (c == 0 || c == 2 || c == 5);
    float ri = 0.5 * t6.w;
    milieu = 0.25 + 0.5 * ri; demi = (0.5 - ri) * 0.5 * e;
    a0 = uForme == ${FORMES.ARC} ? -t7.x : 0.0; a1 = uForme == ${FORMES.ARC} ? t7.x : 6.28318530718;
    float ang = a0 + (a1 - a0) * float(seg + ds) / float(${SEGMENTS_ANNEAU});
    p = (ext ? milieu + demi : milieu - demi) * vec2(cos(ang), sin(ang));
    aire = (a1 - a0) * milieu * 2.0 * demi; taillePx = t6.z * uPpu;
    e = 1.0;
  } else if (uForme == ${FORMES.CHEMIN}) {
    // chemin : tracé, il s'amincit vers sa ligne médiane ; rempli, il se resserre vers son centre de gravité (relief)
    int iv = uDebut + gl_VertexID;
    vec4 v = texelFetch(uChemins, ivec2(iv % ${LARGEUR_TEX}, iv / ${LARGEUR_TEX}), 0);
    p = t7.x > 0.5 ? v.xy + v.zw * (t6.w * e) : t7.zw + (v.xy - t7.zw) * e;
    if (t7.x > 0.5) { aire = uAire * e; taillePx = t6.z * uPpu; } else c0 = t7.zw;
    e = 1.0;
  } else {
    p = sommet(gl_VertexID);
  }
  bool tache = uCF == 1 && taillePx < ${SEUIL_CF.toFixed(1)};
  bool couvre = uCF == 1 && !tache && uForme != ${FORMES.CHEMIN};
  if (tache) p = c0;
  vLocal = vec2(0.0); vAnneau = vec4(milieu, demi, a0, a1);
  if (couvre) {
    // le contour élargi de 1,5 pixel : le triangle agrandi, sinon le carré unité agrandi (6 sommets ; les suivants confondus)
    float m = 1.5 / max(1e-6, taillePx);
    if (uForme == ${FORMES.TRIANGLE}) p = sommet(gl_VertexID) * (1.0 + m / 0.2886751);
    else {
      int v = gl_VertexID;
      vec2 q = v == 1 ? vec2(1.0, -1.0) : (v == 2 || v == 4) ? vec2(1.0) : v == 5 ? vec2(-1.0, 1.0) : vec2(-1.0);
      p = q * (0.5 + m);
    }
    vLocal = p;
  }
  // P
  p = vec2(t1.z * p.x + t2.x * p.y + t2.z, t1.w * p.x + t2.y * p.y + t2.w);
  // Tᵏ
  p = e * vec2(cos(a) * p.x - sin(a) * p.y, sin(a) * p.x + cos(a) * p.y);
  // M
  p = vec2(t0.x * p.x + t0.z * p.y + t1.x, t0.y * p.x + t0.w * p.y + t1.y);
  p = vec2(dot(uCopieA, vec3(p, 1.0)), dot(uCopieB, vec3(p, 1.0)));
  float z = t3.z + k * t3.w;
  vec2 clip = (p - uVue.xy) * uVue.zw;
  vTache = vec3(0.0, 0.0, couvre ? -2.0 : -1.0);
  if (tache) {
    // un triangle qui couvre le carré de 2 × 2 pixels autour du centre (les sommets suivants sont confondus)
    vec2 decale = gl_VertexID == 1 ? vec2(3.3, -1.1) : gl_VertexID == 2 ? vec2(-1.1, 3.3) : gl_VertexID == 0 ? vec2(-1.1) : vec2(0.0);
    float aPx = aire * t6.z * t6.z * uPpu * uPpu; // la surface de la forme, en pixels
    vTache = vec3((clip * 0.5 + 0.5) * uTaille, min(1.0, aPx));
    clip += decale * 2.0 / uTaille;
  }
  gl_Position = vec4(clip, (uZ.x - z) * uZ.y * 2.0 - 1.0, 1.0);
  float h = mod(t4.x + k * t5.x, 360.0);
  vCouleur = vec4(hsb(h, derive(t4.y, t5.y, k), derive(t4.z, t5.z, k)), derive(t4.w, t5.w, k));
}`;

const FS = `#version 300 es
precision highp float;
precision highp int;
uniform int uForme;
uniform vec2 uGab[${MAX_GABARIT}];
uniform int uNGab;      // sommets du contour du gabarit (un par triangle de l'éventail)
uniform int uCF;
in vec4 vCouleur;
flat in vec3 vTache;
in vec2 vLocal;
flat in vec4 vAnneau;
out vec4 couleur;

// distance signée au bord de la forme (négative dedans), dans le carré unité
float distanceForme(vec2 p) {
  if (uForme == ${FORMES.TRIANGLE}) { // triangle équilatéral de côté 1, pointe en haut, centré sur son centre de gravité
    const float k = 1.7320508;
    p.x = abs(p.x) - 0.5; p.y = p.y + 0.5 / k;
    if (p.x + k * p.y > 0.0) p = vec2(p.x - k * p.y, -k * p.x - p.y) / 2.0;
    p.x -= clamp(p.x, -1.0, 0.0);
    return -length(p) * sign(p.y);
  }
  if (uForme == ${FORMES.SQUARE}) { vec2 d = abs(p) - 0.5; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
  if (uForme == ${FORMES.CIRCLE}) return length(p) - 0.5;
  if (uForme == ${FORMES.ANNEAU} || uForme == ${FORMES.ARC}) {
    float r = length(p), d = abs(r - vAnneau.x) - vAnneau.y;
    if (uForme == ${FORMES.ARC}) d = max(d, (abs(atan(p.y, p.x)) - vAnneau.w) * r);
    return d;
  }
  // gabarit : polygone (contour = les sommets 1 de l'éventail)
  vec2 v0 = uGab[1];
  float d = dot(p - v0, p - v0), s = 1.0;
  for (int i = 0, j = uNGab - 1; i < uNGab; j = i, i++) {
    vec2 vi = uGab[3 * i + 1], vj = uGab[3 * j + 1], e = vj - vi, w = p - vi;
    vec2 b = w - e * clamp(dot(w, e) / dot(e, e), 0.0, 1.0);
    d = min(d, dot(b, b));
    bvec3 c = bvec3(p.y >= vi.y, p.y < vj.y, e.x * w.y > e.y * w.x);
    if (all(c) || all(not(c))) s = -s;
  }
  return s * sqrt(d);
}

// la couleur à mélanger : ordinaire (alpha non prémultiplié), ou à la manière d'AGG (8 bits, prémultipliée)
float mul8(float a, float b) { return floor(a * b / 255.0 + 0.5); }
vec4 sortie(vec3 c, float a, float couverture) {
  if (uCF == 0) return vec4(c, a * couverture);
  float a8 = floor(a * 255.0 + 0.5), k = floor(couverture * 255.0 + 0.5);
  vec3 c8 = floor(c * 255.0 + 0.5);
  vec3 q = vec3(mul8(c8.r, a8), mul8(c8.g, a8), mul8(c8.b, a8));
  if (k < 255.0) { q = vec3(mul8(q.r, k), mul8(q.g, k), mul8(q.b, k)); a8 = mul8(a8, k); }
  return vec4(q, a8) / 255.0;
}

void main() {
  if (vTache.z == -1.0) { couleur = sortie(vCouleur.rgb, vCouleur.a, 1.0); return; }
  if (vTache.z == -2.0) { // la part du pixel couverte par la forme : distance au bord, en pixels
    float g = 0.5 * (length(dFdx(vLocal)) + length(dFdy(vLocal)));
    float c = clamp(0.5 - distanceForme(vLocal) / max(g, 1e-9), 0.0, 1.0);
    if (c <= 0.0) discard;
    couleur = sortie(vCouleur.rgb, vCouleur.a, c);
    return;
  }
  vec2 d = abs(gl_FragCoord.xy - vTache.xy);
  float w = max(0.0, 1.0 - d.x) * max(0.0, 1.0 - d.y);
  if (w <= 0.0) discard;
  couleur = sortie(vCouleur.rgb, vCouleur.a, vTache.z * w);
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}

export class RenduGL {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: true, depth: true, premultipliedAlpha: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL 2 indisponible');
    this.gl = gl; this.canvas = canvas;
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FS));
    gl.bindAttribLocation(prog, 0, 'aInst');
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    this.prog = prog;
    this.u = Object.fromEntries(['uTours', 'uVue', 'uZ', 'uForme', 'uGab', 'uChemins', 'uDebut', 'uCopieA', 'uCopieB', 'uCF', 'uPpu', 'uAire', 'uTaille', 'uNGab']
      .map(n => [n, gl.getUniformLocation(prog, n)]));
    this.texChemins = gl.createTexture();
    this.cacheChemins = new Map(); // découpages des chemins, par définition et finesse
    this.tex = gl.createTexture();
    this.vao = gl.createVertexArray();
  }

  // r : résultat de developpePourImage ; fond : { r, g, b } dans [0, 1] ; commeCF : rendu comme Context Free (r doit alors
  // être entièrement déroulé, sans copies identiques : developpePourImage(…, { toutDerouler: true })).
  dessine(r, fond, { commeCF = false } = {}) {
    const gl = this.gl, W = this.canvas.width, H = this.canvas.height;
    const t0 = performance.now();

    // texture des tours
    const lignes = Math.max(1, Math.ceil((r.nTours * TEXELS_TOUR) / LARGEUR_TEX));
    const donnees = new Float32Array(lignes * LARGEUR_TEX * 4);
    donnees.set(r.tours);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, LARGEUR_TEX, lignes, 0, gl.RGBA, gl.FLOAT, donnees);

    // Instances (tour, étage) : les formes invisibles (alpha nul) sont omises. Deux modes :
    // - opaque : une plage par forme, dans l'ordre de création ; le tampon de profondeur fait le tri par z ;
    // - transparent : tri explicite par (z, ordre de création), dessin dans cet ordre, sans tampon de profondeur, en plages
    //   successives de même forme (le nuanceur dépend de la forme).
    const T = r.tours, visible = o => !(T[o + 19] <= 0 && T[o + 23] <= 0);
    // clé de dessin : la forme, ou pour un chemin 100 + son rang (chaque chemin a ses propres sommets)
    const cle = o => (T[o + 25] === FORMES.CHEMIN ? 100 + T[o + 29] : T[o + 25]);
    const chemins = this.preparerChemins(r);
    let total = 0, transparent = false;
    for (let t = 0; t < r.nTours; t++) {
      const o = t * TAILLE_TOUR;
      if (!visible(o)) continue;
      total += T[o + 24];
      if (T[o + 19] < 1 || T[o + 23] !== 0) transparent = true;
    }
    if (commeCF) transparent = true; // dessin dans l'ordre des z, sans tampon de profondeur
    const inst = new Uint32Array(2 * total), plages = [];
    if (!transparent) {
      let p = 0;
      // une plage par forme et par groupe de copies identiques (dessinée une fois par copie)
      const cles = [...Object.values(FORMES).filter(f => f !== FORMES.CHEMIN), ...chemins.keys()];
      const groupeDe = r.groupeDe ?? new Int32Array(r.nTours).fill(-1);
      const groupesPresents = [-1, ...(r.groupes ?? []).map((_, i) => i)];
      for (const f of cles) {
        for (const gr of groupesPresents) {
          const debut = p / 2;
          for (let t = 0; t < r.nTours; t++) {
            const o = t * TAILLE_TOUR;
            if (!visible(o) || cle(o) !== f || groupeDe[t] !== gr) continue;
            for (let k = 0, n = T[o + 24]; k < n; k++) { inst[p++] = t; inst[p++] = k; }
          }
          if (p / 2 > debut) plages.push({ forme: f, debut, n: p / 2 - debut, groupe: gr });
        }
      }
    } else {
      // ordre : z quantifié (1/16), puis rang de création. Tri par paquets (comptage, stable) en une passe ; si les z s'étalent
      // trop, clé dans un flottant 64 bits et tri natif
      const zq = new Int32Array(total), tourDe = new Uint32Array(total), etageDe = new Uint32Array(total);
      let i = 0, zqMin = Infinity, zqMax = -Infinity;
      for (let t = 0; t < r.nTours; t++) {
        const o = t * TAILLE_TOUR;
        if (!visible(o)) continue;
        const z0 = T[o + 14], dz = T[o + 15];
        for (let k = 0, n = T[o + 24]; k < n; k++, i++) {
          const q = Math.round((z0 + k * dz) * 16);
          zq[i] = q; tourDe[i] = t; etageDe[i] = k;
          if (q < zqMin) zqMin = q;
          if (q > zqMax) zqMax = q;
        }
      }
      const ordre = new Uint32Array(total);
      // tri par comptage, stable : `cles` donne la clé de chaque instance, `entree` l'ordre de départ
      const parComptage = (cles, min, max, entree, sortie) => {
        const compte = new Uint32Array(max - min + 2);
        for (let j = 0; j < total; j++) compte[cles[entree[j]] - min + 1]++;
        for (let b = 1; b < compte.length; b++) compte[b] += compte[b - 1];
        for (let j = 0; j < total; j++) sortie[compte[cles[entree[j]] - min]++] = entree[j];
      };
      if (total && zqMax - zqMin < 1 << 22) {
        let entree = new Uint32Array(total);
        for (let j = 0; j < total; j++) entree[j] = j;
        if (commeCF) { // d'abord par taille décroissante (1/256 d'octave), puis, stable, par z
          const taille = new Uint16Array(total), ppu = r.vue.ppu;
          for (let j = 0; j < total; j++) {
            const o = tourDe[j] * TAILLE_TOUR, px = T[o + 26] * T[o + 12] ** etageDe[j] * ppu;
            taille[j] = Math.max(0, Math.min(8191, Math.round((16 - Math.log2(Math.max(px, 1e-9))) * 256)));
          }
          const t = new Uint32Array(total);
          parComptage(taille, 0, 8191, entree, t);
          entree = t;
        }
        parComptage(zq, zqMin, zqMax, entree, ordre);
      } else if (total) {
        const K = 2 ** Math.ceil(Math.log2(total + 1)), cles = new Float64Array(total);
        for (let j = 0; j < total; j++) cles[j] = (zq[j] - zqMin) * K + j;
        cles.sort();
        for (let j = 0; j < total; j++) ordre[j] = cles[j] % K;
      }
      let formeCourante = -1;
      for (let j = 0; j < total; j++) {
        const rang = ordre[j], t = tourDe[rang], f = cle(t * TAILLE_TOUR);
        inst[2 * j] = t; inst[2 * j + 1] = etageDe[rang];
        if (f !== formeCourante) { plages.push({ forme: f, debut: j, n: 0 }); formeCourante = f; }
        plages[plages.length - 1].n++;
      }
    }
    const t1 = performance.now();

    gl.viewport(0, 0, W, H);
    gl.clearColor(fond.r, fond.g, fond.b, 1);
    gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (transparent) gl.disable(gl.DEPTH_TEST); else { gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); }
    gl.enable(gl.BLEND);
    if (commeCF) gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); // couleur prémultipliée (AGG)
    else gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.prog);
    gl.uniform1i(this.u.uTours, 0);
    const { cx, cy, ppu } = r.vue;
    gl.uniform4f(this.u.uVue, cx, cy, (2 * ppu) / W, (2 * ppu) / H);
    gl.uniform2f(this.u.uZ, r.zmax, 1 / (r.zmax - r.zmin + 1));
    gl.uniform1i(this.u.uCF, commeCF ? 1 : 0);
    gl.uniform1f(this.u.uPpu, ppu);
    gl.uniform2f(this.u.uTaille, W, H);
    gl.bindVertexArray(this.vao);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribDivisor(0, 1);
    if (!this.buffer) this.buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, inst, gl.STATIC_DRAW);
    const sommets = { [FORMES.TRIANGLE]: 3, [FORMES.SQUARE]: 6, [FORMES.CIRCLE]: 3 * COTES_CERCLE };
    for (const f of ANNULAIRES) sommets[f] = 6 * SEGMENTS_ANNEAU;
    for (const [f, g] of Object.entries(GABARITS)) sommets[f] = g.length / 2;
    gl.uniform1i(this.u.uChemins, 1);
    const identite = [[1, 0, 0, 1, 0, 0]];
    const vue = [cx - W / (2 * ppu), cy - H / (2 * ppu), cx + W / (2 * ppu), cy + H / (2 * ppu)];
    let dessinees = 0;
    for (const { forme, debut, n, groupe = -1 } of plages) {
      let nSommets = sommets[forme];
      gl.uniform1f(this.u.uAire, AIRES[forme >= 100 ? FORMES.CHEMIN : forme] ?? 0.5);
      if (forme >= 100) { // un chemin
        const c = chemins.get(forme);
        gl.uniform1i(this.u.uForme, FORMES.CHEMIN);
        gl.uniform1i(this.u.uDebut, c.debut);
        nSommets = c.n;
      } else {
        gl.uniform1i(this.u.uForme, forme);
        if (GABARITS[forme]) { gl.uniform2fv(this.u.uGab, GABARITS[forme]); gl.uniform1i(this.u.uNGab, GABARITS[forme].length / 6); }
      }
      if (!nSommets) continue;
      const bg = groupe >= 0 ? r.boitesGroupes?.[groupe] : null;
      for (const C of groupe >= 0 ? r.copies[groupe] : identite) {
        if (bg && horsDeVue(bg, C, vue)) continue; // une copie hors de la vue n'est pas dessinée
        gl.uniform3f(this.u.uCopieA, C[0], C[2], C[4]);
        gl.uniform3f(this.u.uCopieB, C[1], C[3], C[5]);
        for (let d = 0; d < n; d += PAQUET) {
          gl.vertexAttribIPointer(0, 2, gl.UNSIGNED_INT, 0, (debut + d) * 8);
          gl.drawArraysInstanced(gl.TRIANGLES, 0, nSommets, Math.min(PAQUET, n - d));
        }
        dessinees += n;
      }
    }
    // attend la fin du dessin pour le chronométrer
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    const t2 = performance.now();
    return { instances: dessinees, transparent, commeCF, plages: plages.length, msPrepa: t1 - t0, msGPU: t2 - t1 };
  }
}

// La boîte b, transformée par C, est-elle entièrement hors de la vue ?
function horsDeVue([x0, y0, x1, y1], C, [vx0, vy0, vx1, vy1]) {
  if (!(x1 >= x0)) return false;
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) {
    const X = C[0] * x + C[2] * y + C[4], Y = C[1] * x + C[3] * y + C[5];
    a = Math.min(a, X); b = Math.min(b, Y); c = Math.max(c, X); d = Math.max(d, Y);
  }
  return c < vx0 || a > vx1 || d < vy0 || b > vy1;
}

// Les chemins utilisés : découpés en triangles (à une finesse qui dépend de leur plus grande taille à l'écran), rangés dans
// une texture (unité 1). Renvoie Map(clé de dessin → { debut, n }).
RenduGL.prototype.preparerChemins = function preparerChemins(r) {
  const gl = this.gl, T = r.tours, plusGrand = new Map();
  for (let t = 0; t < r.nTours; t++) {
    const o = t * TAILLE_TOUR;
    if (T[o + 25] !== FORMES.CHEMIN) continue;
    plusGrand.set(T[o + 29], Math.max(plusGrand.get(T[o + 29]) ?? 0, T[o + 26] * r.vue.ppu));
  }
  const places = new Map(), morceaux = [];
  let debut = 0;
  for (const [rang, px] of [...plusGrand].sort((a, b) => a[0] - b[0])) {
    const def = r.chemins[rang].def;
    // finesse : un quart de pixel à la plus grande taille (arrondie à une puissance de deux, pour réutiliser le cache)
    const tol = 2 ** Math.round(Math.log2(Math.min(0.02, Math.max(1e-4, 0.25 / Math.max(1, px)))));
    const cleCache = `${tol}|${JSON.stringify(def)}`;
    if (!this.cacheChemins.has(cleCache)) {
      if (this.cacheChemins.size > 200) this.cacheChemins.clear();
      this.cacheChemins.set(cleCache, geometrieChemin(def, { tolerance: tol }));
    }
    const g = this.cacheChemins.get(cleCache);
    places.set(100 + rang, { debut, n: g.nSommets });
    morceaux.push(g.sommets);
    debut += g.nSommets;
  }
  const lignes = Math.max(1, Math.ceil(debut / LARGEUR_TEX));
  const donnees = new Float32Array(lignes * LARGEUR_TEX * 4);
  let p = 0;
  for (const m of morceaux) { donnees.set(m, p); p += m.length; }
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, this.texChemins);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, LARGEUR_TEX, lignes, 0, gl.RGBA, gl.FLOAT, donnees);
  gl.activeTexture(gl.TEXTURE0);
  return places;
};

export function hsbVersRgb({ h, sat, b }) {
  const f = n => { const k = (n + h / 60) % 6; return b - b * sat * Math.max(0, Math.min(k, 4 - k, 1)); };
  return { r: f(5), g: f(3), b: f(1) };
}
