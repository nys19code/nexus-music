// Instruments : la liste rangée par famille, et la page d'un instrument avec ses réglages et son clavier.
import { SONS, MIENS, FAMILLES, FAMILLES_SYNTHE, sonParId } from './sons.js';
import { montre, ranger, enPanne } from './instruments-perso.js';
import { lireVst, vignette, vst, vstPresent } from './vst.js';
import { effetMort, etatEffets, ouvrirFenetre, relancer } from './effets.js';
import { importerPlugin, jeterPlugin } from './plugins.js';
import { estSynthe } from './synthe.js';
import { dessinerSynthe, installerSynthe, oublier } from './page-synthe.js';
import { etat, echantillons, quand, valider, regler, reglage, canalActif, nomNote, borne, REGLAGES, TOUCHE_MIN, TOUCHE_MAX } from './modele.js';
import { $, $$, creer, icone, rotatif, menu, souris, avis, dialogue } from './ui.js';
import { ouvert, ouvrir, gabaritInstrument } from './panneaux.js';
import { preferences, garderPreferences } from './preferences.js';
import { ecouter, placer, glisserSon, enSon } from './bibliotheque.js';
import { choisirCanal } from './rack.js';
import { jeu, jouer, lacher, ordinateur, lettre, touchesTenues, claviers, toutLacher } from './jeu.js';
import { actualiserPrise } from './enregistrement.js';
import { decibels } from './decibels.js';
import { t } from './langue.js';

const NOIRES = new Set([1, 3, 6, 8, 10]), simple = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), instruments = () => SONS.filter((s) => FAMILLES.includes(s.famille) && montre(s));
let moteur, actions, cherche = '', rayon = '', imports = 0;

/* ---------- la liste ---------- */
/** Ajoute l'instrument au channel rack et ouvre sa page. */
async function prendre(s) { if (await placer(enSon(s), null, false)) { ouvrirInstrument(canalActif()); if (s.vst) ouvrirFenetre(canalActif().vst.id); } }
function dessinerListe() {
  if (!ouvert('instruments')) return; const m = simple(cherche).split(/\s+/).filter(Boolean), l = instruments().filter((s) => !rayon || s.synthe || (!s.perso && FAMILLES_SYNTHE.includes(s.famille))).filter((s) => { const x = simple(`${t(s.nom)} ${t(s.famille)}`); return m.every((y) => x.includes(y)); });
  const ligne = (s) => creer('div', { class: 'son', 'data-son': s.id, style: `--c:${s.couleur}`, onpointerdown: (e) => glisserSon(e, enSon(s), 'instruments'), ondblclick: (e) => { if (!e.target.closest('.ajouter')) prendre(s); }, oncontextmenu: s.perso ? (e) => { e.preventDefault(); options(e, s.nom, s.haut); } : s.vst ? (e) => { e.preventDefault(); optionsVst(e, s); } : () => {} }, s.vst ? creer('span', { class: 'nom-vst' }, vignette(s.vst.plugin), creer('span', {}, s.nom)) : creer('button', { class: 'ecouter', 'aria-label': t('Écouter {nom}', { nom: t(s.nom) }), html: icone('lecture', 'plein'), onclick: () => ecouter(enSon(s)) }, creer('span', {}, t(s.nom))), creer('button', { class: 'rond ajouter', 'aria-label': t('Ouvrir {nom}', { nom: t(s.nom) }), 'data-aide': 'Ajouter au channel rack et ouvrir l’instrument', html: icone('plus'), onclick: () => prendre(s) }));
  const casse = (e) => creer('div', { class: 'son casse', oncontextmenu: (ev) => { ev.preventDefault(); options(ev, e.cle, e.haut); } }, creer('span', {}, e.cle), creer('small', {}, raison(e))), casses = m.length ? [] : enPanne();
  $('#liste-instruments').replaceChildren(...FAMILLES.flatMap((f) => { const x = l.filter((s) => s.famille === f), y = f === MIENS ? casses : []; return x.length || y.length ? [creer('h3', {}, t(f)), ...x.map(ligne), ...y.map(casse)] : []; }), ...(l.length ? [] : [creer('p', { class: 'vide' }, t('Aucun instrument trouvé'))]));
}
/** Relit le dossier Instruments : ce qu'on y a déposé ou corrigé apparaît. */
/** Refaire la page sous la souris ferait perdre le bouton que l'on tourne : on attend qu'il soit lâché. */
const quandLibre = (faire) => { if (document.querySelector('[data-tourne]')) addEventListener('pointerup', () => setTimeout(() => quandLibre(faire)), { once: true }); else faire(); };
async function relire() { try { const l = await window.pont?.instruments.lire(); if (l) { ranger(l); quandLibre(() => { oublier(); dessinerListe(); dessinerPage(); }); } } catch (e) { console.error(e); } }
export function ouvrirListe() { dessinerPied(); dessinerListe(); relire(); lireVst(); }

