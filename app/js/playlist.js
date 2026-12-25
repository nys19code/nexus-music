// Playlist : les motifs et les sons posés sur des pistes, et la liste des motifs à gauche. C'est la piste qui porte les effets.
import { etat, echantillons, quand, signaler, valider, motifActif, motifParId, longueur, finMorceau, ajouterMotif, supprimerMotif, nouvellePiste, nouveauClipAudio, trancherClip, diviserMotif, instruments, vitesse, identifiant, copieClip, borne, arrondi, PAS, TEMPS, MESURE } from './modele.js';
import { decibels } from './decibels.js';
import { enTemps } from './temps.js';
import { t as tr, nombre } from './langue.js';
import { $, $$, creer, icone, menu, fiche, curseur, souris, renommer, avis, trajet, automates, montrerBulle, cacherBulle } from './ui.js';
import { cibleExiste, courseDe, hauteur, pliPour } from './automation.js';
import { dessinerCourbe, hautDe, toucher, valeurDe } from './courbe.js';
import { Toile, grilleAuto, ecartLisible, dessinerGrille, boiteRonde, dessinerTemps } from './toile.js';
import { C, encre, corps, titre, trace, lisere } from './theme.js';
import { dessinerOnde } from './formes.js';
import { OUTILS } from './piano.js';
import { cmd, zoome, clicDroit } from './systeme.js';

const REGLE = 40, BANDE = 14, ETIQUETTE = 16, LIBRE = 1 / 64, SEUIL = 40, SEUIL_FIN = 16, PX_MAX = 300, LARGE_MAX = 1.5e7, PLUS = 34; // PLUS : ce que gagne en hauteur une piste où l'on dessine une courbe
const GRILLES = [['auto', 'Auto'], [384, 'Mesure'], [96, 'Temps'], [24, 'Pas'], [12, '1/2 pas'], [6, '1/4 de pas'], [LIBRE, 'Libre']];

/** Les notes d'un motif en miniature, dans un rectangle. */
export function miniature(x, m, X, Y, L, H, px, debut = 0, couleur = trace(m.couleur)) {
  let bas = 200, haut = 0; const lignes = [], long = longueur(m); let rang = 0;
  for (const c of etat.projet.canaux) { const l = (m.notes[c.id] ?? []).filter((n) => n.t < long); if (!l.length) continue; const plat = l.every((n) => n.k === l[0].k); lignes.push([l, plat, rang]); if (plat) rang++; else for (const n of l) { bas = Math.min(bas, n.k); haut = Math.max(haut, n.k); } }
  if (!lignes.length) return; x.save(); x.beginPath(); x.rect(X, Y, L, H); x.clip(); x.fillStyle = couleur;
  const melodie = haut >= bas && haut > 0, hp = rang ? (melodie ? H * .4 : H) : 0, hm = H - hp, ep = Math.max(1.5, Math.min(4, hp / rang - 1.5)), em = Math.max(1.5, Math.min(4, hm / (haut - bas + 1)));
  const saut = Math.max(0, Math.floor((debut - X / px) / long)); // les répétitions cachées à gauche ne sont pas dessinées
  for (let base = X + (saut * long - debut) * px; base < Math.min(X + L, 6000); base += long * px) for (const [l, plat, r] of lignes) for (const n of l) {
    const a = base + n.t * px; if (a > X + L || a + n.d * px < X) continue;
    x.fillRect(a, plat ? Y + hm + (r + .5) * hp / rang - ep / 2 : Y + (haut - n.k) / Math.max(1, haut - bas) * (hm - em), Math.max(1.5, Math.min(n.d, long - n.t) * px - 1), plat ? ep : em);
  }
  x.restore();
}

export class Playlist {
  constructor(moteur, actions) {
    this.moteur = moteur; this.actions = actions; this.px = .2; this.hp = 54; this.outil = 'crayon'; this.grille = 'auto'; this.choix = new Set(); this.geste = null; this.survol = null; this.fantome = null; this.prise = null; this.pisteChoisie = null; this.cumul = [0]; this.neuf = null; this.vise = null; this.appuis = 0;
    this.vue = new Toile($('#toile-playlist'), (x, l, h) => this.dessiner(x, l, h)); this.tete = $('#toile-playlist .tete');
    this.vue.zone.addEventListener('scroll', () => { $('#liste-pistes').style.transform = `translateY(${-this.vue.sy}px)`; });
    this.vue.quandTaille = (premier) => { if (premier) { this.px = borne(this.vue.l / (MESURE * 12.5), .1, .4); this.etendre(); } };
    quand('projet', () => { this.choix.clear(); this.pistes(); this.motifs(); this.vue.invalider(); });
    quand('motif', () => { for (const b of $$('.motif')) b.classList.toggle('choisi', b.dataset.motif === etat.motif); this.vue.invalider(); });
    quand('motifs notes canaux mesures', () => { this.motifs(); this.vue.invalider(); });
    quand('playlist boucle', () => { this.ranger(); this.vue.invalider(); }); quand('pistes', () => { this.pistes(); this.vue.invalider(); });
    quand('theme', () => { this.motifs(); this.vue.invalider(); });
    this.reglages(); this.brancher(); this.pistes(); this.motifs();
  }
  /** Écart sur lequel se calent les motifs : celui choisi, ou celui que le zoom permet de viser. */
  get pasGrille() { return this.grille === 'auto' ? grilleAuto(this.px, SEUIL) : this.grille; }
  /** Écart pour l'audio, les bords et les coupes : la ligne la plus fine que l'on voit. */
  get pasFin() { return this.grille === 'auto' ? grilleAuto(this.px, SEUIL_FIN) : this.grille; }
  x(t) { return t * this.px - this.vue.sx; }
  /** Les pistes qui portent une automation sont plus hautes : il faut de la place pour dessiner. */
  mesurerRangs() { const p = etat.projet, a = new Set(p.clips.filter((c) => c.auto).map((c) => c.piste)); let y = 0; this.cumul = [0, ...p.pistes.map((t) => y += this.hp + (a.has(t.id) ? PLUS : 0))]; }
  ranger() { const avant = this.cumul.join(); this.mesurerRangs(); if (avant === this.cumul.join()) return; $$('#liste-pistes .piste').forEach((e, i) => { e.style.height = `${this.h(i)}px`; }); this.etendre(); }
  h(i) { return this.cumul[i + 1] - this.cumul[i] || this.hp; }
  y(i) { return REGLE + (this.cumul[i] ?? this.cumul.at(-1)) - this.vue.sy; }
  t(x) { return (x + this.vue.sx) / this.px; }
  rang(y) { const v = y - REGLE + this.vue.sy, i = this.cumul.findIndex((c) => c > v); return v < 0 ? -1 : i < 0 ? this.cumul.length - 1 : i - 1; }
  caler(t, g = this.pasGrille) { return Math.round(t / g) * g; }
  sousCaler(t, g = this.pasGrille) { return Math.floor(t / g + 1e-6) * g; }
  get fin() { return Math.max(finMorceau(), ...etat.projet.clips.filter((c) => c.auto).map((c) => c.t + c.d), etat.projet.boucle.fin, this.prise ? this.moteur.tick() : 0) + 8 * MESURE; }
  etendre() { this.vue.etendre(Math.max(this.fin * this.px, this.vue.l), REGLE + this.cumul.at(-1) + 12); }

