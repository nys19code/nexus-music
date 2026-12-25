// Les volumes se lisent en décibels. 0 dB : le bouton à son réglage de départ ; en dessous on baisse, au-dessus on monte.
import { preferences } from './preferences.js';

const MUET = -72; // plus bas, on n'entend plus rien : −∞
/** Les volumes du mixage suivent une course au carré (voir gainDe) : 40 dB par facteur dix. Un clip audio, lui, est multiplié tel quel : 20. */
export const enDb = (v, depart = 1, course = 40) => (v > 0 ? Math.max(course * Math.log10(v / depart), -999) : -999);
export const depuisDb = (db, depart = 1, course = 40) => (db <= MUET ? 0 : depart * 10 ** (db / course));
export function decibels(v, depart = 1, course = 40) {
  const d = enDb(v, depart, course); if (d <= MUET) return '−∞ dB'; const x = Math.round(d * 10) / 10;
  return `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toLocaleString(preferences.langue, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} dB`;
}
/** Ce que l'on a tapé : « -6 », « +2,5 », « −∞ ». Nul si ce n'est pas un nombre. */
export function lireDb(texte) { const s = String(texte).replace(/db|\s/gi, '').replace(/[−–]/g, '-').replace(',', '.'); if (/^-?(∞|inf|infini)$/i.test(s)) return -999; const x = Number(s); return s && Number.isFinite(x) ? x : null; }
/** Un cran de molette : un demi-décibel, sur une valeur ronde. */
export function cran(v, sens, depart = 1, max = 1.25) { const d = enDb(v, depart); if (d <= -60) return sens > 0 ? depuisDb(-59.5, depart) : 0; const x = (sens > 0 ? Math.floor(d * 2 + 1.001) : Math.ceil(d * 2 - 1.001)) / 2; return Math.min(max, x <= -60 ? 0 : depuisDb(x, depart)); }
