// La page : un tableau (modèle), sa graine, l'éditeur, le rendu, et la façon de les retrouver.
//
// L'adresse contient tout : #oeuvre=3174&graine=… pour une œuvre d'origine non modifiée, sinon #t=<modèle compressé>.
// « Mes tableaux » sont gardés dans ce navigateur (localStorage) ; l'export JSON et le lien permettent de les emporter.

import { graineDeTexte, couleurDeFond } from './moteur.js';
import { Calculateur } from './calcul.js';
import { OEUVRES as OEUVRES_PANNEAUX, EXEMPLES, copie } from './modele.js';
import { EXEMPLES_NOEUDS, OEUVRES_NOEUDS as OEUVRES_GRAPHES, compileTableau, formatDuTableau, estTuile } from './exemples_noeuds.js';
import { ErreurGraphe } from './graphe.js';
import { EditeurNoeuds } from './noeuds.js';
import { enNoeuds } from './conversion.js';
import { RenduGL, hsbVersRgb } from './rendu_gl.js';
import { Editeur } from './editeur.js';
import { encode, decode } from './partage.js';
import { Galerie } from './galerie.js';
import { demande } from './dialogue.js';

const $ = id => document.getElementById(id);
const toile = $('toile');
const CLE_MES_TABLEAUX = 'rosace.mesTableaux', CLE_RESOLUTION = 'rosace.resolution', CLE_NE_PLUS_DEMANDER = 'rosace.perdreSansDemander';

// --- stockage local (peut être indisponible : navigation privée, etc.) ---------------------------------------------------

function lisStockage(cle, defaut) {
  try { const v = localStorage.getItem(cle); return v === null ? defaut : JSON.parse(v); } catch { return defaut; }
}
function ecrisStockage(cle, valeur) {
  try { localStorage.setItem(cle, JSON.stringify(valeur)); return true; } catch { return false; }
}
const mesTableaux = () => lisStockage(CLE_MES_TABLEAUX, {});

// --- état ---------------------------------------------------------------------------------------------------------------

let modele;          // le tableau édité
let source = null;   // { type: 'oeuvre' | 'exemple', id } | { type: 'perso', nom } | null
const OEUVRES = { ...OEUVRES_PANNEAUX, ...OEUVRES_GRAPHES };
const TOUS_EXEMPLES = { ...EXEMPLES, ...EXEMPLES_NOEUDS };
const COLLECTIONS = { oeuvre: OEUVRES, exemple: TOUS_EXEMPLES };
// un tableau : ses panneaux (tableau, medaillon, motifs, tours) ou son graphe de boîtes
const estTableau = m => !!(m && (m.graphe?.noeuds || (m.tableau && m.medaillon && m.motifs && m.tours)));

function message(texte, erreur = false) {
  const m = $('message');
  m.textContent = texte;
  m.classList.toggle('erreur', erreur);
  clearTimeout(message.attente);
  if (texte) message.attente = setTimeout(() => { m.textContent = ''; }, 5000);
}

function remplisListe() {
  const s = $('tableau');
  s.replaceChildren();
  const g1 = document.createElement('optgroup');
  g1.label = 'Œuvres d\'origine';
  for (const [id, o] of Object.entries(OEUVRES)) g1.append(new Option(`${o.nom} (${id})`, `oeuvre:${id}`));
  s.append(g1);
  const g3 = document.createElement('optgroup');
  g3.label = 'Exemples';
  for (const [id, o] of Object.entries(TOUS_EXEMPLES)) g3.append(new Option(o.nom, `exemple:${id}`));
  s.append(g3);
  const mes = Object.keys(mesTableaux()).sort((a, b) => a.localeCompare(b, 'fr'));
  if (mes.length) {
    const g2 = document.createElement('optgroup');
    g2.label = 'Mes tableaux';
    for (const nom of mes) g2.append(new Option(nom, `perso:${nom}`));
    s.append(g2);
  }
  // tableau venu d'un lien ou d'un fichier, qui n'est pas dans la liste
  const aucun = new Option('(tableau non enregistré)', 'aucun');
  aucun.disabled = aucun.hidden = true;
  s.append(aucun);
  majListe();
}

