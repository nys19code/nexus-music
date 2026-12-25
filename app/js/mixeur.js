// Table de mixage : une colonne par son du channel rack, une par piste qui contient de l'audio, et le Master au bout.
import { etat, quand, valider, canalActif } from './modele.js';
import { $, creer, lier, rotatif } from './ui.js';
import { ouvert } from './panneaux.js';
import { choisirCanal } from './rack.js';
import { t } from './langue.js';

const pourcent = (v) => t('{n} %', { n: Math.round(v * 100) }), cote = (v) => (Math.abs(v) < .01 ? t('centre') : t(v < 0 ? '{n} % à gauche' : '{n} % à droite', { n: Math.round(Math.abs(v) * 100) }));
let moteur, boite, colonnes = [], signature = '';
const eteint = (o, l) => o.muet || (l.some((x) => x.solo) && !o.solo);

function colonne({ genre, objet, liste, nom, couleur, lire, ecrire }) {
  const cible = genre === 'master' ? 'maitre' : `${genre === 'son' ? 'canal' : 'piste'}:${objet.id}:volume`;
  const depart = genre === 'master' ? .8 : 1, valeur = creer('output', {}), niveau = creer('i'), curseur = creer('input', { type: 'range', min: 0, max: 1.25, step: .01, 'aria-label': t('{nom} : {valeur}', { nom: t('Volume'), valeur: nom }), 'data-aide': depart === 1 ? 'Volume. Double-clic : revenir à 100 %' : 'Volume. Double-clic : revenir à 80 %' });
  const montrer = () => { const joue = lier(curseur, cible, t('Volume')), v = joue === undefined ? lire() : joue * 1.25; curseur.parentNode?.classList.toggle('automatise', curseur.classList.contains('automatise')); if (document.activeElement !== curseur || +curseur.value !== v) curseur.value = v; curseur.style.setProperty('--p', v / 1.25); valeur.textContent = pourcent(v); };
  curseur.dessiner = montrer; curseur.addEventListener('input', () => { ecrire(+curseur.value); moteur.synchroniser(); montrer(); }); curseur.addEventListener('change', () => valider('melange')); curseur.addEventListener('dblclick', () => { ecrire(depart); moteur.synchroniser(); montrer(); valider('melange'); });
  curseur.addEventListener('wheel', (e) => { e.preventDefault(); ecrire(Math.min(1.25, Math.max(0, Math.round((lire() - Math.sign(e.deltaY) * .02) * 100) / 100))); moteur.synchroniser(); montrer(); clearTimeout(curseur.fin); curseur.fin = setTimeout(() => valider('melange'), 400); }, { passive: false });
  const e = creer('div', { class: `colonne ${genre === 'son' ? 'de-son' : genre}`, style: `--c:${couleur}`, role: 'group', 'aria-label': nom }), basculer = (lettre, champ, aide) => creer('button', { class: `ms ${champ}`, 'aria-pressed': objet[champ], 'aria-label': t('{nom} : {valeur}', { nom: t(aide), valeur: nom }), 'data-aide': aide, onclick: () => { objet[champ] = !objet[champ]; if (genre === 'son') { moteur.synchroniser(); valider('melange'); } else { moteur.pistesChangees(); valider('pistes'); } } }, lettre);
  const position = objet && rotatif({ cible: () => cible.replace(/volume$/, 'pan'), nom: t('Position'), min: -1, max: 1, depart: 0, texte: cote, lire: () => objet.pan, ecrire: (v) => { objet.pan = v; moteur.synchroniser(); }, finir: () => valider('melange') });
  const ms = objet ? [basculer('M', 'muet', genre === 'son' ? 'Couper ce son' : 'Couper cette piste'), basculer('S', 'solo', genre === 'son' ? 'Écouter ce son seul' : 'Écouter cette piste seule')] : [];
  e.append(creer('button', { class: 'nom-colonne', tabindex: genre === 'son' ? 0 : -1, 'data-aide': genre === 'son' ? 'Clic : choisir et écouter ce son' : null, onclick: () => { if (genre === 'son') { choisirCanal(objet); moteur.apercu(objet); } } }, creer('span', {}, nom)), objet ? position : creer('div', { class: 'sans-position' }), creer('div', { class: 'deux' }, ...ms), creer('div', { class: 'fader' }, creer('div', { class: 'vu' }, niveau), curseur), valeur);
  montrer(); let vu = 0;
  return { e, actualiser() { montrer(); position?.dessiner(); ms.forEach((b, i) => b.setAttribute('aria-pressed', objet[i ? 'solo' : 'muet'])); if (objet) e.classList.toggle('eteint', eteint(objet, liste)); e.classList.toggle('choisi', genre === 'son' && objet === canalActif()); },
    mesurer() { const n = objet ? moteur.niveauDe(objet.id) : moteur.niveau(), avant = vu; vu = Math.max(n, vu * .9); if (vu < .001) vu = 0; if (vu !== avant) { niveau.style.transform = `scaleY(${Math.min(1, Math.sqrt(vu))})`; niveau.classList.toggle('rouge', n > .98); } } };
}
const couleurDe = (x) => x.couleur ?? etat.projet.clips.find((c) => c.audio && c.piste === x.id).couleur; // la couleur de la piste, sinon celle de son premier son
function dessiner() {
  if (!ouvert('mixeur')) return; const p = etat.projet, audio = p.pistes.filter((x) => p.clips.some((c) => c.audio && c.piste === x.id));
  const s = JSON.stringify([p.canaux.map((c) => [c.id, c.nom, c.couleur]), audio.map((x) => [x.id, x.nom, couleurDe(x)]), document.documentElement.lang]), memes = colonnes.length && colonnes.objets === [...p.canaux, ...audio].length && s === signature && colonnes.projet === p;
  if (!memes) {
    signature = s; const lien = (o) => ({ objet: o, nom: o.nom, lire: () => o.volume, ecrire: (v) => { o.volume = v; } });
    colonnes = [...p.canaux.map((c) => colonne({ genre: 'son', liste: p.canaux, couleur: c.couleur, ...lien(c) })), ...audio.map((x) => colonne({ genre: 'audio', liste: p.pistes, couleur: couleurDe(x), ...lien(x) })), colonne({ genre: 'master', nom: t('Master'), couleur: 'var(--texte)', lire: () => p.maitre, ecrire: (v) => { p.maitre = v; } })];
    colonnes.objets = p.canaux.length + audio.length; colonnes.projet = p; const maitre = colonnes.at(-1).e, x = $('.colonnes', boite)?.scrollLeft ?? 0;
    boite.replaceChildren(creer('div', { class: 'colonnes' }, ...colonnes.slice(0, p.canaux.length).map((c) => c.e), ...(audio.length ? [creer('div', { class: 'groupe-colonnes' }, creer('small', {}, t('Audio')), ...colonnes.slice(p.canaux.length, -1).map((c) => c.e))] : [])), maitre); $('.colonnes', boite).scrollLeft = x;
  }
  for (const c of colonnes) c.actualiser();
}
export function installerMixeur(m) { moteur = m; boite = $('#mixeur'); quand('projet canaux canal pistes playlist melange langue historique', dessiner); }
export function ouvrirMixeur() { colonnes = []; dessiner(); moteur.mesurerCanaux(true); }
export function quitterMixeur() { moteur.mesurerCanaux(false); boite.replaceChildren(); colonnes = []; }
export function suivreMixeur() { for (const c of colonnes) c.mesurer(); }
