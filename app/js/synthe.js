// Les synthés : un seul moteur, une recette par son, et des réglages que l'on tourne pendant qu'il joue.
// Une recette ne dit que ce qui la distingue ; ce que l'on change est gardé à part, dans canal.synthe : { p: réglages, m: macros }.
import { frequence, outils, onde, sonParId } from './sons.js';

/* ---------- les réglages ---------- */
/** loi : comment le bouton parcourt ses valeurs. « log » et « carre » donnent de la finesse en bas ; « entier » et « deux » (de part et d'autre de zéro) sont directes. */
export const PARAMS = {
  octave: { depart: 0, min: -3, max: 3, loi: 'entier' },
  voix: { depart: 1, min: 1, max: 7, loi: 'entier' }, desaccord: { depart: 0, min: 0, max: 60, loi: 'carre' }, largeur: { depart: 0, min: 0, max: 1, loi: 'lin' },
  accord: { depart: 0, min: -24, max: 24, loi: 'entier' }, niveau2: { depart: 0, min: 0, max: 1, loi: 'lin' }, sub: { depart: 0, min: 0, max: 1, loi: 'lin' }, souffle: { depart: 0, min: 0, max: 1, loi: 'lin' }, metal: { depart: 0, min: 0, max: 1, loi: 'lin' },
  coupure: { depart: 18000, min: 40, max: 18000, loi: 'log' }, resonance: { depart: .7, min: 0, max: 24, loi: 'lin' }, ouvre: { depart: 0, min: 0, max: 12000, loi: 'carre' }, monteF: { depart: 0, min: 0, max: 4, loi: 'carre' }, chuteF: { depart: .3, min: .02, max: 6, loi: 'log' },
  a: { depart: .004, min: .002, max: 4, loi: 'log' }, d: { depart: .3, min: .01, max: 6, loi: 'log' }, s: { depart: .8, min: 0, max: 1, loi: 'lin' }, r: { depart: .12, min: .01, max: 8, loi: 'log' },
  vitesse: { depart: 4, min: .05, max: 20, loi: 'log' }, force: { depart: 0, min: 0, max: 1, loi: 'lin' },
  glisse: { depart: 0, min: 0, max: .6, loi: 'carre' }, vibrato: { depart: 0, min: 0, max: 60, loi: 'carre' },
  sature: { depart: 0, min: 0, max: 1, loi: 'lin' }, choeur: { depart: 0, min: 0, max: 1, loi: 'lin' }, echo: { depart: 0, min: 0, max: 1, loi: 'lin' }, reverb: { depart: 0, min: 0, max: 1, loi: 'lin' }, brillance: { depart: 0, min: -1, max: 1, loi: 'deux' },
};
/** Les formes d'onde proposées, les filtres, ce que le mouvement fait bouger et son allure. */
export const FORMES = { sine: 'Sinus', triangle: 'Triangle', sawtooth: 'Scie', square: 'Carré', puls25: 'Impulsion large', puls12: 'Impulsion fine', tirettes: 'Orgue', verre: 'Verre' };
export const CHOIX = { forme1: FORMES, forme2: FORMES, filtre: { lowpass: 'Passe-bas', bandpass: 'Passe-bande', highpass: 'Passe-haut' }, cible: { filtre: 'Filtre', hauteur: 'Hauteur', volume: 'Volume' }, allure: { sine: 'Vague', pompe: 'Pompe', hache: 'Hachée' } };
export const COCHES = ['cale', 'mono'];
const BASE = { ...Object.fromEntries(Object.entries(PARAMS).map(([n, p]) => [n, p.depart])), forme1: 'sawtooth', forme2: 'sine', filtre: 'lowpass', cible: 'filtre', allure: 'sine', cale: false, mono: false };

const direct = (p) => p.loi === 'entier' || p.loi === 'deux';
/** Un réglage vu comme la course d'un bouton, de 0 à 1 (ou sa valeur même quand elle se lit directement). */
export const position = (n, v) => { const p = PARAMS[n]; return direct(p) ? v : p.loi === 'log' ? Math.log(v / p.min) / Math.log(p.max / p.min) : p.loi === 'carre' ? Math.sqrt((v - p.min) / (p.max - p.min)) : (v - p.min) / (p.max - p.min); };
export function depuis(n, x) { const p = PARAMS[n]; if (p.loi === 'entier') return Math.round(x); if (p.loi === 'deux') return Math.round(x * 100) / 100; const v = p.loi === 'log' ? p.min * (p.max / p.min) ** x : p.loi === 'carre' ? p.min + (p.max - p.min) * x * x : p.min + (p.max - p.min) * x; return +v.toPrecision(4); }
export const course = (n) => (direct(PARAMS[n]) ? [PARAMS[n].min, PARAMS[n].max] : [0, 1]);