const sansGraine = m => JSON.stringify({ ...m, graine: undefined });
function estModifie() {
  if (!source) return true;
  const ref = source.type === 'perso' ? mesTableaux()[source.nom] : COLLECTIONS[source.type][source.id];
  return !ref || sansGraine(ref) !== sansGraine(modele);
}
// La liste montre toujours le tableau d'origine ; une étoile après « Tableau » signale des modifications non enregistrées.
function majListe() {
  const modifie = estModifie();
  const valeur = source ? `${source.type}:${source.type === 'perso' ? source.nom : source.id}` : 'aucun';
  $('tableau').value = [...$('tableau').options].some(o => o.value === valeur) ? valeur : 'aucun';
  $('etiquetteTableau').textContent = modifie ? 'Tableau *' : 'Tableau';
  $('etiquetteTableau').title = modifie ? 'modifications non enregistrées (Enregistrer, Lien ou export JSON pour les garder)' : '';
  $('supprimer').disabled = source?.type !== 'perso';
}

function charge(m, src, graine) {
  modele = copie(m);
  if (graine !== undefined) modele.graine = graine;
  source = src;
  $('graine').value = modele.graine ?? '';
  const image = modele.image;
  $('caseOriginal').classList.toggle('cache', !image);
  if (image) $('original').src = `originaux/${image}`;
  if (!image) $('voirOriginal').checked = false;
  $('original').classList.toggle('cache', !$('voirOriginal').checked);
  $('renduCF').checked = !!modele.renduCF;
  document.body.classList.toggle('mode-noeuds', !!modele.graphe);
  $('enNoeuds').classList.toggle('cache', !!modele.graphe);
  $('voirGraphe').classList.toggle('cache', !modele.graphe);
  if (modele.graphe) editeurNoeuds.affiche(modele); else editeur.affiche(modele);
  galerie.invalide();
  majListe();
  dessine(); // tout de suite : un tableau qu'on ouvre doit apparaître sans attendre
  clearTimeout(attenteAdresse);
  attenteAdresse = setTimeout(ecritAdresse, 0);
}

// --- rendu --------------------------------------------------------------------------------------------------------------

let rendu;
try {
  rendu = new RenduGL(toile);
} catch (e) {
  $('mesures').textContent = `Ce navigateur ne permet pas WebGL 2 : ${e.message}`;
}

function facteurResolution() {
  return $('resolution').value === 'dpr' ? Math.min(devicePixelRatio || 1, 3) : 1;
}

// Rapport hauteur / largeur du tableau (1 : carré).
const rapport = () => Math.max(0.1, Math.min(10, modele ? formatDuTableau(modele) : 1));

// L'avancement d'un calcul : la barre n'apparaît que si le calcul dure (pas de clignotement pour un calcul bref).
const ETAPES = { cadrage: 'cadrage', estimation: 'estimation', calcul: 'calcul', dessin: 'dessin' };
const progression = {
  attente: 0, visible: false, dernier: null,
  montre(p) {
    this.dernier = p;
    if (this.visible) { this.maj(); return; }
    if (!this.attente) this.attente = setTimeout(() => { this.attente = 0; this.visible = true; this.maj(); }, 250);
  },
  maj() {
    const { etape, f } = this.dernier, barre = $('barre');
    $('progression').classList.remove('cache');
    if (f === null || f === undefined) barre.removeAttribute('value'); else barre.value = f;
    $('texteProgression').textContent = `${ETAPES[etape] ?? etape}…${f === null || f === undefined ? '' : ` ${Math.round(f * 100)} %`}`;
  },
  cache() {
    clearTimeout(this.attente); this.attente = 0; this.visible = false;
    $('progression').classList.add('cache');
  },
};

