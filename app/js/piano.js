// Piano roll : les notes d'un son dans le motif ouvert.
import { etat, quand, signaler, valider, motifActif, canalActif, notesDe, longueur, changerMesures, borne, nomNote, JEU, arrondi, vitesse, PAS, TEMPS, MESURE, RACINE, TOUCHE_MIN, TOUCHE_MAX, MESURES_MAX } from './modele.js';
import { t as tr } from './langue.js';
import { $, creer, icone, teinte, trajet, fermerMenu } from './ui.js';
import { ouvrirHumain, annulerHumain } from './humain.js';
import { Toile, grilleAuto, ecartLisible, dessinerGrille, boiteRonde, dessinerRegle } from './toile.js';
import { C, encre, melange } from './theme.js';
import { touchesTenues } from './jeu.js';
import { cmd, zoome, clicDroit } from './systeme.js';

const CLAVIER = 66, REGLE = 26, FORCE = 72, LIBRE = 1 / 64, SEUIL = 44, PX_MAX = 300, NOIRES = new Set([1, 3, 6, 8, 10]);
export const OUTILS = [['crayon', 'Crayon', 'P'], ['selection', 'Sélection', 'E'], ['gomme', 'Gomme', 'D'], ['couper', 'Couper', 'C']];
const GRILLES = [['auto', 'Auto'], [96, '1/4'], [48, '1/8'], [24, '1/16 (pas)'], [12, '1/32'], [6, '1/64'], [32, '1/8 triolet'], [16, '1/16 triolet'], [LIBRE, 'Libre']];
const GAMMES = { '': ['Aucune', null], majeur: ['Majeure', [0, 2, 4, 5, 7, 9, 11]], mineur: ['Mineure', [0, 2, 3, 5, 7, 8, 10]], harmo: ['Mineure harmonique', [0, 2, 3, 5, 7, 8, 11]], pentamaj: ['Pentatonique majeure', [0, 2, 4, 7, 9]], pentamin: ['Pentatonique mineure', [0, 3, 5, 7, 10]], blues: ['Blues', [0, 3, 5, 6, 7, 10]], dorien: ['Dorien', [0, 2, 3, 5, 7, 9, 10]] };
const ACCORDS = { '': ['Note seule', [0]], gamme: ['De la gamme', null], maj: ['Majeur', [0, 4, 7]], min: ['Mineur', [0, 3, 7]], sept: ['Septième', [0, 4, 7, 10]], maj7: ['Majeur 7', [0, 4, 7, 11]], min7: ['Mineur 7', [0, 3, 7, 10]], sus2: ['Sus 2', [0, 2, 7]], sus4: ['Sus 4', [0, 5, 7]], dim: ['Diminué', [0, 3, 6]], quinte: ['Quinte', [0, 7]] };
const TONIQUES = ['Do (C)', 'Do# (C#)', 'Ré (D)', 'Ré# (D#)', 'Mi (E)', 'Fa (F)', 'Fa# (F#)', 'Sol (G)', 'Sol# (G#)', 'La (A)', 'La# (A#)', 'Si (B)'];

