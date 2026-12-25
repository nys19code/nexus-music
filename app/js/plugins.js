// Plugins : les effets VST3 livrés avec Nexus Music, importés ou déjà installés. Ils se glissent sur une piste de la playlist ou sur une colonne de la table de mixage.
import { etat, quand } from './modele.js';
import { effetsVst, instrumentsVst, lireVst, oublierImage, rangerVst, vignette, vst } from './vst.js';
import { $, creer, icone, menu, souris, avis, dialogue } from './ui.js';
import { preferences, garderPreferences } from './preferences.js';
import { ouvert, ouvrir } from './panneaux.js';
import { tenirPlugin } from './glisser.js';
import { ajouterEffet } from './effets.js';
import { t } from './langue.js';

const DEPART = /^(vox fx|master|diapason)$/i, effets = window.pont?.effets;
let playlist, imports = 0, connus = null;
const montres = () => effetsVst().filter((p) => (preferences.plugins ? preferences.plugins.includes(p.cle) : DEPART.test(p.nom) || p.origine === 'perso'));
function choisir(cles) { preferences.plugins = cles; garderPreferences(); dessiner(); }
const ajouter = (p, ancre) => { const piste = etat.projet.pistes.find((x) => x.id === playlist.pisteChoisie); if (piste) return ajouterEffet(piste, p); menu(ancre, etat.projet.pistes.map((x) => ({ nom: x.nom, faire: () => ajouterEffet(x, p) }))); };

/* ---------- importer ---------- */
const REFUS = {
  installateur: 'Ce téléchargement est un programme d’installation. Lance-le toi-même : le plugin apparaîtra ensuite tout seul dans Nexus Music.', vst2: 'C’est un ancien plugin VST2 (.dll). Nexus Music lit les plugins VST3.', aucun: 'Aucun plugin VST3 là-dedans.',
  bits: 'Ce plugin est fait pour un autre processeur : il faut sa version VST3 64 bits pour Windows.', mac: 'Ce plugin est fait pour Mac : il faut sa version pour Windows.', casse: 'Ce plugin ne démarre pas.',
  ouvert: 'Ce plugin est en cours d’utilisation. Retire-le de ton projet, puis recommence.', protege: 'Cette archive est protégée par un mot de passe. Décompresse-la, puis importe le dossier.', lourd: 'Cette archive est trop lourde.', place: 'Il n’y a plus assez de place sur le disque.', illisible: 'Ce fichier n’a pas pu être lu.',
};
const refuser = (r) => dialogue(t('Plugin non importé'), t(REFUS[r] ?? REFUS.illisible), [[t('OK'), '', true]]);
async function pendant(faire) {
  imports++; ouvrir('plugins'); dessiner(); let r; try { r = await faire(); } catch (e) { console.error(e); r = { erreur: 'illisible' }; } finally { imports--; }
  if (r?.ajoutes) {
    const avant = montres().map((p) => p.cle), noms = r.ajoutes.map((n) => n.replace(/\.vst3$/i, '')); for (const n of r.ajoutes) oublierImage(n); connus = null; rangerVst(r); const joues = instrumentsVst().filter((p) => r.ajoutes.includes(p.cle));
    if (preferences.plugins) { preferences.plugins = [...new Set([...avant, ...r.ajoutes])]; garderPreferences(); } if (joues.length === r.ajoutes.length) ouvrir('instruments');
    avis(t(noms.length > 1 ? '{n} plugins ajoutés' : joues.length ? '« {nom} » ajouté à tes instruments' : '« {nom} » ajouté à tes plugins', { n: noms.length, nom: joues[0]?.nom ?? noms[0] }));
  }
  dessiner(); if (r?.erreur || r?.refus?.length) await refuser(r.erreur ?? r.refus[0]);
}
export const importerPlugin = (dossier = false) => pendant(() => effets?.importer({ titre: t('Importer un plugin'), genre: t('Plugins VST3 et archives'), dossier }));
export async function deposerPlugins(liste) { for (const f of liste) await pendant(() => effets?.deposer(f)); }
export async function jeterPlugin(p) {
  if (await dialogue(t('Mettre ce plugin à la corbeille ?'), t('« {nom} » quitte ton dossier Plugins. Les projets qui l’utilisent joueront sans lui.', { nom: p.nom }), [[t('Annuler'), ''], [t('Mettre à la corbeille'), 'oui', true]]) !== 'oui') return;
  const r = await effets.jeter(p.cle); if (r.erreur) return refuser(r.erreur); rangerVst(r); if (preferences.plugins) { preferences.plugins = preferences.plugins.filter((c) => c !== p.cle); garderPreferences(); } dessiner();
}