// Le calcul se fait dans un worker (calcul.js) : la page reste vivante, et un nouveau dessin annule le calcul en cours.
const calculateur = new Calculateur(), calculExport = new Calculateur();
let jetonDessin = 0, dessinCourant = Promise.resolve();
function dessine() {
  dessinCourant = dessineTableau();
  return dessinCourant;
}
async function dessineTableau() {
  if (!rendu) return;
  const jeton = ++jetonDessin;
  const cadre = toile.parentElement, f = rapport();
  cadre.style.aspectRatio = `1 / ${f}`;
  cadre.style.maxWidth = `calc((100vh - 150px) / ${f})`;
  const L = Math.max(16, Math.round(toile.clientWidth * facteurResolution())), H = Math.max(16, Math.round(L * f));
  const t0 = performance.now();
  let gram;
  try {
    gram = compileTableau(modele);
    editeurNoeuds.erreur(null);
  } catch (e) {
    calculateur.annule(); progression.cache();
    if (e instanceof ErreurGraphe) editeurNoeuds.erreur(e);
    $('mesures').textContent = `Erreur : ${e.message}`;
    return;
  }
  const cf = !!modele.renduCF;
  let r;
  try {
    r = await calculateur.calcule(gram, { graine: graineDeTexte(modele.graine ?? ''), largeur: L, hauteur: H, maxPrims: 12e6, toutDerouler: cf },
      p => { if (jeton === jetonDessin) progression.montre(p); });
  } catch (e) {
    if (e.annule || jeton !== jetonDessin) return; // un dessin plus récent a pris la main
    progression.cache();
    $('mesures').textContent = `Erreur : ${e.message}`;
    return;
  }
  if (jeton !== jetonDessin) return;
  const t1 = performance.now();
  if (progression.visible) { // laisser la page afficher « dessin… » avant le travail du processeur graphique
    progression.montre({ etape: 'dessin', f: null });
    await new Promise(res => requestAnimationFrame(() => setTimeout(res, 0)));
    if (jeton !== jetonDessin) return;
  }
  if (toile.width !== L || toile.height !== H) { toile.width = L; toile.height = H; } // efface la toile : seulement maintenant
  const m = rendu.dessine(r, hsbVersRgb(couleurDeFond(gram.fond)), { commeCF: cf });
  progression.cache();
  $('mesures').textContent =
    `${L} × ${H} px · ${r.nTours.toLocaleString('fr')} tours · ${m.instances.toLocaleString('fr')} formes` +
    (r.coupe ? ' · PLAFOND ATTEINT : image incomplète (récursion trop longue ?)' : '') +
    (r.detail > 1 && !r.coupe ? ` · détail réduit pour tenir sous le plafond (arrêt à ${(0.3 * r.detail).toLocaleString('fr', { maximumFractionDigits: 1 })} px au lieu de 0,3)` : '') +
    `\nmoteur ${(t1 - t0).toFixed(0)} ms · préparation ${m.msPrepa.toFixed(0)} ms · processeur graphique ${m.msGPU.toFixed(0)} ms` +
    (m.commeCF ? ' · rendu comme Context Free' : m.transparent ? ' · transparences triées' : '');
  // une tuile périodique : la montrer répétée, pour juger du raccord
  const tuile = estTuile(modele);
  $('cadreRaccord').classList.toggle('cache', !tuile);
  if (tuile) {
    const r2 = $('raccord'), l = 110;
    r2.style.backgroundImage = `url(${toile.toDataURL()})`;
    r2.style.backgroundSize = `${l}px ${l * f}px`;
  }

  // ?capture : montre le contenu du canevas dans une image (les captures d'écran sans affichage ne voient pas WebGL)
  if (location.search.includes('capture')) {
    let copie2d = document.getElementById('capture');
    if (!copie2d) {
      copie2d = document.createElement('canvas');
      copie2d.id = 'capture';
      toile.after(copie2d);
    }
    copie2d.width = L; copie2d.height = H;
    copie2d.getContext('2d').drawImage(toile, 0, 0); // synchrone, et un canevas 2D est vu par les captures
  }
}

// Redessine au plus une fois par image d'écran ; l'adresse est mise à jour un peu après.
let dessinPrevu = 0, attenteAdresse;
function planifie(immediat = false) {
  if (!dessinPrevu) dessinPrevu = requestAnimationFrame(() => { dessinPrevu = 0; dessine(); });
  clearTimeout(attenteAdresse);
  attenteAdresse = setTimeout(ecritAdresse, immediat ? 0 : 400);
}

async function adresse() {
  if ((source?.type === 'oeuvre' || source?.type === 'exemple') && !estModifie()) {
    return '#' + new URLSearchParams({ [source.type]: source.id, graine: modele.graine });
  }
  return '#t=' + (await encode(modele));
}
async function ecritAdresse() {
  try { history.replaceState(null, '', await adresse()); } catch { /* adresse trop longue ou indisponible : sans gravité */ }
}

