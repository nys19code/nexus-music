// Jouer en direct : le clavier de la page d'un instrument, celui de l'ordinateur et les claviers MIDI. Tout passe par ici.
import { etat, canalActif, signaler, borne, TOUCHE_MIN, TOUCHE_MAX } from './modele.js';
import { preferences, garderPreferences } from './preferences.js';
import { avis } from './ui.js';
import { t } from './langue.js';

let moteur, midi = null, pedale = false; const tenues = new Map(), soutenues = new Set(), occupes = new Set();
/** L'enregistrement s'y branche : debut(canal, touche, force) renvoie de quoi finir la note. */
export const prise = { debut: null, fin: null };
/** L'instrument que l'on joue : celui dont la page est ouverte, sinon le son choisi. */
export const jeu = { canal: null };
export const canalJoue = () => etat.projet.canaux.find((c) => c.id === jeu.canal) ?? canalActif();
export const touchesTenues = () => new Set([...tenues.values()].map((x) => x.k));

export function jouer(source, k, v = .8) {
  const canal = canalJoue(); k = borne(k, TOUCHE_MIN, TOUCHE_MAX); if (!canal) return; const cle = `${source}/${k}`; if (tenues.has(cle)) lacher(source, k, true); soutenues.delete(cle);
  tenues.set(cle, { k, canal: canal.id, voix: moteur.apercu(canal, k, v, 45), note: prise.debut?.(canal, k, v) }); signaler('touches');
}
export function lacher(source, k, force = false) {
  const cle = `${source}/${k}`, x = tenues.get(cle); if (!x) return; if (pedale && !force && source.startsWith('midi')) { soutenues.add(cle); return; }
  tenues.delete(cle); soutenues.delete(cle); moteur.relacher(x.voix); prise.fin?.(x.note); signaler('touches');
}
export function toutLacher(source = '') { for (const cle of [...tenues.keys()]) if (cle.startsWith(source)) { const i = cle.lastIndexOf('/'); lacher(cle.slice(0, i), +cle.slice(i + 1), true); } }

/* ---------- clavier de l'ordinateur : deux rangées de touches comme sur un piano, à leur place physique ---------- */
const PHYSIQUE = ['KeyZ', 'KeyS', 'KeyX', 'KeyD', 'KeyC', 'KeyV', 'KeyG', 'KeyB', 'KeyH', 'KeyN', 'KeyJ', 'KeyM', 'KeyQ', 'Digit2', 'KeyW', 'Digit3', 'KeyE', 'KeyR', 'Digit5', 'KeyT', 'Digit6', 'KeyY', 'Digit7', 'KeyU', 'KeyI', 'Digit9', 'KeyO', 'Digit0', 'KeyP'];
export const ordinateur = { base: 48 }; // la première touche : do du bas
let noms = new Map(PHYSIQUE.map((c) => [c, c.at(-1)]));
navigator.keyboard?.getLayoutMap?.().then((m) => { noms = new Map(PHYSIQUE.map((c) => [c, (/^\d$/.test(c.at(-1)) ? c.at(-1) : m.get(c) ?? c.at(-1)).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()])); signaler('touches'); }).catch(() => {});
/** La lettre à écrire sur une touche du piano. */
export const lettre = (k) => noms.get(PHYSIQUE[k - ordinateur.base]) ?? '';
/** Vrai si la touche du clavier joue une note. */
export function frapper(e) { const i = PHYSIQUE.indexOf(e.code); if (i < 0 || e.ctrlKey || e.metaKey || e.altKey) return false; if (!e.repeat) { const k = ordinateur.base + i; frappees.set(e.code, k); jouer('ordi', k, .78); } return true; }
const frappees = new Map();
addEventListener('keyup', (e) => { const k = frappees.get(e.code); if (k != null) { frappees.delete(e.code); lacher('ordi', k); } }, true);
addEventListener('blur', () => { frappees.clear(); toutLacher(); });

/* ---------- claviers MIDI ---------- */
export const claviers = () => (midi ? [...midi.inputs.values()].filter((x) => x.state === 'connected') : []);
export function recevoirMidi(source, [etatMidi, a = 0, b = 0]) {
  const ordre = etatMidi & 0xf0; if (ordre === 0x90 && b) jouer(source, a, Math.max(.05, b / 127)); else if (ordre === 0x80 || ordre === 0x90) lacher(source, a);
  else if (ordre === 0xb0 && a === 64) { pedale = b >= 64; if (!pedale) for (const cle of [...soutenues]) { const i = cle.lastIndexOf('/'); lacher(cle.slice(0, i), +cle.slice(i + 1), true); } } else if (ordre === 0xb0 && (a === 120 || a === 123)) toutLacher(source);
}
export function brancherMidi() {
  const vus = claviers(), choisi = preferences.midi && (vus.find((x) => x.id === preferences.midi.id) ?? vus.find((x) => x.name === preferences.midi.nom));
  for (const x of vus) { const source = `midi-${x.id}`, ecoute = !preferences.midi || x === choisi; x.onmidimessage = ecoute ? (e) => recevoirMidi(source, e.data) : null; if (!ecoute) toutLacher(source); else if (x.connection !== 'open') x.open().then(() => occupes.delete(x.id)).catch(() => { if (!occupes.has(x.id)) { occupes.add(x.id); avis(t('« {nom} » est déjà utilisé par une autre application.', { nom: x.name })); } }); }
}
export function choisirMidi(x) { preferences.midi = x ? { id: x.id, nom: x.name } : null; garderPreferences(); brancherMidi(); }

export async function installerJeu(m) {
  moteur = m; let connus = new Set();
  try { midi = await navigator.requestMIDIAccess(); } catch (e) { console.info(e); return; }
  const changer = () => { const l = claviers(), nouveaux = l.filter((x) => !connus.has(x.id)); for (const id of connus) if (!l.some((x) => x.id === id)) toutLacher(`midi-${id}`); connus = new Set(l.map((x) => x.id)); brancherMidi(); if (nouveaux.length) avis(t('Clavier MIDI prêt : {nom}', { nom: nouveaux.map((x) => x.name).join(', ') })); signaler('midi'); };
  midi.onstatechange = changer; changer();
}