/* ---------- les recettes ---------- */
/** Les quatre macros : un bouton qui en tourne plusieurs. Chaque nombre est une part de la course du réglage. */
const CLAIR = ['Brillance', { coupure: .3, ouvre: .12 }], BOUGE = ['Mouvement', { force: .45 }], MORD = ['Mordant', { sature: .6, resonance: .22 }], ESPACE = ['Espace', { reverb: .45, echo: .3 }], AMPLE = ['Ampleur', { desaccord: .35, largeur: .6, choeur: .45 }], LONG = ['Longueur', { r: .35, d: .3, s: .4 }], RONDEUR = ['Rondeur', { sub: .7, coupure: -.12 }], CLAQUE = ['Claque', { ouvre: .45, chuteF: -.2, a: -.2 }], METAL = ['Métal', { metal: .5 }];
/* Hors des réglages : niveau (volume d'ensemble), niveau1, fin1 et fin2 (accord fin, en centièmes), voix2 (deuxième oscillateur doublé : écart, largeur), octaveSub, rapport (du métal), tient (ce qui reste du métal),
   raide (filtre deux fois plus net), vib (vitesse et retard du vibrato), elan (la note part d'à côté : centièmes, durée), formants et direct (une bouche). */
export const RECETTES = {
  // basses
  basse: { voix: 1, fin1: -5, niveau1: .5, forme2: 'square', fin2: 5, niveau2: .667, sub: .833, octaveSub: 0, a: .004, d: .3, s: .7, r: .08, coupure: 260, ouvre: 2300, chuteF: .22, resonance: 5, niveau: .6, macros: [CLAIR, CLAQUE, MORD, RONDEUR] },
  bassecarree: { forme1: 'square', voix: 2, desaccord: 4, niveau1: .636, a: .004, d: .3, s: .75, r: .07, coupure: 800, ouvre: 900, chuteF: .2, resonance: 1, niveau: .55, macros: [CLAIR, CLAQUE, MORD, RONDEUR] },
  basseacide: { niveau1: .8, a: .003, d: .3, s: .65, r: .06, coupure: 200, ouvre: 3600, chuteF: .3, resonance: 14, niveau: .5, macros: [CLAIR, ['Acide', { resonance: .4, ouvre: .15 }], MORD, ['Glissade', { glisse: .55 }]] },
  reese: { voix: 2, desaccord: 18.5, niveau1: .636, sub: .833, octaveSub: 0, a: .006, d: .3, s: .92, r: .1, coupure: 620, ouvre: 500, chuteF: .4, resonance: 1.4, niveau: .7, macros: [CLAIR, BOUGE, MORD, ['Tension', { desaccord: .4 }]] },
  wobble: { fin1: -7, niveau1: .45, forme2: 'square', fin2: 7, niveau2: .667, sub: .667, octaveSub: 0, a: .005, d: .2, s: .95, r: .08, coupure: 620, ouvre: 300, chuteF: .3, resonance: 7, vitesse: 4.2, force: .396, niveau: .55, macros: [CLAIR, ['Vitesse', { vitesse: .3 }], ['Force', { force: .5 }], MORD] },
  bassenoire: { voix: 3, desaccord: 13, largeur: .4, niveau1: .424, forme2: 'square', accord: -12, niveau2: .4, sub: .7, a: .004, d: .4, s: .75, r: .1, coupure: 380, ouvre: 2600, chuteF: .28, resonance: 3, raide: true, sature: .45, niveau: 1.3, macros: [CLAIR, CLAQUE, MORD, AMPLE] },
  bassefm: { forme1: 'sine', niveau1: .8, metal: .46, rapport: 1, tient: .4, sub: .5, a: .003, d: .7, s: .45, r: .09, chuteF: .35, sature: .15, niveau: 1.25, macros: [METAL, CLAQUE, MORD, RONDEUR] },
  growl: { forme1: 'square', voix: 2, desaccord: 9, niveau1: .6, forme2: 'sawtooth', accord: -12, niveau2: .5, metal: .3, rapport: .5, tient: 1, a: .006, d: .2, s: .95, r: .08, filtre: 'bandpass', coupure: 420, resonance: 5, ouvre: 900, chuteF: .3, cale: true, vitesse: 4, force: .6, sature: .6, niveau: .94, macros: [CLAIR, ['Vitesse', { vitesse: .3 }], ['Force', { force: .4 }], METAL] },
  basseanalogique: { forme1: 'puls25', niveau1: .55, forme2: 'sawtooth', fin2: 6, niveau2: .7, sub: .5, a: .003, d: .45, s: .5, r: .1, coupure: 240, ouvre: 1500, chuteF: .24, resonance: 9, raide: true, mono: true, glisse: .035, sature: .12, niveau: .81, macros: [CLAIR, CLAQUE, MORD, ['Glissade', { glisse: .5 }]] },
  glissee808: { forme1: 'sine', niveau1: 1, elan: [2300, .011], a: .002, d: 2.6, s: .25, r: .12, sature: .32, mono: true, glisse: .11, niveau: 1.11, macros: [['Glissade', { glisse: .45 }], ['Mordant', { sature: .6 }], ['Longueur', { d: .3, s: .5, r: .2 }], ['Harmoniques', { metal: .4 }]] },
  basseclub: { forme1: 'tirettes', niveau1: .8, metal: .34, rapport: 2, tient: .1, sub: .4, a: .002, d: .2, s: .3, r: .06, coupure: 1500, ouvre: 2200, chuteF: .1, resonance: 2, niveau: 1.54, macros: [CLAIR, CLAQUE, METAL, ['Longueur', { d: .35, s: .6 }]] },
  // leads
  lead: { voix: 2, desaccord: 8, largeur: .3, niveau1: .36, forme2: 'square', accord: -12, niveau2: .333, a: .005, d: .35, s: .72, r: .14, coupure: 1700, ouvre: 5200, chuteF: .35, resonance: 1.6, vibrato: 9, vib: [5.2, .28], niveau: .5 },
  leadcarre: { forme1: 'square', voix: 2, desaccord: 5, largeur: .25, niveau1: .34, a: .005, d: .3, s: .75, r: .12, coupure: 2400, ouvre: 3800, chuteF: .3, resonance: 1.2, vibrato: 8, vib: [5.4, .3], niveau: .5 },
  leaddoux: { forme1: 'triangle', niveau1: .85, forme2: 'sine', accord: 12, niveau2: .233, a: .03, d: .3, s: .85, r: .2, vibrato: 11, vib: [5, .3], niveau: .72, macros: [['Brillance', { niveau2: .5, metal: .25 }], ['Vibrato', { vibrato: .5 }], ['Glissade', { glisse: .5 }], ESPACE] },
  supersaw: { voix: 7, desaccord: 26.5, largeur: .9, niveau1: .421, a: .006, d: .4, s: .82, r: .2, coupure: 5200, ouvre: 7000, chuteF: .5, niveau: .5, macros: [CLAIR, ['Ampleur', { desaccord: .35, choeur: .4 }], MORD, ESPACE] },
  huitbits: { forme1: 'puls25', niveau1: .8, a: .002, d: .16, s: .7, r: .04, vibrato: 12, vib: [6, .25], niveau: .42, macros: [['Vibrato', { vibrato: .5 }], ['Arcade', { force: .4 }], ['Glissade', { glisse: .5 }], ESPACE], cible: 'hauteur', allure: 'hache', vitesse: 12 },
  synthcuivres: { voix: 2, desaccord: 7, largeur: .35, niveau1: .4, forme2: 'puls25', accord: -12, niveau2: .333, a: .05, d: .5, s: .75, r: .2, coupure: 520, ouvre: 2100, monteF: .15, chuteF: .6, resonance: 1.2, niveau: .56, macros: [CLAIR, ['Attaque douce', { a: .4, monteF: .4 }], AMPLE, ESPACE] },
  theremine: { forme1: 'sine', niveau1: .9, forme2: 'triangle', niveau2: .233, a: .12, d: .3, s: .95, r: .22, elan: [-190, .06], vibrato: 34, vib: [6, .12], niveau: .7, macros: [['Vibrato', { vibrato: .4 }], ['Brillance', { niveau2: .6 }], ['Glissade', { glisse: .6 }], ESPACE] },
  leadrage: { voix: 5, desaccord: 21, largeur: .75, niveau1: .354, forme2: 'sawtooth', accord: 12, niveau2: .24, a: .003, d: .5, s: .8, r: .16, coupure: 3000, ouvre: 6500, chuteF: .4, resonance: 2, sature: .4, choeur: .2, echo: .22, reverb: .2, niveau: .48 },
  hyper: { forme1: 'square', voix: 3, desaccord: 12, largeur: .6, niveau1: .318, forme2: 'puls12', accord: 12, niveau2: .4, a: .002, d: .25, s: .72, r: .1, coupure: 6500, ouvre: 5000, chuteF: .2, resonance: 3, vibrato: 14, vib: [6.4, .16], elan: [-240, .014], sature: .5, echo: .15, niveau: .31 },
  leaddrill: { forme1: 'triangle', voix: 2, desaccord: 6, largeur: .4, niveau1: .566, metal: .22, rapport: 1, tient: .5, a: .012, d: .8, s: .55, r: .35, coupure: 2200, ouvre: 1400, chuteF: .5, mono: true, glisse: .06, vibrato: 13, vib: [5.2, .22], reverb: .38, echo: .24, niveau: .54, macros: [CLAIR, ['Glissade', { glisse: .45 }], METAL, ESPACE] },
  sifflet: { octave: 1, forme1: 'sine', niveau1: .7, forme2: 'sawtooth', niveau2: .13, a: .012, d: .3, s: .92, r: .12, coupure: 5200, resonance: 2, mono: true, glisse: .14, vibrato: 12, vib: [5.6, .25], reverb: .22, niveau: .4, macros: [['Glissade', { glisse: .4 }], ['Brillance', { niveau2: .5 }], ['Vibrato', { vibrato: .45 }], ESPACE] },
  parlant: { voix: 2, desaccord: 7, niveau1: .5, forme2: 'puls12', accord: -12, niveau2: .35, a: .014, d: .3, s: .85, r: .12, formants: [[640, 6, 1], [1150, 7, .8], [2500, 8, .5], [3300, 8, .25]], direct: .06, coupure: 2600, ouvre: 3200, chuteF: .22, resonance: 3, mono: true, glisse: .07, vibrato: 12, vib: [5.4, .28], sature: .3, niveau: 1.57, macros: [CLAIR, BOUGE, ['Glissade', { glisse: .5 }], ESPACE], vitesse: 3 },
  laser: { forme1: 'puls12', voix: 2, desaccord: 6, largeur: .5, niveau1: .495, a: .002, d: .22, s: .35, r: .14, coupure: 700, ouvre: 9000, chuteF: .09, resonance: 13, echo: .35, niveau: .66, macros: [CLAIR, ['Acide', { resonance: .35 }], CLAQUE, ESPACE] },
  quinte: { voix: 3, desaccord: 10, largeur: .5, niveau1: .354, forme2: 'sawtooth', accord: 7, niveau2: .5, a: .004, d: .4, s: .8, r: .18, coupure: 2200, ouvre: 4200, chuteF: .4, resonance: 1.6, choeur: .25, reverb: .18, niveau: .56 },
  cassette: { voix: 2, desaccord: 6, largeur: .3, niveau1: .389, forme2: 'triangle', accord: -12, niveau2: .5, a: .02, d: .5, s: .75, r: .3, coupure: 1500, ouvre: 900, chuteF: .5, resonance: 1.4, cible: 'hauteur', vitesse: .7, force: .13, souffle: .1, sature: .25, choeur: .3, reverb: .2, niveau: .47, macros: [CLAIR, ['Usure', { force: .25, souffle: .4 }], ['Mordant', { sature: .5 }], ESPACE] },
  // plucks
  stab: { voix: 2, desaccord: 9, largeur: .4, niveau1: .4, forme2: 'square', niveau2: .333, a: .003, d: .22, s: .02, r: .12, coupure: 700, ouvre: 6500, chuteF: .16, resonance: 2.4, niveau: .72, macros: [CLAIR, LONG, MORD, ESPACE] },
  pluckneon: { voix: 5, desaccord: 15, largeur: .8, niveau1: .389, a: .002, d: .34, s: 0, r: .3, coupure: 500, ouvre: 8000, chuteF: .2, resonance: 2, reverb: .3, echo: .28, niveau: 2.3, macros: [CLAIR, LONG, AMPLE, ESPACE] },
  pluckcristal: { forme1: 'sine', niveau1: .7, metal: .42, rapport: 3, tient: .05, forme2: 'sine', accord: 12, niveau2: .3, a: .002, d: .8, s: 0, r: .6, chuteF: .25, reverb: .35, echo: .3, niveau: .7, macros: [METAL, LONG, ['Éclat', { niveau2: .5 }], ESPACE] },
  pluckbulle: { forme1: 'sine', niveau1: 1, elan: [-1100, .016], a: .002, d: .22, s: 0, r: .2, metal: .12, rapport: 2, tient: 0, chuteF: .1, echo: .34, reverb: .15, niveau: .9, macros: [LONG, METAL, ['Mordant', { sature: .5 }], ESPACE] },
  pluckdrill: { forme1: 'puls25', voix: 2, desaccord: 5, largeur: .3, niveau1: .495, forme2: 'triangle', accord: -12, niveau2: .5, a: .002, d: .5, s: 0, r: .35, coupure: 420, ouvre: 2400, chuteF: .18, resonance: 3.5, raide: true, reverb: .42, niveau: .73, macros: [CLAIR, LONG, MORD, ESPACE] },
  // claviers
  clocheplugg: { forme1: 'sine', voix: 2, desaccord: 4, largeur: .5, niveau1: .495, metal: .4, rapport: 4, tient: .12, forme2: 'sine', accord: 19, niveau2: .16, a: .002, d: 1.6, s: 0, r: 1.1, chuteF: .5, choeur: .3, reverb: .42, echo: .2, niveau: .43, macros: [METAL, LONG, ['Rêve', { choeur: .5, desaccord: .3 }], ESPACE] },
  orgueclub: { forme1: 'tirettes', niveau1: .8, metal: .22, rapport: 3, tient: .2, a: .002, d: .28, s: .5, r: .07, coupure: 3200, ouvre: 3600, chuteF: .09, resonance: 1, reverb: .14, niveau: .74, macros: [CLAIR, CLAQUE, ['Longueur', { s: .5, r: .3 }], ESPACE] },
  clavierfm: { forme1: 'sine', voix: 2, desaccord: 3, largeur: .4, niveau1: .566, metal: .27, rapport: 1, tient: .3, forme2: 'sine', accord: 24, niveau2: .1, a: .002, d: 2.2, s: .12, r: .3, chuteF: .7, choeur: .45, reverb: .18, niveau: .32, macros: [METAL, ['Rêve', { choeur: .5, desaccord: .3 }], LONG, ESPACE] },
  clavierretro: { voix: 2, desaccord: 7, largeur: .5, niveau1: .354, forme2: 'puls25', fin2: 4, niveau2: .45, a: .006, d: .9, s: .55, r: .4, coupure: 900, ouvre: 2800, chuteF: .6, resonance: 2.5, choeur: .55, reverb: .15, niveau: .49, macros: [CLAIR, LONG, AMPLE, ESPACE] },
  clavierlofi: { forme1: 'triangle', niveau1: .8, forme2: 'sine', accord: 12, niveau2: .2, metal: .14, rapport: 1, a: .004, d: 1.2, s: .3, r: .35, coupure: 1300, ouvre: 900, chuteF: .3, resonance: 1, cible: 'hauteur', vitesse: .55, force: .15, souffle: .13, sature: .3, choeur: .25, reverb: .16, niveau: .33, macros: [CLAIR, ['Usure', { force: .25, souffle: .4 }], LONG, ESPACE] },
  // nappes
  nappe: { voix: 3, desaccord: 12.5, largeur: .7, niveau1: .254, forme2: 'triangle', accord: -12, fin2: 5, niveau2: .5, a: .55, d: 1, s: .85, r: 1.1, coupure: 750, ouvre: 1300, chuteF: 2.4, resonance: .8, vibrato: 5, vib: [.35, 0], vitesse: .3, niveau: .55, macros: [CLAIR, BOUGE, AMPLE, ESPACE] },
  nappeclaire: { voix: 2, desaccord: 11, largeur: .7, niveau1: .25, forme2: 'sawtooth', accord: 12, voix2: [5, .3], niveau2: .283, a: .4, d: 1, s: .9, r: 1, coupure: 3200, ouvre: 2200, chuteF: 2, vibrato: 5, vib: [.4, 0], vitesse: .3, niveau: .5, macros: [CLAIR, BOUGE, AMPLE, ESPACE] },
  nappesombre: { forme1: 'triangle', voix: 2, desaccord: 9, largeur: .6, niveau1: .42, sub: .533, a: .7, d: 1, s: .9, r: 1.4, coupure: 480, ouvre: 420, chuteF: 2.4, vibrato: 4, vib: [.3, 0], vitesse: .25, niveau: .72, macros: [CLAIR, BOUGE, AMPLE, ESPACE] },
  nappeverre: { forme1: 'verre', voix: 2, desaccord: 7, largeur: .6, niveau1: .45, accord: 12, niveau2: .167, a: .3, d: 1, s: .85, r: 1.6, cible: 'volume', vitesse: 3.4, force: .18, vibrato: 5, vib: [.5, 0], niveau: .62, macros: [['Éclat', { niveau2: .6, metal: .3 }], BOUGE, AMPLE, ESPACE] },
  nappechorale: { voix: 2, desaccord: 12, largeur: .7, niveau1: .3, forme2: 'triangle', accord: -12, niveau2: .5, a: .6, d: 1, s: .92, r: 1.4, formants: [[520, 3, .9], [1050, 4, .6], [2600, 5, .3]], direct: .12, vibrato: 6, vib: [.4, 0], vitesse: .3, niveau: 1, macros: [['Brillance', { brillance: .5 }], ['Mouvement', { force: .4 }], AMPLE, ESPACE], cible: 'volume' },
  galaxie: { voix: 7, desaccord: 17, largeur: 1, niveau1: .297, forme2: 'sawtooth', accord: 12, niveau2: .15, a: .9, d: 1.5, s: .9, r: 2.2, coupure: 1300, ouvre: 1800, monteF: 1.2, chuteF: 3, resonance: 2, vitesse: .14, force: .2, choeur: .4, reverb: .5, niveau: .6, macros: [CLAIR, BOUGE, ['Attaque douce', { a: .3, monteF: .3 }], ESPACE] },
  balayee: { voix: 3, desaccord: 11, largeur: .8, niveau1: .354, forme2: 'square', accord: -12, niveau2: .25, a: .35, d: 1, s: .9, r: 1.4, coupure: 1000, resonance: 11, vitesse: .22, force: .42, choeur: .3, reverb: .35, niveau: .49, macros: [CLAIR, ['Vitesse', { vitesse: .35 }], ['Acide', { resonance: .3 }], ESPACE] },
  brume: { forme1: 'triangle', voix: 3, desaccord: 10, largeur: .9, niveau1: .495, souffle: .32, sub: .3, a: 1.3, d: 1.5, s: .9, r: 2.8, coupure: 850, ouvre: 500, monteF: 1, chuteF: 3, resonance: 1, vitesse: .1, force: .16, reverb: .6, niveau: .45, macros: [CLAIR, ['Vent', { souffle: .5, force: .3 }], ['Attaque douce', { a: .3 }], ESPACE] },
  pompee: { voix: 5, desaccord: 15, largeur: .9, niveau1: .354, sub: .3, a: .01, d: 1, s: .95, r: .4, coupure: 2600, ouvre: 1200, chuteF: .8, resonance: 1.5, cible: 'volume', allure: 'pompe', cale: true, vitesse: 2, force: .9, choeur: .2, reverb: .22, niveau: .92, macros: [CLAIR, ['Pompe', { force: .5 }], ['Vitesse', { vitesse: .25 }], ESPACE] },
  hachee: { voix: 3, desaccord: 12, largeur: .8, niveau1: .389, forme2: 'square', accord: 12, niveau2: .2, a: .01, d: 1, s: .95, r: .25, coupure: 1900, ouvre: 1600, chuteF: 1.4, resonance: 3, cible: 'volume', allure: 'hache', cale: true, vitesse: 8, force: .95, echo: .3, reverb: .3, niveau: .78, macros: [CLAIR, ['Coupe', { force: .5 }], ['Vitesse', { vitesse: .25 }], ESPACE] },
  // effets
  sirene: { forme1: 'square', niveau1: .5, forme2: 'sawtooth', niveau2: .4, a: .03, d: .3, s: 1, r: .3, coupure: 2600, resonance: 3, cible: 'hauteur', vitesse: .9, force: .6, echo: .3, reverb: .25, niveau: .32, macros: [CLAIR, ['Vitesse', { vitesse: .3 }], ['Force', { force: .4 }], ESPACE] },
  montee: { voix: 5, desaccord: 25, largeur: .9, niveau1: .247, souffle: .75, elan: [-2400, 1.4], a: 1.6, d: .5, s: 1, r: .5, coupure: 260, ouvre: 9500, monteF: 2.6, chuteF: 4, resonance: 6, reverb: .35, niveau: .52, macros: [['Durée', { a: .25, monteF: .35 }], ['Vent', { souffle: .4 }], MORD, ESPACE] },
  zap: { voix: 1, niveau1: .7, forme2: 'square', niveau2: .3, elan: [4200, .07], a: .002, d: .45, s: 0, r: .2, coupure: 1500, ouvre: 9000, chuteF: .14, resonance: 6, sature: .3, echo: .3, reverb: .25, niveau: .42, macros: [CLAIR, LONG, MORD, ESPACE] },
};
export const COMMUNES = [CLAIR, BOUGE, MORD, ESPACE];
export const macros = (id) => RECETTES[id]?.macros ?? COMMUNES;

