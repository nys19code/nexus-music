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

/* ---------- batterie ---------- */
const coups = {
  kick(sr) {
    const o = glisse(sr, (t) => 47 + 150 * Math.exp(-t * 34) + 700 * Math.exp(-t * 260)), n = bruit(3), h = filtre('haut', 2500, .7, sr);
    return niveler([calculer(.55, sr, (t) => Math.tanh(1.7 * o(t) * Math.exp(-Math.max(0, t - .05) * 9)) + .18 * h(n()) * Math.exp(-t * 220))], .95, sr);
  },
  lourd(sr) {
    const o = glisse(sr, (t) => 41 + 190 * Math.exp(-t * 26) + 500 * Math.exp(-t * 200)), n = bruit(9);
    return niveler([calculer(.95, sr, (t) => Math.tanh(2.6 * o(t) * Math.exp(-Math.max(0, t - .09) * 4.6)) + .12 * n() * Math.exp(-t * 300))], .95, sr);
  },
  snare(sr) {
    const a = glisse(sr, (t) => 178 + 90 * Math.exp(-t * 60)), b = glisse(sr, (t) => 331 + 120 * Math.exp(-t * 70)), n = bruit(5), h = filtre('haut', 1300, .7, sr), p = filtre('bande', 4300, .6, sr);
    return niveler([calculer(.34, sr, (t) => { const x = n(); return Math.tanh(.9 * a(t) * Math.exp(-t * 21) + .45 * b(t) * Math.exp(-t * 30) + (h(x) * .55 + p(x) * .8) * Math.exp(-t * 15)); })], .82, sr);
  },
  rim(sr) {
    const a = glisse(sr, () => 1710), b = glisse(sr, () => 520), n = bruit(8), p = filtre('bande', 3200, 1.4, sr);
    return niveler([calculer(.09, sr, (t) => (a(t) * .6 + b(t) * .8) * Math.exp(-t * 75) + p(n()) * Math.exp(-t * 160))], .6, sr);
  },
  clap(sr) {
    const voie = (g, d) => { const n = bruit(g), p = filtre('bande', 1250, 1.1, sr), h = filtre('haut', 650, .7, sr);
      return calculer(.36, sr, (t) => { let e = 0; for (const r of [0, .010 + d, .021, .031 - d]) if (t >= r) e = Math.max(e, Math.exp(-(t - r) * (r > .03 - d ? 17 : 150))); return Math.tanh(2.4 * h(p(n())) * e); }); };
    return niveler([voie(11, 0), voie(12, .0014)], .72, sr);
  },
  hat(sr) { const n = bruit(21), h = filtre('haut', 7200, .8, sr), h2 = filtre('haut', 6000, .7, sr); return niveler([calculer(.11, sr, (t) => h2(h(metal(t, 1.52) * 1.1 + n() * .5)) * Math.exp(-t * 48))], .46, sr); },
  hatouvert(sr) { const n = bruit(22), h = filtre('haut', 6800, .8, sr), h2 = filtre('haut', 5600, .7, sr); return niveler([calculer(.6, sr, (t) => h2(h(metal(t, 1.52) * 1.1 + n() * .55)) * Math.exp(-t * 7.5))], .42, sr); },
  crash(sr) {
    const voie = (g, k) => { const n = bruit(g), h = filtre('haut', 3400, .6, sr), p = filtre('bande', 5200, .5, sr); return calculer(2.4, sr, (t) => { const x = n(); return (h(metal(t, k) * .7 + x) + p(x)) * (Math.exp(-t * 2.1) + .6 * Math.exp(-t * 14)); }); };
    return niveler([voie(31, 2.03), voie(32, 2.11)], .5, sr);
  },
  ride(sr) {
    const n = bruit(41), h = filtre('haut', 5200, .8, sr), b = new Float32Array(Math.ceil(1.8 * sr));
    for (const [f, a] of [[2960, .5], [4130, .4], [5370, .35], [6480, .3], [7910, .2]]) sinus(b, f, a, 3.2, f, sr);
    for (let i = 0; i < b.length; i++) { const t = i / sr; b[i] = b[i] * .5 + h(metal(t, 2.4) + n() * .7) * (.5 * Math.exp(-t * 3) + .8 * Math.exp(-t * 40)); }
    return niveler([b], .4, sr, .0005);
  },
  tom(sr) { const o = glisse(sr, (t) => 104 + 70 * Math.exp(-t * 17)), n = bruit(51), p = filtre('bas', 1800, .7, sr); return niveler([calculer(.55, sr, (t) => Math.tanh(1.4 * o(t) * Math.exp(-t * 6.5)) + .3 * p(n()) * Math.exp(-t * 60))], .85, sr); },
  conga(sr) { const o = glisse(sr, (t) => 212 + 46 * Math.exp(-t * 40)), q = glisse(sr, () => 540), n = bruit(61), p = filtre('bande', 1500, 1, sr); return niveler([calculer(.34, sr, (t) => o(t) * Math.exp(-t * 11) + .22 * q(t) * Math.exp(-t * 34) + .5 * p(n()) * Math.exp(-t * 130))], .75, sr, .0005); },
  shaker(sr) { const n = bruit(71), p = filtre('bande', 7300, .9, sr); return niveler([calculer(.13, sr, (t) => p(n()) * Math.min(1, t / .024) * Math.exp(-Math.max(0, t - .024) * 42))], .4, sr); },
  cowbell(sr) { const p = filtre('bande', 1000, .9, sr); return niveler([calculer(.42, sr, (t) => p(carre(t, 562) + carre(t, 845)) * (.6 * Math.exp(-t * 60) + .5 * Math.exp(-t * 9)))], .5, sr); },
};

