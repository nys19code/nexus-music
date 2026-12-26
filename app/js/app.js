// Assemble les panneaux, la barre de lecture et les raccourcis.
import { etat, echantillons, quand, signaler, valider, annuler, refaire, historique, motifActif, canalActif, enPas, changerMesures, longueur, ajouterMotif, borne, charger, changerTempo, projetVide, nommer, langueChangee, PAS, TEMPS, MESURE, MESURES_MAX } from './modele.js';
import { $, $$, icone, lier, menu, montrerBulle, renommer, fermerMenu } from './ui.js';
import { decibels } from './decibels.js';
import { enTemps } from './temps.js';
import { installerMetronome, suivreMetronome } from './metronome.js';
import { Moteur } from './moteur.js';
import { installerRack, suivreRack, choisirCanal, mesurer as mesurerRack } from './rack.js';
import { Piano } from './piano.js';
import { Playlist } from './playlist.js';
import { ouvert, ouvrir, toutFermer, basculer, installerPanneaux, placer, etatPanneaux } from './panneaux.js';
import { choisirSon, deposerPacks, installerBibliotheque, ouvrirBibliotheque, quitterBibliotheque } from './bibliotheque.js';
import { installerDepot, viserSon, demarquer } from './glisser.js';
import * as tirage from './tirage.js';
import { installerMixeur, ouvrirMixeur, quitterMixeur, suivreMixeur } from './mixeur.js';
import { deposerPlugins, installerPlugins, ouvrirPlugins } from './plugins.js';
import { deposerInstruments, installerInstruments, ouvrirInstrument, ouvrirListe, pageOuverte, pageFermee, decalerClavier } from './instruments.js';
import { installerJeu, frapper, jouer, lacher, recevoirMidi, jeu } from './jeu.js';
import { ajouterEffet, boutonsDe, commander, effetMort, etatEffets, installerEffets, lireReglages, ouvrirEffets, relancerEffets } from './effets.js';
import { basculerPrise, enregistre, installerEnregistrement, terminer } from './enregistrement.js';
import { automatiser, creerAutomation, installerAutomation, suivreAutomations, texteAuto } from './automation-vue.js';
import { calculer, ouvrirExport } from './export.js';
import { appliquerTheme } from './theme.js';
import { projetExemple } from './exemple.js';
import * as fichiers from './fichiers.js';
import * as maison from './maison.js';
import { installerParoles, ouvrirParoles, quitterParoles } from './paroles.js';
import { verifierAuDepart } from './maj.js';
import { t, nombre, installerLangue, choisirLangue } from './langue.js';
import { creerContexte, installerParametres, ouvrirParametres } from './parametres.js';
import { MAC, cmd, zoome, PANNEAU } from './systeme.js';

installerLangue(); appliquerTheme();
const moteur = new Moteur(creerContexte());
let zone = 'playlist';
const memoire = { lire: (c, d) => { try { return JSON.parse(localStorage.getItem(c)) ?? d; } catch { return d; } }, ecrire: (c, v) => localStorage.setItem(c, JSON.stringify(v)) };

/* ---------- affichage général ---------- */
/** Mesure tout de suite les surfaces de dessin après un changement de disposition, sans attendre l'image suivante. */
function mesurerVues() { piano.vue.redimensionner(); playlist.vue.redimensionner(); if (ouvert('rack')) mesurerRack(); }
function mode(nom) {
  if (etat.mode === nom) return; if (enregistre() && moteur.enLecture) terminer(); const lit = moteur.enLecture; if (lit) moteur.arreter(); etat.mode = nom; if (lit) moteur.lire(); transport();
}
/** Montre le motif ouvert là où ses notes se voient : en pas dans le channel rack, sinon dans le piano roll. */
function ouvrirMotif() {
  if (ouvert('rack') || ouvert('piano')) return; const m = motifActif(), c = etat.projet.canaux.find((x) => !enPas(m.notes[x.id])); if (c) choisirCanal(c); ouvrir(c ? 'piano' : 'rack');
}
const actions = { ouvrir, choisirSon, mode, ouvrirMotif, transport, ouvrirEffets, effetMort, ouvrirInstrument: (c) => ouvrirInstrument(c), poserAudio: (sons, ou) => playlist.poserAudio(sons, ou) };
installerBibliotheque(moteur, actions); fichiers.installerFichiers(() => moteur.ctx, terminer);
charger(projetVide()); installerRack(moteur, actions);
const piano = new Piano(moteur), playlist = new Playlist(moteur, actions);
installerParoles(); installerDepot(playlist); installerMixeur(moteur); installerPlugins(playlist); installerInstruments(moteur, actions); installerEnregistrement(moteur, playlist, actions); installerAutomation(moteur, playlist, actions); tirage.installerTirage({ playlist, moteur, fichiers, montrerRack: () => actions.ouvrir('rack') }); installerEffets(moteur, { garder: fichiers.garderBientot, automatiser, tirage }); quand('effets', () => playlist.pistes());