/* ---------- lire et changer les réglages d'un canal ---------- */
export const estSynthe = (c) => !!sonParId(c?.son)?.synthe;
/** La valeur d'origine du son. */
export const origine = (c, n) => RECETTES[c.son]?.[n] ?? BASE[n];
/** Ce qu'indique le bouton, sans les macros. */
export const reglee = (c, n) => c.synthe?.p?.[n] ?? origine(c, n);
/** Ce que l'on entend : le bouton, plus ce que les macros lui ajoutent. */
export function valeur(c, n) {
  const v = reglee(c, n), m = c.synthe?.m, p = PARAMS[n]; if (!m || !p) return v; let x = position(n, v), bouge = false; const [bas, haut] = course(n);
  macros(c.son).forEach(([, liens], i) => { if (m[i] && liens[n]) { x += m[i] * liens[n] * (direct(p) ? haut : 1); bouge = true; } }); return bouge ? depuis(n, Math.min(haut, Math.max(bas, x))) : v;
}
export const valeurs = (c) => Object.fromEntries(Object.keys(BASE).map((n) => [n, valeur(c, n)]));
function ranger(c, p, m) { const x = {}; if (Object.keys(p).length) x.p = p; if (m?.some(Boolean)) x.m = m; c.synthe = x; }
export function reglerSynthe(c, n, v) { const p = { ...c.synthe?.p, [n]: v }; if (v === origine(c, n)) delete p[n]; ranger(c, p, c.synthe?.m); }
export const macro = (c, i) => c.synthe?.m?.[i] ?? 0;
export function reglerMacro(c, i, v) { const m = [0, 1, 2, 3].map((j) => macro(c, j)); m[i] = Math.round(v * 100) / 100; ranger(c, { ...c.synthe?.p }, m); }
export const retouche = (c) => !!(c.synthe?.p || c.synthe?.m);

