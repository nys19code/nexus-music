// Playlist : les motifs posés sur des pistes, et la liste des motifs à gauche.
import { etat, quand, signaler, valider, motifActif, motifParId, longueur, finMorceau, ajouterMotif, supprimerMotif, nouvellePiste, identifiant, borne, PAS, TEMPS, MESURE } from './modele.js';
import { t as tr } from './langue.js';
import { $, $$, creer, icone, menu, renommer, teinte, trajet } from './ui.js';
import { Toile, ecartLisible, boiteRonde, dessinerRegle } from './toile.js';
import { OUTILS } from './piano.js';

const REGLE = 40, BANDE = 14, ETIQUETTE = 17, GRILLES = [[384, 'Mesure'], [96, 'Temps'], [24, 'Pas'], [1, 'Libre']];

/** Les notes d'un motif en miniature, dans un rectangle. */
export function miniature(x, m, X, Y, L, H, px, debut = 0, couleur = m.couleur) {
  let bas = 200, haut = 0; const lignes = [], long = longueur(m); let rang = 0;
  for (const c of etat.projet.canaux) { const l = (m.notes[c.id] ?? []).filter((n) => n.t < long); if (!l.length) continue; const plat = l.every((n) => n.k === l[0].k); lignes.push([l, plat, rang]); if (plat) rang++; else for (const n of l) { bas = Math.min(bas, n.k); haut = Math.max(haut, n.k); } }
  if (!lignes.length) return; x.save(); x.beginPath(); x.rect(X, Y, L, H); x.clip(); x.fillStyle = couleur;
  const melodie = haut >= bas && haut > 0, hp = rang ? (melodie ? H * .4 : H) : 0, hm = H - hp, ep = Math.max(1.5, Math.min(4, hp / rang - 1.5)), em = Math.max(1.5, Math.min(4, hm / (haut - bas + 1)));
  for (let base = X - debut * px; base < X + L; base += long * px) for (const [l, plat, r] of lignes) for (const n of l) {
    const a = base + n.t * px; if (a > X + L || a + n.d * px < X) continue;
    x.fillRect(a, plat ? Y + hm + (r + .5) * hp / rang - ep / 2 : Y + (haut - n.k) / Math.max(1, haut - bas) * (hm - em), Math.max(1.5, Math.min(n.d, long - n.t) * px - 1), plat ? ep : em);
  }
  x.restore();
}

export class Playlist {
  constructor(moteur, actions) {
    this.moteur = moteur; this.actions = actions; this.px = .2; this.hp = 54; this.outil = 'crayon'; this.grille = 384; this.choix = new Set(); this.geste = null; this.survol = null;
    this.vue = new Toile($('#toile-playlist'), (x, l, h) => this.dessiner(x, l, h)); this.tete = $('#toile-playlist .tete');
    this.vue.zone.addEventListener('scroll', () => { $('#liste-pistes').style.transform = `translateY(${-this.vue.sy}px)`; });
    this.vue.quandTaille = (premier) => { if (premier) { this.px = borne(this.vue.l / (MESURE * 12.5), .1, .4); this.etendre(); } };
    quand('projet', () => { this.choix.clear(); this.pistes(); this.motifs(); this.vue.invalider(); });
    quand('motif', () => { for (const b of $$('.motif')) b.classList.toggle('choisi', b.dataset.motif === etat.motif); this.vue.invalider(); });
    quand('motifs notes canaux mesures', () => { this.motifs(); this.vue.invalider(); });
    quand('playlist boucle', () => { this.vue.invalider(); }); quand('pistes', () => { this.pistes(); this.vue.invalider(); });
    this.reglages(); this.brancher(); this.pistes(); this.motifs();
  }
  x(t) { return t * this.px - this.vue.sx; }
  y(i) { return REGLE + i * this.hp - this.vue.sy; }
  t(x) { return (x + this.vue.sx) / this.px; }
  rang(y) { return Math.floor((y - REGLE + this.vue.sy) / this.hp); }
  caler(t, g = this.grille) { return Math.round(t / g) * g; }
  sousCaler(t, g = this.grille) { return Math.floor(t / g + 1e-6) * g; }
  etendre() { const fin = Math.max(finMorceau(), etat.projet.boucle.fin) / MESURE + 8; this.vue.etendre(Math.max(fin * MESURE * this.px, this.vue.l), REGLE + etat.projet.pistes.length * this.hp + 12); }

