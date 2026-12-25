// Changer la note d'un son enregistré sans changer sa vitesse.
// Le son est d'abord étiré d'autant que la note monte, sans toucher à sa hauteur ; lu ensuite plus vite, il retrouve sa durée à la bonne note.
// L'étirement travaille par petites fenêtres de spectre. Les attaques (caisse, baguette) ne sont pas étirées : elles gardent leur mordant.

const plans = new Map();
/** Transformée de Fourier complexe, sur place. */
function fourier(N) {
  let p = plans.get(N); if (p) return p; const bits = Math.log2(N), rev = new Uint32Array(N), co = new Float64Array(N / 2), si = new Float64Array(N / 2);
  for (let i = 0; i < N; i++) { let x = i, y = 0; for (let b = 0; b < bits; b++) { y = (y << 1) | (x & 1); x >>= 1; } rev[i] = y; } for (let i = 0; i < N / 2; i++) { co[i] = Math.cos(2 * Math.PI * i / N); si[i] = -Math.sin(2 * Math.PI * i / N); }
  p = (re, im) => {
    for (let i = 0; i < N; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let i = 0; i < N; i += 2) { const a = re[i], b = im[i], c = re[i + 1], d = im[i + 1]; re[i] = a + c; im[i] = b + d; re[i + 1] = a - c; im[i + 1] = b - d; }
    for (let l = 4; l <= N; l <<= 1) { const m = l >> 1, pas = N / l; for (let k = 0, w = 0; k < m; k++, w += pas) { const c = co[w], s = si[w]; for (let i = k; i < N; i += l) { const j = i + m, x = re[j] * c - im[j] * s, y = re[j] * s + im[j] * c; re[j] = re[i] - x; im[j] = im[i] - y; re[i] += x; im[i] += y; } } }
  };
  plans.set(N, p); return p;
}

/** Les endroits où le son frappe : l'énergie y monte d'un coup. */
function attaques(voies, sr, ecartMin) {
  const n = voies[0].length, pas = Math.round(sr * .004), m = Math.ceil(n / pas), e = new Float64Array(m); let av = 0;
  for (let i = 0; i < m; i++) { let s = 0; for (const v of voies) for (let j = i * pas; j < Math.min(n, (i + 1) * pas); j++) { const d = v[j] - (j ? v[j - 1] : 0) * .9; s += d * d; } e[i] = Math.sqrt(s / pas); if (e[i] > av) av = e[i]; }
  const l = []; if (!av) return l;
  for (let i = 0; i < m; i++) { let fond = 0, k = 0; for (let j = Math.max(0, i - 7); j < i - 1; j++) { fond += e[j]; k++; } fond = k ? fond / k : 0; if (e[i] < av * .12 || e[i] < fond * 2.6 + av * .02 || (i && e[i] < e[i - 1] * 1.25)) continue; const x = { t: i * pas, f: e[i] - fond }, d = l.at(-1); if (!d || x.t - d.t >= ecartMin) l.push(x); else if (x.f > d.f * 2.2) l[l.length - 1] = x; }
  return l.map((x) => x.t);
}