async function litAdresse() {
  const p = new URLSearchParams(location.hash.slice(1));
  if (p.get('t')) {
    try {
      const m = await decode(p.get('t'));
      if (!estTableau(m)) throw new Error('modèle incomplet');
      charge(m, null);
      return;
    } catch (e) {
      message(`Lien illisible (${e.message}) : œuvre par défaut.`, true);
    }
  }
  if (TOUS_EXEMPLES[p.get('exemple')]) {
    charge(TOUS_EXEMPLES[p.get('exemple')], { type: 'exemple', id: p.get('exemple') }, p.get('graine') ?? undefined);
    return;
  }
  const id = OEUVRES[p.get('oeuvre')] ? p.get('oeuvre') : '3174';
  charge(OEUVRES[id], { type: 'oeuvre', id }, p.get('graine') ?? undefined);
}

// --- éditeur ------------------------------------------------------------------------------------------------------------

const editeur = new Editeur($('editeur'), () => { majListe(); planifie(); galerie.invalide(); });
const editeurNoeuds = new EditeurNoeuds($('noeuds'), $('editeur'), () => { majListe(); planifie(); galerie.invalide(); });

const galerie = new Galerie($('galerie'), {
  modele: () => modele,
  choisir: g => { modele.graine = g; $('graine').value = g; majListe(); planifie(); },
  change: () => { majListe(); planifie(); },
  rapport,
});
$('boutonGalerie').addEventListener('click', () => galerie.bascule());

// --- barre --------------------------------------------------------------------------------------------------------------

$('tableau').addEventListener('change', async () => {
  const choisi = $('tableau').value;
  if (estModifie() && !lisStockage(CLE_NE_PLUS_DEMANDER, false)) {
    majListe(); // la liste revient sur le tableau en cours pendant la question
    const r = await demande({
      titre: 'Modifications non enregistrées',
      message: 'Le tableau affiché a des modifications qui ne sont enregistrées nulle part. En ouvrant un autre tableau, elles seront perdues.',
      nePlusDemander: true,
      boutons: [
        { valeur: 'enregistrer', texte: 'Enregistrer d\'abord' },
        { valeur: 'perdre', texte: 'Perdre les modifications' },
        { valeur: null, texte: 'Annuler', principal: true },
      ],
    });
    if (r.bouton && r.nePlus) ecrisStockage(CLE_NE_PLUS_DEMANDER, true);
    if (r.bouton === 'enregistrer' && !(await enregistre())) return;
    if (!r.bouton) return;
  }
  const [type, ...reste] = choisi.split(':');
  const cle = reste.join(':');
  if (type === 'oeuvre' || type === 'exemple') charge(COLLECTIONS[type][cle], { type, id: cle });
  else if (type === 'perso' && mesTableaux()[cle]) charge(mesTableaux()[cle], { type, nom: cle });
});
$('graine').addEventListener('change', () => { modele.graine = $('graine').value; majListe(); planifie(); });
$('hasard').addEventListener('click', () => {
  modele.graine = Math.random().toString(36).slice(2, 8);
  $('graine').value = modele.graine;
  planifie();
});

// Enregistrer dans « Mes tableaux » ; renvoie vrai si c'est fait.
async function enregistre() {
  const propose = source?.type === 'perso' ? source.nom : `${modele.nom ?? 'Tableau'} (variante)`;
  const r = await demande({
    titre: 'Enregistrer', message: 'Nom du tableau (gardé dans « Mes tableaux », dans ce navigateur) :', saisie: propose,
    boutons: [{ valeur: null, texte: 'Annuler' }, { valeur: 'ok', texte: 'Enregistrer', principal: true }],
  });
  const nom = r.texte;
  if (r.bouton !== 'ok' || !nom) return false;
  const mes = mesTableaux();
  if (nom in mes && !(source?.type === 'perso' && source.nom === nom)) {
    const r2 = await demande({
      titre: 'Ce nom existe déjà', message: `« ${nom} » est déjà dans « Mes tableaux ». Le remplacer ?`,
      boutons: [{ valeur: null, texte: 'Annuler', principal: true }, { valeur: 'ok', texte: 'Remplacer' }],
    });
    if (r2.bouton !== 'ok') return false;
  }
  modele.nom = nom;
  mes[nom] = copie(modele);
  if (!ecrisStockage(CLE_MES_TABLEAUX, mes)) { message('Impossible d\'enregistrer dans ce navigateur : utilise le lien ou l\'export JSON.', true); return false; }
  source = { type: 'perso', nom };
  remplisListe();
  message(`Enregistré : « ${nom} ».`);
  return true;
}
$('enregistrer').addEventListener('click', () => enregistre());

