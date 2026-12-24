// Formes d'onde : les crêtes d'un son sont calculées une fois, puis dessinées à n'importe quel zoom, jusqu'aux échantillons.
const BLOC = 256, connues = new WeakMap();
function cretes(tampon) {
  let c = connues.get(tampon); if (c) return c; const n = Math.ceil(tampon.length / BLOC), bas = new Float32Array(n), haut = new Float32Array(n), voies = Array.from({ length: tampon.numberOfChannels }, (_, i) => tampon.getChannelData(i));
  for (let i = 0; i < n; i++) { let a = 0, b = 0; const fin = Math.min(tampon.length, (i + 1) * BLOC); for (const v of voies) for (let j = i * BLOC; j < fin; j++) { const x = v[j]; if (x < a) a = x; else if (x > b) b = x; } bas[i] = a; haut[i] = b; }
  connues.set(tampon, c = { bas, haut, voies }); return c;
}
/** Dessine `tampon` à partir de la seconde `debut`, à `pps` pixels par seconde, dans un rectangle dont on ne voit que de 0 à `large`. */
export function dessinerOnde(x, tampon, { X, Y, L, H, debut, pps, couleur, gain = 1, large }) {
  const { bas, haut, voies } = cretes(tampon), sr = tampon.sampleRate, milieu = Y + H / 2, demi = H / 2, de = Math.max(0, Math.floor(X)), a = Math.min(large, X + L), parPixel = sr / pps, ou = (p) => (debut + (p - X) / pps) * sr, borner = (v) => Math.max(-1, Math.min(1, v * gain)); x.fillStyle = x.strokeStyle = couleur;
  if (parPixel <= 1.5) { // on voit chaque échantillon
    const v = voies[0], i0 = Math.max(0, Math.floor(ou(de)) - 1), i1 = Math.min(tampon.length - 1, Math.ceil(ou(a)) + 1); x.beginPath(); for (let i = i0; i <= i1; i++) { const px = X + (i / sr - debut) * pps, py = milieu - borner(v[i]) * demi; i === i0 ? x.moveTo(px, py) : x.lineTo(px, py); } x.lineWidth = 1.5; x.lineJoin = 'round'; x.stroke();
    if (parPixel < .16) for (let i = i0; i <= i1; i++) { x.beginPath(); x.arc(X + (i / sr - debut) * pps, milieu - borner(v[i]) * demi, 2.4, 0, 7); x.fill(); } return;
  }
  x.beginPath(); const blocs = parPixel >= BLOC;
  for (let p = de; p < a; p++) {
    const i0 = Math.max(0, Math.floor(ou(p))), i1 = Math.min(tampon.length, Math.ceil(ou(p + 1))); if (i1 <= i0) continue; let b = 0, h = 0;
    if (blocs) for (let i = Math.floor(i0 / BLOC); i < Math.ceil(i1 / BLOC); i++) { if (bas[i] < b) b = bas[i]; if (haut[i] > h) h = haut[i]; } else { b = 1; h = -1; for (const v of voies) for (let i = i0; i < i1; i++) { if (v[i] < b) b = v[i]; if (v[i] > h) h = v[i]; } }
    const y0 = milieu - borner(h) * demi, y1 = milieu - borner(b) * demi; x.rect(p, y0, 1, Math.max(1, y1 - y0));
  }
  x.fill();
}
