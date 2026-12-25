// Enregistrer : la musique démarre trois secondes avant le curseur, et la prise se pose dans la playlist à l'endroit exact où elle a été jouée.
import { etat, quand, valider, signaler, nouvellePiste, nouveauMotif, nouveauClipAudio, degager, identifiant, vitesse, arrondi, motifParId, MESURE, MESURES_MAX } from './modele.js';
import { preferences, garderPreferences } from './preferences.js';
import { $, avis, menu, souris } from './ui.js';
import { t, numero } from './langue.js';
import { ouvrirMicro } from './parametres.js';
import { poserPrise } from './fichiers.js';
import { prise as branche, jeu } from './jeu.js';

export const RECUL = 3; // secondes
const nomLibre = (nom) => !!numero(nom, 'Piste {n}');
let moteur, playlist, actions, e = null, modules = new WeakSet();
export const enregistre = () => !!e;
/** Ce que l'on prend : le micro, les notes jouées, ou les deux. Sans choix : les notes si la page d'un instrument est ouverte, sinon le micro. */
export const sorte = () => (preferences.prise !== 'auto' ? preferences.prise : jeu.canal ? 'notes' : 'micro');

/** La piste qui recevra la prise : celle qu'on a choisie, sinon la première qui est libre. */
function pisteLibre() { const p = etat.projet; let x = p.pistes.find((y) => y.id === playlist.pisteChoisie) ?? p.pistes.find((y) => !y.muet && nomLibre(y.nom) && !p.clips.some((c) => c.piste === y.id)); if (!x) p.pistes.push(x = nouvellePiste(p.pistes.length + 1)); return x; }

export async function commencer(quoi = sorte()) {
  if (e) return; const ctx = moteur.ctx, micro = quoi !== 'notes', x = e = { micro, notes: [], blocs: [], quoi }; afficher();
  try {
    if (micro) { x.flux = await ouvrirMicro({ mono: true }); if (!modules.has(ctx)) { await ctx.audioWorklet.addModule('js/fils/capture.js'); modules.add(ctx); } }
  } catch (err) { console.info(err); e = null; x.flux?.getTracks().forEach((y) => y.stop()); afficher(); avis(t(err.name === 'NotAllowedError' ? 'Windows bloque l’accès au micro. Autorise-le dans Paramètres > Confidentialité et sécurité > Microphone.' : 'Cette entrée ne répond pas. Vérifie qu’elle est bien branchée.')); return; }
  if (e !== x) { x.flux?.getTracks().forEach((y) => y.stop()); return; } // annulé pendant l'ouverture du micro
  if (moteur.enLecture) moteur.arreter(); actions.mode('morceau'); moteur.reveiller(); const v = vitesse(); x.t0 = arrondi(moteur.position.morceau); x.ctx = ctx; x.vitesse = v;
  const depart = Math.max(0, x.t0 - RECUL * v), attente = RECUL - (x.t0 - depart) / v; // au tout début du morceau, on compte dans le silence
  if (micro) {
    x.source = ctx.createMediaStreamSource(x.flux); x.noeud = new AudioWorkletNode(ctx, 'capture', { numberOfInputs: 1, numberOfOutputs: 0 }); x.noeud.port.onmessage = ({ data }) => recevoir(x, data); x.source.connect(x.noeud);
    const piste = pisteLibre(); x.piste = piste.id; const n = etat.projet.clips.filter((c) => numero(c.nom ?? '', 'Prise {n}')).length + 1; x.nom = t('Prise {n}', { n });
    x.latence = x.flux.getAudioTracks()[0].getSettings().latency ?? .01; x.flux.getAudioTracks()[0].addEventListener('ended', () => { if (e === x) terminer(); });
  } else { x.piste = pisteLibre().id; x.nom = etat.projet.canaux.find((c) => c.id === jeu.canal)?.nom ?? t('Notes'); }
  signaler('pistes'); moteur.enregistre = true; moteur.position.morceau = depart; moteur.lire({ attente }); x.debut = moteur.instant(x.t0);
  if (moteur.metronome || preferences.metro.decompte) moteur.battre(x.t0 - RECUL * v, moteur.metronome ? depart : x.t0, (y) => moteur.instant(y) + moteur.compensation); // le décompte, même quand la musique n'a pas encore commencé
  branche.debut = (canal, k, force) => { const note = { canal: canal.id, k, v: force, t: moteur.tick(), d: null }; x.notes.push(note); return note; }; branche.fin = (note) => { if (note) note.d ??= Math.max(1, moteur.tick() - note.t); };
  playlist.prise = { piste: x.piste, t0: x.t0, niveaux: [], parTick: 1 / 6, nom: x.nom }; const y = playlist.y(etat.projet.pistes.findIndex((p) => p.id === x.piste)); if (y < 40 || y > playlist.vue.h - 60) playlist.vue.zone.scrollTop += y - 60;
  actions.transport(); compter(x);
}
/** Le micro arrive par petits blocs, chacun avec l'heure exacte de son premier échantillon. */
function recevoir(x, b) {
  if (e !== x) return; x.blocs.push(b); const sr = x.ctx.sampleRate, t = (b.n / sr - x.debut - moteur.retard - x.latence) * x.vitesse, i = Math.floor(t * playlist.prise.parTick); if (i < 0) return;
  let m = 0; for (const v of b.g) if (Math.abs(v) > m) m = Math.abs(v); const l = playlist.prise.niveaux; while (l.length < i) l.push(l.at(-1) ?? 0); l[i] = Math.min(1, Math.max(l[i] ?? 0, m)); playlist.vue.invalider();
}
/** Le décompte, au milieu de la playlist, tant que le curseur n'est pas atteint. */
function compter(x) {
  if (e !== x) { $('#decompte').hidden = true; return; } const reste = (x.t0 - moteur.tick()) / x.vitesse, avant = Math.max(reste, x.debut - x.ctx.currentTime + moteur.retard); $('#decompte').hidden = avant <= .02; if (avant > .02) { $('#decompte b').textContent = Math.min(RECUL, Math.ceil(avant)); requestAnimationFrame(() => compter(x)); } else suivre(x);
}
function suivre(x) { if (e !== x) return; playlist.etendre(); playlist.vue.invalider(); setTimeout(() => suivre(x), 60); }

