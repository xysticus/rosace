// « Ouvrir en nœuds » : un tableau décrit par les panneaux, traduit en graphe de boîtes équivalent (même image).
//   couronnes et récursion : un groupe par motif, une Récursion dont le corps est un Au hasard des versions ;
//   flocon à branches et rosace : les boîtes fournies Flocon et Rosace ;
//   palette, couleur, rotation, échelle : la boîte Médaillon ; disposition : Grille ou Composition libre.

import { constructeur } from './exemples_noeuds.js';
import { range } from './graphe.js';

export function enNoeuds(m) {
  const c = constructeur(), M = m.medaillon, T = m.tableau;
  let motif;
  if (M.type === 'branches') {
    motif = c.b('flocon', { branches: M.branches, trait: m.tours[M.branches.trait] });
  } else if (M.type === 'rosace') {
    motif = c.b('rosace', { rosace: M.rosace, rosaces: m.rosaces, tours: m.tours });
  } else {
    motif = couronnes(c, m);
  }
  const med = c.b('medaillon', { rotation: M.rotation, echelle: M.echelle, couleur: M.couleur, palette: M.palette ?? [] }, { motif });
  const commun = { marge: T.marge, fond: T.fond, format: T.format ?? 1, recadrer: T.recadrer ?? 0 };
  c.sortie(T.disposition === 'libre' ? c.b('libre', { ...T.libre, ...commun }, { medaillon: med })
    : T.disposition === 'pavage' ? c.b('pavageTableau', { ...T.pavage, ...commun }, { medaillon: med })
      : c.b('grille', { lignes: T.lignes, colonnes: T.colonnes, pas: T.pas, ...commun }, { medaillon: med }));
  range(c.graphe);
  return {
    nom: `${m.nom ?? 'Tableau'} (nœuds)`, graine: m.graine, ...(m.favoris ? { favoris: [...m.favoris] } : {}),
    ...(m.image ? { image: m.image } : {}), ...(m.renduOrdinaire ? { renduOrdinaire: true } : {}), graphe: c.graphe,
  };
}

// Couronnes et récursion : renvoie la boîte qui dessine le médaillon (la Récursion, ou un Empiler des couronnes fixes et d'elle).
function couronnes(c, m) {
  const M = m.medaillon;
  // un groupe par motif utilisé ; dedans, une Tour par tour utilisée, posée par des Transformer
  const groupes = {};
  const groupe = nom => {
    if (groupes[nom]) return groupes[nom];
    const sg = constructeur(), tours = {};
    const tour = t => (tours[t] ??= sg.b('tour', m.tours[t]));
    const versions = m.motifs[nom].filter(v => v.placements.length).map(v => sg.b('empiler', {}, {
      motifs: v.placements.map(p => sg.b('transformer', { x: p.x, y: p.y, r: p.r, s: p.s }, { motif: tour(p.tour) })),
    }));
    if (!versions.length) versions.push(sg.b('forme', { forme: 'CIRCLE' })); // motif vide : un disque, pour rester valide
    const poids = m.motifs[nom].filter(v => v.placements.length).map(v => v.poids ?? 1);
    sg.sortie(versions.length > 1 ? sg.b('hasard', { poids }, { motifs: versions }) : versions[0]);
    return (groupes[nom] = c.b('groupe', { nom, graphe: sg.graphe }));
  };
  const rec = c.b('recursion');
  const suite = c.b('suite', { recursion: rec });
  const corps = M.versions.map(v => c.b('empiler', {}, { motifs: [
    ...v.couronnes.map(k => c.b('cercle', { nombre: k.copies, pas: k.pas }, { motif: groupe(k.motif) })),
    c.b('transformer', { s: v.suite.echelle, r: v.suite.rotation, z: v.suite.z, h: v.suite.h, sat: v.suite.sat, b: v.suite.b, a: v.suite.a },
      { motif: suite }),
  ] }));
  c.lie(corps.length > 1 ? c.b('hasard', { poids: M.versions.map(v => v.poids ?? 1) }, { motifs: corps }) : corps[0], rec, 'corps');
  if (!M.couronnesFixes?.length) return rec;
  // couronnes fixes : leur propre couleur (absolue) ; la boîte Médaillon leur applique son échelle, on la compense
  const fixes = M.couronnesFixes.map(f => {
    const s = typeof f.echelle === 'number' && typeof M.echelle === 'number' && M.echelle ? f.echelle / M.echelle : f.echelle;
    // le Transformer sous la répétition : chaque copie tire sa rotation (comme la version 1)
    return c.b('cercle', { nombre: f.copies, pas: f.pas }, {
      motif: c.b('transformer', { s, r: f.rotation, absolu: true, h: f.couleur.h, sat: f.couleur.sat, b: f.couleur.b }, { motif: groupe(f.motif) }),
    });
  });
  return c.b('empiler', {}, { motifs: [...fixes, rec] });
}
