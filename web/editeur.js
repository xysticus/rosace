// Les panneaux d'édition d'un tableau (voir modele.js pour le sens de chaque réglage).
// L'éditeur modifie le modèle en place et appelle change() ; quand la structure change (ajout, suppression, renommage), il
// reconstruit ses panneaux.

import { lisValeur, ecrisValeur } from './valeurs.js';
import { FORMES, NOMS_FORMES, placementsSommets, nouvelleTour, nouvelleSuite, couronne, utilisations, changeType,
  FORMES_PETALES, NOMS_COUCHES, nouvelleCouche, PETALE_SVG } from './modele.js';
import { hsbVersRgb } from './rendu_gl.js';
import { PAPIERS_PEINTS, tuileDuPavage } from './symetries.js';

function h(tag, attrs = {}, ...enfants) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const x of enfants.flat()) if (x !== null && x !== undefined) e.append(x);
  return e;
}

const css = c => { const { r, g, b } = hsbVersRgb(c); return `rgb(${[r, g, b].map(x => Math.round(x * 255)).join(' ')})`; };
const pourcent = x => `${(Math.round(x * 1000) / 10).toLocaleString('fr')} %`;

export class Editeur {
  constructor(racine, change) {
    this.racine = racine;
    this.change = change;
    this.ouverts = new Set(location.search.includes('tout') ? ['tableau', 'medaillon', 'versions', 'fixes', 'motifs', 'tours', 'branches', 'rosaces']
      : ['tableau', 'medaillon', 'versions', 'branches', 'rosaces']);
  }

  affiche(modele) { this.m = modele; this.reconstruit(); }

  reconstruit() {
    const defilement = this.racine.scrollTop;
    const tours = this.panneau('tours', 'Tours', 'Une forme redessinée en se réduisant, chaque fois un peu plus haut, avec une couleur qui ' +
      'dérive : c\'est ce qui fait les dégradés. Pour les rosaces, une tour sert de relief : sa forme est celle de la couche.',
      this.panneauTours());
    const debut = [
      this.panneau('tableau', 'Tableau', 'La disposition des figures et le fond.', this.panneauTableau()),
      this.panneau('medaillon', 'Figure : départ', 'Ce que reçoit chaque figure du tableau.', this.panneauDepart()),
    ];
    if (this.m.medaillon.type === 'rosace') {
      this.racine.replaceChildren(...debut,
        this.panneau('rosaces', 'Rosaces',
          'Une rosace (rayon 1) est une pile de couches, dessinées dans l\'ordre. Pétales et perles suivent l\'ordre « pétales » ; ' +
          'satellites et arcs suivent l\'ordre « satellites ». Les satellites et la rosace du centre sont d\'autres rosaces (ou la même : ' +
          'elle se répète alors en plus petit).', this.panneauRosaces()),
        tours);
      this.racine.scrollTop = defilement;
      return;
    }
    if (this.m.medaillon.type === 'branches') {
      this.racine.replaceChildren(...debut,
        this.panneau('branches', 'Flocon : branches',
          'Des bras identiques autour d\'un cœur ; chaque bras porte des ramifications par paires symétriques, qui en portent ' +
          'd\'autres, sur plusieurs niveaux. Chaque segment est dessiné par une tour (le trait).', this.panneauBranches()),
        tours);
      this.racine.scrollTop = defilement;
      return;
    }
    this.racine.replaceChildren(...debut,
      this.panneau('versions', 'Figure : récursion',
        'À chaque étage, une version est tirée au sort selon son poids : elle dessine un ou des cercles de motifs, puis relance la ' +
        'figure en plus petit (la suite), jusqu\'à ce qu\'elle soit plus petite qu\'un pixel.', this.panneauVersions()),
      this.panneau('fixes', 'Cercles fixes', 'Dessinés une fois, sous la figure, chacun avec sa couleur.', this.panneauFixes()),
      this.panneau('motifs', 'Motifs', 'Un cercle répète un motif en tournant ; un motif pose des tours. Plusieurs versions : tirées au sort.',
        this.panneauMotifs()),
      tours,
    );
    this.racine.scrollTop = defilement;
  }

  structure() { this.reconstruit(); this.change(); }

  // --- éléments ---------------------------------------------------------------------------------------------------------

  panneau(cle, titre, aide, contenu) {
    const d = h('details', { class: 'panneau', open: this.ouverts.has(cle) },
      h('summary', {}, titre), h('p', { class: 'aide' }, aide), contenu);
    d.addEventListener('toggle', () => (d.open ? this.ouverts.add(cle) : this.ouverts.delete(cle)));
    return d;
  }