  /* ---------- barre, pistes et motifs ---------- */
  textes() {
    $('#outils-playlist').replaceChildren(...OUTILS.map(([id, nom, l]) => creer('button', { role: 'radio', 'data-outil': id, 'aria-label': tr(nom), 'data-aide': `${tr(nom)} (${l})`, html: icone(id), onclick: () => this.choisirOutil(id) }))); this.choisirOutil(this.outil);
    const g = $('#grille-playlist'); g.replaceChildren(...GRILLES.map(([v, n]) => creer('option', { value: v }, tr(n)))); g.value = this.grille; g.onchange = () => { this.grille = g.value === 'auto' ? 'auto' : +g.value; this.vue.invalider(); g.blur(); };
  }
  reglages() {
    this.textes(); quand('langue', () => { this.textes(); this.pistes(); this.motifs(); this.vue.invalider(); });
    $('#zoom-playlist').addEventListener('click', (e) => { const z = e.target.closest('[data-z]')?.dataset.z; if (z === '0') this.toutVoir(); else if (z) this.zoomer(z > 0 ? 1.6 : 1 / 1.6); });
    $('#ajouter-piste').addEventListener('click', () => { etat.projet.pistes.push(nouvellePiste(etat.projet.pistes.length + 1)); valider('pistes'); this.vue.zone.scrollTop = 1e6; });
    $('#ajouter-motif').addEventListener('click', () => { ajouterMotif(); valider('motifs', 'motif'); $('.motif.choisi')?.scrollIntoView({ block: 'nearest' }); });
    $('#pistes').addEventListener('wheel', (e) => { this.vue.zone.scrollTop += e.deltaY; });
  }
  choisirOutil(id) { this.outil = id; for (const b of $('#outils-playlist').children) b.setAttribute('aria-checked', b.dataset.outil === id); signaler('aide'); }
  zoomer(f, x = this.vue.l / 2) { const t = this.t(x); this.px = borne(this.px * f, .008, Math.min(PX_MAX, LARGE_MAX / this.fin)); this.etendre(); this.vue.zone.scrollLeft = t * this.px - x; this.cle = null; this.survol = null; this.vue.invalider(true); }
  toutVoir() { this.px = 1; this.zoomer(borne((this.vue.l - 30) / finMorceau(), .008, 2)); this.vue.zone.scrollLeft = 0; }

  pistes() {
    const p = etat.projet, solo = p.pistes.some((x) => x.solo); this.mesurerRangs();
    $('#liste-pistes').replaceChildren(...p.pistes.map((t, i) => {
      const nom = creer('span', { class: 'nom-piste', 'data-aide': 'Clic : choisir la piste où enregistrer. Double-clic : renommer', ondblclick: () => renommer(nom, t.nom, (v) => { t.nom = v; valider('pistes'); }) }, t.nom);
      const b = (l, champ, aide) => creer('button', { class: `ms ${champ}`, 'aria-pressed': t[champ], 'aria-label': tr('{nom} : {valeur}', { nom: tr(aide), valeur: t.nom }), 'data-aide': aide, onclick: () => { t[champ] = !t[champ]; this.moteur.pistesChangees(); valider('pistes'); } }, l);
      const opt = creer('button', { class: 'rond', 'aria-label': tr('{nom} : {valeur}', { nom: tr('Options'), valeur: t.nom }), 'aria-haspopup': 'menu', html: icone('plus-options'), onclick: () => menu(opt, [
        { nom: tr('Renommer'), faire: () => renommer(nom, t.nom, (v) => { t.nom = v; valider('pistes'); }) }, { nom: tr('Monter'), inactif: !i, faire: () => { p.pistes.splice(i, 1); p.pistes.splice(i - 1, 0, t); valider('pistes'); } }, { nom: tr('Descendre'), inactif: i === p.pistes.length - 1, faire: () => { p.pistes.splice(i, 1); p.pistes.splice(i + 1, 0, t); valider('pistes'); } },
        { nom: tr('Effets de la piste…'), faire: () => this.actions.ouvrirEffets(t, opt) }, '-', { couleurs: true, choisie: t.couleur, faire: (v) => { t.couleur = v; valider('pistes'); } }, t.couleur ? { nom: tr('Sans couleur'), faire: () => { t.couleur = null; valider('pistes'); } } : null, '-', { nom: tr('Vider la piste'), inactif: !p.clips.some((c) => c.piste === t.id), faire: () => { p.clips = p.clips.filter((c) => c.piste !== t.id); valider('playlist'); } }, '-', { nom: tr('Supprimer la piste'), danger: true, inactif: p.pistes.length < 2, faire: () => { p.clips = p.clips.filter((c) => c.piste !== t.id); p.pistes.splice(i, 1); valider('pistes'); } }]) });
      const fx = t.effets.length ? creer('button', { class: 'fx-piste', 'data-aide': 'Effets de cette piste', 'aria-haspopup': 'dialog', 'aria-label': tr('{nom} : {valeur}', { nom: tr('Effets'), valeur: t.nom }), onclick: () => this.actions.ouvrirEffets(t, fx) }, ...t.effets.map((x) => creer('span', { class: `${x.actif ? '' : 'inactif'}${this.actions.effetMort(x) ? ' mort' : ''}` }, x.nom))) : null;
      return creer('div', { class: `piste${t.muet || (solo && !t.solo) ? ' eteint' : ''}${t.id === this.pisteChoisie ? ' choisie' : ''}${t.couleur ? ' coloree' : ''}`, 'data-piste': t.id, style: `height:${this.h(i)}px${t.couleur ? `;--c:${t.couleur}` : ''}`, onclick: (e) => { if (!e.target.closest('button, input') && e.detail < 2) this.choisirPiste(t.id === this.pisteChoisie ? null : t.id); }, oncontextmenu: (e) => { e.preventDefault(); opt.click(); } }, creer('div', { class: 'titre-piste' }, nom, fx), b('M', 'muet', 'Couper cette piste'), b('S', 'solo', 'Écouter cette piste seule'), opt);
    }));
    if (this.pisteChoisie && !p.pistes.some((x) => x.id === this.pisteChoisie)) this.pisteChoisie = null; this.etendre();
  }
  /** La piste choisie reçoit les prises enregistrées ; sans choix, c'est la première piste libre. */
  choisirPiste(id) { this.pisteChoisie = id; for (const e of $$('#liste-pistes .piste')) e.classList.toggle('choisie', e.dataset.piste === id); }

