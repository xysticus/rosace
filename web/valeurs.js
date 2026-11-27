// Saisie des valeurs : une seule zone de texte pour un nombre fixe ou une valeur tirée au sort.
//   « 15 »          un nombre (virgule ou point décimal)
//   « 15 ; 30 »     un au hasard parmi ces valeurs     → { choix: [15, 30] }
//   « 0 à 30 »      au hasard entre les deux bornes     → { hasard: [0, 30] }    (« 0..30 » aussi)

const nombre = t => {
  const x = Number(t.trim().replace(',', '.'));
  return t.trim() !== '' && Number.isFinite(x) ? x : NaN;
};

// Renvoie la valeur, ou undefined si le texte n'est pas compris.
export function lisValeur(texte, { aleatoire = true } = {}) {
  const t = String(texte).trim();
  const intervalle = t.match(/^(.+?)\s*(?:à|\.\.|…)\s*(.+)$/);
  if (intervalle && aleatoire) {
    const a = nombre(intervalle[1]), b = nombre(intervalle[2]);
    return Number.isNaN(a) || Number.isNaN(b) ? undefined : { hasard: [a, b] };
  }
  const morceaux = t.split(/\s*;\s*|\s+/).filter(Boolean);
  if (morceaux.length > 1 && aleatoire) {
    const xs = morceaux.map(nombre);
    return xs.some(Number.isNaN) ? undefined : { choix: xs };
  }
  const x = nombre(t);
  return Number.isNaN(x) ? undefined : x;
}

const fr = x => String(Math.round(x * 1e6) / 1e6).replace('.', ',');
export function ecrisValeur(v) {
  if (typeof v === 'number') return fr(v);
  if (v?.choix) return v.choix.map(fr).join(' ; ');
  if (v?.hasard) return `${fr(v.hasard[0])} à ${fr(v.hasard[1])}`;
  return '';
}