  // Un réglage : curseur (si la valeur est un nombre) et zone de texte (nombre, « a ; b » ou « a à b » si aleatoire).
  champ(etiquette, obj, cle, { min = 0, max = 1, pas = 0.001, aleatoire = false, entier = false, borne, compact = false,
    titre, apres, vide } = {}) {
    const texte = h('input', { class: 'valeur', value: ecrisValeur(obj[cle]), inputmode: aleatoire ? 'text' : 'decimal', placeholder: vide,
      title: aleatoire ? 'un nombre, « 15 ; 30 » (un au hasard parmi) ou « 0 à 30 » (au hasard entre)' : undefined });
    const curseur = compact ? null : h('input', { type: 'range', min, max, step: entier ? 1 : pas });
    let etiq;
    const majCurseur = () => {
      if (!curseur) return;
      const v = obj[cle];
      curseur.disabled = typeof v !== 'number';
      etiq?.classList.toggle('tire', typeof v !== 'number'); // valeur au hasard : le texte prend la place du curseur
      if (typeof v === 'number') curseur.value = v;
    };
    const fixe = v => {
      if (typeof v === 'number') {
        if (entier) v = Math.round(v);
        if (borne) v = Math.min(borne[1], Math.max(borne[0], v));
      }
      obj[cle] = v;
      apres?.(v);
      this.change();
    };
    texte.addEventListener('change', () => {
      const v = vide && !texte.value.trim() ? null : lisValeur(texte.value, { aleatoire });
      texte.classList.toggle('invalide', v === undefined);
      if (v === undefined) return;
      fixe(v);
      texte.value = ecrisValeur(obj[cle]);
      majCurseur();
    });
    curseur?.addEventListener('input', () => { fixe(Number(curseur.value)); texte.value = ecrisValeur(obj[cle]); });
    etiq = h('label', { class: compact ? 'champ compact' : 'champ', title: titre }, h('span', {}, etiquette), curseur, texte);
    majCurseur();
    return etiq;
  }

  choix(etiquette, options, obj, cle, { structure = false } = {}) {
    const s = h('select', {}, ...options.map(([v, t]) => h('option', { value: v, selected: v === obj[cle] }, t)));
    s.addEventListener('change', () => { obj[cle] = s.value; structure ? this.structure() : this.change(); });
    return etiquette ? h('label', { class: 'champ' }, h('span', {}, etiquette), s) : s;
  }

  bouton(texte, action, { titre, desactive = false, discret = false } = {}) {
    return h('button', { type: 'button', class: discret ? 'discret' : undefined, title: titre, disabled: desactive, onclick: action }, texte);
  }

  // Couleur absolue { h, sat, b, (a) } avec pastille.
  couleur(c, { opacite = false, teinteAleatoire = false } = {}) {
    const pastille = h('span', { class: 'pastille' });
    const maj = () => {
      if (typeof c.h === 'number' && typeof c.sat === 'number' && typeof c.b === 'number') {
        pastille.style.background = css(c);
      } else {
        const [a, b] = c.h?.hasard ?? [Math.min(...(c.h?.choix ?? [0])), Math.max(...(c.h?.choix ?? [360]))];
        const sat = typeof c.sat === 'number' ? c.sat : 0.5, lum = typeof c.b === 'number' ? c.b : 0.5;
        const pas = Array.from({ length: 7 }, (_, i) => css({ h: a + ((b - a) * i) / 6, sat, b: lum }));
        pastille.style.background = `linear-gradient(90deg, ${pas.join(', ')})`;
      }
      pastille.style.opacity = opacite && typeof c.a === 'number' ? Math.max(0.15, c.a) : 1;
    };
    maj();
    return h('div', { class: 'couleur' },
      pastille,
      this.champ('teinte', c, 'h', { max: 360, pas: 0.1, aleatoire: teinteAleatoire, apres: maj }),
      this.champ('saturation', c, 'sat', { borne: [0, 1], apres: maj }),
      this.champ('luminosité', c, 'b', { borne: [0, 1], apres: maj }),
      opacite ? this.champ('opacité', c, 'a', { borne: [0, 1], apres: maj }) : null);
  }

  // Dérive relative de la couleur, par étage.
  derive(d, titre = 'dérive de couleur à chaque étage', plie = false) {
    if (plie) {
      const nonNul = Object.values(d).some(v => v !== 0);
      return h('details', { class: 'groupe plie', open: nonNul },
        h('summary', { class: 'sous-titre' }, titre),
        this.champ('teinte', d, 'h', { min: -360, max: 360, pas: 0.1, aleatoire: true }),
        this.champ('saturation', d, 'sat', { min: -1, max: 1, borne: [-1, 1], aleatoire: true }),
        this.champ('luminosité', d, 'b', { min: -1, max: 1, borne: [-1, 1], aleatoire: true }),
        this.champ('opacité', d, 'a', { min: -1, max: 1, borne: [-1, 1], aleatoire: true }));
    }
    return h('div', { class: 'groupe' },
      h('div', { class: 'sous-titre' }, titre),
      this.champ('teinte', d, 'h', { min: -360, max: 360, pas: 0.1 }),
      this.champ('saturation', d, 'sat', { min: -1, max: 1, borne: [-1, 1] }),
      this.champ('luminosité', d, 'b', { min: -1, max: 1, borne: [-1, 1] }),
      this.champ('opacité', d, 'a', { min: -1, max: 1, borne: [-1, 1] }));
  }

  optionsMotifs() { return Object.keys(this.m.motifs).map(n => [n, n]); }
  optionsTours() { return Object.keys(this.m.tours).map(n => [n, n]); }

  // un cercle de motifs (le modèle l'appelle « couronne ») : motif, copies, pas
  couronne(c, retirer) {
    return h('div', { class: 'ligne-couronne' },
      this.choix('motif', this.optionsMotifs(), c, 'motif'),
      this.champ('copies', c, 'copies', { min: 1, max: 24, entier: true, borne: [1, 48] }),
      this.champ('pas (°)', c, 'pas', { min: 0, max: 180, pas: 0.5 }),
      retirer ? this.bouton('retirer', retirer, { discret: true }) : null);
  }

