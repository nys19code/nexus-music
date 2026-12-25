// Un son tiré hors de la fenêtre d'un plugin (« Drag to DAW » dans VOX FX) : le plugin s'efface, la page montre où le son tombera, puis le pose.
import { MESURE } from './modele.js';
import { $, avis, cacherBulle } from './ui.js';
import { demarquer, viserSon } from './glisser.js';
import { t } from './langue.js';

const LACHE = 32, ABANDON = 64, DESSUS = 1, BORD = 40, EVENEMENTS = ['pointermove', 'pointerdown', 'pointerup', 'mousemove', 'mousedown', 'mouseup', 'click', 'contextmenu'];
let playlist, moteur, fichiers, montrerRack, g = null;
export function installerTirage(o) { ({ playlist, moteur, fichiers, montrerRack } = o); }

/** Durée d'un WAV, et sa place dans le morceau, en secondes, si le plugin l'y a écrite (bloc « bext »). */
export function lireWav(octets) {
  const v = new DataView(octets), mot = (p) => String.fromCharCode(...new Uint8Array(octets, p, 4)); if (v.byteLength < 12 || mot(0) !== 'RIFF' || mot(8) !== 'WAVE') return null; let debit = 0, bloc = 0, taille = 0, place = null;
  for (let p = 12; p + 8 <= v.byteLength;) { const n = v.getUint32(p + 4, true), d = p + 8, nom = mot(p), tient = d + n <= v.byteLength; if (nom === 'fmt ' && tient && n >= 16) { debit = v.getUint32(d + 4, true); bloc = v.getUint16(d + 12, true); } else if (nom === 'data') taille = Math.min(n, v.byteLength - d); else if (nom === 'bext' && tient && n >= 346) place = Number(v.getBigUint64(d + 338, true)); p = d + n + (n & 1); }
  return debit && bloc ? { duree: taille / bloc / debit, place: place === null ? null : place / debit } : null;
}

const taire = (e) => { e.stopPropagation(); e.preventDefault(); }, taireEchap = (e) => { if (e.key === 'Escape') taire(e); };
function ecouter(oui) { const f = oui ? addEventListener : removeEventListener; for (const n of EVENEMENTS) f(n, taire, true); f('keydown', taireEchap, true); document.documentElement.classList.toggle('deplace', oui); }
function dessiner() {
  if (!g.vu) return; const { x, y } = g, e = $('#depot'), un = g.sons?.length === 1 ? g.sons[0] : null; g.cible = g.dessus ? viserSon(x, y, { noms: g.noms, couleur: '#559FC2', duree: g.duree, origine: g.origine }) : (demarquer(), null);
  $('small', e).textContent = g.cible?.texte ?? t('Dépose-le sur une piste de la playlist'); $('span', e).textContent = un?.nom ?? g.noms[0]; e.classList.toggle('ailleurs', !g.cible); e.hidden = !g.dessus; e.style.transform = `translate(${Math.min(x + 16, innerWidth - e.offsetWidth - 8)}px, ${Math.min(y + 14, innerHeight - e.offsetHeight - 8)}px)`;
}
/** Près d'un bord, la playlist défile. */
function defiler() {
  if (!g?.vu || !g.dessus) return; const z = playlist.vue.zone, r = z.getBoundingClientRect(), { x, y } = g; if (x < r.left || x > r.right || y < r.top || y > r.bottom || !document.elementFromPoint(x, y)?.closest('#toile-playlist')) return;
  const avant = z.scrollLeft + z.scrollTop; z.scrollLeft += x > r.right - BORD ? 16 : x < r.left + BORD ? -16 : 0; z.scrollTop += y > r.bottom - 30 ? 9 : y < r.top + 62 ? -9 : 0; if (z.scrollLeft + z.scrollTop !== avant || g.defile !== avant) { g.defile = z.scrollLeft + z.scrollTop; dessiner(); }
}
function fermer() { if (!g) return; clearInterval(g.minuterie); clearTimeout(g.garde); g = null; $('#depot').hidden = true; $('#depot').classList.remove('ailleurs'); demarquer(); setTimeout(() => { if (!g) ecouter(false); }, 250); }
const sansFin = (f) => f.replace(/\.[^.]+$/, '');

/** Le plugin lance le glisser. Les sons eux-mêmes arrivent un instant plus tard. */
export function commencer(effet, chemins, avant) {
  if (g) fermer(); cacherBulle(); ecouter(true); const noms = chemins.map((c) => sansFin(c.split(/[\\/]/).pop())); g = { effet, noms, avant, duree: MESURE, sons: null, vu: false }; g.arrivee = new Promise((ok) => { g.recu = ok; }); g.minuterie = setInterval(defiler, 25);
}
export function recevoirSons(effet, sons) {
  if (g?.effet !== effet) return attendus.get(effet)?.(sons); g.recu(sons); g.sons = sons.map((s) => ({ nom: sansFin(s.nom) })); const infos = sons.map((s) => (s.octets ? lireWav(s.octets) : null)), v = moteur.vitesse; g.duree = Math.max(...infos.map((i) => (i ? i.duree * v : 0))) || MESURE;
  if (infos.length === 1 && infos[0]?.place != null) { const o = (infos[0].place - g.avant) * v; if (o >= 0) { g.origine = o; playlist.decouvrir(o); } } dessiner();
}
const attendus = new Map(); // un lâcher plus rapide que la lecture du fichier
export async function suivre(effet, octets) {
  if (g?.effet !== effet) return; const v = new DataView(octets), [x, y, l, h] = [0, 4, 8, 12].map((p) => v.getInt32(p, true)), quoi = v.getUint32(16, true); if (quoi & ABANDON) return fermer();
  g.x = l ? x / l * innerWidth : x; g.y = h ? y / h * innerHeight : y; g.dessus = !!(quoi & DESSUS); g.vu = true; dessiner(); if (!(quoi & LACHE)) return;
  const { cible, recu, arrivee } = g; if (!cible) return fermer(); attendus.set(effet, recu); fermer(); const sons = await arrivee; attendus.delete(effet); await poser(sons, cible);
}
export const abandonner = (effet) => { attendus.get(effet)?.([]); if (g?.effet === effet) fermer(); };
async function poser(sons, cible) {
  for (const s of sons) if (!s.octets) avis(t(s.lourd ? '{nom} est trop lourd (80 Mo au plus).' : '{nom} n’est pas un fichier audio lisible.', { nom: s.nom })); const l = sons.filter((s) => s.octets).map((s) => new File([s.octets], s.nom)); if (!l.length) return;
  if (cible.genre === 'piste') { const lus = await fichiers.lireAudio(l); if (lus.length) playlist.poserAudio(lus, cible); } else if (await fichiers.importer(l, cible.canal ?? null)) montrerRack();
}