export class Piano {
  constructor(moteur) {
    this.moteur = moteur; this.px = .5; this.hl = 17; this.outil = 'crayon'; this.grille = 'auto'; this.tonique = 0; this.gamme = ''; this.accord = ''; this.fantomes = true;
    this.choix = new Set(); this.duree = PAS; this.v = .8; this.geste = null; this.presse = []; this.survol = null; this.cadre = ''; this.zoomLibre = false;
    this.vue = new Toile($('#toile-piano'), (x, l, h) => this.dessiner(x, l, h)); this.tete = $('#toile-piano .tete');
    this.vue.quandTaille = () => { if (!this.zoomLibre) this.cadrer(); };
    quand('projet canal motif', () => { this.choix.clear(); this.cadre = ''; this.zoomLibre = false; this.cadrer(); this.vue.invalider(); });
    quand('notes canaux mesures', () => { this.choix = new Set([...this.choix].filter((n) => this.notes.includes(n))); if (!this.zoomLibre) this.cadrer(true); this.vue.invalider(); });
    quand('theme touches', () => this.vue.invalider()); this.reglages(); this.brancher();
  }
  get canal() { return canalActif(); }
  get motif() { return motifActif(); }
  get notes() { return this.canal ? notesDe(this.motif, this.canal.id) : []; }
  x(t) { return CLAVIER + t * this.px - this.vue.sx; }
  y(k) { return REGLE + (TOUCHE_MAX - k) * this.hl - this.vue.sy; }
  t(x) { return (x - CLAVIER + this.vue.sx) / this.px; }
  k(y) { return borne(TOUCHE_MAX - Math.floor((y - REGLE + this.vue.sy) / this.hl), TOUCHE_MIN, TOUCHE_MAX); }
  /** Écart sur lequel se calent les notes. En automatique : le pas, puis plus fin dès qu'on zoome. */
  get pasGrille() { return this.grille !== 'auto' ? this.grille : this.zoomLibre ? grilleAuto(this.px, SEUIL, PAS) : PAS; }
  caler(t, g = this.pasGrille) { return Math.round(t / g) * g; }
  sousCaler(t, g = this.pasGrille) { return Math.floor(t / g + 1e-6) * g; }

  /** Montre tout le motif et centre la vue sur ses notes. */
  cadrer(largeurSeule) {
    const v = this.vue; if (!v.l) return;
    const m = this.motif, cle = `${m.id}/${this.canal?.id}`;
    this.px = borne((v.l - CLAVIER - 24) / longueur(m), .12, 4.5); this.etendre();
    if (largeurSeule || this.cadre === cle) return;
    this.cadre = cle; v.zone.scrollLeft = 0; const ks = this.notes.map((n) => n.k), milieu = ks.length ? (Math.min(...ks) + Math.max(...ks)) / 2 : RACINE + 3;
    v.zone.scrollTop = (TOUCHE_MAX - milieu + .5) * this.hl - (v.h - REGLE - FORCE) / 2;
  }
  etendre() { const m = this.motif; this.vue.etendre(CLAVIER + Math.min(MESURES_MAX, m.mesures + (this.zoomLibre ? 2 : 0)) * MESURE * this.px + 24, REGLE + (TOUCHE_MAX - TOUCHE_MIN + 1) * this.hl + FORCE); }

  /* ---------- barre d'outils ---------- */
  textes() { // outils et listes, dans la langue choisie
    $('#outils-notes').replaceChildren(...OUTILS.map(([id, nom, l]) => creer('button', { role: 'radio', 'data-outil': id, 'aria-label': tr(nom), 'data-aide': `${tr(nom)} (${l})`, html: icone(id), onclick: () => this.choisirOutil(id) })));
    this.choisirOutil(this.outil);
    const liste = (sel, options, champ, nombre) => { const s = $(sel); s.replaceChildren(...options.map(([v, n]) => creer('option', { value: v }, tr(n)))); s.value = this[champ]; s.onchange = () => { this[champ] = nombre && s.value !== 'auto' ? +s.value : s.value; if (champ === 'gamme' || champ === 'tonique') { $('#tonique').hidden = !this.gamme; $('#accord option[value=gamme]').disabled = !this.gamme; if (!this.gamme && this.accord === 'gamme') $('#accord').value = this.accord = ''; } this.vue.invalider(); s.blur(); }; };
    liste('#grille-piano', GRILLES, 'grille', true); liste('#tonique', TONIQUES.map((n, i) => [i, n]), 'tonique', true); liste('#gamme', Object.entries(GAMMES).map(([v, [n]]) => [v, n]), 'gamme'); liste('#accord', Object.entries(ACCORDS).map(([v, [n]]) => [v, n]), 'accord');
    $('#tonique').hidden = !this.gamme; $('#accord option[value=gamme]').disabled = !this.gamme;
  }
  reglages() {
    this.textes(); quand('langue', () => { this.textes(); this.vue.invalider(); });
    $('#fantomes').addEventListener('click', (e) => { this.fantomes = !this.fantomes; e.currentTarget.setAttribute('aria-pressed', this.fantomes); this.vue.invalider(); });
    $('#zoom-piano').addEventListener('click', (e) => { const z = e.target.closest('[data-z]')?.dataset.z; if (z === '0') this.toutVoir(); else if (z) this.zoomer(z > 0 ? 1.6 : 1 / 1.6); });
  }
  choisirOutil(id) { this.outil = id; for (const b of $('#outils-notes').children) b.setAttribute('aria-checked', b.dataset.outil === id); this.vue.toile.style.cursor = ''; signaler('aide'); }
  zoomer(f, x = this.vue.l / 2) { const t = this.t(x); this.zoomLibre = true; this.px = borne(this.px * f, .06, Math.min(PX_MAX, 1.5e7 / (longueur(this.motif) + 2 * MESURE))); this.etendre(); this.vue.zone.scrollLeft = CLAVIER + t * this.px - x; this.cleSurvol = null; this.survol = null; this.vue.invalider(true); }
  toutVoir() { this.zoomLibre = false; this.cadre = ''; this.cadrer(); this.vue.invalider(true); }

