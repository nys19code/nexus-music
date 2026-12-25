// Joue un instrument fait de sons enregistrés : chaque touche prend l'enregistrement le plus proche et le met à la bonne hauteur.
import { echantillons } from './modele.js';
import { transpose } from './hauteur.js';

const COUCHES = 6; // enregistrements joués ensemble, au plus
/** Les zones d'une touche. Une touche que l'instrument ne prévoit pas emprunte la zone la plus proche. */
export function zonesDe(def, k, v) {
  const f = Math.max(1, Math.round(v * 127)), force = (z) => !z.force || (f >= z.force[0] && f <= z.force[1]), l = def.zones.filter((z) => k >= z.de && k <= z.a), ok = l.filter(force); if (ok.length) return ok.slice(0, COUCHES);
  const ecart = (z) => Math.max(z.de - k, k - z.a, 0) * 1000 + (force(z) ? 0 : Math.min(Math.abs(f - z.force[0]), Math.abs(f - z.force[1]))), min = Math.min(...def.zones.map(ecart)); return def.zones.filter((z) => ecart(z) === min).slice(0, COUCHES);
}
export function jouerZones(ctx, sortie, def, k, v, t, duree, etire = 1, tout = false) {
  const sources = []; let fin = t, relache = .02;
  for (const z of zonesDe(def, k, v)) {
    const tampon = echantillons.get(z.son)?.tampon; if (!tampon) continue; const e = { attaque: 0, chute: 0, tenue: 1, relache: .15, ...def.enveloppe, ...z }, src = ctx.createBufferSource(), g = ctx.createGain(), force = v ** 1.4 * (z.volume ?? 1), stop = t + duree, r = Math.max(.004, e.relache / 3 * etire);
    // Loin de sa note d'origine, l'enregistrement change de hauteur sans changer de vitesse ; tout près, ou s'il tourne en boucle, l'écart ne s'entend pas.
    const st = z.fixe ? 0 : k - z.note; src.buffer = Math.abs(st) > 2 && !z.boucle ? transpose(ctx, tampon, st, tout) ?? tampon : tampon; src.playbackRate.value = 2 ** (((z.fixe ? 0 : k - z.note) + (z.accord ?? 0) / 100) / 12); if (z.boucle && !z.entier) { src.loop = true; if (z.boucle !== true) { src.loopStart = Math.min(z.boucle[0], tampon.duration); src.loopEnd = Math.min(z.boucle[1], tampon.duration); } }
    let bout = src.loop ? Infinity : t + src.buffer.duration / src.playbackRate.value; const p = g.gain; if (e.attaque > .001) { p.setValueAtTime(0, t); p.linearRampToValueAtTime(force, t + Math.min(e.attaque, z.entier ? Infinity : duree)); } else p.setValueAtTime(force, t);
    if (!z.entier) { if (e.tenue < 1 && t + e.attaque < stop) p.setTargetAtTime(force * e.tenue, t + e.attaque, Math.max(.002, e.chute / 3)); p.setTargetAtTime(0, stop, r); bout = Math.min(bout, stop + r * 7); relache = Math.max(relache, r); }
    src.connect(g); if (z.position) { const s = ctx.createStereoPanner(); s.pan.value = z.position; g.connect(s).connect(sortie); } else g.connect(sortie); src.start(t); src.stop(bout + .01); fin = Math.max(fin, bout); sources.push([bout, src]);
  }
  return sources.length ? { sources: sources.sort((a, b) => a[0] - b[0]).map((x) => x[1]), fin, relache } : null; // la dernière à se taire en bout de liste
}
