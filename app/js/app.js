// Assemble les trois parties, la barre de lecture et les raccourcis.
import { etat, quand, signaler, valider, annuler, refaire, historique, motifActif, canalActif, enPas, changerMesures, longueur, ajouterMotif, borne, charger, projetVide, nommer, langueChangee, PAS, TEMPS, MESURE, MESURES_MAX } from './modele.js';
import { $, $$, icone, menu, renommer, fermerMenu } from './ui.js';
import { Moteur } from './moteur.js';
import { installerRack, suivreRack, choisirCanal, mesurer as mesurerRack } from './rack.js';
import { Piano } from './piano.js';
import { Playlist } from './playlist.js';
import { choisirSon, installerBibliotheque, ouvrirBibliotheque, quitterBibliotheque } from './bibliotheque.js';
import { projetExemple } from './exemple.js';
import * as fichiers from './fichiers.js';
import { t, nombre, installerLangue, choisirLangue } from './langue.js';
import { creerContexte, installerParametres, ouvrirParametres } from './parametres.js';

installerLangue();
const moteur = new Moteur(creerContexte());
let zone = 'playlist';
const memoire = { lire: (c, d) => { try { return JSON.parse(localStorage.getItem(c)) ?? d; } catch { return d; } }, ecrire: (c, v) => localStorage.setItem(c, JSON.stringify(v)) };