  motifs() {
    const liste = $('#liste-motifs'), haut = liste.scrollTop;
    if ($('.renommer', liste)) return;
    liste.replaceChildren(...etat.projet.motifs.map((m) => {
      const nom = creer('span', { class: 'nom-motif' }, m.nom), toile = creer('canvas'), d = devicePixelRatio, L = 176, H = 24; toile.width = L * d; toile.height = H * d;
      const x = toile.getContext('2d'); x.scale(d, d); miniature(x, m, 0, 0, L, H, L / longueur(m));
      const renom = () => renommer(nom, m.nom, (v) => { m.nom = v; valider('motifs', 'motif'); });
      const opt = creer('button', { class: 'rond', 'aria-label': tr('{nom} : {valeur}', { nom: tr('Options'), valeur: m.nom }), 'aria-haspopup': 'menu', html: icone('plus-options'), onpointerdown: (e) => e.stopPropagation(), onclick: (e) => { e.stopPropagation(); menu(opt, this.lignesMotif(m)); } });
      const e = creer('div', { class: `motif${m.id === motifActif().id ? ' choisi' : ''}`, 'data-motif': m.id, style: `--c:${m.couleur}`, role: 'button', tabindex: 0, 'aria-label': tr('Ouvrir {nom}', { nom: m.nom }), onkeydown: (ev) => { if (ev.key === 'Enter') this.choisirMotif(m); }, oncontextmenu: (ev) => { ev.preventDefault(); this.choisirMotif(m); menu(souris(ev), this.lignesMotif(m)); } },
        creer('div', { class: 'ligne' }, creer('i'), nom, creer('small', {}, tr(m.mesures > 1 ? '{n} mes.' : '1 mes.', { n: m.mesures })), opt), toile);
      e.addEventListener('dblclick', (ev) => { if (!ev.target.closest('button')) renom(); }); this.glisser(e, m); return e;
    })); liste.scrollTop = haut;
  }
  /** Les actions d'un motif, communes à la liste et à la playlist. */
  lignesMotif(m) {
    return [
      { nom: tr('Ouvrir'), faire: () => { this.choisirMotif(m); this.actions.ouvrirMotif(); } }, { nom: tr('Renommer'), faire: () => { const e = $(`.motif[data-motif="${m.id}"]`), nom = $('.nom-motif', e); e.scrollIntoView({ block: 'nearest' }); renommer(nom, m.nom, (v) => { m.nom = v; valider('motifs', 'motif'); }); } },
      { nom: tr('Dupliquer le motif'), faire: () => { ajouterMotif(m); valider('motifs', 'motif'); } }, { nom: tr('Diviser par instrument'), inactif: instruments(m).length < 2, faire: () => this.diviser(m) }, { couleurs: true, choisie: m.couleur, faire: (c) => { m.couleur = c; valider('motifs', 'motif'); } }, '-',
      { nom: tr('Supprimer le motif'), danger: true, faire: () => { supprimerMotif(m); valider('motifs', 'motif', 'playlist'); } }];
  }
  diviser(m) { const n = diviserMotif(m).length; if (!n) return; this.choix.clear(); valider('motifs', 'motif', 'pistes', 'playlist'); avis(tr('« {nom} » divisé en {n} motifs', { nom: m.nom, n })); }
  choisirMotif(m) { if (etat.motif !== m.id) { etat.motif = m.id; signaler('motif'); } }
  /** Glisser un motif depuis la liste jusque dans la grille. */
  glisser(e, m) {
    e.addEventListener('pointerdown', (ev) => {
      if (ev.button || ev.target.closest('button,input')) return; this.choisirMotif(m); const x0 = ev.clientX, y0 = ev.clientY; let image = null;
      const suivre = (a) => {
        if (!image && Math.hypot(a.clientX - x0, a.clientY - y0) < 6) return; if (!image) { image = creer('div', { class: 'glisse', style: `--c:${m.couleur}` }, m.nom); document.body.append(image); }
        image.style.transform = `translate(${a.clientX + 10}px,${a.clientY + 8}px)`; const p = this.vue.point(a); this.survol = this.dedans(p) ? this.place(p) : null; image.classList.toggle('dessus', !!this.survol); this.vue.invalider();
      };
      const fin = (a) => { removeEventListener('pointermove', suivre); removeEventListener('pointerup', fin); removeEventListener('pointercancel', fin); if (!image) return; image.remove(); if (a.type === 'pointerup' && this.survol) this.poser(this.survol); this.survol = null; this.vue.invalider(); };
      addEventListener('pointermove', suivre); addEventListener('pointerup', fin); addEventListener('pointercancel', fin);
    });
  }