  dansGamme(k) { const g = GAMMES[this.gamme][1]; return !g || g.includes((k - this.tonique + 120) % 12); }
  versGamme(k) { for (let e = 0; e < 7; e++) { if (this.dansGamme(k - e)) return k - e; if (this.dansGamme(k + e)) return k + e; } return k; }
  /** Les hauteurs posées par un clic : une note, ou l'accord choisi. */
  hauteurs(k) {
    if (this.accord === 'gamme') { const l = []; for (let x = k, i = 0; l.length < 3 && x <= TOUCHE_MAX; x++) if (this.dansGamme(x)) { if (i % 2 === 0) l.push(x); i++; } return l; }
    return ACCORDS[this.accord][1].map((e) => k + e).filter((x) => x <= TOUCHE_MAX);
  }

  /* ---------- gestes ---------- */
  sous(p) { // la note sous le pointeur, la plus récente d'abord
    if (p.x < CLAVIER || p.y < REGLE || p.y > this.vue.h - FORCE) return null; const t = this.t(p.x), k = this.k(p.y);
    return this.notes.findLast((n) => n.k === k && t >= n.t && t < n.t + Math.max(n.d, 5 / this.px)) ?? null;
  }
  bord(n, p) { const a = this.x(n.t), l = n.d * this.px, m = Math.min(8, l / 3); if (p.x > a + l - m) return 'droite'; return l > 26 && p.x < a + Math.min(6, m) ? 'gauche' : null; }
  jouer(ks, garder = false) { this.lacher(); if (this.moteur.enLecture && !garder) return; this.presse = ks.map((k) => this.moteur.apercu(this.canal, k, this.v, garder ? 6 : .3)); }
  lacher() { for (const v of this.presse) if (v) this.moteur.couper(v, undefined, .05); this.presse = []; }