function transport() {
  const montrer = (b, joue, nom) => { b.innerHTML = icone(joue ? 'pause' : 'lecture', 'plein'); b.setAttribute('aria-label', t(joue ? 'Pause' : nom)); b.classList.toggle('joue', joue); };
  montrer($('#lecture'), moteur.enLecture && etat.mode === 'morceau', 'Lire le morceau'); for (const b of $$('[data-motif=lire]')) montrer(b, moteur.enLecture && etat.mode === 'motif', 'Lire le motif');
}
/** Le bouton du haut lit le morceau, celui du channel rack et du piano roll lit le motif. Appuyer sur l'autre passe de l'un à l'autre. */
function lire(quoi) { if (enregistre()) return void terminer(); if (moteur.enLecture && etat.mode === quoi) moteur.arreter(); else { if (moteur.enLecture) moteur.arreter(); etat.mode = quoi; moteur.lire(); } transport(); }
/** La barre d'espace met en pause ce qui joue ; sinon elle lit le motif si l'on travaille dessus, et le morceau partout ailleurs. */
const espace = () => lire(moteur.enLecture ? etat.mode : (zone === 'rack' || zone === 'piano') && ouvert(zone) ? 'motif' : 'morceau');
moteur.quandFini = transport;

/** Le volume général : celui de la main, ou celui de sa courbe pendant la lecture. */
function volume() { const e = $('#volume'), joue = lier(e, 'maitre', t('Volume')), v = joue === undefined ? etat.projet.maitre : joue * 1.25; e.value = v; e.style.setProperty('--p', v / 1.25); const dit = decibels(v, .8); e.setAttribute('aria-valuetext', dit); e.closest('.maitre').dataset.aide = t('{nom} : {valeur}', { nom: t('Volume général'), valeur: dit }); }
$('#volume').dessiner = volume;
function reglages() {
  const p = etat.projet; $('#nom-projet').textContent = p.nom; $('#modifie').hidden = !etat.modifie; document.title = `${p.nom} – Nexus Music`;
  if (document.activeElement !== $('#tempo')) $('#tempo').value = nombre(p.tempo);
  volume(); $('#swing').value = p.swing; $('#swing').style.setProperty('--p', p.swing); $('#boucle').setAttribute('aria-pressed', p.boucle.active);
  $('#annuler').disabled = !historique.peutAnnuler(); $('#refaire').disabled = !historique.peutRefaire();
}
function editeur() {
  const m = motifActif(), c = canalActif(); for (const e of $$('[data-motif=nombre]')) e.textContent = t(m.mesures > 1 ? '{n} mesures' : '1 mesure', { n: m.mesures }); for (const e of $$('[data-motif=moins]')) e.disabled = m.mesures <= 1; for (const e of $$('[data-motif=plus]')) e.disabled = m.mesures >= MESURES_MAX;
  for (const [e, x] of [...$$('[data-motif=choix]').map((e) => [e, m]), [$('#choix-canal'), c]]) { $('span', e).textContent = x?.nom ?? t('Aucun son'); $('i', e).style.setProperty('--c', x?.couleur ?? '#555'); }
}
quand('projet historique boucle', reglages); quand('projet motif motifs canal canaux mesures longueur', editeur);
quand('projet canaux', () => { moteur.synchroniser(); prechauffer(); }); quand('projet', () => { moteur.changerTempo(); moteur.pistesChangees(); }); quand('historique', fichiers.garderBientot); quand('aide', aide);

