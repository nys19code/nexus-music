// Plugins : les effets VST3 livrés avec Nexus Music, importés ou déjà installés. Ils se glissent sur une piste de la playlist, qui les applique à tout ce qu'elle joue.
import { etat, quand } from './modele.js';
import { $, creer, icone, menu, souris, avis, dialogue } from './ui.js';
import { preferences, garderPreferences } from './preferences.js';
import { ouvert, ouvrir } from './panneaux.js';
import { tenirPlugin } from './glisser.js';
import { ajouterEffet } from './effets.js';
import { t } from './langue.js';
import { MAC } from './systeme.js';

const DEPART = /^(vox fx|master|diapason)$/i, effets = window.pont?.effets;
let trouves = [], pret = true, lu = false, playlist, imports = 0;
const montres = () => (preferences.plugins ? trouves.filter((p) => preferences.plugins.includes(p.cle)) : trouves.filter((p) => DEPART.test(p.nom) || p.origine === 'perso'));
function choisir(cles) { preferences.plugins = cles; garderPreferences(); dessiner(); }
const ajouter = (p, ancre) => { const piste = etat.projet.pistes.find((x) => x.id === playlist.pisteChoisie); if (piste) return ajouterEffet(piste, p); menu(ancre, etat.projet.pistes.map((x) => ({ nom: x.nom, faire: () => ajouterEffet(x, p) }))); };

/* ---------- les images ---------- */
/** Chaque plugin se reconnaît à sa fenêtre : son image est faite une fois par Windows, puis gardée. */
const images = new Map();
const image = (p) => { if (!images.has(p.cle)) images.set(p.cle, (effets?.image(p.cle) ?? Promise.resolve(null)).then((o) => (o ? URL.createObjectURL(new Blob([o])) : null), () => null)); return images.get(p.cle); };
function vignette(p) {
  const boite = creer('i', { class: 'vignette attend', html: icone('plugins') });
  image(p).then((u) => { boite.classList.remove('attend'); if (u) boite.replaceChildren(creer('img', { src: u, alt: '', draggable: 'false' })); }); return boite;
}

/* ---------- importer ---------- */
const REFUS = {
  sansmac: 'Les plugins n’existent pas encore dans la version Mac de Nexus Music. Ceux d’un projet fait sur Windows restent sur leurs pistes.',
  installateur: 'Ce téléchargement est un programme d’installation. Lance-le toi-même : le plugin apparaîtra ensuite dans « Ajouter un plugin installé ».', vst2: 'C’est un ancien plugin VST2 (.dll). Nexus Music lit les plugins VST3.', aucun: 'Aucun plugin VST3 là-dedans.',
  bits: 'Ce plugin est fait pour un autre processeur : il faut sa version VST3 64 bits pour Windows.', mac: 'Ce plugin est fait pour Mac : il faut sa version pour Windows.', instrument: 'C’est un instrument VST. Pour l’instant, Nexus Music ne prend que les effets.', casse: 'Ce plugin ne démarre pas.',
  ouvert: 'Ce plugin est en cours d’utilisation. Retire-le de tes pistes, puis recommence.', protege: 'Cette archive est protégée par un mot de passe. Décompresse-la, puis importe le dossier.', lourd: 'Cette archive est trop lourde.', place: 'Il n’y a plus assez de place sur le disque.', illisible: 'Ce fichier n’a pas pu être lu.',
};
const refuser = (r) => dialogue(t('Plugin non importé'), t(REFUS[r] ?? REFUS.illisible), [[t('OK'), '', true]]);
async function pendant(faire) {
  if (MAC) return void refuser('sansmac'); imports++; ouvrir('plugins'); dessiner(); let r; try { r = await faire(); } catch (e) { console.error(e); r = { erreur: 'illisible' }; } finally { imports--; }
  if (r?.ajoutes) { const avant = montres().map((p) => p.cle); trouves = r.plugins; for (const n of r.ajoutes) images.delete(n); if (preferences.plugins) { preferences.plugins = [...new Set([...avant, ...r.ajoutes])]; garderPreferences(); } avis(t(r.ajoutes.length > 1 ? '{n} plugins ajoutés' : '« {nom} » ajouté à tes plugins', { n: r.ajoutes.length, nom: r.ajoutes[0].replace(/\.vst3$/i, '') })); }
  dessiner(); if (r?.erreur || r?.refus?.length) await refuser(r.erreur ?? r.refus[0]);
}
export const importerPlugin = (dossier = false) => pendant(() => effets?.importer({ titre: t('Importer un plugin'), genre: t('Plugins VST3 et archives'), dossier }));
export async function deposerPlugins(liste) { for (const f of liste) await pendant(() => effets?.deposer(f)); }
async function jeter(p) {
  if (await dialogue(t('Mettre ce plugin à la corbeille ?'), t('« {nom} » quitte ton dossier Plugins. Les projets qui l’utilisent joueront sans lui.', { nom: p.nom }), [[t('Annuler'), ''], [t('Mettre à la corbeille'), 'oui', true]]) !== 'oui') return;
  const r = await effets.jeter(p.cle); if (r.erreur) return refuser(r.erreur); trouves = r.plugins; if (preferences.plugins) { preferences.plugins = preferences.plugins.filter((c) => c !== p.cle); garderPreferences(); } dessiner();
}