/* ---------- sons pincés ou frappés : un calcul par touche ---------- */
const cordes = {
  piano(k, sr) {
    const f0 = frequence(k), tenue = Math.min(8, Math.max(1, 7 * 2 ** (-(k - 40) / 21))), n = Math.ceil(Math.min(6, tenue) * sr);
    const g = new Float32Array(n), d = new Float32Array(n), raideur = .00032 * 2 ** ((k - 60) / 10), pente = 1.05 + Math.max(0, k - 48) / 70;
    for (let h = 1; h <= 30; h++) {
      const f = f0 * h * Math.sqrt(1 + raideur * h * h), a = (Math.abs(Math.sin(Math.PI * h * .121)) + .05) / h ** pente, c = 6.9 / tenue * (1 + .3 * (h - 1));
      sinus(g, f * .99968, a, c, h * 1.7, sr); sinus(d, f * 1.00034, a, c, h * 1.7 + .5, sr);
      sinus(g, f * 1.0002, a * .45, c * .38, h * 2.3, sr); sinus(d, f * .9998, a * .45, c * .38, h * 2.3 + .9, sr);
    }
    const x = bruit(k + 7), b = filtre('bas', 900 + f0 * 2, .7, sr); let m = 0; for (let i = 0; i < n; i += 7) m = Math.max(m, Math.abs(g[i]));
    for (let i = 0; i < Math.min(n, sr * .06); i++) { const c = b(x()) * .35 * m * Math.exp(-i / sr * 90); g[i] += c; d[i] += c; }
    return niveler([g, d], .62, sr, .0015);
  },
  epiano(k, sr) {
    const w = TAU * frequence(k), eclat = Math.min(1.7, 1.5 * 2 ** (-(k - 60) / 24)), v = (dec) => calculer(3.6, sr, (t) => {
      const e = Math.exp(-t * (1 + (k - 36) / 40)); return e * (Math.sin(w * t + eclat * Math.exp(-t * 3.2) * Math.sin(w * t)) + .12 * Math.exp(-t * 14) * Math.sin(w * 14 * t) * (k < 84 ? 1 : 0)) * (1 + .13 * Math.sin(TAU * 4.6 * t + dec)); });
    return niveler([v(0), v(Math.PI)], .6, sr, .002);
  },
  cloches(k, sr) {
    const f = frequence(k), n = Math.ceil(3.5 * sr), g = new Float32Array(n), d = new Float32Array(n);
    [[1, 1, 1.3], [2.002, .55, 1.9], [2.76, .5, 2.6], [4.07, .3, 3.6], [5.43, .28, 4.8], [8.2, .16, 8], [11.4, .08, 14]].forEach(([r, a, c], i) => { sinus(g, f * r, a, c, i, sr); sinus(d, f * r * 1.0006, a, c, i + .6, sr); });
    return niveler([g, d], .5, sr, .001);
  },
  pluck(k, sr) {
    const f = frequence(k), n = Math.ceil(1.5 * sr), g = new Float32Array(n), d = new Float32Array(n);
    for (let h = 1; h <= 34; h++) { const a = 1 / h, c = 3.4 + h * 1.5; sinus(g, f * h * .9982, a, c, 0, sr); sinus(d, f * h * 1.0018, a, c, 0, sr); sinus(g, f * h, a * .7, c, 1, sr); sinus(d, f * h, a * .7, c, 1, sr); }
    return niveler([g, d], .55, sr, .001);
  },
  guitare(k, sr) {
    const f = frequence(k), p = sr / f - .5, l = Math.floor(p), fr = p - l, a = (1 - fr) / (1 + fr), x = bruit(k * 13 + 5), lisse = filtre('bas', 3800 + f * 3, .6, sr);
    const ligne = Float32Array.from({ length: l }, () => lisse(x())), pince = Math.max(1, Math.floor(l * .18)), dep = ligne.map((v, i) => v - ligne[(i + pince) % l] * .9);
    const perte = Math.exp(-6.9 / (Math.min(6, 4.6 * 2 ** (-(k - 45) / 24)) * f)); let i = 0, av = 0, xa = 0, ya = 0;
    const corps = filtre('bande', 190, .9, sr), b = calculer(3.4, sr, () => { const v = dep[i], m = (v + av) * .5 * perte; av = v; ya = a * m + xa - a * ya; xa = m; dep[i] = ya; i = (i + 1) % l; return v + corps(v) * .8; });
    return niveler([b], .6, sr, .0008);
  },
  b808(k, sr) {
    const f = frequence(k), o = glisse(sr, (t) => f * (1 + 2.6 * Math.exp(-t * 42))), n = bruit(77);
    return niveler([calculer(2.6, sr, (t) => Math.tanh(2.1 * o(t) * Math.exp(-t * 1.25)) + .1 * n() * Math.exp(-t * 260))], .88, sr);
  },
};