/* ---------- affichage général ---------- */
const TITRES = { rack: 'Channel rack', piano: 'Piano roll', biblio: 'Bibliothèque' };
/** Ouvre un panneau sous la playlist ; sans nom, la playlist reste seule. */
function onglet(nom) {
  if (etat.onglet === 'biblio' && nom !== 'biblio') quitterBibliotheque(); etat.onglet = nom; zone = nom ?? 'playlist'; if (!nom) grand = false;
  $$('#pied [data-onglet]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.onglet === nom)); $('#titre-bas').textContent = nom ? t(TITRES[nom]) : ''; $('#ouvrir-rack').hidden = nom === 'rack';
  for (const [ou, ids] of Object.entries({ rack: '#rack, #outils-rack', piano: '#toile-piano, #outils-piano, #zoom-piano', biblio: '#biblio, #outils-biblio' })) $$(ids).forEach((e) => { e.hidden = ou !== nom; });
  $('#outils-motif').hidden = nom === 'biblio'; partager(); if (nom === 'biblio') ouvrirBibliotheque(); aide();
}
/** Mesure tout de suite les surfaces de dessin après un changement de disposition, sans attendre l'image suivante. */
function mesurerVues() { piano.vue.redimensionner(); playlist.vue.redimensionner(); if (etat.onglet === 'rack') mesurerRack(); }
function mode(nom) {
  if (etat.mode === nom) return; const lit = moteur.enLecture; if (lit) moteur.arreter(); etat.mode = nom; if (lit) moteur.lire(); transport();
}
/** Montre le motif ouvert là où ses notes se voient : en pas dans le channel rack, sinon dans le piano roll. */
function ouvrirMotif() {
  if (etat.onglet === 'rack' || etat.onglet === 'piano') return; const m = motifActif(), c = etat.projet.canaux.find((x) => !enPas(m.notes[x.id])); if (c) choisirCanal(c); onglet(c ? 'piano' : 'rack');
}
const actions = { onglet, choisirSon, mode, ouvrirMotif };
installerBibliotheque(moteur, actions); fichiers.installerFichiers(() => moteur.ctx);
charger(projetVide()); installerRack(moteur, actions);
const piano = new Piano(moteur), playlist = new Playlist(moteur, actions);

function transport() {
  $$('[data-mode]').forEach((b) => b.setAttribute('aria-checked', b.dataset.mode === etat.mode));
  $('#lecture').innerHTML = icone(moteur.enLecture ? 'pause' : 'lecture', 'plein'); $('#lecture').setAttribute('aria-label', t(moteur.enLecture ? 'Pause' : 'Lecture')); $('#lecture').classList.toggle('joue', moteur.enLecture);
}
function lire() { moteur.enLecture ? moteur.arreter() : moteur.lire(); transport(); }
moteur.quandFini = transport;

function reglages() {
  const p = etat.projet; $('#nom-projet').textContent = p.nom; $('#modifie').hidden = !etat.modifie; document.title = `${p.nom} – Nexus Music`;
  if (document.activeElement !== $('#tempo')) $('#tempo').value = nombre(p.tempo);
  $('#volume').value = p.maitre; $('#swing').value = p.swing; $('#swing').style.setProperty('--p', p.swing); $('#volume').style.setProperty('--p', p.maitre / 1.25); $('#boucle').setAttribute('aria-pressed', p.boucle.active);
  $('#annuler').disabled = !historique.peutAnnuler(); $('#refaire').disabled = !historique.peutRefaire();
}
function editeur() {
  const m = motifActif(), c = canalActif(); $('#mesures').textContent = t(m.mesures > 1 ? '{n} mesures' : '1 mesure', { n: m.mesures }); $('#moins-mesure').disabled = m.mesures <= 1; $('#plus-mesure').disabled = m.mesures >= MESURES_MAX;
  for (const [id, x] of [['#choix-motif', m], ['#choix-canal', c]]) { $(`${id} span`).textContent = x?.nom ?? t('Aucun son'); $(`${id} i`).style.setProperty('--c', x?.couleur ?? '#555'); }
}
quand('projet historique boucle', reglages); quand('projet motif motifs canal canaux mesures longueur', editeur);
quand('projet canaux', () => { moteur.synchroniser(); prechauffer(); }); quand('projet', () => { moteur.changerTempo(); moteur.pistesChangees(); }); quand('historique', fichiers.garderBientot); quand('aide', aide);

let chauffe = null;
function prechauffer() { chauffe = moteur.prechauffe(); const moi = chauffe, tour = (d) => { if (chauffe !== moi) return; do if (moi.next().done) return; while (d.timeRemaining() > 20); requestIdleCallback(tour, { timeout: 500 }); }; requestIdleCallback(tour, { timeout: 500 }); }

/* ---------- barre du haut ---------- */
$('#lecture').addEventListener('click', lire);
$('#stop').addEventListener('click', () => { moteur.arreter(etat.mode === 'morceau' && etat.projet.boucle.active ? etat.projet.boucle.debut : 0); transport(); });
$$('[data-mode]').forEach((b) => b.addEventListener('click', () => mode(b.dataset.mode)));
$('#annuler').addEventListener('click', annuler); $('#refaire').addEventListener('click', refaire);
$('#metronome').addEventListener('click', (e) => { moteur.metronome = !moteur.metronome; e.currentTarget.setAttribute('aria-pressed', moteur.metronome); });
$('#boucle').addEventListener('click', () => { const b = etat.projet.boucle; b.active = !b.active; if (b.active) mode('morceau'); valider('boucle'); });
$('#volume').addEventListener('input', (e) => { etat.projet.maitre = +e.target.value; e.target.style.setProperty('--p', e.target.value / 1.25); moteur.synchroniser(); }); $('#volume').addEventListener('change', (e) => { valider(); e.target.blur(); });
$('#volume').addEventListener('dblclick', () => { etat.projet.maitre = .8; moteur.synchroniser(); valider(); reglages(); });
$('#swing').addEventListener('input', (e) => { etat.projet.swing = +e.target.value; e.target.style.setProperty('--p', e.target.value); }); $('#swing').addEventListener('change', (e) => { valider(); e.target.blur(); });
{ // tempo : glisser, molette ou frappe
  const champ = $('#tempo'), mettre = (v, fin) => { if (Number.isFinite(v)) etat.projet.tempo = borne(Math.round(v * 100) / 100, 40, 260); moteur.changerTempo(); reglages(); if (fin) valider(); }; let g = null, minuterie;
  champ.addEventListener('pointerdown', (e) => { if (document.activeElement === champ) return; e.preventDefault(); champ.setPointerCapture(e.pointerId); g = { y: e.clientY, v: etat.projet.tempo, bouge: false }; });
  champ.addEventListener('pointermove', (e) => { if (!g) return; const d = g.y - e.clientY; if (Math.abs(d) > 3) g.bouge = true; if (g.bouge) mettre(Math.round(g.v + d / 3)); });
  champ.addEventListener('pointerup', () => { if (!g) return; const b = g.bouge; g = null; if (b) valider(); else { champ.focus(); champ.select(); } });
  champ.addEventListener('blur', () => { const v = parseFloat(champ.value.replace(',', '.')); setTimeout(() => mettre(v, true)); });
  champ.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') champ.blur(); if (e.key === 'Escape') { champ.value = etat.projet.tempo; champ.blur(); } });
  $('.tempo').addEventListener('wheel', (e) => { e.preventDefault(); mettre(Math.round(etat.projet.tempo) - Math.sign(e.deltaY)); clearTimeout(minuterie); minuterie = setTimeout(() => valider(), 500); }, { passive: false });
}
const exemple = async () => { if (await fichiers.nouveau(projetExemple())) { etat.modifie = false; mode('morceau'); reglages(); } };
$('#menu-projet').addEventListener('click', (e) => menu(e.currentTarget, [
  { nom: t('Nouveau projet'), raccourci: 'Ctrl+N', faire: () => fichiers.nouveau() }, { nom: t('Ouvrir…'), raccourci: 'Ctrl+O', faire: fichiers.ouvrir }, '-',
  { nom: t('Enregistrer'), raccourci: 'Ctrl+S', faire: () => fichiers.enregistrer() }, { nom: t('Enregistrer sous…'), raccourci: t('Ctrl+Maj+S'), faire: () => fichiers.enregistrer(true) },
  { nom: t('Renommer le projet'), faire: () => renommer($('#nom-projet'), etat.projet.nom, nommer) }, '-', { nom: t('Ouvrir l’exemple'), faire: exemple }, '-', { nom: t('Paramètres…'), raccourci: 'Ctrl+,', faire: ouvrirParametres },
]));
$('#exemple').addEventListener('click', async () => { await exemple(); if (!moteur.enLecture) lire(); });

/* ---------- barre de l'éditeur ---------- */
const basculer = (nom) => onglet(etat.onglet === nom ? null : nom);
$$('#pied [data-onglet]').forEach((b) => b.addEventListener('click', () => basculer(b.dataset.onglet))); $('#fermer-bas').addEventListener('click', () => onglet(null)); $('#ouvrir-rack').addEventListener('click', () => onglet('rack'));
$('#choix-motif').addEventListener('click', (e) => menu(e.currentTarget, [...etat.projet.motifs.map((m) => ({ nom: m.nom, couleur: m.couleur, coche: m === motifActif(), faire: () => { etat.motif = m.id; signaler('motif'); } })), '-', { nom: t('Nouveau motif'), faire: () => { ajouterMotif(); valider('motifs', 'motif'); } }]));
$('#choix-canal').addEventListener('click', (e) => menu(e.currentTarget, [...etat.projet.canaux.map((c) => ({ nom: c.nom, couleur: c.couleur, coche: c === canalActif(), faire: () => choisirCanal(c) })), '-', { nom: t('Ajouter un son…'), faire: () => choisirSon() }]));
const allonger = (d) => { const m = motifActif(), n = m.mesures + d; if (n < 1) return; changerMesures(m, n); valider('mesures', 'playlist'); };
$('#moins-mesure').addEventListener('click', () => allonger(-1)); $('#plus-mesure').addEventListener('click', () => allonger(1));

/* ---------- taille des panneaux ---------- */
let part = memoire.lire('part', .55), grand = false; // grand : le panneau du bas prend toute la place
function partager() { $('#haut').hidden = grand; $('#bas').hidden = !etat.onglet; $('#separateur').hidden = !etat.onglet || grand; const deux = etat.onglet && !grand; $('#haut').style.flexGrow = deux ? 1 - part : 1; $('#bas').style.flexGrow = deux ? part : 1; $('#agrandir').setAttribute('aria-pressed', grand); mesurerVues(); }
$('#agrandir').addEventListener('click', () => { grand = !grand; partager(); });
$('#separateur').addEventListener('pointerdown', (e) => { const s = e.currentTarget; s.setPointerCapture(e.pointerId); const r = $('#atelier').getBoundingClientRect(), suivre = (a) => { part = borne((r.bottom - a.clientY) / r.height, .22, .78); partager(); }; s.addEventListener('pointermove', suivre); s.addEventListener('pointerup', () => { s.removeEventListener('pointermove', suivre); memoire.ecrire('part', part); }, { once: true }); });
$('#separateur').addEventListener('dblclick', () => { part = .55; partager(); memoire.ecrire('part', part); });
$('#separateur').addEventListener('keydown', (e) => { const d = { ArrowUp: .04, ArrowDown: -.04 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); part = borne(part + d, .22, .78); partager(); memoire.ecrire('part', part); } });