  // Renommer un motif ou une tour : met à jour toutes les références.
  nom(collection, ancien, type) {
    const champ = h('input', { class: 'nom', value: ancien, 'aria-label': `nom ${type === 'tour' ? 'de la tour' : 'du motif'}` });
    champ.addEventListener('change', () => {
      const nouveau = champ.value.trim();
      if (!nouveau || nouveau === ancien || nouveau in collection) { champ.value = ancien; return; }
      const entrees = Object.entries(collection).map(([k, v]) => [k === ancien ? nouveau : k, v]);
      for (const k of Object.keys(collection)) delete collection[k];
      Object.assign(collection, Object.fromEntries(entrees));
      const M = this.m.medaillon;
      if (type === 'motif') {
        for (const c of [...M.couronnesFixes, ...M.versions.flatMap(v => v.couronnes)]) if (c.motif === ancien) c.motif = nouveau;
      } else {
        for (const vs of Object.values(this.m.motifs)) for (const v of vs) for (const p of v.placements) if (p.tour === ancien) p.tour = nouveau;
        // une tour sert aussi de relief aux couches des rosaces, et de trait au flocon
        for (const R of Object.values(this.m.rosaces ?? {})) for (const c of R.couches) if (c.relief === ancien) c.relief = nouveau;
        if (this.m.medaillon?.branches?.trait === ancien) this.m.medaillon.branches.trait = nouveau;
      }
      this.structure();
    });
    return champ;
  }

  nouveauNom(collection, base) {
    let i = 2;
    while (`${base}${i}` in collection) i++;
    return `${base}${i}`;
  }

  // --- panneaux ---------------------------------------------------------------------------------------------------------

  panneauTableau() {
    const T = this.m.tableau;
    const disp = { d: T.disposition ?? 'grille' };
    const choixDisp = this.choix('disposition', [['grille', 'grille'], ['libre', 'composition libre (tailles diverses)'],
      ['pavage', 'pavage (papier peint)']], disp, 'd');
    choixDisp.querySelector('select').addEventListener('change', () => {
      T.disposition = disp.d;
      T.libre ??= { nombre: 16, tailleMin: 0.5, tailleMax: 1.5, largeur: 12, hauteur: 12, ecart: 1.06, rayon: 1 };
      T.pavage ??= { groupe: 'p4m', a: 1.2, b: 1.2, angle: 70, colonnes: 5, lignes: 5, identiques: true };
      this.structure();
    });
    const L = T.libre, P = T.pavage;
    const reglages = T.disposition === 'pavage' ? [
      this.choix('groupe', Object.entries(PAPIERS_PEINTS).map(([k, g]) => [k, g.nom]), P, 'groupe', { structure: true }),
      this.champ('maille : a', P, 'a', { min: 0.3, max: 3, pas: 0.01, borne: [0.01, 100] }),
      ...(['rectangle', 'oblique'].includes(PAPIERS_PEINTS[P.groupe]?.reseau) ? [this.champ('maille : b', P, 'b', { min: 0.3, max: 3, pas: 0.01, borne: [0.01, 100] })] : []),
      ...(PAPIERS_PEINTS[P.groupe]?.reseau === 'oblique' ? [this.champ('angle (°)', P, 'angle', { min: 30, max: 150, pas: 0.5 })] : []),
      this.champ('colonnes', P, 'colonnes', { min: 1, max: 16, entier: true, borne: [1, 60] }),
      this.champ('lignes', P, 'lignes', { min: 1, max: 16, entier: true, borne: [1, 60] }),
      this.caseACocher('figures identiques (vraie symétrie)', P, 'identiques'),
      this.caseACocher('tuile périodique (un motif à répéter sans couture)', P, 'tuile'),
      ...(P.tuile && !tuileDuPavage(P) ? [h('p', { class: 'aide' }, 'Un réseau oblique n\'a pas de tuile rectangulaire (sauf à 90°).')] : []),
    ] : T.disposition === 'libre' ? [
      this.champ('figures', L, 'nombre', { min: 1, max: 60, entier: true, borne: [0, 400] }),
      this.champ('taille mini', L, 'tailleMin', { min: 0.1, max: 3, pas: 0.01, borne: [0.01, 100] }),
      this.champ('taille maxi', L, 'tailleMax', { min: 0.1, max: 3, pas: 0.01, borne: [0.01, 100] }),
      this.champ('largeur', L, 'largeur', { min: 2, max: 30, pas: 0.1, borne: [0.1, 1000] }),
      this.champ('hauteur', L, 'hauteur', { min: 2, max: 30, pas: 0.1, borne: [0.1, 1000] }),
      this.champ('écart', L, 'ecart', { min: 0.8, max: 1.6, pas: 0.01, borne: [0.1, 10], titre: 'distance minimale entre deux figures, en somme des rayons' }),
      this.champ('rayon d\'une figure', L, 'rayon', { min: 0.3, max: 2, pas: 0.01, borne: [0.01, 100],
        titre: 'rayon d\'une figure de taille 1 (pour qu\'elles ne se chevauchent pas)' }),
    ] : [
      this.champ('lignes', T, 'lignes', { min: 1, max: 12, entier: true, borne: [1, 40] }),
      this.champ('colonnes', T, 'colonnes', { min: 1, max: 12, entier: true, borne: [1, 40] }),
      this.champ('pas de la grille', T, 'pas', { min: 0.5, max: 3, pas: 0.01, borne: [0.01, 100] }),
    ];
    // format : rapport hauteur / largeur ; en composition libre, la zone de placement prend le même rapport
    const FORMATS = [['1', 'carré'], ['0.5625', 'paysage 16:9'], ['1.7778', 'portrait 9:16'], ['0.75', 'paysage 4:3'],
      ['1.3333', 'portrait 3:4'], ['1.4142', 'A4 ou A3, portrait'], ['0.7071', 'A4 ou A3, paysage']];
    const fmt = { f: String(T.format ?? 1) };
    if (!FORMATS.some(([v]) => v === fmt.f)) FORMATS.push([fmt.f, 'autre']);
    const choixFormat = this.choix('format', FORMATS, fmt, 'f');
    const suitFormat = () => { if (T.libre) T.libre.hauteur = Math.round(T.libre.largeur * (T.format ?? 1) * 100) / 100; };
    choixFormat.querySelector('select').addEventListener('change', () => { T.format = Number(fmt.f); suitFormat(); this.structure(); });
    return h('div', {},
      choixFormat,
      this.champ('hauteur / largeur', T, 'format', { min: 0.25, max: 4, pas: 0.0001, borne: [0.1, 10], vide: '1 (carré)',
        apres: () => { suitFormat(); clearTimeout(this.attenteFormat); this.attenteFormat = setTimeout(() => this.structure(), 600); } }),
      choixDisp, ...reglages,
      this.champ('marge', T, 'marge', { min: 0, max: 3, pas: 0.01, borne: [0, 100] }),
      this.champ('recadrer', T, 'recadrer', { min: 0, max: 20, pas: 0.05, borne: [0, 1000], vide: '0 : tout le dessin',
        titre: 'largeur de la vue, centrée sur le dessin (la hauteur suit le format) ; 0 : tout le dessin, avec la marge' }),
      h('div', { class: 'sous-titre' }, 'fond'),
      this.couleur(T.fond));
  }

