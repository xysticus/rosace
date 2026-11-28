// L'éditeur de graphe : des boîtes posées sur un plan (déplacer, zoomer), reliées par des liens tirés d'une prise à l'autre.
// Sur ordinateur : le graphe, et les réglages de la boîte choisie dans le panneau ; sur téléphone (écran étroit) : pas de
// graphe, seulement les réglages des boîtes, rangés par boîte (voir etude_noeuds.md).
//
// Le graphe est modifié en place ; change() prévient la page (redessiner, adresse). Annuler / rétablir : instantanés JSON.

import { BOITES, OPERATIONS, range, compileGraphe, grouperBoites, degrouperBoite, parametresDuGroupe, nouvelId, SORTIES, VERS_RECURSION } from './graphe.js';
import { developpePourImage, graineDeTexte, couleurDeFond } from './moteur.js';
import { RenduGL, hsbVersRgb } from './rendu_gl.js';
import { PAPIERS_PEINTS, FRISES } from './symetries.js';
import { Editeur } from './editeur.js';
import { lisValeur } from './valeurs.js';
import { NOMS_FORMES } from './modele.js';
import { FORMES } from './moteur.js';

const NS = 'http://www.w3.org/2000/svg';
const LARGEUR_BOITE = 190;
const FAMILLES = { sources: 'Sources', placer: 'Placer', combiner: 'Combiner', recursion: 'Récursion et groupes',
  fournies: 'Boîtes fournies', valeurs: 'Valeurs', sorties: 'Sorties' };

// Libellés et bornes des réglages (curseurs du panneau).
const REGLAGES = {
  x: ['x', -2, 2], y: ['y', -2, 2], r: ['rotation (°)', -180, 180], s: ['échelle', 0, 3], sy: ['échelle en y', 0, 3],
  z: ['couche (z)', -100, 200], h: ['teinte', -360, 360], sat: ['saturation', -1, 1], b: ['luminosité', -1, 1], a: ['opacité', -1, 1],
  nombre: ['nombre', 1, 48], pas: ['pas (°)', 0, 180], decalage: ['décalage (°)', -180, 180], angle: ['angle (°)', 0, 180],
  probabilite: ['probabilité', 0, 1], taille: ['taille', 0.1, 3], raison: ['raison', 0.8, 0.995], q: ['rayon intérieur', 0, 1],
  alpha: ['demi-ouverture (°)', 0, 180], valeur: ['valeur', -2, 2], rotation: ['rotation (°)', 0, 360], echelle: ['échelle', 0.1, 3],
  lignes: ['lignes', 1, 12], colonnes: ['colonnes', 1, 12], marge: ['marge', 0, 3], format: ['hauteur / largeur', 0.25, 4],
  tailleMin: ['taille mini', 0.1, 3], tailleMax: ['taille maxi', 0.1, 3], largeur: ['largeur', 1, 30], hauteur: ['hauteur', 1, 30],
  ecart: ['écart', 0.8, 1.6], rayon: ['rayon d\'une figure', 0.3, 2], defaut: ['valeur par défaut', -2, 2],
  dx: ['écart en x', 0, 3], dy: ['écart en y', 0, 3], epaisseur: ['épaisseur', 0.002, 0.3],
  ordre: ['ordre', 1, 24], axe: ['axe du miroir (°)', 0, 180], compteur: ['compteur (0 : sans)', 0, 16],
  angle: ['angle (°)', 30, 150], recadrer: ['recadrer (largeur ; 0 : auto)', 0, 20],
};
// a et b désignent ailleurs l'opacité et la luminosité : pour le pavage, ce sont les côtés de la maille
const REGLAGES_PAVAGE = { a: ['maille : a', 0.2, 3], b: ['maille : b', 0.2, 3] };
const reglage = (type, cle) => ((type === 'pavage' || type === 'pavageTableau') && REGLAGES_PAVAGE[cle]) || REGLAGES[cle];
const ENTIERS = new Set(['nombre', 'lignes', 'colonnes', 'ordre']);
// le pas de Grille s'appelle aussi « pas »
const libelle = (type, cle) => (type === 'grille' && cle === 'pas' ? 'pas de la grille' : type === 'sommets' && cle === 'rayon' ? 'rayon'
  : type === 'frise' && cle === 'pas' ? 'pas' : type === 'frise' && cle === 'largeur' ? 'largeur du cadre' : type === 'frise' && cle === 'hauteur' ? 'hauteur du cadre'
  : type === 'calcul' ? cle : reglage(type, cle)?.[0] ?? cle);
const estValeur = v => v === null || typeof v === 'number' || (v && typeof v === 'object' && (v.choix || v.hasard));

// Une position de boîte qui n'est pas un nombre (fichier abîmé) rendrait la vue invalide : on la remplace, aussi dans les groupes.
function reparePositions(G) {
  let k = 0;
  for (const n of Object.values(G?.noeuds ?? {})) {
    if (!Number.isFinite(n.x) || !Number.isFinite(n.y)) { // rangées au-dessus du graphe, où elles se voient
      if (!Number.isFinite(n.x)) n.x = 40 + 220 * (k % 4);
      if (!Number.isFinite(n.y)) n.y = -300 - 200 * Math.floor(k / 4);
      k++;
    }
    if (n.type === 'groupe') reparePositions(n.reglages.graphe);
  }
}