$('supprimer').addEventListener('click', async () => {
  document.querySelector('.menu').open = false;
  if (source?.type !== 'perso') return;
  const r = await demande({
    titre: 'Supprimer', message: `Supprimer « ${source.nom} » de « Mes tableaux » ?`,
    boutons: [{ valeur: null, texte: 'Annuler', principal: true }, { valeur: 'ok', texte: 'Supprimer' }],
  });
  if (r.bouton !== 'ok') return;
  const mes = mesTableaux();
  delete mes[source.nom];
  ecrisStockage(CLE_MES_TABLEAUX, mes);
  source = null;
  remplisListe();
  message('Supprimé (le tableau reste affiché : on peut encore l\'enregistrer).');
});

$('lien').addEventListener('click', async () => {
  await ecritAdresse();
  try {
    await navigator.clipboard.writeText(location.href);
    message('Lien copié : il redonne exactement ce tableau.');
  } catch {
    message('Le lien est dans la barre d\'adresse.');
  }
});

function telecharge(blob, nom) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nom;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
const nomFichier = () => `${(modele.nom ?? 'rosace').replace(/[^\p{L}\p{N}]+/gu, '-')}-${modele.graine ?? ''}`.replace(/-+$/, '');

let renduExport;
// Export : `grand` est le plus grand côté en pixels (A4 à 300 dpi : 3508 ; A3 : 4961), l'autre suit le format du tableau.
async function exportePNG(grand, nom = '') {
  document.querySelector('.menu').open = false;
  message(`Calcul de l'image ${grand} px…`);
  await new Promise(r => setTimeout(r, 30));
  try {
    const c = renduExport?.canvas ?? document.createElement('canvas');
    if (!renduExport) renduExport = new RenduGL(c);
    const gl = renduExport.gl, max = Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), ...gl.getParameter(gl.MAX_VIEWPORT_DIMS));
    grand = Math.min(grand, max);
    const f = rapport(), L = Math.round(f > 1 ? grand / f : grand), H = Math.round(f > 1 ? grand : grand * f);
    c.width = L; c.height = H;
    if (gl.drawingBufferWidth < L || gl.drawingBufferHeight < H) throw new Error('image trop grande pour ce navigateur');
    const gram = compileTableau(modele);
    const r = await calculExport.calcule(gram, { graine: graineDeTexte(modele.graine ?? ''), largeur: L, hauteur: H, maxPrims: 40e6,
      toutDerouler: !!modele.renduCF }, p => progression.montre(p));
    progression.montre({ etape: 'dessin', f: null });
    await new Promise(res => requestAnimationFrame(() => setTimeout(res, 0)));
    renduExport.dessine(r, hsbVersRgb(couleurDeFond(gram.fond)), { commeCF: !!modele.renduCF });
    progression.cache();
    const blob = await new Promise(res => c.toBlob(res, 'image/png'));
    if (!blob) throw new Error('image trop grande pour ce navigateur');
    telecharge(blob, `${nomFichier()}-${nom || `${L}x${H}`}.png`);
    message(`Image ${L} × ${H} px enregistrée${nom ? ` (${nom})` : ''}.`);
  } catch (e) {
    progression.cache();
    if (!e.annule) message(`Échec de l'export : ${e.message}`, true);
  }
}
$('png2000').addEventListener('click', () => exportePNG(2000));
$('png4000').addEventListener('click', () => exportePNG(4000));
$('pngA4').addEventListener('click', () => exportePNG(3508, 'A4-300dpi'));
$('pngA3').addEventListener('click', () => exportePNG(4961, 'A3-300dpi'));

// « Ouvrir en nœuds » : le tableau affiché, traduit en graphe (même image) ; il devient un tableau non enregistré
$('enNoeuds').addEventListener('click', () => {
  document.querySelector('.menu').open = false;
  if (modele.graphe) return;
  charge(enNoeuds(modele), null);
  message('Le tableau est maintenant un graphe de boîtes (même image). « Enregistrer » pour le garder.');
});