/* ---------- les instruments de chacun ---------- */
const REFUS = {
  format: 'Ce fichier ne décrit pas un instrument. Choisis un instrument.json, un .sfz, ou l’archive qui les contient.', aucun: 'Aucun instrument là-dedans : ni description (instrument.json ou .sfz), ni notes enregistrées.', json: 'Le fichier instrument.json a une erreur d’écriture : {detail}', nom: 'Il manque un « nom » dans instrument.json.',
  contenu: 'Il manque les « reglages » d’un synthé ou les « zones » d’un instrument enregistré dans instrument.json.', vide: 'Cet instrument n’a aucun son.', manquant: 'Il manque un son : {detail}', notes: 'On ne sait pas quelle note joue chaque son. Mets-la dans le nom des fichiers, par exemple « Piano C4.wav ».',
  protege: 'Cette archive est protégée par un mot de passe. Décompresse-la, puis importe le dossier.', lourd: 'Cet instrument est trop lourd (200 Mo de sons au plus).', place: 'Il n’y a plus assez de place sur le disque.', illisible: 'Ce fichier n’a pas pu être lu.',
};
const raison = (e) => t(REFUS[e.erreur] ?? REFUS.illisible, { detail: e.detail ?? '' });
async function pendant(faire) {
  imports++; ouvrir('instruments'); dessinerPied(); let r; try { r = await faire(); } catch (e) { console.error(e); r = { erreur: 'illisible' }; } finally { imports--; dessinerPied(); } if (!r) return;
  if (r.erreur) return void dialogue(t('Instrument non importé'), raison(r), [[t('OK'), '', true]]); const inconnus = ranger(r.liste, r.ajoute); cherche = $('#cherche-instruments').value = ''; if (rayon) $('[data-rayon-i=""]').click(); oublier(); dessinerListe(); $('#liste-instruments').scrollTop = 0;
  const neufs = instruments().filter((s) => s.haut === r.ajoute); if (inconnus.length) return void dialogue(t('Instrument ajouté'), t('« {nom} » est prêt, mais ces réglages ne sont pas connus et sont ignorés : {liste}', { nom: neufs[0]?.nom ?? r.ajoute, liste: inconnus.join(', ') }), [[t('OK'), '', true]]); avis(t(neufs.length > 1 ? '{n} instruments ajoutés' : '« {nom} » ajouté à tes instruments', { n: neufs.length, nom: neufs[0]?.nom ?? r.ajoute }));
}
const importer = (dossier) => pendant(() => window.pont?.instruments.importer({ titre: t('Importer un instrument'), genre: t('Instruments et archives'), dossier }));
export async function deposerInstruments(liste) { for (const f of liste) await pendant(() => window.pont?.instruments.deposer(f)); }
function dessinerPied() {
  $('#pied-instruments').replaceChildren(creer('button', { class: 'petit', id: 'importer-instrument', 'aria-haspopup': 'menu', disabled: imports > 0, 'data-aide': 'Un instrument fait par toi ou par d’autres. Tu peux aussi le déposer ici', html: icone('fichier'), onclick: (e) => menu(e.currentTarget, [{ nom: t('Un fichier ou une archive (.json, .sfz, .zip, .rar, .7z)…'), faire: () => importer(false) }, { nom: t('Un dossier…'), faire: () => importer(true) }, { nom: t('Un instrument VST3 téléchargé…'), faire: () => importerPlugin() }, '-', { nom: t('Créer le mien à partir d’un modèle'), faire: () => pendant(() => window.pont?.instruments.modele(t('Mon instrument'))) }, { nom: t('Ouvrir mon dossier « Instruments »'), faire: () => window.pont?.perso.ouvrir('instruments') }]) }, creer('span', {}, t(imports ? 'Import en cours…' : 'Importer un instrument'))));
}
function options(e, nom, haut) { menu(souris(e), [{ nom: t('Mettre à la corbeille…'), faire: async () => { if (await dialogue(t('Mettre cet instrument à la corbeille ?'), t('« {nom} » quitte ton dossier Instruments. Les projets qui l’utilisent le gardent.', { nom }), [[t('Annuler'), ''], [t('Mettre à la corbeille'), 'oui', true]]) !== 'oui') return; try { ranger(await window.pont.instruments.jeter(haut)); } catch (x) { console.error(x); avis(t('Ce fichier n’a pas pu être lu.')); } oublier(); dessinerListe(); dessinerPage(); } }]); }

