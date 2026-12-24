// Le projet en cours, ses règles et l'historique d'annulation.
// Temps mesuré en « ticks » : 96 par temps, donc 24 par pas et 384 par mesure (4/4).
import { SONS, sonParId } from './sons.js';
import { t, EN } from './langue.js';

export const PAS = 24, TEMPS = 96, MESURE = 384, RACINE = 60;
export const TOUCHE_MIN = 12, TOUCHE_MAX = 107, MESURES_MAX = 64, PISTES = 24;
export const COULEURS = ['#FF7A6B', '#FFA24B', '#F5CF4E', '#8BD769', '#45D1A8', '#4CC3F0', '#6C9BFF', '#A688FF', '#F083D2', '#C9B79C'];

export const borne = (v, a, b) => Math.min(b, Math.max(a, v));
export const identifiant = () => crypto.randomUUID().slice(0, 8);
export const nomNote = (k) => ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][k % 12] + Math.floor(k / 12);

/* ---------- messages entre les vues ---------- */
const abonnes = new Map();
export function quand(types, fn) { for (const t of types.split(' ')) (abonnes.get(t) ?? abonnes.set(t, new Set()).get(t)).add(fn); }
export function signaler(...types) { const vus = new Set(); for (const t of types) for (const fn of abonnes.get(t) ?? []) if (!vus.has(fn)) { vus.add(fn); fn(t); } }

/* ---------- fabrication ---------- */
export function nouveauCanal(idSon, extra = {}) {
  const s = sonParId(idSon);
  return { id: identifiant(), son: idSon, nom: t(s?.nom ?? 'Son'), couleur: s?.couleur ?? COULEURS[9], volume: .8, pan: 0, muet: false, solo: false, ...extra };
}
export const nouveauMotif = (nom, couleur, mesures = 1) => ({ id: identifiant(), nom, couleur, mesures, notes: {} });
export const nouvellePiste = (n) => ({ id: identifiant(), nom: t('Piste {n}', { n }), muet: false, solo: false });

export function projetVide() {
  return {
    format: 2, nom: t('Sans titre'), tempo: 120, swing: 0, maitre: .8,
    canaux: ['kick', 'clap', 'hat', 'snare', 'b808', 'piano'].map((s) => nouveauCanal(s)),
    motifs: [nouveauMotif(t('Motif {n}', { n: 1 }), COULEURS[6])],
    pistes: Array.from({ length: PISTES }, (_, i) => nouvellePiste(i + 1)),
    clips: [],
    boucle: { active: false, debut: 0, fin: 4 * MESURE },
  };
}

/* ---------- état ---------- */
export const etat = { projet: projetVide(), motif: null, canal: null, mode: 'motif', onglet: 'rack', chemin: null, modifie: false };
export const echantillons = new Map(); // id → { nom, octets, tampon } : trop lourds pour l'historique

export const motifActif = () => etat.projet.motifs.find((m) => m.id === etat.motif) ?? etat.projet.motifs[0];
export const canalActif = () => etat.projet.canaux.find((c) => c.id === etat.canal) ?? etat.projet.canaux[0] ?? null;
export const motifParId = (id) => etat.projet.motifs.find((m) => m.id === id);
export const longueur = (m) => m.mesures * MESURE;
export const notesDe = (m, canal) => m.notes[canal] ?? (m.notes[canal] = []);
export const finMorceau = () => Math.max(MESURE, ...etat.projet.clips.map((c) => Math.ceil((c.t + c.d) / MESURE) * MESURE));

/** Un canal s'affiche en pas tant que ses notes tiennent toutes sur la grille, à la hauteur d'origine. */
export const enPas = (notes) => !notes || notes.every((n) => n.k === RACINE && n.d === PAS && n.t % PAS === 0);

/* ---------- historique ---------- */
let courant = '', passe = [], futur = [];
export const historique = { peutAnnuler: () => passe.length > 0, peutRefaire: () => futur.length > 0 };

