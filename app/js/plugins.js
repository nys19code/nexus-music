// Plugins : les effets VST3 installés sur l'ordinateur. Ils se glissent sur une piste de la playlist, qui les applique à tout ce qu'elle joue.
import { etat, quand } from './modele.js';
import { $, creer, icone, menu, souris } from './ui.js';
import { preferences, garderPreferences } from './preferences.js';
import { ouvert } from './panneaux.js';
import { tenirPlugin } from './glisser.js';
import { ajouterEffet } from './effets.js';
import { t } from './langue.js';

const DEPART = /^(vox fx|master|auto-tune pro)$/i;
let trouves = [], pret = true, lu = false, playlist;
const montres = () => (preferences.plugins ? trouves.filter((p) => preferences.plugins.includes(p.cle)) : trouves.filter((p) => DEPART.test(p.nom)));
function choisir(cles) { preferences.plugins = cles; garderPreferences(); dessiner(); }
const ajouter = (p, ancre) => { const piste = etat.projet.pistes.find((x) => x.id === playlist.pisteChoisie); if (piste) return ajouterEffet(piste, p); menu(ancre, etat.projet.pistes.map((x) => ({ nom: x.nom, faire: () => ajouterEffet(x, p) }))); };

function dessiner() {
  if (!ouvert('plugins')) return; const l = montres(), autres = trouves.filter((p) => !l.includes(p)).sort((a, b) => a.nom.localeCompare(b.nom));
  const ligne = (p) => { const plus = creer('button', { class: 'rond ajouter', 'aria-label': t('Ajouter {nom}', { nom: p.nom }), 'data-aide': 'Ajouter à une piste', 'aria-haspopup': 'menu', html: icone('plus'), onclick: () => ajouter(p, plus) });
    return creer('div', { class: 'plugin', 'data-plugin': p.cle, onpointerdown: (e) => { if (!e.target.closest('.ajouter')) tenirPlugin(e, p, (piste) => ajouterEffet(piste, p)); }, oncontextmenu: (e) => { e.preventDefault(); menu(souris(e), [{ nom: t('Retirer de cette liste'), faire: () => choisir(l.filter((x) => x !== p).map((x) => x.cle)) }]); } }, creer('i', { html: icone('plugins') }), creer('span', {}, p.nom, creer('small', {}, p.dossier || 'VST3')), plus); };
  $('#plugins').replaceChildren(creer('p', { class: 'mot' }, t('Glisse un plugin sur une piste de la playlist : il s’applique à tout ce que joue cette piste.')), ...l.map(ligne), ...(lu && !l.length ? [creer('p', { class: 'vide' }, t(trouves.length ? 'Aucun plugin dans la liste.' : 'Aucun plugin VST3 trouvé sur cet ordinateur.'))] : []), ...(pret ? [] : [creer('p', { class: 'vide' }, t('Il manque une partie de Nexus Music : les plugins ne peuvent pas s’ouvrir.'))]),
    ...(autres.length ? [creer('button', { class: 'petit suite-sons', 'aria-haspopup': 'menu', onclick: (e) => menu(e.currentTarget, autres.map((p) => ({ nom: p.dossier ? `${p.nom} · ${p.dossier}` : p.nom, faire: () => choisir([...l, p].map((x) => x.cle)) }))), html: `${icone('plus')}${t('Ajouter un plugin installé')}` })] : []));
}
export async function ouvrirPlugins() { dessiner(); try { const r = await window.pont?.effets.lire(); if (r) { trouves = r.plugins; pret = r.pret; } } catch (e) { console.error(e); } lu = true; dessiner(); }
export function installerPlugins(p) { playlist = p; quand('langue', dessiner); }
