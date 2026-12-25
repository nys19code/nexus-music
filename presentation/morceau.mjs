// Le morceau de la vidéo : les mêmes notes servent au son (musique.cjs, joué par Nexus Music) et à l'image (scene.js).
// Tout est compté en temps (140 par minute) ; une mesure dure 4 temps, un pas un quart de temps.
export const TEMPO = 140, FIN = 140, seconde = (b) => b * 60 / TEMPO;
/** Accord de chaque mesure : la basse, puis les notes. */
const DB = [49, [56, 60, 63, 65]], EB = [51, [55, 58, 61, 65]], FM = [53, [56, 60, 63, 67]], CM = [48, [55, 58, 60, 63]], AB = [56, [55, 60, 63, 70]];
export const ACCORDS = [FM, FM, FM, FM, DB, EB, FM, CM, DB, EB, FM, CM, DB, EB, FM, CM, DB, EB, FM, CM, DB, EB, FM, DB, AB];
/** La mélodie, une ligne par accord : [pas, durée, note, force]. */
const AIR = new Map([[DB, [[0, 3, 77, .85], [3, 3, 75, .7], [6, 2, 72, .7], [8, 3, 75, .8], [11, 3, 77, .8], [14, 2, 79, .7]]], [EB, [[0, 3, 79, .85], [3, 3, 77, .7], [6, 2, 75, .7], [8, 6, 70, .8], [14, 2, 72, .65]]], [FM, [[0, 3, 80, .9], [3, 3, 79, .7], [6, 2, 77, .7], [8, 3, 72, .75], [11, 3, 75, .8], [14, 2, 77, .7]]], [CM, [[0, 6, 75, .85], [6, 2, 72, .7], [8, 3, 70, .75], [11, 5, 72, .8]]]]);

/** Les canaux : son, volume, position, réglages, piste de la playlist. */
export const CANAUX = {
  kick: { son: 'kick', nom: 'Kick', volume: .86, piste: 'Batterie', couleur: '#D9736A' }, clap: { son: 'clap', nom: 'Clap', volume: .8, piste: 'Batterie', couleur: '#D9935A' }, hat: { son: 'hat', nom: 'Hi-hat', volume: 1, pan: .14, piste: 'Batterie', couleur: '#559FC2' }, ouvert: { son: 'hatmoyen', nom: 'Hat ouvert', volume: 1, pan: -.1, piste: 'Batterie', couleur: '#559FC2' }, rim: { son: 'rimclair', nom: 'Rimshot', volume: .95, piste: 'Batterie', couleur: '#D9935A' }, crash: { son: 'crash', nom: 'Crash', volume: .8, piste: 'Batterie', couleur: '#6A8FDB' },
  basse: { son: 'b808', nom: 'Basse 808', volume: .64, piste: '808', couleur: '#9480D2' },
  accords: { son: 'epiano', nom: 'Accords', volume: .66, reglages: { reverb: .2 }, piste: 'Accords', couleur: '#55AB98' },
  nappe: { son: 'nappe', nom: 'Nappe', volume: .78, reglages: { reverb: .35 }, piste: 'Nappe', couleur: '#6A8FDB' },
  air: { son: 'pluck', nom: 'Mélodie', volume: 1, pan: .06, reglages: { reverb: .22, echo: .16 }, piste: 'Mélodie', couleur: '#C27DAF' },
  cloches: { son: 'celesta', nom: 'Célesta', volume: .72, pan: -.16, reglages: { reverb: .4, echo: .2 }, piste: 'Célesta', couleur: '#559FC2' },
  choeur: { son: 'choeur', nom: 'Chœur', volume: .84, pan: .1, reglages: { reverb: .3 }, piste: 'Chœur', couleur: '#C27DAF' },
  synthe: { son: 'supersaw', nom: 'Supersaw', volume: .62, piste: 'Instruments', couleur: '#9480D2' }, humain: { son: 'pianodoux', nom: 'Piano doux', volume: 1, reglages: { reverb: .22 }, piste: 'Instruments', couleur: '#55AB98' },
  voix: { son: 'voixsolo', nom: 'Voix', volume: .85, reglages: { reverb: .3, echo: .16, vibrato: .35 }, piste: 'Voix', couleur: '#CBAE58' },
};
/** Un instrument différent par temps, de 56 à 64. */
export const TOUR = [['piano', 'Piano', '#55AB98', .95], ['nylon', 'Guitare nylon', '#D9935A', 1], ['violonspiques', 'Violons', '#D9736A', .85], ['trompette', 'Trompette', '#CBAE58', .8], ['marimba', 'Marimba', '#559FC2', 1], ['flute', 'Flûte', '#7FB077', .9], ['koto', 'Koto', '#D9736A', 1], ['huitbits', 'Lead 8 bits', '#C27DAF', .5]];
TOUR.forEach(([son, nom, couleur, volume], i) => { CANAUX['tour' + i] = { son, nom, volume: volume * .8, reglages: { reverb: .18 }, piste: 'Instruments', couleur }; });

