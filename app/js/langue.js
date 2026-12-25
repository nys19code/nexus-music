// Les langues de l'application. Le texte français sert de clé ; {nom} et {n} sont remplacés par une valeur. Pour en ajouter une : un fichier dans langues/, et une ligne ici.
import { preferences, garderPreferences } from './preferences.js';
import { MAC, surMac } from './systeme.js';
import EN from './langues/en.js';
import JA from './langues/ja.js';
import NL from './langues/nl.js';

export { EN };
export const LANGUES = { fr: 'Français', en: 'English', ja: '日本語', nl: 'Nederlands' };
const FR = { 'Enregistrer (prise)': 'Enregistrer', 'Bois (métronome)': 'Bois' }; // un même mot français, traduit autrement selon l'endroit
const DICOS = { fr: FR, en: EN, ja: JA, nl: NL }, dire = (texte, l) => DICOS[l][texte] ?? (l === 'fr' ? texte : EN[texte] ?? texte);
/** Un texte dans toutes les langues : pour reconnaître un nom donné par l'application dans une autre. */
export const formes = (texte) => [...new Set(Object.keys(DICOS).map((l) => dire(texte, l)))];
const motifs = new Map();
/** « Track 12 » donne 12 pour « Piste {n} », quelle que soit la langue ; rien si c'est un autre nom. */
export function numero(nom, cle) {
  if (!motifs.has(cle)) motifs.set(cle, new RegExp(`^(?:${formes(cle).map((f) => f.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace('{n}', '(\\d+)')).join('|')})$`)); return motifs.get(cle).exec(nom)?.slice(1).find(Boolean) ?? null;
}

export function t(texte, valeurs) {
  let r = dire(texte, preferences.langue); if (MAC) r = surMac(texte, r, preferences.langue);
  return valeurs ? r.replace(/\{(\w+)\}/g, (_, c) => valeurs[c]) : r;
}
export const langueActive = () => preferences.langue;
export const nombre = (v) => v.toLocaleString(preferences.langue, { maximumFractionDigits: 2, useGrouping: false });

/* ---------- textes écrits dans index.html ---------- */
const fixes = [];
export function installerLangue() {
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) { const n = w.currentNode, s = n.data.trim(); if (s in EN) fixes.push([(v) => { n.data = n.data.replace(n.data.trim(), v); }, s]); }
  for (const a of ['data-aide', 'aria-label', 'placeholder']) for (const e of document.querySelectorAll(`[${a}]`)) { const s = e.getAttribute(a); if (s in EN) fixes.push([(v) => e.setAttribute(a, v), s]); }
  appliquer();
}
function appliquer() { document.documentElement.lang = preferences.langue; for (const [mettre, s] of fixes) mettre(t(s)); }
export function choisirLangue(l) { preferences.langue = l; garderPreferences(); appliquer(); }
