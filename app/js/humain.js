// Rendre un jeu moins mécanique : chaque note bouge d'un rien, dans le temps, en force et en durée, comme sous des doigts.
import { borne, arrondi, vitesse, longueur, valider, quand, JEU, PAS, MESURE } from './modele.js';
import { t } from './langue.js';
import { $, creer, fiche, curseur, fermerMenu, avis } from './ui.js';
import { preferences, garderPreferences, HUMAIN } from './preferences.js';

const CHAMPS = ['t', 'v', 'd'], copie = (n) => ({ t: n.t, v: n.v, d: n.d });
const tirages = new WeakMap(); // note → { avant, apres, z, niveaux } : rouvrir la fenêtre repart des notes d'origine, au lieu d'ajouter du hasard au hasard
let encours = null;
quand('projet', () => { if (encours) { encours.perdu = true; fermerMenu(); } }); // annulé ou autre projet : ces notes n'existent plus

/** Échap, quand la fenêtre est ouverte mais que le clavier est ailleurs. */
export const annulerHumain = () => { if (!encours) return false; encours.annuler(); return true; };

/** Un nombre entre -1 et 1, plus souvent près de zéro. */
const hasard = () => borne(Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random()) / 2, -1, 1);

/** Prépare des notes d'un même son. `toutes` : les notes de ce son, pour ne jamais en faire se chevaucher ; `fin` : la longueur du motif. */
export function preparer(notes, toutes, fin) {
  const avant = new Map(toutes.map((n) => { const o = notes.includes(n) && tirages.get(n); return [n, o ? Object.fromEntries(CHAMPS.map((c) => [c, o.apres[c] === n[c] ? o.avant[c] : n[c]])) : copie(n)]; }));
  const ordre = [...avant].sort((a, b) => a[1].t - b[1].t), groupes = new Map(), z = new Map();
  // un accord, même égrené, est un seul geste : moins d'un 1/64 entre deux notes
  let groupe = 0; ordre.forEach(([n, a], i) => { if (i && a.t - ordre[i - 1][1].t >= PAS / 4) groupe++; groupes.set(n, groupe); });
  /** Jusqu'où une note peut aller sans passer devant sa voisine (la même touche, ou un autre geste). */
  const marge = (n, a) => { let e = Infinity; for (const [b, x] of avant) if (b !== n && (b.k === n.k || groupes.get(b) !== groupes.get(n))) { const d = Math.abs(x.t - a.t); if (d && d < e) e = d; } return Math.min(JEU, .35 * e); };
  /** Première note qui commence quand celle-ci finit (et ses voisines, qui peuvent passer devant). */
  const apres = (bout) => { let a = 0, b = ordre.length; while (a < b) { const m = (a + b) >> 1; if (ordre[m][1].t < bout - 1e-6) a = m + 1; else b = m; } const l = []; for (let i = a; i < ordre.length && ordre[i][1].t <= ordre[a][1].t + 2 * JEU; i++) l.push(ordre[i][0]); return l; };
  const infos = new Map(notes.map((n) => { const a = avant.get(n); return [n, { a, marge: marge(n, a), suite: apres(a.t + a.d) }]; }));
  /** Un nouveau hasard. Les notes d'un accord bougent ensemble, à peine égrenées. */
  const tirer = (garder) => { const commun = new Map(); for (const n of notes) { const o = garder && tirages.get(n), g = groupes.get(n); if (o && o.apres.t === n.t) { z.set(n, o.z); continue; } if (!commun.has(g)) commun.set(g, hasard()); z.set(n, { t: borne(.85 * commun.get(g) + .5 * hasard(), -1, 1), v: hasard(), d: hasard() }); } };
  /** Remet les notes d'origine, puis les bouge selon les niveaux. Tout à zéro : exactement les notes d'origine. */
  const appliquer = (niveaux) => {
    for (const n of notes) {
      const { a, marge } = infos.get(n), x = z.get(n); let e = x.t * niveaux.temps * JEU; if (a.t % MESURE === 0) e = Math.abs(e) / 2; // le premier temps reste solide, et jamais en avance : un clip coupé sur la mesure ne perd pas sa première note
      n.t = niveaux.temps ? arrondi(borne(a.t + borne(e, -marge, marge), Math.floor(a.t / MESURE) * MESURE, fin - 1)) : a.t; n.v = niveaux.force ? borne(Math.round((a.v + x.v * niveaux.force) * 1000) / 1000, .02, 1) : a.v;
    }
    for (const n of notes) { const { a, suite } = infos.get(n), d = Math.min(a.d * (1 + z.get(n).d * niveaux.duree), a.t + a.d + JEU - n.t, ...suite.map((b) => b.t - n.t)); n.d = d === a.d ? d : Math.max(1 / 64, arrondi(d)); }
  };
  const retenir = (niveaux) => { for (const n of notes) tirages.set(n, { avant: infos.get(n).a, apres: copie(n), z: z.get(n), niveaux: { ...niveaux } }); };
  tirer(true); return { tirer, appliquer, retenir };
}