/* ---------- la liste ---------- */
function dessiner() {
  if (!ouvert('plugins')) return; const l = montres(), autres = trouves.filter((p) => !l.includes(p)).sort((a, b) => a.nom.localeCompare(b.nom)), boite = $('#plugins'), haut = boite.scrollTop;
  const carte = (p) => {
    const plus = creer('button', { class: 'rond ajouter', 'aria-label': t('Ajouter {nom}', { nom: p.nom }), 'data-aide': 'Ajouter à une piste', 'aria-haspopup': 'menu', html: icone('plus'), onclick: () => ajouter(p, plus) });
    const options = (e) => { e.preventDefault(); menu(souris(e), [{ nom: t('Retirer de cette liste'), faire: () => choisir(l.filter((x) => x !== p).map((x) => x.cle)) }, p.origine === 'perso' ? { nom: t('Mettre à la corbeille…'), faire: () => jeter(p) } : null].filter(Boolean)); };
    return creer('div', { class: 'plugin', 'data-plugin': p.cle, onpointerdown: (e) => { if (!e.target.closest('.ajouter')) tenirPlugin(e, p, (piste) => ajouterEffet(piste, p)); }, oncontextmenu: options }, vignette(p), creer('span', {}, p.nom), plus);
  };
  boite.replaceChildren(creer('p', { class: 'mot' }, t('Glisse un plugin sur une piste de la playlist : il s’applique à tout ce que joue cette piste.')),
    creer('div', { class: 'cartes-plugins' }, ...l.map(carte)), ...(lu && !l.length ? [creer('p', { class: 'vide' }, t(trouves.length ? 'Aucun plugin dans la liste.' : 'Aucun plugin VST3 trouvé sur cet ordinateur.'))] : []), ...(pret ? [] : [creer('p', { class: 'vide' }, t('Il manque une partie de Nexus Music : les plugins ne peuvent pas s’ouvrir.'))]),
    creer('div', { class: 'actions-plugins' },
      creer('button', { class: 'petit', id: 'importer-plugin', 'aria-haspopup': 'menu', disabled: imports > 0, 'data-aide': 'Un plugin téléchargé : .vst3, .zip, .rar ou dossier. Tu peux aussi le déposer ici', onclick: (e) => menu(e.currentTarget, [{ nom: t('Un fichier .vst3 ou une archive (.zip, .rar, .7z)…'), faire: () => importerPlugin() }, { nom: t('Un dossier…'), faire: () => importerPlugin(true) }, '-', { nom: t('Ouvrir mon dossier « Plugins »'), faire: () => window.pont?.perso.ouvrir('plugins') }]), html: icone('fichier') }, creer('span', {}, t(imports ? 'Import en cours…' : 'Importer un plugin'))),
      ...(autres.length ? [creer('button', { class: 'petit', id: 'plugins-installes', 'aria-haspopup': 'menu', onclick: (e) => menu(e.currentTarget, autres.map((p) => ({ nom: p.dossier ? `${p.nom} · ${p.dossier}` : p.nom, faire: () => choisir([...l, p].map((x) => x.cle)) }))), html: icone('plus') }, creer('span', {}, t('Ajouter un plugin installé')))] : [])));
  boite.scrollTop = haut;
}
export async function ouvrirPlugins() { dessiner(); try { const r = await effets?.lire(); if (r) { const connu = new Set(trouves.map((p) => p.cle)), neufs = lu && preferences.plugins ? r.plugins.filter((p) => p.origine === 'perso' && !connu.has(p.cle)) : []; trouves = r.plugins; pret = r.pret; if (neufs.length) { preferences.plugins = [...preferences.plugins, ...neufs.map((p) => p.cle)]; garderPreferences(); } } } catch (e) { console.error(e); } lu = true; dessiner(); }
export function installerPlugins(p) { playlist = p; quand('langue', dessiner); }
