// Les couleurs de l'application : clair ou sombre, avec la teinte choisie dans les paramètres. Sert au style de la page et aux toiles dessinées à la main.
import { preferences } from './preferences.js';
import { signaler } from './modele.js';

export const TEINTES = ['#5B8DEF', '#7F7BE8', '#A878D8', '#D07BA8', '#DB7A72', '#D99A5B', '#C9AE57', '#7FB07A', '#55AB9C', '#59A5C4'];
const BASES = {
  sombre: { fond: '#141416', panneau: '#1E1E21', releve: '#2C2C30', menu: '#2A2A2E', texte: '#F5F5F7', doux: '#CBCBD1', pale: '#9C9CA4', rangA: '#222225', rangB: '#1E1E21', creux: '#0C0C0E', encre: [255, 255, 255], ombre: '0 0 0 / .5' },
  clair: { fond: '#E6E6EA', panneau: '#F8F8FA', releve: '#FFFFFF', menu: '#FFFFFF', texte: '#1D1D1F', doux: '#3F3F44', pale: '#68686F', rangA: '#FFFFFF', rangB: '#F6F6F8', creux: '#DCDCE1', encre: [0, 0, 0], ombre: '0 0 0 / .18' },
};
const lire = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), ecrire = (v) => `#${v.map((x) => Math.round(x).toString(16).padStart(2, '0')).join('')}`;
const lumiere = (h) => { const [r, v, b] = lire(h).map((x) => { x /= 255; return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * v + .0722 * b; };
export const contraste = (a, b) => { const [x, y] = [lumiere(a), lumiere(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
const memoire = new Map();
/** Mélange deux couleurs : `force` est la part de la première. */
export function melange(a, b, force) { const cle = a + b + force; let r = memoire.get(cle); if (!r) { const x = lire(a), y = lire(b); r = ecrire(x.map((v, i) => v * force + y[i] * (1 - force))); if (memoire.size > 4000) memoire.clear(); memoire.set(cle, r); } return r; }

/** Couleurs du thème en cours, lues par les toiles à chaque dessin. */
export const C = { ...BASES.sombre, accent: '#F5F5F7', surAccent: '#141416', clair: false };
export const encre = (a) => `rgba(${C.encre.join(',')},${a})`;
/** Une même couleur de son, adaptée au thème : corps d'un bloc, texte posé dessus, notes dessinées dedans. */
export const corps = (c) => melange(c, C.rangB, C.clair ? .3 : .34), titre = (c) => melange(c, C.clair ? '#000000' : '#FFFFFF', C.clair ? .42 : .36), trace = (c) => melange(c, C.clair ? '#000000' : '#FFFFFF', C.clair ? .72 : .8), lisere = (c) => melange(c, C.rangB, .62);

const sombreWindows = matchMedia('(prefers-color-scheme: dark)');
export const modeActif = () => (preferences.theme === 'systeme' ? (sombreWindows.matches ? 'sombre' : 'clair') : preferences.theme);
/** Applique le thème choisi à la page, aux toiles et à la barre de Windows. */
export function appliquerTheme() {
  const mode = modeActif(), b = BASES[mode], c = preferences.couleur, clair = mode === 'clair', t = (h, f) => (c ? melange(c, h, f) : h);
  Object.assign(C, b, { clair, fond: t(b.fond, clair ? .16 : .12), panneau: t(b.panneau, clair ? .06 : .085), releve: t(b.releve, clair ? .03 : .12), menu: t(b.menu, clair ? .02 : .12), rangA: t(b.rangA, clair ? .02 : .09), rangB: t(b.rangB, clair ? .05 : .085), creux: t(b.creux, clair ? .14 : .08) });
  let accent = c ?? b.texte; if (c) for (let i = 0; i < 12 && contraste(accent, C.panneau) < 3.2; i++) accent = melange(accent, clair ? '#000000' : '#FFFFFF', .88); C.accent = accent; C.surAccent = contraste(accent, '#FFFFFF') >= 3.6 ? '#FFFFFF' : '#141416';
  const champ = melange(clair ? '#000000' : '#FFFFFF', C.fond, .075); for (let i = 0; i < 12 && contraste(C.pale, champ) < 4.5; i++) C.pale = melange(C.pale, clair ? '#000000' : '#FFFFFF', .92); // les textes discrets restent lisibles sur toutes les teintes
  const r = document.documentElement; r.dataset.theme = mode; r.style.colorScheme = clair ? 'light' : 'dark';
  for (const n of ['fond', 'panneau', 'releve', 'menu', 'texte', 'doux', 'pale', 'creux', 'accent']) r.style.setProperty(`--${n}`, C[n]); r.style.setProperty('--sur-accent', C.surAccent); r.style.setProperty('--encre', C.encre.join(' ')); r.style.setProperty('--ombre', C.ombre); r.style.setProperty('--rang', C.rangA);
  window.pont?.theme?.({ fond: C.fond, symbole: C.doux }); signaler('theme');
}
sombreWindows.addEventListener('change', () => { if (preferences.theme === 'systeme') appliquerTheme(); });