  panneauDepart() {
    const M = this.m.medaillon;
    const type = { type: M.type ?? 'couronnes' };
    const choixType = this.choix('type', [['couronnes', 'cercles et récursion (CFDG)'], ['branches', 'flocon à branches'],
      ['rosace', 'rosace (couches)']], type, 'type');
    choixType.querySelector('select').addEventListener('change', () => { changeType(this.m, type.type); this.structure(); });
    const palette = M.palette ?? []; // ne pas créer la palette en affichant : le tableau serait vu comme modifié
    return h('div', {},
      choixType,
      M.type === 'rosace' ? this.choix('rosace', Object.keys(this.m.rosaces).map(n => [n, n]), M, 'rosace') : null,
      this.champ('rotation (°)', M, 'rotation', { min: 0, max: 360, pas: 0.5, aleatoire: true }),
      this.champ('échelle', M, 'echelle', { min: 0.1, max: 2, pas: 0.01, aleatoire: true }),
      h('div', { class: 'sous-titre' }, palette.length ? 'couleur de départ (remplacée par la palette)' : 'couleur de départ'),
      palette.length ? null : this.couleur(M.couleur, { opacite: true, teinteAleatoire: true }),
      h('div', { class: 'sous-titre' }, 'palette : chaque figure tire une de ces couleurs'),
      ...palette.map((c, i) => h('div', { class: 'carte' },
        h('div', { class: 'entete' },
          h('input', { class: 'nom', value: c.nom ?? '', placeholder: 'nom', 'aria-label': 'nom de la couleur',
            onchange: e => { c.nom = e.target.value; this.change(); } }),
          this.bouton('retirer', () => { palette.splice(i, 1); this.structure(); }, { discret: true })),
        this.couleur(c),
        this.champ('poids', c, 'poids', { min: 0, max: 5, pas: 0.05, borne: [0, 1000] }))),
      this.bouton('+ couleur', () => {
        const c = palette.length ? structuredClone(palette[palette.length - 1]) : { ...M.couleur, poids: 1 };
        for (const k of ['h', 'sat', 'b']) if (typeof c[k] !== 'number') c[k] = 0.5;
        if (typeof c.h !== 'number' || c.h === 0.5) c.h = 0;
        c.nom = ''; c.poids ??= 1; delete c.a;
        M.palette = [...palette, c];
        this.structure();
      }, { discret: true }));
  }

  caseACocher(etiquette, obj, cle) {
    const c = h('input', { type: 'checkbox', checked: !!obj[cle] });
    c.addEventListener('change', () => { obj[cle] = c.checked; this.change(); });
    return h('label', { class: 'champ case-champ' }, h('span', {}, etiquette), c);
  }

  // --- rosaces ----------------------------------------------------------------------------------------------------------

