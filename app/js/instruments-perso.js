// Instruments ajoutés par chacun : on lit leur description, on la vérifie, et ils se jouent comme les autres. Ceux d'un projet voyagent avec lui.
import { SONS, MIENS, inscrireSon, sonParId } from './sons.js';
import { PARAMS, CHOIX, COCHES, RECETTES, COMMUNES } from './synthe.js';
import { etat, echantillons } from './modele.js';
import { garderSon } from './fichiers.js';
import { vstPresent } from './vst.js';

export const ID = /^instrument:[0-9a-f]{40}$/, CLE = /^fichier:[0-9a-f]{40}$/;
const fini = Number.isFinite, dans = (v, a, b) => Math.min(b, Math.max(a, v)), nb = (v, d, a, b) => (fini(v) ? dans(v, a, b) : d), txt = (v, n) => (typeof v === 'string' ? v.replace(/[\x00-\x1f]/g, ' ').trim().slice(0, n) : ''), propre = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
/** Au-delà des boutons : le volume d'ensemble, celui du premier oscillateur, l'accord fin en centièmes et l'octave du sub. */
const EN_PLUS = { niveau: [0, 1.5], niveau1: [0, 1], fin1: [-100, 100], fin2: [-100, 100], octaveSub: [-3, 0] };

/** Vérifie une description et n'en garde que ce qui est connu. `inconnus` : les réglages mal écrits, pour aider à les corriger. */
export function lire(o) {
  const inconnus = [], def = { nom: txt(o?.nom, 40) || 'Instrument', auteur: txt(o?.auteur, 60), couleur: /^#[0-9a-f]{6}$/i.test(o?.couleur) ? o.couleur : '#55AB98', octave: Math.round(nb(o?.octave, 0, -4, 4)) };
  if (Array.isArray(o?.zones)) {
    def.zones = o.zones.slice(0, 512).filter((z) => z && (typeof z.fichier === 'string' || CLE.test(z.son))).map((z) => {
      const n = Math.round(nb(z.note, 60, 0, 127)), b = Array.isArray(z.boucle) && fini(z.boucle[0]) && z.boucle[1] > z.boucle[0] ? [Math.max(0, z.boucle[0]), z.boucle[1]] : z.boucle === true || undefined;
      return propre({ fichier: typeof z.fichier === 'string' ? z.fichier.slice(0, 400) : undefined, son: CLE.test(z.son) ? z.son : undefined, note: n, de: Math.round(nb(z.de, 0, -48, 175)), a: Math.round(nb(z.a, 127, -48, 175)), force: Array.isArray(z.force) ? [nb(z.force[0], 0, 0, 127), nb(z.force[1], 127, 0, 127)] : undefined, volume: fini(z.volume) ? dans(z.volume, 0, 4) : undefined, accord: fini(z.accord) ? dans(z.accord, -4800, 4800) : undefined, position: z.position ? nb(z.position, 0, -1, 1) : undefined, boucle: b, entier: z.entier === true || undefined, fixe: z.fixe === true || undefined, ...enveloppe(z) });
    }); if (!def.zones.length) throw new Error('vide'); def.enveloppe = enveloppe(o.enveloppe ?? {}); return { def, inconnus };
  }
  if (!o?.reglages || typeof o.reglages !== 'object') throw new Error('contenu'); const r = def.reglages = {};
  for (const [n, v] of Object.entries(o.reglages)) {
    if (Object.hasOwn(PARAMS, n) && fini(v)) r[n] = PARAMS[n].loi === 'entier' ? Math.round(dans(v, PARAMS[n].min, PARAMS[n].max)) : dans(v, PARAMS[n].min, PARAMS[n].max); else if (Object.hasOwn(CHOIX, n) && Object.hasOwn(CHOIX[n], v)) r[n] = v; else if (COCHES.includes(n) && typeof v === 'boolean') r[n] = v;
    else if (Object.hasOwn(EN_PLUS, n) && fini(v)) r[n] = dans(v, ...EN_PLUS[n]); else if (n === 'raide' && typeof v === 'boolean') r.raide = v; else if (n === 'elan' && Array.isArray(v) && fini(v[0]) && fini(v[1])) r.elan = [dans(v[0], -4800, 4800), dans(v[1], .005, 4)]; else inconnus.push(n.slice(0, 30));
  }
  const m = (Array.isArray(o.macros) ? o.macros : []).slice(0, 4).filter((x) => txt(x?.nom, 14) && x.effets && typeof x.effets === 'object').map((x) => ({ nom: txt(x.nom, 14), effets: Object.fromEntries(Object.entries(x.effets).filter(([n, v]) => (Object.hasOwn(PARAMS, n) && fini(v)) || !inconnus.push(n.slice(0, 30))).map(([n, v]) => [n, dans(v, -1, 1)])) })); if (m.length) def.macros = m;
  return { def, inconnus };
}
const enveloppe = (z) => propre(Object.fromEntries([['attaque', 0, 20], ['chute', 0, 30], ['tenue', 0, 1], ['relache', 0, 30]].map(([n, a, b]) => [n, fini(z[n]) ? dans(z[n], a, b) : undefined])));

/** Rend un instrument jouable. Le même, déjà connu, n'est pas remplacé. */
function inscrire(id, def) {
  const deja = sonParId(id); if (deja) { if (def.zones?.every((z) => z.son) && !deja.def.zones?.every((z) => z.son)) deja.def = def; return deja; }
  if (def.reglages) { const m = (def.macros ?? []).map((x) => [x.nom, x.effets]); RECETTES[id] = { niveau: .5, ...def.reglages, macros: [...m, ...COMMUNES.filter(([n]) => !m.some(([x]) => x === n))].slice(0, 4) }; }
  return inscrireSon({ id, nom: def.nom, famille: MIENS, element: null, sorte: def.zones ? 'zones' : 'tenu', synthe: !def.zones, couleur: def.couleur, octave: def.octave, perso: true, present: false, tient: !!def.zones?.some((z) => z.boucle), def });
}

/* ---------- ceux du dossier Instruments ---------- */
let casses = [];
/** Remplace la liste par ce que Windows vient de lire. Renvoie, pour ce qui a été ajouté, les réglages inconnus. */
export function ranger(liste, ajoute = null) {
  for (const s of SONS) if (s.perso) s.present = false; casses = []; const inconnus = [];
  for (const e of liste ?? []) { let r = null; if (!e.erreur) try { r = lire(e.brut); } catch (x) { e.erreur = x.message; } if (e.erreur) { casses.push(e); continue; } const s = inscrire(e.id, r.def); s.present = true; s.haut = e.haut; if (e.haut === ajoute) inconnus.push(...r.inconnus); }
  return [...new Set(inconnus)];
}
export const enPanne = () => casses;
/** Vrai si l'instrument se montre dans les listes : ceux qui ne servent qu'à un projet restent discrets. */
export const montre = (s) => (s.vst ? vstPresent(s.vst.plugin) : !s.perso || s.present);

/** Charge les sons d'un instrument avant sa première note, et les garde avec le projet. */
const attente = new Map();
export async function preparer(s) {
  if (!s?.def?.zones || s.def.zones.every((z) => echantillons.has(z.son))) return; if (!attente.has(s.id)) attente.set(s.id, (async () => {
    const cles = new Map(); for (const f of new Set(s.def.zones.map((z) => z.fichier))) cles.set(f, await garderSon(new Uint8Array(await window.pont.instruments.son(f)), f.split('/').at(-1).replace(/\.[^.]+$/, ''))); s.def = { ...s.def, zones: s.def.zones.map((z) => ({ ...z, son: cles.get(z.fichier) })) };
  })().finally(() => attente.delete(s.id))); await attente.get(s.id);
}

/* ---------- ceux du projet ---------- */
const utilises = () => [...new Set(etat.projet.canaux.map((c) => c.son))].map(sonParId).filter((s) => s?.perso);
export const sonsDesInstruments = () => utilises().flatMap((s) => (s.def.zones ?? []).map((z) => z.son).filter(Boolean));
export const instrumentsDuProjet = () => Object.fromEntries(utilises().map((s) => [s.id, { ...s.def, ...(s.def.zones ? { zones: s.def.zones.map(({ fichier, ...z }) => z) } : {}) }]));
/** À faire avant de lire les canaux d'un projet : ses instruments doivent déjà exister. */
export function reprendreInstruments(l) { for (const [id, brut] of Object.entries(l ?? {}).slice(0, 200)) if (ID.test(id)) try { inscrire(id, lire(brut).def); } catch (e) { console.info(id, e.message); } }
