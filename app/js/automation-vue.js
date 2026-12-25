// Clic droit sur un bouton : « Créer une automation ». La courbe se pose dans la playlist, et le bouton la suit pendant la lecture.
import { etat, quand, valider, identifiant, finMorceau, nouvellePiste, pisteParId, pluginsDuProjet, COULEURS, MESURE } from './modele.js';
import { cibleExiste, courseDe, lireCible, reglageMain } from './automation.js';
import { depuis } from './synthe.js';
import { dire } from './page-synthe.js';
import { BOUTONS } from './instruments.js';
import { $$, automates, avis, menu, souris } from './ui.js';
import { decibels } from './decibels.js';
import { t } from './langue.js';

let moteur, playlist, actions, posees = new Set(), bougeait = false, tour = 0;
const pourcent = (v) => t('{n} %', { n: Math.round(v * 100) }), cote = (v) => (Math.abs(v) < .01 ? t('centre') : t(v < 0 ? '{n} % à gauche' : '{n} % à droite', { n: Math.round(Math.abs(v) * 100) }));

/** Ce que vaut un bouton à une hauteur de la courbe, dit comme sur le bouton lui-même. */
export function texteAuto(cible, v) {
  const { genre, id, champ } = lireCible(cible), c = courseDe(cible); if (!c) return pourcent(v); const x = c[0] + v * (c[1] - c[0]), [g, n] = champ.split('.');
  if (champ === 'volume') return decibels(x, genre === 'maitre' ? .8 : 1); if (champ === 'pan') return cote(x); if (g === 's') return dire(n, depuis(n, x), etat.projet.canaux.find((y) => y.id === id)); if (g === 'm') return `${x > 0 ? '+' : ''}${pourcent(x)}`; if (g === 'r') return BOUTONS.find(([y]) => y === n)?.[2](n === 'octave' ? Math.round(x) : x) ?? pourcent(x); return pourcent(x);
}
const clipDe = (cible) => etat.projet.clips.find((c) => c.auto === cible);
/** Pose une courbe à plat, au réglage actuel du bouton, sur une piste libre et sur toute la longueur du morceau. */
export function creerAutomation(cible, bouton, v = reglageMain(cible)) {
  const p = etat.projet; if (v == null || !cibleExiste(cible)) return null; const { genre, id } = lireCible(cible), canal = p.canaux.find((x) => x.id === id), effet = pluginsDuProjet(p).find((x) => x.e.id === id)?.e;
  const prises = new Set(p.clips.map((c) => c.piste)), libre = (x) => !prises.has(x.id) && !x.muet && !x.effets.length, derniere = p.pistes.findLastIndex((x) => prises.has(x.id)); let piste = p.pistes.find((x, i) => i > derniere && libre(x)) ?? p.pistes.find(libre); if (!piste) p.pistes.push(piste = nouvellePiste(p.pistes.length + 1));
  const sons = p.clips.some((c) => !c.auto), d = sons ? finMorceau() : 4 * MESURE, w = Math.round(v * 1e4) / 1e4, nom = t('{nom} – {bouton}', { nom: genre === 'maitre' ? t('Master') : canal?.nom ?? effet?.nom ?? pisteParId(id)?.nom, bouton }).slice(0, 60);
  const c = { id: identifiant(), auto: cible, nom, couleur: canal?.couleur ?? COULEURS[genre === 'effet' ? 7 : genre === 'maitre' ? 6 : 5], piste: piste.id, t: 0, d, o: 0, pts: [{ t: 0, v: w }, { t: d, v: w }], ...(genre === 'effet' ? { b: v } : {}) };
  p.clips.push(c); valider('pistes', 'playlist'); if (sons && !moteur.enLecture) actions.mode('morceau'); playlist.montrer(c);
  avis(t(sons ? 'Automation posée sur « {piste} » : clique sur la courbe pour la dessiner.' : 'Automation posée sur « {piste} ». Pose aussi un motif dans la playlist pour l’entendre.', { piste: piste.nom })); return c;
}
/** Une seule courbe par bouton : s'il en a déjà une, on la montre. */
export function automatiser(cible, bouton, v) { const c = clipDe(cible); if (!c) return creerAutomation(cible, bouton, v); playlist.montrer(c); return c; }
export const automatise = (cible) => posees.has(cible);

function clicDroit(e) {
  const b = e.target.closest?.('[data-cible]') ?? e.target.closest?.('.reglage')?.querySelector('[data-cible]'), cible = b?.dataset.cible; if (!cible || !courseDe(cible)) return; e.preventDefault(); e.stopPropagation();
  const c = clipDe(cible), nom = b.dataset.nom, r = b.getBoundingClientRect(), ou = e.clientX || e.clientY ? e : { clientX: r.left, clientY: r.bottom };
  menu(souris(ou), c ? [{ nom: t('Voir l’automation'), faire: () => playlist.montrer(c) }, '-', { nom: t('Supprimer l’automation'), danger: true, faire: () => { etat.projet.clips = etat.projet.clips.filter((x) => x.auto !== cible); valider('playlist'); } }] : [{ nom: t('Créer une automation'), faire: () => creerAutomation(cible, nom) }]);
}
function redessiner() { for (const e of $$('[data-cible]')) if (!e.dataset.tourne) e.dessiner?.(); }
/** À chaque image : les boutons tournent avec leur courbe, puis reviennent où la main les a mis. */
export function suivreAutomations() { const bouge = moteur.enLecture && moteur.auto.cibles.size > 0; if (bouge ? tour++ % 2 === 0 : bougeait) redessiner(); bougeait = bouge; }

export function installerAutomation(m, pl, a) {
  moteur = m; playlist = pl; actions = a; Object.assign(automates, { valeur: (cible) => m.automation(cible), existe: automatise, texte: texteAuto });
  const compter = () => { const n = new Set(etat.projet.clips.filter((c) => c.auto).map((c) => c.auto)); if (n.size === posees.size && [...n].every((x) => posees.has(x))) return; posees = n; redessiner(); }; quand('projet playlist pistes canaux', compter); compter();
  document.addEventListener('contextmenu', clicDroit, true);
}