  /* ---------- gestes ---------- */
  dedans(p) { return p.x >= 0 && p.x < this.vue.l && p.y > REGLE && p.y < this.vue.h && this.rang(p.y) < etat.projet.pistes.length; }
  place(p, pas) { return { t: Math.max(0, this.sousCaler(this.t(p.x), pas)), rang: this.rang(p.y) }; }
  /** Au-dessus de quelle piste se trouve la souris, et où tomberait ce qu'elle tient. Nul en dehors des pistes. `origine` attire la souris qui passe près d'elle. */
  viser(X, Y, origine) {
    const sous = document.elementFromPoint(X, Y); if (!sous?.closest('#toile-playlist, #pistes')) return null; const r = this.vue.toile.getBoundingClientRect(), p = { x: X - r.left, y: Y - r.top }; if (p.y <= REGLE || p.y >= this.vue.h) return null;
    const rang = this.rang(p.y); if (origine != null && rang < etat.projet.pistes.length && Math.abs(p.x - this.x(origine)) < 26) return { rang, t: arrondi(origine), juste: true }; return rang < etat.projet.pistes.length ? { rang, t: p.x < 0 ? 0 : this.place(p, this.pasFin).t } : null;
  }
  /** Montre où tombera un son (avec sa durée) ou, sans durée, la piste visée par un plugin. */
  montrerFantome(f) { this.fantome = f; $$('#liste-pistes .piste').forEach((e, i) => e.classList.toggle('visee', f?.rang === i)); this.vue.invalider(); }
  /** Pose des sons à partir d'une piste, un par piste vers le bas. */
  poserAudio(sons, { rang, t }) {
    const pj = etat.projet, neufs = sons.map(({ cle, nom, couleur }, i) => { while (rang + i >= pj.pistes.length) pj.pistes.push(nouvellePiste(pj.pistes.length + 1)); return nouveauClipAudio(cle, nom, pj.pistes[rang + i].id, t, echantillons.get(cle).tampon.duration, couleur ? { couleur } : {}); });
    pj.clips.push(...neufs); this.choix = new Set(neufs); valider('pistes', 'playlist'); this.etendre(); return neufs;
  }
  poser({ t, rang }) { const m = motifActif(), c = { id: identifiant(), motif: m.id, piste: etat.projet.pistes[rang].id, t, d: longueur(m), o: 0 }; etat.projet.clips.push(c); this.choix = new Set([c]); this.etendre(); valider('playlist'); return c; }
  sous(p) { if (!this.dedans(p)) return null; const t = this.t(p.x), id = etat.projet.pistes[this.rang(p.y)].id; return etat.projet.clips.findLast((c) => c.piste === id && t >= c.t && t < c.t + c.d) ?? null; }
  /** Où tient la courbe d'un clip d'automation : sous « tete », on la dessine ; au-dessus, on déplace le clip. */
  zoneCourbe(c) { const i = etat.projet.pistes.findIndex((t) => t.id === c.piste), y = this.y(i); return { X: this.x(c.t), L: c.d * this.px, px: this.px, tete: y + ETIQUETTE + 3, haut: y + ETIQUETTE + 10, bas: y + this.h(i) - 11 }; }
  /** Ce que la souris touche sur une courbe. */
  viserCourbe(c, p) { const z = this.zoneCourbe(c); return p.y < z.tete ? null : toucher(z, c, p); }
  bulleCourbe(c, v, x, y) { const r = this.vue.toile.getBoundingClientRect(), X = r.left + x, Y = r.top + y - 4; montrerBulle({ getBoundingClientRect: () => ({ left: X, width: 0, top: Y, bottom: 1e5 }) }, automates.texte(c.auto, v)); }
  poserPoint(c, p, pas) {
    const z = this.zoneCourbe(c), q = { t: arrondi(borne(c.o + this.caler(this.t(p.x), pas) - c.t, c.o, c.o + c.d)), v: Math.round(valeurDe(z, p.y) * 1e4) / 1e4 }; let i = c.pts.findIndex((x) => x.t > q.t); if (i < 0) i = c.pts.length; if (c.pts[i - 1]?.t === q.t && i > 1) { c.pts[i - 1].v = q.v; return i - 1; }
    if (c.pts[i - 1]?.c) delete c.pts[i - 1].c; c.pts.splice(i, 0, q); return i;
  }
  retirerPoint(c, i) { if (c.pts.length < 2) return; c.pts.splice(i, 1); cacherBulle(); valider('playlist'); }
  /** Fait venir un moment du morceau à l'écran, s'il n'y est pas. */
  decouvrir(t) { const x = this.x(t); if (x < 0 || x > this.vue.l - 160) this.vue.zone.scrollLeft = Math.max(0, t * this.px - this.vue.l * .3); this.vue.invalider(); }
  /** Choisit un clip et le fait venir à l'écran. */
  montrer(c) { this.choix = new Set([c]); this.ranger(); const i = etat.projet.pistes.findIndex((t) => t.id === c.piste), y = this.y(i), z = this.vue.zone; if (y < REGLE || y + this.h(i) > this.vue.h) z.scrollTop += y - Math.max(REGLE, (this.vue.h - this.h(i)) / 2); if (this.x(c.t + c.d) < 40 || this.x(c.t) > this.vue.l - 60) z.scrollLeft = Math.max(0, c.t * this.px - 40); this.vue.invalider(); }
  bord(c, p) { const a = this.x(c.t), l = c.d * this.px, m = Math.min(c.auto && p.y >= this.zoneCourbe(c).tete ? 4 : 9, l / 3); return p.x > a + l - m ? 'droite' : p.x < a + m ? 'gauche' : null; }