  /* ---------- barre, pistes et motifs ---------- */
  textes() {
    $('#outils-playlist').replaceChildren(...OUTILS.map(([id, nom, l]) => creer('button', { role: 'radio', 'data-outil': id, 'aria-label': tr(nom), 'data-aide': `${tr(nom)} (${l})`, html: icone(id), onclick: () => this.choisirOutil(id) }))); this.choisirOutil(this.outil);
    const g = $('#grille-playlist'); g.replaceChildren(...GRILLES.map(([v, n]) => creer('option', { value: v }, tr(n)))); g.value = this.grille; g.onchange = () => { this.grille = +g.value; this.vue.invalider(); g.blur(); };
  }
  reglages() {
    this.textes(); quand('langue', () => { this.textes(); this.pistes(); this.motifs(); this.vue.invalider(); });
    $('#zoom-playlist').addEventListener('click', (e) => { const z = e.target.closest('[data-z]')?.dataset.z; if (z) this.zoomer(z > 0 ? 1.35 : 1 / 1.35); });
    $('#ajouter-piste').addEventListener('click', () => { etat.projet.pistes.push(nouvellePiste(etat.projet.pistes.length + 1)); valider('pistes'); this.vue.zone.scrollTop = 1e6; });
    $('#ajouter-motif').addEventListener('click', () => { ajouterMotif(); valider('motifs', 'motif'); $('.motif.choisi')?.scrollIntoView({ block: 'nearest' }); });
    $('#pistes').addEventListener('wheel', (e) => { this.vue.zone.scrollTop += e.deltaY; });
  }
  choisirOutil(id) { this.outil = id; for (const b of $('#outils-playlist').children) b.setAttribute('aria-checked', b.dataset.outil === id); signaler('aide'); }
  zoomer(f, x = this.vue.l / 2) { const t = this.t(x); this.px = borne(this.px * f, .015, 2); this.etendre(); this.vue.zone.scrollLeft = t * this.px - x; this.vue.invalider(true); }

  pistes() {
    const p = etat.projet, solo = p.pistes.some((x) => x.solo);
    $('#liste-pistes').replaceChildren(...p.pistes.map((t, i) => {
      const nom = creer('span', { class: 'nom-piste', 'data-aide': 'Double-clic pour renommer', ondblclick: () => renommer(nom, t.nom, (v) => { t.nom = v; valider('pistes'); }) }, t.nom);
      const b = (l, champ, aide) => creer('button', { class: `ms ${champ}`, 'aria-pressed': t[champ], 'aria-label': tr('{nom} : {valeur}', { nom: tr(aide), valeur: t.nom }), 'data-aide': aide, onclick: () => { t[champ] = !t[champ]; this.moteur.pistesChangees(); valider('pistes'); } }, l);
      const opt = creer('button', { class: 'rond', 'aria-label': tr('{nom} : {valeur}', { nom: tr('Options'), valeur: t.nom }), 'aria-haspopup': 'menu', html: icone('plus-options'), onclick: () => menu(opt, [
        { nom: tr('Renommer'), faire: () => renommer(nom, t.nom, (v) => { t.nom = v; valider('pistes'); }) }, { nom: tr('Monter'), inactif: !i, faire: () => { p.pistes.splice(i, 1); p.pistes.splice(i - 1, 0, t); valider('pistes'); } }, { nom: tr('Descendre'), inactif: i === p.pistes.length - 1, faire: () => { p.pistes.splice(i, 1); p.pistes.splice(i + 1, 0, t); valider('pistes'); } },
        { nom: tr('Vider la piste'), inactif: !p.clips.some((c) => c.piste === t.id), faire: () => { p.clips = p.clips.filter((c) => c.piste !== t.id); valider('playlist'); } }, '-', { nom: tr('Supprimer la piste'), danger: true, inactif: p.pistes.length < 2, faire: () => { p.clips = p.clips.filter((c) => c.piste !== t.id); p.pistes.splice(i, 1); valider('pistes'); } }]) });
      return creer('div', { class: `piste${t.muet || (solo && !t.solo) ? ' eteint' : ''}`, style: `height:${this.hp}px` }, nom, b('M', 'muet', 'Couper cette piste'), b('S', 'solo', 'Écouter cette piste seule'), opt);
    }));
    this.etendre();
  }

