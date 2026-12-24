// Réglages de l'application (pas du projet) : gardés d'une ouverture à l'autre.
const CLE = 'preferences';
let lu = {}; try { lu = JSON.parse(localStorage.getItem(CLE)) ?? {}; } catch { /* réglages illisibles : on repart de zéro */ }
const appareil = (a) => (a && typeof a.id === 'string' ? { id: a.id, nom: String(a.nom ?? '') } : null), debit = (v) => (Number.isFinite(v) && v >= 8000 && v <= 192000 ? v : 0);
/** Niveaux de départ de « Rendre plus humain » : décalage (1 : le plus grand), force et durée. */
export const HUMAIN = { temps: .35, force: .1, duree: .05 };
export const preferences = {
  langue: ['fr', 'en'].includes(lu.langue) ? lu.langue : navigator.language.startsWith('fr') ? 'fr' : 'en',
  sortie: appareil(lu.sortie), entree: appareil(lu.entree), debitSortie: debit(lu.debitSortie), debitEntree: debit(lu.debitEntree), // 0 : automatique
  theme: ['sombre', 'clair', 'systeme'].includes(lu.theme) ? lu.theme : 'sombre', couleur: /^#[0-9a-f]{6}$/i.test(lu.couleur) ? lu.couleur : null, // teinte de l'application ; nulle : neutre
  plugins: Array.isArray(lu.plugins) ? lu.plugins.filter((x) => typeof x === 'string') : null, // effets montrés dans l'onglet Plugins ; nul tant que rien n'a été choisi
  format: lu.format === 'mp3' ? 'mp3' : 'wav', // dernier format d'export choisi
  midi: appareil(lu.midi), prise: ['auto', 'micro', 'notes', 'tout'].includes(lu.prise) ? lu.prise : 'auto', calage: [0, 24, 48, 12].includes(lu.calage) ? lu.calage : 0, // clavier MIDI (nul : tous), ce que prend l'enregistrement, et calage des notes jouées
  humain: Object.fromEntries(Object.entries({ temps: 1, force: .3, duree: .2 }).map(([c, max]) => { const v = lu.humain?.[c]; return [c, Number.isFinite(v) && v >= 0 && v <= max ? v : HUMAIN[c]]; })),
  packsCaches: Array.isArray(lu.packsCaches) ? lu.packsCaches.filter((x) => typeof x === 'string') : null, // packs que la bibliothèque ne montre pas ; nul tant que rien n'a été choisi
  styles: lu.styles && typeof lu.styles === 'object' ? { ...lu.styles } : {}, // style choisi à la main pour un pack : « dossier|pack » → nom, ou « - » pour aucun
};
export const garderPreferences = () => localStorage.setItem(CLE, JSON.stringify(preferences));
