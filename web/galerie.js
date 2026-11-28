// Galerie : le tableau courant dessiné avec d'autres graines, en vignettes. Un clic sur une vignette prend sa graine ; ☆ la
// garde dans le tableau (modele.favoris : elle suit le lien, l'enregistrement et l'export JSON). Les vignettes sont dessinées
// l'une après l'autre, par un seul contexte WebGL hors écran, puis copiées dans des canevas 2D.

import { developpePourImage, graineDeTexte, couleurDeFond } from './moteur.js';
import { compileTableau } from './exemples_noeuds.js';
import { RenduGL, hsbVersRgb } from './rendu_gl.js';

const PAR_LOT = 12;
const nouvelleGraine = () => Math.random().toString(36).slice(2, 8);

function h(tag, attrs = {}, ...enfants) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else e.setAttribute(k, v);
  }
  e.append(...enfants);
  return e;
}

export class Galerie {
  // modele() : le tableau courant ; choisir(graine) ; change() : le tableau a changé (favoris)
  constructor(racine, { modele, choisir, change, rapport = () => 1 }) {
    Object.assign(this, { racine, modele, choisir, change, rapport });
    this.graines = [];
    this.jeton = 0;
    this.grille = h('div', { class: 'vignettes' });
    racine.append(
      h('div', { class: 'entete-galerie' },
        h('strong', {}, 'Galerie'),
        h('span', { class: 'aide' }, 'un clic : prendre cette graine · ☆ : la garder dans le tableau'),
        h('button', { type: 'button', onclick: () => this.encore() }, 'Encore'),
        h('button', { type: 'button', onclick: () => this.ferme() }, 'Fermer')),
      this.grille);
  }

  get ouverte() { return !this.racine.classList.contains('cache'); }

  ouvre() {
    this.racine.classList.remove('cache');
    if (!this.graines.length) this.graines = Array.from({ length: PAR_LOT }, nouvelleGraine);
    return this.dessine();
  }
  ferme() { this.racine.classList.add('cache'); this.jeton++; }
  bascule() { this.ouverte ? this.ferme() : this.ouvre(); }
  encore() { this.graines.push(...Array.from({ length: PAR_LOT }, nouvelleGraine)); this.dessine(); }

  // Le tableau a changé : redessiner les vignettes (un peu après, pour ne pas suivre chaque mouvement de curseur).
  invalide() {
    if (!this.ouverte) return;
    clearTimeout(this.attente);
    this.attente = setTimeout(() => this.dessine(), 500);
  }

  async dessine() {
    const jeton = ++this.jeton, m = this.modele();
    const favoris = m.favoris ?? [];
    const liste = [...favoris, ...this.graines.filter(g => !favoris.includes(g))];
    const largeurCss = 170, dpr = Math.min(devicePixelRatio || 1, 2), r = this.rapport();
    const L = Math.round(largeurCss * dpr), H = Math.round(L * r);
    const vignettes = liste.map(g => {
      const toile = h('canvas', { width: L, height: H, title: `graine ${g}` });
      toile.style.aspectRatio = `${L} / ${H}`;
      toile.addEventListener('click', () => this.choisir(g));
      const garde = favoris.includes(g);
      const etoile = h('button', { type: 'button', class: 'discret', title: garde ? 'ne plus garder' : 'garder cette graine' }, garde ? '★' : '☆');
      etoile.addEventListener('click', () => {
        m.favoris = garde ? favoris.filter(x => x !== g) : [...favoris, g];
        this.change();
        this.dessine();
      });
      return { g, toile, fig: h('figure', { class: garde ? 'vignette gardee' : 'vignette' }, toile, h('figcaption', {}, h('span', {}, g), etoile)) };
    });
    this.grille.replaceChildren(...vignettes.map(v => v.fig));
    try {
      if (!this.rendu) { this.horsEcran = document.createElement('canvas'); this.rendu = new RenduGL(this.horsEcran); }
    } catch { return; }
    this.horsEcran.width = L; this.horsEcran.height = H;
    for (const v of vignettes) {
      if (!location.search.includes('capture')) await new Promise(res => setTimeout(res, 0)); // rend la main entre deux vignettes
      if (jeton !== this.jeton) return; // une autre demande a pris la main
      try {
        const gram = compileTableau(m, v.g);
        const cf = !m.renduOrdinaire;
        const r = developpePourImage(gram, { graine: graineDeTexte(v.g), largeur: L, hauteur: H, maxPrims: 4e6, toutDerouler: cf });
        this.rendu.dessine(r, hsbVersRgb(couleurDeFond(gram.fond)), { commeCF: cf });
        v.toile.getContext('2d').drawImage(this.horsEcran, 0, 0);
      } catch { /* vignette laissée vide */ }
    }
  }
}
