// Les sons intégrés, tous calculés ici : aucun fichier audio à livrer.
// Trois sortes : « coup » (batterie, un seul enregistrement transposé), « corde » (un enregistrement par touche,
// qui s'éteint tout seul) et « tenu » (oscillateurs en direct, le son dure tant que la note dure).

const TAU = Math.PI * 2;
export const frequence = (k) => 440 * 2 ** ((k - 69) / 12);

/* ---------- outils de calcul ---------- */
const bruit = (g = 1) => () => { g = (Math.imul(g, 1664525) + 1013904223) | 0; return g / 2147483648; };
function filtre(type, f, q, sr) {
  const w = TAU * Math.min(f, sr * .45) / sr, c = Math.cos(w), a = Math.sin(w) / (2 * q), n = 1 + a;
  const [b0, b1, b2] = type === 'bas' ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : type === 'haut' ? [(1 + c) / 2, -(1 + c), (1 + c) / 2] : [a, 0, -a];
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return (x) => { const y = (b0 * x + b1 * x1 + b2 * x2 + 2 * c * y1 - (1 - a) * y2) / n; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
}
const calculer = (duree, sr, fn) => { const b = new Float32Array(Math.ceil(duree * sr)); for (let i = 0; i < b.length; i++) b[i] = fn(i / sr, i); return b; };
function niveler(voies, crete, sr, attaque = 0) {
  let m = 0; for (const b of voies) for (const x of b) if (Math.abs(x) > m) m = Math.abs(x);
  const g = m ? crete / m : 0, na = Math.floor(attaque * sr), nf = Math.min(voies[0].length, Math.floor(.012 * sr));
  for (const b of voies) for (let i = 0; i < b.length; i++) b[i] *= g * (i < na ? i / na : 1) * Math.min(1, (b.length - 1 - i) / nf);
  return voies;
}
/** Ajoute une sinusoïde qui s'éteint, par rotation (bien plus rapide que Math.sin à chaque échantillon). */
function sinus(b, f, amp, chute, phase, sr) {
  if (f > sr * .46) return;
  const r = Math.exp(-chute / sr), c = r * Math.cos(TAU * f / sr), s = r * Math.sin(TAU * f / sr);
  const n = Math.min(b.length, Math.ceil(Math.log(Math.max(1.01, amp / 2e-5)) / chute * sr));
  let re = amp * Math.cos(phase), im = amp * Math.sin(phase);
  for (let i = 0; i < n; i++) { b[i] += im; const a = re * c - im * s; im = re * s + im * c; re = a; }
}
const glisse = (sr, f) => { let ph = 0; return (t) => Math.sin((ph += TAU * f(t) / sr)); };
const carre = (t, f) => (t * f % 1 < .5 ? 1 : -1);
const METAL = [205.3, 304.4, 369.6, 522.7, 540, 800];
const metal = (t, k) => METAL.reduce((s, f) => s + carre(t, f * k), 0) / 6;

/* ---------- batterie : une recette par élément, réglée différemment pour chaque son ---------- */
const kick = ({ f = 47, saut = 150, vite = 34, claque = 700, duree = .55, tenue = .05, chute = 9, force = 1.7, clic = .18 } = {}) => (sr) => {
  const o = glisse(sr, (t) => f + saut * Math.exp(-t * vite) + claque * Math.exp(-t * 260)), n = bruit(3), h = filtre('haut', 2500, .7, sr);
  return niveler([calculer(duree, sr, (t) => Math.tanh(force * o(t) * Math.exp(-Math.max(0, t - tenue) * chute)) + clic * h(n()) * Math.exp(-t * 220))], .95, sr);
};
const snare = ({ corps = 178, haut = 331, chute = 21, queue = 15, grave = 1300, aigu = 4300, grain = 1, duree = .34 } = {}) => (sr) => {
  const a = glisse(sr, (t) => corps + 90 * Math.exp(-t * 60)), b = glisse(sr, (t) => haut + 120 * Math.exp(-t * 70)), n = bruit(5), h = filtre('haut', grave, .7, sr), p = filtre('bande', aigu, .6, sr);
  return niveler([calculer(duree, sr, (t) => { const x = n(); return Math.tanh(.9 * a(t) * Math.exp(-t * chute) + .45 * b(t) * Math.exp(-t * chute * 1.43) + grain * (h(x) * .55 + p(x) * .8) * Math.exp(-t * queue)); })], .82, sr);
};
const clap = ({ centre = 1250, q = 1.1, grave = 650, queue = 17, salves = [0, .010, .021, .031], ecart = .0014, duree = .36 } = {}) => (sr) => {
  const voie = (g, d) => { const n = bruit(g), p = filtre('bande', centre, q, sr), h = filtre('haut', grave, .7, sr), der = salves.length - 1, l = salves.map((r, i) => (i === 1 ? r + d : i === der ? r - d : r));
    return calculer(duree, sr, (t) => { let e = 0; l.forEach((r, i) => { if (t >= r) e = Math.max(e, Math.exp(-(t - r) * (i === der ? queue : 150))); }); return Math.tanh(2.4 * h(p(n())) * e); }); };
  return niveler([voie(11, 0), voie(12, ecart)], .72, sr);
};
const rim = ({ a = 1710, b = 520, centre = 3200, chute = 75, duree = .09 } = {}) => (sr) => {
  const x = glisse(sr, () => a), y = glisse(sr, () => b), n = bruit(8), p = filtre('bande', centre, 1.4, sr);
  return niveler([calculer(duree, sr, (t) => (x(t) * .6 + y(t) * .8) * Math.exp(-t * chute) + p(n()) * Math.exp(-t * chute * 2.13))], .6, sr);
};
const hat = ({ graine = 21, coupe = 7200, ton = 1.52, cuivre = 1.1, souffle = .5, chute = 48, duree = .11, crete = .46 } = {}) => (sr) => {
  const n = bruit(graine), h = filtre('haut', coupe, .8, sr), h2 = filtre('haut', coupe * .83, .7, sr);
  return niveler([calculer(duree, sr, (t) => h2(h(metal(t, ton) * cuivre + n() * souffle)) * Math.exp(-t * chute))], crete, sr);
};
const crash = ({ coupe = 3400, centre = 5200, tons = [2.03, 2.11], chute = 2.1, duree = 2.4 } = {}) => (sr) => {
  const voie = (g, k) => { const n = bruit(g), h = filtre('haut', coupe, .6, sr), p = filtre('bande', centre, .5, sr); return calculer(duree, sr, (t) => { const x = n(); return (h(metal(t, k) * .7 + x) + p(x)) * (Math.exp(-t * chute) + .6 * Math.exp(-t * (chute + 12))); }); };
  return niveler([voie(31, tons[0]), voie(32, tons[1])], .5, sr);
};
const ride = ({ partiels = [[2960, .5], [4130, .4], [5370, .35], [6480, .3], [7910, .2]], cloche = .5, tenue = .5, attaque = .8, coupe = 5200, crete = .4 } = {}) => (sr) => {
  const n = bruit(41), h = filtre('haut', coupe, .8, sr), b = new Float32Array(Math.ceil(1.8 * sr));
  for (const [f, a] of partiels) sinus(b, f, a, 3.2, f, sr);
  for (let i = 0; i < b.length; i++) { const t = i / sr; b[i] = b[i] * cloche + h(metal(t, 2.4) + n() * .7) * (tenue * Math.exp(-t * 3) + attaque * Math.exp(-t * 40)); }
  return niveler([b], crete, sr, .0005);
};
const tom = ({ f = 104, saut = 70, chute = 6.5, duree = .55 } = {}) => (sr) => { const o = glisse(sr, (t) => f + saut * Math.exp(-t * 17)), n = bruit(51), p = filtre('bas', 1800, .7, sr); return niveler([calculer(duree, sr, (t) => Math.tanh(1.4 * o(t) * Math.exp(-t * chute)) + .3 * p(n()) * Math.exp(-t * 60))], .85, sr); };
const conga = ({ f = 212, saut = 46, haut = 540, chute = 11, peau = .5, centre = 1500, duree = .34 } = {}) => (sr) => { const o = glisse(sr, (t) => f + saut * Math.exp(-t * 40)), q = glisse(sr, () => haut), n = bruit(61), p = filtre('bande', centre, 1, sr); return niveler([calculer(duree, sr, (t) => o(t) * Math.exp(-t * chute) + .22 * q(t) * Math.exp(-t * chute * 3.1) + peau * p(n()) * Math.exp(-t * 130))], .75, sr, .0005); };
const shaker = ({ centre = 7300, q = .9, montee = .024, chute = 42, duree = .13, crete = .4 } = {}) => (sr) => { const n = bruit(71), p = filtre('bande', centre, q, sr); return niveler([calculer(duree, sr, (t) => p(n()) * Math.min(1, t / montee) * Math.exp(-Math.max(0, t - montee) * chute))], crete, sr); };
const cowbell = ({ a = 562, b = 845, centre = 1000, chute = 9, duree = .42 } = {}) => (sr) => { const p = filtre('bande', centre, .9, sr); return niveler([calculer(duree, sr, (t) => p(carre(t, a) + carre(t, b)) * (.6 * Math.exp(-t * (chute + 51)) + .5 * Math.exp(-t * chute)))], .5, sr); };

const coups = {
  kick: kick(), kickcourt: kick({ f: 54, saut: 190, vite: 48, duree: .26, tenue: .02, chute: 19, force: 2, clic: .26 }), kickdoux: kick({ f: 49, saut: 62, vite: 20, claque: 0, duree: .6, tenue: .03, chute: 8.5, force: 1, clic: 0 }),
  lourd(sr) {
    const o = glisse(sr, (t) => 41 + 190 * Math.exp(-t * 26) + 500 * Math.exp(-t * 200)), n = bruit(9);
    return niveler([calculer(.95, sr, (t) => Math.tanh(2.6 * o(t) * Math.exp(-Math.max(0, t - .09) * 4.6)) + .12 * n() * Math.exp(-t * 300))], .95, sr);
  },
  snare: snare(), snaresec: snare({ corps: 225, haut: 410, chute: 34, queue: 30, grave: 1800, aigu: 5200, grain: .9, duree: .2 }), snareample: snare({ corps: 158, haut: 288, chute: 15, queue: 7.5, grave: 1000, aigu: 3400, grain: 1.05, duree: .62 }),
  clap: clap(), clapsec: clap({ centre: 1700, q: 1.4, grave: 900, queue: 34, salves: [0, .008, .016], ecart: .0008, duree: .2 }), claplarge: clap({ centre: 1080, q: .8, grave: 500, queue: 8, salves: [0, .013, .026, .039, .052], ecart: .004, duree: .7 }),
  rim: rim(), rimgrave: rim({ a: 1120, b: 345, centre: 1900, chute: 52, duree: .13 }), rimclair: rim({ a: 2450, b: 830, centre: 5200, chute: 95, duree: .07 }),
  hat: hat(), hatcourt: hat({ graine: 23, coupe: 8800, ton: 1.9, chute: 110, duree: .06, crete: .44 }), hatdoux: hat({ graine: 24, coupe: 3300, cuivre: .15, souffle: 1, chute: 33, duree: .19, crete: .38 }),
  hatouvert: hat({ graine: 22, coupe: 6800, souffle: .55, chute: 7.5, duree: .6, crete: .42 }), hatmoyen: hat({ graine: 25, coupe: 7400, ton: 1.63, souffle: .5, chute: 17, duree: .28, crete: .42 }), hatlong: hat({ graine: 26, coupe: 6000, ton: 1.42, souffle: .6, chute: 3.6, duree: 1.3, crete: .4 }),
  crash: crash(), crashcourt: crash({ coupe: 4200, centre: 6200, tons: [2.4, 2.47], chute: 6.5, duree: .85 }), crashsombre: crash({ coupe: 1100, centre: 2000, tons: [1.12, 1.18], chute: 1.9, duree: 2.6 }),
  ride: ride(), ridecloche: ride({ partiels: [[830, .5], [1245, .45], [1890, .4], [2650, .3], [3900, .2]], cloche: .9, tenue: .16, attaque: .5 }), ridedoux: ride({ partiels: [[1900, .3], [2700, .25], [3600, .2]], cloche: .3, tenue: .7, attaque: .12, coupe: 2600, crete: .36 }),
  tom: tom(), tomaigu: tom({ f: 168, saut: 95, chute: 8.5, duree: .42 }), tomgrave: tom({ f: 68, saut: 48, chute: 4.8, duree: .8 }),
  conga: conga(), congaaigue: conga({ f: 318, saut: 60, haut: 790, chute: 13, duree: .3 }), congaetouffee: conga({ f: 236, haut: 640, chute: 34, peau: 1.3, centre: 2200, duree: .13 }),
  shaker: shaker(), shakercourt: shaker({ centre: 8800, montee: .008, chute: 75, duree: .07 }), shakerdoux: shaker({ centre: 4600, q: .7, montee: .05, chute: 24, duree: .24, crete: .34 }),
  cowbell: cowbell(), cowbellaigue: cowbell({ a: 800, b: 1204, centre: 1450, chute: 11, duree: .34 }), cowbellcourt: cowbell({ a: 540, b: 812, centre: 850, chute: 34, duree: .14 }),
};

/* ---------- sons pincés ou frappés : un calcul par touche ---------- */
const piano = ({ pente = 0, marteau = .35, tenue: long = 1 } = {}) => (k, sr) => {
  const f0 = frequence(k), tenue = Math.min(8, Math.max(1, 7 * 2 ** (-(k - 40) / 21))) * long, n = Math.ceil(Math.min(6, tenue) * sr);
  const g = new Float32Array(n), d = new Float32Array(n), raideur = .00032 * 2 ** ((k - 60) / 10), p = 1.05 + Math.max(0, k - 48) / 70 + pente;
  for (let h = 1; h <= 30; h++) {
    const f = f0 * h * Math.sqrt(1 + raideur * h * h), a = (Math.abs(Math.sin(Math.PI * h * .121)) + .05) / h ** p, c = 6.9 / tenue * (1 + .3 * (h - 1));
    sinus(g, f * .99968, a, c, h * 1.7, sr); sinus(d, f * 1.00034, a, c, h * 1.7 + .5, sr);
    sinus(g, f * 1.0002, a * .45, c * .38, h * 2.3, sr); sinus(d, f * .9998, a * .45, c * .38, h * 2.3 + .9, sr);
  }
  const x = bruit(k + 7), b = filtre('bas', 900 + f0 * 2, .7, sr); let m = 0; for (let i = 0; i < n; i += 7) m = Math.max(m, Math.abs(g[i]));
  for (let i = 0; i < Math.min(n, sr * .06); i++) { const c = b(x()) * marteau * m * Math.exp(-i / sr * 90); g[i] += c; d[i] += c; }
  return niveler([g, d], .62, sr, .0015);
};
const epiano = ({ eclat = 1.5, tine = .12, tremolo = .13 } = {}) => (k, sr) => {
  const w = TAU * frequence(k), e0 = Math.min(eclat * 1.133, eclat * 2 ** (-(k - 60) / 24)), v = (dec) => calculer(3.6, sr, (t) => {
    const e = Math.exp(-t * (1 + (k - 36) / 40)); return e * (Math.sin(w * t + e0 * Math.exp(-t * 3.2) * Math.sin(w * t)) + tine * Math.exp(-t * 14) * Math.sin(w * 14 * t) * (k < 84 ? 1 : 0)) * (1 + tremolo * Math.sin(TAU * 4.6 * t + dec)); });
  return niveler([v(0), v(Math.PI)], .6, sr, .002);
};
const cloches = ({ partiels = [[1, 1, 1.3], [2.002, .55, 1.9], [2.76, .5, 2.6], [4.07, .3, 3.6], [5.43, .28, 4.8], [8.2, .16, 8], [11.4, .08, 14]], duree = 3.5, tremolo = 0 } = {}) => (k, sr) => {
  const f = frequence(k), n = Math.ceil(duree * sr), g = new Float32Array(n), d = new Float32Array(n);
  partiels.forEach(([r, a, c], i) => { sinus(g, f * r, a, c, i, sr); sinus(d, f * r * 1.0006, a, c, i + .6, sr); });
  if (tremolo) for (let i = 0; i < n; i++) { const m = 1 - tremolo * (.5 - .5 * Math.cos(TAU * 5.2 * i / sr)); g[i] *= m; d[i] *= m; }
  return niveler([g, d], .5, sr, .001);
};
const pluck = ({ base = 3.4, pas = 1.5, pente = 1, duree = 1.5 } = {}) => (k, sr) => {
  const f = frequence(k), n = Math.ceil(duree * sr), g = new Float32Array(n), d = new Float32Array(n);
  for (let h = 1; h <= 34; h++) { const a = 1 / h ** pente, c = base + h * pas; sinus(g, f * h * .9982, a, c, 0, sr); sinus(d, f * h * 1.0018, a, c, 0, sr); sinus(g, f * h, a * .7, c, 1, sr); sinus(d, f * h, a * .7, c, 1, sr); }
  return niveler([g, d], .55, sr, .001);
};
const guitare = ({ clair = 3800, tenue = 4.6, doigt = .18, caisse = .8, duree = 3.4 } = {}) => (k, sr) => {
  const f = frequence(k), p = sr / f - .5, l = Math.floor(p), fr = p - l, a = (1 - fr) / (1 + fr), x = bruit(k * 13 + 5), lisse = filtre('bas', clair + f * 3 * Math.min(1, clair / 3800), .6, sr);
  const ligne = Float32Array.from({ length: l }, () => lisse(x())), pince = Math.max(1, Math.floor(l * doigt)), dep = ligne.map((v, i) => v - ligne[(i + pince) % l] * .9);
  const perte = Math.exp(-6.9 / (Math.min(tenue * 1.3, tenue * 2 ** (-(k - 45) / 24)) * f)); let i = 0, av = 0, xa = 0, ya = 0;
  const corps = filtre('bande', 190, .9, sr), b = calculer(duree, sr, () => { const v = dep[i], m = (v + av) * .5 * perte; av = v; ya = a * m + xa - a * ya; xa = m; dep[i] = ya; i = (i + 1) % l; return v + corps(v) * caisse; });
  return niveler([b], .6, sr, .0008);
};
const b808 = ({ chute = 1.25, force = 2.1, duree = 2.6 } = {}) => (k, sr) => {
  const f = frequence(k), o = glisse(sr, (t) => f * (1 + 2.6 * Math.exp(-t * 42))), n = bruit(77);
  return niveler([calculer(duree, sr, (t) => Math.tanh(force * o(t) * Math.exp(-t * chute)) + .1 * n() * Math.exp(-t * 260))], .88, sr);
};
const cordes = {
  piano: piano(), pianodoux: piano({ pente: .8, marteau: .15 }), pianobrillant: piano({ pente: -.4, marteau: .5 }),
  epiano: epiano(), epianodoux: epiano({ eclat: .5, tine: .03, tremolo: .06 }), epianobrillant: epiano({ eclat: 2.7, tine: .28, tremolo: .2 }),
  cloches: cloches(), boite: cloches({ partiels: [[1, 1, 2.6], [3.01, .35, 5], [6.1, .3, 9], [10.3, .12, 16]], duree: 1.8 }), vibraphone: cloches({ partiels: [[1, 1, .95], [3.99, .28, 3.2], [9.9, .08, 9]], duree: 4, tremolo: .35 }),
  pluck: pluck(), pluckcourt: pluck({ base: 9, pas: 3, duree: .55 }), pluckdoux: pluck({ base: 3, pas: 4.5, pente: 1.6, duree: 1.6 }),
  guitare: guitare(), nylon: guitare({ clair: 1500, tenue: 3.4, doigt: .3, caisse: 1.1 }), etouffee: guitare({ clair: 2400, tenue: .42, duree: .6 }),
  b808: b808(), b808courte: b808({ chute: 4.6, force: 1.7, duree: 1.1 }), b808saturee: b808({ chute: 1.5, force: 7, duree: 3.2 }),
};

/* ---------- sons tenus : [forme, écart en centièmes, octave, niveau, position] ---------- */
const tenus = {
  ronde: { ondes: [['sine', 0, 0, .8, 0], ['triangle', 0, 0, .42, 0], ['sine', 0, 1, .1, 0]], a: .006, d: .5, s: .75, r: .09, niveau: .85 },
  bassedouce: { ondes: [['sine', 0, 0, 1, 0]], a: .014, d: .4, s: .85, r: .11, niveau: .9 },
  bassefeutree: { ondes: [['sawtooth', 0, 0, .6, 0], ['triangle', 0, 0, .5, 0]], a: .006, d: .26, s: .34, r: .07, coupe: 260, ouvre: 1100, ferme: .16, q: 2, niveau: .95 },
  basse: { ondes: [['sawtooth', -5, 0, .5, 0], ['square', 5, 0, .4, 0], ['sine', 0, 0, .5, 0]], a: .004, d: .3, s: .7, r: .08, coupe: 260, ouvre: 2300, ferme: .22, q: 5, niveau: .6 },
  bassecarree: { ondes: [['square', -4, 0, .45, 0], ['square', 4, 0, .45, 0]], a: .004, d: .3, s: .75, r: .07, coupe: 800, ouvre: 900, ferme: .2, q: 1, niveau: .55 },
  basseacide: { ondes: [['sawtooth', 0, 0, .8, 0]], a: .003, d: .3, s: .65, r: .06, coupe: 200, ouvre: 3600, ferme: .3, q: 14, niveau: .5 },
  orgue: { ondes: [['sine', 0, -1, .3, 0], ['sine', 0, 0, .5, 0], ['sine', 702, 0, .3, 0], ['sine', 0, 1, .32, 0], ['sine', 702, 1, .12, 0], ['sine', 0, 2, .16, 0]], a: .006, d: .1, s: 1, r: .05, vibrato: [5.8, 6, 0], niveau: .5 },
  orguedoux: { ondes: [['sine', 0, 0, .7, 0], ['sine', 0, 1, .2, 0], ['sine', 0, -1, .16, 0]], a: .02, d: .1, s: 1, r: .09, vibrato: [4.6, 4, 0], niveau: .62 },
  orgueplein: { ondes: [['sine', 0, -1, .35, 0], ['sine', 0, 0, .5, 0], ['sine', 702, 0, .35, 0], ['sine', 0, 1, .42, 0], ['sine', 702, 1, .28, 0], ['sine', 0, 2, .34, 0], ['sine', 386, 2, .16, 0], ['sine', 0, 3, .2, 0]], a: .004, d: .1, s: 1, r: .04, vibrato: [6.5, 11, 0], niveau: .38 },
  lead: { ondes: [['sawtooth', -8, 0, .36, -.3], ['sawtooth', 8, 0, .36, .3], ['square', 0, -1, .2, 0]], a: .005, d: .35, s: .72, r: .14, coupe: 1700, ouvre: 5200, ferme: .35, q: 1.6, vibrato: [5.2, 9, .28], niveau: .5 },
  leadcarre: { ondes: [['square', -5, 0, .34, -.25], ['square', 5, 0, .34, .25]], a: .005, d: .3, s: .75, r: .12, coupe: 2400, ouvre: 3800, ferme: .3, q: 1.2, vibrato: [5.4, 8, .3], niveau: .5 },
  leaddoux: { ondes: [['triangle', 0, 0, .85, 0], ['sine', 0, 1, .14, 0]], a: .03, d: .3, s: .85, r: .2, vibrato: [5, 11, .3], niveau: .72 },
  nappe: { ondes: [['sawtooth', -13, 0, .25, -.7], ['sawtooth', 12, 0, .25, .7], ['sawtooth', -4, 0, .25, .25], ['triangle', 5, -1, .3, -.2]], a: .55, d: 1, s: .85, r: 1.1, coupe: 750, ouvre: 1300, ferme: 2.4, q: .8, vibrato: [.35, 5, 0], niveau: .55 },
  nappeclaire: { ondes: [['sawtooth', -11, 0, .25, -.7], ['sawtooth', 11, 0, .25, .7], ['sawtooth', 5, 1, .12, -.3], ['sawtooth', -5, 1, .12, .3]], a: .4, d: 1, s: .9, r: 1, coupe: 3200, ouvre: 2200, ferme: 2, q: .7, vibrato: [.4, 5, 0], niveau: .5 },
  nappesombre: { ondes: [['triangle', -9, 0, .42, -.6], ['triangle', 9, 0, .42, .6], ['sine', 0, -1, .32, 0]], a: .7, d: 1, s: .9, r: 1.4, coupe: 480, ouvre: 420, ferme: 2.4, q: .7, vibrato: [.3, 4, 0], niveau: .72 },
  violons: { ondes: [['sawtooth', -9, 0, .3, -.5], ['sawtooth', 9, 0, .3, .5], ['sawtooth', 2, 0, .22, 0]], a: .13, d: .4, s: .88, r: .34, coupe: 2600, ouvre: 900, ferme: .6, q: .7, vibrato: [5.4, 9, .2], niveau: .5 },
  violonsdoux: { ondes: [['sawtooth', -7, 0, .32, -.5], ['sawtooth', 7, 0, .32, .5], ['triangle', 0, 0, .3, 0]], a: .34, d: .5, s: .92, r: .6, coupe: 1150, ouvre: 450, ferme: .9, q: .6, vibrato: [5, 8, .35], niveau: .6 },
  violonspiques: { ondes: [['sawtooth', -8, 0, .32, -.5], ['sawtooth', 8, 0, .32, .5], ['sawtooth', 1, 0, .24, 0]], a: .014, d: .3, s: .04, r: .13, coupe: 1900, ouvre: 3200, ferme: .16, q: .7, niveau: .7 },
};

/** Fait sonner un son tenu ; renvoie ses sources et sa durée totale. */
export function sonTenu(ctx, sortie, nom, k, v, t, duree) {
  const p = tenus[nom], f = frequence(k), g = ctx.createGain(), fin = t + duree, tout = fin + p.r * 2.2 + .05, sources = [];
  g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(v * p.niveau, t, p.a / 3);
  if (p.a < duree) g.gain.setTargetAtTime(v * p.niveau * p.s, t + p.a, p.d / 3);
  g.gain.setTargetAtTime(0, fin, p.r / 3); g.connect(sortie);
  let entree = g;
  if (p.coupe) {
    entree = ctx.createBiquadFilter(); entree.type = 'lowpass'; entree.Q.value = p.q;
    const suivi = 2 ** ((k - 60) / 24), bas = Math.min(15000, p.coupe * suivi), haut = Math.min(17000, (p.coupe + p.ouvre * (.35 + .65 * v)) * suivi);
    entree.frequency.setValueAtTime(haut, t); entree.frequency.setTargetAtTime(bas, t, p.ferme / 2); entree.connect(g);
  }
  let vib = null;
  if (p.vibrato) {
    const [vitesse, ampleur, retard] = p.vibrato, o = ctx.createOscillator(); vib = ctx.createGain(); o.frequency.value = vitesse;
    vib.gain.setValueAtTime(retard ? 0 : ampleur, t); if (retard) vib.gain.setTargetAtTime(ampleur, t + retard, .25);
    o.connect(vib); o.start(t); o.stop(tout); sources.push(o);
  }
  for (const [forme, ecart, octave, niveau, pos] of p.ondes) {
    const o = ctx.createOscillator(), n = ctx.createGain(); o.type = forme; o.frequency.value = f * 2 ** octave; o.detune.value = ecart; n.gain.value = niveau;
    vib?.connect(o.detune); o.connect(n);
    if (pos) { const s = ctx.createStereoPanner(); s.pan.value = pos; n.connect(s); s.connect(entree); } else n.connect(entree);
    o.start(t); o.stop(tout); sources.push(o);
  }
  return { sources, fin: tout };
}

/* ---------- catalogue : famille, élément, sorte, couleur, octave, puis les sons de l'élément ---------- */
const CATALOGUE = [
  ['Batterie', 'Kick', 'coup', '#FF7A6B', 0, { kick: 'Kick', lourd: 'Kick lourd', kickcourt: 'Kick court', kickdoux: 'Kick doux' }],
  ['Batterie', 'Snare', 'coup', '#F5CF4E', 0, { snare: 'Snare', snaresec: 'Snare sec', snareample: 'Snare ample' }],
  ['Batterie', 'Clap', 'coup', '#FFA24B', 0, { clap: 'Clap', clapsec: 'Clap sec', claplarge: 'Clap large' }],
  ['Batterie', 'Hi-hat fermé', 'coup', '#4CC3F0', 0, { hat: 'Hi-hat fermé', hatcourt: 'Hi-hat court', hatdoux: 'Hi-hat doux' }],
  ['Batterie', 'Hi-hat ouvert', 'coup', '#4CC3F0', 0, { hatouvert: 'Hi-hat ouvert', hatmoyen: 'Hi-hat mi-ouvert', hatlong: 'Hi-hat ouvert long' }],
  ['Batterie', 'Rimshot', 'coup', '#FFA24B', 0, { rim: 'Rimshot', rimgrave: 'Rimshot grave', rimclair: 'Rimshot clair' }],
  ['Batterie', 'Tom', 'coup', '#C9B79C', 0, { tom: 'Tom', tomaigu: 'Tom aigu', tomgrave: 'Tom grave' }],
  ['Batterie', 'Crash', 'coup', '#6C9BFF', 0, { crash: 'Crash', crashcourt: 'Crash court', crashsombre: 'Crash sombre' }],
  ['Batterie', 'Ride', 'coup', '#6C9BFF', 0, { ride: 'Ride', ridecloche: 'Ride cloche', ridedoux: 'Ride doux' }],
  ['Batterie', 'Conga', 'coup', '#C9B79C', 0, { conga: 'Conga', congaaigue: 'Conga aiguë', congaetouffee: 'Conga étouffée' }],
  ['Batterie', 'Shaker', 'coup', '#8BD769', 0, { shaker: 'Shaker', shakercourt: 'Shaker court', shakerdoux: 'Shaker doux' }],
  ['Batterie', 'Cowbell', 'coup', '#F5CF4E', 0, { cowbell: 'Cowbell', cowbellaigue: 'Cowbell aiguë', cowbellcourt: 'Cowbell étouffée' }],
  ['Basses', '808', 'corde', '#A688FF', -2, { b808: 'Basse 808', b808courte: '808 courte', b808saturee: '808 saturée' }],
  ['Basses', 'Basse ronde', 'tenu', '#A688FF', -2, { ronde: 'Basse ronde', bassedouce: 'Basse douce', bassefeutree: 'Basse feutrée' }],
  ['Basses', 'Basse synthé', 'tenu', '#A688FF', -2, { basse: 'Basse synthé', bassecarree: 'Basse carrée', basseacide: 'Basse acide' }],
  ['Claviers', 'Piano', 'corde', '#45D1A8', 0, { piano: 'Piano', pianodoux: 'Piano doux', pianobrillant: 'Piano brillant' }],
  ['Claviers', 'Piano électrique', 'corde', '#45D1A8', 0, { epiano: 'Piano électrique', epianodoux: 'Électrique doux', epianobrillant: 'Électrique brillant' }],
  ['Claviers', 'Orgue', 'tenu', '#45D1A8', 0, { orgue: 'Orgue', orguedoux: 'Orgue doux', orgueplein: 'Orgue plein' }],
  ['Claviers', 'Cloches', 'corde', '#4CC3F0', 0, { cloches: 'Cloches', boite: 'Boîte à musique', vibraphone: 'Vibraphone' }],
  ['Cordes', 'Guitare', 'corde', '#FFA24B', 0, { guitare: 'Guitare', nylon: 'Guitare nylon', etouffee: 'Guitare étouffée' }],
  ['Cordes', 'Violons', 'tenu', '#FFA24B', 0, { violons: 'Violons', violonsdoux: 'Violons doux', violonspiques: 'Violons piqués' }],
  ['Synthés', 'Lead', 'tenu', '#F083D2', 0, { lead: 'Lead', leadcarre: 'Lead carré', leaddoux: 'Lead doux' }],
  ['Synthés', 'Pluck', 'corde', '#F083D2', 0, { pluck: 'Pluck', pluckcourt: 'Pluck court', pluckdoux: 'Pluck doux' }],
  ['Synthés', 'Nappe', 'tenu', '#6C9BFF', 0, { nappe: 'Nappe', nappeclaire: 'Nappe claire', nappesombre: 'Nappe sombre' }],
];
export const SONS = CATALOGUE.flatMap(([famille, element, sorte, couleur, octave, sons]) => Object.entries(sons).map(([id, nom]) => ({ id, nom, famille, element, sorte, couleur, octave })));
export const FAMILLES = [...new Set(CATALOGUE.map(([f]) => f))];
export const elementsDe = (famille) => CATALOGUE.filter(([f]) => f === famille).map(([, e]) => ({ nom: e, sons: SONS.filter((s) => s.famille === famille && s.element === e) }));
const parId = new Map(SONS.map((s) => [s.id, s]));
export const sonParId = (id) => parId.get(id);

const cache = new Map();
/** L'enregistrement calculé d'un son (« coup » ou « corde »), gardé en mémoire après le premier calcul. */
export function tamponDe(ctx, son, k) {
  const sr = ctx.sampleRate, cle = `${sr}/${son.id}/${son.sorte === 'coup' ? '' : k}`;
  let b = cache.get(cle);
  if (!b) {
    const voies = son.sorte === 'coup' ? coups[son.id](sr) : cordes[son.id](k, sr);
    b = new AudioBuffer({ length: voies[0].length, numberOfChannels: voies.length, sampleRate: sr });
    voies.forEach((v, i) => b.copyToChannel(v, i)); cache.set(cle, b);
  }
  return b;
}
