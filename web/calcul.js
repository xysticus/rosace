// Le calcul d'une image (developpePourImage) hors du fil de la page, dans un worker : la page reste vivante et montre
// l'avancement. Ce fichier sert des deux côtés :
// - dans le worker, il reçoit { id, gram, options }, renvoie { id, progres } de temps en temps, puis { id, r } ou { id, erreur } ;
// - dans la page, la classe Calculateur pilote un worker : un nouveau calcul annule celui en cours (le worker est arrêté).

import { developpePourImage } from './moteur.js';

const dansWorker = typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope;

if (dansWorker) {
  self.onmessage = ({ data: { id, gram, options } }) => {
    try {
      let dernier = 0;
      const progres = p => {
        const t = performance.now();
        if (t - dernier > 50) { dernier = t; self.postMessage({ id, progres: p }); }
      };
      const r = developpePourImage(gram, { ...options, progres });
      const tours = r.tours.slice(); // un tampon à elle seule, transféré sans copie
      self.postMessage({ id, r: { ...r, tours } }, [tours.buffer]);
    } catch (e) {
      self.postMessage({ id, erreur: e.message });
    }
  };
}

export class CalculAnnule extends Error {
  constructor() { super('calcul annulé'); this.annule = true; }
}

export class Calculateur {
  constructor() { this.worker = null; this.encours = null; this.id = 0; }

  // Promesse du résultat de developpePourImage ; surProgres({ etape, f }) pendant le calcul.
  calcule(gram, options, surProgres = () => {}) {
    this.annule();
    const id = ++this.id;
    if (typeof Worker === 'undefined') { // sans worker : dans la page, d'un bloc
      return new Promise(res => res(developpePourImage(gram, options)));
    }
    if (!this.worker) this.worker = new Worker(new URL('./calcul.js', import.meta.url), { type: 'module' });
    return new Promise((resoudre, rejeter) => {
      this.encours = { id, rejeter };
      this.worker.onmessage = ({ data }) => {
        if (data.id !== id) return;
        if (data.progres) { surProgres(data.progres); return; }
        this.encours = null;
        if (data.erreur !== undefined) rejeter(new Error(data.erreur)); else resoudre(data.r);
      };
      this.worker.onerror = e => { this.encours = null; this.worker = null; rejeter(new Error(e.message || 'erreur du calcul')); };
      this.worker.postMessage({ id, gram, options });
    });
  }

  // Arrête le calcul en cours, s'il y en a un (le worker est relancé au calcul suivant).
  annule() {
    if (!this.encours) return;
    this.worker.terminate();
    this.worker = null;
    this.encours.rejeter(new CalculAnnule());
    this.encours = null;
  }
}
