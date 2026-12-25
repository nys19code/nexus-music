// Transforme du son en octets : fichier WAV en 24 bits, ou suite de nombres en 16 bits pour l'encodeur MP3. Lit aussi les .aif, que le navigateur ne connaît pas.
const serrer = (x) => Math.max(-1, Math.min(1, x));
export function wav24(voies, debit) {
  const n = voies[0].length, k = voies.length, o = new Uint8Array(44 + n * k * 3), v = new DataView(o.buffer), mot = (p, s) => { for (let i = 0; i < 4; i++) o[p + i] = s.charCodeAt(i); };
  mot(0, 'RIFF'); v.setUint32(4, 36 + n * k * 3, true); mot(8, 'WAVE'); mot(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, k, true); v.setUint32(24, debit, true); v.setUint32(28, debit * k * 3, true); v.setUint16(32, k * 3, true); v.setUint16(34, 24, true); mot(36, 'data'); v.setUint32(40, n * k * 3, true);
  let p = 44; for (let i = 0; i < n; i++) for (let c = 0; c < k; c++) { const x = Math.round(serrer(voies[c][i]) * 8388607); o[p++] = x & 255; o[p++] = x >> 8 & 255; o[p++] = x >> 16 & 255; } return o;
}
export function pcm16(voies) { const n = voies[0].length, k = voies.length, o = new Int16Array(n * k); let p = 0; for (let i = 0; i < n; i++) for (let c = 0; c < k; c++) o[p++] = Math.round(serrer(voies[c][i]) * 32767); return new Uint8Array(o.buffer); }
/** Un fichier .aif ou .aiff devient un WAV, sans rien perdre ; tout autre fichier ressort tel quel. */
export function enWav(o) {
  const v = new DataView(o.buffer, o.byteOffset, o.byteLength), mot = (p) => String.fromCharCode(...o.subarray(p, p + 4)); if (o.length < 12 || mot(0) !== 'FORM' || !/^AIF[FC]$/.test(mot(8))) return o; let k = 0, n = 0, bits = 0, debit = 0, genre = 'NONE', son = null;
  for (let p = 12; p + 8 <= o.length;) { const nom = mot(p), t = v.getUint32(p + 4), d = p + 8; if (nom === 'COMM') { k = v.getUint16(d); n = v.getUint32(d + 2); bits = v.getUint16(d + 6); debit = Math.round((v.getUint32(d + 10) + v.getUint32(d + 14) / 2 ** 32) * 2 ** ((v.getUint16(d + 8) & 0x7fff) - 16383 - 31)); if (t >= 22) genre = mot(d + 18); } if (nom === 'SSND') son = o.subarray(d + 8 + v.getUint32(d), Math.min(o.length, d + t)); p = d + t + (t & 1); }
  const flottant = /^fl(32|64)$/i.test(genre), petit = genre === 'sowt', b = Math.ceil(bits / 8); if (!son || !k || !debit || !b || b > 8 || !(flottant || petit || genre === 'NONE' || genre === 'twos')) return o;
  const l = Math.min(son.length - son.length % (b * k), n * k * b), s = new Uint8Array(44 + l), w = new DataView(s.buffer), dire = (p, x) => { for (let i = 0; i < 4; i++) s[p + i] = x.charCodeAt(i); };
  dire(0, 'RIFF'); w.setUint32(4, 36 + l, true); dire(8, 'WAVE'); dire(12, 'fmt '); w.setUint32(16, 16, true); w.setUint16(20, flottant ? 3 : 1, true); w.setUint16(22, k, true); w.setUint32(24, debit, true); w.setUint32(28, debit * k * b, true); w.setUint16(32, k * b, true); w.setUint16(34, b * 8, true); dire(36, 'data'); w.setUint32(40, l, true);
  if (b === 1) for (let i = 0; i < l; i++) s[44 + i] = son[i] + 128; else if (petit) s.set(son.subarray(0, l), 44); else for (let i = 0; i < l; i += b) for (let j = 0; j < b; j++) s[44 + i + j] = son[i + b - 1 - j]; return s;
}