$('exporter').addEventListener('click', () => {
  telecharge(new Blob([JSON.stringify(modele, null, 1)], { type: 'application/json' }), `${nomFichier()}.rosace.json`);
});
$('importer').addEventListener('change', async () => {
  const f = $('importer').files[0];
  $('importer').value = '';
  if (!f) return;
  try {
    const m = JSON.parse(await f.text());
    if (!estTableau(m)) throw new Error('ce n\'est pas un tableau Rosace');
    charge(m, null);
    message(`Importé : « ${m.nom ?? f.name} ».`);
  } catch (e) {
    message(`Import impossible : ${e.message}`, true);
  }
});

// « Ne plus demander » (fenêtre de modifications perdues) se défait ici
$('avertir').addEventListener('change', () => ecrisStockage(CLE_NE_PLUS_DEMANDER, !$('avertir').checked));
document.querySelector('.menu').addEventListener('toggle', () => { $('avertir').checked = !lisStockage(CLE_NE_PLUS_DEMANDER, false); });
// le menu se referme après une action (bouton, fichier choisi), sur un clic ailleurs et avec Échap ; pas sur un réglage (case, résolution)
{
  const menu = document.querySelector('.menu'), ferme = () => { menu.open = false; };
  menu.querySelector('.menu-contenu').addEventListener('click', e => { if (e.target.closest('button')) ferme(); });
  $('importer').addEventListener('change', ferme);
  document.addEventListener('pointerdown', e => { if (menu.open && !menu.contains(e.target)) ferme(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && menu.open) ferme(); });
}

$('resolution').value = lisStockage(CLE_RESOLUTION, 'dpr');
$('resolution').addEventListener('change', () => { ecrisStockage(CLE_RESOLUTION, $('resolution').value); planifie(); });

$('voirOriginal').addEventListener('change', () => $('original').classList.toggle('cache', !$('voirOriginal').checked));
// rendu comme Context Free : un réglage du tableau (gardé dans les liens et les fichiers), coché pour les œuvres d'origine
$('renduCF').addEventListener('change', () => {
  if ($('renduCF').checked) modele.renduCF = true; else delete modele.renduCF;
  galerie.invalide(); majListe(); planifie(true);
  if (modele.graphe) editeurNoeuds.majApercu?.(true);
});

addEventListener('hashchange', async () => {
  if (location.hash !== (await adresse())) litAdresse();
});
let attenteTaille;
// Masquer le graphe : le tableau en grand (le réglage reste d'un tableau à l'autre, dans ce navigateur)
const CLE_GRAPHE_MASQUE = 'rosace.grapheMasque';
function masqueGraphe(masque) {
  document.body.classList.toggle('graphe-masque', masque);
  $('voirGraphe').textContent = masque ? 'Voir le graphe' : 'Masquer le graphe';
  ecrisStockage(CLE_GRAPHE_MASQUE, masque);
  if (!modele) return; // au chargement : le tableau n'est pas encore lu
  if (!masque && modele.graphe) editeurNoeuds.montre(); // les liens se dessinent sur une zone visible ; vue et historique gardés
  planifie();
}
$('voirGraphe').addEventListener('click', () => masqueGraphe(!document.body.classList.contains('graphe-masque')));
$('retourGraphe').addEventListener('click', e => { e.preventDefault(); masqueGraphe(false); });
// un clic sur l'aperçu, à côté du graphe : le tableau en grand
document.querySelector('.toile-cadre').addEventListener('click', () => {
  if (document.body.classList.contains('mode-noeuds') && !document.body.classList.contains('graphe-masque')) masqueGraphe(true);
});
masqueGraphe(lisStockage(CLE_GRAPHE_MASQUE, false));

addEventListener('resize', () => { clearTimeout(attenteTaille); attenteTaille = setTimeout(() => planifie(), 200); });

remplisListe();
await litAdresse(); // attendre ici retarde l'événement load : utile aux captures d'écran (?capture)
// … et jusqu'à ce que le premier tableau soit dessiné (le calcul se fait dans un worker)
for (let p = null; p !== dessinCourant || dessinPrevu;) { p = dessinCourant; await p; await new Promise(res => setTimeout(res, 0)); }
if (location.search.includes('galerie')) await galerie.ouvre(); // ?galerie : ouverte dès le chargement
if (location.search.includes('ennoeuds')) $('enNoeuds').click(); // ?ennoeuds : convertir dès le chargement (essais)
{ // ?choisir=n3 : choisir une boîte du graphe dès le chargement (essais)
  const choix = new URLSearchParams(location.search).get('choisir');
  if (choix && modele.graphe) editeurNoeuds.selectionne(choix);
}
