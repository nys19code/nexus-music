// Automations : une courbe posée dans la playlist, qui tourne un bouton toute seule pendant la lecture.
// Un clip d'automation : { auto: cible, nom, couleur, piste, t, d, o, pts: [{ t, v, c }] }. « v » va de 0 à 1, la course entière du bouton ; « c » plie le trait qui part du point.
// Une cible s'écrit « maitre », « canal:id:volume », « canal:id:s.coupure » (synthé), « canal:id:m.0 » (macro), « canal:id:r.echo » (instrument), « piste:id:pan » ou « effet:id:12 » (plugin).
import { etat, borne, arrondi, pluginsDuProjet, REGLAGES } from './modele.js';
import { PARAMS, course, depuis, position, estSynthe, reglee, macro, macros } from './synthe.js';

/* ---------- la courbe ---------- */
const FORT = 4.3; // plié à fond, le trait est presque une marche
const plier = (x, c) => (c > 0 ? 1 - (1 - x) ** 2 ** (c * FORT) : c < 0 ? x ** 2 ** (-c * FORT) : x);
/** De combien plier un trait pour que son milieu passe à cette part du chemin, de 0 à 1. */
export function pliPour(part) { const m = borne(part, 1e-6, 1 - 1e-6), e = m > .5 ? Math.log2(-Math.log2(1 - m)) : -Math.log2(-Math.log2(m)); return Math.abs(e) < .07 ? 0 : Math.round(borne(e / FORT, -1, 1) * 1000) / 1000; }
/** Hauteur de la courbe à un endroit. Avant le premier point et après le dernier, elle reste à plat. */
export function hauteur(pts, u) {
  if (u < pts[0].t) return pts[0].v; let a = 0, b = pts.length - 1; if (u >= pts[b].t) return pts[b].v;
  while (b - a > 1) { const m = (a + b) >> 1; if (pts[m].t <= u) a = m; else b = m; } const p = pts[a], q = pts[b]; return q.t > p.t ? p.v + (q.v - p.v) * plier((u - p.t) / (q.t - p.t), p.c ?? 0) : q.v;
}
/** Ce que joue un bouton à un tick : le clip où l'on est, sinon la fin du dernier passé. Avant le premier, rien : le bouton garde son réglage. */
export function jouee(clips, tick) {
  let ici = null, passe = null; for (const c of clips) { if (c.t > tick) break; if (tick < c.t + c.d) ici = c; else if (!passe || c.t + c.d >= passe.t + passe.d) passe = c; }
  const c = ici ?? passe; return c ? hauteur(c.pts, c.o + Math.min(tick - c.t, c.d)) : undefined;
}

/* ---------- les cibles ---------- */
export function lireCible(cible) { const [genre, id = '', champ = 'volume'] = cible.split(':'); return { genre, id, champ }; }
const objetDe = (p, { genre, id }) => (genre === 'maitre' ? p : genre === 'canal' ? p.canaux.find((x) => x.id === id) : genre === 'piste' ? p.pistes.find((x) => x.id === id) : pluginsDuProjet(p).find((x) => x.e.id === id)?.e);
export const cibleExiste = (cible, p = etat.projet) => !!objetDe(p, lireCible(cible));
/** La course du bouton, [mini, maxi] ; nul si ce son n'a pas ce bouton (un instrument remplacé par un kick, par exemple). */
export function courseDe(cible, p = etat.projet) {
  const l = lireCible(cible), o = objetDe(p, l), { genre, champ } = l; if (!o) return null; if (genre === 'effet') return [0, 1]; if (champ === 'volume') return [0, 1.25]; if (champ === 'pan') return [-1, 1]; if (genre !== 'canal') return null;
  const [g, n] = champ.split('.'), synthe = estSynthe(o); return g === 's' && synthe && PARAMS[n] ? course(n) : g === 'm' && synthe && +n < 4 ? [-1, 1] : g === 'r' && !synthe && REGLAGES[n] ? REGLAGES[n] : null;
}
/** Où est le bouton réglé à la main, de 0 à 1. Pour un plugin, seul lui le sait. */
export function reglageMain(cible, p = etat.projet) {
  const l = lireCible(cible), c = courseDe(cible, p); if (!c || l.genre === 'effet') return null; const o = objetDe(p, l), [g, n] = l.champ.split('.');
  return ((l.genre === 'maitre' ? p.maitre : g === 's' ? position(n, reglee(o, n)) : g === 'm' ? macro(o, n) : g === 'r' ? o.reglages?.[n] ?? 0 : o[g]) - c[0]) / (c[1] - c[0]);
}

