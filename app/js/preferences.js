// Réglages de l'application (pas du projet) : gardés d'une ouverture à l'autre.
const CLE = 'preferences';
let lu = {}; try { lu = JSON.parse(localStorage.getItem(CLE)) ?? {}; } catch { /* réglages illisibles : on repart de zéro */ }
const appareil = (a) => (a && typeof a.id === 'string' ? { id: a.id, nom: String(a.nom ?? '') } : null), debit = (v) => (Number.isFinite(v) && v >= 8000 && v <= 192000 ? v : 0);
export const preferences = {
  langue: ['fr', 'en'].includes(lu.langue) ? lu.langue : navigator.language.startsWith('fr') ? 'fr' : 'en',
  sortie: appareil(lu.sortie), entree: appareil(lu.entree), debitSortie: debit(lu.debitSortie), debitEntree: debit(lu.debitEntree), // 0 : automatique
  packsCaches: Array.isArray(lu.packsCaches) ? lu.packsCaches.filter((x) => typeof x === 'string') : null, // packs que la bibliothèque ne montre pas ; nul tant que rien n'a été choisi
  styles: lu.styles && typeof lu.styles === 'object' ? { ...lu.styles } : {}, // style choisi à la main pour un pack : « dossier|pack » → nom, ou « - » pour aucun
};
export const garderPreferences = () => localStorage.setItem(CLE, JSON.stringify(preferences));