let chauffe = null;
function prechauffer() { chauffe = moteur.prechauffe(); const moi = chauffe, tour = (d) => { if (chauffe !== moi) return; do if (moi.next().done) return; while (d.timeRemaining() > 20); requestIdleCallback(tour, { timeout: 500 }); }; requestIdleCallback(tour, { timeout: 500 }); }

/* ---------- barre du haut ---------- */
$('#lecture').addEventListener('click', () => lire('morceau')); $$('[data-motif=lire]').forEach((b) => b.addEventListener('click', () => lire('motif')));
$('#stop').addEventListener('click', async () => { await terminer(); moteur.arreter(etat.mode === 'morceau' && etat.projet.boucle.active ? etat.projet.boucle.debut : 0); transport(); });
const defaire = () => { if (!enregistre()) annuler(); }, rejouer = () => { if (!enregistre()) refaire(); };
$('#annuler').addEventListener('click', defaire); $('#refaire').addEventListener('click', rejouer);
$('#boucle').addEventListener('click', () => { const b = etat.projet.boucle; b.active = !b.active; if (b.active) mode('morceau'); valider('boucle'); });
$('#volume').addEventListener('input', (e) => { const v = +e.target.value; etat.projet.maitre = Math.abs(v - .8) < .012 ? .8 : v; moteur.synchroniser(); volume(); const l = e.target.closest('.maitre'); montrerBulle(l, l.dataset.aide); }); $('#volume').addEventListener('change', (e) => { valider(); e.target.blur(); });
$('#volume').addEventListener('dblclick', () => { etat.projet.maitre = .8; moteur.synchroniser(); valider(); reglages(); });
$('#swing').addEventListener('input', (e) => { etat.projet.swing = +e.target.value; e.target.style.setProperty('--p', e.target.value); }); $('#swing').addEventListener('change', (e) => { valider(); e.target.blur(); });
{ // tempo : glisser, molette ou frappe
  const champ = $('#tempo'), mettre = (v, fin) => { if (Number.isFinite(v) && !enregistre()) changerTempo(borne(Math.round(v * 100) / 100, 40, 260)); moteur.changerTempo(); reglages(); playlist.etendre(); playlist.vue.invalider(); if (fin) valider(); }; let g = null, minuterie; installerMetronome(moteur, mettre);
  champ.addEventListener('pointerdown', (e) => { if (document.activeElement === champ) return; e.preventDefault(); champ.setPointerCapture(e.pointerId); g = { y: e.clientY, v: etat.projet.tempo, bouge: false }; });
  champ.addEventListener('pointermove', (e) => { if (!g) return; const d = g.y - e.clientY; if (Math.abs(d) > 3) g.bouge = true; if (g.bouge) mettre(Math.round(g.v + d / 3)); });
  champ.addEventListener('pointerup', () => { if (!g) return; const b = g.bouge; g = null; if (b) valider(); else { champ.focus(); champ.select(); } });
  champ.addEventListener('blur', () => { const v = parseFloat(champ.value.replace(',', '.')); setTimeout(() => mettre(v, true)); });
  champ.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') champ.blur(); if (e.key === 'Escape') { champ.value = etat.projet.tempo; champ.blur(); } });
  $('.tempo').addEventListener('wheel', (e) => { e.preventDefault(); mettre(Math.round(etat.projet.tempo) - Math.sign(e.deltaY)); clearTimeout(minuterie); minuterie = setTimeout(() => valider(), 500); }, { passive: false });
}
const exporter = async () => { await ouvrirExport(moteur, terminer); transport(); };
const exemple = async () => { if (await fichiers.nouveau(projetExemple())) { etat.modifie = false; mode('morceau'); reglages(); } };
$('#menu-projet').addEventListener('click', (e) => menu(e.currentTarget, [
  { nom: t('Accueil'), raccourci: 'Ctrl+H', faire: maison.ouvrir }, '-', { nom: t('Nouveau projet'), raccourci: 'Ctrl+N', faire: () => fichiers.nouveau() }, { nom: t('Ouvrir…'), raccourci: 'Ctrl+O', faire: fichiers.ouvrir }, '-',
  { nom: t('Enregistrer'), raccourci: 'Ctrl+S', faire: () => fichiers.enregistrer() }, { nom: t('Enregistrer sous…'), raccourci: t('Ctrl+Maj+S'), faire: () => fichiers.enregistrer(true) }, { nom: t('Exporter en audio…'), raccourci: 'Ctrl+E', faire: exporter },
  { nom: t('Renommer le projet'), faire: () => renommer($('#nom-projet'), etat.projet.nom, nommer) }, '-', { nom: t('Ouvrir l’exemple'), faire: exemple }, '-', { nom: t('Paramètres…'), raccourci: 'Ctrl+,', faire: ouvrirParametres },
]));