  panneauRosaces() {
    const rosaces = this.m.rosaces, { rosaces: utilisees } = utilisations(this.m);
    const tours = this.optionsTours(), noms = Object.keys(rosaces).map(n => [n, n]);
    return h('div', {},
      ...Object.entries(rosaces).map(([nom, R]) => {
        const type = { t: 'petales' };
        return h('div', { class: 'carte' },
          h('div', { class: 'entete' }, this.nomRosace(nom),
            this.bouton('dupliquer', () => { rosaces[this.nouveauNom(rosaces, nom)] = structuredClone(R); this.structure(); }, { discret: true }),
            this.bouton('supprimer', () => { delete rosaces[nom]; this.structure(); },
              { discret: true, desactive: utilisees.has(nom), titre: utilisees.has(nom) ? 'utilisée (figure, satellites ou centre)' : undefined })),
          this.champ('ordre : pétales', R, 'petales', { min: 3, max: 48, entier: false, aleatoire: true, borne: [1, 200] }),
          this.champ('décalage des pétales', R, 'decalagePetales', { min: 0, max: 1, pas: 0.05, aleatoire: true,
            titre: 'en fraction du pas : 0,5 = un creux sur l\'axe au lieu d\'un pétale' }),
          this.champ('ordre : satellites', R, 'ordre', { min: 1, max: 16, entier: false, aleatoire: true, borne: [1, 100] }),
          this.champ('décalage des satellites', R, 'decalageOrdre', { min: 0, max: 1, pas: 0.05, aleatoire: true }),
          h('div', { class: 'sous-titre' }, 'couches, de la plus basse à la plus haute'),
          ...R.couches.map((c, j) => this.couche(R, c, j, tours, noms)),
          h('div', { class: 'boutons' },
            this.choix(null, Object.entries(NOMS_COUCHES), type, 't'),
            this.bouton('+ couche', () => {
              R.couches.push(nouvelleCouche(type.t, tours[0]?.[0], Object.keys(rosaces).find(n => n !== nom) ?? nom));
              this.structure();
            }, { discret: true })));
      }),
      this.bouton('+ rosace', () => {
        rosaces[this.nouveauNom(rosaces, 'rosace')] = {
          petales: 8, decalagePetales: 0, ordre: 6, decalageOrdre: 0,
          couches: [nouvelleCouche('petales', tours[0]?.[0]), nouvelleCouche('anneau', tours[0]?.[0])],
        };
        this.structure();
      }));
  }

  nomRosace(ancien) {
    const rosaces = this.m.rosaces;
    const champ = h('input', { class: 'nom', value: ancien, 'aria-label': 'nom de la rosace' });
    champ.addEventListener('change', () => {
      const nouveau = champ.value.trim();
      if (!nouveau || nouveau === ancien || nouveau in rosaces) { champ.value = ancien; return; }
      const entrees = Object.entries(rosaces).map(([k, v]) => [k === ancien ? nouveau : k, v]);
      for (const k of Object.keys(rosaces)) delete rosaces[k];
      Object.assign(rosaces, Object.fromEntries(entrees));
      if (this.m.medaillon.rosace === ancien) this.m.medaillon.rosace = nouveau;
      for (const R of Object.values(rosaces)) for (const c of R.couches) if (c.rosace === ancien) c.rosace = nouveau;
      this.structure();
    });
    return champ;
  }