/** La petite fenêtre du piano roll (touche H). Tout s'entend et se voit tout de suite ; Échap rend les notes comme avant. */
export function ouvrirHumain(piano) {
  if (encours) return encours.varier();
  const { canal, motif } = piano, fin = canal ? longueur(motif) : 0, toutes = piano.notes, choisies = [...piano.choix].filter((n) => n.t < fin), notes = choisies.length ? choisies : toutes.filter((n) => n.t < fin);
  if (!notes.length) return avis(t('Pose d’abord des notes dans le piano roll.'));
  const depart = notes.map((n) => [n, copie(n)]), anciens = notes.map((n) => tirages.get(n)?.niveaux), niveaux = { ...(anciens.every((x) => x && JSON.stringify(x) === JSON.stringify(anciens[0])) ? anciens[0] : preferences.humain) };
  const jeu = preparer(notes, toutes, fin), appliquer = () => { jeu.appliquer(niveaux); piano.vue.invalider(); }, varier = () => { jeu.tirer(); appliquer(); };
  const ligne = (nom, champ, max, texte) => curseur({ nom: t(nom), min: 0, max, pas: max / 100, depart: HUMAIN[champ], lire: () => niveaux[champ], ecrire: (v) => { niveaux[champ] = v; appliquer(); }, finir: () => {}, texte });
  const pourcent = (v) => (v ? t('± {n} %', { n: Math.round(v * 100) }) : t('Aucun'));
  const moi = encours = { varier, perdu: false, annule: false, annuler: () => { moi.annule = true; fermerMenu(); } };
  // le haut de la fenêtre (lecture, tempo) reste utilisable sans la fermer
  const boite = fiche({ getBoundingClientRect: () => $('#panneau-piano').getBoundingClientRect(), contains: (x) => !!x.closest?.('#barre') }, t('Rendre plus humain'),
    creer('p', {}, choisies.length ? t(notes.length > 1 ? '{n} notes choisies' : '1 note choisie', { n: notes.length }) : t('Toutes les notes de « {nom} »', { nom: canal.nom })),
    ligne('Décalage', 'temps', 1, (v) => (v ? t('± {n} ms', { n: Math.round(v * JEU / vitesse() * 1000) }) : t('Aucun'))), ligne('Force', 'force', .3, pourcent), ligne('Durée', 'duree', .2, pourcent),
    creer('div', { class: 'boutons-fiche' }, creer('button', { class: 'petit', 'data-humain': 'varier', 'data-aide': 'Un autre hasard, avec les mêmes niveaux (H)', onclick: varier }, t('Autre variation')), creer('span'), creer('button', { class: 'petit', 'data-humain': 'annuler', onclick: moi.annuler }, t('Annuler')), creer('button', { class: 'petit principal', 'data-humain': 'garder', onclick: () => fermerMenu() }, t('Appliquer'))));
  boite.classList.add('fiche-humain'); boite.echap = () => { moi.annule = true; }; boite.quandFerme = () => {
    encours = null; if (moi.perdu) return;
    if (moi.annule) for (const [n, x] of depart) Object.assign(n, x); else { jeu.retenir(niveaux); preferences.humain = niveaux; garderPreferences(); }
    piano.vue.invalider(); valider('notes');
  };
  boite.addEventListener('keydown', (e) => { if (e.ctrlKey || e.altKey || e.metaKey) return; const c = e.key.toLowerCase(); if (c === 'escape') moi.annule = true; else if (c === 'h' && !e.repeat) varier(); else if (c === 'enter' && !e.target.matches('button')) fermerMenu(); }, true);
  // au-dessus du panneau quand il y a la place : les notes restent visibles
  const p = $('#panneau-piano').getBoundingClientRect(), h = boite.offsetHeight, l = boite.offsetWidth, dessus = p.top - h - 8 >= 60;
  boite.style.top = `${dessus ? p.top - h - 8 : Math.min(p.top + 84, innerHeight - h - 8)}px`; boite.style.left = `${borne(dessus ? p.left + 74 : p.right - l - 24, 8, innerWidth - l - 8)}px`;
  appliquer(); $('input', boite).focus({ preventScroll: true });
}