/** Un instrument VST du dossier Plugins peut partir à la corbeille ; ceux installés dans Windows se retirent de Windows. */
function optionsVst(e, s) { const p = vst.plugins.find((x) => x.cle === s.vst.plugin); if (p?.origine === 'perso') menu(souris(e), [{ nom: t('Mettre à la corbeille…'), faire: () => jeterPlugin(p) }]); }

/* ---------- la page ---------- */
/** La page d'un instrument VST : son image, qui ouvre sa vraie fenêtre, et les réglages que Nexus Music ajoute par-dessus. */
function blocVst(c) {
  const x = etatEffets().find((y) => y.id === c.vst.id), mort = effetMort(c.vst), absent = vst.lu && !vstPresent(c.vst.plugin), texte = absent ? 'Ce plugin n’est pas installé ici' : mort ? 'Arrêté. Clique pour le relancer' : x?.pret ? 'Ouvrir la fenêtre' : 'Démarrage…';
  return creer('button', { class: `fenetre-vst${mort || absent ? ' casse' : ''}`, disabled: absent, 'data-aide': 'Tous les réglages de l’instrument sont dans sa fenêtre', onclick: () => { if (effetMort(c.vst)) relancer(c.vst.id); ouvrirFenetre(c.vst.id); dessinerPage(); } }, vignette(c.vst.plugin), creer('span', {}, creer('b', {}, c.vst.nom), creer('small', {}, t(texte))));
}
const SANS_VST = new Set(['attaque', 'relache', 'vibrato']); // ces boutons-là sont dans le plugin
const pourcent = (v) => t('{n} %', { n: Math.round(v * 100) }), signe = (v) => `${v > 0 ? '+' : ''}${t('{n} %', { n: Math.round(v * 100) })}`;
export const BOUTONS = [['octave', 'Octave', (v) => (v > 0 ? `+${v}` : `${v}`)], ['attaque', 'Attaque', pourcent], ['relache', 'Relâche', signe], ['brillance', 'Brillance', signe], ['vibrato', 'Vibrato', pourcent], ['reverb', 'Réverb', pourcent], ['echo', 'Écho', pourcent]];
/** Ouvre la page d'un son du channel rack. */
export function ouvrirInstrument(c) { if (!c) return; choisirCanal(c); ouvrir('instrument'); }
export function pageOuverte() { jeu.canal = canalActif()?.id ?? null; dessinerPage(); actualiserPrise(); }
export function pageFermee() { toutLacher('souris'); toutLacher('ordi'); jeu.canal = null; actualiserPrise(); }

