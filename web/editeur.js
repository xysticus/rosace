// Les panneaux d'édition d'un tableau (voir modele.js pour le sens de chaque réglage).
// L'éditeur modifie le modèle en place et appelle change() ; quand la structure change (ajout, suppression, renommage), il
// reconstruit ses panneaux.

import { lisValeur, ecrisValeur } from './valeurs.js';
import { FORMES, NOMS_FORMES, placementsSommets, nouvelleTour, nouvelleSuite, couronne, utilisations, changeType } from './modele.js';
import { hsbVersRgb } from './rendu_gl.js';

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
    this.ouverts = new Set(location.search.includes('tout') ? ['tableau', 'medaillon', 'versions', 'fixes', 'motifs', 'tours', 'branches']
      : ['tableau', 'medaillon', 'versions', 'branches']);
  }

  affiche(modele) { this.m = modele; this.reconstruit(); }

  reconstruit() {
    const defilement = this.racine.scrollTop;
    const tours = this.panneau('tours', 'Tours', 'Une forme redessinée en se réduisant, chaque fois un peu plus haut, avec une couleur qui ' +
      'dérive : c\'est ce qui fait les dégradés.', this.panneauTours());
    const debut = [
      this.panneau('tableau', 'Tableau', 'La grille de médaillons et le fond.', this.panneauTableau()),
      this.panneau('medaillon', 'Médaillon : départ', 'Ce que reçoit chaque médaillon de la grille.', this.panneauDepart()),
    ];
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
      this.panneau('versions', 'Médaillon : récursion',
        'À chaque étage, une version est tirée au sort selon son poids : elle dessine une ou des couronnes, puis relance le ' +
        'médaillon en plus petit (la suite), jusqu\'à ce qu\'il soit plus petit qu\'un pixel.', this.panneauVersions()),
      this.panneau('fixes', 'Couronnes fixes', 'Dessinées une fois, sous le médaillon, chacune avec sa couleur.', this.panneauFixes()),
      this.panneau('motifs', 'Motifs', 'Une couronne répète un motif ; un motif pose des tours. Plusieurs versions : tirées au sort.',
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
    titre, apres } = {}) {
    const texte = h('input', { class: 'valeur', value: ecrisValeur(obj[cle]), inputmode: aleatoire ? 'text' : 'decimal',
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
      const v = lisValeur(texte.value, { aleatoire });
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
  derive(d, titre = 'dérive de couleur à chaque étage') {
    return h('div', { class: 'groupe' },
      h('div', { class: 'sous-titre' }, titre),
      this.champ('teinte', d, 'h', { min: -360, max: 360, pas: 0.1 }),
      this.champ('saturation', d, 'sat', { min: -1, max: 1, borne: [-1, 1] }),
      this.champ('luminosité', d, 'b', { min: -1, max: 1, borne: [-1, 1] }),
      this.champ('opacité', d, 'a', { min: -1, max: 1, borne: [-1, 1] }));
  }

  optionsMotifs() { return Object.keys(this.m.motifs).map(n => [n, n]); }
  optionsTours() { return Object.keys(this.m.tours).map(n => [n, n]); }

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
    return h('div', {},
      this.champ('lignes', T, 'lignes', { min: 1, max: 12, entier: true, borne: [1, 40] }),
      this.champ('colonnes', T, 'colonnes', { min: 1, max: 12, entier: true, borne: [1, 40] }),
      this.champ('pas de la grille', T, 'pas', { min: 0.5, max: 3, pas: 0.01, borne: [0.01, 100] }),
      this.champ('marge', T, 'marge', { min: 0, max: 3, pas: 0.01, borne: [0, 100] }),
      h('div', { class: 'sous-titre' }, 'fond'),
      this.couleur(T.fond));
  }

  panneauDepart() {
    const M = this.m.medaillon;
    const type = { type: M.type ?? 'couronnes' };
    const choixType = this.choix('type', [['couronnes', 'couronnes et récursion (CFDG)'], ['branches', 'flocon à branches']], type, 'type');
    choixType.querySelector('select').addEventListener('change', () => { changeType(this.m, type.type); this.structure(); });
    return h('div', {},
      choixType,
      this.champ('rotation (°)', M, 'rotation', { min: 0, max: 360, pas: 0.5, aleatoire: true }),
      this.champ('échelle', M, 'echelle', { min: 0.1, max: 2, pas: 0.01, aleatoire: true }),
      h('div', { class: 'sous-titre' }, 'couleur de départ'),
      this.couleur(M.couleur, { opacite: true, teinteAleatoire: true }));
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
        h('div', { class: 'sous-titre' }, 'couronnes'),
        ...v.couronnes.map((c, j) => this.couronne(c, () => { v.couronnes.splice(j, 1); this.structure(); })),
        this.bouton('+ couronne', () => { v.couronnes.push(couronne(Object.keys(this.m.motifs)[0], 4)); this.structure(); },
          { discret: true, desactive: !Object.keys(this.m.motifs).length }),
        h('div', { class: 'sous-titre' }, 'suite : le médaillon suivant'),
        this.champ('échelle', v.suite, 'echelle', { min: 0.05, max: 0.99, pas: 0.01, aleatoire: true, borne: [0.001, 0.999] }),
        this.champ('rotation (°)', v.suite, 'rotation', { min: -180, max: 180, pas: 0.5, aleatoire: true }),
        this.champ('couche (z)', v.suite, 'z', { min: -100, max: 200, pas: 1,
          titre: 'plus grand : le médaillon suivant passe devant les tours de celui-ci' }),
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
    return h('div', {},
      this.choix('trait', this.optionsTours(), B, 'trait', { structure: true }),
      this.champ('bras', B, 'bras', { min: 2, max: 12, entier: true, borne: [1, 36] }),
      this.champ('largeur des bras', B, 'largeur', { min: 0.005, max: 0.3, pas: 0.005, borne: [0.001, 2] }),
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
      this.derive(B.derive, 'dérive de couleur à chaque niveau de ramification'));
  }

  panneauFixes() {
    const fx = this.m.medaillon.couronnesFixes;
    return h('div', {},
      ...fx.map((c, i) => h('div', { class: 'carte' },
        this.couronne(c, () => { fx.splice(i, 1); this.structure(); }),
        this.champ('échelle', c, 'echelle', { min: 0.1, max: 2, pas: 0.01, aleatoire: true }),
        this.champ('rotation (°)', c, 'rotation', { min: -180, max: 180, pas: 0.5, aleatoire: true,
          titre: 'en plus de la rotation de départ du médaillon' }),
        this.couleur(c.couleur, { teinteAleatoire: true }))),
      this.bouton('+ couronne fixe', () => {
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
              { discret: true, desactive: utilises.has(nom), titre: utilises.has(nom) ? 'utilisé par une couronne' : undefined })),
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