function reparer() {
  if (!etat.projet.motifs.some((m) => m.id === etat.motif)) etat.motif = etat.projet.motifs[0].id;
  if (!etat.projet.canaux.some((c) => c.id === etat.canal)) etat.canal = etat.projet.canaux[0]?.id ?? null;
}
/** À appeler à la fin de chaque geste : enregistre une étape d'annulation si quelque chose a changé. */
export function valider(...types) {
  reparer();
  const s = JSON.stringify(etat.projet);
  if (s !== courant) {
    passe.push(courant); if (passe.length > 150) passe.shift();
    courant = s; futur = []; etat.modifie = true;
    signaler(...types, 'historique');
  } else if (types.length) signaler(...types);
}
function restaurer(de, vers) {
  if (!de.length) return false;
  vers.push(courant); const { nom } = etat.projet;
  etat.projet = traduireNoms(JSON.parse(de.pop())); etat.projet.nom = nom; courant = JSON.stringify(etat.projet); // le nom du projet ne s'annule pas
  etat.modifie = true; reparer();
  signaler('projet', 'historique');
  return true;
}
export function nommer(nom) { etat.projet.nom = nom.slice(0, 60); courant = JSON.stringify(etat.projet); etat.modifie = true; signaler('historique'); }
/** Les noms donnés par l'application suivent la langue ; ceux que l'on a choisis ne changent pas. */
function traduireNoms(p) {
  const numero = (x, formes, cle) => { const n = x.nom.match(formes)?.[1]; if (n) x.nom = t(cle, { n }); };
  for (const m of p.motifs) numero(m, /^(?:Motif|Pattern) (\d+)$/, 'Motif {n}'); for (const x of p.pistes) numero(x, /^(?:Piste|Track) (\d+)$/, 'Piste {n}');
  for (const c of p.canaux) { const s = sonParId(c.son); if (s && (c.nom === s.nom || c.nom === EN[s.nom])) c.nom = t(s.nom); }
  if (['Sans titre', 'Untitled'].includes(p.nom)) p.nom = t('Sans titre'); return p;
}
export function langueChangee() { traduireNoms(etat.projet); courant = JSON.stringify(etat.projet); signaler('langue'); }
export const annuler = () => restaurer(passe, futur);
export const refaire = () => restaurer(futur, passe);

export function charger(projet, { chemin = null, modifie = false } = {}) {
  etat.projet = verifier(projet); etat.chemin = chemin; etat.modifie = modifie;
  etat.motif = etat.projet.motifs[0].id; etat.canal = etat.projet.canaux[0]?.id ?? null;
  courant = JSON.stringify(etat.projet); passe = []; futur = [];
  signaler('projet', 'historique');
}

