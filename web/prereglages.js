// Les œuvres d'origine (galerie Context Free), traduites dans la grammaire de Rosace.
//
// Format d'une grammaire :
//   depart : nom de la règle de départ
//   fond   : ajustement du fond depuis le blanc { h, sat, b }
//   marge  : marge autour de la boîte englobante, en unités ; cadre : [x0, y0, x1, y1] impose le cadrage
//   regles : { nom: [version, ...] }, une version = { poids (1 par défaut), vars, appels: [appel, ...] }
//   appel  : { regle: "nom" } ou { forme: "TRIANGLE" | "CIRCLE" | "SQUARE" },
//            t : ajustements { x, y, z, r, s (ou [sx, sy]), f, skew, h, sat, b, a }, dans l'ordre canonique de CFDG
//                (translation, rotation, échelle) quel que soit l'ordre d'écriture,
//            repete : { n, t } : n copies, la i-ème avec l'ajustement t appliqué i fois (« 4*{y 1.2} » ou « loop 4 [y 1.2] »)
//   valeurs : nombre, { choix: [...] }, { hasard: [min, max] }, { var: "nom" }, { plus: [...] }

// --- briques communes ---------------------------------------------------------------------------------------------------

// Une grande tour et trois petites (× 0,5) posées aux sommets : « quatre_sommets » / « trois_sommets » de CFDG.
const SOMMETS_PETITS = [
  { r: 180, y: 0.291265, s: 0.5 },
  { r: 60, x: 0.25, y: -0.141745, s: 0.5 },
  { r: 60, x: -0.25, y: -0.141745, s: 0.5 },
];
function sommets(grande, petite) {
  const appels = grande ? [{ regle: grande }] : [];
  for (const t of SOMMETS_PETITS) appels.push({ regle: petite, t });
  return { appels };
}
function tour(nom, forme, pas, prim = {}) {
  return [{ appels: [{ forme, t: prim }, { regle: nom, t: pas }] }];
}
// Grille de CFDG 2 : n × n médaillons au pas p, chacun lancé avec l'ajustement t.
function grilleV2(n, p, regle, t) {
  return {
    START: [{ appels: [{ regle: 'ligne', repete: { n, t: { y: p } } }] }],
    ligne: [{ appels: [{ regle, repete: { n, t: { x: p } }, t }] }],
  };
}
// Médaillon de CFDG 2 : une couronne (2 ou 4 copies du motif), puis un médaillon plus petit.
function versionV2(copies, s, r, z, motif = 'quatre_sommets') {
  const rot = copies === 4 ? [0, 60, 30, 90] : [0, 60];
  return { appels: [...rot.map(a => ({ regle: motif, t: a ? { r: a } : {} })), { regle: 'flocon', t: { z, s, r } }] };
}

// --- 1550 : TableauFroid -------------------------------------------------------------------------------------------------

const tableauFroid = {
  nom: 'Tableau froid (1550)', fichier: 'TableauFroid.cfdg', image: 'full_1550.jpg', graine: '1550',
  depart: 'START', fond: { h: 182.4, sat: 0.273, b: -0.9 }, marge: 0,
  regles: {
    START: [{ appels: [
      { forme: 'SQUARE', t: { s: [12, 0.2], x: 4.2, a: -1 } }, // marges (carrés invisibles qui fixent le cadrage)
      { forme: 'SQUARE', t: { s: [0.2, 12], y: 4.2, a: -1 } },
      { regle: 'ligne', repete: { n: 8, t: { y: 1.2 } } },
    ] }],
    ligne: grilleV2(8, 1.2, 'flocon', { r: 15, h: 182.4, sat: 0.02, b: 0.1 }).ligne,
    flocon: [
      versionV2(4, 0.5, 15, 50), versionV2(2, 0.5, 15, 50), versionV2(4, 0.5, 30, 50), versionV2(2, 0.5, 30, 50),
      versionV2(4, 0.7, 15, 50), versionV2(2, 0.7, 15, 50), versionV2(4, 0.7, 30, 50), versionV2(2, 0.7, 30, 50),
    ],
    quatre_sommets: [sommets('tower', 'little_tower')],
    tower: tour('tower', 'TRIANGLE', { z: 1, s: 0.99, b: 0.0099 }),
    little_tower: tour('little_tower', 'TRIANGLE', { z: 1, s: 0.98, b: 0.0098 }),
  },
};

// --- 3174 et 3175 : FloconsAlignes5 --------------------------------------------------------------------------------------

const FLOCON_ALIGNES = [
  versionV2(4, 0.8, 15, 15), versionV2(2, 0.83, 15, 15), versionV2(4, 0.82, 30, 15), versionV2(2, 0.77, 30, 15),
  versionV2(4, 0.91, 15, 15), versionV2(2, 0.8, 15, 15), versionV2(4, 0.9, 30, 50), versionV2(2, 0.92, 30, 50),
];
const flocon = { r: 15, h: 182.4, sat: 0.02, b: 0.1 };

const floconsAlignes = {
  nom: 'Flocons alignés (3174)', fichier: 'FloconsAlignes5.cfdg', image: 'full_3174.jpg', graine: '3174',
  depart: 'START', fond: { h: 182.4, sat: 0.273, b: -0.9 }, marge: 0.53,
  regles: {
    ...grilleV2(4, 1.2, 'flocon', flocon),
    flocon: FLOCON_ALIGNES,
    quatre_sommets: [sommets('tower', 'little_tower')],
    tower: tour('tower', 'TRIANGLE', { z: 1, s: 0.99, b: 0.0299 }),
    little_tower: tour('little_tower', 'TRIANGLE', { z: 1, s: 0.98, b: 0.0898 }),
  },
};