  motifs() {
    const liste = $('#liste-motifs'), haut = liste.scrollTop;
    if ($('.renommer', liste)) return;
    liste.replaceChildren(...etat.projet.motifs.map((m) => {
      const nom = creer('span', { class: 'nom-motif' }, m.nom), toile = creer('canvas'), d = devicePixelRatio, L = 176, H = 24; toile.width = L * d; toile.height = H * d;
      const x = toile.getContext('2d'); x.scale(d, d); miniature(x, m, 0, 0, L, H, L / longueur(m));
      const renom = () => renommer(nom, m.nom, (v) => { m.nom = v; valider('motifs', 'motif'); });
      const opt = creer('button', { class: 'rond', 'aria-label': tr('{nom} : {valeur}', { nom: tr('Options'), valeur: m.nom }), 'aria-haspopup': 'menu', html: icone('plus-options'), onpointerdown: (e) => e.stopPropagation(), onclick: (e) => { e.stopPropagation(); menu(opt, [
        { nom: tr('Renommer'), faire: renom }, { nom: tr('Dupliquer'), faire: () => { ajouterMotif(m); valider('motifs', 'motif'); } }, { couleurs: true, choisie: m.couleur, faire: (c) => { m.couleur = c; valider('motifs', 'motif'); } }, '-',
        { nom: tr('Supprimer le motif'), danger: true, faire: () => { supprimerMotif(m); valider('motifs', 'motif', 'playlist'); } }]); } });
      const e = creer('div', { class: `motif${m.id === motifActif().id ? ' choisi' : ''}`, 'data-motif': m.id, style: `--c:${m.couleur}`, role: 'button', tabindex: 0, 'aria-label': tr('Ouvrir {nom}', { nom: m.nom }), onkeydown: (ev) => { if (ev.key === 'Enter') this.choisirMotif(m); } },
        creer('div', { class: 'ligne' }, creer('i'), nom, creer('small', {}, tr(m.mesures > 1 ? '{n} mes.' : '1 mes.', { n: m.mesures })), opt), toile);
      e.addEventListener('dblclick', (ev) => { if (!ev.target.closest('button')) renom(); }); this.glisser(e, m); return e;
    })); liste.scrollTop = haut;
  }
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
  place(p) { return { t: Math.max(0, this.sousCaler(this.t(p.x))), rang: this.rang(p.y) }; }
  poser({ t, rang }) { const m = motifActif(), c = { id: identifiant(), motif: m.id, piste: etat.projet.pistes[rang].id, t, d: longueur(m), o: 0 }; etat.projet.clips.push(c); this.choix = new Set([c]); this.etendre(); valider('playlist'); return c; }
  sous(p) { if (!this.dedans(p)) return null; const t = this.t(p.x), id = etat.projet.pistes[this.rang(p.y)].id; return etat.projet.clips.findLast((c) => c.piste === id && t >= c.t && t < c.t + c.d) ?? null; }
  bord(c, p) { const a = this.x(c.t), l = c.d * this.px, m = Math.min(9, l / 3); return p.x > a + l - m ? 'droite' : p.x < a + m ? 'gauche' : null; }