/** Remet d'aplomb un projet lu dans un fichier : valeurs hors limites, liens cassés, champs manquants. */
export function verifier(p) {
  if (!p || typeof p !== 'object' || !Array.isArray(p.canaux) || !Array.isArray(p.motifs)) throw new Error('Ce fichier n’est pas un projet Nexus Music.');
  const nb = (v, d, a, b) => (Number.isFinite(v) ? borne(v, a, b) : d);
  const txt = (v, d) => (typeof v === 'string' && v.trim() ? v.slice(0, 60) : d);
  const couleur = (v, d) => (/^#[0-9a-f]{6}$/i.test(v) ? v : d);
  const cle = (v) => (typeof v === 'string' && /^[\w-]{1,64}$/.test(v) ? v : identifiant());
  const canaux = p.canaux.filter((c) => c && typeof c === 'object').map((c) => ({
    id: cle(c.id), son: SONS.some((s) => s.id === c.son) || /^fichier:[0-9a-f]{40}$/.test(c.son) ? c.son : 'kick', nom: txt(c.nom, t('Son')), couleur: couleur(c.couleur, COULEURS[0]),
    volume: nb(c.volume, .8, 0, 1.25), pan: nb(c.pan, 0, -1, 1), muet: !!c.muet, solo: !!c.solo,
  }));
  const motifs = p.motifs.filter((m) => m && typeof m === 'object').map((m, i) => {
    const notes = {};
    for (const c of canaux) {
      const l = Array.isArray(m.notes?.[c.id]) ? m.notes[c.id].filter((n) => n && Number.isFinite(n.t) && Number.isFinite(n.k)) : [];
      if (l.length) notes[c.id] = l.map((n) => ({ t: Math.max(0, Math.round(n.t)), d: Math.max(1, Math.round(nb(n.d, PAS, 1, 1e6))), k: Math.round(borne(n.k, TOUCHE_MIN, TOUCHE_MAX)), v: nb(n.v, .8, .02, 1) }));
    }
    return { id: cle(m.id), nom: txt(m.nom, t('Motif {n}', { n: i + 1 })), couleur: couleur(m.couleur, COULEURS[i % 10]), mesures: Math.round(nb(m.mesures, 1, 1, MESURES_MAX)), notes };
  });
  if (!motifs.length) motifs.push(nouveauMotif(t('Motif {n}', { n: 1 }), COULEURS[6]));
  const pistes = (Array.isArray(p.pistes) ? p.pistes : []).filter((x) => x && typeof x === 'object').map((x, i) => ({ id: cle(x.id), nom: txt(x.nom, t('Piste {n}', { n: i + 1 })), muet: !!x.muet, solo: !!x.solo }));
  // les projets d'avant avaient 8 pistes : ils passent à 24, ensuite on respecte le nombre choisi
  while (pistes.length < (p.format >= 2 ? 1 : PISTES)) pistes.push(nouvellePiste(pistes.length + 1));
  const clips = (Array.isArray(p.clips) ? p.clips : []).filter((c) => c && motifs.some((m) => m.id === c.motif) && pistes.some((x) => x.id === c.piste) && Number.isFinite(c.t) && Number.isFinite(c.d))
    .map((c) => ({ id: cle(c.id), motif: c.motif, piste: c.piste, t: Math.max(0, Math.round(c.t)), d: Math.max(1, Math.round(c.d)), o: Math.max(0, Math.round(nb(c.o, 0, 0, 1e7))) }));
  const debut = Math.round(nb(p.boucle?.debut, 0, 0, 1e7)), fin = Math.round(nb(p.boucle?.fin, 4 * MESURE, 0, 1e7));
  return traduireNoms({
    format: 2, nom: txt(p.nom, t('Sans titre')), tempo: nb(p.tempo, 120, 40, 260), swing: nb(p.swing, 0, 0, 1), maitre: nb(p.maitre, .8, 0, 1.25),
    canaux, motifs, pistes, clips, boucle: { active: !!p.boucle?.active, debut, fin: Math.max(debut + PAS, fin) },
  });
}

/* ---------- actions partagées ---------- */
export function basculerPas(m, canal, pas, allumer, v = .8) {
  const l = notesDe(m, canal), t = pas * PAS, i = l.findIndex((n) => n.t === t);
  if (allumer && i < 0) l.push({ t, d: PAS, k: RACINE, v });
  if (!allumer && i >= 0) l.splice(i, 1);
}

/** Change la longueur d'un motif ; les clips qui le jouaient en entier suivent, sans recouvrir le clip d'après. */
export function changerMesures(m, mesures) {
  const avant = longueur(m); m.mesures = borne(Math.round(mesures), 1, MESURES_MAX);
  const apres = longueur(m);
  for (const c of etat.projet.clips) if (c.motif === m.id && c.o === 0 && c.d === avant) {
    const suivant = Math.min(...etat.projet.clips.filter((x) => x !== c && x.piste === c.piste && x.t >= c.t + Math.min(avant, apres)).map((x) => x.t), Infinity);
    c.d = Math.min(apres, suivant - c.t);
  }
}

export function ajouterMotif(modele) {
  const p = etat.projet;
  let n = p.motifs.length + 1; while (p.motifs.some((m) => m.nom === t('Motif {n}', { n }))) n++;
  const libre = COULEURS.find((c) => !p.motifs.some((m) => m.couleur === c)) ?? COULEURS[n % 10];
  const m = nouveauMotif(modele ? t('{nom} (copie)', { nom: modele.nom }) : t('Motif {n}', { n }), libre, modele?.mesures ?? 1);
  if (modele) m.notes = structuredClone(modele.notes);
  p.motifs.splice(modele ? p.motifs.indexOf(modele) + 1 : p.motifs.length, 0, m);
  etat.motif = m.id;
  return m;
}
export function supprimerMotif(m) {
  const p = etat.projet;
  p.clips = p.clips.filter((c) => c.motif !== m.id);
  p.motifs = p.motifs.filter((x) => x !== m);
  if (!p.motifs.length) p.motifs.push(nouveauMotif(t('Motif {n}', { n: 1 }), COULEURS[6]));
}
export function supprimerCanal(c) {
  etat.projet.canaux = etat.projet.canaux.filter((x) => x !== c);
  for (const m of etat.projet.motifs) delete m.notes[c.id];
}
