// Un petit morceau tout fait, pour entendre et comprendre comment les trois parties s'emboîtent.
import { nouveauCanal, nouvellePiste, identifiant, COULEURS, MESURE, PAS, PISTES, RACINE } from './modele.js';
import { t } from './langue.js';

export function projetExemple() {
  const c = Object.fromEntries([['kick', .9], ['snare', .72], ['hat', .62], ['hatouvert', .55], ['shaker', .55], ['b808', .82], ['epiano', .74], ['nappe', .5], ['pluck', .66]].map(([s, volume]) => [s, nouveauCanal(s, { volume })]));
  c.hat.pan = .15; c.shaker.pan = -.3; c.pluck.pan = .1;
  const pas = (texte) => [...texte.replaceAll(' ', '')].flatMap((x, i) => (x === '.' ? [] : [{ t: i * PAS, d: PAS, k: RACINE, v: +x / 9 }]));
  const n = (mesure, p, d, k, v = .75) => ({ t: mesure * MESURE + p * PAS, d: Math.round(d * PAS), k, v });
  const accords = [[57, 60, 64, 67], [53, 57, 60, 64], [48, 55, 60, 64], [55, 59, 62, 67]], racines = [57, 53, 60, 55];
  const motif = (nom, couleur, mesures, notes) => ({ id: identifiant(), nom: t(nom), couleur: COULEURS[couleur], mesures, notes: Object.fromEntries(Object.entries(notes).map(([s, l]) => [c[s].id, l])) });
  const motifs = [
    motif('Batterie', 0, 1, { kick: pas('9... ..7. ..9. ....'), snare: pas('.... 8... .... 8..3'), hat: pas('7.4. 7.4. 7.45 7...'), hatouvert: pas('.... .... .... ..6.'), shaker: pas('..3. ..4. ..3. ..4.') }),
    motif('Basse', 7, 4, { b808: racines.flatMap((k, m) => [n(m, 0, 5, k, .9), n(m, 6, 3, k, .75), n(m, 10, 4, k, .85), n(m, 14, 2, k + (m === 2 ? -5 : 7), .6)]) }),
    motif('Accords', 4, 4, { epiano: accords.flatMap((a, m) => a.flatMap((k, i) => [n(m, i * .15, 6, k, .68 - i * .04), n(m, 6 + i * .1, 9, k, .55 - i * .03)])) }),
    motif('Nappe', 6, 4, { nappe: accords.flatMap((a, m) => a.slice(1).map((k) => n(m, 0, 16, k, .6))) }),
    motif('Mélodie', 8, 4, { pluck: [[0, 0, 2, 76], [0, 3, 2, 72], [0, 6, 2, 74], [0, 8, 4, 76], [0, 14, 2, 79], [1, 0, 3, 81], [1, 4, 2, 79], [1, 6, 4, 76], [1, 12, 2, 72], [1, 14, 2, 74], [2, 0, 3, 76], [2, 3, 3, 79], [2, 6, 4, 84], [2, 12, 2, 83], [2, 14, 2, 79], [3, 0, 4, 74], [3, 6, 2, 79], [3, 8, 2, 76], [3, 10, 4, 74], [3, 14, 2, 71]].map(([m, p, d, k]) => n(m, p, d, k, p % 4 ? .62 : .8)) }),
  ];
  const pistes = Array.from({ length: PISTES }, (_, i) => ({ ...nouvellePiste(i + 1), ...(motifs[i] ? { nom: motifs[i].nom } : {}) }));
  const clip = (m, debut, mesures) => ({ id: identifiant(), motif: motifs[m].id, piste: pistes[m].id, t: debut * MESURE, d: mesures * MESURE, o: 0 });
  return { format: 2, nom: t('Exemple'), tempo: 92, swing: .22, maitre: .8, canaux: Object.values(c), motifs, pistes, boucle: { active: false, debut: 0, fin: 4 * MESURE },
    clips: [clip(2, 0, 4), clip(2, 4, 4), clip(2, 8, 4), clip(2, 12, 4), clip(0, 4, 4), clip(0, 8, 4), clip(0, 12, 4), clip(1, 4, 4), clip(1, 8, 4), clip(1, 12, 4), clip(3, 8, 4), clip(3, 12, 4), clip(4, 8, 4), clip(4, 12, 4)] };
}