  brancher() {
    const c = this.vue.toile;
    c.addEventListener('pointerdown', (e) => this.appuyer(e)); c.addEventListener('pointermove', (e) => this.bouger(e));
    c.addEventListener('pointerup', () => this.relacher()); c.addEventListener('pointercancel', () => this.relacher());
    c.addEventListener('pointerleave', () => { this.survol = null; this.vue.invalider(); });
    c.addEventListener('wheel', (e) => {
      if (zoome(e)) { e.preventDefault(); this.zoomer(Math.exp(borne(-e.deltaY, -240, 240) * .0028), this.vue.point(e).x); }
      else if (e.altKey) { e.preventDefault(); const p = this.vue.point(e), k = this.k(p.y); this.hl = borne(this.hl + (e.deltaY < 0 ? 1.5 : -1.5), 9, 32); this.etendre(); this.vue.zone.scrollTop = REGLE + (TOUCHE_MAX - k + .5) * this.hl - p.y; this.vue.invalider(); }
    }, { passive: false });
  }
  appuyer(e) {
    if (!this.canal || e.button === 1) return;
    const p = this.vue.point(e), bas = this.vue.h - FORCE, droit = clicDroit(e); this.vue.toile.setPointerCapture(e.pointerId);
    if (p.y < REGLE) { if (p.x > CLAVIER) { this.geste = { type: 'tete' }; this.bouger(e); } return; }
    if (p.y >= bas) { if (p.x > CLAVIER) { this.geste = { type: 'force' }; this.bouger(e); } return; }
    if (p.x < CLAVIER) { const k = this.k(p.y); this.geste = { type: 'clavier', k }; this.jouer([k], true); this.vue.invalider(); return; }
    const n = this.sous(p), outil = droit ? 'gomme' : this.outil;
    if (outil === 'gomme') { this.geste = { type: 'gomme', p }; this.effacerSous(p); return; }
    if (n && outil === 'couper') { this.trancher(n, p, e.altKey); return; }
    if (n) {
      if (cmd(e)) { this.choix.has(n) ? this.choix.delete(n) : this.choix.add(n); this.vue.invalider(); return; }
      if (!this.choix.has(n)) this.choix = new Set([n]);
      const bord = this.bord(n, p);
      if (!bord && e.shiftKey) { const copies = [...this.choix].map((x) => ({ ...x })), i = [...this.choix].indexOf(n); this.notes.push(...copies); this.choix = new Set(copies); return this.saisir(copies[i], p, null); }
      return this.saisir(n, p, bord);
    }
    if (outil === 'crayon' && !cmd(e)) {
      const t = Math.max(0, this.sousCaler(this.t(p.x))); if (t >= MESURES_MAX * MESURE) return;
      const k = e.altKey ? this.k(p.y) : this.versGamme(this.k(p.y)), l = this.hauteurs(k).map((h) => ({ t, d: this.duree, k: h, v: this.v }));
      this.notes.push(...l); this.choix = new Set(l); this.jouer(l.map((x) => x.k)); this.saisir(l[0], p, null); this.geste.neuf = true; this.allonger(); return;
    }
    if (outil !== 'couper') { if (!cmd(e)) this.choix.clear(); this.geste = { type: 'cadre', a: { t: this.t(p.x), y: p.y + this.vue.sy }, b: { t: this.t(p.x), y: p.y + this.vue.sy }, avant: new Set(this.choix) }; this.vue.invalider(); }
  }
  saisir(n, p, bord) {
    this.geste = { type: bord ?? 'bouger', n, t0: this.t(p.x), k0: this.k(p.y), x0: p.x, dep: new Map([...this.choix].map((x) => [x, { ...x }])) };
    if (!bord && !this.moteur.enLecture && this.presse.length === 0) this.jouer([...this.choix].filter((x) => x.t === n.t).slice(0, 6).map((x) => x.k));
    this.v = n.v; this.duree = n.d; this.vue.invalider();
  }
  bouger(e) {
    const p = this.vue.point(e), g = this.geste;
    if (!g) return this.survoler(p, e);
    const libre = e.altKey ? LIBRE : this.pasGrille;
    if (g.type === 'tete') this.moteur.placer(borne(this.caler(this.t(p.x), libre), 0, longueur(this.motif) - 1));
    else if (g.type === 'force') { trajet(g.p ?? p, p, (q) => this.doser(q)); g.p = p; }
    else if (g.type === 'clavier') { const k = this.k(p.y); if (k !== g.k) { g.k = k; this.jouer([k], true); this.vue.invalider(); } }
    else if (g.type === 'gomme') { trajet(g.p, p, (q) => this.effacerSous(q)); g.p = p; }
    else if (g.type === 'cadre') {
      this.vue.pousser(p, { g: CLAVIER, h: REGLE, b: FORCE }); g.b = { t: this.t(p.x), y: p.y + this.vue.sy };
      const [a, b] = [g.a.t, g.b.t].sort((x, y) => x - y), [h, l] = [g.a.y, g.b.y].sort((x, y) => x - y);
      this.choix = new Set(g.avant); for (const n of this.notes) { const y = REGLE + (TOUCHE_MAX - n.k) * this.hl; if (n.t < b && n.t + n.d > a && y < l && y + this.hl > h) this.choix.add(n); } this.vue.invalider();
    } else {
      const o = g.dep.get(g.n), t = this.t(p.x), dt = t - g.t0;
      if (g.type !== 'droite' && !g.neuf) this.vue.pousser(p, { g: CLAVIER, h: REGLE, b: FORCE });
      if (g.neuf && g.type === 'bouger') { // une note qu'on vient de poser : tirer à droite l'allonge, monter ou descendre change sa hauteur
        if (g.long || Math.abs(p.x - g.x0) > 6) { g.long = true; const d = Math.max(libre, this.caler(t - o.t + libre * .5, libre)); for (const n of this.choix) n.d = d; this.duree = d; }
      } else if (g.type === 'bouger') { const min = Math.min(...[...g.dep.values()].map((x) => x.t)), d = Math.max(-min, this.caler(o.t + dt, libre) - o.t), pas = Math.abs(p.x - g.x0) > 3 || g.parti; if (pas) { g.parti = true; for (const [n, x] of g.dep) n.t = x.t + d; } }
      else if (g.type === 'droite') { const d = this.caler(o.t + o.d + dt, libre) - o.t - o.d; for (const [n, x] of g.dep) n.d = Math.max(Math.min(libre, x.d), x.d + d); this.duree = g.n.d; }
      else { const d = this.caler(o.t + dt, libre) - o.t; for (const [n, x] of g.dep) { const e2 = borne(d, -x.t, x.d - Math.min(libre, x.d)); n.t = x.t + e2; n.d = x.d - e2; } this.duree = g.n.d; }
      if (g.type === 'bouger') {
        const ks = [...g.dep.values()].map((x) => x.k); let dk = borne(this.k(p.y) - g.k0, TOUCHE_MIN - Math.min(...ks), TOUCHE_MAX - Math.max(...ks));
        if (g.neuf && this.gamme && !e.altKey) { const base = this.versGamme(o.k + dk), l = this.hauteurs(base); if (l.length === g.dep.size && base !== g.n.k) { [...g.dep.keys()].forEach((n, i) => { n.k = l[i]; }); this.jouer(l); } }
        else if (g.n.k !== o.k + dk) { for (const [n, x] of g.dep) n.k = x.k + dk; this.jouer([...this.choix].filter((x) => x.t === g.n.t).slice(0, 6).map((x) => x.k)); }
      }
      this.allonger(); this.vue.invalider();
    }
  }
  survoler(p, e) {
    const n = this.sous(p), d = p.x > CLAVIER && p.y > REGLE && p.y < this.vue.h - FORCE; let c = 'default';
    if (p.y < REGLE && p.x > CLAVIER) c = 'pointer'; else if (p.y >= this.vue.h - FORCE && p.x > CLAVIER) c = 'ns-resize'; else if (p.x < CLAVIER && p.y > REGLE) c = 'pointer';
    else if (d) c = this.outil === 'gomme' ? 'crosshair' : this.outil === 'couper' ? (n ? 'col-resize' : 'default') : n ? (this.bord(n, p) ? 'ew-resize' : 'move') : this.outil === 'crayon' && !cmd(e) ? 'cell' : 'crosshair';
    this.vue.toile.style.cursor = c;
    const s = d && !n && this.outil === 'crayon' && !cmd(e) ? { t: this.sousCaler(this.t(p.x)), k: e.altKey ? this.k(p.y) : this.versGamme(this.k(p.y)) } : null, cle = s ? `${s.t}/${s.k}` : '';
    this.ligne = d ? this.k(p.y) : null;
    if (cle !== this.cleSurvol || this.ligne !== this.ligneAvant) { this.cleSurvol = cle; this.ligneAvant = this.ligne; this.survol = s; this.vue.invalider(); }
  }
  relacher() {
    const g = this.geste; this.geste = null; if (this.presse.length && g?.type === 'clavier') this.lacher(); this.presse = [];
    if (!g || g.type === 'tete') return; this.vue.invalider();
    if (!['clavier', 'cadre'].includes(g.type)) valider('notes', 'mesures');
  }
  /** Une note posée après la fin allonge le motif jusqu'à la mesure suivante. */
  allonger() { const f = Math.max(0, ...this.notes.filter((n) => this.choix.has(n)).map((n) => n.t + 1)), m = this.motif; if (f > longueur(m) && m.mesures < MESURES_MAX) { changerMesures(m, Math.ceil(f / MESURE)); this.etendre(); signaler('longueur'); } }
  effacerSous(p) { const n = this.sous(p); if (n) { this.notes.splice(this.notes.indexOf(n), 1); this.choix.delete(n); this.vue.invalider(); } }
  trancher(n, p, libre) { const t = this.caler(this.t(p.x), libre ? LIBRE : this.pasGrille); if (t <= n.t || t >= n.t + n.d) return; this.notes.push({ ...n, t, d: n.t + n.d - t }); n.d = t - n.t; valider('notes'); }
  doser(p) {
    const v = borne(1 - (p.y - (this.vue.h - FORCE) - 8) / (FORCE - 16), .02, 1), proches = this.notes.filter((n) => Math.abs(this.x(n.t) + 3 - p.x) < 8);
    if (!proches.length) return;
    // commencer sur une note choisie ne règle que la sélection ; commencer ailleurs règle toutes les notes traversées
    this.geste.choisies ??= proches.some((n) => this.choix.has(n)); const pres = this.geste.choisies ? proches.filter((n) => this.choix.has(n)) : proches; if (!pres.length) return; const x = pres.reduce((a, b) => (Math.abs(this.x(b.t) - p.x) < Math.abs(this.x(a.t) - p.x) ? b : a)); for (const n of pres) if (n.t === x.t) n.v = v; this.v = v; this.vue.invalider();
  }