/** Relit les réglages gardés dans un projet ; ceux d'avant les synthés à boutons sont repris tels qu'on les entendait. */
export function syntheLu(c) {
  if (!estSynthe(c)) return {}; const entre = (n, v) => { const { min, max, loi } = PARAMS[n], x = Math.min(max, Math.max(min, v)); return loi === 'entier' ? Math.round(x) : x; }, p = {}, s = c.synthe;
  if (s && typeof s === 'object') {
    for (const n of Object.keys(PARAMS)) if (Number.isFinite(s.p?.[n])) p[n] = entre(n, s.p[n]); for (const n of Object.keys(CHOIX)) if (Object.hasOwn(CHOIX[n], s.p?.[n])) p[n] = s.p[n]; for (const n of COCHES) if (typeof s.p?.[n] === 'boolean') p[n] = s.p[n];
    for (const n of Object.keys(p)) if (p[n] === origine(c, n)) delete p[n]; const l = { son: c.son }; ranger(l, p, Array.isArray(s.m) ? [0, 1, 2, 3].map((i) => (Number.isFinite(s.m[i]) ? Math.min(1, Math.max(-1, s.m[i])) : 0)) : null); return { synthe: l.synthe };
  }
  const r = c.reglages ?? {}; for (const n of ['octave', 'brillance', 'reverb', 'echo']) if (r[n]) p[n] = entre(n, r[n]); if (r.vibrato > 0) p.vibrato = entre('vibrato', origine(c, 'vibrato') + r.vibrato * 55);
  if (r.attaque > 0) p.a = entre('a', Math.max(origine(c, 'a'), r.attaque ** 2 * 2.5)); if (r.relache) p.r = entre('r', origine(c, 'r') * 2 ** (r.relache * 3.4)); return { synthe: Object.keys(p).length ? { p } : {} };
}