/* ---------- barre de l'éditeur ---------- */
$$('[data-motif=choix]').forEach((b) => b.addEventListener('click', (e) => menu(e.currentTarget, [...etat.projet.motifs.map((m) => ({ nom: m.nom, couleur: m.couleur, coche: m === motifActif(), faire: () => { etat.motif = m.id; signaler('motif'); } })), '-', { nom: t('Nouveau motif'), faire: () => { ajouterMotif(); valider('motifs', 'motif'); } }])));
$('#choix-canal').addEventListener('click', (e) => menu(e.currentTarget, [...etat.projet.canaux.map((c) => ({ nom: c.nom, couleur: c.couleur, coche: c === canalActif(), faire: () => choisirCanal(c) })), '-', { nom: t('Ajouter un son…'), faire: () => choisirSon() }]));
const allonger = (d) => { const m = motifActif(), n = m.mesures + d; if (n < 1) return; changerMesures(m, n); valider('mesures', 'playlist'); };
for (const [q, d] of [['moins', -1], ['plus', 1]]) $$(`[data-motif=${q}]`).forEach((b) => b.addEventListener('click', () => allonger(d)));

/* ---------- aide en bas de la fenêtre ---------- */
const AIDES = {
  rack: 'Clic : allumer ou éteindre un pas · Glisser : en peindre plusieurs · Clic droit : effacer · Icône clavier : écrire une mélodie avec ce son',
  biblio: 'Clic : écouter · Glisser dans le channel rack : ajouter ou remplacer un son · Glisser sur une piste : le poser dans la playlist',
  mixeur: 'Glisser un curseur : régler le volume · Double-clic : revenir à 0 dB · Clic sur les décibels : taper une valeur · Clic droit : créer une automation · M : couper · S : écouter seul', plugins: 'Glisser un plugin sur une piste ou sur une colonne du mixage : l’ajouter · Clic sur ses effets : les ouvrir, les couper ou les retirer · Clic droit sur un bouton du plugin : créer une automation',
  instruments: 'Clic : écouter · + ou double-clic : ouvrir l’instrument · Glisser dans le channel rack : ajouter ou remplacer un son', instrument: 'Souris, lettres du clavier ou clavier MIDI : jouer · Flèches gauche et droite : changer d’octave · Glisser un bouton : le régler · Clic droit : créer une automation',
  paroles: 'Choisis des mots puis une couleur pour les surligner · Ou une couleur puis clique sur les mots · Échap : ranger la couleur · Ctrl+Z : annuler',
  crayon: { playlist: 'Clic : poser le motif choisi · Glisser un clip : le déplacer · Bords : l’allonger ou le raccourcir · Clic droit : toutes les actions · Maj + glisser : copier · Ctrl + molette : zoomer', piano: 'H : rendre plus humain · Clic : poser une note, tirer à droite pour l’allonger · Bords : changer la durée · Clic droit : supprimer · Maj + glisser : copier · Ctrl + glisser : sélectionner' },
  selection: 'Glisser dans le vide : sélectionner · Ctrl+C, Ctrl+V : copier, coller · Ctrl+D : dupliquer à la suite · Suppr : effacer', gomme: 'Clic ou glisser : effacer', couper: 'Clic : couper en deux à cet endroit',
};
function aide() { const z = zone === 'playlist' ? playlist : piano; const a = AIDES[zone] ?? AIDES[z?.outil ?? 'crayon']; $('#aide').textContent = t(typeof a === 'string' ? a : a[zone]); }
/** Le panneau où l'on travaille reçoit les raccourcis ; sur la page d'un instrument, les lettres jouent des notes. */
function activer(nom) { zone = nom; document.documentElement.classList.toggle('au-clavier', nom === 'instrument' && ouvert('instrument')); aide(); }
$$('[data-zone]').forEach((z) => { z.addEventListener('pointerdown', () => { activer(z.dataset.zone); }, true); z.addEventListener('pointerenter', () => { const avant = zone; zone = z.dataset.zone; aide(); zone = avant; }); });