  brancher() {
    const c = this.vue.toile;
    c.addEventListener('pointerdown', (e) => this.appuyer(e)); c.addEventListener('pointermove', (e) => this.bouger(e)); c.addEventListener('pointerup', () => this.relacher()); c.addEventListener('pointercancel', () => this.relacher());
    c.addEventListener('pointerleave', () => { if (!this.geste) { this.survol = null; if (this.vise) cacherBulle(); this.vise = null; this.vue.invalider(); } });
    c.addEventListener('dblclick', (e) => { const p = this.vue.point(e), x = this.sous(p); if (!x || this.outil === 'gomme') return; if (x.auto) return this.doubleCourbe(x, p); if (x.audio) return this.reglerClip(x, souris(e)); this.choisirMotif(motifParId(x.motif)); this.actions.ouvrirMotif(); });
    c.addEventListener('contextmenu', (e) => this.menuClip(e));
    c.addEventListener('wheel', (e) => { if (zoome(e)) { e.preventDefault(); this.zoomer(Math.exp(borne(-e.deltaY, -240, 240) * .0028), this.vue.point(e).x); } else if (e.altKey) { e.preventDefault(); this.hp = borne(this.hp + (e.deltaY < 0 ? 6 : -6), 34, 110); this.pistes(); this.vue.invalider(); } }, { passive: false });
  }
  /** Double-clic sur une courbe : enlever un point, redresser un trait, ou renommer depuis le titre. */
  doubleCourbe(c, p) {
    const s = this.viserCourbe(c, p); if (s?.type === 'point') { if (this.neuf?.q === c.pts[s.i] && this.appuis - this.neuf.appui < 2) return; /* ce double-clic vient de le poser */ this.retirerPoint(c, s.i); } else if (s) { delete c.pts[s.i].c; valider('playlist'); }
  }
  menuCourbe(c, i, e) {
    const q = c.pts[i], fin = () => valider('playlist'); menu(souris(e), [{ nom: tr('Régler la valeur…'), faire: () => fiche(souris(e), c.nom, curseur({ nom: tr('Valeur'), min: 0, max: 1, pas: .001, depart: q.v, lire: () => q.v, ecrire: (v) => { q.v = v; this.vue.invalider(); }, finir: fin, texte: (v) => automates.texte(c.auto, v) })) },
      { nom: tr('Trait droit après ce point'), inactif: !q.c, faire: () => { delete q.c; fin(); } }, '-', { nom: tr('Supprimer le point'), danger: true, inactif: c.pts.length < 2, faire: () => this.retirerPoint(c, i) }]);
  }
  /** Clic droit : les actions du clip sous la souris. */
  menuClip(e) {
    const p = this.vue.point(e), c = this.sous(p); if (this.geste) return; if (!c) { if (this.dedans(p) && Playlist.presse?.length) menu(souris(e), [{ nom: tr('Coller ici'), faire: () => this.coller(this.place(p)) }]); return; }
    const point = c.auto && this.viserCourbe(c, p); if (point?.type === 'point') { this.choix = new Set([c]); this.vue.invalider(); return this.menuCourbe(c, point.i, e); }
    if (!this.choix.has(c)) this.choix = new Set([c]); this.vue.invalider(); const n = this.choix.size, communes = [{ nom: tr('Copier'), raccourci: 'Ctrl+C', faire: () => this.commande('copier') }, { nom: tr('Dupliquer à la suite'), raccourci: 'Ctrl+D', faire: () => this.commande('dupliquer') }], fin = [{ nom: n > 1 ? tr('Supprimer ({n})', { n }) : tr('Supprimer'), raccourci: tr('Suppr'), danger: true, faire: () => this.commande('effacer') }];
    if (c.audio) return menu(souris(e), [{ nom: tr('Volume et fondus…'), faire: () => this.reglerClip(c, souris(e)) }, ...communes, { couleurs: true, choisie: c.couleur, faire: (v) => { for (const x of this.choix) if (x.audio) x.couleur = v; valider('playlist'); } }, '-', ...fin]);
    if (c.auto) return menu(souris(e), [...communes, { couleurs: true, choisie: c.couleur, faire: (v) => { for (const x of this.choix) if (x.auto) x.couleur = v; valider('playlist'); } }, '-', ...fin]);
    const m = motifParId(c.motif); this.choisirMotif(m); menu(souris(e), [...this.lignesMotif(m).slice(0, 4), '-', ...communes, '-', ...fin]);
  }
  /** Nom, volume et fondus d'un son posé dans la playlist. */
  reglerClip(c, ancre) {
    const nom = creer('input', { class: 'champ', maxlength: 60, 'aria-label': tr('Nom'), value: c.nom, onchange: () => { if (nom.value.trim()) c.nom = nom.value.trim(); valider('playlist'); } }), secondes = (v) => (v < 60 ? tr('{n} s', { n: nombre(v) }) : enTemps(v, 1)), bouge = () => { this.moteur.audioChange = true; this.vue.invalider(); }, finir = () => valider('playlist');
    fiche(ancre, tr('Réglages du son'), nom, curseur({ nom: tr('Volume'), min: 0, max: 2, depart: 1, lire: () => c.v, ecrire: (v) => { c.v = v; bouge(); }, finir, texte: (v) => decibels(v, 1, 20) }),
      curseur({ nom: tr('Fondu au début'), min: 0, max: c.s, depart: 0, lire: () => c.fi, ecrire: (v) => { c.fi = Math.min(v, c.s - c.fo); bouge(); }, finir, texte: secondes }), curseur({ nom: tr('Fondu à la fin'), min: 0, max: c.s, depart: 0, lire: () => c.fo, ecrire: (v) => { c.fo = Math.min(v, c.s - c.fi); bouge(); }, finir, texte: secondes }));
  }
  coller({ t, rang = null }) {
    const pj = etat.projet, p = Playlist.presse?.filter((c) => (c.auto ? cibleExiste(c.auto) : c.audio ? echantillons.has(c.audio) : motifParId(c.motif))); if (!p?.length) return false; const rangs = p.map((c) => pj.pistes.findIndex((x) => x.id === c.piste)), haut = Math.min(...rangs), debut = rang == null ? 0 : Math.min(...p.map((c) => c.t));
    const k = p.map((c, i) => copieClip(c, { t: c.t - debut + t, d: c.audio ? c.s * vitesse() : c.d, piste: pj.pistes[rang == null ? Math.max(0, rangs[i]) : Math.min(pj.pistes.length - 1, rang + rangs[i] - haut)].id })); pj.clips.push(...k); this.choix = new Set(k); this.etendre(); valider('playlist'); return true;
  }
  zoneBoucle(p) { const b = etat.projet.boucle; if (!b.active || p.y > BANDE + 3) return null; const a = this.x(b.debut), f = this.x(b.fin); return Math.abs(p.x - a) < 7 ? 'debut' : Math.abs(p.x - f) < 7 ? 'fin' : p.x > a && p.x < f ? 'corps' : null; }
  appuyer(e) {
    if (e.button || clicDroit(e)) return; this.appuis++; const p = this.vue.point(e), pj = etat.projet; this.vue.toile.setPointerCapture(e.pointerId);
    if (p.y < REGLE) {
      if (p.y < BANDE + 3) { const z = this.zoneBoucle(p); this.geste = z ? { type: 'boucle', z, t0: this.t(p.x), dep: { ...pj.boucle } } : { type: 'boucle', z: 'neuve', t0: Math.max(0, this.sousCaler(this.t(p.x))) }; }
      else { this.geste = { type: 'tete' }; this.actions.mode('morceau'); this.bouger(e); } return;
    }
    if (!this.dedans(p)) { this.choix.clear(); this.vue.invalider(); return; }
    const c = this.sous(p), outil = this.outil, vise = c?.auto && !cmd(e) ? this.viserCourbe(c, p) : null;
    if (outil === 'gomme' && vise?.type === 'point' && c.pts.length > 1) return this.retirerPoint(c, vise.i);
    if (outil === 'gomme') { this.geste = { type: 'gomme', p }; this.effacerSous(p); return; }
    if (c && outil === 'couper') { if (trancherClip(c, this.caler(this.t(p.x), e.altKey ? LIBRE : Math.min(this.pasFin, TEMPS)))) valider('playlist'); return; }
    if (c) {
      if (cmd(e)) { this.choix.has(c) ? this.choix.delete(c) : this.choix.add(c); this.vue.invalider(); return; }
      const bord = this.bord(c, p); if (c.auto && (vise || (outil === 'crayon' && !bord && !e.shiftKey && p.y >= this.zoneCourbe(c).tete))) {
        this.choix = new Set([c]); const i = vise?.i ?? this.poserPoint(c, p, e.altKey ? LIBRE : this.pasFin), q = c.pts[i]; if (!vise) this.neuf = { q, appui: this.appuis };
        this.geste = { type: vise?.type ?? 'point', c, i, x0: p.x, y0: p.y, v0: q.v, dx: this.t(p.x) - (c.t + q.t - c.o), libre: !vise }; if (this.geste.type === 'point') this.bulleCourbe(c, q.v, p.x, p.y); this.vue.invalider(); return;
      }
      if (!this.choix.has(c)) this.choix = new Set([c]); if (c.motif) this.choisirMotif(motifParId(c.motif)); let prise = c;
      if (!bord && e.shiftKey) { const l = [...this.choix], k = l.map((x) => copieClip(x)); pj.clips.push(...k); prise = k[l.indexOf(c)]; this.choix = new Set(k); }
      this.saisir(prise, p, bord); return;
    }
    if (outil === 'crayon' && !cmd(e)) { const n = this.poser(this.place(p)); this.survol = null; this.saisir(n, p, null); return; }
    if (outil !== 'couper') { if (!cmd(e)) this.choix.clear(); const a = { t: this.t(p.x), y: p.y + this.vue.sy }; this.geste = { type: 'cadre', a, b: a, avant: new Set(this.choix) }; this.vue.invalider(); }
  }
  saisir(c, p, bord) { const r = (x) => etat.projet.pistes.findIndex((t) => t.id === x.piste); this.geste = { type: bord ?? 'bouger', c, t0: this.t(p.x), x0: p.x, r0: this.rang(p.y), dep: new Map([...this.choix].map((x) => [x, { ...x, rang: r(x) }])) }; this.vue.invalider(); }
  bouger(e) {
    const p = this.vue.point(e), g = this.geste, pj = etat.projet, libre = e.altKey ? LIBRE : ['droite', 'gauche'].includes(g?.type) || g?.c?.audio ? this.pasFin : this.pasGrille; if (!g) return this.survoler(p, e);
    if (g.type === 'tete') { this.moteur.placer(Math.max(0, this.caler(this.t(p.x), Math.min(libre, TEMPS)))); return; }
    if (g.type === 'boucle') {
      const b = pj.boucle, t = Math.max(0, this.caler(this.t(p.x), libre));
      if (g.z === 'neuve') { if (t !== g.t0) { b.active = true; b.debut = Math.min(t, g.t0); b.fin = Math.max(t, g.t0); } } else if (g.z === 'corps') { const d = Math.max(-g.dep.debut, this.caler(this.t(p.x) - g.t0, libre)); b.debut = g.dep.debut + d; b.fin = g.dep.fin + d; }
      else if (g.z === 'debut') b.debut = Math.min(t, b.fin - Math.min(PAS, libre)); else b.fin = Math.max(t, b.debut + Math.min(PAS, libre));
      signaler('boucle'); return;
    }
    if (g.type === 'gomme') { trajet(g.p, p, (q) => this.effacerSous(q)); g.p = p; return; }
    if (g.type === 'point' || g.type === 'pli') {
      const c = g.c, z = this.zoneCourbe(c), q = c.pts[g.i], a = c.pts[g.i - 1], b = c.pts[g.i + 1];
      if (g.type === 'pli') { const c1 = pliPour((valeurDe(z, p.y) - q.v) / (b.v - q.v)); if (c1) q.c = c1; else delete q.c; const m = hauteur(c.pts, (q.t + b.t) / 2); this.bulleCourbe(c, m, p.x, hautDe(z, m)); }
      else {
        if (Math.abs(p.x - g.x0) > 3) g.libre = true; if (g.libre) q.t = arrondi(borne(c.o + this.caler(this.t(p.x) - g.dx, e.altKey ? LIBRE : this.pasFin) - c.t, a ? a.t : Math.min(c.o, q.t), b ? b.t : Math.max(c.o + c.d, q.t)));
        let v = borne(g.v0 + (g.y0 - p.y) / (z.bas - z.haut) * (e.shiftKey ? .15 : 1), 0, 1); if (courseDe(c.auto)?.[0] < 0 && !e.shiftKey && Math.abs(v - .5) < .03) v = .5; q.v = Math.round(v * 1e4) / 1e4; this.bulleCourbe(c, q.v, this.x(c.t + q.t - c.o), hautDe(z, q.v));
      }
      this.vue.invalider(); return;
    }
    this.vue.pousser(p, { g: 0, h: REGLE, b: 0 });
    if (g.type === 'cadre') {
      g.b = { t: this.t(p.x), y: p.y + this.vue.sy }; const [a, b] = [g.a.t, g.b.t].sort((x, y) => x - y), [h, l] = [g.a.y, g.b.y].sort((x, y) => x - y); this.choix = new Set(g.avant);
      for (const c of pj.clips) { const i = pj.pistes.findIndex((t) => t.id === c.piste), y = this.y(i) + this.vue.sy; if (c.t < b && c.t + c.d > a && y < l && y + this.h(i) > h) this.choix.add(c); }
    } else {
      if (!g.parti && Math.abs(p.x - g.x0) < 4 && this.rang(p.y) === g.r0) return; g.parti = true;
      const o = g.dep.get(g.c), dt = this.t(p.x) - g.t0, mini = Math.min(PAS, libre), vit = vitesse();
      if (g.type === 'bouger') {
        const v = [...g.dep.values()], d = Math.max(-Math.min(...v.map((x) => x.t)), this.caler(o.t + dt, libre) - o.t), dr = borne(this.rang(p.y) - g.r0, -Math.min(...v.map((x) => x.rang)), pj.pistes.length - 1 - Math.max(...v.map((x) => x.rang)));
        for (const [c, x] of g.dep) { c.t = x.t + d; c.piste = pj.pistes[x.rang + dr].id; }
      } else if (g.type === 'droite') { const d = this.caler(o.t + o.d + dt, libre) - o.t - o.d; for (const [c, x] of g.dep) { c.d = Math.max(Math.min(mini, x.d), x.d + d); if (c.audio) { c.s = Math.min(c.d / vit, (echantillons.get(c.audio)?.tampon.duration ?? x.o + x.s) - x.o); c.d = c.s * vit; c.fi = Math.min(x.fi, c.s); c.fo = Math.min(x.fo, c.s - c.fi); } } }
      else { const d = this.caler(o.t + dt, libre) - o.t; for (const [c, x] of g.dep) { const e2 = borne(d, c.audio ? Math.max(-x.t, -x.o * vit) : -x.t, x.d - Math.min(mini, x.d)); c.t = x.t + e2; if (c.audio) { c.o = Math.max(0, x.o + e2 / vit); c.s = x.s - e2 / vit; c.d = c.s * vit; c.fo = Math.min(x.fo, c.s); c.fi = Math.min(x.fi, c.s - c.fo); } else if (c.auto) { c.d = x.d - e2; c.o = x.o + e2; } else { const l = longueur(motifParId(x.motif)); c.d = x.d - e2; c.o = ((x.o + e2) % l + l) % l; } } }
      this.etendre();
    }
    this.vue.invalider();
  }
  survoler(p, e) {
    const c = this.sous(p), d = this.dedans(p), courbe = c?.auto && p.y >= this.zoneCourbe(c).tete, v = courbe ? this.viserCourbe(c, p) : null; let k = 'default';
    const vise = c?.auto ? { c, i: v?.type === 'point' ? v.i : -1 } : null; if (vise?.c !== this.vise?.c || vise?.i !== this.vise?.i) { if (vise && vise.i >= 0) { const q = c.pts[vise.i], z = this.zoneCourbe(c); this.bulleCourbe(c, q.v, this.x(c.t + q.t - c.o), hautDe(z, q.v)); } else if (this.vise?.i >= 0) cacherBulle(); this.vise = vise; this.vue.invalider(); }
    if (p.y < REGLE) { const z = this.zoneBoucle(p); k = z === 'corps' ? 'grab' : z ? 'ew-resize' : p.y < BANDE + 3 ? 'crosshair' : 'pointer'; }
    else if (d) k = this.outil === 'gomme' ? 'crosshair' : this.outil === 'couper' ? (c ? 'col-resize' : 'default') : v ? (v.type === 'pli' ? 'ns-resize' : 'grab') : c ? (this.bord(c, p) ? 'ew-resize' : courbe && this.outil === 'crayon' && !cmd(e) && !e.shiftKey ? 'crosshair' : 'move') : this.outil === 'crayon' && !cmd(e) ? 'cell' : 'crosshair';
    this.vue.toile.style.cursor = k; const s = d && !c && this.outil === 'crayon' && !cmd(e) ? this.place(p) : null, cle = s ? `${s.t}/${s.rang}` : ''; if (cle !== this.cle) { this.cle = cle; this.survol = s; this.vue.invalider(); }
  }
  relacher() { const g = this.geste; this.geste = null; this.cle = null; if (g?.type === 'point' || g?.type === 'pli') cacherBulle(); if (!g || g.type === 'tete') return; if (g.type === 'cadre') this.vue.invalider(); else valider('playlist', 'boucle'); }
  effacerSous(p) { const c = this.sous(p); if (c) { etat.projet.clips.splice(etat.projet.clips.indexOf(c), 1); this.choix.delete(c); this.vue.invalider(); } }