  couche(R, c, j, tours, rosaces) {
    const C = R.couches;
    const r = (etiquette, cle, o = {}) => this.champ(etiquette, c, cle, { min: 0, max: 1.2, pas: 0.005, aleatoire: true, ...o });
    const champs = {
      disque: () => [r('rayon', 'rayon')],
      anneau: () => [r('rayon', 'rayon'), r('largeur', 'largeur', { max: 0.5 })],
      trou: () => [r('rayon', 'rayon')],
      petales: () => [
        this.choix('forme', [...FORMES_PETALES.map(f => [f, NOMS_FORMES[f]]), ['CHEMIN', 'chemin SVG (pétale libre)']], c, 'forme', { structure: true }),
        ...(c.forme === 'CHEMIN' ? this.champsChemin(c, PETALE_SVG) : []),
        r('nombre', 'nombre', { max: 48, pas: 1, vide: 'celui de la rosace' }),
        r('départ (rayon)', 'depart'), r('longueur', 'longueur'),
        r('largeur', 'largeur', { max: 2, titre: '1 : les pétales se touchent (ou 0,62 × leur longueur au plus)' }),
        r('décalage', 'decalage', { vide: 'celui de la rosace', titre: 'en fraction du pas' }),
        r('moulinet (°)', 'moulinet', { min: -60, max: 60, pas: 0.5 }),
        r('évidé', 'evide', { max: 0.45, titre: 'épaisseur du contour, en fraction de la largeur ; 0 : pétale plein' }),
        this.derive(c.alterne, 'un pétale sur deux : dérive de couleur', true)],
      perles: () => [r('nombre', 'nombre', { max: 64, pas: 1, vide: 'celui de la rosace' }), r('rayon', 'rayon'),
        r('taille', 'taille', { max: 0.3 }), r('décalage', 'decalage')],
      satellites: () => [
        this.choix('rosace', rosaces, c, 'rosace'), r('rayon', 'rayon'),
        r('taille', 'taille', { max: 0.5, titre: 'rayon des satellites (réduit s\'il le faut pour qu\'ils ne se touchent pas)' }),
        r('décalage', 'decalage', { vide: 'celui de la rosace' }), this.caseACocher('trous dessous', c, 'trous'),
        r('rayons vers le bord', 'rayonsBord', { max: 0.15, titre: 'largeur ; 0 : aucun' }), r('jusqu\'à', 'limite'),
        r('rayons vers le centre', 'rayonsCentre', { max: 0.15, titre: 'largeur ; 0 : aucun' }), r('depuis', 'centre')],
      centre: () => [this.choix('rosace', rosaces, c, 'rosace'), r('taille', 'taille'), this.caseACocher('trou dessous', c, 'trou')],
      arcs: () => [r('distance', 'distance', { max: 2 }), r('rayon', 'rayon', { max: 2 }), r('largeur', 'largeur', { max: 0.2 }),
        r('décalage', 'decalage'), this.caseACocher('arcs opposés aussi', c, 'opposes'), r('coupés au rayon', 'limite')],
      chemin: () => [...this.champsChemin(c), r('nombre', 'nombre', { max: 48, pas: 1, titre: 'copies autour du centre' }),
        r('rayon', 'rayon', { titre: 'distance au centre' }), r('taille', 'taille', { max: 3 }), r('décalage', 'decalage')],
      flocon: () => [r('taille', 'taille', { titre: 'rayon du flocon' }), r('rotation (°)', 'rotation', { min: 0, max: 60, pas: 0.5 }),
        ...this.champsBranches(c.branches)],
      anneauxPetales: () => [
        this.poidsFormes(c),
        r('portée', 'portee', { max: 1.6 }), r('longueur', 'longueur', { max: 0.6, titre: 'du premier anneau, en fraction de la portée' }),
        r('raccourcissement', 'raccourcissement', { titre: 'vers le centre' }), r('pas', 'pas', { titre: 'avance d\'un anneau au suivant, en longueurs' }),
        r('fin (rayon)', 'fin'), this.champ('anneaux au plus', c, 'maxAnneaux', { min: 1, max: 24, entier: true, borne: [1, 60] }),
        r('torsion (°)', 'torsion', { min: -90, max: 180, pas: 0.25, titre: 'rotation d\'un anneau au suivant' }),
        r('moulinet (°)', 'moulinet', { min: -60, max: 60, pas: 0.5 }),
        r('densité', 'densite', { min: 0.3, max: 3, titre: 'grand : moins de pétales' }),
        this.champ('pétales au plus', c, 'maxPetales', { min: 6, max: 96, entier: true, borne: [6, 200] }),
        this.derive(c.alterne, 'un pétale sur deux : dérive de couleur', true),
        this.derive(c.deriveAnneau, 'd\'un anneau au suivant : dérive de couleur', true)],
    };
    const deplace = d => { C.splice(j + d, 0, C.splice(j, 1)[0]); this.structure(); };
    return h('div', { class: 'sous-carte' },
      h('div', { class: 'entete' }, h('strong', {}, NOMS_COUCHES[c.type]),
        this.bouton('↑', () => deplace(-1), { discret: true, desactive: j === 0, titre: 'plus bas dans la pile' }),
        this.bouton('↓', () => deplace(1), { discret: true, desactive: j === C.length - 1, titre: 'plus haut dans la pile' }),
        this.bouton('dupliquer', () => { C.splice(j + 1, 0, structuredClone(c)); this.structure(); }, { discret: true }),
        this.bouton('supprimer', () => { C.splice(j, 1); this.structure(); }, { discret: true })),
      this.champ('présence', c, 'presence', { min: 0, max: 1, pas: 0.01, borne: [0, 1], titre: 'probabilité que la couche soit dessinée' }),
      c.type === 'trou' ? null : this.choix('relief', tours, c, 'relief'),
      ...champs[c.type](),
      c.type === 'trou' ? null : this.derive(c.couleur, 'dérive de couleur de la couche', true));
  }

  // Un chemin SVG (attribut d) et son dessin : remplir ou tracer, épaisseur, jointures, extrémités.
  champsChemin(c, defaut) {
    if (c.svg === undefined && defaut) c.svg = defaut;
    const zone = h('textarea', { class: 'svg-chemin', rows: 3, spellcheck: 'false' });
    zone.value = c.svg ?? '';
    zone.addEventListener('change', () => { c.svg = zone.value.trim(); this.change(); });
    return [
      h('div', { class: 'sous-titre' }, 'chemin SVG (attribut d, recadré dans le carré unité)'), zone,
      this.choix('mode', [['remplir', 'remplir'], ['tracer', 'tracer (trait)']], c, 'mode', { structure: true }),
      ...(c.mode === 'tracer' ? [
        this.champ('épaisseur', c, 'epaisseur', { min: 0.002, max: 0.3, pas: 0.001, borne: [0.0001, 2] }),
        this.choix('jointures', [['arrondie', 'arrondies'], ['onglet', 'en onglet'], ['biseau', 'en biseau']], c, 'jointure'),
        this.choix('extrémités', [['arrondie', 'arrondies'], ['plate', 'plates'], ['carree', 'carrées']], c, 'extremite'),
      ] : []),
    ];
  }

