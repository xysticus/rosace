// Fenêtres de dialogue de la page, à la place de confirm() et prompt() : on en choisit les mots, et Firefox ne propose pas de
// les bloquer (s'il bloque confirm(), la réponse devient toujours « Annuler » et la page ne peut plus rien demander).

let fenetre;

function construit() {
  fenetre = document.createElement('dialog');
  fenetre.className = 'dialogue';
  document.body.append(fenetre);
}

// demande({ titre, message, saisie, nePlusDemander, boutons: [{ valeur, texte, principal }] })
// → Promise<{ bouton, texte, nePlus }> ; bouton vaut null si l'on ferme (Échap) ou annule.
export function demande({ titre, message, saisie, nePlusDemander = false, boutons }) {
  if (!fenetre) construit();
  return new Promise(resolve => {
    const f = document.createElement('form');
    f.method = 'dialog';
    const h = (tag, props = {}, ...enfants) => {
      const e = Object.assign(document.createElement(tag), props);
      e.append(...enfants);
      return e;
    };
    if (titre) f.append(h('h2', { textContent: titre }));
    if (message) f.append(h('p', { textContent: message }));
    let champ, caseNePlus;
    if (saisie !== undefined) { champ = h('input', { value: saisie, className: 'saisie' }); f.append(champ); }
    if (nePlusDemander) {
      caseNePlus = h('input', { type: 'checkbox' });
      f.append(h('label', { className: 'case' }, caseNePlus, ' Ne plus demander'));
    }
    const rang = h('div', { className: 'boutons-dialogue' });
    let fini = false;
    // la réponse est donnée tout de suite (et non à l'événement close, qui arrive plus tard)
    const repond = valeur => {
      if (fini) return;
      fini = true;
      resolve({ bouton: valeur, texte: champ?.value.trim() ?? '', nePlus: !!caseNePlus?.checked });
      if (fenetre.open) fenetre.close();
    };
    for (const b of boutons) {
      const e = h('button', { type: 'button', textContent: b.texte, className: b.principal ? 'principal' : '' });
      e.addEventListener('click', () => repond(b.valeur));
      rang.append(e);
    }
    f.append(rang);
    fenetre.replaceChildren(f);
    // Échap ; l'événement close d'une fenêtre précédente peut arriver alors que celle-ci est déjà ouverte : on l'ignore
    fenetre.onclose = () => { if (!fenetre.open) repond(null); };
    fenetre.showModal();
    if (champ) { champ.focus(); champ.select(); }
    else rang.querySelector('.principal')?.focus();
    // Entrée dans la zone de saisie : le bouton principal
    champ?.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); repond(boutons.find(b => b.principal)?.valeur ?? null); }
    });
  });
}