/* ---------- la liste ---------- */
function dessiner() {
  if (!ouvert('plugins')) return; const l = montres(), autres = effetsVst().filter((p) => !l.includes(p)).sort((a, b) => a.nom.localeCompare(b.nom)), boite = $('#plugins'), haut = boite.scrollTop;
  const carte = (p) => {
    const plus = creer('button', { class: 'rond ajouter', 'aria-label': t('Ajouter {nom}', { nom: p.nom }), 'data-aide': 'Ajouter à une piste', 'aria-haspopup': 'menu', html: icone('plus'), onclick: () => ajouter(p, plus) });
    const options = (e) => { e.preventDefault(); menu(souris(e), [{ nom: t('Retirer de cette liste'), faire: () => choisir(l.filter((x) => x !== p).map((x) => x.cle)) }, p.origine === 'perso' ? { nom: t('Mettre à la corbeille…'), faire: () => jeterPlugin(p) } : null].filter(Boolean)); };
    return creer('div', { class: 'plugin', 'data-plugin': p.cle, onpointerdown: (e) => { if (!e.target.closest('.ajouter')) tenirPlugin(e, p, (porteur) => ajouterEffet(porteur, p)); }, oncontextmenu: options }, vignette(p.cle), creer('span', {}, p.nom), plus);
  };
  boite.replaceChildren(creer('p', { class: 'mot' }, t('Glisse un plugin sur une piste de la playlist, ou sur un son de la table de mixage.')),
    creer('div', { class: 'cartes-plugins' }, ...l.map(carte)), ...(vst.lu && !l.length ? [creer('p', { class: 'vide' }, t(vst.plugins.length ? 'Aucun plugin dans la liste.' : 'Aucun plugin VST3 trouvé sur cet ordinateur.'))] : []), ...(vst.pret ? [] : [creer('p', { class: 'vide' }, t('Il manque une partie de Nexus Music : les plugins ne peuvent pas s’ouvrir.'))]),
    creer('div', { class: 'actions-plugins' },
      creer('button', { class: 'petit', id: 'importer-plugin', 'aria-haspopup': 'menu', disabled: imports > 0, 'data-aide': 'Un plugin téléchargé : .vst3, .zip, .rar ou dossier. Tu peux aussi le déposer ici', onclick: (e) => menu(e.currentTarget, [{ nom: t('Un fichier .vst3 ou une archive (.zip, .rar, .7z)…'), faire: () => importerPlugin() }, { nom: t('Un dossier…'), faire: () => importerPlugin(true) }, '-', { nom: t('Ouvrir mon dossier « Plugins »'), faire: () => window.pont?.perso.ouvrir('plugins') }]), html: icone('fichier') }, creer('span', {}, t(imports ? 'Import en cours…' : 'Importer un plugin'))),
      ...(autres.length ? [creer('button', { class: 'petit', id: 'plugins-installes', 'aria-haspopup': 'menu', onclick: (e) => menu(e.currentTarget, autres.map((p) => ({ nom: p.dossier ? `${p.nom} · ${p.dossier}` : p.nom, faire: () => choisir([...l, p].map((x) => x.cle)) }))), html: icone('plus') }, creer('span', {}, t('Ajouter un plugin installé')))] : [])));
  boite.scrollTop = haut;
}
/** Un plugin mis à la main dans le dossier Plugins se montre tout seul. */
function suivre() {
  if (!vst.lu) return; if (connus && preferences.plugins) { const neufs = vst.plugins.filter((p) => p.origine === 'perso' && !connus.has(p.cle) && !preferences.plugins.includes(p.cle)); if (neufs.length) { preferences.plugins = [...preferences.plugins, ...neufs.map((p) => p.cle)]; garderPreferences(); } }
  connus = new Set(vst.plugins.map((p) => p.cle)); dessiner();
}
export function ouvrirPlugins() { dessiner(); return lireVst(); }
export function installerPlugins(p) { playlist = p; quand('langue', dessiner); quand('vst', suivre); setTimeout(lireVst, 1500); }