/* ---------- aide en bas de la fenêtre ---------- */
const AIDES = {
  rack: 'Clic : allumer ou éteindre un pas · Glisser : en peindre plusieurs · Clic droit : effacer · Icône clavier : écrire une mélodie avec ce son',
  biblio: 'Clic : écouter · + : ajouter au channel rack · Flèches : passer d’un son à l’autre en les écoutant',
  crayon: { playlist: 'Clic : poser le motif choisi · Glisser un clip : le déplacer · Bords : l’allonger ou le raccourcir · Clic droit : supprimer · Maj + glisser : copier · Double-clic : ouvrir', piano: 'Clic : poser une note, tirer à droite pour l’allonger · Bords : changer la durée · Clic droit : supprimer · Maj + glisser : copier · Ctrl + glisser : sélectionner' },
  selection: 'Glisser dans le vide : sélectionner · Ctrl+C, Ctrl+V : copier, coller · Ctrl+D : dupliquer à la suite · Suppr : effacer', gomme: 'Clic ou glisser : effacer', couper: 'Clic : couper en deux à cet endroit',
};
function aide() { const z = zone === 'playlist' ? playlist : piano; const a = AIDES[zone] ?? AIDES[z?.outil ?? 'crayon']; $('#aide').textContent = t(typeof a === 'string' ? a : a[zone]); }
$$('[data-zone]').forEach((z) => { z.addEventListener('pointerdown', () => { zone = z.dataset.zone; aide(); }, true); z.addEventListener('pointerenter', () => { const avant = zone; zone = z.dataset.zone; aide(); zone = avant; }); });