/* ---------- raccourcis ---------- */
addEventListener('keydown', (e) => {
  if (maison.visible() || $('dialog[open]') || e.target.matches('input:not([type=range])')) return;
  if (e.target.matches('textarea') && !/^F\d+$/.test(e.key) && !(cmd(e) && (/^[sonhe,]$/.test(e.key.toLowerCase()) || (MAC && PANNEAU[e.code])))) return; // dans les paroles, seuls les raccourcis de l'application passent
  if (zone === 'instrument' && ouvert('instrument')) { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (frapper(e)) return e.preventDefault(); if (d && !e.target.matches('input,select,.rotatif')) { e.preventDefault(); return decalerClavier(d); } }
  const c = e.key.toLowerCase(), ctrl = cmd(e), vue = zone === 'playlist' ? playlist : zone === 'piano' ? piano : null; let fait = true;
  if (MAC && ctrl && (/^[hmqw]$/.test(c) ? !e.shiftKey : e.ctrlKey)) return; // ⌘H, ⌘M, ⌘Q, ⌘W et ⌃⌘F sont au Mac
  if (e.key === ' ') espace();
  else if (ctrl && c === 'z') e.shiftKey ? rejouer() : defaire(); else if (ctrl && c === 'y') rejouer();
  else if (ctrl && c === 's') fichiers.enregistrer(e.shiftKey); else if (ctrl && c === 'o') fichiers.ouvrir(); else if (ctrl && c === 'n') fichiers.nouveau(); else if (ctrl && c === 'h') maison.ouvrir(); else if (MAC && ctrl && PANNEAU[e.code]) basculer(PANNEAU[e.code]); else if (ctrl && c === ',') ouvrirParametres(); else if (ctrl && c === 'e') exporter();
  else if (e.key === 'F4') basculer('paroles'); else if (e.key === 'F5') toutFermer(); else if (e.key === 'F6') basculer('rack'); else if (e.key === 'F7') basculer('piano'); else if (e.key === 'F8') basculer('biblio'); else if (e.key === 'F9') basculer('mixeur'); else if (e.key === 'F10') basculer('plugins'); else if (e.key === 'F12') basculer('instruments'); else if (e.key === 'F11') window.pont?.pleinEcran();
  else if (!ctrl && c === 'h' && vue === piano && !e.target.matches('select')) { if (!e.repeat && !enregistre()) piano.commande('humaniser'); }
  else if (!ctrl && c === 'r' && !e.repeat) basculerPrise();
  else if (vue) {
    if (!ctrl && c === '0') { vue.toutVoir(); return e.preventDefault(); } const cmd = ctrl ? { a: 'tout', c: 'copier', x: 'couper', v: 'coller', d: 'dupliquer', b: 'dupliquer', [MAC ? 'u' : 'q']: 'quantifier' }[c] : { delete: 'effacer', backspace: 'effacer', escape: 'rien' }[c], outil = !ctrl && { p: 'crayon', e: 'selection', d: 'gomme', c: 'couper' }[c], f = { ArrowUp: 1, ArrowDown: -1 }[e.key], g = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (cmd) vue.commande(cmd); else if (outil) vue.choisirOutil(outil); else if (e.target.matches('select,input')) fait = false; else if (f) vue.commande('monter', f * (e.shiftKey || ctrl ? 12 : 1)); else if (g) vue.commande('avancer', g); else fait = false;
  } else fait = false;
  if (fait) e.preventDefault();
});
addEventListener('wheel', (e) => { if (zoome(e)) e.preventDefault(); }, { passive: false }); // pas de zoom de la page entière