  commande(nom, val) {
    const pj = etat.projet; this.choix = new Set([...this.choix].filter((c) => pj.clips.includes(c))); const l = [...this.choix];
    if (nom === 'tout') { this.choix = new Set(pj.clips); this.vue.invalider(); return true; }
    if (nom === 'rien') { this.choix.clear(); this.vue.invalider(); return true; }
    if (nom === 'coller') return this.coller({ t: this.sousCaler(this.moteur.position.morceau, MESURE) });
    if (!l.length) return false; const a = Math.min(...l.map((c) => c.t)), b = Math.max(...l.map((c) => c.t + c.d));
    if (nom === 'copier' || nom === 'couper') { const t0 = this.sousCaler(a, MESURE); Playlist.presse = l.map((c) => copieClip(c, { t: c.t - t0 })); if (nom === 'copier') return true; }
    if (nom === 'effacer' || nom === 'couper') { pj.clips = pj.clips.filter((c) => !this.choix.has(c)); this.choix.clear(); }
    if (nom === 'dupliquer') { const k = l.map((c) => copieClip(c, { t: c.t + b - a })); pj.clips.push(...k); this.choix = new Set(k); }
    if (nom === 'avancer') { const d = Math.max(-a, val * (l.every((c) => !c.motif) ? this.pasFin : this.pasGrille)); for (const c of l) c.t = arrondi(c.t + d); }
    if (nom === 'monter') { const r = l.map((c) => pj.pistes.findIndex((t) => t.id === c.piste)), d = borne(-Math.sign(val), -Math.min(...r), pj.pistes.length - 1 - Math.max(...r)); l.forEach((c, i) => { c.piste = pj.pistes[r[i] + d].id; }); }
    this.etendre(); valider('playlist'); return true;
  }

