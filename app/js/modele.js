// Le projet en cours, ses règles et l'historique d'annulation.
// Temps mesuré en « ticks » : 96 par temps, donc 24 par pas et 384 par mesure (4/4).
import { rangerMarques } from './surligner.js';
import { SONS, sonParId } from './sons.js';
import { estSynthe, valeur, syntheLu } from './synthe.js';
import { autoLu, cibleExiste } from './automation.js';
import { t, formes, numero } from './langue.js';

export const PAS = 24, TEMPS = 96, MESURE = 384, RACINE = 60;
export const TOUCHE_MIN = 12, TOUCHE_MAX = 107, MESURES_MAX = 64, PISTES = 24;
export const COULEURS = ['#D9736A', '#D9935A', '#CBAE58', '#7FB077', '#55AB98', '#559FC2', '#6A8FDB', '#9480D2', '#C27DAF', '#A79C8B'];
const ANCIENNES = ['#FF7A6B', '#FFA24B', '#F5CF4E', '#8BD769', '#45D1A8', '#4CC3F0', '#6C9BFF', '#A688FF', '#F083D2', '#C9B79C']; // couleurs d'avant la version 0.6
/** Les positions tombent sur des 64es de tick (moins d'un dixième de milliseconde) : fin, et toujours exact en mémoire. */
export const arrondi = (v) => Math.round(v * 64) / 64;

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
  return { id: identifiant(), son: idSon, nom: t(s?.nom ?? 'Son'), couleur: s?.couleur ?? COULEURS[9], volume: 1, pan: 0, muet: false, solo: false, effets: [], ...(s?.synthe ? { synthe: {} } : {}), ...(s?.vst ? { vst: { id: identifiant(), ...s.vst } } : {}), ...extra };
}
/** Réglages d'un instrument, tournés dans sa page. Zéro partout : le son tel qu'il est. [mini, maxi] */
export const REGLAGES = { octave: [-3, 3], attaque: [0, 1], relache: [-1, 1], brillance: [-1, 1], vibrato: [0, 1], reverb: [0, 1], echo: [0, 1] };
const PARTAGES = new Set(['octave', 'brillance', 'reverb', 'echo', 'sature', 'choeur']); // un synthé a les siens ; son moteur s'occupe des autres
export const reglage = (c, nom) => (estSynthe(c) ? (PARTAGES.has(nom) ? valeur(c, nom) : 0) : c.reglages?.[nom] ?? 0);
/** Donne un autre son à un canal. Un synthé arrive toujours avec ses réglages d'origine, un instrument VST avec un plugin tout neuf. */
export function changerSon(c, son) { c.son = son; const s = sonParId(son); if (s?.vst) c.vst = { id: identifiant(), ...s.vst }; else delete c.vst; if (estSynthe(c)) c.synthe = {}; else delete c.synthe; }
export function regler(c, nom, v) { const r = { ...c.reglages, [nom]: v }; if (!v) delete r[nom]; if (Object.keys(r).length) c.reglages = r; else delete c.reglages; }
export const nouveauMotif = (nom, couleur, mesures = 1) => ({ id: identifiant(), nom, couleur, mesures, notes: {} });
/** Le volume et la position d'une piste règlent ses clips audio ; les motifs ont ceux de leurs sons. Ses effets s'appliquent à tout ce qu'elle joue ; ceux d'un son le suivent sur toutes les pistes. */
export const nouvellePiste = (n) => ({ id: identifiant(), nom: t('Piste {n}', { n }), couleur: null, muet: false, solo: false, volume: 1, pan: 0, effets: [] });

export function projetVide() {
  return {
    format: 2, nom: t('Sans titre'), tempo: 120, swing: 0, maitre: .8,
    canaux: ['kick', 'clap', 'hat', 'snare', 'b808', 'piano'].map((s) => nouveauCanal(s)),
    motifs: [nouveauMotif(t('Motif {n}', { n: 1 }), COULEURS[6])],
    pistes: Array.from({ length: PISTES }, (_, i) => nouvellePiste(i + 1)),
    clips: [],
    boucle: { active: false, debut: 0, fin: 4 * MESURE },
    paroles: { texte: '', marques: [] }, // marques : passages surlignés { a, b, c }
  };
}