/* ---------- fichiers déposés depuis Windows ---------- */
{ // sur une piste : posés dans la playlist ; dans le channel rack : ajoutés, ou à la place d'un son ; un dossier ou une archive : un drum kit, ou un plugin dans le panneau Plugins
  let survols = 0, cible = null; const chez = (e, quoi) => !!document.elementFromPoint(e.clientX, e.clientY)?.closest(`#panneau-${quoi}, [data-onglet=${quoi}]`), etiquette = $('#depot'), cacher = () => { survols = 0; etiquette.hidden = true; demarquer(); };
  addEventListener('dragenter', (e) => { if (e.dataTransfer?.types.includes('Files')) { survols++; etiquette.hidden = false; } }); addEventListener('dragleave', () => { survols = Math.max(0, survols - 1); if (!survols) cacher(); });
  addEventListener('dragover', (e) => {
    e.preventDefault(); if (!e.dataTransfer?.types.includes('Files')) return; const n = Math.max(1, e.dataTransfer.items.length), nom = t(n > 1 ? 'Fichiers audio' : 'Fichier audio'); const plugin = chez(e, 'plugins'), instrument = chez(e, 'instruments'); cible = plugin || instrument ? (demarquer(), null) : viserSon(e.clientX, e.clientY, { noms: Array.from({ length: n }, () => nom), couleur: '#559FC2', duree: MESURE });
    $('span', etiquette).textContent = plugin ? t('Plugin') : instrument ? t('Instrument') : nom; $('small', etiquette).textContent = plugin ? t('Importer ce plugin') : instrument ? t('Importer cet instrument') : cible?.texte ?? t('Ajouter au channel rack'); etiquette.style.transform = `translate(${Math.min(e.clientX + 16, innerWidth - etiquette.offsetWidth - 8)}px, ${Math.min(e.clientY + 14, innerHeight - etiquette.offsetHeight - 8)}px)`;
  });
  addEventListener('drop', async (e) => {
    e.preventDefault(); const ici = cible, plugin = chez(e, 'plugins'), instrument = chez(e, 'instruments'); cible = null; cacher(); const tous = [...e.dataTransfer?.items ?? []].filter((x) => x.kind === 'file').map((x) => ({ fichier: x.getAsFile(), dossier: !!x.webkitGetAsEntry?.()?.isDirectory })), greffons = tous.filter((x) => plugin || /\.(vst3|dll|exe|msi)$/i.test(x.fichier.name)).map((x) => x.fichier), decrits = tous.filter((x) => !greffons.includes(x.fichier) && (instrument || /\.(sfz|json)$/i.test(x.fichier.name))).map((x) => x.fichier), packs = tous.filter((x) => !greffons.includes(x.fichier) && !decrits.includes(x.fichier) && (x.dossier || /\.(zip|rar|7z)$/i.test(x.fichier.name))).map((x) => x.fichier), sons = tous.map((x) => x.fichier).filter((f) => !packs.includes(f) && !greffons.includes(f) && !decrits.includes(f)); if (greffons.length) await deposerPlugins(greffons); if (decrits.length) await deposerInstruments(decrits);
    if (sons.length) { if (ici?.genre === 'piste') { const l = await fichiers.lireAudio(sons); if (l.length) playlist.poserAudio(l, ici); } else if (await fichiers.importer(sons, ici?.canal ?? null)) actions.ouvrir('rack'); } if (packs.length) await deposerPacks(packs);
  });
}