/** Arrête la prise et la pose dans la playlist. */
export async function terminer() {
  const x = e; if (!x) return; e = null; if (!x.debut) { afficher(); return; } // le micro n'était pas encore ouvert
  const retard = moteur.retard, fin = Math.max(moteur.tick(), x.t0), tenue = x.ctx.currentTime; for (const n of x.notes) n.d ??= Math.max(1, fin - n.t); branche.debut = branche.fin = null;
  moteur.enregistre = false; moteur.arreter(x.t0); playlist.prise = null; $('#decompte').hidden = true; actions.transport(); afficher(); let pose = false;
  if (x.micro) {
    await new Promise((r) => setTimeout(r, (x.latence + .06) * 1000)); // les derniers échantillons du micro sont encore en route
    x.noeud.port.postMessage(0); x.source.disconnect(); x.flux.getTracks().forEach((y) => y.stop()); const sr = x.ctx.sampleRate, premier = x.blocs[0]?.n ?? 0, o = x.debut + retard + x.latence - premier / sr, s = tenue - x.debut - retard;
    if (x.blocs.length && s > .15) { try { pose = await poserMicro(x, Math.max(0, o), s, sr); } catch (err) { console.error(err); avis(t('La prise n’a pas pu être gardée.')); } }
  }
  if (x.notes.length) pose = poserNotes(x, x.micro) || pose; playlist.vue.invalider();
  if (!pose) { signaler('pistes'); avis(t(x.micro ? 'Arrêté avant le début : rien n’a été enregistré.' : 'Aucune note jouée : rien n’a été enregistré.')); }
}
async function poserMicro(x, o, s, sr) {
  const dernier = x.blocs.at(-1), n = dernier.n + dernier.g.length - x.blocs[0].n, g = new Float32Array(n), d = x.blocs.some((b) => b.d) ? new Float32Array(n) : null; for (const b of x.blocs) { g.set(b.g, b.n - x.blocs[0].n); d?.set(b.d ?? b.g, b.n - x.blocs[0].n); }
  const fort = (l) => { let m = 0; for (const v of l) if (Math.abs(v) > m) m = Math.abs(v); return m; }, pg = fort(g), pd = d ? fort(d) : 0, voies = !d ? [g] : pg < pd * .02 ? [d] : pd < pg * .02 ? [g] : [g, d]; // un micro branché sur une seule voie donne un son au milieu
  const cle = await poserPrise(voies, sr, x.nom), piste = etat.projet.pistes.find((p) => p.id === x.piste) ?? pisteLibre(), duree = Math.min(s, n / sr - o); if (duree < .1) return false;
  const clip = nouveauClipAudio(cle, x.nom, piste.id, x.t0, duree, { o, couleur: '#D9736A' }); degager(piste.id, clip.t, clip.t + clip.d); if (nomLibre(piste.nom)) piste.nom = t('Voix'); etat.projet.clips.push(clip); playlist.choix = new Set([clip]); valider('pistes', 'playlist'); playlist.etendre();
  if (fort(voies[0]) < .002) avis(t('Prise posée, mais le micro n’a presque rien entendu. Vérifie l’entrée son dans les Paramètres.')); else avis(t('Prise posée dans « {nom} »', { nom: piste.nom })); return true;
}
/** Les notes jouées deviennent un motif, posé sur la mesure où elles commencent. */
function poserNotes(x, aussiMicro) {
  const pj = etat.projet, cal = preferences.calage, connus = new Set(pj.canaux.map((c) => c.id)), l = x.notes.filter((n) => connus.has(n.canal) && n.t + n.d > x.t0 && n.t > x.t0 - 24).map((n) => { const t0 = Math.max(x.t0, n.t); return { ...n, t: cal ? Math.round(t0 / cal) * cal : t0 }; }); if (!l.length) return false;
  let piste = pj.pistes.find((p) => p.id === x.piste); if (aussiMicro || !piste) { const avant = playlist.pisteChoisie; playlist.pisteChoisie = null; piste = pisteLibre(); playlist.pisteChoisie = avant; } const canaux = [...new Set(l.map((n) => n.canal))], c0 = pj.canaux.find((c) => c.id === canaux[0]), neufs = [];
  const base0 = Math.floor(Math.min(...l.map((n) => n.t)) / MESURE) * MESURE, dernier = Math.max(...l.map((n) => n.t));
  for (let base = base0; base <= dernier; base += MESURES_MAX * MESURE) { // un motif fait 64 mesures au plus
    const ici = l.filter((n) => n.t >= base && n.t < base + MESURES_MAX * MESURE); if (!ici.length) continue; let nom = c0.nom, i = 2; while (pj.motifs.some((m) => m.nom === nom)) nom = `${c0.nom} ${i++}`;
    const mesures = Math.min(MESURES_MAX, Math.max(1, Math.ceil((Math.max(...ici.map((n) => n.t + Math.min(n.d, 48))) - base) / MESURE))), m = nouveauMotif(nom, c0.couleur, mesures); for (const n of ici) (m.notes[n.canal] ??= []).push({ t: arrondi(n.t - base), d: Math.max(1, arrondi(n.d)), k: n.k, v: n.v });
    pj.motifs.push(m); const clip = { id: identifiant(), motif: m.id, piste: piste.id, t: base, d: mesures * MESURE, o: 0 }; pj.clips.push(clip); neufs.push(clip);
  }
  if (nomLibre(piste.nom)) piste.nom = c0.nom; etat.motif = neufs[0].motif; etat.canal = c0.id; playlist.choix = new Set(neufs); valider('pistes', 'motifs', 'motif', 'canal', 'playlist'); playlist.etendre(); avis(t('« {nom} » posé dans la playlist', { nom: motifParId(neufs[0].motif).nom })); return true;
}