/* ---------- état ---------- */
export const etat = { projet: projetVide(), motif: null, canal: null, mode: 'motif', chemin: null, modifie: false };
export const echantillons = new Map(); // id → { nom, octets, tampon } : trop lourds pour l'historique
export const reglagesEffets = new Map(); // effet → réglages de son plugin, en base64 : gardés à part eux aussi

export const motifActif = () => etat.projet.motifs.find((m) => m.id === etat.motif) ?? etat.projet.motifs[0];
export const canalActif = () => etat.projet.canaux.find((c) => c.id === etat.canal) ?? etat.projet.canaux[0] ?? null;
export const motifParId = (id) => etat.projet.motifs.find((m) => m.id === id);
export const longueur = (m) => m.mesures * MESURE;
export const pisteParId = (id) => etat.projet.pistes.find((x) => x.id === id);
/** Une piste ou un son : les deux portent des effets. */
export const porteurParId = (id) => pisteParId(id) ?? etat.projet.canaux.find((c) => c.id === id);
/** Tous les plugins du projet, et à qui ils sont. Celui d'un son peut être l'instrument lui-même. */
export const pluginsDuProjet = (p = etat.projet) => [...p.pistes.flatMap((x) => x.effets.map((e) => ({ e, porteur: x, canal: false, instrument: false }))), ...p.canaux.flatMap((c) => [...(c.vst ? [{ e: c.vst, porteur: c, canal: true, instrument: true }] : []), ...c.effets.map((e) => ({ e, porteur: c, canal: true, instrument: false }))])];
export const vitesse = (p = etat.projet) => p.tempo * TEMPS / 60; // ticks par seconde
/** Un clip joue un motif ou un fichier audio. L'audio se mesure en secondes (o : début dans le fichier, s : durée) ; sa longueur en ticks suit le tempo. */
export const estAudio = (c) => !!c.audio;
export function changerTempo(v) { etat.projet.tempo = v; for (const c of etat.projet.clips) if (c.audio) c.d = c.s * vitesse(); }
export const nouveauClipAudio = (cle, nom, piste, t, s, extra = {}) => ({ id: identifiant(), audio: cle, nom, couleur: COULEURS[5], piste, t: arrondi(t), d: s * vitesse(), o: 0, s, v: 1, fi: 0, fo: 0, ...extra });
export const notesDe = (m, canal) => m.notes[canal] ?? (m.notes[canal] = []);
/** Une automation ne fait pas de son : elle n'allonge pas le morceau. */
export const finMorceau = () => Math.max(MESURE, ...etat.projet.clips.filter((c) => !c.auto).map((c) => Math.ceil((c.t + c.d) / MESURE) * MESURE));
/** Une copie d'un clip, avec ses propres points si c'est une automation. */
export const copieClip = (c, extra = {}) => ({ ...c, ...(c.pts ? { pts: structuredClone(c.pts) } : {}), id: identifiant(), ...extra });

/** De combien une note rendue plus humaine peut s'écarter de sa place, en ticks. Moins qu'un 1/64 : une note calée exprès entre deux pas n'est jamais prise pour un pas. */
export const JEU = 5.5;
export const pasDe = (n) => Math.round(n.t / PAS);
/** Un canal s'affiche en pas tant que ses notes tiennent sur la grille, une par pas, à la hauteur d'origine ; un petit décalage humain ne compte pas. */
export const enPas = (notes) => !notes || (notes.every((n) => n.k === RACINE && Math.abs(n.d - PAS) <= JEU && Math.abs(n.t - pasDe(n) * PAS) <= JEU) && new Set(notes.map(pasDe)).size === notes.length);

/* ---------- historique ---------- */
let courant = '', passe = [], futur = [];
export const historique = { peutAnnuler: () => passe.length > 0, peutRefaire: () => futur.length > 0 };

