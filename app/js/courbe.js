// Le dessin d'une automation dans la playlist : ses points, ses traits, et ce que touche la souris.
import { hauteur } from './automation.js';
import { borne } from './modele.js';
import { C, encre, trace } from './theme.js';

/** Une « zone » dit où tient la courbe à l'écran : { X, L, px, tete, haut, bas }. */
export const hautDe = (z, v) => z.bas - v * (z.bas - z.haut);
export const valeurDe = (z, y) => borne((z.bas - y) / (z.bas - z.haut), 0, 1);
const colonneDe = (z, c, u) => z.X + (u - c.o) * z.px, dedans = (c, u) => u >= c.o - 1e-6 && u <= c.o + c.d + 1e-6;
const place = (z, c, q) => ({ x: borne(colonneDe(z, c, q.t), z.X + 5, Math.max(z.X + 5, z.X + z.L - 5)), y: hautDe(z, q.v) });
/** Le milieu d'un trait, à tirer pour le plier ; nul s'il est trop court ou plat. */
function milieu(z, c, i) { const a = c.pts[i], b = c.pts[i + 1], u = (a.t + b.t) / 2; return (b.t - a.t) * z.px < 34 || Math.abs(b.v - a.v) * (z.bas - z.haut) < 9 || !dedans(c, u) ? null : { x: colonneDe(z, c, u), y: hautDe(z, hauteur(c.pts, u)) }; }

/** Ce qui se trouve sous la souris : un point, le milieu d'un trait, ou rien. */
export function toucher(z, c, p) {
  let i = -1, d = 9; c.pts.forEach((q, k) => { if (!dedans(c, q.t)) return; const a = place(z, c, q), e = Math.hypot(a.x - p.x, a.y - p.y); if (e < d) { d = e; i = k; } }); if (i >= 0) return { type: 'point', i };
  for (let k = 0; k < c.pts.length - 1; k++) { const m = milieu(z, c, k); if (m && Math.hypot(m.x - p.x, m.y - p.y) < 7.5) return { type: 'pli', i: k }; } return null;
}

export function dessinerCourbe(x, c, z, { l, couleur, double, montrer }) {
  const a = Math.max(z.X, -12), b = Math.min(z.X + z.L, l + 12), U = (X) => c.o + (X - z.X) / z.px, Y = (u) => hautDe(z, hauteur(c.pts, u)), repos = double ? (z.haut + z.bas) / 2 : z.bas + 5; if (b <= a) return;
  if (double) { x.fillStyle = encre(.2); for (let X = Math.floor(a / 7) * 7; X < b; X += 7) x.fillRect(X, Math.round(repos), 4, 1); }
  const chemin = new Path2D(), uB = U(b); let u0 = U(a); chemin.moveTo(a, Y(u0)); const courber = (de, a2) => { for (let X = colonneDe(z, c, de) + 2.5, fin = colonneDe(z, c, a2) - 1; X < fin; X += 2.5) chemin.lineTo(X, Y(U(X))); };
  for (let i = 0; i < c.pts.length; i++) { const q = c.pts[i]; if (q.t < u0) continue; if (q.t > uB) break; if (c.pts[i - 1]?.c) courber(u0, q.t); chemin.lineTo(colonneDe(z, c, q.t), hautDe(z, q.v)); u0 = q.t; }
  if (c.pts.some((q, i) => q.c && c.pts[i + 1]?.t > u0 && q.t <= u0 + 1e-6)) courber(u0, uB); chemin.lineTo(b, Y(uB));
  const plein = new Path2D(chemin); plein.lineTo(b, repos); plein.lineTo(a, repos); plein.closePath(); const fort = trace(couleur); x.save(); x.fillStyle = fort; x.globalAlpha *= C.clair ? .2 : .22; x.fill(plein); x.restore();
  x.strokeStyle = fort; x.lineWidth = 1.800; x.lineJoin = 'round'; x.stroke(chemin); let avant = -99;
  for (const q of c.pts) { if (!dedans(c, q.t)) continue; const p = place(z, c, q); if (p.x < -8 || p.x > l + 8 || (p.x - avant < 6 && !montrer)) continue; avant = p.x; x.beginPath(); x.arc(p.x, p.y, montrer ? 4 : 3.200, 0, 7); x.fillStyle = montrer ? (C.clair ? '#FFFFFF' : '#F5F5F7') : fort; x.fill(); if (montrer) { x.lineWidth = 1.800; x.strokeStyle = fort; x.stroke(); } }
  if (montrer) for (let i = 0; i < c.pts.length - 1; i++) { const m = milieu(z, c, i); if (!m || m.x < 0 || m.x > l) continue; x.beginPath(); x.arc(m.x, m.y, 3, 0, 7); x.fillStyle = C.panneau; x.fill(); x.lineWidth = 1.400; x.strokeStyle = fort; x.stroke(); }
}