/* ---------- ce que le moteur en fait ---------- */
export const RIEN = { cle: '', cibles: new Map(), canaux: new Map(), pistes: new Map(), effets: new Map() };
/** Les automations du projet, rangées par ce qu'elles règlent. Celles d'une piste coupée ne jouent pas. */
export function actives(p = etat.projet) {
  let l = null; for (const c of p.clips) if (c.auto) (l ??= []).push(c); if (!l) return RIEN; const muettes = new Set(p.pistes.filter((x) => x.muet).map((x) => x.id)), a = { cle: '', cibles: new Map(), canaux: new Map(), pistes: new Map(), effets: new Map() };
  for (const c of l.sort((x, y) => x.t - y.t)) if (!muettes.has(c.piste) && courseDe(c.auto, p)) { const x = a.cibles.get(c.auto); if (x) x.push(c); else a.cibles.set(c.auto, [c]); }
  for (const [cible, clips] of a.cibles) { const { genre, id, champ } = lireCible(cible), m = { canal: a.canaux, piste: a.pistes, effet: a.effets }[genre]; if (m) { const x = m.get(id); if (x) x.push([champ, clips]); else m.set(id, [[champ, clips]]); } }
  for (const [id, x] of a.canaux) { const son = p.canaux.find((c) => c.id === id).son; x.fixes = new Set(x.flatMap(([champ]) => { const [g, n] = champ.split('.'); return g === 'm' ? Object.keys(macros(son)[n][1]) : n ? [n] : []; })); } // effets à garder branchés même à zéro
  a.cle = a.cibles.size ? [...a.cibles.keys()].sort().join() : ''; return a.cle ? a : RIEN;
}
function poser(x, champ, v, [min, max]) {
  const [g, n] = champ.split('.'), y = min + v * (max - min);
  if (g === 's') x.synthe = { ...x.synthe, p: { ...x.synthe?.p, [n]: depuis(n, y) } }; else if (g === 'm') { const m = [0, 1, 2, 3].map((i) => macro(x, i)); m[n] = y; x.synthe = { ...x.synthe, m }; } else if (g === 'r') x.reglages = { ...x.reglages, [n]: n === 'octave' ? Math.round(y) : y }; else x[g] = y;
}
function objetA(l, o, genre, tick) { if (!l) return o; let x = o; for (const [champ, clips] of l) { const v = jouee(clips, tick); if (v === undefined) continue; if (x === o) x = { ...o }; poser(x, champ, v, courseDe(`${genre}:${o.id}:${champ}`)); } return x; }
/** Un canal ou une piste tels que leurs automations les règlent à un tick ; le même objet quand rien ne les touche. */
export const canalA = (a, c, tick) => objetA(a.canaux.get(c.id), c, 'canal', tick);
export const pisteA = (a, x, tick) => objetA(a.pistes.get(x.id), x, 'piste', tick);
export const maitreA = (a, p, tick) => { const l = a.cibles.get('maitre'), v = l && jouee(l, tick); return v === undefined ? p.maitre : v * 1.25; };

/* ---------- lecture d'un fichier ---------- */
const FORME = /^(?:maitre|(?:canal|piste):[\w-]{1,64}:(?:volume|pan)|canal:[\w-]{1,64}:[smr]\.\w{1,16}|effet:[\w-]{1,64}:\d{1,10})$/;
/** Relit un clip d'automation ; nul s'il est abîmé ou si son bouton n'existe plus. */
export function autoLu(c, p) {
  if (typeof c.auto !== 'string' || !FORME.test(c.auto) || !Array.isArray(c.pts) || !cibleExiste(c.auto, p)) return null; const pts = c.pts.filter((x) => x && Number.isFinite(x.t) && Number.isFinite(x.v)).slice(0, 4000).map((x) => ({ t: arrondi(x.t), v: borne(x.v, 0, 1), ...(Number.isFinite(x.c) && x.c ? { c: borne(x.c, -1, 1) } : {}) })).sort((a, b) => a.t - b.t);
  return pts.length ? { auto: c.auto, o: Number.isFinite(c.o) ? arrondi(c.o) : 0, pts, ...(Number.isFinite(c.b) ? { b: borne(c.b, 0, 1) } : {}) } : null;
}