  /* ---------- commandes du clavier ---------- */
  commande(nom, val) {
    if (nom === 'humaniser') { ouvrirHumain(this); return true; } if (nom === 'rien' && annulerHumain()) return true; fermerMenu(); // une fenêtre de réglages ouverte garde d'abord ce qu'elle montre
    const l = [...this.choix], dep = this.notes;
    if (nom === 'tout') { this.choix = new Set(dep); this.vue.invalider(); return true; }
    if (nom === 'coller') { if (!Piano.presse?.length) return false; const t0 = this.moteur.enLecture ? 0 : this.sousCaler(this.moteur.tick(), TEMPS), c = Piano.presse.map((n) => ({ ...n, t: Math.max(0, n.t + t0) })); dep.push(...c); this.choix = new Set(c); this.allonger(); valider('notes', 'mesures'); return true; }
    if (nom === 'rien') { this.choix.clear(); this.vue.invalider(); return true; }
    const vise = l.length ? l : nom === 'quantifier' ? dep : []; if (!vise.length) return false;
    if (nom === 'copier' || nom === 'couper') { const t0 = this.sousCaler(Math.min(...vise.map((n) => n.t)) + JEU, TEMPS); /* une note à peine en avance compte pour son temps */ Piano.presse = vise.map((n) => ({ ...n, t: n.t - t0 })); if (nom === 'copier') return true; }
    if (nom === 'effacer' || nom === 'couper') { this.motif.notes[this.canal.id] = dep.filter((n) => !this.choix.has(n)); this.choix.clear(); }
    if (nom === 'dupliquer') { const a = Math.min(...vise.map((n) => n.t)) + JEU, b = Math.max(...vise.map((n) => n.t + n.d)) - JEU, e = Math.max(TEMPS, Math.ceil((b - this.sousCaler(a, TEMPS)) / TEMPS) * TEMPS), c = vise.map((n) => ({ ...n, t: n.t + e })); dep.push(...c); this.choix = new Set(c); this.allonger(); }
    if (nom === 'quantifier') for (const n of vise) n.t = this.caler(n.t, this.pasGrille === LIBRE ? PAS : this.pasGrille);
    if (nom === 'monter') { const ks = vise.map((n) => n.k), d = borne(val, TOUCHE_MIN - Math.min(...ks), TOUCHE_MAX - Math.max(...ks)); for (const n of vise) n.k += d; if (d) this.jouer(vise.filter((n) => n.t === vise[0].t).slice(0, 6).map((n) => n.k)); this.presse = []; }
    if (nom === 'avancer') { const d = Math.max(val * this.pasGrille, -Math.min(...vise.map((n) => n.t))); for (const n of vise) n.t = arrondi(n.t + d); this.allonger(); }
    valider('notes', 'mesures'); return true;
  }