/* ---------- sons tenus : [forme, écart en centièmes, octave, niveau, position] ---------- */
const tenus = {
  ronde: { ondes: [['sine', 0, 0, .8, 0], ['triangle', 0, 0, .42, 0], ['sine', 0, 1, .1, 0]], a: .006, d: .5, s: .75, r: .09, niveau: .85 },
  basse: { ondes: [['sawtooth', -5, 0, .5, 0], ['square', 5, 0, .4, 0], ['sine', 0, 0, .5, 0]], a: .004, d: .3, s: .7, r: .08, coupe: 260, ouvre: 2300, ferme: .22, q: 5, niveau: .6 },
  orgue: { ondes: [['sine', 0, -1, .3, 0], ['sine', 0, 0, .5, 0], ['sine', 702, 0, .3, 0], ['sine', 0, 1, .32, 0], ['sine', 702, 1, .12, 0], ['sine', 0, 2, .16, 0]], a: .006, d: .1, s: 1, r: .05, vibrato: [5.8, 6, 0], niveau: .5 },
  lead: { ondes: [['sawtooth', -8, 0, .36, -.3], ['sawtooth', 8, 0, .36, .3], ['square', 0, -1, .2, 0]], a: .005, d: .35, s: .72, r: .14, coupe: 1700, ouvre: 5200, ferme: .35, q: 1.6, vibrato: [5.2, 9, .28], niveau: .5 },
  nappe: { ondes: [['sawtooth', -13, 0, .25, -.7], ['sawtooth', 12, 0, .25, .7], ['sawtooth', -4, 0, .25, .25], ['triangle', 5, -1, .3, -.2]], a: .55, d: 1, s: .85, r: 1.1, coupe: 750, ouvre: 1300, ferme: 2.4, q: .8, vibrato: [.35, 5, 0], niveau: .55 },
  violons: { ondes: [['sawtooth', -9, 0, .3, -.5], ['sawtooth', 9, 0, .3, .5], ['sawtooth', 2, 0, .22, 0]], a: .13, d: .4, s: .88, r: .34, coupe: 2600, ouvre: 900, ferme: .6, q: .7, vibrato: [5.4, 9, .2], niveau: .5 },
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

/* ---------- catalogue ---------- */
const s = (id, nom, famille, sorte, couleur, extra = {}) => ({ id, nom, famille, sorte, couleur, octave: 0, ...extra });
export const SONS = [
  s('kick', 'Kick', 'Batterie', 'coup', '#FF7A6B'), s('lourd', 'Kick lourd', 'Batterie', 'coup', '#FF7A6B'), s('snare', 'Snare', 'Batterie', 'coup', '#F5CF4E'), s('clap', 'Clap', 'Batterie', 'coup', '#FFA24B'),
  s('rim', 'Rimshot', 'Batterie', 'coup', '#FFA24B'), s('hat', 'Hi-hat fermé', 'Batterie', 'coup', '#4CC3F0'), s('hatouvert', 'Hi-hat ouvert', 'Batterie', 'coup', '#4CC3F0'), s('crash', 'Crash', 'Batterie', 'coup', '#6C9BFF'),
  s('ride', 'Ride', 'Batterie', 'coup', '#6C9BFF'), s('tom', 'Tom', 'Batterie', 'coup', '#C9B79C'), s('conga', 'Conga', 'Batterie', 'coup', '#C9B79C'), s('shaker', 'Shaker', 'Batterie', 'coup', '#8BD769'), s('cowbell', 'Cowbell', 'Batterie', 'coup', '#F5CF4E'),
  s('b808', 'Basse 808', 'Basses', 'corde', '#A688FF', { octave: -2 }), s('ronde', 'Basse ronde', 'Basses', 'tenu', '#A688FF', { octave: -2 }), s('basse', 'Basse synthé', 'Basses', 'tenu', '#A688FF', { octave: -2 }),
  s('piano', 'Piano', 'Claviers', 'corde', '#45D1A8'), s('epiano', 'Piano électrique', 'Claviers', 'corde', '#45D1A8'), s('orgue', 'Orgue', 'Claviers', 'tenu', '#45D1A8'), s('cloches', 'Cloches', 'Claviers', 'corde', '#4CC3F0'),
  s('guitare', 'Guitare', 'Cordes', 'corde', '#FFA24B'), s('violons', 'Violons', 'Cordes', 'tenu', '#FFA24B'),
  s('lead', 'Lead', 'Synthés', 'tenu', '#F083D2'), s('pluck', 'Pluck', 'Synthés', 'corde', '#F083D2'), s('nappe', 'Nappe', 'Synthés', 'tenu', '#6C9BFF'),
];
export const FAMILLES = ['Batterie', 'Basses', 'Claviers', 'Cordes', 'Synthés'];
export const sonParId = (id) => SONS.find((x) => x.id === id);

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