  // Les formes des anneaux de pétales, tirées au sort pour chaque anneau : un poids par forme.
  poidsFormes(c) {
    const poids = Object.fromEntries(FORMES_PETALES.map(f => [f, c.formes.filter(x => x === f).length]));
    return h('div', { class: 'groupe' },
      h('div', { class: 'sous-titre' }, 'formes des pétales (poids, tirées pour chaque anneau)'),
      h('div', { class: 'poids-formes' }, ...FORMES_PETALES.map(f => this.champ(NOMS_FORMES[f], poids, f, {
        compact: true, borne: [0, 20], entier: true,
        apres: () => {
          const formes = FORMES_PETALES.flatMap(g => Array(poids[g]).fill(g));
          c.formes = formes.length ? formes : ['PETALE'];
        },
      }))));
  }

  panneauVersions() {
    const vs = this.m.medaillon.versions;
    const total = () => vs.reduce((s, v) => s + v.poids, 0);
    const probas = [];
    const majProbas = () => probas.forEach((e, i) => { e.textContent = pourcent(total() ? vs[i].poids / total() : 0); });
    const cartes = vs.map((v, i) => {
      const proba = h('span', { class: 'proba' });
      probas.push(proba);
      return h('div', { class: 'carte' },
        h('div', { class: 'entete' }, h('strong', {}, `Version ${i + 1}`), proba,
          this.bouton('dupliquer', () => { vs.splice(i + 1, 0, structuredClone(v)); this.structure(); }, { discret: true }),
          this.bouton('supprimer', () => { vs.splice(i, 1); this.structure(); },
            { discret: true, desactive: vs.length === 1, titre: vs.length === 1 ? 'il faut au moins une version' : undefined })),
        this.champ('poids', v, 'poids', { min: 0, max: 5, pas: 0.05, borne: [0, 1000], apres: majProbas }),
        h('div', { class: 'sous-titre' }, 'cercles de motifs'),
        ...v.couronnes.map((c, j) => this.couronne(c, () => { v.couronnes.splice(j, 1); this.structure(); })),
        this.bouton('+ cercle', () => { v.couronnes.push(couronne(Object.keys(this.m.motifs)[0], 4)); this.structure(); },
          { discret: true, desactive: !Object.keys(this.m.motifs).length }),
        h('div', { class: 'sous-titre' }, 'suite : la figure suivante'),
        this.champ('échelle', v.suite, 'echelle', { min: 0.05, max: 0.99, pas: 0.01, aleatoire: true, borne: [0.001, 0.999] }),
        this.champ('rotation (°)', v.suite, 'rotation', { min: -180, max: 180, pas: 0.5, aleatoire: true }),
        this.champ('couche (z)', v.suite, 'z', { min: -100, max: 200, pas: 1,
          titre: 'plus grand : la figure suivante passe devant les tours de celle-ci' }),
        this.derive(v.suite));
    });
    majProbas();
    return h('div', {}, ...cartes,
      this.bouton('+ version', () => {
        vs.push({ poids: 1, couronnes: [couronne(Object.keys(this.m.motifs)[0], 4)], suite: nouvelleSuite() });
        this.structure();
      }, { desactive: !Object.keys(this.m.motifs).length }));
  }

  panneauBranches() {
    const B = this.m.medaillon.branches;
    return h('div', {}, this.choix('trait', this.optionsTours(), B, 'trait', { structure: true }), ...this.champsBranches(B));
  }

  // Les réglages d'un flocon à branches (figure de type branches, ou couche « flocon » d'une rosace).
  champsBranches(B) {
    return [
      this.champ('bras', B, 'bras', { min: 2, max: 12, entier: true, borne: [1, 36] }),
      this.champ('largeur des bras', B, 'largeur', { min: 0.005, max: 0.3, pas: 0.005, borne: [0.001, 2], aleatoire: true,
        titre: 'tirée une fois par flocon si c\'est une valeur au hasard' }),
      this.champ('cœur : longueur', B, 'coeur', { min: 0, max: 1, pas: 0.01, borne: [0, 4], titre: '0 : pas de cœur' }),
      this.champ('cœur : largeur', B, 'coeurLargeur', { min: 0, max: 0.6, pas: 0.01, borne: [0, 4] }),
      this.champ('niveaux', B, 'profondeur', { min: 0, max: 4, entier: true, borne: [0, 4],
        titre: '0 : bras seuls ; 1 : bras et ramifications ; 2 : les ramifications en portent d\'autres…' }),
      h('div', { class: 'sous-titre' }, 'ramifications (sur chaque branche)'),
      this.champ('nombre', B, 'nombre', { min: 0, max: 8, entier: false, aleatoire: true, borne: [0, 12],
        titre: 'un nombre, « 2 ; 3 ; 4 » ou « 2 à 4 »' }),
      this.champ('position', B, 'position', { min: 0, max: 1, pas: 0.01, aleatoire: true,
        titre: 'où elles partent : fraction de la longueur de la branche' }),
      this.champ('longueur', B, 'longueur', { min: 0, max: 1.5, pas: 0.01, aleatoire: true,
        titre: 'fraction de ce qui reste de la branche après leur départ' }),
      this.champ('angle (°)', B, 'angle', { min: 0, max: 180, pas: 0.5, aleatoire: true }),
      this.champ('finesse', B, 'finesse', { min: 0.2, max: 1.5, pas: 0.01, borne: [0.01, 4],
        titre: 'largeur d\'un niveau par rapport au précédent' }),
      this.derive(B.derive, 'dérive de couleur à chaque niveau de ramification', true)];
  }