/* ---------- raccourcis ---------- */
addEventListener('keydown', (e) => {
  if ($('dialog[open]') || e.target.matches('input:not([type=range]),textarea')) return;
  const c = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey, vue = zone === 'playlist' ? playlist : zone === 'piano' ? piano : null; let fait = true;
  if (e.key === ' ') lire();
  else if (ctrl && c === 'z') e.shiftKey ? refaire() : annuler(); else if (ctrl && c === 'y') refaire();
  else if (ctrl && c === 's') fichiers.enregistrer(e.shiftKey); else if (ctrl && c === 'o') fichiers.ouvrir(); else if (ctrl && c === 'n') fichiers.nouveau(); else if (ctrl && c === ',') ouvrirParametres();
  else if (e.key === 'F5') onglet(null); else if (e.key === 'F6') basculer('rack'); else if (e.key === 'F7') basculer('piano'); else if (e.key === 'F8') basculer('biblio'); else if (e.key === 'F11') window.pont?.pleinEcran();
  else if (!ctrl && c === 'l') mode(etat.mode === 'motif' ? 'morceau' : 'motif');
  else if (vue) {
    const cmd = ctrl ? { a: 'tout', c: 'copier', x: 'couper', v: 'coller', d: 'dupliquer', b: 'dupliquer', q: 'quantifier' }[c] : { delete: 'effacer', backspace: 'effacer', escape: 'rien' }[c], outil = !ctrl && { p: 'crayon', e: 'selection', d: 'gomme', c: 'couper' }[c], f = { ArrowUp: 1, ArrowDown: -1 }[e.key], g = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (cmd) vue.commande(cmd); else if (outil) vue.choisirOutil(outil); else if (e.target.matches('select,input')) fait = false; else if (f) vue.commande('monter', f * (e.shiftKey || ctrl ? 12 : 1)); else if (g) vue.commande('avancer', g); else fait = false;
  } else fait = false;
  if (fait) e.preventDefault();
});
addEventListener('wheel', (e) => { if (e.ctrlKey) e.preventDefault(); }, { passive: false }); // pas de zoom de la page entière