  brancher() {
    const c = this.vue.toile;
    c.addEventListener('pointerdown', (e) => this.appuyer(e)); c.addEventListener('pointermove', (e) => this.bouger(e)); c.addEventListener('pointerup', () => this.relacher()); c.addEventListener('pointercancel', () => this.relacher());
    c.addEventListener('pointerleave', () => { if (!this.geste) { this.survol = null; this.vue.invalider(); } });
    c.addEventListener('dblclick', (e) => { const x = this.sous(this.vue.point(e)); if (x && this.outil !== 'gomme') { this.choisirMotif(motifParId(x.motif)); this.actions.ouvrirMotif(); } });
    c.addEventListener('wheel', (e) => { if (e.ctrlKey) { e.preventDefault(); this.zoomer(e.deltaY < 0 ? 1.18 : 1 / 1.18, this.vue.point(e).x); } else if (e.altKey) { e.preventDefault(); this.hp = borne(this.hp + (e.deltaY < 0 ? 6 : -6), 34, 110); this.pistes(); this.vue.invalider(); } }, { passive: false });
  }
  zoneBoucle(p) { const b = etat.projet.boucle; if (!b.active || p.y > BANDE + 3) return null; const a = this.x(b.debut), f = this.x(b.fin); return Math.abs(p.x - a) < 7 ? 'debut' : Math.abs(p.x - f) < 7 ? 'fin' : p.x > a && p.x < f ? 'corps' : null; }
  appuyer(e) {
    if (e.button === 1) return; const p = this.vue.point(e), pj = etat.projet; this.vue.toile.setPointerCapture(e.pointerId);
    if (p.y < REGLE) {
      if (p.y < BANDE + 3) { const z = this.zoneBoucle(p); this.geste = z ? { type: 'boucle', z, t0: this.t(p.x), dep: { ...pj.boucle } } : { type: 'boucle', z: 'neuve', t0: Math.max(0, this.sousCaler(this.t(p.x))) }; }
      else { this.geste = { type: 'tete' }; this.actions.mode('morceau'); this.bouger(e); } return;
    }
    if (!this.dedans(p)) { this.choix.clear(); this.vue.invalider(); return; }
    const c = this.sous(p), outil = e.button === 2 ? 'gomme' : this.outil;
    if (outil === 'gomme') { this.geste = { type: 'gomme', p }; this.effacerSous(p); return; }
    if (c && outil === 'couper') { const t = this.caler(this.t(p.x), e.altKey ? 1 : Math.min(this.grille, TEMPS)); if (t > c.t && t < c.t + c.d) { const l = longueur(motifParId(c.motif)); pj.clips.push({ ...c, id: identifiant(), t, d: c.t + c.d - t, o: (c.o + t - c.t) % l }); c.d = t - c.t; valider('playlist'); } return; }
    if (c) {
      if (e.ctrlKey) { this.choix.has(c) ? this.choix.delete(c) : this.choix.add(c); this.vue.invalider(); return; }
      if (!this.choix.has(c)) this.choix = new Set([c]); this.choisirMotif(motifParId(c.motif)); let prise = c; const bord = this.bord(c, p);
      if (!bord && e.shiftKey) { const l = [...this.choix], k = l.map((x) => ({ ...x, id: identifiant() })); pj.clips.push(...k); prise = k[l.indexOf(c)]; this.choix = new Set(k); }
      this.saisir(prise, p, bord); return;
    }
    if (outil === 'crayon' && !e.ctrlKey) { const n = this.poser(this.place(p)); this.survol = null; this.saisir(n, p, null); return; }
    if (outil !== 'couper') { if (!e.ctrlKey) this.choix.clear(); const a = { t: this.t(p.x), y: p.y + this.vue.sy }; this.geste = { type: 'cadre', a, b: a, avant: new Set(this.choix) }; this.vue.invalider(); }
  }
  saisir(c, p, bord) { const r = (x) => etat.projet.pistes.findIndex((t) => t.id === x.piste); this.geste = { type: bord ?? 'bouger', c, t0: this.t(p.x), x0: p.x, r0: this.rang(p.y), dep: new Map([...this.choix].map((x) => [x, { ...x, rang: r(x) }])) }; this.vue.invalider(); }
  bouger(e) {
    const p = this.vue.point(e), g = this.geste, pj = etat.projet, libre = e.altKey ? 1 : this.grille; if (!g) return this.survoler(p, e);
    if (g.type === 'tete') { this.moteur.placer(Math.max(0, this.caler(this.t(p.x), e.altKey ? 1 : Math.min(this.grille, TEMPS)))); return; }
    if (g.type === 'boucle') {
      const b = pj.boucle, t = Math.max(0, this.caler(this.t(p.x), libre));
      if (g.z === 'neuve') { if (t !== g.t0) { b.active = true; b.debut = Math.min(t, g.t0); b.fin = Math.max(t, g.t0); } } else if (g.z === 'corps') { const d = Math.max(-g.dep.debut, this.caler(this.t(p.x) - g.t0, libre)); b.debut = g.dep.debut + d; b.fin = g.dep.fin + d; }
      else if (g.z === 'debut') b.debut = Math.min(t, b.fin - Math.max(PAS, libre)); else b.fin = Math.max(t, b.debut + Math.max(PAS, libre));
      signaler('boucle'); return;
    }
    if (g.type === 'gomme') { trajet(g.p, p, (q) => this.effacerSous(q)); g.p = p; return; }
    this.vue.pousser(p, { g: 0, h: REGLE, b: 0 });
    if (g.type === 'cadre') {
      g.b = { t: this.t(p.x), y: p.y + this.vue.sy }; const [a, b] = [g.a.t, g.b.t].sort((x, y) => x - y), [h, l] = [g.a.y, g.b.y].sort((x, y) => x - y); this.choix = new Set(g.avant);
      for (const c of pj.clips) { const y = REGLE + pj.pistes.findIndex((t) => t.id === c.piste) * this.hp; if (c.t < b && c.t + c.d > a && y < l && y + this.hp > h) this.choix.add(c); }
    } else {
      if (!g.parti && Math.abs(p.x - g.x0) < 4 && this.rang(p.y) === g.r0) return; g.parti = true;
      const o = g.dep.get(g.c), dt = this.t(p.x) - g.t0;
      if (g.type === 'bouger') {
        const v = [...g.dep.values()], d = Math.max(-Math.min(...v.map((x) => x.t)), this.caler(o.t + dt, libre) - o.t), dr = borne(this.rang(p.y) - g.r0, -Math.min(...v.map((x) => x.rang)), pj.pistes.length - 1 - Math.max(...v.map((x) => x.rang)));
        for (const [c, x] of g.dep) { c.t = x.t + d; c.piste = pj.pistes[x.rang + dr].id; }
      } else if (g.type === 'droite') { const d = this.caler(o.t + o.d + dt, libre) - o.t - o.d; for (const [c, x] of g.dep) c.d = Math.max(Math.min(PAS, x.d), x.d + d); }
      else { const d = this.caler(o.t + dt, libre) - o.t; for (const [c, x] of g.dep) { const e2 = borne(d, -x.t, x.d - Math.min(PAS, x.d)), l = longueur(motifParId(x.motif)); c.t = x.t + e2; c.d = x.d - e2; c.o = ((x.o + e2) % l + l) % l; } }
      this.etendre();
    }
    this.vue.invalider();
  }
  survoler(p, e) {
    const c = this.sous(p), d = this.dedans(p); let k = 'default';
    if (p.y < REGLE) { const z = this.zoneBoucle(p); k = z === 'corps' ? 'grab' : z ? 'ew-resize' : p.y < BANDE + 3 ? 'crosshair' : 'pointer'; }
    else if (d) k = this.outil === 'gomme' ? 'crosshair' : this.outil === 'couper' ? (c ? 'col-resize' : 'default') : c ? (this.bord(c, p) ? 'ew-resize' : 'move') : this.outil === 'crayon' && !e.ctrlKey ? 'cell' : 'crosshair';
    this.vue.toile.style.cursor = k; const s = d && !c && this.outil === 'crayon' && !e.ctrlKey ? this.place(p) : null, cle = s ? `${s.t}/${s.rang}` : ''; if (cle !== this.cle) { this.cle = cle; this.survol = s; this.vue.invalider(); }
  }
  relacher() { const g = this.geste; this.geste = null; this.cle = null; if (!g || g.type === 'tete') return; if (g.type === 'cadre') this.vue.invalider(); else valider('playlist', 'boucle'); }
  effacerSous(p) { const c = this.sous(p); if (c) { etat.projet.clips.splice(etat.projet.clips.indexOf(c), 1); this.choix.delete(c); this.vue.invalider(); } }