  /* ---------- dessin ---------- */
  dessiner(x, l, h) {
    const m = this.motif, c = this.canal, fin = longueur(m), bas = h - FORCE, police = '"Segoe UI Variable Text","Segoe UI",sans-serif'; if (!c) return;
    x.save(); x.beginPath(); x.rect(CLAVIER, REGLE, l - CLAVIER, bas - REGLE); x.clip();
    for (let k = this.k(REGLE); k >= TOUCHE_MIN; k--) {
      const y = this.y(k); if (y > bas) break; const g = this.gamme, d = this.dansGamme(k);
      x.fillStyle = g ? (d ? ((k - this.tonique + 120) % 12 === 0 ? melange(c.couleur, C.rangA, .16) : C.rangA) : C.clair ? C.creux : C.fond) : NOIRES.has(k % 12) ? (C.clair ? melange('#000000', C.rangB, .045) : melange('#000000', C.rangB, .24)) : C.rangA; x.fillRect(CLAVIER, y, l, this.hl);
      x.fillStyle = encre(k % 12 === 0 ? .14 : .045); x.fillRect(CLAVIER, y + this.hl - 1, l, 1);
      if (this.ligne === k) { x.fillStyle = encre(.04); x.fillRect(CLAVIER, y, l, this.hl); }
    }
    const ecart = this.grille === 'auto' ? Math.min(this.pasGrille, grilleAuto(this.px, 14, PAS)) : this.grille, lignes = (haut, y1) => dessinerGrille(x, { ecart: ecartLisible(ecart, this.px, this.pasGrille === LIBRE ? 14 : 8), px: this.px, X: (t) => this.x(t), de: this.vue.sx / this.px, l, haut, bas: y1, fort: 1e9 });
    lignes(REGLE, bas);
    if (this.fantomes) for (const a of etat.projet.canaux) if (a !== c) for (const n of m.notes[a.id] ?? []) { const X = this.x(n.t), L = n.d * this.px, y = this.y(n.k); if (X > l || X + L < CLAVIER || y > bas || y < REGLE - this.hl || n.t >= fin) continue; x.fillStyle = teinte(a.couleur, .26, C.releve); boiteRonde(x, X + 1, y + 2, L - 2, this.hl - 5, 3); x.fill(); }
    const s = this.survol; if (s && !this.geste) for (const k of this.hauteurs(s.k)) { x.fillStyle = teinte(c.couleur, .38); boiteRonde(x, this.x(s.t) + 1, this.y(k) + 1, this.duree * this.px - 2, this.hl - 3, 4); x.fill(); }
    x.font = `650 ${Math.min(11, this.hl - 6)}px ${police}`; x.textBaseline = 'middle';
    for (const n of [...this.notes].sort((a, b) => this.choix.has(a) - this.choix.has(b))) {
      const X = this.x(n.t), L = Math.max(4, n.d * this.px - 1), y = this.y(n.k); if (X > l || X + L < CLAVIER || y > bas || y < REGLE - this.hl) continue; const pris = this.choix.has(n);
      const a = Math.max(X, -30), b = Math.min(X + L, l + 30); x.fillStyle = teinte(c.couleur, .5 + .5 * n.v); boiteRonde(x, a + .5, y + 1, b - a, this.hl - 3, 3.5); x.fill();
      if (pris) { x.lineWidth = 2; x.strokeStyle = C.accent; x.stroke(); }
      if (L > 30 && this.hl > 13) { x.fillStyle = 'rgba(0,0,0,.66)'; x.save(); x.beginPath(); x.rect(X, y, L - 5, this.hl); x.clip(); x.fillText(nomNote(n.k), Math.max(X, CLAVIER) + 6, y + this.hl / 2); x.restore(); }
    }
    const F = this.x(fin); if (F < l) { x.fillStyle = C.clair ? 'rgba(120,120,128,.24)' : 'rgba(0,0,0,.45)'; x.fillRect(F, REGLE, l - F, bas); x.fillStyle = encre(.3); x.fillRect(Math.round(F), REGLE, 1, bas); }
    const g = this.geste; if (g?.type === 'cadre') { const a = this.x(g.a.t), b = this.x(g.b.t), y0 = g.a.y - this.vue.sy, y1 = g.b.y - this.vue.sy; x.fillStyle = encre(.08); x.fillRect(a, y0, b - a, y1 - y0); x.strokeStyle = encre(.6); x.lineWidth = 1; x.strokeRect(a, y0, b - a, y1 - y0); }
    x.restore();
    // force des notes
    x.fillStyle = C.rangB; x.fillRect(0, bas, l, FORCE); x.save(); x.beginPath(); x.rect(CLAVIER, bas, l, FORCE); x.clip(); lignes(bas, h);
    for (const n of this.notes) { const X = this.x(n.t), H = (FORCE - 16) * n.v; if (X > l || X < CLAVIER - 8 || n.t >= fin) continue; const f = !this.choix.size || this.choix.has(n); x.fillStyle = teinte(c.couleur, f ? .95 : .35); x.fillRect(X + 1, h - 8 - H, 3, H); x.beginPath(); x.arc(X + 2.5, h - 8 - H, 4, 0, 7); x.fill(); }
    x.restore(); x.fillStyle = encre(.12); x.fillRect(0, bas, l, 1); x.fillStyle = C.pale; x.font = `600 11.5px ${police}`; x.fillText(tr('Force'), 12, bas + 16);
    // clavier
    x.save(); x.beginPath(); x.rect(0, REGLE, CLAVIER, bas - REGLE); x.clip(); const jouees = touchesTenues(), presse = (k) => k === (g?.type === 'clavier' ? g.k : this.ligne) || jouees.has(k), blanche = C.clair ? '#FFFFFF' : '#E6E6E9', sombre = C.clair ? '#3A3A3E' : '#2B2B2F';
    for (let k = this.k(REGLE); k >= TOUCHE_MIN; k--) {
      const y = this.y(k); if (y > bas) break; const noire = NOIRES.has(k % 12);
      x.fillStyle = presse(k) ? c.couleur : noire ? sombre : blanche; x.fillRect(0, y, noire ? CLAVIER - 22 : CLAVIER, this.hl); if (noire) { x.fillStyle = presse(k) ? c.couleur : blanche; x.fillRect(CLAVIER - 22, y, 22, this.hl); }
      x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(noire ? CLAVIER - 22 : 0, noire ? y + this.hl / 2 : y + this.hl - 1, CLAVIER, [4, 11].includes(k % 12) || noire ? 1 : 0); if (k % 12 === 0 || k % 12 === 5) x.fillRect(0, y + this.hl - 1, CLAVIER, 1);
      if (k % 12 === 0 || presse(k)) { x.fillStyle = '#17181D'; x.font = `650 ${Math.min(11, this.hl - 5)}px ${police}`; x.textAlign = 'right'; x.fillText(nomNote(k), noire ? CLAVIER - 28 : CLAVIER - 7, y + this.hl / 2 + .5); x.textAlign = 'left'; }
    }
    x.restore();
    x.fillStyle = C.panneau; x.fillRect(0, 0, l, REGLE); dessinerRegle(x, { gauche: CLAVIER, haut: 0, hauteur: REGLE, l, px: this.px, sx: this.vue.sx, limite: fin, vitesse: vitesse() }); x.fillStyle = encre(.1); x.fillRect(0, REGLE - 1, l, 1);
    if (!this.notes.length && !s) { x.fillStyle = C.pale; x.font = `500 14px ${police}`; x.textAlign = 'center'; x.fillText(tr('Clique dans la grille pour poser une note'), CLAVIER + (l - CLAVIER) / 2, REGLE + (bas - REGLE) / 2); x.textAlign = 'left'; }
  }
  suivre(tick, visible) {
    const X = visible ? this.x(tick) : -1, v = this.vue; this.tete.hidden = X < CLAVIER || X > v.l; if (!this.tete.hidden) this.tete.style.transform = `translateX(${X}px)`;
    if (visible && this.moteur.enLecture && !this.geste && (X > v.l || X < CLAVIER)) v.zone.scrollLeft = Math.max(0, tick * this.px - 20);
  }
}
