// Surface de dessin qui défile : barres de défilement normales, et une toile de la taille de la fenêtre redessinée au besoin.
import { creer } from './ui.js';
import { C, encre } from './theme.js';
import { nombre } from './langue.js';
import { enTemps } from './temps.js';

export class Toile {
  constructor(hote, dessiner) {
    this.hote = hote; this.dessiner = dessiner; this.demande = 0; this.l = 0; this.h = 0;
    this.toile = creer('canvas', { tabindex: -1 }); this.fond = creer('div', { class: 'etendue' }, this.toile); this.zone = creer('div', { class: 'defile' }, this.fond);
    hote.prepend(this.zone); this.x = this.toile.getContext('2d');
    this.zone.addEventListener('scroll', () => this.invalider());
    new ResizeObserver(() => this.redimensionner()).observe(this.zone);
    this.toile.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  get sx() { return this.zone.scrollLeft; }
  get sy() { return this.zone.scrollTop; }
  redimensionner() {
    const l = this.zone.clientWidth, h = this.zone.clientHeight, d = devicePixelRatio; if (!l || !h) return;
    if (l !== this.l || h !== this.h || d !== this.d) { const premier = !this.l; Object.assign(this, { l, h, d }); this.toile.width = Math.round(l * d); this.toile.height = Math.round(h * d); this.toile.style.width = `${l}px`; this.toile.style.height = `${h}px`; this.quandTaille?.(premier); }
    this.invalider(true);
  }
  etendre(l, h) { const a = `${Math.ceil(l)}px`, b = `${Math.ceil(h)}px`; if (this.fond.style.width !== a) this.fond.style.width = a; if (this.fond.style.height !== b) this.fond.style.height = b; }
  invalider(toutDeSuite) {
    if (toutDeSuite) { cancelAnimationFrame(this.demande); this.demande = 0; return this.peindre(); }
    this.demande ||= requestAnimationFrame(() => { this.demande = 0; this.peindre(); });
  }
  peindre() { if (!this.l || !this.zone.clientWidth) return; this.x.setTransform(this.d, 0, 0, this.d, 0, 0); this.x.clearRect(0, 0, this.l, this.h); this.dessiner(this.x, this.l, this.h); }
  point(e) { const r = this.toile.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  /** Fait défiler quand on tire quelque chose près d'un bord. */
  pousser(p, marges) {
    if (p.x < marges.g + 12) this.zone.scrollLeft -= 14; else if (p.x > this.l - 18) this.zone.scrollLeft += 14;
    if (p.y < marges.h + 8) this.zone.scrollTop -= 9; else if (p.y > this.h - marges.b - 10) this.zone.scrollTop += 9;
  }
}

/** Divisions de la grille, de 8 mesures à 1/64 de tick : mesures, temps, pas, puis chaque fois la moitié. */
const DIVISIONS = [3072, 1536, 768, 384, 96, 24, 12, 6, 3, 1.5, .75, .375, .1875, .09375, .046875, .015625];
/** Grille qui suit le zoom : la plus fine dont les lignes restent écartées d'au moins `mini` pixels, sans dépasser `max`. */
export const grilleAuto = (px, mini, max = 384) => DIVISIONS.filter((v) => v <= max).findLast((v) => v * px >= mini) ?? max;
/** Écart entre les lignes dessinées pour une grille fixe : elle, ou plus large si elles se touchaient. */
export const ecartLisible = (grille, px, mini = 9) => [grille, ...DIVISIONS.toReversed()].find((v) => v >= grille && v * px >= mini) ?? 3072;
/** Trace les lignes de la grille, plus marquées sur les mesures, les temps et les pas. */
export function dessinerGrille(x, { ecart, px, X, de, l, haut, bas, fort = 384 }) {
  for (let i = Math.floor(de / ecart); ; i++) {
    const t = i * ecart, a = X(t); if (a > l) break; const force = t % (fort * 4) === 0 && fort === 384 ? .16 : t % 384 === 0 ? .11 : t % 96 === 0 ? (ecart < 96 ? .085 : .05) : t % 24 === 0 ? (ecart < 24 ? .07 : .038) : .032;
    x.fillStyle = encre(C.clair ? force * 1.15 : force); x.fillRect(Math.round(a), haut, 1, bas - haut);
  }
}
export function boiteRonde(x, a, b, l, h, r) { x.beginPath(); x.roundRect(a, b, Math.max(1, l), h, Math.min(r, Math.max(1, l) / 2)); }

/** Règle des mesures, commune au piano roll et à la playlist. En zoomant : mesures, temps, pas, puis millisecondes à l'intérieur du pas. */
export function dessinerRegle(x, { gauche, haut, hauteur, l, px, sx, limite, vitesse }) {
  x.save(); x.beginPath(); x.rect(gauche, 0, l - gauche, haut + hauteur); x.clip();
  x.font = '600 11px "Segoe UI Variable Text","Segoe UI",sans-serif'; x.textBaseline = 'middle'; const y = haut + hauteur / 2 + .5, bas = haut + hauteur;
  const ecart = grilleAuto(px, 50, 3072), saut = Math.max(ecart, 24), pas = ecart < 24 ? ecart : 0, rang = (t) => (t % 384 === 0 ? 3 : t % 96 === 0 ? 2 : 1);
  for (let i = Math.floor(sx / px / saut); ; i++) {
    const t = i * saut, X = gauche + t * px - sx; if (X > l) break; const r = rang(t), m = Math.floor(t / 384) + 1, b = Math.floor(t % 384 / 96) + 1, p = Math.floor(t % 96 / 24) + 1;
    x.fillStyle = encre(r === 3 ? .2 : .1); x.fillRect(Math.round(X), r === 3 ? haut + 4 : bas - 8, 1, r === 3 ? hauteur - 4 : 8); x.fillStyle = t >= (limite ?? Infinity) ? encre(.32) : r === 3 ? C.doux : C.pale; x.fillText(r === 3 ? m : r === 2 ? `${m}.${b}` : `${m}.${b}.${p}`, X + 5, y);
    if (pas) for (let j = Math.max(1, Math.floor((sx - 80 - t * px) / px / pas)); j * pas < 24; j++) { const Z = X + j * pas * px; if (Z > l) break; x.fillStyle = encre(.08); x.fillRect(Math.round(Z), bas - 6, 1, 6); x.fillStyle = C.pale; x.fillText(`+${nombre(Math.round(j * pas / vitesse * 1e5) / 100)} ms`, Z + 4, y); }
  }
  x.restore();
}
const ECARTS = [.001, .002, .005, .01, .02, .05, .1, .2, .5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800, 3600];
/** Règle de la playlist : le temps en minutes et secondes, et les mesures dessous, en petit. */
export function dessinerTemps(x, { haut, hauteur, l, px, sx, vitesse }) {
  x.save(); x.beginPath(); x.rect(0, 0, l, haut + hauteur); x.clip(); x.textBaseline = 'middle'; const police = '"Segoe UI Variable Text","Segoe UI",sans-serif', bas = haut + hauteur, pxs = px * vitesse, milieu = haut + 8.5;
  const saut = ECARTS.find((e) => e * pxs >= 62) ?? ECARTS.at(-1), dec = saut >= 1 ? 0 : saut >= .1 ? 1 : saut >= .01 ? 2 : 3; x.font = `600 11px ${police}`;
  for (let i = Math.floor(sx / pxs / saut); ; i++) { const X = i * saut * pxs - sx; if (X > l) break; x.fillStyle = encre(.26); x.fillRect(Math.round(X), haut + 3, 1, 11); x.fillStyle = C.doux; x.fillText(enTemps(i * saut, dec), X + 5, milieu); }
  const pas = Math.max(6, grilleAuto(px, 34, 3072)), y = bas - 6; x.font = `500 9px ${police}`;
  for (let i = Math.floor(sx / px / pas); ; i++) {
    const t = i * pas, X = t * px - sx; if (X > l) break; const m = Math.floor(t / 384) + 1, b = Math.floor(t % 384 / 96) + 1, p = Math.floor(t % 96 / 24) + 1; if (t % 24) continue;
    x.fillStyle = encre(t % 384 ? .1 : .2); x.fillRect(Math.round(X), bas - (t % 384 ? 5 : 9), 1, t % 384 ? 5 : 9); x.fillStyle = C.pale; x.fillText(t % 384 === 0 ? m : t % 96 === 0 ? `${m}.${b}` : `${m}.${b}.${p}`, X + 4, y);
  }
  x.restore();
}
