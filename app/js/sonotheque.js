// Fenêtre « Ajouter un son » : écouter, puis ajouter au channel rack ou remplacer un son.
import { FAMILLES, elementsDe, sonParId } from './sons.js';
import { etat, nouveauCanal, valider, RACINE } from './modele.js';
import { $, creer, icone } from './ui.js';
import { t } from './langue.js';
import { importer } from './fichiers.js';

let moteur, famille = FAMILLES[0]; // la famille ouverte est gardée d'une fois à l'autre
export const installerSonotheque = (m) => { moteur = m; };

function ecouter(son) {
  moteur.toutCouper((v) => v.canal === 'libre'); moteur.reveiller(); const c = { id: 'libre', libre: true, son: son.id }, t = moteur.ctx.currentTime + .01;
  const suite = son.famille === 'Batterie' ? [[0, 0, .5]] : son.famille === 'Basses' ? [[0, 0, .3], [0, .34, .3], [3, .68, .5]] : [[0, 0, .3], [4, .17, .3], [7, .34, .3], [12, .51, .7]];
  for (const [k, d, l] of suite) moteur.note(c, RACINE + k, .8, t + d, l);
}

export function choisirSon(canal = null) {
  const mettre = (son, bouton) => {
    if (canal) { if (canal.nom === t(sonParId(canal.son)?.nom)) { canal.nom = t(son.nom); canal.couleur = son.couleur; } canal.son = son.id; valider('canaux', 'canal'); d.close(); return; }
    const c = nouveauCanal(son.id); etat.projet.canaux.push(c); etat.canal = c.id; moteur.synchroniser(); valider('canaux', 'canal');
    bouton.textContent = t('Ajouté'); setTimeout(() => { bouton.textContent = t('Ajouter'); }, 1100);
  };
  const ligne = (s) => {
    const b = creer('button', { class: 'petit', 'aria-label': t(canal ? 'Choisir {nom}' : 'Ajouter {nom}', { nom: t(s.nom) }), onclick: () => mettre(s, b) }, t(canal ? 'Choisir' : 'Ajouter'));
    return creer('div', { class: `son${canal?.son === s.id ? ' choisi' : ''}`, 'data-son': s.id, style: `--c:${s.couleur}` }, creer('button', { class: 'ecouter', 'aria-label': t('Écouter {nom}', { nom: t(s.nom) }), onclick: () => ecouter(s), html: `${icone('lecture', 'plein')}<span>${t(s.nom)}</span>` }), b);
  };
  const elements = creer('div', { class: 'elements', role: 'tabpanel' }), onglets = creer('div', { class: 'bascule', role: 'tablist' });
  const montrer = (f) => {
    famille = f; for (const b of onglets.children) b.setAttribute('aria-selected', b.dataset.famille === f);
    elements.setAttribute('aria-label', t(f)); elements.replaceChildren(...elementsDe(f).map((e) => creer('section', {}, creer('h3', {}, t(e.nom)), ...e.sons.map(ligne)))); elements.scrollTop = 0;
  };
  onglets.append(...FAMILLES.map((f) => creer('button', { role: 'tab', 'data-famille': f, onclick: () => montrer(f) }, t(f))));
  const d = creer('dialog', { class: 'sonotheque' },
    creer('header', {}, creer('h2', {}, canal ? t('Changer le son de « {nom} »', { nom: canal.nom }) : t('Ajouter un son')), creer('button', { class: 'petit', html: `${icone('fichier')}${t('Importer un fichier audio')}`, onclick: () => { const i = $('#fichiers-audio'); i.multiple = !canal; i.value = ''; i.onchange = async () => { if (await importer([...i.files], canal)) d.close(); }; i.click(); } }), creer('button', { class: 'rond', 'aria-label': t('Fermer'), html: icone('fermer'), onclick: () => d.close() })),
    onglets, elements);
  montrer(sonParId(canal?.son)?.famille ?? famille);
  d.addEventListener('close', () => { moteur.toutCouper((v) => v.canal === 'libre'); d.remove(); }); d.addEventListener('pointerdown', (e) => { if (e.target === d) d.close(); });
  document.body.append(d); d.showModal(); ($('.son.choisi .ecouter', d) ?? $('.son .ecouter', d)).focus();
}