function dessinerPage() {
  if (!ouvert('instrument')) return; const c = canalActif(); if (jeu.canal !== (c?.id ?? null)) { toutLacher(); jeu.canal = c?.id ?? null; } const synthe = estSynthe(c); gabaritInstrument(synthe ? 'synthe' : 'simple'); $('#synthe').hidden = !synthe; $('#reglages-instrument').hidden = synthe; const page = $('#instrument'); $('#titre-instrument').textContent = c?.nom ?? t('Instrument'); page.hidden = !c; if (!c) return;
  $('#panneau-instrument').style.setProperty('--c', c.couleur); const s = $('#choix-instrument'), familles = [...FAMILLES, 'Batterie']; s.replaceChildren(...(sonParId(c.son) ? [] : [creer('option', { value: c.son }, c.vst?.nom ?? echantillons.get(c.son)?.nom ?? c.nom)]), ...familles.map((f) => creer('optgroup', { label: t(f) }, ...SONS.filter((x) => x.famille === f && (montre(x) || x.id === c.son)).map((x) => creer('option', { value: x.id }, t(x.nom)))))); s.value = c.son;
  const bouton = (nom, titre, texte) => { const [min, max] = REGLAGES[nom], r = rotatif({ cible: () => `canal:${c.id}:r.${nom}`, nom: t(titre), min, max, depart: 0, texte, lire: () => reglage(c, nom), ecrire: (v) => { regler(c, nom, nom === 'octave' ? Math.round(v) : Math.round(v * 100) / 100); moteur.synchroniser(); }, finir: () => valider(nom === 'octave' ? 'canaux' : 'melange') }); return creer('div', { class: 'reglage', 'data-reglage': nom }, r, creer('span', {}, t(titre))); };
  const niveau = (champ, titre, min, max, depart, texte) => creer('div', { class: 'reglage', 'data-reglage': champ }, rotatif({ cible: () => `canal:${c.id}:${champ}`, nom: t(titre), min, max, depart, texte, lire: () => c[champ], ecrire: (v) => { c[champ] = v; moteur.synchroniser(); }, finir: () => valider('melange') }), creer('span', {}, t(titre)));
  if (synthe) dessinerSynthe(); else $('#reglages-instrument').replaceChildren(...(c.vst ? [blocVst(c)] : []), creer('div', { class: 'bloc' }, ...BOUTONS.filter(([n]) => !c.vst || !SANS_VST.has(n)).map((b) => bouton(...b))), creer('div', { class: 'bloc' }, niveau('volume', 'Volume', 0, 1.25, 1, (v) => decibels(v)), niveau('pan', 'Position', -1, 1, 0, (v) => (Math.abs(v) < .01 ? t('centre') : t(v < 0 ? '{n} % à gauche' : '{n} % à droite', { n: Math.round(Math.abs(v) * 100) })))));
  const cal = $('#calage-notes'); cal.replaceChildren(...[[0, 'Libre'], [12, '1/32'], [24, '1/16'], [48, '1/8']].map(([v, n]) => creer('option', { value: v }, t(n)))); cal.value = preferences.calage; dessinerClavier(); dessinerMidi();
}
function dessinerMidi() { const l = claviers(), nom = preferences.midi ? l.find((x) => x.id === preferences.midi.id || x.name === preferences.midi.nom)?.name : l.map((x) => x.name).join(', '), e = $('#etat-midi'); e.classList.toggle('present', !!nom); e.textContent = nom ? t('Clavier MIDI : {nom}', { nom }) : t('Aucun clavier MIDI branché'); }