  /* ---------- dessin ---------- */
  dessiner(x, l, h) {
    const p = etat.projet, solo = p.pistes.some((t) => t.solo), rangs = new Map(p.pistes.map((t, i) => [t.id, i])), police = '"Segoe UI Variable Text","Segoe UI",sans-serif', fin = REGLE + this.cumul.at(-1) - this.vue.sy, vit = vitesse(), f = this.fantome; let hr = this.hp;
    x.save(); x.beginPath(); x.rect(0, REGLE, l, h - REGLE); x.clip();
    p.pistes.forEach((t, i) => { const y = this.y(i), H = this.h(i); if (y > h || y < REGLE - H) return; x.fillStyle = i % 2 ? C.rangB : C.rangA; x.fillRect(0, y, l, H); if (t.couleur) { x.globalAlpha = C.clair ? .13 : .11; x.fillStyle = t.couleur; x.fillRect(0, y, l, H); x.globalAlpha = 1; } x.fillStyle = encre(.055); x.fillRect(0, y + H - 1, l, 1); if (f && !f.d && f.rang === i) { x.fillStyle = encre(.09); x.fillRect(0, y, l, H - 1); } });
    dessinerGrille(x, { ecart: this.grille === 'auto' ? grilleAuto(this.px, 14) : ecartLisible(this.grille, this.px, this.grille === LIBRE ? 14 : 8), px: this.px, X: (t) => this.x(t), de: this.vue.sx / this.px, l, haut: REGLE, bas: fin });
    const cadre = (X, y, L, couleur, nom, alpha, pris, dedans) => {
      const H = hr - 5, a = Math.max(X, -20), b = Math.min(X + L, l + 20); if (b - a < .5) return; x.globalAlpha = alpha; x.save(); boiteRonde(x, a + 1, y + 2, b - a - 2, H, 5); x.fillStyle = corps(couleur); x.fill(); x.clip();
      dedans(y + ETIQUETTE + 3, H - ETIQUETTE - 4); x.fillStyle = lisere(couleur); x.globalAlpha = alpha * .55; x.fillRect(a, y + 2, b - a, ETIQUETTE); x.globalAlpha = alpha; x.fillStyle = titre(couleur); x.font = `600 11px ${police}`; x.textBaseline = 'middle'; if (L > 26) x.fillText(nom, Math.max(X, 0) + 7, y + 2 + ETIQUETTE / 2 + .5);
      x.restore(); boiteRonde(x, a + 1.5, y + 2.5, b - a - 3, H - 1, 5); x.lineWidth = pris ? 2 : 1; x.strokeStyle = pris ? C.accent : lisere(couleur); x.stroke(); x.globalAlpha = 1;
    };
    const motif = (m, X, y, L, o, alpha, pris, eteint) => cadre(X, y, L, eteint ? '#8A8A90' : m.couleur, m.nom, alpha, pris, (Y, H) => {
      const l0 = longueur(m) * this.px, debut = X - o * this.px; if (l0 > 5) for (let r = debut + Math.max(1, Math.ceil(-debut / l0)) * l0; r < Math.min(X + L - 2, l); r += l0) if (r > X + 2) { x.fillStyle = encre(C.clair ? .22 : .2); x.fillRect(Math.round(r), y + 2, 1, hr); } // raccord entre deux répétitions
      miniature(x, m, X + 1, Y + 2, L - 2, H - 3, this.px, o, eteint ? trace('#8A8A90') : undefined);
    });
    const audio = (c, X, y, L, alpha, pris, eteint) => cadre(X, y, L, eteint ? '#8A8A90' : c.couleur, c.nom, alpha, pris, (Y, H) => {
      const t = echantillons.get(c.audio)?.tampon, pps = this.px * vit; if (!t) { x.fillStyle = C.pale; x.font = `500 11px ${police}`; x.textBaseline = 'middle'; x.fillText(tr('Son introuvable'), Math.max(X, 0) + 7, Y + H / 2); return; }
      dessinerOnde(x, t, { X, Y, L, H, debut: c.o, pps, couleur: trace(eteint ? '#8A8A90' : c.couleur), gain: c.v, large: l });
      for (const [a, b] of [[X, X + c.fi * pps], [X + L, X + L - c.fo * pps]]) if (Math.abs(b - a) > 1) { x.beginPath(); x.moveTo(a, Y - 1); x.lineTo(b, Y - 1); x.lineTo(a, Y + H); x.fillStyle = C.clair ? 'rgba(255,255,255,.55)' : 'rgba(0,0,0,.4)'; x.fill(); x.beginPath(); x.moveTo(b, Y - 1); x.lineTo(a, Y + H); x.lineWidth = 1.5; x.strokeStyle = titre(c.couleur); x.stroke(); }
    });
    const auto = (c, X, y, L, pris, eteint) => { const couleur = eteint ? '#8A8A90' : c.couleur, z = this.zoneCourbe(c); cadre(X, y, L, couleur, c.nom, .999, pris, () => { x.fillStyle = C.clair ? 'rgba(255,255,255,.5)' : 'rgba(0,0,0,.26)'; x.fillRect(Math.max(X, -20), y + 2, Math.min(X + L, l + 20) - Math.max(X, -20), hr); dessinerCourbe(x, c, z, { l, couleur, double: courseDe(c.auto)?.[0] < 0, montrer: pris || this.vise?.c === c }); }); };
    for (const c of [...p.clips].sort((a, b) => this.choix.has(a) - this.choix.has(b))) {
      const X = this.x(c.t), L = c.d * this.px, i = rangs.get(c.piste), y = this.y(i); hr = this.h(i); if (X > l || X + L < 0 || y > h || y < REGLE - hr) continue; const t = p.pistes[i], eteint = t.muet || (solo && !t.solo);
      if (c.auto) auto(c, X, y, L, this.choix.has(c), eteint); else if (c.audio) audio(c, X, y, L, 1, this.choix.has(c), eteint); else motif(motifParId(c.motif), X, y, L, c.o, 1, this.choix.has(c), eteint);
    }
    if (this.survol && !this.geste && !f) { const m = motifActif(); hr = this.h(this.survol.rang); motif(m, this.x(this.survol.t), this.y(this.survol.rang), longueur(m) * this.px, 0, .45); }
    if (f?.d) f.noms.forEach((nom, i) => (hr = this.h(f.rang + i), cadre)(this.x(f.t), this.y(f.rang + i), f.d * this.px, f.couleur, nom, .6, false, () => {}));
    if (f?.repere != null) { const X = Math.round(this.x(f.repere)) + .5; x.save(); x.strokeStyle = f.juste ? C.accent : encre(.55); x.lineWidth = f.juste ? 2 : 1; x.setLineDash([4, 4]); x.beginPath(); x.moveTo(X, REGLE); x.lineTo(X, h); x.stroke(); x.restore(); } // d'où vient le son tiré d'un plugin
    if (this.prise) { // ce qui s'enregistre, au fur et à mesure
      const { piste, t0, niveaux, parTick } = this.prise, i = rangs.get(piste), X = this.x(t0), L = (this.moteur.tick() - t0) * this.px; hr = this.h(i); if (i != null && L > 1) cadre(X, this.y(i), L, '#E0524D', this.prise.nom, 1, false, (Y, H) => { x.fillStyle = trace('#E0524D'); const large = Math.max(1, this.px / parTick); niveaux.forEach((v, j) => { const a = X + j / parTick * this.px; if (a > -large && a < l) x.fillRect(a, Y + H / 2 * (1 - v), Math.max(1, large - .5), Math.max(1, H * v)); }); });
      else if (i != null) { x.fillStyle = '#E0524D'; x.fillRect(Math.round(X), this.y(i), 2, hr); }
    }
    const g = this.geste; if (g?.type === 'cadre') { const a = this.x(g.a.t), b = this.x(g.b.t), y0 = g.a.y - this.vue.sy, y1 = g.b.y - this.vue.sy; x.fillStyle = encre(.08); x.fillRect(a, y0, b - a, y1 - y0); x.strokeStyle = encre(.6); x.lineWidth = 1; x.strokeRect(a, y0, b - a, y1 - y0); }
    const b = p.boucle; if (b.active) { x.fillStyle = C.clair ? 'rgba(120,120,128,.22)' : 'rgba(0,0,0,.38)'; const a = this.x(b.debut), z = this.x(b.fin); if (a > 0) x.fillRect(0, REGLE, a, h); if (z < l) x.fillRect(z, REGLE, l - z, h); }
    x.restore();
    x.fillStyle = C.panneau; x.fillRect(0, 0, l, REGLE); x.fillStyle = encre(.045); x.fillRect(0, 0, l, BANDE);
    if (b.active) { const a = Math.max(-20, this.x(b.debut)), z = Math.min(l + 20, this.x(b.fin)); if (z > a) { x.fillStyle = C.accent; boiteRonde(x, a, 2, z - a, BANDE - 4, 4); x.fill(); x.fillStyle = C.surAccent; for (const X of [a + 4, z - 6]) x.fillRect(X, 4.500, 2, BANDE - 9); if (z - a > 90) { x.font = `600 9.500px ${police}`; x.textBaseline = 'middle'; x.textAlign = 'center'; x.fillText(tr('Boucle'), (a + z) / 2, BANDE / 2 + .5); x.textAlign = 'left'; } } }
    dessinerTemps(x, { haut: BANDE, hauteur: REGLE - BANDE, l, px: this.px, sx: this.vue.sx, vitesse: vit }); x.fillStyle = encre(.1); x.fillRect(0, REGLE - 1, l, 1);
  }
  suivre(tick, actif) {
    const X = this.x(tick), v = this.vue; this.tete.hidden = X < 0 || X > v.l; this.tete.classList.toggle('pale', !actif); if (!this.tete.hidden) this.tete.style.transform = `translateX(${X}px)`;
    if (actif && this.moteur.enLecture && !this.geste && (X > v.l - 8 || X < 0)) v.zone.scrollLeft = Math.max(0, tick * this.px - 40);
  }
}
