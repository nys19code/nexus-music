// Fenêtre « Ajouter un son » : écouter, puis ajouter au channel rack ou remplacer un son.
import { SONS, FAMILLES } from './sons.js';
import { etat, nouveauCanal, valider, RACINE } from './modele.js';
import { $, creer, icone } from './ui.js';
import { importer } from './fichiers.js';

let moteur;
export const installerSonotheque = (m) => { moteur = m; };

function ecouter(son) {
  moteur.toutCouper((v) => v.canal === 'libre'); moteur.reveiller(); const c = { id: 'libre', libre: true, son: son.id }, t = moteur.ctx.currentTime + .01;
  const suite = son.famille === 'Batterie' ? [[0, 0, .5]] : son.famille === 'Basses' ? [[0, 0, .3], [0, .34, .3], [3, .68, .5]] : [[0, 0, .3], [4, .17, .3], [7, .34, .3], [12, .51, .7]];
  for (const [k, d, l] of suite) moteur.note(c, RACINE + k, .8, t + d, l);
}

export function choisirSon(canal = null) {
  const mettre = (son, bouton) => {
    if (canal) { if (canal.nom === (SONS.find((s) => s.id === canal.son)?.nom)) { canal.nom = son.nom; canal.couleur = son.couleur; } canal.son = son.id; valider('canaux', 'canal'); d.close(); return; }
    const c = nouveauCanal(son.id); etat.projet.canaux.push(c); etat.canal = c.id; moteur.synchroniser(); valider('canaux', 'canal');
    bouton.textContent = 'Ajouté'; setTimeout(() => { bouton.textContent = 'Ajouter'; }, 1100);
  };
  const famille = (f) => creer('section', {}, creer('h3', {}, f), ...SONS.filter((s) => s.famille === f).map((s) => {
    const b = creer('button', { class: 'petit', 'aria-label': `${canal ? 'Choisir' : 'Ajouter'} ${s.nom}`, onclick: () => mettre(s, b) }, canal ? 'Choisir' : 'Ajouter');
    return creer('div', { class: `son${canal?.son === s.id ? ' choisi' : ''}`, style: `--c:${s.couleur}` }, creer('button', { class: 'ecouter', 'aria-label': `Écouter ${s.nom}`, onclick: () => ecouter(s), html: `${icone('lecture', 'plein')}<span>${s.nom}</span>` }), b);
  }));
  const d = creer('dialog', { class: 'sonotheque' },
    creer('header', {}, creer('h2', {}, canal ? `Changer le son de « ${canal.nom} »` : 'Ajouter un son'), creer('button', { class: 'petit', html: `${icone('fichier')}Importer un fichier audio`, onclick: () => { const i = $('#fichiers-audio'); i.multiple = !canal; i.value = ''; i.onchange = async () => { if (await importer([...i.files], canal)) d.close(); }; i.click(); } }), creer('button', { class: 'rond', 'aria-label': 'Fermer', html: icone('fermer'), onclick: () => d.close() })),
    creer('div', { class: 'familles' }, famille(FAMILLES[0]), creer('div', {}, famille(FAMILLES[1]), famille(FAMILLES[2])), creer('div', {}, famille(FAMILLES[3]), famille(FAMILLES[4]))));
  d.addEventListener('close', () => { moteur.toutCouper((v) => v.canal === 'libre'); d.remove(); }); d.addEventListener('pointerdown', (e) => { if (e.target === d) d.close(); });
  document.body.append(d); d.showModal(); $('.son .ecouter', d).focus();
}