const floconsAlignesBlanc = {
  nom: 'Flocons alignés, fond blanc (3175)', fichier: 'FloconsAlignes5(1).cfdg', image: 'full_3175.jpg', graine: '3175',
  depart: 'START', fond: {}, marge: 0.5,
  regles: {
    ...grilleV2(6, 1.2, 'flocon', flocon),
    flocon: FLOCON_ALIGNES,
    quatre_sommets: [sommets('tower', 'little_tower'), sommets('tower_round', 'little_tower_round')],
    tower: tour('tower', 'TRIANGLE', { z: 1, s: 0.99, b: 0.0299 }),
    little_tower: tour('little_tower', 'TRIANGLE', { z: 1, s: 0.98, b: 0.0898 }),
    tower_round: tour('tower_round', 'CIRCLE', { z: 1, s: 0.99, b: 0.00299 }),
    little_tower_round: tour('little_tower_round', 'CIRCLE', { z: 1, s: 0.98, b: 0.00898 }),
  },
};

// --- 3182 : TableauFroid2 (CFDG 3) ---------------------------------------------------------------------------------------

const angle = { choix: [15, 30] };
function grilleV3(n) {
  return {
    START: [{ appels: [{ regle: 'ligne', repete: { n, t: { y: 1 } } }] }],
    ligne: [{ appels: [{ regle: 'fleur', repete: { n, t: { x: 1 } } }] }],
  };
}
const couronne = (copies, pas, t = {}) => ({ regle: 'trois_sommets', repete: { n: copies, t: { r: pas } }, t });

const tableauFroid2 = {
  nom: 'Tableau froid 2 (3182)', fichier: 'TableauFroid2.cfdg', image: 'full_3182.jpg', graine: '3182',
  depart: 'START', fond: { b: -1 }, marge: 0.49,
  regles: {
    ...grilleV3(4),
    fleur: [{
      vars: { couleur: { hasard: [0, 360] }, angleinit: { hasard: [0, 30] } },
      appels: [
        couronne(4, 30, { s: 0.87, h: 112.3, sat: 0.555, b: 0.6731, r: { var: 'angleinit' } }),
        couronne(4, 30, { s: 0.85, h: 80, sat: 0.455, b: 0.5, r: { plus: [angle, { var: 'angleinit' }] } }),
        { regle: 'flocon', t: { s: 0.81, r: { var: 'angleinit' }, h: { var: 'couleur' }, sat: 1, b: 1 } },
      ],
    }],
    flocon: [
      { appels: [couronne(4, 30), { regle: 'flocon', t: { z: 50, s: { choix: [0.7, 0.8, 0.86, 0.88] }, r: angle, h: 107 } }] },
      { appels: [couronne(2, 60), { regle: 'flocon', t: { z: 50, s: { choix: [0.7, 0.8, 0.86, 0.88] }, r: 30, h: 105 } }] },
    ],
    trois_sommets: [sommets('tower', 'little_tower')],
    tower: tour('tower', 'TRIANGLE', { z: 1, s: 0.99, b: -0.019 }),
    little_tower: tour('little_tower', 'TRIANGLE', { z: 1, s: 0.98, b: -0.018 }),
  },
};

// --- 3189 : FleursDesChamps2 (CFDG 3) ------------------------------------------------------------------------------------

const taille3189 = { choix: [0.95, 0.85, 0.74, 0.98] };
const suite3189 = (z, h) => ({ regle: 'flocon', t: { z, s: taille3189, r: angle, h, sat: 0.08, a: 0.003 } });

const fleursDesChamps = {
  nom: 'Fleurs des champs (3189)', fichier: 'FleursDesChamps2.cfdg', image: 'full_3189.jpg', graine: '3189',
  depart: 'START', fond: { b: -1 }, marge: 0.03,
  regles: {
    ...grilleV3(3),
    fleur: [{
      vars: { couleur: { hasard: [0, 180] }, angleinit: { hasard: [0, 30] } },
      appels: [{ regle: 'flocon', t: { r: { var: 'angleinit' }, h: { var: 'couleur' }, sat: 0.6, b: 1, a: -1 } }],
    }],
    flocon: [
      { poids: 1, appels: [couronne(4, 30), suite3189(100, 180)] },
      { poids: 0.1, appels: [couronne(2, 60), suite3189(100, 180)] },
      { poids: 1, appels: [couronne(8, 15), suite3189(80, 187)] },
      { poids: 0.2, appels: [couronne(2, 60), suite3189(80, 187)] },
    ],
    trois_sommets: [
      { poids: 1, appels: [{ regle: 'trois_sommets_orig' }] },
      { poids: 0.2, appels: [{ regle: 'other_trois_sommets' }] },
    ],
    trois_sommets_orig: [sommets('tower', 'little_tower')],
    other_trois_sommets: [sommets(null, 'little_tower2')],
    tower: tour('tower', 'TRIANGLE', { z: 1, s: 0.99, b: -0.019 }, { s: 1.1 }),
    little_tower: tour('little_tower', 'TRIANGLE', { z: 5, s: 0.98, b: -0.018 }),
    little_tower2: tour('little_tower2', 'CIRCLE', { z: 2, s: 0.98, b: 0.018 }),
  },
};

export const PREREGLAGES = {
  '1550': tableauFroid,
  '3174': floconsAlignes,
  '3175': floconsAlignesBlanc,
  '3182': tableauFroid2,
  '3189': fleursDesChamps,
};