/** Les sons d'un drum kit ajouté, un par case. */
export const KIT = [['kickcourt', 'Kick', '#D9736A'], ['snaresec', 'Snare', '#CBAE58'], ['hatcourt', 'Hat', '#559FC2'], ['cowbell', 'Cowbell', '#D9935A'], ['tomaigu', 'Tom', '#A79C8B'], ['congaaigue', 'Conga', '#7FB077'], ['clapsec', 'Clap', '#C27DAF'], ['crashcourt', 'Crash', '#6A8FDB']];
KIT.forEach(([son, nom, couleur], i) => { CANAUX['kit' + i] = { son, nom, volume: [.95, .8, .9, .55, .8, .8, .75, .6][i], piste: 'Batterie', couleur }; });

/** Toutes les notes : { c: canal, b: début, d: durée (en temps), k: note, v: force }. */
export const NOTES = []; let decal = 0; // la voix commence 16 temps plus tard qu'elle n'est écrite, l'export et la fin 40 temps plus tard
const n = (c, b, d, k = 60, v = .8) => NOTES.push({ c, b: b + decal, d, k, v });
const pas = (c, mesure, liste, v = .85, k = 60) => liste.forEach((p) => { const [i, f] = Array.isArray(p) ? p : [p, v]; n(c, mesure * 4 + i / 4, .25, k, f); });
const JERSEY = [[0, 1], [4, .88], [8, .95], [11, .85], [14, .85]], entre = (m, a, z) => m >= a && m <= z;
for (let m = 0; m < 25; m++) {
  decal = m > 20 ? 40 : m > 15 ? 16 : 0;
  const [basse, notes] = ACCORDS[m], plein = entre(m, 4, 11) || entre(m, 14, 15) || entre(m, 19, 22), seul = m === 20; // mesure 20 : la batterie en solo pendant deux temps
  if (m === 0) pas('kick', 0, [[0, 1], [4, .95], [8, .95], [12, 1]]); else if (m === 1 || m === 2) pas('kick', m, JERSEY); else if (m === 3) pas('kick', 3, [[0, 1], [4, .9], [8, .95]]);
  if (plein) pas('kick', m, m === 11 || m === 22 ? [[0, 1], [4, .9], [8, .95], [10, .8], [12, .9]] : m === 15 ? [[0, 1], [4, .9], [8, .95], [11, .85], [13, .8], [14, .85]] : JERSEY);
  if (m === 2) pas('clap', m, [[0, .85], [4, .85], [12, .9]]); if (m === 3) { pas('clap', m, [[4, .85]]); for (let i = 8; i < 14; i++) pas('clap', m, [[i, .4 + (i - 8) * .09]]); }
  if (plein) pas('clap', m, m === 11 || m === 22 ? [[4, .85], [8, .5], [9, .55], [10, .62], [11, .7], [12, .78], [13, .85]] : [[4, .85], [12, .9], ...(m % 2 ? [[15, .4]] : [])]);
  if (plein || m === 2 || m === 3) for (let i = m === 2 ? 8 : 0; i < (m === 3 ? 13 : 16); i++) { if (i % 4 === 2 && m > 3) n('ouvert', m * 4 + i / 4, .25, 60, .7); else pas('hat', m, [[i, i % 2 ? .55 : .95]]); }
  if ([4, 8, 14, 19].includes(m)) n('crash', m * 4, 1, 60, .8);
  if (plein) for (const [p, d, v] of [[0, 3.5, .95], [4, 3, .8], [8, 2.5, .9], [11, 2.5, .85], [14, 1.8, .8]]) if (!(seul && p < 8) && !((m === 11 || m === 22) && p > 11)) n('basse', m * 4 + p / 4, d / 4, basse, v);
  if (m === 3) for (const [p, d] of [[0, 3.5], [4, 3], [8, 2.5], [11, 2]]) n('basse', 12 + p / 4, d / 4, 53, .85);
  if ((plein && m !== 7 && m !== 8) || m === 18) for (const [p, d, v] of [[0, 3, .72], [3, 3, .55], [6, 4, .66], [11, 3, .6], [14, 2, .5]]) if (!(seul && p < 8) && !((m === 11 || m === 22) && p > 11) && !(m === 18 && p)) notes.forEach((k, i) => n('accords', m * 4 + p / 4, (m === 18 ? 14 : d) / 4, k, v - i * .03));
  if (entre(m, 4, 6) || entre(m, 9, 18) || (plein && m > 18)) if (!seul) notes.slice(0, 3).forEach((k) => n('nappe', m * 4, m === 13 ? 3.5 : 4, k, .6)); else notes.slice(0, 3).forEach((k) => n('nappe', 82, 2, k, .6));
  if (m === 1 || m === 2 || m === 3) [53, 60, 63].forEach((k) => n('nappe', m * 4, m === 3 ? 3.4 : 4, k, .22 + m * .1));
  if (entre(m, 7, 11) || entre(m, 19, 22)) for (const [p, d, k, v] of AIR.get(ACCORDS[m])) if (!(seul && p < 8) && !((m === 11 || m === 22) && p > 13)) { n('air', m * 4 + p / 4, d / 4, k, v); if (m > 9) n('cloches', m * 4 + p / 4, d / 4, k + 12, v * .55); }
  if (entre(m, 4, 6) || entre(m, 10, 11) || entre(m, 21, 22)) for (const [p, d, i] of [[2, 1.5, 2], [5, 1.5, 3], [6, 2, 3], [10, 2, 2], [13, 1.5, 1]]) if (!((m === 11 || m === 22) && p > 11)) n('choeur', m * 4 + p / 4, d / 4, notes[i] + 12, .7);
  if (m === 12 || m === 13) for (let i = 0; i < (m === 13 ? 14 : 16); i++) n('cloches', m * 4 + i / 4, .25, [...notes, ...notes.map((k) => k + 12)][(i * 3 + (m - 12) * 2) % 8] + 12, .35 + ((m - 12) * 16 + i) / 32 * .4);
}