/** Étire un son de `r` fois sans changer sa hauteur. Rend la main de temps en temps ; le résultat arrive à la fin. */
export function* etirer(voies, sr, r) {
  const n = voies[0].length, sortie = Math.max(1, Math.round(n * r)); let grave = 0, tout = 1e-12, y = 0; const c = 1 - Math.exp(-2 * Math.PI * 150 / sr); for (const v of voies) for (let i = 0; i < n; i++) { y += (v[i] - y) * c; grave += y * y; tout += v[i] * v[i]; }
  const N = (grave / tout > .45 ? 4096 : 2048) * (sr > 64000 ? 2 : 1), M = N / 2, H = N / 4, fft = fourier(N), fen = Float64Array.from({ length: N }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / N));
  // Le plan du temps : autour d'une attaque on avance normalement, entre deux on étire.
  const garde = Math.round(M * 1.15), points = [[-M, -M]], debuts = []; let fait = -M;
  for (const t of attaques(voies, sr, Math.max(M + garde, (M + garde) * 1.25 / Math.min(1, r)))) { // début d'une zone gardée telle quelle : sa sortie est à sa place exacte dans le son étiré
    const a = Math.max(fait, t - M), b = Math.min(n, t + garde), u = t * r + (a - t); if (b <= a) continue; const [ta, ua] = points.at(-1); if (u < ua || (a > ta && u - ua < (a - ta) * .05)) continue; points.push([a, u], [b, u + b - a]); debuts.push(t); fait = b;
  }
  { const [ta, ua] = points.at(-1); if (sortie > ua && n > ta) points.push([n, sortie]); points.push([points.at(-1)[0] + N * 4, points.at(-1)[1] + N * 4]); }
  const resultat = voies.map(() => new Float32Array(sortie)), re = new Float64Array(N), im = new Float64Array(N), K = M + 1, spectre = () => ({ xr: new Float64Array(K), xi: new Float64Array(K), br: new Float64Array(K), bi: new Float64Array(K), yr: new Float64Array(K), yi: new Float64Array(K) }), S = voies.map(spectre), mag = new Float64Array(K), pics = new Int32Array(K);
  let seg = 0, neuf = true, prochain = 0; const lire = (v, i) => (i >= 0 && i < n ? v[i] : 0);
  for (let m = 0, u = -M + H; u < sortie + M; u += H, m++) { // u : milieu de la fenêtre dans le son étiré
    while (seg < points.length - 2 && points[seg + 1][1] <= u) seg++; const [t0, u0] = points[seg], [t1, u1] = points[seg + 1], t = Math.round(t0 + (u1 > u0 ? (u - u0) * (t1 - t0) / (u1 - u0) : 0));
    if (prochain < debuts.length && t >= debuts[prochain] - M / 2) { neuf = true; prochain++; }
    mag.fill(0);
    for (let q = 0; q < voies.length; q++) { // la fenêtre d'ici et celle d'un pas avant, calculées ensemble
      const v = voies[q], s = S[q]; for (let i = 0; i < N; i++) { const w = fen[i], j = t - M + i; re[i] = lire(v, j) * w; im[i] = lire(v, j - H) * w; } fft(re, im);
      for (let k = 0; k < K; k++) { const j = (N - k) % N; s.xr[k] = (re[k] + re[j]) / 2; s.xi[k] = (im[k] - im[j]) / 2; s.br[k] = (im[k] + im[j]) / 2; s.bi[k] = (re[j] - re[k]) / 2; mag[k] += s.xr[k] * s.xr[k] + s.xi[k] * s.xi[k]; }
    }
    if (neuf) { for (const s of S) { s.yr.set(s.xr); s.yi.set(s.xi); } neuf = false; }
    else { // chaque pic du spectre continue son mouvement, et emmène ses voisins avec lui
      let np = 0; for (let k = 0; k < K; k++) { const x = mag[k]; if (x > 0 && x >= (mag[k - 1] ?? 0) && x > (mag[k + 1] ?? 0) && x >= (mag[k - 2] ?? 0) && x > (mag[k + 2] ?? 0)) pics[np++] = k; }
      let de = 0; for (let i = 0; i < np; i++) {
        const p = pics[i]; let a = K; if (i < np - 1) { a = p + 1; for (let k = p + 1, bas = Infinity; k <= pics[i + 1]; k++) if (mag[k] < bas) { bas = mag[k]; a = k; } }
        let fort = S[0]; if (S[1] && S[1].xr[p] ** 2 + S[1].xi[p] ** 2 > fort.xr[p] ** 2 + fort.xi[p] ** 2) fort = S[1];
        let cr = fort.yr[p] * fort.br[p] + fort.yi[p] * fort.bi[p], ci = fort.yi[p] * fort.br[p] - fort.yr[p] * fort.bi[p]; const g = Math.hypot(cr, ci); if (g > 1e-20) { cr /= g; ci /= g; } else { cr = 1; ci = 0; }
        for (const s of S) for (let k = de; k < a; k++) { const x = s.xr[k], z = s.xi[k]; s.yr[k] = x * cr - z * ci; s.yi[k] = x * ci + z * cr; } de = a;
      }
      if (!np) for (const s of S) { s.yr.fill(0); s.yi.fill(0); }
    }
    // Retour au son : les deux voies en une seule transformée.
    const a = S[0], b = S[1]; for (let k = 0; k < K; k++) { const bi = b ? b.yi[k] : 0, br = b ? b.yr[k] : 0, j = (N - k) % N; re[k] = a.yr[k] - bi; im[k] = -(a.yi[k] + br); if (j !== k) { re[j] = a.yr[k] + bi; im[j] = -(br - a.yi[k]); } } fft(re, im);
    const dep = u - M, i0 = Math.max(0, -dep), i1 = Math.min(N, sortie - dep), g = 1 / (N * 1.5); for (let i = i0; i < i1; i++) { const w = fen[i] * g; resultat[0][dep + i] += re[i] * w; if (b) resultat[1][dep + i] -= im[i] * w; }
    if (m % 8 === 7) yield;
  }
  return resultat;
}

