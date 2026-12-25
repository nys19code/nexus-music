// Tenir un son, un instrument ou un plugin avec la souris, et savoir où il tomberait.
import { etat, porteurParId } from './modele.js';
import { $, $$, creer, cacherBulle, sansClic } from './ui.js';
import { ouvert, ouvrir, etatPanneaux } from './panneaux.js';
import { t } from './langue.js';

let playlist; export const installerDepot = (p) => { playlist = p; };

/** Suit la souris à partir d'un appui. `viser(x, y)` dit ce qui se passerait ici (texte vide : rien), `finir` le fait. */
export function tenir(e, { nom, couleur, commencer, viser, finir, annuler, defile }) {
  if (e.button || e.pointerType === 'touch') return; const racine = document.documentElement, x0 = e.clientX, y0 = e.clientY; let g = null, x = x0, y = y0;
  const suivre = () => { const texte = viser(x, y); g.action.textContent = texte; g.image.classList.toggle('ailleurs', !texte); g.image.style.transform = `translate(${Math.min(x + 14, innerWidth - g.image.offsetWidth - 8)}px, ${Math.min(y + 12, innerHeight - g.image.offsetHeight - 8)}px)`; };
  const partir = () => {
    g = { action: creer('small', {}) }; cacherBulle(); g.image = creer('div', { class: 'glisse son-glisse', style: `--c:${couleur}` }, creer('span', {}, nom), g.action); document.body.append(g.image); commencer?.(); racine.classList.add('deplace'); racine.setPointerCapture(e.pointerId);
    g.defile = setInterval(() => { for (const [sel, nomPanneau] of defile ? [[defile, null]] : [['#rack', 'rack'], ['#toile-playlist .defile', null]]) { if (nomPanneau && !ouvert(nomPanneau)) continue; const z = $(sel), r = z.getBoundingClientRect(); if (x < r.left || x > r.right || y < r.top + (nomPanneau ? 0 : 40) || y > r.bottom || !z.contains(document.elementFromPoint(x, y))) continue; const d = y > r.bottom - 30 ? 9 : y < r.top + (nomPanneau ? 34 : 62) ? -9 : 0; if (d) { z.scrollTop += d; suivre(); } } }, 25);
  };
  const bouger = (a) => { x = a.clientX; y = a.clientY; if (!g) { if (Math.hypot(x - x0, y - y0) < 6) return; partir(); } suivre(); };
  const fin = (garde) => {
    for (const [n, f] of ecoutes) removeEventListener(n, f, true); if (!g) return; clearInterval(g.defile); g.image.remove(); racine.classList.remove('deplace'); if (racine.hasPointerCapture(e.pointerId)) racine.releasePointerCapture(e.pointerId); sansClic(); if (garde) finir(); else annuler?.();
  };
  const ecoutes = [['pointermove', bouger], ['pointerup', () => fin(true)], ['pointercancel', () => fin(false)], ['blur', (a) => { if (a.target === window) fin(false); }], ['keydown', (a) => { if (g && a.key === 'Escape') { a.preventDefault(); a.stopPropagation(); fin(false); } }]];
  for (const [n, f] of ecoutes) addEventListener(n, f, true);
}

/* ---------- où tombe un son ---------- */
let attente = 0;
/** Sur une ligne du channel rack il la remplace, à côté il s'ajoute, sur une piste il s'y pose. Montre l'endroit. `sons` : { noms, couleur, duree } pour la playlist, nul si on ne peut pas l'y poser ; `origine` : l'endroit d'où il vient, qui l'attire. */
export function viserSon(x, y, sons) {
  const sous = document.elementFromPoint(x, y), bouton = sous?.closest('#pied [data-onglet=rack]'), ligne = sous?.closest('#rack .rangee'); $$('#rack .cible').forEach((r) => r.classList.remove('cible')); playlist.montrerFantome(null);
  if (bouton && !ouvert('rack')) attente ||= setTimeout(() => ouvrir('rack'), 350); else { clearTimeout(attente); attente = 0; }
  if (ligne) { const canal = etat.projet.canaux.find((c) => c.id === ligne.dataset.canal); ligne.classList.add('cible'); return { genre: 'canal', canal, texte: t('Remplacer « {nom} »', { nom: canal.nom }) }; }
  if (bouton || sous?.closest('#panneau-rack')) { $('#rack .ajout')?.classList.add('cible'); return { genre: 'ajout', texte: t('Ajouter au channel rack') }; }
  const p = sons && playlist.viser(x, y, sons.origine); if (!p) { if (sons?.origine != null) playlist.montrerFantome({ repere: sons.origine }); return null; }
  playlist.montrerFantome({ ...p, noms: sons.noms, couleur: sons.couleur, d: sons.duree, repere: sons.origine }); return { genre: 'piste', ...p, texte: t(p.juste ? 'À sa place d’origine sur « {nom} »' : 'Poser sur « {nom} »', { nom: etat.projet.pistes[p.rang].nom }) };
}
export function demarquer() { clearTimeout(attente); attente = 0; $$('#rack .cible').forEach((r) => r.classList.remove('cible')); playlist.montrerFantome(null); }
/** Ouvre le channel rack à côté du panneau d'où part le son, sauf s'il prendrait sa place. */
export function preparerRack(panneau) { const { places } = etatPanneaux(); if (places.rack.lieu === 'libre' || places.rack.lieu !== places[panneau].lieu) ouvrir('rack'); }

/** Glisser un plugin : les pistes de la playlist et les colonnes de la table de mixage le prennent. Passer sur « Mixage » l'ouvre. */
export function tenirPlugin(e, plugin, poser) {
  let cible = null, attente = 0; const nettoyer = () => { clearTimeout(attente); attente = 0; playlist.montrerFantome(null); $$('#mixeur .visee').forEach((c) => c.classList.remove('visee')); };
  tenir(e, { nom: plugin.nom, couleur: 'var(--accent)', viser: (x, y) => {
    const sous = document.elementFromPoint(x, y), colonne = sous?.closest('#mixeur .colonne'), p = colonne ? null : playlist.viser(x, y); if (sous?.closest('#pied [data-onglet=mixeur]') && !ouvert('mixeur')) attente ||= setTimeout(() => ouvrir('mixeur'), 350); else { clearTimeout(attente); attente = 0; }
    cible = colonne ? porteurParId(colonne.dataset.porteur) ?? null : p ? etat.projet.pistes[p.rang] : null; playlist.montrerFantome(p ? { rang: p.rang } : null); $$('#mixeur .colonne').forEach((c) => c.classList.toggle('visee', c === colonne && !!cible));
    return cible ? t('Ajouter à « {nom} »', { nom: cible.nom }) : t('Dépose-le sur une piste ou sur une colonne du mixage');
  }, finir: () => { nettoyer(); if (cible) poser(cible); }, annuler: nettoyer });
}