/* ---------- synthé et automation (64 à 80), notes humaines et couleurs (100 à 108), drum kit (108 à 116), accueil (116 à 124) ---------- */
decal = 0; const SUITE = { 16: DB, 17: EB, 18: FM, 19: CM, 25: EB, 26: FM, 27: DB, 28: EB, 29: FM, 30: DB }, REBOND = [[0, 3, .72], [3, 3, .55], [6, 4, .66], [11, 3, .6], [14, 2, .5]];
for (const [cle, [basse, notes]] of Object.entries(SUITE)) {
  const m = +cle, t = m * 4, grave = (l) => l.forEach(([p, d, v]) => n('basse', t + p / 4, d / 4, basse, v)), air = (c, fort = 1) => { for (const [p, d, k, v] of AIR.get(SUITE[m])) n(c, t + p / 4, d / 4, k, v * fort); };
  if (m < 20) { pas('kick', m, m === 19 ? [[0, 1], [4, .9], [8, .95]] : JERSEY); pas('clap', m, m === 19 ? [[4, .85], [8, .5], [9, .55], [10, .62], [11, .7], [12, .78], [13, .85]] : [[4, .85], [12, .9]]); grave(m === 19 ? [[0, 3.5, .95], [4, 3, .8], [8, 4, .9]] : [[0, 3.5, .95], [4, 3, .8], [8, 2.5, .9], [11, 2.5, .85], [14, 1.8, .8]]); if (m === 16) n('crash', t, 1, 60, .8); }
  if (m < 18) { for (let i = 0; i < 16; i++) if (i % 4 === 2) n('ouvert', t + i / 4, .25, 60, .7); else pas('hat', m, [[i, i % 2 ? .55 : .95]]); for (const [p, d, v] of REBOND) notes.slice(0, 3).forEach((k) => n('synthe', t + p / 4, d / 4, k, v)); air('synthe', .9); }
  if (m === 18 || m === 19) for (let i = 0; i < (m === 19 ? 7 : 8); i++) { [...notes, notes[0] + 12].forEach((k) => n('synthe', t + i / 2, .46, k, i % 2 ? .6 : .78)); if (i % 2) n('ouvert', t + i / 2, .25, 60, .55); }
  if (m === 25) { [55, 58, 61, 63, 65, 63, 61, 58].forEach((k, i) => { const [e, v] = i < 4 ? [0, .7] : [[.07, .82], [-.05, .5], [.09, .74], [-.03, .42]][i - 4]; n('humain', t + i / 2 + e, .44, k, v); n('humain', t + i / 2 + e * .6, .44, k + 12, v * .8); }); grave([[0, 6, .7], [8, 6, .7]]); for (let i = 0; i < 8; i++) n('hat', t + i / 2, .25, 60, .4); }
  if (m === 26) { pas('kick', m, [[0, 1], [4, .95], [8, .95], [12, 1]]); pas('clap', m, [[4, .85], [12, .9]]); for (let i = 0; i < 15; i++) if (i % 4 === 2) n('ouvert', t + i / 4, .25, 60, .7); else pas('hat', m, [[i, i % 2 ? .5 : .85]]); grave([[0, 3, .9], [4, 3, .85], [8, 3, .9], [12, 2.5, .85]]); for (const [p, d, v] of REBOND) notes.forEach((k) => n('accords', t + p / 4, d / 4, k, v)); air('air'); }
  if (m === 27) { n('kit0', t, .25, 60, 1); n('basse', t, 1.6, basse, .9); notes.slice(0, 3).forEach((k) => n('nappe', t, 3.8, k, .6)); for (let i = 0; i < 8; i++) n('kit' + i, t + 2 + i / 4, .25, 60, .9); }
  if (m === 28) { for (const [c, l] of [[0, [0, 3, 6, 10]], [1, [4, 12]], [2, [0, 2, 4, 6, 8, 10, 12, 14]], [3, [5, 11]], [4, [13, 14]], [5, [7, 9, 15]], [6, [4, 12]], [7, [0]]]) pas('kit' + c, m, l, c === 2 ? .7 : .85); grave([[0, 2.5, .95], [3, 2.5, .8], [6, 3, .9], [10, 3, .85]]); for (const [p, d, v] of REBOND) notes.forEach((k) => n('accords', t + p / 4, d / 4, k, v)); air('air', .9); }
  if (m > 28) { notes.slice(0, 3).forEach((k) => { n('nappe', t, 4, k, .65); n('accords', t, 3.6, k, .5); }); for (let i = 0; i < (m === 30 ? 14 : 16); i++) n('cloches', t + i / 4, .25, [...notes, ...notes.map((k) => k + 12)][(i * 3) % 8] + 12, .45 + (m - 29) * .15); for (const [p, d, i] of [[2, 1.5, 2], [5, 1.5, 3], [6, 2, 3], [10, 2, 2]]) n('choeur', t + p / 4, d / 4, notes[i] + 12, .7); }
  if (m === 29) { grave([[0, 7, .75], [8, 7, .7]]); pas('kick', m, [[0, .85], [8, .8]]); }
  if (m === 30) { grave([[0, 3, .8], [4, 3, .8], [8, 4, .85]]); pas('kick', m, [[0, .9], [4, .9], [8, .95]]); for (let i = 0; i < 6; i++) pas('clap', m, [[8 + i, .4 + i * .09]]); for (let i = 0; i < 14; i += 2) pas('hat', m, [[i, .6 + i * .02]]); air('air', .8); }
}
n('crash', 124, 1, 60, .8);
// L'air du début, l'instrument de chaque temps, la voix et la fin.
[[14, .75, 72], [14.75, .5, 75], [15.25, .25, 77]].forEach(([b, d, k]) => n('air', b, d, k, .8));
[[80, 79, 77], [72, 75, 77], [75, 77, 80], [84, 80, 77], [75, 72, 75], [77, 79, 80], [82, 80, 79], [75, 79, 84]].forEach((l, i) => l.forEach((k, j) => n('tour' + i, 56 + i + [0, .375, .75][j], j === 2 ? .25 : .36, k, .85)));
decal = 16; [64, 65, 66].forEach((b) => n('rim', b, .25, 60, .9)); [68, 70, 72, 74].forEach((b) => n('kick', b, .25, 60, .72)); [69, 71, 73, 75].forEach((b) => n('rim', b, .25, 60, .6));
export const CHANT = [[68, 1.5, 70], [69.5, .5, 72], [70, 1.5, 70], [71.5, .5, 67], [72, 1.5, 68], [73.5, 1, 72], [74.5, 1.4, 75]]; CHANT.forEach(([b, d, k]) => n('voix', b, d, k, .85));
decal = 40;
for (const [b, l, k] of [[92, ACCORDS[23][1], 49], [96, ACCORDS[24][1], 56]]) { n('kick', b, .25, 60, 1); n('basse', b, 3.2, k, .85); l.forEach((x, i) => { n('accords', b + i * .06, 3.6, x, .68); n('nappe', b, 3.7, x, .55); }); } n('crash', 92, 1, 60, 1);
[[92, 77], [92.75, 75], [93.5, 72], [94, 75], [94.75, 77], [95.5, 79], [96, 80], [96.75, 79], [97.5, 75], [98, 84]].forEach(([b, k], i, l) => { const d = (l[i + 1]?.[0] ?? 100) - b; n('air', b, d, k, .8); n('cloches', b, d, k + 12, .5); });
NOTES.sort((a, b) => a.b - b.b);

