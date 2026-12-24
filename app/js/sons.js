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
const piano = ({ pente = 0, marteau = .35, tenue: long = 1, desaccord = 1 } = {}) => (k, sr) => {
  const f0 = frequence(k), tenue = Math.min(8, Math.max(1, 7 * 2 ** (-(k - 40) / 21))) * long, n = Math.ceil(Math.min(6, tenue) * sr);
  const g = new Float32Array(n), d = new Float32Array(n), raideur = .00032 * 2 ** ((k - 60) / 10), p = 1.05 + Math.max(0, k - 48) / 70 + pente;
  for (let h = 1; h <= 30; h++) {
    const f = f0 * h * Math.sqrt(1 + raideur * h * h), a = (Math.abs(Math.sin(Math.PI * h * .121)) + .05) / h ** p, c = 6.9 / tenue * (1 + .3 * (h - 1));
    sinus(g, f * (1 - .00032 * desaccord), a, c, h * 1.7, sr); sinus(d, f * (1 + .00034 * desaccord), a, c, h * 1.7 + .5, sr);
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
const cloches = ({ partiels = [[1, 1, 1.3], [2.002, .55, 1.9], [2.76, .5, 2.6], [4.07, .3, 3.6], [5.43, .28, 4.8], [8.2, .16, 8], [11.4, .08, 14]], duree = 3.5, tremolo = 0, suivi = 0, choc = 0, coupe = 2600 } = {}) => (k, sr) => {
  const f = frequence(k), n = Math.ceil(duree * sr), g = new Float32Array(n), d = new Float32Array(n);
  const vite = 2 ** ((k - 66) * suivi / 12); partiels.forEach(([r, a, c], i) => { sinus(g, f * r, a, c * vite, i, sr); sinus(d, f * r * 1.0006, a, c * vite, i + .6, sr); });
  if (choc) { const x = bruit(k + 91), h = filtre('bande', coupe, .8, sr); for (let i = 0; i < Math.min(n, sr * .05); i++) { const c = h(x()) * choc * Math.exp(-i / sr * 160); g[i] += c; d[i] += c; } }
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
/** Corde pincée calculée harmonique par harmonique : clavecin, harpe, pizzicato, luths. `point` : endroit où elle est pincée. */
const pincee = ({ pente = .8, base = 1.6, pas = .2, point = .13, duree = 3, choc = .1, aigu = 3000, largeur = .0007, rangs = 36 } = {}) => (k, sr) => {
  const f = frequence(k), vite = 2 ** ((k - 60) / 22), n = Math.ceil(Math.max(.35, duree / Math.max(.6, vite ** .6)) * sr), g = new Float32Array(n), d = new Float32Array(n);
  for (let h = 1; h <= rangs; h++) { const a = (Math.abs(Math.sin(Math.PI * h * point)) + .04) / h ** pente, c = (base + h * pas) * vite; sinus(g, f * h * (1 - largeur), a, c, h * .9, sr); sinus(d, f * h * (1 + largeur), a, c, h * .9 + .4, sr); }
  const x = bruit(k + 131), p = filtre('bande', aigu, .7, sr); let m = 0; for (let i = 0; i < n; i += 5) m = Math.max(m, Math.abs(g[i])); for (let i = 0; i < Math.min(n, sr * .04); i++) { const c = p(x()) * choc * m * Math.exp(-i / sr * 190); g[i] += c; d[i] += c; }
  return niveler([g, d], .58, sr, .0008);
};
/** Guitare électrique poussée dans un ampli : la corde sature, puis le haut-parleur arrondit. */
const ampli = ({ gain = 9, coupe = 3400, quinte = 0, corde = {} } = {}) => (k, sr) => {
  const l = [guitare({ clair: 5200, tenue: 9, doigt: .22, caisse: 0, duree: 4.2, ...corde })(k, sr)[0], ...(quinte ? [guitare({ clair: 5200, tenue: 9, doigt: .22, caisse: 0, duree: 4.2 })(k + quinte, sr)[0]] : [])], bas = filtre('bas', coupe, .8, sr), bas2 = filtre('bas', coupe * 1.25, .6, sr), haut = filtre('haut', 95, .7, sr);
  return niveler([l[0].map((v, i) => bas2(bas(Math.tanh(gain * haut(v + (l[1]?.[i] ?? 0))))))], .5, sr, .001);
};
/** Deux cordes par note, l'une un peu à côté ou à l'octave. */
const doublee = (corde, ecart) => (k, sr) => { const a = guitare(corde)(k, sr)[0], b = guitare(corde)(k + ecart, sr)[0]; return niveler([a.map((v, i) => v + b[i] * .45), a.map((v, i) => v * .55 + b[i] * .9)], .58, sr, .0008); };
/** Le chevalet plat du sitar fait friser la corde : ses aigus s'ouvrent puis se referment. */
const sitar = (k, sr) => { const p = pincee({ pente: .35, base: 1.1, pas: .16, point: .07, duree: 3.6, choc: .2, rangs: 44 })(k, sr), f = frequence(k); return niveler(p.map((b, v) => b.map((x, i) => { const t = i / sr; return x * (1 + .5 * Math.sin(TAU * f * 2 * t + 3 * Math.exp(-t * 2) + v)) + .1 * Math.sin(TAU * f * t) * Math.exp(-t * 1.4); })), .55, sr, .0008); };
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
  pianodroit: piano({ pente: .28, marteau: .55, tenue: .75, desaccord: 3.5 }), bastringue: piano({ pente: -.1, marteau: .6, tenue: .7, desaccord: 13 }), pianofeutre: piano({ pente: 1.35, marteau: .5, tenue: .7 }),
  clavecin: pincee({ pente: .5, base: 1.3, pas: .13, point: .09, duree: 3, choc: .35, aigu: 4600 }), clavinet: guitare({ clair: 6500, tenue: 1.6, doigt: .08, caisse: .1, duree: 1.4 }), epianofm: epiano({ eclat: 1.1, tine: .85, tremolo: 0 }),
  celesta: cloches({ partiels: [[1, 1, 2.2], [4.02, .26, 5], [10.1, .06, 13]], duree: 2.8, suivi: .4, choc: .2 }), glockenspiel: cloches({ partiels: [[1, 1, 1.7], [2.76, .3, 3.4], [5.4, .2, 6], [8.93, .1, 12]], duree: 3, suivi: .4, choc: .3, coupe: 6000 }), tubulaires: cloches({ partiels: [[.5, .22, .9], [1, 1, 1.1], [1.5, .42, 1.5], [2, .5, 1.9], [2.74, .36, 2.6], [3.76, .22, 3.6], [4.97, .14, 5]], duree: 5, choc: .2 }),
  marimba: cloches({ partiels: [[1, 1, 4], [3.98, .24, 13], [10.1, .08, 30]], duree: 1.7, suivi: .7, choc: .5, coupe: 900 }), xylophone: cloches({ partiels: [[1, 1, 9], [3, .45, 16], [6.2, .2, 26]], duree: .9, suivi: .5, choc: .5, coupe: 3200 }), kalimba: cloches({ partiels: [[1, 1, 3], [5.9, .2, 17], [10.6, .07, 30]], duree: 2, suivi: .5, choc: .45, coupe: 1500 }), steeldrum: cloches({ partiels: [[1, 1, 2.6], [2.003, .65, 3.2], [3.01, .3, 5], [4.12, .18, 7], [5.4, .1, 10]], duree: 2, suivi: .3, choc: .2 }),
  folk: guitare({ clair: 6200, tenue: 5.4, doigt: .14, caisse: .7 }), electrique: guitare({ clair: 3000, tenue: 6, doigt: .24, caisse: .1, duree: 3.8 }), saturee: ampli(), puissance: ampli({ gain: 7, coupe: 2900, quinte: 7 }), douzecordes: doublee({ clair: 6400, tenue: 5, doigt: .13, caisse: .5 }, 12.06), ukulele: guitare({ clair: 2600, tenue: 1.7, doigt: .3, caisse: 1.2, duree: 1.6 }), banjo: guitare({ clair: 8500, tenue: 1.1, doigt: .07, caisse: .4, duree: 1.3 }), mandoline: doublee({ clair: 7200, tenue: 1.8, doigt: .1, caisse: .4, duree: 1.8 }, .09),
  harpe: pincee({ pente: 1.25, base: .9, pas: .45, point: .4, duree: 4, choc: .06, aigu: 1500, largeur: .0004 }), koto: pincee({ pente: .7, base: 1.8, pas: .32, point: .06, duree: 2.6, choc: .4, aigu: 3600 }), sitar, pizzicato: pincee({ pente: 1.1, base: 9, pas: 1.8, point: .3, duree: .8, choc: .3, aigu: 1100, largeur: .0016 }),
  contrebasse: guitare({ clair: 750, tenue: 2.2, doigt: .28, caisse: 1.2, duree: 2 }), bassedoigts: guitare({ clair: 1300, tenue: 4.4, doigt: .2, caisse: .4, duree: 3 }), slap: guitare({ clair: 6800, tenue: 3.4, doigt: .06, caisse: .5, duree: 2.4 }),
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
  // cordes frottées
  violon: { ondes: [['violon', 0, 0, .8, 0]], a: .07, d: .3, s: .9, r: .16, formants: [[480, 2, .5], [1100, 2.4, .5], [2700, 1.6, .7]], direct: .45, souffle: [.012, 5200, .8, 2.5], vibrato: [5.8, 17, .3], niveau: .85 },
  violoncelle: { ondes: [['violon', 0, 0, .8, 0], ['sawtooth', 3, 0, .16, 0]], a: .09, d: .35, s: .9, r: .22, formants: [[220, 1.8, .6], [600, 2, .5], [1500, 1.6, .5]], direct: .45, souffle: [.012, 2600, .8, 2.5], vibrato: [5.2, 14, .35], niveau: .8 },
  contrebassearchet: { ondes: [['violon', 0, 0, .8, 0], ['triangle', 0, 0, .3, 0]], a: .12, d: .4, s: .9, r: .24, coupe: 700, ouvre: 700, ferme: .5, q: .7, vibrato: [4.8, 9, .4], niveau: .8 },
  tremolos: { ondes: [['sawtooth', -9, 0, .3, -.5], ['sawtooth', 9, 0, .3, .5], ['sawtooth', 1, 0, .22, 0]], a: .08, d: .3, s: .9, r: .3, coupe: 2300, ouvre: 700, ferme: .5, q: .7, tremolo: [11.5, .75], niveau: .62 },
  // cuivres
  trompette: { ondes: [['trompette', 0, 0, .9, 0]], a: .03, d: .25, s: .85, r: .1, coupe: 2600, ouvre: 3800, monte: .05, ferme: .5, q: .8, glisse: [-55, .02], vibrato: [5.4, 9, .45], souffle: [.008, 3800, .7, 4], niveau: .62 },
  trombone: { ondes: [['trombone', 0, 0, .9, 0]], a: .045, d: .3, s: .88, r: .12, coupe: 1500, ouvre: 2300, monte: .07, ferme: .5, q: .8, glisse: [-70, .03], vibrato: [5, 7, .5], niveau: .68 },
  cor: { ondes: [['cor', 0, 0, .9, 0], ['cor', 4, 0, .3, 0]], a: .08, d: .4, s: .9, r: .2, coupe: 900, ouvre: 1000, monte: .1, ferme: .6, q: .7, glisse: [-40, .03], niveau: .8 },
  tuba: { ondes: [['cor', 0, 0, .9, 0], ['trombone', 0, 0, .25, 0]], a: .05, d: .35, s: .88, r: .14, coupe: 620, ouvre: 700, monte: .07, ferme: .5, q: .7, niveau: .85 },
  cuivres: { ondes: [['trompette', -9, 0, .36, -.5], ['trompette', 8, 0, .36, .5], ['trombone', 0, 0, .3, 0], ['sawtooth', 3, 0, .12, 0]], a: .035, d: .3, s: .85, r: .14, coupe: 2100, ouvre: 3600, monte: .05, ferme: .5, q: .8, glisse: [-45, .025], niveau: .55 },
  sax: { ondes: [['sax', 0, 0, .9, 0]], a: .035, d: .25, s: .88, r: .11, formants: [[650, 1.6, .6], [1400, 1.8, .6], [3000, 1.6, .4]], direct: .4, glisse: [-60, .03], vibrato: [5.3, 13, .35], souffle: [.022, 3200, .6, 2.6], niveau: .78 },
  saxtenor: { ondes: [['sax', 0, 0, .9, 0], ['sawtooth', 4, 0, .12, 0]], a: .045, d: .3, s: .88, r: .13, formants: [[420, 1.6, .7], [950, 1.8, .6], [2200, 1.6, .4]], direct: .4, glisse: [-70, .035], vibrato: [4.9, 13, .4], souffle: [.03, 2400, .6, 2.6], niveau: .78 },
  // bois
  flute: { ondes: [['flute', 0, 0, .9, 0]], a: .06, d: .2, s: .92, r: .12, vibrato: [5.2, 10, .3], souffle: [.045, 2, 1.2, 2.6], tremolo: [5.2, .12], niveau: .72 },
  flutepan: { ondes: [['sine', 0, 0, .85, 0], ['sine', 0, 1, .1, 0]], a: .045, d: .3, s: .8, r: .18, souffle: [.16, 1.5, 1.6, 3.2], glisse: [35, .03], vibrato: [4.8, 7, .4], niveau: .72 },
  clarinette: { ondes: [['clarinette', 0, 0, .9, 0]], a: .04, d: .2, s: .92, r: .1, coupe: 2300, ouvre: 1500, monte: .04, ferme: .4, q: .6, souffle: [.007, 2600, .7, 3], niveau: .72 },
  hautbois: { ondes: [['hautbois', 0, 0, .8, 0]], a: .035, d: .2, s: .9, r: .09, formants: [[1050, 2, .6], [2900, 2, .5]], direct: .5, vibrato: [5.6, 11, .3], niveau: .62 },
  basson: { ondes: [['basson', 0, 0, .9, 0]], a: .045, d: .25, s: .88, r: .1, coupe: 1400, ouvre: 900, ferme: .4, q: .8, vibrato: [5, 7, .4], niveau: .72 },
  harmonica: { ondes: [['harmonica', -3, 0, .5, -.2], ['harmonica', 4, 0, .5, .2]], a: .04, d: .2, s: .9, r: .08, glisse: [-45, .03], tremolo: [5.6, .22], souffle: [.014, 3000, .7, 2], niveau: .55 },
  accordeon: { ondes: [['accordeon', -11, 0, .4, -.35], ['accordeon', 0, 0, .4, 0], ['accordeon', 12, 0, .4, .35]], a: .035, d: .2, s: .95, r: .07, coupe: 4200, ouvre: 1200, ferme: .4, q: .6, niveau: .48 },
  // voix
  choeur: { ondes: [['sawtooth', -11, 0, .3, -.6], ['sawtooth', 10, 0, .3, .6], ['sawtooth', -3, 0, .3, .2], ['sawtooth', 4, 0, .3, -.2]], a: .22, d: .5, s: .92, r: .5, formants: [[760, 6, 1], [1180, 7, .75], [2850, 8, .4], [3900, 8, .22]], direct: .035, vibrato: [5, 13, .3], souffle: [.01, 3000, .5, 1], niveau: 1.7 },
  choeurou: { ondes: [['sawtooth', -10, 0, .3, -.6], ['sawtooth', 9, 0, .3, .6], ['sawtooth', 2, 0, .3, 0]], a: .28, d: .5, s: .92, r: .6, formants: [[340, 5, 1], [760, 7, .4], [2500, 9, .1]], direct: .03, vibrato: [4.8, 11, .35], niveau: 1.7 },
  voixsolo: { ondes: [['sawtooth', 0, 0, .5, 0], ['puls25', 3, 0, .14, 0]], a: .09, d: .3, s: .9, r: .25, formants: [[680, 7, 1], [1250, 8, .7], [2700, 9, .45], [3400, 9, .3]], direct: .03, glisse: [-90, .05], vibrato: [5.6, 26, .35], souffle: [.008, 4000, .6, 2], niveau: 2 },
  // orgues, basses et synthés
  orgueeglise: { ondes: [['eglise', -2, 0, .5, -.4], ['eglise', 3, 0, .5, .4], ['eglise', 0, -1, .35, 0], ['sine', 0, 2, .12, 0]], a: .05, d: .2, s: 1, r: .5, souffle: [.012, 3200, .6, 3], niveau: .5 },
  reese: { ondes: [['sawtooth', -19, 0, .45, 0], ['sawtooth', 18, 0, .45, 0], ['sine', 0, 0, .5, 0]], a: .006, d: .3, s: .92, r: .1, coupe: 620, ouvre: 500, ferme: .4, q: 1.4, niveau: .7 },
  wobble: { ondes: [['sawtooth', -7, 0, .45, 0], ['square', 7, 0, .4, 0], ['sine', 0, 0, .4, 0]], a: .005, d: .2, s: .95, r: .08, coupe: 620, ouvre: 300, ferme: .3, q: 7, vague: [4.2, 1900], niveau: .55 },
  supersaw: { ondes: [['sawtooth', 0, 0, .24, 0], ['sawtooth', -8, 0, .2, -.35], ['sawtooth', 9, 0, .2, .35], ['sawtooth', -17, 0, .17, -.7], ['sawtooth', 18, 0, .17, .7], ['sawtooth', -26, 0, .12, -.9], ['sawtooth', 27, 0, .12, .9]], a: .006, d: .4, s: .82, r: .2, coupe: 5200, ouvre: 7000, ferme: .5, q: .7, niveau: .5 },
  huitbits: { ondes: [['puls25', 0, 0, .8, 0]], a: .002, d: .16, s: .7, r: .04, vibrato: [6, 12, .25], niveau: .42 },
  theremine: { ondes: [['sine', 0, 0, .9, 0], ['triangle', 0, 0, .14, 0]], a: .12, d: .3, s: .95, r: .22, glisse: [-190, .06], vibrato: [6, 34, .12], niveau: .7 },
  synthcuivres: { ondes: [['sawtooth', -7, 0, .4, -.35], ['sawtooth', 7, 0, .4, .35], ['puls25', 0, -1, .2, 0]], a: .05, d: .5, s: .75, r: .2, coupe: 520, ouvre: 2100, monte: .15, ferme: .6, q: 1.2, niveau: .56 },
  stab: { ondes: [['sawtooth', -9, 0, .4, -.4], ['sawtooth', 9, 0, .4, .4], ['square', 0, 0, .2, 0]], a: .003, d: .22, s: .02, r: .12, coupe: 700, ouvre: 6500, ferme: .16, q: 2.4, niveau: .72 },
  nappeverre: { ondes: [['verre', -7, 0, .45, -.6], ['verre', 7, 0, .45, .6], ['sine', 0, 1, .1, 0]], a: .3, d: 1, s: .85, r: 1.6, tremolo: [3.4, .18], vibrato: [.5, 5, 0], niveau: .62 },
  nappechorale: { ondes: [['sawtooth', -12, 0, .3, -.7], ['sawtooth', 12, 0, .3, .7], ['triangle', 0, -1, .3, 0]], a: .6, d: 1, s: .92, r: 1.4, formants: [[520, 3, .9], [1050, 4, .6], [2600, 5, .3]], direct: .12, vibrato: [.4, 6, 0], niveau: 1 },
};

/** Force de chaque harmonique : ce qui distingue une clarinette d'un hautbois. */
const etroite = (d) => Array.from({ length: 40 }, (_, i) => Math.abs(Math.sin(Math.PI * (i + 1) * d)) / (i + 1));
const TIMBRES = {
  flute: [1, .3, .15, .05, .03], clarinette: [1, .04, .72, .06, .48, .08, .22, .1, .14, .06, .08], hautbois: [.5, .65, 1, .9, .55, .35, .4, .3, .2, .12, .08, .05], basson: [.45, .9, 1, .7, .35, .3, .25, .15, .1, .08],
  trompette: [.55, .8, 1, .9, .75, .6, .45, .35, .26, .2, .15, .1, .08, .06], trombone: [.7, 1, .9, .7, .5, .36, .25, .17, .11, .07], cor: [1, .75, .45, .25, .13, .07, .04], sax: [.8, 1, .7, .62, .45, .35, .3, .18, .16, .1, .08, .05],
  harmonica: [.7, .6, 1, .5, .6, .4, .35, .3, .2, .15, .12, .1], accordeon: [.8, .7, .75, .6, .5, .45, .35, .3, .25, .2, .15, .1], eglise: [1, .8, .5, .6, .2, .3, .1, .35, .05, .15, 0, .1, 0, 0, 0, .16], violon: [1, .6, .65, .5, .35, .4, .22, .2, .18, .15, .12, .1, .09, .08, .07, .06, .05, .04],
  verre: [1, 0, 0, .32, 0, 0, .14, 0, 0, .05], puls25: etroite(.25), puls12: etroite(.125),
};
const parContexte = new WeakMap();
function outils(ctx) { let o = parContexte.get(ctx); if (!o) { const n = bruit(301), souffle = new AudioBuffer({ length: ctx.sampleRate * 2, sampleRate: ctx.sampleRate }), d = souffle.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = n(); parContexte.set(ctx, o = { ondes: new Map(), souffle }); } return o; }
function onde(ctx, nom) { const { ondes } = outils(ctx); let w = ondes.get(nom); if (!w) { const l = TIMBRES[nom]; w = ctx.createPeriodicWave(new Float32Array(l.length + 1), Float32Array.from([0, ...l])); ondes.set(nom, w); } return w; }

/** Fait sonner un son tenu ; renvoie ses sources, sa durée totale et le temps qu'il met à s'éteindre. `etire` allonge ou raccourcit cette fin. */
export function sonTenu(ctx, sortie, nom, k, v, t, duree, etire = 1) {
  const p = tenus[nom], f = frequence(k), g = ctx.createGain(), fin = t + duree, r = p.r * etire, tout = fin + r * 2.2 + .05, sources = [];
  g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(v * p.niveau, t, p.a / 3);
  if (p.a < duree) g.gain.setTargetAtTime(v * p.niveau * p.s, t + p.a, p.d / 3);
  g.gain.setTargetAtTime(0, fin, r / 3); g.connect(sortie);
  let entree = g;
  if (p.formants) { // la bouche ou la caisse : quelques bandes ressortent, toujours aux mêmes hauteurs
    entree = ctx.createGain(); if (p.direct) { const x = ctx.createGain(); x.gain.value = p.direct; entree.connect(x).connect(g); }
    for (const [ff, q, a] of p.formants) { const b = ctx.createBiquadFilter(), x = ctx.createGain(); b.type = 'bandpass'; b.frequency.value = ff; b.Q.value = q; x.gain.value = a; entree.connect(b).connect(x).connect(g); }
  }
  if (p.tremolo) { const o = ctx.createOscillator(), x = ctx.createGain(), m = ctx.createGain(); o.frequency.value = p.tremolo[0]; x.gain.value = p.tremolo[1] / 2; m.gain.value = 1 - p.tremolo[1] / 2; o.connect(x).connect(m.gain); m.connect(entree); entree = m; o.start(t); o.stop(tout); sources.push(o); }
  if (p.coupe) {
    const apres = entree; entree = ctx.createBiquadFilter(); entree.type = 'lowpass'; entree.Q.value = p.q;
    const suivi = 2 ** ((k - 60) / 24), bas = Math.min(15000, p.coupe * suivi), haut = Math.min(17000, (p.coupe + p.ouvre * (.35 + .65 * v)) * suivi);
    if (p.monte) { entree.frequency.setValueAtTime(bas * .3, t); entree.frequency.setTargetAtTime(haut, t, p.monte / 2); entree.frequency.setTargetAtTime(bas, t + p.monte * 2, p.ferme / 2); } // un cuivre s'ouvre en soufflant
    else { entree.frequency.setValueAtTime(haut, t); entree.frequency.setTargetAtTime(bas, t, p.ferme / 2); }
    if (p.vague) { const o = ctx.createOscillator(), x = ctx.createGain(); o.frequency.value = p.vague[0]; x.gain.value = p.vague[1]; o.connect(x).connect(entree.detune); o.start(t); o.stop(tout); sources.push(o); }
    entree.connect(apres);
  }
  if (p.souffle) { // le bruit de l'air, plus fort à l'attaque
    const [niveau, centre, q, attaque] = p.souffle, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), x = ctx.createGain(); s.buffer = outils(ctx).souffle; s.loop = true; b.type = 'bandpass'; b.frequency.value = Math.min(12000, centre < 30 ? f * centre : centre); b.Q.value = q;
    x.gain.setValueAtTime(niveau * attaque, t); x.gain.setTargetAtTime(niveau, t + .02, .05); s.connect(b).connect(x).connect(g); s.start(t, (k * .137) % 1.5); s.stop(tout); sources.push(s);
  }
  let vib = null;
  if (p.vibrato) {
    const [vitesse, ampleur, retard] = p.vibrato, o = ctx.createOscillator(); vib = ctx.createGain(); o.frequency.value = vitesse;
    vib.gain.setValueAtTime(retard ? 0 : ampleur, t); if (retard) vib.gain.setTargetAtTime(ampleur, t + retard, .25);
    o.connect(vib); o.start(t); o.stop(tout); sources.push(o);
  }
  for (const [forme, ecart, octave, niveau, pos] of p.ondes) {
    const o = ctx.createOscillator(), n = ctx.createGain(); if (TIMBRES[forme]) o.setPeriodicWave(onde(ctx, forme)); else o.type = forme; o.frequency.value = f * 2 ** octave; o.detune.value = ecart; n.gain.value = niveau;
    if (p.glisse) { o.frequency.setValueAtTime(f * 2 ** (octave + p.glisse[0] / 1200), t); o.frequency.setTargetAtTime(f * 2 ** octave, t, p.glisse[1]); }
    vib?.connect(o.detune); o.connect(n);
    if (pos) { const s = ctx.createStereoPanner(); s.pan.value = pos; n.connect(s); s.connect(entree); } else n.connect(entree);
    o.start(t); o.stop(tout); sources.push(o);
  }
  return { sources, fin: tout, relache: r / 3 };
}

/* ---------- catalogue : famille, élément, sorte, couleur, octave, puis les sons de l'élément ---------- */
const CATALOGUE = [
  ['Batterie', 'Kick', 'coup', '#D9736A', 0, { kick: 'Kick', lourd: 'Kick lourd', kickcourt: 'Kick court', kickdoux: 'Kick doux' }],
  ['Batterie', 'Snare', 'coup', '#CBAE58', 0, { snare: 'Snare', snaresec: 'Snare sec', snareample: 'Snare ample' }],
  ['Batterie', 'Clap', 'coup', '#D9935A', 0, { clap: 'Clap', clapsec: 'Clap sec', claplarge: 'Clap large' }],
  ['Batterie', 'Hi-hat fermé', 'coup', '#559FC2', 0, { hat: 'Hi-hat fermé', hatcourt: 'Hi-hat court', hatdoux: 'Hi-hat doux' }],
  ['Batterie', 'Hi-hat ouvert', 'coup', '#559FC2', 0, { hatouvert: 'Hi-hat ouvert', hatmoyen: 'Hi-hat mi-ouvert', hatlong: 'Hi-hat ouvert long' }],
  ['Batterie', 'Rimshot', 'coup', '#D9935A', 0, { rim: 'Rimshot', rimgrave: 'Rimshot grave', rimclair: 'Rimshot clair' }],
  ['Batterie', 'Tom', 'coup', '#A79C8B', 0, { tom: 'Tom', tomaigu: 'Tom aigu', tomgrave: 'Tom grave' }],
  ['Batterie', 'Crash', 'coup', '#6A8FDB', 0, { crash: 'Crash', crashcourt: 'Crash court', crashsombre: 'Crash sombre' }],
  ['Batterie', 'Ride', 'coup', '#6A8FDB', 0, { ride: 'Ride', ridecloche: 'Ride cloche', ridedoux: 'Ride doux' }],
  ['Batterie', 'Conga', 'coup', '#A79C8B', 0, { conga: 'Conga', congaaigue: 'Conga aiguë', congaetouffee: 'Conga étouffée' }],
  ['Batterie', 'Shaker', 'coup', '#7FB077', 0, { shaker: 'Shaker', shakercourt: 'Shaker court', shakerdoux: 'Shaker doux' }],
  ['Batterie', 'Cowbell', 'coup', '#CBAE58', 0, { cowbell: 'Cowbell', cowbellaigue: 'Cowbell aiguë', cowbellcourt: 'Cowbell étouffée' }],
  ['Basses', '808', 'corde', '#9480D2', -2, { b808: 'Basse 808', b808courte: '808 courte', b808saturee: '808 saturée' }],
  ['Basses', 'Basse', 'corde', '#9480D2', -2, { bassedoigts: 'Basse électrique', slap: 'Basse slap', contrebasse: 'Contrebasse' }],
  ['Basses', 'Basse ronde', 'tenu', '#9480D2', -2, { ronde: 'Basse ronde', bassedouce: 'Basse douce', bassefeutree: 'Basse feutrée' }],
  ['Basses', 'Basse synthé', 'tenu', '#9480D2', -2, { basse: 'Basse synthé', bassecarree: 'Basse carrée', basseacide: 'Basse acide', reese: 'Basse reese', wobble: 'Basse wobble' }],
  ['Pianos', 'Piano', 'corde', '#55AB98', 0, { piano: 'Piano', pianodoux: 'Piano doux', pianobrillant: 'Piano brillant', pianodroit: 'Piano droit', pianofeutre: 'Piano feutré', bastringue: 'Piano bastringue' }],
  ['Claviers', 'Piano électrique', 'corde', '#55AB98', 0, { epiano: 'Piano électrique', epianodoux: 'Électrique doux', epianobrillant: 'Électrique brillant', epianofm: 'Électrique FM' }],
  ['Claviers', 'Clavecin', 'corde', '#55AB98', 0, { clavecin: 'Clavecin', clavinet: 'Clavinet' }],
  ['Orgues', 'Orgue', 'tenu', '#7FB077', 0, { orgue: 'Orgue', orguedoux: 'Orgue doux', orgueplein: 'Orgue plein', orgueeglise: 'Orgue d’église', accordeon: 'Accordéon' }],
  ['Cloches et lames', 'Cloches', 'corde', '#559FC2', 0, { cloches: 'Cloches', boite: 'Boîte à musique', vibraphone: 'Vibraphone', marimba: 'Marimba', kalimba: 'Kalimba', steeldrum: 'Steel drum', tubulaires: 'Cloches tubulaires' }],
  ['Cloches et lames', 'Cloches', 'corde', '#559FC2', 1, { celesta: 'Célesta', glockenspiel: 'Glockenspiel', xylophone: 'Xylophone' }],
  ['Guitares', 'Guitare', 'corde', '#D9935A', 0, { guitare: 'Guitare', nylon: 'Guitare nylon', folk: 'Guitare folk', douzecordes: 'Guitare 12 cordes', electrique: 'Guitare électrique', etouffee: 'Guitare étouffée' }],
  ['Guitares', 'Guitare', 'corde', '#D9935A', -1, { saturee: 'Guitare saturée', puissance: 'Accords saturés' }],
  ['Guitares', 'Guitare', 'corde', '#D9935A', 0, { ukulele: 'Ukulélé', banjo: 'Banjo', mandoline: 'Mandoline' }],
  ['Cordes', 'Violons', 'tenu', '#D9736A', 0, { violons: 'Violons', violonsdoux: 'Violons doux', violonspiques: 'Violons piqués', tremolos: 'Violons trémolo', violon: 'Violon solo' }],
  ['Cordes', 'Violons', 'tenu', '#D9736A', -1, { violoncelle: 'Violoncelle' }], ['Cordes', 'Violons', 'tenu', '#D9736A', -2, { contrebassearchet: 'Contrebasse à l’archet' }],
  ['Cordes', 'Harpe', 'corde', '#D9736A', 0, { pizzicato: 'Pizzicato', harpe: 'Harpe', koto: 'Koto', sitar: 'Sitar' }],
  ['Cuivres', 'Cuivres', 'tenu', '#CBAE58', 0, { trompette: 'Trompette', cuivres: 'Section de cuivres', sax: 'Saxophone alto' }], ['Cuivres', 'Cuivres', 'tenu', '#CBAE58', -1, { trombone: 'Trombone', cor: 'Cor', saxtenor: 'Saxophone ténor' }], ['Cuivres', 'Cuivres', 'tenu', '#CBAE58', -2, { tuba: 'Tuba' }],
  ['Bois', 'Bois', 'tenu', '#7FB077', 0, { flute: 'Flûte', flutepan: 'Flûte de pan', clarinette: 'Clarinette', hautbois: 'Hautbois', harmonica: 'Harmonica' }], ['Bois', 'Bois', 'tenu', '#7FB077', -1, { basson: 'Basson' }],
  ['Voix', 'Chœur', 'tenu', '#C27DAF', 0, { choeur: 'Chœur « ah »', choeurou: 'Chœur « ou »', voixsolo: 'Voix solo' }],
  ['Leads', 'Lead', 'tenu', '#C27DAF', 0, { lead: 'Lead', leadcarre: 'Lead carré', leaddoux: 'Lead doux', supersaw: 'Supersaw', huitbits: 'Lead 8 bits', synthcuivres: 'Cuivres synthé', theremine: 'Thérémine' }],
  ['Plucks', 'Pluck', 'corde', '#C27DAF', 0, { pluck: 'Pluck', pluckcourt: 'Pluck court', pluckdoux: 'Pluck doux' }], ['Plucks', 'Pluck', 'tenu', '#C27DAF', 0, { stab: 'Stab' }],
  ['Nappes', 'Nappe', 'tenu', '#6A8FDB', 0, { nappe: 'Nappe', nappeclaire: 'Nappe claire', nappesombre: 'Nappe sombre', nappeverre: 'Nappe de verre', nappechorale: 'Nappe chorale' }],
];
export const SONS = CATALOGUE.flatMap(([famille, element, sorte, couleur, octave, sons]) => Object.entries(sons).map(([id, nom]) => ({ id, nom, famille, element, sorte, couleur, octave })));
/** Familles d'instruments, dans l'ordre de la section Instruments. */
export const FAMILLES = ['Pianos', 'Claviers', 'Orgues', 'Cloches et lames', 'Guitares', 'Basses', 'Cordes', 'Cuivres', 'Bois', 'Voix', 'Leads', 'Plucks', 'Nappes'];
export const calculerCorde = (id, k, sr) => cordes[id](k, sr); // pour les essais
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