/* ---------- fichiers audio déposés ---------- */
let survols = 0; const depot = (v) => { $('#depot').hidden = !v; };
addEventListener('dragenter', (e) => { if (e.dataTransfer?.types.includes('Files')) { survols++; depot(true); } }); addEventListener('dragleave', () => { survols = Math.max(0, survols - 1); if (!survols) depot(false); });
addEventListener('dragover', (e) => e.preventDefault()); addEventListener('drop', async (e) => { e.preventDefault(); survols = 0; depot(false); if (e.dataTransfer?.files.length && await fichiers.importer([...e.dataTransfer.files])) actions.onglet('rack'); });

/* ---------- à chaque image ---------- */
let niveau = 0, affiche = '', chrono = '';
function image() {
  const tick = moteur.tick(), morceau = etat.mode === 'morceau', m = motifActif(); let local = tick, visible = true;
  if (morceau) { const c = etat.projet.clips.find((x) => x.motif === m.id && tick >= x.t && tick < x.t + x.d); visible = !!c && (moteur.enLecture || tick > 0); if (c) local = (tick - c.t + c.o) % longueur(m); }
  if (etat.onglet === 'rack') suivreRack(local, visible && (moteur.enLecture || local > 0)); else if (etat.onglet === 'piano') piano.suivre(local, visible); playlist.suivre(morceau ? tick : moteur.position.morceau, morceau);
  const ou = `${Math.floor(tick / MESURE) + 1}.${Math.floor(tick % MESURE / TEMPS) + 1}.${Math.floor(tick % TEMPS / PAS) + 1}`; if (ou !== affiche) $('#ou').textContent = affiche = ou;
  const s = tick / moteur.vitesse, t = `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; if (t !== chrono) $('#chrono').textContent = chrono = t;
  const n = moteur.niveau(), avant = niveau; niveau = Math.max(n, niveau * .9); if (niveau < .001) niveau = 0; if (niveau !== avant) { $('#niveau').style.transform = `scaleX(${Math.min(1, Math.sqrt(niveau))})`; }
  requestAnimationFrame(image);
}

/* ---------- paramètres ---------- */
quand('langue', () => { if (etat.onglet && etat.onglet !== 'biblio') $('#titre-bas').textContent = t(TITRES[etat.onglet]); transport(); reglages(); editeur(); aide(); fichiers.garderBientot(); });
onglet(null); transport(); reglages(); editeur();
await installerParametres(moteur, { langue: (l) => { choisirLangue(l); langueChangee(); }, debitChange: () => { moteur.synchroniser(); prechauffer(); transport(); } }).catch((e) => console.error(e));
await fichiers.reprendreSession(); prechauffer(); requestAnimationFrame(image);
document.body.dataset.pret = '1';
if (new URLSearchParams(location.search).has('essai')) window.essai = { onglet, etat, moteur, piano, playlist, Moteur, projetExemple, charger, valider, fichiers, motifActif };