/** Bruits qui montent avant un temps fort : [début, fin]. */
export const MONTEES = [[8, 15.5], [48, 55.5], [120, 123.5], [128, 131.5]];
/** Où la voix est enregistrée : la mesure où elle commence. */
export const VOIX = 21;
/** Les automations du synthé, celles que l'on voit : [bouton, nom, points [temps, valeur de 0 à 1, pli]]. */
export const COURBES = [
  ['m.0', 'Brillance', [[64, .15], [64.4, .15, .2], [66, .82], [72, .7]]], ['m.1', 'Ampleur', [[64, .2], [66, .2, .2], [67.5, .95], [72, .8]]], ['m.2', 'Mordant', [[64, .35], [68, .35, .2], [69.5, .92], [70.2, .92], [71.5, .5]]], ['m.3', 'Espace', [[64, .3], [70, .3, .2], [71.4, .95], [71.8, .95], [72, .45]]],
  ['s.coupure', 'Coupure', [[72, .4, -.15], [74, .9], [74.02, .42, -.15], [76, .92], [76.5, .5], [77, .88], [77.5, .5], [78, .42, -.25], [79.6, 1], [80, 1]]],
];
const plier = (x, c) => (c > 0 ? 1 - (1 - x) ** 2 ** (c * 4.3) : c < 0 ? x ** 2 ** (-c * 4.3) : x); // comme dans Nexus Music
/** Où en est un bouton à un temps donné. */
export function tourne(champ, b) { const l = COURBES.find(([c]) => c === champ)[2]; if (b <= l[0][0]) return l[0][1]; for (let i = 1; i < l.length; i++) if (b < l[i][0]) { const [a, v, c = 0] = l[i - 1]; return v + (l[i][1] - v) * plier((b - a) / (l[i][0] - a), c); } return l.at(-1)[1]; }
/** Les pistes de la playlist et leurs morceaux de temps : [début, fin] en mesures. */
export const PISTES = [...new Set(Object.values(CANAUX).map((c) => c.piste))];
export const BLOCS = PISTES.flatMap((nom) => {
  const l = NOTES.filter((x) => CANAUX[x.c].piste === nom).map((x) => Math.floor(x.b / 4)), m = [...new Set(l)].sort((a, b) => a - b), blocs = [];
  for (const x of m) { const d = blocs.at(-1); if (d && d[1] === x && d[1] - d[0] < 4 && x % 4) d[1]++; else blocs.push([x, x + 1]); }
  return blocs.map(([a, z]) => ({ nom, a, z, couleur: Object.values(CANAUX).find((c) => c.piste === nom).couleur }));
});