function reparer() {
  if (!etat.projet.motifs.some((m) => m.id === etat.motif)) etat.motif = etat.projet.motifs[0].id;
  if (!etat.projet.canaux.some((c) => c.id === etat.canal)) etat.canal = etat.projet.canaux[0]?.id ?? null;
  if (etat.projet.clips.some((c) => c.auto && !cibleExiste(c.auto))) etat.projet.clips = etat.projet.clips.filter((c) => !c.auto || cibleExiste(c.auto)); // le son, la piste ou le plugin réglé n'existe plus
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
  vers.push(courant); const { nom, paroles } = etat.projet;
  etat.projet = traduireNoms(JSON.parse(de.pop())); Object.assign(etat.projet, { nom, paroles }); courant = JSON.stringify(etat.projet); // le nom du projet et les paroles, qui ont leur propre historique, ne s'annulent pas
  etat.modifie = true; reparer();
  signaler('projet', 'historique');
  return true;
}
export function nommer(nom) { etat.projet.nom = nom.slice(0, 60); courant = JSON.stringify(etat.projet); etat.modifie = true; signaler('historique'); }
/** Les paroles s'annulent dans leur panneau, pas avec la musique. */
export function ecrireParoles(p) { etat.projet.paroles = p; courant = JSON.stringify(etat.projet); etat.modifie = true; signaler('historique'); }
/** Les noms donnés par l'application suivent la langue ; ceux que l'on a choisis ne changent pas. */
function traduireNoms(p) {
  for (const [l, cle] of [[p.motifs, 'Motif {n}'], [p.pistes, 'Piste {n}']]) for (const x of l) { const n = numero(x.nom, cle); if (n) x.nom = t(cle, { n }); }
  for (const c of p.canaux) { const s = sonParId(c.son); if (s && formes(s.nom).includes(c.nom)) c.nom = t(s.nom); }
  if (formes('Sans titre').includes(p.nom)) p.nom = t('Sans titre'); return p;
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

function reglagesLus(r) { const x = {}; for (const [n, [a, b]] of Object.entries(REGLAGES)) if (Number.isFinite(r?.[n])) { const v = borne(n === 'octave' ? Math.round(r[n]) : r[n], a, b); if (v) x[n] = v; } return Object.keys(x).length ? { reglages: x } : {}; }
/** Remet d'aplomb un projet lu dans un fichier : valeurs hors limites, liens cassés, champs manquants. */
export function verifier(p) {
  if (!p || typeof p !== 'object' || !Array.isArray(p.canaux) || !Array.isArray(p.motifs)) throw new Error('Ce fichier n’est pas un projet Nexus Music.');
  const nb = (v, d, a, b) => (Number.isFinite(v) ? borne(v, a, b) : d);
  const txt = (v, d) => (typeof v === 'string' && v.trim() ? v.slice(0, 60) : d);
  const couleur = (v, d) => (/^#[0-9a-f]{6}$/i.test(v) ? COULEURS[ANCIENNES.indexOf(v.toUpperCase())] ?? v : d);
  const cle = (v) => (typeof v === 'string' && /^[\w-]{1,64}$/.test(v) ? v : identifiant());
  const plugin = (v) => typeof v === 'string' && v.length > 0 && v.length < 260, effets = (l) => (Array.isArray(l) ? l : []).filter((e) => e && plugin(e.plugin)).slice(0, 8).map((e) => ({ id: cle(e.id), plugin: e.plugin, nom: txt(e.nom, 'Plugin'), actif: e.actif !== false }));
  const vst = (c) => typeof c.son === 'string' && c.son.startsWith('vst:') && plugin(c.vst?.plugin);
  const canaux = p.canaux.filter((c) => c && typeof c === 'object').map((c) => ({
    id: cle(c.id), son: vst(c) ? `vst:${c.vst.plugin}` : SONS.some((s) => s.id === c.son && !s.vst) || /^fichier:[0-9a-f]{40}$/.test(c.son) ? c.son : 'kick', nom: txt(c.nom, t('Son')), couleur: couleur(c.couleur, COULEURS[0]),
    volume: nb(c.volume, .8, 0, 1.25), pan: nb(c.pan, 0, -1, 1), muet: !!c.muet, solo: !!c.solo, effets: effets(c.effets), ...(vst(c) ? { vst: { id: cle(c.vst.id), plugin: c.vst.plugin, nom: txt(c.vst.nom, 'Plugin') } } : {}), ...(sonParId(c.son)?.synthe ? syntheLu(c) : reglagesLus(c.reglages)),
  }));
  const motifs = p.motifs.filter((m) => m && typeof m === 'object').map((m, i) => {
    const notes = {};
    for (const c of canaux) {
      const l = Array.isArray(m.notes?.[c.id]) ? m.notes[c.id].filter((n) => n && Number.isFinite(n.t) && Number.isFinite(n.k)) : [];
      if (l.length) notes[c.id] = l.map((n) => ({ t: Math.max(0, arrondi(n.t)), d: Math.max(1 / 64, arrondi(nb(n.d, PAS, 0, 1e6))), k: Math.round(borne(n.k, TOUCHE_MIN, TOUCHE_MAX)), v: nb(n.v, .8, .02, 1) }));
    }
    return { id: cle(m.id), nom: txt(m.nom, t('Motif {n}', { n: i + 1 })), couleur: couleur(m.couleur, COULEURS[i % 10]), mesures: Math.round(nb(m.mesures, 1, 1, MESURES_MAX)), notes };
  });
  if (!motifs.length) motifs.push(nouveauMotif(t('Motif {n}', { n: 1 }), COULEURS[6]));
  const pistes = (Array.isArray(p.pistes) ? p.pistes : []).filter((x) => x && typeof x === 'object').map((x, i) => ({ id: cle(x.id), nom: txt(x.nom, t('Piste {n}', { n: i + 1 })), couleur: couleur(x.couleur, null), muet: !!x.muet, solo: !!x.solo, volume: nb(x.volume, .8, 0, 1.25), pan: nb(x.pan, 0, -1, 1),
    effets: effets(x.effets) }));
  // les projets d'avant avaient 8 pistes : ils passent à 24, ensuite on respecte le nombre choisi
  while (pistes.length < (p.format >= 2 ? 1 : PISTES)) pistes.push(nouvellePiste(pistes.length + 1));
  const tempo = nb(p.tempo, 120, 40, 260), audio = (c) => typeof c.audio === 'string' && /^fichier:[0-9a-f]{40}$/.test(c.audio) && Number.isFinite(c.s) && c.s > 0;
  const lues = new Map((Array.isArray(p.clips) ? p.clips : []).filter((c) => c?.auto).map((c) => [c, autoLu(c, { canaux, pistes })]));
  const clips = (Array.isArray(p.clips) ? p.clips : []).filter((c) => c && (audio(c) || lues.get(c) || motifs.some((m) => m.id === c.motif)) && pistes.some((x) => x.id === c.piste) && Number.isFinite(c.t) && Number.isFinite(c.d))
    .map((c) => (lues.get(c) ? { id: cle(c.id), ...lues.get(c), nom: txt(c.nom, t('Automation')), couleur: couleur(c.couleur, COULEURS[6]), piste: c.piste, t: Math.max(0, arrondi(c.t)), d: Math.max(1 / 64, arrondi(c.d)) } : audio(c) ? { id: cle(c.id), audio: c.audio, nom: txt(c.nom, t('Son')), couleur: couleur(c.couleur, COULEURS[5]), piste: c.piste, t: Math.max(0, arrondi(c.t)), d: c.s * vitesse({ tempo }), o: nb(c.o, 0, 0, 1e6), s: c.s, v: nb(c.v, 1, 0, 2), fi: nb(c.fi, 0, 0, c.s), fo: nb(c.fo, 0, 0, c.s) }
      : { id: cle(c.id), motif: c.motif, piste: c.piste, t: Math.max(0, arrondi(c.t)), d: Math.max(1 / 64, arrondi(c.d)), o: Math.max(0, arrondi(nb(c.o, 0, 0, 1e7))) }));
  const texte = typeof p.paroles?.texte === 'string' ? p.paroles.texte.replace(/\r\n?/g, '\n').slice(0, 100000) : '', marques = (Array.isArray(p.paroles?.marques) ? p.paroles.marques : []).filter((m) => m && Number.isInteger(m.a) && Number.isInteger(m.b) && /^#[0-9a-f]{6}$/i.test(m.c));
  const debut = arrondi(nb(p.boucle?.debut, 0, 0, 1e7)), fin = arrondi(nb(p.boucle?.fin, 4 * MESURE, 0, 1e7));
  return traduireNoms({
    format: 2, nom: txt(p.nom, t('Sans titre')), tempo, swing: nb(p.swing, 0, 0, 1), maitre: nb(p.maitre, .8, 0, 1.25),
    canaux, motifs, pistes, clips, boucle: { active: !!p.boucle?.active, debut, fin: Math.max(debut + 1 / 64, fin) }, paroles: { texte, marques: rangerMarques(marques, texte.length) },
  });
}

/* ---------- actions partagées ---------- */
export function basculerPas(m, canal, pas, allumer, v = .8) {
  const l = notesDe(m, canal), i = l.findIndex((n) => pasDe(n) === pas);
  if (allumer && i < 0) l.push({ t: pas * PAS, d: PAS, k: RACINE, v });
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
/** Coupe un clip en deux au tick t ; renvoie le morceau de droite. */
export function trancherClip(c, t) {
  if (t <= c.t || t >= c.t + c.d) return null; const fin = c.t + c.d, droite = copieClip(c, { t, d: fin - t });
  if (c.audio) { const x = (t - c.t) / vitesse(); droite.o = c.o + x; droite.s = c.s - x; droite.fi = 0; droite.fo = Math.min(c.fo, droite.s); c.s = x; c.fo = 0; c.fi = Math.min(c.fi, x); c.d = x * vitesse(); } else if (c.auto) { droite.o = c.o + t - c.t; c.d = t - c.t; } else { droite.o = (c.o + t - c.t) % longueur(motifParId(c.motif)); c.d = t - c.t; }
  etat.projet.clips.push(droite); return droite;
}
/** Libère un passage d'une piste pour une nouvelle prise : l'audio qui s'y trouvait est raccourci, comme dans BandLab. */
export function degager(piste, debut, fin) {
  const p = etat.projet; for (const c of p.clips.filter((x) => x.audio && x.piste === piste && x.t < fin && x.t + x.d > debut)) { let reste = c; if (c.t < debut) reste = trancherClip(c, debut); if (reste && reste.t + reste.d > fin) trancherClip(reste, fin); if (reste) p.clips.splice(p.clips.indexOf(reste), 1); }
}

export const instruments = (m) => etat.projet.canaux.filter((c) => m.notes[c.id]?.some((n) => n.t < longueur(m)));
/** Remplace un motif par un motif par son, posés aux mêmes endroits de la playlist sur des pistes voisines. */
export function diviserMotif(m) {
  const p = etat.projet, sons = instruments(m); if (sons.length < 2) return []; const neufs = [];
  for (const c of sons) { let nom = c.nom, n = 2; while (p.motifs.some((x) => x !== m && x.nom === nom) || neufs.some((x) => x.nom === nom)) nom = `${c.nom} ${n++}`; const x = nouveauMotif(nom, c.couleur, m.mesures); x.notes[c.id] = structuredClone(m.notes[c.id]).filter((y) => y.t < longueur(m)); neufs.push(x); }
  for (const piste of p.pistes.filter((x) => p.clips.some((c) => c.motif === m.id && c.piste === x.id))) {
    const clips = p.clips.filter((c) => c.motif === m.id && c.piste === piste.id), rang = p.pistes.indexOf(piste), lignes = [piste];
    for (let i = 1; i < sons.length; i++) { const v = p.pistes[rang + i], libre = v && numero(v.nom, 'Piste {n}') && !v.muet && !v.solo && !v.effets.length && !p.clips.some((c) => c.piste === v.id), l = libre ? v : nouvellePiste(p.pistes.length + 1); if (!libre) p.pistes.splice(rang + i, 0, l); l.nom = sons[i].nom; l.muet = piste.muet; l.solo = piste.solo; lignes.push(l); }
    if (numero(piste.nom, 'Piste {n}')) piste.nom = sons[0].nom; p.clips = p.clips.flatMap((c) => (clips.includes(c) ? neufs.map((x, i) => ({ ...c, id: identifiant(), motif: x.id, piste: lignes[i].id })) : [c]));
  }
  p.motifs.splice(p.motifs.indexOf(m), 1, ...neufs); etat.motif = neufs[0].id; return neufs;
}
/** Une copie d'un son, avec ses propres plugins, réglés pareil. */
export function jumeau(c) { const k = { ...structuredClone(c), id: identifiant(), nom: `${c.nom} 2` }; for (const e of [k.vst, ...k.effets]) if (e) { const r = reglagesEffets.get(e.id); e.id = identifiant(); if (r) reglagesEffets.set(e.id, r); } return k; }
export function supprimerCanal(c) {
  etat.projet.canaux = etat.projet.canaux.filter((x) => x !== c);
  for (const m of etat.projet.motifs) delete m.notes[c.id];
}