/* ---------- le mouvement calé sur le tempo ---------- */
/** Durée d'une vague, en temps, quand elle suit le tempo. */
export const DIVISIONS = [[16, '4 mes.'], [8, '2 mes.'], [4, '1 mes.'], [2, '1/2'], [1, '1/4'], [2 / 3, '1/4 T'], [.5, '1/8'], [1 / 3, '1/8 T'], [.25, '1/16'], [1 / 6, '1/16 T'], [.125, '1/32']];
/** À 120 à la noire, une vitesse en hertz désigne une division : la course du bouton reste la même dans les deux cas. */
export const division = (hz) => DIVISIONS.reduce((a, b) => (Math.abs(Math.log(2 / b[0] / hz)) < Math.abs(Math.log(2 / a[0] / hz)) ? b : a));
export const vitesseReelle = (V, tempo) => (V.cale ? tempo / 60 / division(V.vitesse)[0] : V.vitesse);

/* ---------- jouer ---------- */
const MONTANT = .6; // volume du deuxième oscillateur et du sub à fond
/** Fait sonner une note. `V` : les réglages ; `de` : la touche d'où l'on glisse. La voix rendue suit les boutons avec `regler(V)`. */
export function jouerSynthe(ctx, sortie, id, V, k, v, t, duree, { de = null, tempo = 120 } = {}) {
  const R = RECETTES[id], f = frequence(k), fin = t + duree, tout = fin + V.r * 2.2 + .05, sources = [], complet = duree > 30; // une touche tenue à la main : tout est prêt, même à zéro, pour que chaque bouton s'entende
  const gain = (x = 1) => { const g = ctx.createGain(); g.gain.value = x; return g; }, lancer = (s, a = t) => { s.start(a); s.stop(tout); sources.push(s); return s; }, g = gain(0), force = v * R.niveau, suivi = 2 ** ((k - 60) / 24);
  g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(force, t, V.a / 3); if (V.a < duree) g.gain.setTargetAtTime(force * V.s, t + V.a, V.d / 3); g.gain.setTargetAtTime(0, fin, V.r / 3); g.connect(sortie);
  let entree = g;
  if (R.formants) { entree = gain(); if (R.direct) entree.connect(gain(R.direct)).connect(g); for (const [ff, q, a] of R.formants) { const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = ff; b.Q.value = q; entree.connect(b).connect(gain(a)).connect(g); } }
  const trembler = gain(); trembler.connect(entree); const filtres = Array.from({ length: R.raide ? 2 : 1 }, () => ctx.createBiquadFilter()); let vers = trembler; for (const x of filtres) { x.connect(vers); vers = x; }
  // l'enveloppe du filtre et du métal : une courbe de 0 à 1, dosée par les boutons
  const ouvrir = gain(0); if (V.ouvre || complet) { const e = new ConstantSourceNode(ctx, { offset: 0 }), x = e.offset; if (V.monteF > .003) { x.setValueAtTime(0, t); x.setTargetAtTime(1, t, V.monteF / 2); x.setTargetAtTime(0, t + V.monteF * 2, V.chuteF / 2); } else { x.setValueAtTime(1, t); x.setTargetAtTime(0, t, V.chuteF / 2); } lancer(e).connect(ouvrir); for (const y of filtres) ouvrir.connect(y.frequency); }
  // la hauteur : vibrato et mouvement s'ajoutent à l'accord de chaque oscillateur
  const hauteur = gain(), doser = { vib: gain(0), filtre: gain(0), hauteur: gain(0), volume: gain(0) }; let vague = null;
  if (V.vibrato || complet) { const [vitesse, retard] = R.vib ?? [5.2, .2], o = new OscillatorNode(ctx, { frequency: vitesse }), x = gain(retard ? 0 : 1); if (retard) { x.gain.setValueAtTime(0, t); x.gain.setTargetAtTime(1, t + retard, .25); } lancer(o).connect(x).connect(doser.vib).connect(hauteur); }
  if (V.force || complet) { vague = ctx.createOscillator(); lancer(vague); for (const n of ['filtre', 'hauteur', 'volume']) vague.connect(doser[n]); for (const x of filtres) doser.filtre.connect(x.detune); doser.hauteur.connect(hauteur); doser.volume.connect(trembler.gain); }
  const glisser = (o, base) => { const p = o.frequency; p.value = base; if (R.elan) { p.setValueAtTime(base * 2 ** (R.elan[0] / 1200), t); p.setTargetAtTime(base, t, R.elan[1]); } else if (V.glisse > .003 && de != null && de !== k) { p.setValueAtTime(base * 2 ** ((de - k) / 12), t); p.setTargetAtTime(base, t, V.glisse / 3); } };
  if (R.elan && V.glisse > .003 && de != null && de !== k) { const e = new ConstantSourceNode(ctx, { offset: 0 }); e.offset.setValueAtTime((de - k) * 100, t); e.offset.setTargetAtTime(0, t, V.glisse / 3); lancer(e).connect(hauteur); }
  const osc = (base, a = t) => { const o = ctx.createOscillator(); glisser(o, base); hauteur.connect(o.detune); return lancer(o, a); }, allumer = (o, forme) => { if (o.forme === forme) return; o.forme = forme; const w = onde(ctx, forme); if (w) o.setPeriodicWave(w); else o.type = forme; };
  // premier oscillateur : jusqu'à sept voix, de plus en plus écartées et plus douces sur les bords
  const n = V.voix, rang = (i) => (n > 1 ? 2 * i / (n - 1) - 1 : 0), poids = (i) => 1 - .5 * Math.abs(rang(i)), total = Math.sqrt(Array.from({ length: n }, (_, i) => poids(i) ** 2).reduce((a, b) => a + b, 0));
  const premier = Array.from({ length: n }, (_, i) => { const o = osc(f, n > 2 ? t + ((i * .618 + k * .37) % 1) / f : t), x = gain((R.niveau1 ?? .8) * poids(i) / total * (n > 1 ? Math.SQRT2 : 1)); o.connect(x); const place = n > 1 ? ctx.createStereoPanner() : null; if (place) x.connect(place).connect(vers); else x.connect(vers); return { o, place, x: rang(i) }; });
  const double = R.voix2 ? [-1, 1] : [0], dose2 = gain(0), second = V.niveau2 || complet ? double.map((x) => { const o = osc(f); if (x && R.voix2[1]) { const s = ctx.createStereoPanner(); s.pan.value = x * R.voix2[1]; o.connect(s).connect(dose2); } else o.connect(dose2); return { o, x }; }) : []; if (second.length) dose2.connect(vers);
  const doseSub = gain(0); if (V.sub || complet) { osc(f * 2 ** (R.octaveSub ?? -1)).connect(doseSub).connect(vers); }
  const doseSouffle = gain(0); if (V.souffle || complet) { const s = ctx.createBufferSource(); s.buffer = outils(ctx).souffle; s.loop = true; s.connect(doseSouffle).connect(vers); s.start(t, (k * .137) % 1.5); s.stop(tout); sources.push(s); }
  const doseMetal = gain(0); if (V.metal || complet) { const m = osc(f * (R.rapport ?? 2)), e = gain(); e.gain.setValueAtTime(1, t); e.gain.setTargetAtTime(R.tient ?? .3, t, V.chuteF / 2); m.connect(e).connect(doseMetal); for (const { o } of premier) doseMetal.connect(o.frequency); }

  function regler(V, vif = true, quand = ctx.currentTime) {
    const ici = quand, mettre = vif ? (p, x) => p.setTargetAtTime(x, ici, .012) : (p, x) => { p.value = x; }, bas = Math.min(17500, V.coupure * suivi), bande = V.filtre === 'bandpass';
    for (const x of filtres) { x.type = V.filtre; mettre(x.frequency, bas); mettre(x.Q, bande ? .5 + V.resonance / 3 : V.resonance / filtres.length); } mettre(ouvrir.gain, Math.min(17500 - bas, V.ouvre * (.35 + .65 * v) * suivi));
    for (const { o, place, x } of premier) { allumer(o, V.forme1); mettre(o.detune, (R.fin1 ?? 0) + x * V.desaccord); if (place) mettre(place.pan, x * V.largeur); } for (const { o, x } of second) { allumer(o, V.forme2); mettre(o.detune, V.accord * 100 + (R.fin2 ?? 0) + x * (R.voix2?.[0] ?? 0)); }
    mettre(dose2.gain, V.niveau2 * MONTANT / (R.voix2 ? Math.SQRT2 : 1)); mettre(doseSub.gain, V.sub * MONTANT); mettre(doseSouffle.gain, V.souffle ** 2 * .6); mettre(doseMetal.gain, V.metal ** 2 * 6 * f * (R.rapport ?? 2)); mettre(doser.vib.gain, V.vibrato);
    if (vague) { allumer(vague, V.allure); mettre(vague.frequency, vitesseReelle(V, tempo)); const x = V.force; mettre(doser.filtre.gain, V.cible === 'filtre' ? x * 4800 : 0); mettre(doser.hauteur.gain, V.cible === 'hauteur' ? x * x * 1200 : 0); mettre(doser.volume.gain, V.cible === 'volume' ? x / 2 : 0); mettre(trembler.gain, V.cible === 'volume' ? 1 - x / 2 : 1); }
    voix.relache = V.r / 3;
  }
  const voix = { sources, fin: tout, relache: V.r / 3, regler }; regler(V, false); return voix;
}
