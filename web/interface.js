// Page du prototype : choisit une œuvre et une graine, développe la grammaire, la dessine en WebGL 2, affiche les mesures.
// L'état tient dans l'adresse (#oeuvre=3174&graine=3174&res=dpr) : un lien redonne la même image.

import { developpePourImage, graineDeTexte, couleurDeFond } from './moteur.js';
import { PREREGLAGES } from './prereglages.js';
import { RenduGL, hsbVersRgb } from './rendu_gl.js';

const $ = id => document.getElementById(id);
const toile = $('toile'), mesures = $('mesures');

for (const [id, g] of Object.entries(PREREGLAGES)) $('oeuvre').add(new Option(g.nom, id));

function litAdresse() {
  const p = new URLSearchParams(location.hash.slice(1));
  const oeuvre = PREREGLAGES[p.get('oeuvre')] ? p.get('oeuvre') : '3174';
  $('oeuvre').value = oeuvre;
  $('graine').value = p.get('graine') ?? PREREGLAGES[oeuvre].graine;
  if (p.get('res')) $('resolution').value = p.get('res');
}
function ecritAdresse() {
  const p = new URLSearchParams({ oeuvre: $('oeuvre').value, graine: $('graine').value, res: $('resolution').value });
  history.replaceState(null, '', '#' + p);
}

let rendu;
try {
  rendu = new RenduGL(toile);
} catch (e) {
  mesures.textContent = `Erreur : ${e.message}`;
  throw e;
}

function dessine() {
  ecritAdresse();
  const g = PREREGLAGES[$('oeuvre').value];
  $('original').src = `originaux/${g.image}`;
  $('cadreOriginal').classList.toggle('cache', !$('voirOriginal').checked);

  const res = $('resolution').value;
  const facteur = res === 'dpr' ? devicePixelRatio || 1 : Number(res);
  const cote = Math.round(toile.clientWidth * facteur);
  toile.width = toile.height = cote;

  const t0 = performance.now();
  const r = developpePourImage(g, { graine: graineDeTexte($('graine').value), largeur: cote, hauteur: cote });
  const t1 = performance.now();
  const fond = couleurDeFond(g.fond);
  const m = rendu.dessine(r, hsbVersRgb(fond));
  const total = performance.now() - t0;
  mesures.textContent =
    `${cote} × ${cote} px · ${r.nTours.toLocaleString('fr')} tours · ${m.instances.toLocaleString('fr')} formes dessinées` +
    `${r.coupe ? ' (plafond atteint)' : ''}\n` +
    `moteur ${(t1 - t0).toFixed(0)} ms · préparation ${m.msPrepa.toFixed(0)} ms · processeur graphique ${m.msGPU.toFixed(0)} ms` +
    ` · total ${total.toFixed(0)} ms` +
    (m.transparent ? `\ntransparences : formes triées par z, ${m.plages.toLocaleString('fr')} plages de dessin` : '');

  // ?capture : remplace le canevas par une image de son contenu (les captures d'écran sans affichage ne voient pas WebGL)
  if (location.search.includes('capture')) {
    const img = new Image(); img.src = toile.toDataURL(); img.className = 'capture'; toile.replaceWith(img);
  }
}

$('oeuvre').addEventListener('change', () => { $('graine').value = PREREGLAGES[$('oeuvre').value].graine; dessine(); });
$('graine').addEventListener('change', dessine);
$('resolution').addEventListener('change', dessine);
$('voirOriginal').addEventListener('change', dessine);
$('hasard').addEventListener('click', () => { $('graine').value = Math.random().toString(36).slice(2, 8); dessine(); });
addEventListener('hashchange', () => { litAdresse(); dessine(); });

let attente;
addEventListener('resize', () => { clearTimeout(attente); attente = setTimeout(dessine, 300); });

litAdresse();
requestAnimationFrame(dessine);