  commande(nom, val) {
    const pj = etat.projet; this.choix = new Set([...this.choix].filter((c) => pj.clips.includes(c))); const l = [...this.choix];
    if (nom === 'tout') { this.choix = new Set(pj.clips); this.vue.invalider(); return true; }
    if (nom === 'rien') { this.choix.clear(); this.vue.invalider(); return true; }
    if (nom === 'coller') { const p = Playlist.presse?.filter((c) => motifParId(c.motif)); if (!p?.length) return false; const t0 = this.sousCaler(this.moteur.position.morceau, MESURE), k = p.map((c) => ({ ...c, id: identifiant(), t: c.t + t0, piste: pj.pistes.some((x) => x.id === c.piste) ? c.piste : pj.pistes[0].id })); pj.clips.push(...k); this.choix = new Set(k); this.etendre(); valider('playlist'); return true; }
    if (!l.length) return false; const a = Math.min(...l.map((c) => c.t)), b = Math.max(...l.map((c) => c.t + c.d));
    if (nom === 'copier' || nom === 'couper') { const t0 = this.sousCaler(a, MESURE); Playlist.presse = l.map((c) => ({ ...c, t: c.t - t0 })); if (nom === 'copier') return true; }
    if (nom === 'effacer' || nom === 'couper') { pj.clips = pj.clips.filter((c) => !this.choix.has(c)); this.choix.clear(); }
    if (nom === 'dupliquer') { const k = l.map((c) => ({ ...c, id: identifiant(), t: c.t + b - a })); pj.clips.push(...k); this.choix = new Set(k); }
    if (nom === 'avancer') { const d = Math.max(-a, val * this.grille); for (const c of l) c.t += d; }
    if (nom === 'monter') { const r = l.map((c) => pj.pistes.findIndex((t) => t.id === c.piste)), d = borne(-Math.sign(val), -Math.min(...r), pj.pistes.length - 1 - Math.max(...r)); l.forEach((c, i) => { c.piste = pj.pistes[r[i] + d].id; }); }
    this.etendre(); valider('playlist'); return true;
  }