function afficher() {
  document.documentElement.classList.toggle('enregistre', !!e); for (const b of [$('#enregistrer'), $('#enregistrer-notes')]) { b.setAttribute('aria-pressed', !!e); } const s = sorte(); $('#enregistrer').dataset.aide = t(e ? 'Arrêter et poser la prise dans la playlist (R)' : { micro: 'Enregistrer le micro à partir du curseur (R). Clic droit : choisir quoi enregistrer', notes: 'Enregistrer ce que tu joues à partir du curseur (R). Clic droit : choisir quoi enregistrer', tout: 'Enregistrer le micro et les notes à partir du curseur (R). Clic droit : choisir quoi enregistrer' }[s]);
}
export const basculerPrise = (quoi) => (e ? terminer() : commencer(quoi));
export function installerEnregistrement(m, p, a) {
  moteur = m; playlist = p; actions = a; $('#enregistrer').addEventListener('click', () => basculerPrise()); $('#enregistrer-notes').addEventListener('click', () => basculerPrise('notes'));
  $('#enregistrer').addEventListener('contextmenu', (ev) => { ev.preventDefault(); if (e) return; menu(souris(ev), [['auto', 'Automatique'], ['micro', 'Le micro'], ['notes', 'Les notes jouées'], ['tout', 'Le micro et les notes']].map(([v, nom]) => ({ nom: t(nom), coche: preferences.prise === v, faire: () => { preferences.prise = v; garderPreferences(); afficher(); } }))); });
  quand('langue', afficher); afficher();
}
export const actualiserPrise = () => afficher();