  panneauFixes() {
    const fx = this.m.medaillon.couronnesFixes;
    return h('div', {},
      ...fx.map((c, i) => h('div', { class: 'carte' },
        this.couronne(c, () => { fx.splice(i, 1); this.structure(); }),
        this.champ('échelle', c, 'echelle', { min: 0.1, max: 2, pas: 0.01, aleatoire: true }),
        this.champ('rotation (°)', c, 'rotation', { min: -180, max: 180, pas: 0.5, aleatoire: true,
          titre: 'en plus de la rotation de départ de la figure' }),
        this.couleur(c.couleur, { teinteAleatoire: true }))),
      this.bouton('+ cercle fixe', () => {
        fx.push({ ...couronne(Object.keys(this.m.motifs)[0], 4), echelle: 0.9, rotation: 0, couleur: { h: 120, sat: 0.5, b: 0.6 } });
        this.structure();
      }, { desactive: !Object.keys(this.m.motifs).length }));
  }

  panneauMotifs() {
    const motifs = this.m.motifs, { motifs: utilises } = utilisations(this.m);
    const tours = Object.keys(this.m.tours);
    return h('div', {},
      ...Object.entries(motifs).map(([nom, versions]) => {
        const total = () => versions.reduce((s, v) => s + v.poids, 0);
        const probas = [];
        const majProbas = () => probas.forEach((e, i) => { e.textContent = pourcent(total() ? versions[i].poids / total() : 0); });
        const carte = h('div', { class: 'carte' },
          h('div', { class: 'entete' }, this.nom(motifs, nom, 'motif'),
            this.bouton('supprimer', () => { delete motifs[nom]; this.structure(); },
              { discret: true, desactive: utilises.has(nom), titre: utilises.has(nom) ? 'utilisé par un cercle' : undefined })),
          ...versions.map((v, i) => {
            const proba = h('span', { class: 'proba' });
            probas.push(proba);
            return h('div', { class: 'sous-carte' },
              h('div', { class: 'entete' }, h('span', {}, `version ${i + 1}`), proba,
                this.bouton('supprimer', () => { versions.splice(i, 1); this.structure(); },
                  { discret: true, desactive: versions.length === 1 })),
              versions.length > 1 ? this.champ('poids', v, 'poids', { min: 0, max: 5, pas: 0.05, borne: [0, 1000], apres: majProbas }) : null,
              h('div', { class: 'placements' },
                h('div', { class: 'placement titres' }, ...['tour', 'x', 'y', 'rotation', 'échelle', ''].map(t => h('span', {}, t))),
                ...v.placements.map((p, j) => h('div', { class: 'placement' },
                  this.choix(null, tours.map(n => [n, n]), p, 'tour'),
                  this.champ('', p, 'x', { compact: true }),
                  this.champ('', p, 'y', { compact: true }),
                  this.champ('', p, 'r', { compact: true }),
                  this.champ('', p, 's', { compact: true }),
                  this.bouton('×', () => { v.placements.splice(j, 1); this.structure(); }, { discret: true, titre: 'retirer' })))),
              h('div', { class: 'boutons' },
                this.bouton('+ tour posée', () => { v.placements.push({ tour: tours[0], x: 0, y: 0, r: 0, s: 1 }); this.structure(); },
                  { discret: true, desactive: !tours.length }),
                this.bouton('gabarit : grande + 3 aux sommets', () => {
                  v.placements = placementsSommets(tours[0], tours[1] ?? tours[0]); this.structure();
                }, { discret: true, desactive: !tours.length, titre: 'remplace les tours posées : la 1re tour au centre, la 2e (× 0,5) aux trois sommets' })));
          }),
          this.bouton('+ version du motif', () => { versions.push(structuredClone(versions[versions.length - 1])); this.structure(); },
            { discret: true }));
        majProbas();
        return carte;
      }),
      this.bouton('+ motif', () => {
        motifs[this.nouveauNom(motifs, 'motif')] = [{ poids: 1, placements: tours.length ? placementsSommets(tours[0], tours[1] ?? tours[0]) : [] }];
        this.structure();
      }));
  }

  panneauTours() {
    const tours = this.m.tours, { tours: utilises } = utilisations(this.m);
    return h('div', {},
      ...Object.entries(tours).map(([nom, t]) => h('div', { class: 'carte' },
        h('div', { class: 'entete' }, this.nom(tours, nom, 'tour'),
          this.bouton('supprimer', () => { delete tours[nom]; this.structure(); },
            { discret: true, desactive: utilises.has(nom), titre: utilises.has(nom) ? 'posée dans un motif' : undefined })),
        this.choix('forme', FORMES.map(f => [f, NOMS_FORMES[f]]), t, 'forme'),
        this.champ('taille de la forme', t, 'taille', { min: 0.1, max: 2, pas: 0.01, borne: [0.001, 100] }),
        this.champ('raison', t, 'raison', { min: 0.9, max: 0.995, pas: 0.001, borne: [0.5, 0.995],
          titre: 'facteur de réduction à chaque étage : plus proche de 1, plus d\'étages et un dégradé plus doux' }),
        this.champ('couche (z) par étage', t, 'z', { min: 0, max: 10, pas: 1 }),
        this.derive(t))),
      this.bouton('+ tour', () => { tours[this.nouveauNom(tours, 'tour')] = nouvelleTour(); this.structure(); }));
  }
}