  /* ---------- dessin ---------- */
  dessiner(x, l, h) {
    const p = etat.projet, solo = p.pistes.some((t) => t.solo), rangs = new Map(p.pistes.map((t, i) => [t.id, i])), police = '"Segoe UI Variable Text","Segoe UI",sans-serif', fin = REGLE + p.pistes.length * this.hp - this.vue.sy;
    x.save(); x.beginPath(); x.rect(0, REGLE, l, h - REGLE); x.clip();
    p.pistes.forEach((t, i) => { const y = this.y(i); if (y > h || y < REGLE - this.hp) return; x.fillStyle = i % 2 ? '#1B1D23' : '#1F2128'; x.fillRect(0, y, l, this.hp); x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(0, y + this.hp - 1, l, 1); });
    const e = ecartLisible(this.grille === 1 ? PAS : this.grille, this.px, 10); for (let t = Math.floor(this.vue.sx / this.px / e) * e; ; t += e) { const X = this.x(t); if (X > l) break; x.fillStyle = t % (4 * MESURE) === 0 ? 'rgba(255,255,255,.17)' : t % MESURE === 0 ? 'rgba(255,255,255,.085)' : 'rgba(255,255,255,.035)'; x.fillRect(Math.round(X), REGLE, 1, fin - REGLE); }
    const bloc = (m, X, y, L, o, alpha, pris, eteint) => {
      const H = this.hp - 5, c = eteint ? '#7C7E88' : m.couleur; x.globalAlpha = alpha; x.save(); boiteRonde(x, X + 1, y + 2, L - 2, H, 6); x.fillStyle = teinte(c, .3, '#1B1D23'); x.fill(); x.clip();
      x.fillStyle = c; x.fillRect(X, y + 2, L, ETIQUETTE); x.fillStyle = '#101116'; x.font = `650 11.5px ${police}`; x.textBaseline = 'middle'; if (L > 26) x.fillText(m.nom, Math.max(X, 0) + 8, y + 2 + ETIQUETTE / 2 + .5);
      const l0 = longueur(m) * this.px; if (l0 > 5) for (let r = X - o * this.px + l0; r < X + L - 2; r += l0) if (r > X + 2) { x.fillStyle = 'rgba(16,17,22,.55)'; x.fillRect(Math.round(r), y + 2, 1.500, H); } // raccord entre deux répétitions
      x.restore(); miniature(x, m, X + 1, y + ETIQUETTE + 6, L - 2, H - ETIQUETTE - 8, this.px, o, c); if (pris) { boiteRonde(x, X + 1.5, y + 2.5, L - 3, H - 1, 6); x.lineWidth = 2; x.strokeStyle = '#fff'; x.stroke(); } x.globalAlpha = 1;
    };
    for (const c of [...p.clips].sort((a, b) => this.choix.has(a) - this.choix.has(b))) { const X = this.x(c.t), L = c.d * this.px, i = rangs.get(c.piste), y = this.y(i); if (X > l || X + L < 0 || y > h || y < REGLE - this.hp) continue; const t = p.pistes[i]; bloc(motifParId(c.motif), X, y, L, c.o, 1, this.choix.has(c), t.muet || (solo && !t.solo)); }
    if (this.survol && !this.geste) { const m = motifActif(); bloc(m, this.x(this.survol.t), this.y(this.survol.rang), longueur(m) * this.px, 0, .45); }
    const g = this.geste; if (g?.type === 'cadre') { const a = this.x(g.a.t), b = this.x(g.b.t), y0 = g.a.y - this.vue.sy, y1 = g.b.y - this.vue.sy; x.fillStyle = 'rgba(255,255,255,.08)'; x.fillRect(a, y0, b - a, y1 - y0); x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 1; x.strokeRect(a, y0, b - a, y1 - y0); }
    const b = p.boucle; if (b.active) { x.fillStyle = 'rgba(10,11,14,.42)'; const a = this.x(b.debut), f = this.x(b.fin); if (a > 0) x.fillRect(0, REGLE, a, h); if (f < l) x.fillRect(f, REGLE, l - f, h); }
    x.restore();
    x.fillStyle = '#17181D'; x.fillRect(0, 0, l, REGLE); x.fillStyle = '#121318'; x.fillRect(0, 0, l, BANDE);
    if (b.active) { const a = this.x(b.debut), f = this.x(b.fin); x.fillStyle = '#F5F5F7'; boiteRonde(x, a, 2, f - a, BANDE - 4, 4); x.fill(); x.fillStyle = '#17181D'; for (const X of [a + 4, f - 6]) x.fillRect(X, 4.500, 2, BANDE - 9); if (f - a > 90) { x.font = `650 9.500px ${police}`; x.textBaseline = 'middle'; x.textAlign = 'center'; x.fillText(tr('Boucle'), (a + f) / 2, BANDE / 2 + .5); x.textAlign = 'left'; } }
    dessinerRegle(x, { gauche: 0, haut: BANDE, hauteur: REGLE - BANDE, l, px: this.px, sx: this.vue.sx }); x.fillStyle = 'rgba(255,255,255,.14)'; x.fillRect(0, REGLE - 1, l, 1);
    $('#accueil').hidden = p.clips.length > 0 || !!this.survol;
  }
  suivre(tick, actif) {
    const X = this.x(tick), v = this.vue; this.tete.hidden = X < 0 || X > v.l; this.tete.classList.toggle('pale', !actif); if (!this.tete.hidden) this.tete.style.transform = `translateX(${X}px)`;
    if (actif && this.moteur.enLecture && !this.geste && (X > v.l - 8 || X < 0)) v.zone.scrollLeft = Math.max(0, tick * this.px - 40);
  }
}
