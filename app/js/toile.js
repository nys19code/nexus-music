// Surface de dessin qui défile : barres de défilement normales, et une toile de la taille de la fenêtre redessinée au besoin.
import { creer } from './ui.js';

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

/** Pas du quadrillage lisible au zoom actuel. */
export const ecartLisible = (grille, px, mini = 9) => [grille, 24, 48, 96, 384, 768, 1536, 3072].filter((v) => v >= grille).find((v) => v * px >= mini) ?? 3072;
export function boiteRonde(x, a, b, l, h, r) { x.beginPath(); x.roundRect(a, b, Math.max(1, l), h, Math.min(r, Math.max(1, l) / 2)); }

/** Règle des mesures, commune au piano roll et à la playlist. */
export function dessinerRegle(x, { gauche, haut, hauteur, l, px, sx, limite }) {
  x.save(); x.beginPath(); x.rect(gauche, 0, l - gauche, haut + hauteur); x.clip();
  x.font = '600 11.5px "Segoe UI Variable Text","Segoe UI",sans-serif'; x.textBaseline = 'middle';
  let saut = 1; while (saut * 384 * px < 34) saut *= 2;
  const temps = 96 * px > 46;
  for (let m = Math.floor(sx / px / 384 / saut) * saut; ; m += saut) {
    const X = gauche + m * 384 * px - sx; if (X > l) break;
    x.fillStyle = m * 384 >= (limite ?? Infinity) ? '#63656F' : '#C9C9CF'; x.fillText(m + 1, X + 5, haut + hauteur / 2 + .5);
    x.fillStyle = 'rgba(255,255,255,.2)'; x.fillRect(Math.round(X), haut + 4, 1, hauteur - 4);
    if (temps && saut === 1) for (let t = 1; t < 4; t++) { const T = X + t * 96 * px; x.fillStyle = '#7C7E88'; x.fillText(`${m + 1}.${t + 1}`, T + 4, haut + hauteur / 2 + .5); x.fillStyle = 'rgba(255,255,255,.09)'; x.fillRect(Math.round(T), haut + hauteur - 7, 1, 7); }
  }
  x.restore();
}
