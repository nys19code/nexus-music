// Les sons du métronome. « rang » : 2 pour le premier temps, 1 pour un temps, 0 entre deux temps.
export const CLICS = ['bip', 'bois', 'sec', 'cloche'];
const bruits = new WeakMap();
function bruit(ctx) { let b = bruits.get(ctx); if (!b) { b = new AudioBuffer({ length: Math.ceil(ctx.sampleRate * .05), numberOfChannels: 1, sampleRate: ctx.sampleRate }); const d = b.getChannelData(0); let g = 7; for (let i = 0; i < d.length; i++) { g = (Math.imul(g, 1664525) + 1013904223) | 0; d[i] = g / 2147483648; } bruits.set(ctx, b); } return b; }
export function jouerClic(ctx, sortie, t, rang, son, volume) {
  const g = ctx.createGain(), force = [.09, .18, .3][rang] * volume, sources = [], onde = (type, f, vers = g) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.connect(vers); sources.push(o); return o; }; let chute = .014, tenue = .01, fort = force;
  if (son === 'bois') { const f = [1050, 1300, 1750][rang], o = onde('sine', f); o.frequency.setValueAtTime(f * 1.35, t); o.frequency.exponentialRampToValueAtTime(f, t + .008); const h = ctx.createGain(); h.gain.value = .3; h.connect(g); onde('sine', f * 2.42, h); tenue = .002; chute = .011; fort = force * 1.7; }
  else if (son === 'sec') { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(); s.buffer = bruit(ctx); f.type = 'bandpass'; f.frequency.value = [2600, 3600, 5600][rang]; f.Q.value = 1.4; s.connect(f).connect(g); sources.push(s); tenue = .001; chute = .0045; fort = force * 3.4; }
  else if (son === 'cloche') { const f = ctx.createBiquadFilter(), k = [.84, 1, 1.26][rang]; f.type = 'bandpass'; f.frequency.value = 1750 * k; f.Q.value = 1.1; f.connect(g); onde('square', 562 * k, f); onde('square', 845 * k, f); tenue = .003; chute = .034; fort = force * .95; }
  else onde('sine', [880, 1175, 1760][rang]);
  g.gain.setValueAtTime(fort, t); g.gain.setTargetAtTime(0, t + tenue, chute); g.connect(sortie); for (const s of sources) { s.start(t); s.stop(t + tenue + chute * 8); } sources[0].onended = () => g.disconnect(); return sources;
}
