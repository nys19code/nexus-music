// La fenêtre du métronome : marche ou arrêt, tempo, son, volume, rythme, et le décompte avant d'enregistrer.
import { etat, borne, MESURE, TEMPS } from './modele.js';
import { preferences, garderPreferences } from './preferences.js';
import { CLICS } from './clics.js';
import { $, creer, curseur, fiche, icone } from './ui.js';
import { decibels } from './decibels.js';
import { t, nombre } from './langue.js';

let moteur, changer, boite = null, seul = null, frappes = [], allume = -1;
const NOMS = { bip: 'Bip', bois: 'Bois (métronome)', sec: 'Clic', cloche: 'Cloche' }, RYTHMES = [[1, 'Noires'], [2, 'Croches'], [3, 'Triolets'], [4, 'Doubles']];
function appliquer() { const m = preferences.metro; moteur.metronome = m.actif; moteur.metro = m; $('#metronome').setAttribute('aria-pressed', m.actif); }
function regler(champ, v) { preferences.metro[champ] = v; garderPreferences(); appliquer(); }
export function basculerMetronome() { regler('actif', !preferences.metro.actif); const s = boite?.isConnected && $('[data-metro=actif]', boite); if (s) s.setAttribute('aria-checked', preferences.metro.actif); }

/** Le métronome tout seul, sans musique : pour choisir le son ou répéter. */
function arreterSeul() { if (!seul) return; clearInterval(seul.horloge); moteur.taireClics(); seul = null; montrerEssai(); }
function lancerSeul() {
  if (moteur.enLecture) return; moteur.reveiller(); seul = { ancre: { temps: moteur.ctx.currentTime + .08, tick: 0, vitesse: moteur.vitesse }, tete: 0 };
  seul.horloge = setInterval(() => {
    if (moteur.enLecture || !boite?.isConnected) return arreterSeul(); const a = seul.ancre, ici = moteur.ctx.currentTime; if (a.vitesse !== moteur.vitesse) { const tick = a.tick + Math.max(0, ici + .14 - a.temps) * a.vitesse; if (tick >= seul.tete) seul.ancre = { temps: ici + .14, tick, vitesse: moteur.vitesse }; }
    const b = seul.ancre, vise = b.tick + (ici + .14 - b.temps) * b.vitesse; if (vise > seul.tete) { moteur.battre(seul.tete, vise, (x) => b.temps + (x - b.tick) / b.vitesse); seul.tete = vise; }
  }, 25); montrerEssai();
}
function montrerEssai() { const b = boite && $('.essai-metro', boite); if (!b) return; b.innerHTML = icone(seul ? 'stop' : 'lecture', 'plein'); b.append(creer('span', {}, t(seul ? 'Arrêter' : 'Écouter'))); b.setAttribute('aria-pressed', !!seul); }
/** Allume le temps en cours ; appelé à chaque image. */
export function suivreMetronome(tick) {
  if (!boite?.isConnected) { boite = null; return; } let x = -1; if (moteur.enLecture) x = tick; else if (seul) x = seul.ancre.tick + (moteur.ctx.currentTime - (moteur.ctx.outputLatency || 0) - seul.ancre.temps) * seul.ancre.vitesse;
  const n = x < 0 ? -1 : Math.floor(x % MESURE / TEMPS); if (n !== allume) { allume = n; [...$('.battement', boite).children].forEach((e, i) => e.classList.toggle('allume', i === n)); } montrerTempo();
}
function montrerTempo() { const e = $('.tempo-metro b', boite), v = nombre(etat.projet.tempo); if (e.textContent !== v) e.textContent = v; }
/** Taper en rythme : le tempo suit la moyenne des derniers coups. */
export function taper(quand = performance.now()) {
  if (frappes.length && quand - frappes.at(-1) > 2000) frappes = []; frappes.push(quand); if (frappes.length > 8) frappes.shift(); if (frappes.length < 2) return null;
  const v = borne(Math.round(60000 * (frappes.length - 1) / (frappes.at(-1) - frappes[0])), 40, 260); changer(v, true); return v;
}
const interrupteur = (champ, nom) => creer('div', { class: 'ligne-metro' }, creer('span', {}, nom), creer('button', { class: 'interrupteur', role: 'switch', 'data-metro': champ, 'aria-checked': preferences.metro[champ], 'aria-label': nom, onclick: (e) => { regler(champ, !preferences.metro[champ]); e.currentTarget.setAttribute('aria-checked', preferences.metro[champ]); } }));
const choix = (champ, nom, options) => creer('div', { class: 'choix-metro' }, creer('span', {}, nom), creer('div', { class: 'bascule', role: 'radiogroup', 'aria-label': nom }, ...options.map(([v, n]) => creer('button', { role: 'radio', 'data-valeur': v, 'aria-checked': preferences.metro[champ] === v, onclick: (e) => { regler(champ, v); for (const b of e.currentTarget.parentNode.children) b.setAttribute('aria-checked', b === e.currentTarget); if (!moteur.enLecture && !seul) { moteur.reveiller(); moteur.clic(moteur.ctx.currentTime + .02, 2); } } }, t(n)))));
export function ouvrirMetronome() {
  allume = -1; frappes = []; const d = (v) => changer(borne(Math.round(etat.projet.tempo) + v, 40, 260), true);
  boite = fiche($('#reglages-metronome'), t('Métronome'),
    interrupteur('actif', t('Clic pendant la lecture')),
    creer('div', { class: 'ligne-metro' }, creer('div', { class: 'battement', 'aria-hidden': 'true' }, ...Array.from({ length: 4 }, () => creer('i'))), creer('button', { class: 'petit essai-metro', onclick: () => (seul ? arreterSeul() : lancerSeul()) })),
    creer('div', { class: 'ligne-metro tempo-metro' }, creer('button', { class: 'rond', 'aria-label': t('Tempo : un de moins'), onclick: () => d(-1) }, '−'), creer('span', {}, creer('b', {}, nombre(etat.projet.tempo)), ' BPM'), creer('button', { class: 'rond', 'aria-label': t('Tempo : un de plus'), onclick: () => d(1) }, '+'), creer('button', { class: 'petit taper', 'data-aide': 'Clique plusieurs fois en rythme : le tempo suit', onpointerdown: (e) => { if (!e.button) taper(e.timeStamp); }, onclick: (e) => { if (!e.detail) taper(e.timeStamp); } }, t('Taper le tempo'))),
    curseur({ nom: t('Volume'), min: 0, max: 2, depart: 1, lire: () => preferences.metro.volume, ecrire: (v) => { preferences.metro.volume = Math.abs(v - 1) < .03 ? 1 : v; }, finir: () => regler('volume', preferences.metro.volume), texte: (v) => decibels(v, 1, 20) }),
    choix('son', t('Son'), CLICS.map((c) => [c, NOMS[c]])), choix('division', t('Rythme'), RYTHMES),
    interrupteur('accent', t('Accentuer le premier temps')), interrupteur('decompte', t('Compter avant d’enregistrer')));
  if (boite) { boite.classList.add('fiche-metro'); montrerEssai(); } else arreterSeul();
}
export function installerMetronome(m, tempo) { moteur = m; changer = tempo; $('#metronome').addEventListener('click', basculerMetronome); $('#metronome').addEventListener('contextmenu', (e) => { e.preventDefault(); ouvrirMetronome(); }); $('#reglages-metronome').addEventListener('click', ouvrirMetronome); appliquer(); }