function el(tag, attrs = {}, ...enfants) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...enfants.flat().filter(x => x !== null && x !== undefined));
  return e;
}
// Le sous-titre d'une boîte (forme, opération, nom du groupe…).
function sousTitreDe(n) {
  const R = n.reglages;
  return {
    tour: NOMS_FORMES[R.forme] ?? R.forme?.toLowerCase(), forme: NOMS_FORMES[R.forme] ?? R.forme?.toLowerCase(),
    calcul: `${R.op}${R.fige ? ', figée' : ''}`, chemin: R.mode === 'tracer' ? 'tracé' : 'rempli',
    symetrie: `${R.groupe === 'diedral' ? 'D' : 'C'}${typeof R.ordre === 'number' ? R.ordre : 'n'}`,
    pavage: R.groupe, pavageTableau: R.groupe, frise: `${R.groupe}${R.trace === 'cadre' ? ', en cadre' : ''}`, nombre: R.fige ? 'figée' : 'par copie', suite: `→ ${R.recursion}`,
    auBout: `→ ${R.recursion}`, compteur: `de ${R.recursion}`, recursion: R.compteur && R.compteur !== 0 ? 'avec compteur' : '',
    groupe: `${R.nom} (${Object.keys(R.graphe?.noeuds ?? {}).length} boîtes)`,
    rosace: R.rosace ?? '', flocon: R.branches ? `${R.branches.bras} bras` : '', entreeGroupe: R.nom ?? '',
  }[n.type] ?? '';
}
const egal = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Capturer le pointeur (les mouvements hors de l'élément restent à lui) ; sans effet si le navigateur refuse.
function capture(e, id) { try { e.setPointerCapture(id); } catch { /* pointeur inconnu : on s'en passe */ } }

const fmt = v => (v === null || v === undefined ? '' : typeof v === 'number' ? String(Math.round(v * 1000) / 1000).replace('.', ',')
  : v.choix ? v.choix.join(' ; ').replaceAll('.', ',') : v.hasard ? `${v.hasard[0]} à ${v.hasard[1]}`.replaceAll('.', ',') : '…');

export class EditeurNoeuds {
  // zone : élément du graphe ; panneau : élément des réglages ; change() : le graphe a changé
  constructor(zone, panneau, change) {
    Object.assign(this, { zone, panneau, change });
    this.vue = { x: 0, y: 0, z: 0.8 };
    this.pile = [];           // graphes ouverts (le principal, puis les groupes où l'on est entré)
    this.selection = null;      // la boîte réglée dans le panneau
    this.choix = new Set();     // les boîtes choisies (Maj+clic, rectangle) : déplacer, supprimer, grouper ensemble
    this.historique = []; this.futur = [];
    this.erreurNoeud = null;
    this.deplies = new Set(); // boîtes dont tous les réglages sont montrés
    this.outils = new Editeur(el('div'), () => this.modifie(true));
    this.outils.structure = () => this.modifie(); // un choix (forme, opération…) change l'allure de la boîte
    this.etroit = matchMedia('(max-width: 959px)');
    this.etroit.addEventListener('change', () => this.dessine());
    this.construitZone();
  }

  get G() { return this.pile[this.pile.length - 1]; }

  affiche(modele) {
    this.modele = modele;
    reparePositions(modele.graphe);
    this.pile = [modele.graphe];
    this.selection = null; this.choix.clear();
    this.historique = [JSON.stringify(modele.graphe)];
    this.futur = [];
    // zone cachée (graphe masqué) : ses dimensions sont nulles, le cadrage attendra qu'elle se montre
    this.cadreEnAttente = !this.zone.clientWidth;
    this.cadre();
    this.dessine();
  }

  // La zone redevient visible (graphe remontré) : même graphe, même vue et même historique ; recadrer si le tableau a été
  // ouvert pendant qu'elle était cachée.
  montre() {
    if (!this.modele) return;
    if (this.cadreEnAttente && this.zone.clientWidth) { this.cadre(); this.cadreEnAttente = false; }
    this.dessine();
  }

  // --- historique ---------------------------------------------------------------------------------------------------------

  // Une modification a eu lieu. `differe` : regrouper les modifications rapprochées (curseurs) dans un seul instantané.
  modifie(differe = false) {
    clearTimeout(this.attenteHistorique);
    const enregistre = () => {
      const s = JSON.stringify(this.modele.graphe);
      if (s !== this.historique[this.historique.length - 1]) { this.historique.push(s); this.futur = []; }
      if (this.historique.length > 200) this.historique.shift();
    };
    if (differe) this.attenteHistorique = setTimeout(enregistre, 600); else enregistre();
    this.change();
    if (!differe) this.dessine(); else { this.majValeursEnLigne(); this.majApercu(); }
  }
  annule() {
    if (this.historique.length < 2) return;
    this.futur.push(this.historique.pop());
    this.restaure(this.historique[this.historique.length - 1]);
  }
  retablit() {
    if (!this.futur.length) return;
    const s = this.futur.pop();
    this.historique.push(s);
    this.restaure(s);
  }
  restaure(s) {
    const g = JSON.parse(s);
    for (const k of Object.keys(this.modele.graphe)) delete this.modele.graphe[k];
    Object.assign(this.modele.graphe, g);
    this.pile = [this.modele.graphe];
    this.selection = null; this.choix.clear();
    this.change();
    this.dessine();
  }

  // --- la zone ------------------------------------------------------------------------------------------------------------

  construitZone() {
    const z = this.zone;
    z.replaceChildren();
    this.plan = el('div', { class: 'plan' });
    this.svg = document.createElementNS(NS, 'svg');
    this.svg.classList.add('liens');
    this.plan.append(this.svg);
    this.fil = el('div', { class: 'fil-ariane' });
    this.barre = el('div', { class: 'barre-noeuds' },
      el('button', { type: 'button', onclick: e => this.menuAjout(e.currentTarget) }, '+ boîte'),
      el('button', { type: 'button', title: 'Annuler (Ctrl+Z)', onclick: () => this.annule() }, '↶'),
      el('button', { type: 'button', title: 'Rétablir (Ctrl+Maj+Z)', onclick: () => this.retablit() }, '↷'),
      el('button', { type: 'button', title: 'Tout voir', onclick: () => { this.cadre(); this.appliqueVue(); } }, '⤢'),
      el('button', { type: 'button', title: 'Ranger les boîtes en colonnes, de gauche à droite jusqu\'à la sortie',
        onclick: () => { range(this.G); this.modifie(); this.cadre(); this.appliqueVue(); } }, 'Réorganiser'),
      el('button', { type: 'button', title: 'Couper les boîtes choisies (Ctrl+X)', onclick: () => this.coupe() }, '✂'),
      el('button', { type: 'button', title: 'Copier les boîtes choisies (Ctrl+C)', onclick: () => this.copie() }, 'Copier'),
      el('button', { type: 'button', title: 'Coller (Ctrl+V), aussi dans un autre tableau ; Ctrl+D : dupliquer', onclick: () => this.colle() }, 'Coller'),
      el('button', { type: 'button', title: 'Supprimer les boîtes choisies (Suppr)', onclick: () => this.supprimeChoix() }, '🗑'),
      el('button', { type: 'button', title: 'Mettre les boîtes choisies dans un groupe (Ctrl+G)', onclick: () => this.grouper() }, 'Grouper'),
      el('button', { type: 'button', title: 'Remettre les boîtes du groupe choisi dans le graphe (Ctrl+Alt+G)', onclick: () => this.degrouper() }, 'Dégrouper'),
      this.fil);
    this.message = el('div', { class: 'erreur-noeuds' });
    // les ascenseurs : la part visible du graphe, et de quoi la déplacer
    this.ascenseurs = ['horizontal', 'vertical'].map(sens => {
      const curseur = el('div', { class: 'curseur-ascenseur' });
      const glissiere = el('div', { class: `ascenseur ${sens}`, title: 'déplacer la vue' }, curseur);
      this.brancheAscenseur(glissiere, curseur, sens);
      return { sens, glissiere, curseur };
    });
    z.append(this.plan, this.barre, this.message, ...this.ascenseurs.map(a => a.glissiere));

    // déplacer le plan
    z.addEventListener('pointerdown', e => {
      if (e.target !== z && e.target !== this.plan && e.target !== this.svg) return;
      if (e.shiftKey) { this.rectangle(e); return; }
      this.selectionne(null);
      const depart = { x: e.clientX, y: e.clientY, vx: this.vue.x, vy: this.vue.y };
      capture(z, e.pointerId);
      const bouge = ev => { this.vue.x = depart.vx + ev.clientX - depart.x; this.vue.y = depart.vy + ev.clientY - depart.y; this.appliqueVue(); };
      const fin = () => { z.removeEventListener('pointermove', bouge); z.removeEventListener('pointerup', fin); };
      z.addEventListener('pointermove', bouge);
      z.addEventListener('pointerup', fin);
    });
    // molette : zoomer autour du pointeur ; Maj+molette : défiler en largeur ; Alt+molette : en hauteur ;
    // glissement latéral du pavé tactile : défiler
    z.addEventListener('wheel', e => {
      e.preventDefault();
      if (e.shiftKey || e.altKey || (e.deltaMode === 0 && e.deltaX !== 0)) {
        const k = e.deltaMode === 1 ? 20 : 1; // molette par lignes (Firefox)
        if (e.shiftKey) this.vue.x -= (e.deltaY || e.deltaX) * k;
        else if (e.altKey) this.vue.y -= e.deltaY * k;
        else { this.vue.x -= e.deltaX; this.vue.y -= e.deltaY; }
        this.appliqueVue();
        return;
      }
      const r = z.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
      // en pixels : Firefox compte souvent la molette en lignes (3 par cran), parfois en pages ; un cran ≈ 100 px ≈ 20 % de zoom
      const dy = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 600 : 1);
      const f = Math.exp(-Math.max(-300, Math.min(300, dy)) * 0.0022), nz = Math.min(2.5, Math.max(0.2, this.vue.z * f));
      this.vue.x = px - (px - this.vue.x) * (nz / this.vue.z);
      this.vue.y = py - (py - this.vue.y) * (nz / this.vue.z);
      this.vue.z = nz;
      this.appliqueVue();
    }, { passive: false });
    // clavier : supprimer, annuler, rétablir
    document.addEventListener('keydown', e => {
      if (this.zone.offsetParent === null) return; // éditeur caché
      const saisie = /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !saisie) { e.preventDefault(); e.shiftKey ? this.retablit() : this.annule(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y' && !saisie) { e.preventDefault(); this.retablit(); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && !saisie && this.choix.size) { e.preventDefault(); this.supprimeChoix(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'g' && !saisie) { e.preventDefault(); e.altKey ? this.degrouper() : this.grouper(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && !saisie && this.choix.size) { e.preventDefault(); this.copie(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'x' && !saisie && this.choix.size) { e.preventDefault(); this.coupe(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v' && !saisie) { e.preventDefault(); this.colle(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && !saisie && this.choix.size) { e.preventDefault(); this.copie(false); this.colle(); }
    });
  }

  appliqueVue() {
    if (![this.vue.x, this.vue.y, this.vue.z].every(Number.isFinite) || this.vue.z <= 0) this.cadre(); // garde-fou
    this.plan.style.transform = `translate(${this.vue.x}px, ${this.vue.y}px) scale(${this.vue.z})`;
    this.majAscenseurs();
  }

  // --- ascenseurs ---------------------------------------------------------------------------------------------------------

  // L'étendue à parcourir, en coordonnées du plan : les boîtes (avec une marge) et ce qui est visible.
  etendue() {
    const W = this.zone.clientWidth || 1, H = this.zone.clientHeight || 1, z = this.vue.z;
    const vue = [-this.vue.x / z, -this.vue.y / z, (W - this.vue.x) / z, (H - this.vue.y) / z];
    const N = Object.entries(this.G?.noeuds ?? {});
    let b = [...vue];
    for (const [id, n] of N) {
      const h = this.elements?.[id]?.offsetHeight || 120;
      b = [Math.min(b[0], n.x - 100), Math.min(b[1], n.y - 100), Math.max(b[2], n.x + LARGEUR_BOITE + 100), Math.max(b[3], n.y + h + 100)];
    }
    return { vue, tout: b };
  }

  majAscenseurs() {
    if (!this.ascenseurs) return;
    const { vue, tout } = this.etendue();
    for (const { sens, glissiere, curseur } of this.ascenseurs) {
      const [a, b] = sens === 'horizontal' ? [0, 2] : [1, 3];
      const long = tout[b] - tout[a], part = (vue[b] - vue[a]) / long, debut = (vue[a] - tout[a]) / long;
      glissiere.classList.toggle('inutile', part >= 0.999); // tout est visible
      curseur.style[sens === 'horizontal' ? 'left' : 'top'] = `${debut * 100}%`;
      curseur.style[sens === 'horizontal' ? 'width' : 'height'] = `${Math.max(part * 100, 4)}%`;
    }
  }

  brancheAscenseur(glissiere, curseur, sens) {
    const horiz = sens === 'horizontal';
    // tirer le curseur : la vue suit, proportionnellement à l'étendue
    curseur.addEventListener('pointerdown', e => {
      e.stopPropagation(); e.preventDefault();
      const depart = horiz ? e.clientX : e.clientY, { tout } = this.etendue();
      const long = horiz ? tout[2] - tout[0] : tout[3] - tout[1], piste = horiz ? glissiere.clientWidth : glissiere.clientHeight;
      const v0 = horiz ? this.vue.x : this.vue.y;
      capture(curseur, e.pointerId);
      const suit = m => {
        const d = ((horiz ? m.clientX : m.clientY) - depart) * (long / piste) * this.vue.z;
        if (horiz) this.vue.x = v0 - d; else this.vue.y = v0 - d;
        this.appliqueVue();
      };
      const fin = () => { curseur.removeEventListener('pointermove', suit); curseur.removeEventListener('pointerup', fin); };
      curseur.addEventListener('pointermove', suit);
      curseur.addEventListener('pointerup', fin);
    });
    // un clic dans la glissière : une page vers le clic
    glissiere.addEventListener('pointerdown', e => {
      if (e.target !== glissiere) return;
      e.stopPropagation();
      const r = curseur.getBoundingClientRect(), avant = horiz ? e.clientX < r.left : e.clientY < r.top;
      const page = (horiz ? this.zone.clientWidth : this.zone.clientHeight) * 0.9;
      if (horiz) this.vue.x += avant ? page : -page; else this.vue.y += avant ? page : -page;
      this.appliqueVue();
    });
  }

  // Cadrer : tout le graphe visible.
  cadre() {
    const N = Object.values(this.G?.noeuds ?? {});
    const w = this.zone.clientWidth || 800, h = this.zone.clientHeight || 600;
    if (!N.length) { this.vue = { x: 40, y: 40, z: 0.8 }; return; }
    const x0 = Math.min(...N.map(n => n.x)), y0 = Math.min(...N.map(n => n.y));
    const x1 = Math.max(...N.map(n => n.x)) + LARGEUR_BOITE, y1 = Math.max(...N.map(n => n.y)) + 220;
    const z = Math.min(1.1, Math.max(0.25, Math.min((w - 40) / (x1 - x0), (h - 80) / (y1 - y0))));
    this.vue = { z, x: (w - (x1 - x0) * z) / 2 - x0 * z, y: 50 + (h - 60 - (y1 - y0) * z) / 2 - y0 * z };
  }

  // --- dessin -------------------------------------------------------------------------------------------------------------

  dessine() {
    if (!this.modele) return;
    if (this.etroit.matches) { this.dessineListe(); return; }
    this.zone.classList.remove('cache');
    const G = this.G;
    for (const e of [...this.plan.querySelectorAll('.noeud')]) e.remove();
    this.elements = {};
    for (const [id, n] of Object.entries(G.noeuds)) {
      const e = this.dessineNoeud(id, n);
      this.plan.append(e);
      this.elements[id] = e;
    }
    // le fil d'Ariane, seulement dans un groupe : « ← tableau › groupe › … » ; chaque niveau au-dessus ramène à lui
    const niveaux = this.pile.length;
    this.fil.hidden = niveaux < 2;
    this.fil.replaceChildren(...this.pile.map((g, i) => {
      const nom = i === 0 ? '← tableau' : g.nomGroupe ?? 'groupe';
      const n = i === niveaux - 1 ? el('span', { class: 'ici' }, nom)
        : el('button', { type: 'button', title: i === 0 ? 'revenir au graphe du tableau' : 'revenir à ce groupe', onclick: () => this.sortDe(i) }, nom);
      return i === 0 ? n : el('span', {}, ' › ', n);
    }));
    this.appliqueVue();
    requestAnimationFrame(() => { this.dessineLiens(); this.majAscenseurs(); });
    this.dessinePanneau();
  }

  dessineNoeud(id, n) {
    const B = BOITES[n.type], R = n.reglages, G = this.G;
    const liesReglages = new Set(G.liens.filter(l => l.vers === id && l.entree.startsWith('reglage:')).map(l => l.entree.slice(8)));
    const sousTitre = sousTitreDe(n);
    const entete = el('div', { class: `entete-noeud famille-${B.famille}` },
      el('span', { class: 'titre-noeud' }, B.titre), sousTitre ? el('span', { class: 'sous-titre-noeud' }, sousTitre) : null,
      el('span', { class: 'id-noeud' }, id),
      B.sortie ? el('span', { class: `prise sortie type-${B.sortie}`, 'data-prise': 'sortie', 'data-noeud': id }) : null);
    const lignes = [];
    for (const [e, type] of Object.entries(B.entrees)) {
      const n2 = G.liens.filter(l => l.vers === id && l.entree === e).length;
      lignes.push(el('div', { class: 'ligne-noeud' },
        el('span', { class: `prise entree type-${type.replace(/[*?]/, '')}${type.endsWith('*') ? ' multiple' : ''}`, 'data-prise': e, 'data-noeud': id }),
        el('span', {}, (e === 'medaillon' ? 'motif' : e) + (type.endsWith('*') ? ` (${n2})` : type.endsWith('?') ? ' (facultatif)' : ''))));
    }
    // les entrées d'un groupe : une prise et une valeur chacune (la valeur réglée ici, ou sa valeur par défaut)
    if (n.type === 'groupe') {
      for (const p of parametresDuGroupe(n)) {
        const lie = G.liens.some(l => l.vers === id && l.entree === `param:${p.nom}`);
        const v = R.parametres?.[p.nom];
        const champ = lie ? el('span', { class: 'valeur-liee' }, 'reliée')
          : el('input', { class: 'valeur-noeud', value: fmt(v ?? null), placeholder: fmt(p.defaut), title: `entrée du groupe (défaut : ${fmt(p.defaut)})` });
        if (!lie) champ.addEventListener('change', () => {
          const val = champ.value.trim() ? lisValeur(champ.value) : null;
          champ.classList.toggle('invalide', val === undefined);
          if (val === undefined) return;
          R.parametres = { ...R.parametres, [p.nom]: val };
          this.modifie(true);
          this.dessinePanneau();
        });
        lignes.push(el('div', { class: 'ligne-noeud reglage' },
          el('span', { class: 'prise entree type-nombre', 'data-prise': `param:${p.nom}`, 'data-noeud': id }),
          el('span', { class: 'cle' }, p.nom), champ));
      }
    }
    // les réglages numériques, dans la boîte (avec une prise pour y brancher une valeur), comme dans Blender ; pour rester
    // lisible, seulement ceux qui diffèrent du réglage par défaut ou qui sont reliés, sauf si la boîte est dépliée (« … »)
    const deplie = this.deplies.has(id);
    let caches = 0;
    for (const [cle, v] of Object.entries(R)) {
      if (!estValeur(v)) continue;
      const lie = liesReglages.has(cle);
      if (!deplie && !lie && egal(v, B.reglages[cle])) { caches++; continue; }
      const champ = lie ? el('span', { class: 'valeur-liee' }, 'reliée')
        : el('input', { class: 'valeur-noeud', value: fmt(v), 'data-cle': cle, title: '15 · 15 ; 30 · 0 à 30' });
      if (!lie) champ.addEventListener('change', () => {
        let val = cle === 'sy' && !champ.value.trim() ? null : lisValeur(champ.value);
        champ.classList.toggle('invalide', val === undefined);
        if (val === undefined) return;
        if (typeof val === 'number' && ENTIERS.has(cle)) val = Math.max(1, Math.round(val));
        if (typeof val === 'number' && cle === 'compteur') val = Math.max(0, Math.round(val)); // un entier naturel
        R[cle] = val;
        champ.value = fmt(val);
        this.modifie(true);
        this.dessinePanneau();
      });
      lignes.push(el('div', { class: 'ligne-noeud reglage' },
        el('span', { class: 'prise entree type-nombre', 'data-prise': `reglage:${cle}`, 'data-noeud': id }),
        el('span', { class: 'cle' }, libelle(n.type, cle)), champ));
    }
    if (caches || deplie) {
      lignes.push(el('button', { type: 'button', class: 'deplier', title: deplie ? 'replier' : 'montrer tous les réglages',
        onclick: () => { deplie ? this.deplies.delete(id) : this.deplies.add(id); this.dessine(); } },
      deplie ? '▴' : `… ${caches} réglage${caches > 1 ? 's' : ''}`));
    }
    const e = el('div', {
      class: `noeud${this.choix.has(id) ? ' choisi' : ''}${this.erreurNoeud === id ? ' fautif' : ''}${this.G.sortie === id ? ' sortie-graphe' : ''}`,
      'data-noeud': id, style: `left:${n.x}px;top:${n.y}px;width:${LARGEUR_BOITE}px`,
    }, entete, ...lignes);
    // déplacer la boîte par son en-tête ; la choisir
    entete.addEventListener('pointerdown', ev => {
      if (ev.target.classList.contains('prise')) return;
      ev.stopPropagation();
      if (ev.shiftKey) { this.selectionne(id, true); return; }
      if (!this.choix.has(id)) this.selectionne(id); else { this.selection = id; this.dessinePanneau(); }
      // on déplace toutes les boîtes choisies ensemble
      const groupe = [...this.choix].map(k => ({ k, n: G.noeuds[k], x: G.noeuds[k].x, y: G.noeuds[k].y }));
      const depart = { x: ev.clientX, y: ev.clientY };
      let bouge = false;
      capture(entete, ev.pointerId);
      const suit = m => {
        const dx = (m.clientX - depart.x) / this.vue.z, dy = (m.clientY - depart.y) / this.vue.z;
        for (const g of groupe) {
          g.n.x = Math.round(g.x + dx); g.n.y = Math.round(g.y + dy);
          this.elements[g.k].style.left = `${g.n.x}px`; this.elements[g.k].style.top = `${g.n.y}px`;
        }
        bouge = true;
        this.dessineLiens();
      };
      const fin = () => {
        entete.removeEventListener('pointermove', suit); entete.removeEventListener('pointerup', fin);
        if (bouge) this.modifieSansRedessiner();
      };
      entete.addEventListener('pointermove', suit);
      entete.addEventListener('pointerup', fin);
    });
    e.addEventListener('pointerdown', ev => { if (!ev.target.closest('.prise, input, button, .entete-noeud')) this.selectionne(id, ev.shiftKey); });
    if (n.type === 'groupe') entete.addEventListener('dblclick', () => this.entreDans(id));
    for (const p of e.querySelectorAll('.prise')) p.addEventListener('pointerdown', ev => this.tireLien(ev, p));
    return e;
  }

  // une position de boîte a changé : l'historique, sans tout redessiner
  modifieSansRedessiner() {
    const s = JSON.stringify(this.modele.graphe);
    if (s !== this.historique[this.historique.length - 1]) { this.historique.push(s); this.futur = []; }
    this.change();
  }

  majValeursEnLigne() {
    for (const inp of this.plan.querySelectorAll('.valeur-noeud')) {
      const id = inp.closest('.noeud').dataset.noeud;
      if (document.activeElement !== inp) inp.value = fmt(this.G.noeuds[id]?.reglages[inp.dataset.cle]);
    }
  }

  centrePrise(p) {
    const r = p.getBoundingClientRect(), rp = this.plan.getBoundingClientRect();
    return [(r.left + r.width / 2 - rp.left) / this.vue.z, (r.top + r.height / 2 - rp.top) / this.vue.z];
  }
  prise(id, nom) {
    return this.elements?.[id]?.querySelector(`.prise[data-prise="${CSS.escape(nom)}"]`);
  }

  dessineLiens() {
    const svg = this.svg;
    svg.replaceChildren();
    for (const l of this.G.liens) {
      const a = this.prise(l.de, 'sortie'), b = this.prise(l.vers, l.entree);
      if (!a || !b) continue;
      const type = BOITES[this.G.noeuds[l.de].type].sortie;
      svg.append(this.courbe(this.centrePrise(a), this.centrePrise(b), type));
    }
  }
  courbe([x1, y1], [x2, y2], type) {
    const p = document.createElementNS(NS, 'path'), d = Math.max(40, Math.abs(x2 - x1) / 2);
    p.setAttribute('d', `M${x1},${y1} C${x1 + d},${y1} ${x2 - d},${y2} ${x2},${y2}`);
    p.setAttribute('class', `lien type-${type}`);
    return p;
  }

  // --- liens --------------------------------------------------------------------------------------------------------------

  // Tirer un lien depuis une prise. Depuis une entrée déjà reliée : on détache son lien et on le promène.
  tireLien(ev, prise) {
    ev.stopPropagation(); ev.preventDefault();
    const G = this.G;
    let source = null, typeSource;
    if (prise.dataset.prise === 'sortie') {
      source = prise.dataset.noeud;
    } else {
      const liens = G.liens.filter(l => l.vers === prise.dataset.noeud && l.entree === prise.dataset.prise);
      if (!liens.length) return;
      const l = liens[liens.length - 1];
      G.liens.splice(G.liens.indexOf(l), 1);
      source = l.de;
      this.dessineLiens();
    }
    typeSource = BOITES[G.noeuds[source].type].sortie;
    const depart = this.centrePrise(this.prise(source, 'sortie'));
    let temp = null;
    const suit = m => {
      const rp = this.plan.getBoundingClientRect();
      const fin = [(m.clientX - rp.left) / this.vue.z, (m.clientY - rp.top) / this.vue.z];
      temp?.remove();
      temp = this.courbe(depart, fin, typeSource);
      temp.classList.add('provisoire');
      this.svg.append(temp);
    };
    const lache = m => {
      document.removeEventListener('pointermove', suit); document.removeEventListener('pointerup', lache);
      temp?.remove();
      const cible = document.elementFromPoint(m.clientX, m.clientY)?.closest('.prise.entree');
      if (cible) this.relie(source, cible.dataset.noeud, cible.dataset.prise);
      else this.modifie(); // lien détaché et lâché dans le vide : supprimé
    };
    document.addEventListener('pointermove', suit);
    document.addEventListener('pointerup', lache);
  }

  relie(de, vers, entree) {
    const G = this.G;
    const typeSource = BOITES[G.noeuds[de].type].sortie;
    const attendu = entree.startsWith('reglage:') || entree.startsWith('param:') ? 'nombre' : BOITES[G.noeuds[vers].type].entrees[entree];
    if (de === vers || !attendu || typeSource !== attendu.replace(/[*?]/, '')) {
      this.signale(vers, `on ne relie pas ${BOITES[G.noeuds[de].type].titre} (${typeSource}) à « ${entree} »`);
      this.dessine();
      return;
    }
    if (this.enAmont(de).has(vers)) { this.signale(vers, 'ce lien ferait une boucle : utiliser une Récursion'); this.dessine(); return; }
    if (!attendu.endsWith('*')) G.liens = G.liens.filter(l => !(l.vers === vers && l.entree === entree));
    const rang = G.liens.filter(l => l.vers === vers && l.entree === entree).length;
    G.liens.push({ de, vers, entree, rang });
    if (G.noeuds[vers].type === 'hasard') this.ajustePoids(vers);
    // relier un motif à un Tableau en grille, une Composition libre ou un Pavage (tableau) : elle devient la sortie du tableau
    if (this.pile.length === 1 && SORTIES.includes(G.noeuds[vers].type) && entree === 'medaillon' && G.sortie !== vers) {
      G.sortie = vers;
      this.signale(vers, 'cette boîte est maintenant la sortie du tableau ; l\'ancienne peut être supprimée');
    }
    this.modifie();
  }

  // Une autre boîte qui peut servir de sortie au tableau (Tableau en grille, Composition libre, Pavage), hors des boîtes `exclues`.
  autreSortie(exclues = new Set()) {
    if (this.pile.length !== 1) return null; // dans un groupe, la sortie est la boîte qui sort du groupe
    return Object.keys(this.G.noeuds).find(k => k !== this.G.sortie && !exclues.has(k) && SORTIES.includes(this.G.noeuds[k].type)) ?? null;
  }

  enAmont(id, vus = new Set()) {
    for (const l of this.G.liens) if (l.vers === id && !vus.has(l.de)) { vus.add(l.de); this.enAmont(l.de, vus); }
    return vus;
  }

  ajustePoids(id) {
    const n = this.G.liens.filter(l => l.vers === id && l.entree === 'motifs').length, R = this.G.noeuds[id].reglages;
    R.poids = Array.from({ length: n }, (_, k) => R.poids?.[k] ?? 1);
  }

  // --- boîtes -------------------------------------------------------------------------------------------------------------

  // Choisir une boîte ; avec `ajoute` (Maj), l'ajouter au choix ou l'en retirer.
  selectionne(id, ajoute = false) {
    if (ajoute && id) {
      if (this.choix.has(id)) { this.choix.delete(id); if (this.selection === id) this.selection = [...this.choix].pop() ?? null; }
      else { this.choix.add(id); this.selection = id; }
    } else {
      if (this.selection === id && this.choix.size <= 1) return;
      this.choix = new Set(id ? [id] : []);
      this.selection = id;
    }
    for (const [k, e] of Object.entries(this.elements ?? {})) e.classList.toggle('choisi', this.choix.has(k));
    this.dessinePanneau();
  }

  // Maj + tirer sur le fond : un rectangle choisit les boîtes qu'il touche.
  rectangle(e) {
    const rz = this.zone.getBoundingClientRect(), x0 = e.clientX - rz.left, y0 = e.clientY - rz.top;
    const cadre = el('div', { class: 'rectangle-choix' });
    this.zone.append(cadre);
    capture(this.zone, e.pointerId);
    const suit = m => {
      const x1 = m.clientX - rz.left, y1 = m.clientY - rz.top;
      Object.assign(cadre.style, { left: `${Math.min(x0, x1)}px`, top: `${Math.min(y0, y1)}px`, width: `${Math.abs(x1 - x0)}px`, height: `${Math.abs(y1 - y0)}px` });
    };
    const fin = m => {
      this.zone.removeEventListener('pointermove', suit); this.zone.removeEventListener('pointerup', fin);
      const r = cadre.getBoundingClientRect();
      cadre.remove();
      for (const [k, b] of Object.entries(this.elements)) {
        const rb = b.getBoundingClientRect();
        if (rb.right > r.left && rb.left < r.right && rb.bottom > r.top && rb.top < r.bottom) this.choix.add(k);
      }
      this.selection = [...this.choix].pop() ?? null;
      for (const [k, b] of Object.entries(this.elements)) b.classList.toggle('choisi', this.choix.has(k));
      this.dessinePanneau();
      void m;
    };
    this.zone.addEventListener('pointermove', suit);
    this.zone.addEventListener('pointerup', fin);
  }

  // --- copier, coller ------------------------------------------------------------------------------------------------------

  // Copier les boîtes choisies et les liens entre elles (pas les boîtes de sortie : il n'y en a qu'une par graphe). Le
  // presse-papiers est gardé dans le navigateur : on peut coller dans un autre tableau.
  copie(annonce = true) {
    const G = this.G;
    const ids = [...this.choix].filter(k => G.noeuds[k] && BOITES[G.noeuds[k].type].sortie !== null);
    if (!ids.length) { this.signale(null, 'rien à copier : choisir des boîtes (les boîtes de sortie ne se copient pas)'); return; }
    const S = new Set(ids);
    this.pressePapier = structuredClone({ noeuds: Object.fromEntries(ids.map(k => [k, G.noeuds[k]])), liens: G.liens.filter(l => S.has(l.de) && S.has(l.vers)) });
    try { localStorage.setItem('rosace.pressePapier', JSON.stringify(this.pressePapier)); } catch { /* sans stockage : dans cette page seulement */ }
    if (annonce) this.signale(null, `${ids.length} boîte${ids.length > 1 ? 's' : ''} copiée${ids.length > 1 ? 's' : ''}`);
  }

  colle() {
    let pp = null;
    try { pp = JSON.parse(localStorage.getItem('rosace.pressePapier')); } catch { /* rien */ }
    pp ??= this.pressePapier;
    if (!pp?.noeuds || !Object.keys(pp.noeuds).length) { this.signale(null, 'le presse-papiers est vide'); return; }
    const G = this.G, nouveaux = {};
    for (const [id, n] of Object.entries(pp.noeuds)) {
      const k = nouvelId(G);
      nouveaux[id] = k;
      G.noeuds[k] = { ...structuredClone(n), x: n.x + 40, y: n.y + 40 };
    }
    for (const k of Object.values(nouveaux)) { // une Suite collée sans sa Récursion garde la sienne si elle est ici
      const n = G.noeuds[k];
      if (VERS_RECURSION.has(n.type)) n.reglages.recursion = nouveaux[n.reglages.recursion] ?? (G.noeuds[n.reglages.recursion]?.type === 'recursion' ? n.reglages.recursion : null);
    }
    G.liens.push(...pp.liens.map(l => ({ ...l, de: nouveaux[l.de], vers: nouveaux[l.vers] })));
    this.choix = new Set(Object.values(nouveaux));
    this.selection = [...this.choix].pop();
    this.modifie();
  }

  // Couper : copier puis supprimer les boîtes copiées (les boîtes de sortie ne se copient pas : elles restent)
  coupe() {
    if (!this.choix.size) { this.signale(null, 'choisir d\'abord des boîtes'); return; }
    this.copie();
    for (const k of [...this.choix]) if (BOITES[this.G.noeuds[k]?.type]?.sortie === null) this.choix.delete(k);
    if (this.choix.size) this.supprimeChoix();
  }

  supprimeChoix() {
    if (!this.choix.size) { this.signale(null, 'choisir d\'abord des boîtes (clic, Maj+clic ou Maj+tirer un rectangle)'); return; }
    const garderSortie = this.choix.has(this.G.sortie) && !this.autreSortie(this.choix);
    const ids = [...this.choix].filter(k => !(garderSortie && k === this.G.sortie));
    if (!ids.length) { this.signale(null, 'la boîte de sortie ne se supprime pas : pour passer en grille, choisir « disposition » dans ses réglages (ou ajouter un Tableau en grille et le relier)'); return; }
    // la sortie en dernier : une boîte restante prend le relais
    ids.sort((a, b) => (a === this.G.sortie) - (b === this.G.sortie));
    for (const id of ids) this.supprime(id, false);
    this.choix.clear(); this.selection = null;
    this.modifie();
  }

  grouper() {
    if (!this.choix.size) { this.signale(null, 'choisir d\'abord des boîtes (Maj+clic, ou Maj+tirer un rectangle)'); return; }
    try {
      const gid = grouperBoites(this.G, [...this.choix], 'groupe');
      this.choix = new Set([gid]); this.selection = gid;
      this.modifie();
      // des groupes existants qui n'alimentaient que la sélection sont entrés aussi : le dire (il faudra les dégrouper à part)
      const interieurs = Object.values(this.G.noeuds[gid].reglages.graphe.noeuds).filter(n => n.type === 'groupe').length;
      this.signale(null, `groupe créé${interieurs ? `, qui contient ${interieurs} autre${interieurs > 1 ? 's' : ''} groupe${interieurs > 1 ? 's' : ''}` : ''} : ` +
        'double-clic pour y entrer (le style est le même, les tirages au hasard changent)');
    } catch (e) { this.signale(null, `impossible de grouper : ${e.message}`); }
  }

  // Dégroupe tous les groupes choisis ; les boîtes sorties restent choisies : un nouveau clic dégroupe les groupes qu'elles
  // contenaient, sans avoir à les choisir.
  degrouper() {
    const groupes = [...new Set([...this.choix, this.selection])].filter(id => id && this.G.noeuds[id]?.type === 'groupe');
    if (!groupes.length) { this.signale(null, 'choisir d\'abord un groupe'); return; }
    const sorties = groupes.flatMap(id => degrouperBoite(this.G, id));
    this.choix = new Set(sorties);
    this.selection = sorties.find(id => this.G.noeuds[id].type === 'groupe') ?? null;
    const restants = sorties.filter(id => this.G.noeuds[id].type === 'groupe').length;
    this.modifie();
    if (restants) this.signale(null, `il en sort ${restants} groupe${restants > 1 ? 's' : ''} : « Dégrouper » encore pour l${restants > 1 ? 'es' : 'e'} défaire`);
  }

  supprime(id, enregistre = true) {
    const G = this.G;
    if (id === G.sortie) {
      const autre = this.autreSortie(new Set([id]));
      if (!autre) { this.signale(id, 'la boîte de sortie ne se supprime pas : pour passer en grille, choisir « disposition » dans ses réglages (ou ajouter un Tableau en grille et le relier)'); return; }
      G.sortie = autre; // une autre boîte de tableau prend le relais
    }
    delete G.noeuds[id];
    G.liens = G.liens.filter(l => l.de !== id && l.vers !== id);
    for (const n of Object.values(G.noeuds)) if (VERS_RECURSION.has(n.type) && n.reglages.recursion === id) n.reglages.recursion = null;
    this.choix.delete(id);
    if (this.selection === id) this.selection = null;
    if (enregistre) this.modifie();
  }

  ajoute(type) {
    const G = this.G;
    let k = 0;
    while (`n${k}` in G.noeuds) k++;
    const id = `n${k}`;
    const w = this.zone.clientWidth, h = this.zone.clientHeight;
    G.noeuds[id] = {
      type, reglages: structuredClone(BOITES[type].reglages),
      x: Math.round((w / 2 - this.vue.x) / this.vue.z - LARGEUR_BOITE / 2), y: Math.round((h / 2 - this.vue.y) / this.vue.z - 60),
    };
    if (VERS_RECURSION.has(type)) G.noeuds[id].reglages.recursion = Object.keys(G.noeuds).find(n => G.noeuds[n].type === 'recursion') ?? null;
    if (type === 'groupe') {
      G.noeuds[id].reglages.graphe = { noeuds: { n0: { type: 'forme', x: 40, y: 40, reglages: structuredClone(BOITES.forme.reglages) } }, liens: [], sortie: 'n0' };
    }
    this.selection = id; this.choix = new Set([id]);
    this.modifie();
  }

  menuAjout(bouton) {
    this.zone.querySelector('.menu-ajout')?.remove();
    const menu = el('div', { class: 'menu-ajout' });
    for (const [f, titre] of Object.entries(FAMILLES)) {
      const types = Object.entries(BOITES).filter(([t, b]) => b.famille === f && !SORTIES.includes(t));
      if (!types.length) continue;
      menu.append(el('div', { class: 'famille' }, titre),
        ...types.map(([t, b]) => el('button', { type: 'button', onclick: () => { menu.remove(); this.ajoute(t); } }, b.titre)));
    }
    const ferme = e => { if (!menu.contains(e.target) && e.target !== bouton) { menu.remove(); document.removeEventListener('pointerdown', ferme); } };
    document.addEventListener('pointerdown', ferme);
    this.zone.append(menu);
  }

  entreDans(id) {
    const n = this.G.noeuds[id];
    n.reglages.graphe.nomGroupe = n.reglages.nom;
    this.pile.push(n.reglages.graphe);
    this.selection = null; this.choix.clear();
    this.cadre();
    this.dessine();
  }
  sortDe(i) {
    this.pile.length = i + 1;
    this.selection = null; this.choix.clear();
    this.cadre();
    this.dessine();
  }

  // --- erreurs ------------------------------------------------------------------------------------------------------------

  // Une erreur de traduction (ErreurGraphe) : la boîte fautive en rouge (dans un groupe : le groupe), et le message.
  erreur(e) {
    const id = e?.noeud?.split('/')[0] ?? null;
    this.erreurNoeud = this.pile.length === 1 ? id : (e?.noeud?.split('/').at(-1) ?? null);
    this.message.textContent = e ? `${e.message}${id ? ` (boîte ${e.noeud})` : ''}` : '';
    for (const [k, el2] of Object.entries(this.elements ?? {})) el2.classList.toggle('fautif', k === this.erreurNoeud);
  }
  signale(id, texte) {
    this.message.textContent = texte;
    clearTimeout(this.attenteMessage);
    this.attenteMessage = setTimeout(() => { this.message.textContent = ''; }, 4000);
    void id;
  }

  // --- réglages -----------------------------------------------------------------------------------------------------------

  dessinePanneau() {
    if (this.etroit.matches) return;
    const id = this.selection, n = id && this.G.noeuds[id];
    if (!n) {
      this.panneau.replaceChildren(el('div', { class: 'panneau ouvert-noeuds' },
        el('p', { class: 'aide' }, 'Choisis une boîte pour la régler. Tirer depuis une prise (à droite d\'une boîte) vers une entrée ' +
          '(à gauche) pour relier ; « + boîte » pour en ajouter ; double-clic sur un groupe pour y entrer ; Suppr pour enlever la boîte ' +
          'choisie ; Ctrl+Z pour annuler. Dans une boîte, une valeur s\'écrit 15, « 15 ; 30 » ou « 0 à 30 ».')));
      return;
    }
    const avecApercu = BOITES[n.type].sortie === 'motif' || n.type === 'medaillon';
    this.toileApercu = avecApercu ? el('canvas', { class: 'apercu', title: 'ce que dessine cette boîte, seule, en une figure' }) : null;
    this.texteApercu = el('div', { class: 'aide' });
    this.panneau.replaceChildren(el('div', { class: 'panneau ouvert-noeuds' },
      avecApercu ? el('figure', { class: 'cadre-apercu' }, this.toileApercu, this.texteApercu) : null,
      el('div', { class: 'entete' }, el('strong', {}, BOITES[n.type].titre), el('span', { class: 'proba' }, id),
        id !== this.G.sortie || this.autreSortie(new Set([id])) ? el('button', { type: 'button', class: 'discret', onclick: () => this.supprime(id) }, 'supprimer') : null,
        n.type === 'groupe' ? el('button', { type: 'button', class: 'discret', onclick: () => this.entreDans(id) }, 'entrer dans le groupe') : null),
      // dans un bloc : posés directement dans le panneau, les champs (largeur 100 %) recevraient aussi sa marge et dépasseraient
      el('div', {}, ...this.champsBoite(id, n))));
    if (avecApercu) this.majApercu(true);
  }

  // --- aperçu de la boîte choisie ------------------------------------------------------------------------------------------

  // Le graphe de l'aperçu : la boîte choisie et ce qui l'alimente (plus la récursion d'une Suite), posée seule dans une figure
  // aux couleurs de la figure principale, sur le fond du tableau.
  grapheApercu(id) {
    const G = this.G, P = this.modele.graphe;
    const garde = this.enAmont(id);
    garde.add(id);
    for (const k of [...garde]) {
      const n = G.noeuds[k];
      if (VERS_RECURSION.has(n.type) && G.noeuds[n.reglages.recursion]) { garde.add(n.reglages.recursion); this.enAmont(n.reglages.recursion, garde); }
    }
    const medPrincipal = Object.values(P.noeuds).find(n => n.type === 'medaillon')?.reglages;
    const fond = P.noeuds[P.sortie]?.reglages.fond ?? { h: 0, sat: 0, b: 0 };
    const noeuds = Object.fromEntries([...garde].map(k => [k, G.noeuds[k]]));
    const liens = G.liens.filter(l => garde.has(l.de) && garde.has(l.vers));
    let entree = id;
    if (G.noeuds[id].type === 'medaillon') { // la Figure elle-même : son motif, avec ses propres réglages
      noeuds['apercu:med'] = { type: 'medaillon', x: 0, y: 0, reglages: { ...G.noeuds[id].reglages } };
      entree = liens.find(l => l.vers === id)?.de;
      if (!entree) throw new Error('la figure n\'a pas de motif');
    } else {
      const c = medPrincipal?.palette?.[0] ?? medPrincipal?.couleur ?? { h: 0, sat: 0, b: 0.8, a: 1 };
      noeuds['apercu:med'] = { type: 'medaillon', x: 0, y: 0, reglages: { rotation: 0, echelle: 1, couleur: { ...c }, palette: [] } };
    }
    noeuds['apercu:sortie'] = { type: 'grille', x: 0, y: 0, reglages: { lignes: 1, colonnes: 1, pas: 1, marge: 0.1, format: 1, fond } };
    liens.push({ de: entree, vers: 'apercu:med', entree: 'motif', rang: 0 }, { de: 'apercu:med', vers: 'apercu:sortie', entree: 'medaillon', rang: 0 });
    return { noeuds, liens, sortie: 'apercu:sortie' };
  }

  majApercu(tout = false) {
    if (!this.toileApercu || !this.selection) return;
    clearTimeout(this.attenteApercu);
    const dessine = () => {
      const toile = this.toileApercu;
      if (!toile?.isConnected) return;
      try {
        if (!this.renduApercu) { this.horsEcran = document.createElement('canvas'); this.renduApercu = new RenduGL(this.horsEcran); }
        const cote = Math.round(Math.min(toile.clientWidth || 300, 400) * Math.min(devicePixelRatio || 1, 2));
        this.horsEcran.width = this.horsEcran.height = toile.width = toile.height = cote;
        const gram = compileGraphe(this.grapheApercu(this.selection), this.modele.graine ?? '');
        const cf = !this.modele.renduOrdinaire;
        const r = developpePourImage(gram, { graine: graineDeTexte(this.modele.graine ?? ''), largeur: cote, hauteur: cote, maxPrims: 3e6, toutDerouler: cf });
        this.renduApercu.dessine(r, hsbVersRgb(couleurDeFond(gram.fond)), { commeCF: cf });
        toile.getContext('2d').drawImage(this.horsEcran, 0, 0);
        this.texteApercu.textContent = `aperçu : ${r.nTours.toLocaleString('fr')} tours${r.coupe ? ' (plafond atteint)' : ''}`;
      } catch (e) {
        toile.getContext('2d').clearRect(0, 0, toile.width, toile.height);
        this.texteApercu.textContent = `aperçu impossible : ${e.message}`;
      }
    };
    if (tout || location.search.includes('capture')) dessine(); else this.attenteApercu = setTimeout(dessine, 250);
  }

  // Les réglages d'une boîte, avec les champs des panneaux (curseur et valeur).
  champsBoite(id, n, G = this.G) { // G : le graphe qui contient la boîte (ses liens disent quels réglages sont reliés)
    const R = n.reglages, o = this.outils;
    const avant = [];
    if (SORTIES.includes(n.type)) { // la sortie : grille, composition libre ou pavage ; on change de disposition en gardant les liens
      const d = { t: n.type };
      const choix = o.choix('disposition', [['grille', 'grille'], ['libre', 'composition libre'], ['pavageTableau', 'pavage (papier peint)']], d, 't');
      choix.querySelector('select').addEventListener('change', () => {
        const commun = Object.fromEntries(['marge', 'format', 'recadrer', 'fond'].filter(k => k in R).map(k => [k, R[k]]));
        n.type = d.t;
        n.reglages = { ...structuredClone(BOITES[d.t].reglages), ...commun };
        this.modifie();
      });
      avant.push(choix);
      if (n.type === 'pavageTableau') {
        avant.push(o.choix('groupe', Object.entries(PAPIERS_PEINTS).map(([k, g]) => [k, g.nom]), R, 'groupe', { structure: true }));
      }
    }
    const lies = new Set(G.liens.filter(l => l.vers === id && l.entree.startsWith('reglage:')).map(l => l.entree.slice(8)));
    const champs = [];
    for (const [cle, v] of Object.entries(R)) {
      if (lies.has(cle)) { champs.push(el('div', { class: 'champ' }, el('span', {}, libelle(n.type, cle)), el('span', { class: 'aide' }, 'reliée à une valeur'))); continue; }
      if (estValeur(v)) {
        const [, min, max] = reglage(n.type, cle) ?? [cle, -10, 10];
        champs.push(o.champ(libelle(n.type, cle), R, cle, { min, max, pas: ENTIERS.has(cle) || cle === 'compteur' ? 1 : 0.001, aleatoire: true,
          vide: cle === 'sy' ? 'comme x' : undefined }));
      } else if (cle === 'forme') {
        const formes = n.type === 'forme' ? Object.keys(FORMES) : Object.keys(FORMES).filter(f => f !== 'ANNEAU' && f !== 'ARC');
        champs.push(o.choix('forme', formes.map(f => [f, NOMS_FORMES[f] ?? (f === 'ANNEAU' ? 'anneau' : f === 'ARC' ? 'arc' : f)]), R, 'forme', { structure: true }));
      } else if (cle === 'svg') { // le chemin : l'attribut d d'un chemin SVG (dessiné dans Inkscape, par exemple)
        const zone = el('textarea', { class: 'svg-chemin', rows: 4, spellcheck: 'false' });
        zone.value = v;
        zone.addEventListener('change', () => { R.svg = zone.value.trim(); this.modifie(); });
        champs.push(el('div', { class: 'sous-titre' }, 'chemin SVG (attribut d)'), zone,
          el('p', { class: 'aide' }, 'Dans Inkscape : Édition › Éditeur XML, choisir le chemin, copier la valeur de « d ». Le chemin est recadré ' +
            'dans le carré unité.'));
      } else if (cle === 'groupe' && n.type === 'pavageTableau') {
        // déjà en tête du panneau
      } else if (cle === 'groupe' && n.type === 'pavage') {
        champs.push(o.choix('groupe', Object.entries(PAPIERS_PEINTS).map(([k, g]) => [k, g.nom]), R, 'groupe', { structure: true }));
      } else if (cle === 'groupe' && n.type === 'frise') {
        champs.push(o.choix('groupe', Object.entries(FRISES).map(([k, g]) => [k, `${k} (${g.nom})`]), R, 'groupe', { structure: true }));
      } else if (cle === 'trace') {
        champs.push(o.choix('tracé', [['ligne', 'en ligne'], ['cadre', 'en cadre (autour d\'un rectangle)']], R, 'trace', { structure: true }));
      } else if (cle === 'groupe' && n.type === 'symetrie') {
        champs.push(o.choix('groupe', [['cyclique', 'cyclique Cn (rotations)'], ['diedral', 'diédral Dn (rotations et miroirs)']], R, 'groupe', { structure: true }));
      } else if (cle === 'mode') {
        champs.push(o.choix('mode', [['remplir', 'remplir'], ['tracer', 'tracer (trait)']], R, 'mode', { structure: true }));
      } else if (cle === 'jointure') {
        champs.push(o.choix('jointures', [['arrondie', 'arrondies'], ['onglet', 'en onglet'], ['biseau', 'en biseau']], R, 'jointure', { structure: true }));
      } else if (cle === 'extremite') {
        champs.push(o.choix('extrémités', [['arrondie', 'arrondies'], ['plate', 'plates'], ['carree', 'carrées']], R, 'extremite', { structure: true }));
      } else if (cle === 'op') {
        champs.push(o.choix('opération', OPERATIONS.map(x => [x, x]), R, 'op', { structure: true }));
      } else if (typeof v === 'boolean') {
        champs.push(o.caseACocher({ identiques: 'copies identiques', fige: 'figée (tirée une fois)',
          absolu: 'couleur absolue (remplace celle reçue)', centrer: 'centrer la grille', orienter: 'tourner chaque copie vers l\'extérieur',
          coins: 'un motif à chaque coin', tuile: 'tuile périodique (un motif à répéter sans couture)' }[cle] ?? cle, R, cle));
      } else if (cle === 'couleur' || cle === 'fond') {
        champs.push(el('div', { class: 'sous-titre' }, cle === 'fond' ? 'fond' : 'couleur'), o.couleur(v, { opacite: cle === 'couleur', teinteAleatoire: true }));
      } else if (cle === 'recursion') {
        const recs = Object.entries(G.noeuds).filter(([, x]) => x.type === 'recursion').map(([k]) => [k, `Récursion ${k}`]);
        champs.push(o.choix('récursion', recs, R, 'recursion', { structure: true }));
      } else if (cle === 'poids') {
        champs.push(el('div', { class: 'sous-titre' }, 'poids des entrées'));
        R.poids.forEach((_, k) => champs.push(o.champ(`entrée ${k + 1}`, R.poids, k, { min: 0, max: 5, pas: 0.05, borne: [0, 1000] })));
      } else if (cle === 'parametres') {
        const params = parametresDuGroupe(n);
        if (params.length) champs.push(el('div', { class: 'sous-titre' }, 'entrées du groupe'));
        else champs.push(el('p', { class: 'aide' }, 'Pas d\'entrée : dans le groupe, une boîte « Entrée du groupe » en ajoute une.'));
        const P = { ...(R.parametres ?? {}) }; // une copie : ne rien créer dans le tableau tant qu'on n'a rien réglé
        for (const p of params) {
          if (G.liens.some(l => l.vers === id && l.entree === `param:${p.nom}`)) {
            champs.push(el('div', { class: 'champ' }, el('span', {}, p.nom), el('span', { class: 'aide' }, 'reliée à une valeur')));
            continue;
          }
          champs.push(o.champ(p.nom, P, p.nom, { min: -2, max: 2, pas: 0.001, aleatoire: true, vide: `${fmt(p.defaut)} (défaut)`,
            apres: () => { R.parametres = { ...P }; } }));
        }
      } else if (cle === 'nom' && (n.type === 'groupe' || n.type === 'entreeGroupe')) {
        champs.push(el('label', { class: 'champ' }, el('span', {}, 'nom'),
          el('input', { value: v, onchange: e => this.renomme(n, e.target.value.trim()) })));
      } else if (cle === 'palette') { // chaque figure tire une de ces couleurs (selon les poids) ; elle remplace la couleur
        const pal = v ?? [];
        champs.push(el('div', { class: 'sous-titre' }, pal.length ? 'palette (remplace la couleur)' : 'palette : aucune (la couleur sert)'));
        pal.forEach((c, i) => champs.push(el('div', { class: 'carte' },
          el('div', { class: 'entete' },
            el('input', { class: 'nom', value: c.nom ?? '', placeholder: 'nom', onchange: e => { c.nom = e.target.value; this.modifie(true); } }),
            el('button', { type: 'button', class: 'discret', onclick: () => { R.palette = pal.filter((_, k) => k !== i); this.modifie(); } }, 'retirer')),
          o.couleur(c), o.champ('poids', c, 'poids', { min: 0, max: 5, pas: 0.05, borne: [0, 1000] }))));
        champs.push(el('button', { type: 'button', class: 'discret', onclick: () => {
          const base = pal.at(-1) ?? R.couleur;
          const c = { nom: '', h: typeof base.h === 'number' ? base.h : 0, sat: typeof base.sat === 'number' ? base.sat : 0.5,
            b: typeof base.b === 'number' ? base.b : 0.8, poids: 1 };
          R.palette = [...pal, c];
          this.modifie();
        } }, '+ couleur'));
      } else if (n.type === 'rosace' && cle === 'rosace') {
        // boîte fournie Rosace : les panneaux des rosaces et des reliefs, sur un modèle qui pointe vers les réglages de la boîte
        o.m = {
          rosaces: R.rosaces, tours: R.tours, motifs: {},
          medaillon: { type: 'rosace', couronnesFixes: [], versions: [], get rosace() { return R.rosace; }, set rosace(v) { R.rosace = v; } },
        };
        champs.push(o.choix('rosace dessinée', Object.keys(R.rosaces).map(k => [k, k]), R, 'rosace', { structure: true }),
          el('div', { class: 'sous-titre' }, 'rosaces'), o.panneauRosaces(),
          el('div', { class: 'sous-titre' }, 'reliefs (tours)'), o.panneauTours());
      } else if (n.type === 'flocon' && cle === 'branches') {
        champs.push(...o.champsBranches(R.branches));
      } else if (n.type === 'flocon' && cle === 'trait') {
        const t = R.trait;
        champs.push(el('div', { class: 'sous-titre' }, 'trait (la tour qui dessine chaque segment)'),
          o.choix('forme', Object.keys(FORMES).filter(f => f !== 'ANNEAU' && f !== 'ARC').map(f => [f, NOMS_FORMES[f] ?? f]), t, 'forme', { structure: true }),
          o.champ('raison', t, 'raison', { min: 0.8, max: 0.995, pas: 0.001, borne: [0.5, 0.995] }),
          o.champ('couche (z) par étage', t, 'z', { min: 0, max: 10, pas: 1 }),
          o.derive(t));
      }
    }
    return [...avant, ...champs];
  }

  // Renommer un groupe, ou une entrée de groupe : dans ce cas, la valeur réglée sur le groupe et le lien vers cette entrée suivent.
  renomme(n, nouveau) {
    const ancien = n.reglages.nom;
    if (!nouveau || nouveau === ancien) { this.dessinePanneau(); return; }
    if (n.type === 'entreeGroupe') {
      if (Object.values(this.G.noeuds).some(x => x !== n && x.type === 'entreeGroupe' && x.reglages.nom === nouveau)) {
        this.signale(null, `une autre entrée s'appelle déjà « ${nouveau} »`); this.dessinePanneau(); return;
      }
      const parent = this.pile[this.pile.length - 2];
      const groupe = parent && Object.entries(parent.noeuds).find(([, x]) => x.type === 'groupe' && x.reglages.graphe === this.G);
      if (groupe) {
        const [gid, g] = groupe;
        for (const l of parent.liens) if (l.vers === gid && l.entree === `param:${ancien}`) l.entree = `param:${nouveau}`;
        if (g.reglages.parametres && ancien in g.reglages.parametres) {
          g.reglages.parametres[nouveau] = g.reglages.parametres[ancien];
          delete g.reglages.parametres[ancien];
        }
      }
    }
    n.reglages.nom = nouveau;
    this.modifie();
  }

  // --- téléphone : les réglages de toutes les boîtes, rangés par boîte -----------------------------------------------------

  dessineListe() {
    this.zone.classList.add('cache');
    const boites = this.listeBoites(this.modele.graphe);
    this.panneau.replaceChildren(
      el('p', { class: 'aide' }, 'Ce tableau est un graphe de boîtes : on le compose sur ordinateur. Ici, on règle ses boîtes ' +
        '(un groupe montre ses entrées, puis les boîtes qu\'il contient).'),
      ...boites);
  }

  // Les boîtes à régler d'un graphe, de gauche à droite ; un groupe : ses entrées puis ses boîtes intérieures, repliables.
  listeBoites(G) {
    const aRegler = n => ['rosace', 'flocon', 'medaillon'].includes(n.type)
      || Object.values(n.reglages).some(v => estValeur(v) || (v && typeof v === 'object' && v.h !== undefined));
    const titre = (id, n) => { // le titre, le sous-titre, et les deux premiers réglages modifiés : pour s'y retrouver
      const st = sousTitreDe(n), B = BOITES[n.type];
      const modifies = Object.entries(n.reglages).filter(([k, v]) => estValeur(v) && v !== null && !egal(v, B.reglages[k])).slice(0, 2)
        .map(([k, v]) => `${libelle(n.type, k)} ${fmt(v)}`);
      return el('summary', {}, B.titre, st ? ` · ${st}` : '', ' ', el('span', { class: 'proba' }, id),
        modifies.length ? el('span', { class: 'resume-reglages' }, modifies.join(' · ')) : null);
    };
    const resultat = [];
    for (const [id, n] of Object.entries(G.noeuds).sort(([, a], [, b]) => a.x - b.x || a.y - b.y)) {
      if (n.type === 'groupe') {
        const interieur = n.reglages.graphe ? this.listeBoites(n.reglages.graphe) : [];
        if (!interieur.length && !parametresDuGroupe(n).length) continue;
        resultat.push(el('details', { class: 'panneau groupe-liste' }, titre(id, n),
          el('div', {}, ...this.champsBoite(id, n, G), ...interieur)));
      } else if (aRegler(n)) {
        resultat.push(el('details', { class: 'panneau' }, titre(id, n), el('div', {}, ...this.champsBoite(id, n, G))));
      }
    }
    return resultat;
  }
}