/* ---------- à chaque image ---------- */
let niveau = 0, affiche = '', chrono = '';
function image() {
  const tick = moteur.tick(), morceau = etat.mode === 'morceau', m = motifActif(); let local = tick, visible = true;
  if (morceau) { const c = etat.projet.clips.find((x) => x.motif === m.id && tick >= x.t && tick < x.t + x.d); visible = !!c && (moteur.enLecture || tick > 0); if (c) local = (tick - c.t + c.o) % longueur(m); }
  if (ouvert('rack')) suivreRack(local, visible && (moteur.enLecture || local > 0)); if (ouvert('piano')) piano.suivre(local, visible); playlist.suivre(morceau ? tick : moteur.position.morceau, morceau);
  const ou = `${Math.floor(tick / MESURE) + 1}.${Math.floor(tick % MESURE / TEMPS) + 1}.${Math.floor(tick % TEMPS / PAS) + 1}`; if (ou !== affiche) $('#ou').textContent = affiche = ou;
  const t = enTemps(tick / moteur.vitesse); suivreMetronome(tick); if (t !== chrono) $('#chrono').textContent = chrono = t;
  const n = moteur.niveau(), avant = niveau; suivreAutomations(); if (ouvert('mixeur')) suivreMixeur(); niveau = Math.max(n, niveau * .9); if (niveau < .001) niveau = 0; if (niveau !== avant) { $('#niveau').style.transform = `scaleX(${Math.min(1, Math.sqrt(niveau))})`; }
  requestAnimationFrame(image);
}

/* ---------- paramètres ---------- */
quand('langue', () => { maison.traduireMaison(); transport(); reglages(); editeur(); aide(); fichiers.garderBientot(); });
const A_L_OUVERTURE = { biblio: [ouvrirBibliotheque, quitterBibliotheque], mixeur: [ouvrirMixeur, quitterMixeur], plugins: [ouvrirPlugins], instruments: [ouvrirListe, quitterBibliotheque], instrument: [pageOuverte, pageFermee], paroles: [ouvrirParoles, quitterParoles] };
installerPanneaux({
  ouvre: (nom) => { activer(nom); A_L_OUVERTURE[nom]?.[0](); },
  ferme: (nom) => { if (zone === nom) activer('playlist'); A_L_OUVERTURE[nom]?.[1]?.(); },
  change: mesurerVues,
});
maison.installerMaison({ quitter: async () => { await terminer(); if (moteur.enLecture) moteur.arreter(); transport(); }, entrer: () => { mode(etat.projet.clips.length ? 'morceau' : 'motif'); playlist.vue.invalider(); }, exemple: async () => { if (!(await fichiers.nouveau(projetExemple()))) return false; etat.modifie = false; reglages(); return true; } });
transport(); reglages(); editeur(); aide();
const demande = new URLSearchParams(location.search); if (demande.has('essai') && !demande.has('accueil')) maison.fermer(true);
await installerParametres(moteur, { langue: (l) => { choisirLangue(l); langueChangee(); }, avantDebit: terminer, debitChange: () => { relancerEffets(); moteur.synchroniser(); prechauffer(); transport(); } }).catch((e) => console.error(e));
installerJeu(moteur); const reprise = fichiers.reprendreSession(); if (!demande.has('essai') || demande.has('accueil')) await maison.commencer(reprise).catch((e) => { console.error(e); maison.fermer(true); }); window.ouverture.prete(); await reprise; moteur.synchroniser(); prechauffer(); requestAnimationFrame(image);
document.body.dataset.pret = '1'; window.ouverture.finie.then(() => verifierAuDepart(maison.visible)).catch((e) => console.info(e)); // la mise à jour se propose après l'animation
if (demande.has('essai')) window.essai = { mode, lire, maison, boutonsDe, commander, automatiser, creerAutomation, texteAuto, calculer, echantillons, jeu, jouer, lacher, recevoirMidi, ajouterEffet, etatEffets, lireReglages, ouvrirInstrument, basculerPrise, enregistre, appliquerTheme, ouvrir, ouvert, toutFermer, placer, etatPanneaux, etat, moteur, piano, playlist, Moteur, projetExemple, charger, valider, fichiers, motifActif };