/** Un piano aussi large que la page : de deux à cinq octaves. */
function dessinerClavier() {
  const boite = $('#clavier'), large = boite.clientWidth; if (!large) return; const octaves = borne(Math.floor(large / (7 * 27)), 2, 5); ordinateur.base = borne(ordinateur.base, TOUCHE_MIN, 96 - octaves * 12); const blanches = octaves * 7 + 1, l = 100 / blanches, touches = []; let i = 0;
  for (let k = ordinateur.base; k <= ordinateur.base + octaves * 12; k++) { const noire = NOIRES.has(k % 12); touches.push(creer('button', { class: noire ? 'noire' : 'blanche', 'data-k': k, tabindex: -1, 'aria-label': nomNote(k), style: noire ? `left:${i * l}%;width:${l * .62}%` : `left:${i * l}%;width:${l}%` }, creer('kbd', {}, lettre(k)), noire || k % 12 ? null : creer('small', {}, nomNote(k)))); if (!noire) i++; }
  boite.replaceChildren(...touches); $('#octave-clavier').textContent = `${nomNote(ordinateur.base)} – ${nomNote(ordinateur.base + octaves * 12)}`; $('[data-octave="-1"]').disabled = ordinateur.base <= TOUCHE_MIN; $('[data-octave="1"]').disabled = ordinateur.base + octaves * 12 >= 96; allumer();
}
function allumer() { if (!ouvert('instrument')) return; const l = touchesTenues(); for (const e of $$('#clavier button')) e.classList.toggle('jouee', l.has(+e.dataset.k)); }
export function decalerClavier(d) { toutLacher('ordi'); toutLacher('souris'); ordinateur.base = borne(ordinateur.base + d * 12, TOUCHE_MIN, TOUCHE_MAX - 24); dessinerClavier(); }

export function installerInstruments(m, a) {
  moteur = m; actions = a; installerSynthe(m); quand('langue', () => { oublier(); dessinerPied(); dessinerListe(); dessinerPage(); }); relire(); addEventListener('focus', () => { if (ouvert('instruments')) relire(); }); for (const b of $$('[data-rayon-i]')) b.addEventListener('click', () => { rayon = b.dataset.rayonI; for (const x of $$('[data-rayon-i]')) x.setAttribute('aria-checked', x === b); dessinerListe(); $('#liste-instruments').scrollTop = 0; }); quand('projet canaux canal melange', () => { if (!document.querySelector('[data-tourne]')) dessinerPage(); }); quand('touches', allumer); quand('vst', () => { dessinerListe(); quandLibre(dessinerPage); }); quand('effets', () => { if (canalActif()?.vst) quandLibre(dessinerPage); }); quand('midi', () => { if (ouvert('instrument')) dessinerMidi(); });
  const champ = $('#cherche-instruments'); champ.addEventListener('input', () => { cherche = champ.value; dessinerListe(); $('#liste-instruments').scrollTop = 0; }); champ.addEventListener('keydown', (e) => { if (e.key === 'Escape') { champ.value = cherche = ''; dessinerListe(); champ.blur(); } });
  $('#choix-instrument').addEventListener('change', (e) => { const s = sonParId(e.target.value); if (s) placer(enSon(s), canalActif(), false); e.target.blur(); }); for (const b of $$('[data-voisin]')) b.addEventListener('click', () => { const s = $('#choix-instrument'), i = s.selectedIndex + +b.dataset.voisin; if (i < 0 || i >= s.options.length) return; s.selectedIndex = i; s.dispatchEvent(new Event('change')); });
  $('#calage-notes').addEventListener('change', (e) => { preferences.calage = +e.target.value; garderPreferences(); e.target.blur(); }); for (const b of $$('[data-octave]')) b.addEventListener('click', () => decalerClavier(+b.dataset.octave));
  const boite = $('#clavier'); let tenue = null; new ResizeObserver(() => dessinerClavier()).observe(boite); $('#vers-piano').addEventListener('click', () => actions.ouvrir('piano'));
  const viser = (e) => { const b = document.elementFromPoint(e.clientX, e.clientY)?.closest('#clavier [data-k]'); if (!b) return null; const r = b.getBoundingClientRect(); return { k: +b.dataset.k, v: .4 + .6 * borne((e.clientY - r.top) / r.height, 0, 1) }; }; // plus bas sur la touche : plus fort
  boite.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); const x = viser(e); if (!x) return; boite.setPointerCapture(e.pointerId); tenue = x.k; jouer('souris', x.k, x.v); });
  boite.addEventListener('pointermove', (e) => { if (tenue == null) return; const x = viser(e); if (!x || x.k === tenue) return; lacher('souris', tenue); tenue = x.k; jouer('souris', x.k, x.v); }); const fin = () => { if (tenue != null) { lacher('souris', tenue); tenue = null; } }; boite.addEventListener('pointerup', fin); boite.addEventListener('pointercancel', fin);
}