/* ---------- les sons déjà calculés ---------- */
const gardes = new WeakMap(), ordre = [], enCours = new Set(); let poids = 0; const POIDS_MAX = 30e6, COURT = 1.6;
const finir = (g) => { let r; do r = g.next(); while (!r.done); return r.value; };
function poser(ctx, tampon, st, voies) {
  const b = new AudioBuffer({ length: voies[0].length, numberOfChannels: voies.length, sampleRate: tampon.sampleRate }); voies.forEach((v, i) => b.copyToChannel(v, i)); const x = gardes.get(tampon); x.set(st, b); const p = b.length * voies.length; poids += p; ordre.push({ x, st, p });
  while (poids > POIDS_MAX && ordre.length > 1) { const v = ordre.shift(); v.x.delete(v.st); poids -= v.p; } return b;
}
const taux = (st) => Math.min(4, Math.max(.25, 2 ** (st / 12)));
const travail = (tampon, st) => etirer(Array.from({ length: Math.min(2, tampon.numberOfChannels) }, (_, i) => tampon.getChannelData(i)), tampon.sampleRate, taux(st));
/** Le son à lire pour monter de `st` demi-tons : à jouer 2^(st/12) fois plus vite. Un son long se calcule en tâche de fond ; en attendant, rien. `tout` : attendre qu'il soit prêt. */
export function transpose(ctx, tampon, st, tout = false) {
  if (!st) return tampon; let x = gardes.get(tampon); if (!x) gardes.set(tampon, x = new Map()); const b = x.get(st); if (b) return b;
  if (tout || tampon.duration * Math.max(1, taux(st)) <= COURT) return poser(ctx, tampon, st, finir(travail(tampon, st))); preparer(ctx, tampon, st); return null;
}
/** Calcule un son en tâche de fond, par petits bouts, pour ne jamais bloquer l'écran ni la musique. */
export function preparer(ctx, tampon, st) {
  let x = gardes.get(tampon); if (!x) gardes.set(tampon, x = new Map()); if (!st || x.has(st)) return; for (const y of enCours) if (y.tampon === tampon && y.st === st) return; const moi = { tampon, st, g: travail(tampon, st) }; enCours.add(moi);
  const canal = new MessageChannel(); canal.port1.onmessage = () => { const fin = performance.now() + 7; let r; do r = moi.g.next(); while (!r.done && performance.now() < fin); if (!r.done) return void setTimeout(() => canal.port2.postMessage(0), 3); enCours.delete(moi); canal.port1.close(); if (!x.has(st)) poser(ctx, tampon, st, r.value); }; canal.port2.postMessage(0);
}
