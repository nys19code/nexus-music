// Transforme du son en octets : fichier WAV en 24 bits, ou suite de nombres en 16 bits pour l'encodeur MP3.
const serrer = (x) => Math.max(-1, Math.min(1, x));
export function wav24(voies, debit) {
  const n = voies[0].length, k = voies.length, o = new Uint8Array(44 + n * k * 3), v = new DataView(o.buffer), mot = (p, s) => { for (let i = 0; i < 4; i++) o[p + i] = s.charCodeAt(i); };
  mot(0, 'RIFF'); v.setUint32(4, 36 + n * k * 3, true); mot(8, 'WAVE'); mot(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, k, true); v.setUint32(24, debit, true); v.setUint32(28, debit * k * 3, true); v.setUint16(32, k * 3, true); v.setUint16(34, 24, true); mot(36, 'data'); v.setUint32(40, n * k * 3, true);
  let p = 44; for (let i = 0; i < n; i++) for (let c = 0; c < k; c++) { const x = Math.round(serrer(voies[c][i]) * 8388607); o[p++] = x & 255; o[p++] = x >> 8 & 255; o[p++] = x >> 16 & 255; } return o;
}
export function pcm16(voies) { const n = voies[0].length, k = voies.length, o = new Int16Array(n * k); let p = 0; for (let i = 0; i < n; i++) for (let c = 0; c < k; c++) o[p++] = Math.round(serrer(voies[c][i]) * 32767); return new Uint8Array(o.buffer); }
