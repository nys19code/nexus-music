// Moteur audio : programme les notes un peu en avance sur l'horloge du son, pour un rythme exact même si l'écran est occupé.
import { etat, echantillons, motifParId, motifActif, longueur, finMorceau, PAS, TEMPS, MESURE, RACINE } from './modele.js';
import { sonParId, tamponDe, sonTenu } from './sons.js';

const AVANCE = .14;
const gainDe = (v) => v * v * 1.25; // course de volume plus naturelle à l'oreille

export class Moteur {
  constructor(ctx) {
    this.voix = new Set(); this.ancres = []; this.enLecture = false; this.metronome = false;
    this.position = { motif: 0, morceau: 0 }; this.quandFini = null; this.installer(ctx);
  }
  /** Construit le chemin du son : canaux → volume général → limiteur → sortie. */
  installer(ctx) {
    this.ctx = ctx; this.canaux = new Map();
    this.maitre = ctx.createGain(); this.limiteur = ctx.createDynamicsCompressor(); this.sortie = ctx.createGain(); this.mesure = ctx.createAnalyser();
    Object.entries({ threshold: -4, knee: 3, ratio: 20, attack: .002, release: .12 }).forEach(([c, v]) => { this.limiteur[c].value = v; });
    this.sortie.gain.value = .78; this.mesure.fftSize = 1024; this.pics = new Float32Array(1024);
    this.maitre.connect(this.limiteur).connect(this.sortie).connect(this.mesure).connect(ctx.destination);
    this.synchroniser();
  }

  /** Passe à un autre contexte audio (nouveau débit) sans perdre la lecture en cours. */
  async changerContexte(ctx) {
    const lit = this.enLecture, avant = this.ctx; if (lit) this.arreter(); this.toutCouper(); this.voix.clear(); this.installer(ctx); await avant.close(); if (lit) this.lire();
  }

  /** Applique volumes, positions, muets et solos des canaux. */
  synchroniser() {
    const p = etat.projet, t = this.ctx.currentTime, solo = p.canaux.some((c) => c.solo);
    this.maitre.gain.setTargetAtTime(gainDe(p.maitre), t, .012);
    for (const c of p.canaux) {
      let n = this.canaux.get(c.id); const g = c.muet || (solo && !c.solo) ? 0 : gainDe(c.volume);
      if (!n) { n = { gain: this.ctx.createGain(), pan: this.ctx.createStereoPanner() }; n.gain.connect(n.pan).connect(this.maitre); this.canaux.set(c.id, n); n.gain.gain.value = g; n.pan.pan.value = c.pan; }
      else { n.gain.gain.setTargetAtTime(g, t, .012); n.pan.pan.setTargetAtTime(c.pan, t, .012); }
    }
    for (const [id, n] of this.canaux) if (!p.canaux.some((c) => c.id === id)) { n.pan.disconnect(); this.canaux.delete(id); }
  }

  /** Calcule d'avance les sons du projet, pour ne pas ralentir la lecture. */
  *prechauffe() {
    for (const c of etat.projet.canaux) {
      const s = sonParId(c.son); if (!s || s.sorte === 'tenu') continue;
      const touches = new Set([RACINE]); for (const m of etat.projet.motifs) for (const n of m.notes[c.id] ?? []) touches.add(n.k);
      for (const k of s.sorte === 'coup' ? [RACINE] : touches) { tamponDe(this.ctx, s, k + s.octave * 12); yield; }
    }
  }

  /** Fait sonner une note. `piste` sert à couper les notes d'une piste rendue muette. */
  note(canal, k, v, t, duree, piste = null) {
    const n = canal.libre ? { gain: this.maitre } : this.canaux.get(canal.id); if (!n) return null;
    const ctx = this.ctx, porte = ctx.createGain(), s = sonParId(canal.son); let sources, fin;
    t = Math.max(t, ctx.currentTime); porte.connect(n.gain);
    if (s?.sorte === 'tenu') ({ sources, fin } = sonTenu(ctx, porte, s.id, k + s.octave * 12, v, t, duree));
    else {
      const src = ctx.createBufferSource(), g = ctx.createGain(), coup = !s || s.sorte === 'coup';
      src.buffer = s ? tamponDe(ctx, s, k + s.octave * 12) : echantillons.get(canal.son)?.tampon ?? null;
      if (!src.buffer) { porte.disconnect(); return null; }
      if (coup) src.playbackRate.value = 2 ** ((k - RACINE) / 12);
      g.gain.value = v ** 1.4; fin = t + src.buffer.duration / src.playbackRate.value;
      if (coup) src.connect(g);
      else { // une frappe douce est aussi plus feutrée, et la note s'éteint quand on la relâche
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = .5; f.frequency.value = Math.min(18000, 900 + 17000 * v ** 1.6 + 1000); src.connect(f).connect(g);
        g.gain.setValueAtTime(v ** 1.4, t + duree); g.gain.setTargetAtTime(0, t + duree, .07); fin = Math.min(fin, t + duree + .5);
      }
      g.connect(porte); src.start(t); src.stop(fin + .01); sources = [src];
    }
    // La même touche rejouée coupe la précédente, comme sur un vrai instrument.
    if (s?.sorte !== 'tenu') for (const x of this.voix) if (x.canal === canal.id && x.k === k && x.fin > t && x.debut < t) this.couper(x, t, .006);
    const voix = { canal: canal.id, k, piste, sources, porte, debut: t, fin };
    this.voix.add(voix); sources.at(-1).onended = () => { this.voix.delete(voix); porte.disconnect(); };
    return voix;
  }
  couper(voix, t = this.ctx.currentTime, douceur = .02) {
    if (!voix) return; t = Math.max(t, this.ctx.currentTime);
    voix.porte.gain.setTargetAtTime(0, t, douceur); voix.fin = t;
    for (const s of voix.sources) try { s.stop(t + douceur * 7); } catch { /* déjà arrêtée */ }
  }
  toutCouper(filtre = () => true) { for (const v of [...this.voix]) if (filtre(v)) this.couper(v); }

  /** Écoute rapide d'un son, hors lecture. */
  apercu(canal, k = RACINE, v = .8, duree = .35) { this.reveiller(); return this.note(canal, k, v, this.ctx.currentTime + .004, duree); }
  reveiller() { if (this.ctx.state === 'suspended') this.ctx.resume(); }

  /* ---------- lecture ---------- */
  get vitesse() { return etat.projet.tempo * TEMPS / 60; } // ticks par seconde
  bornes() {
    if (etat.mode === 'motif') return { debut: 0, fin: longueur(motifActif()), boucle: true };
    const b = etat.projet.boucle; return b.active ? { debut: b.debut, fin: b.fin, boucle: true } : { debut: 0, fin: finMorceau(), boucle: false };
  }
  tick() { // où en est la lecture, pour l'affichage
    if (!this.enLecture) return this.position[etat.mode];
    const t = this.ctx.currentTime - (this.ctx.outputLatency || 0); let a = this.ancres[0];
    for (const x of this.ancres) if (x.temps <= t) a = x;
    return Math.max(a.tick, a.tick + (t - a.temps) * a.vitesse);
  }
  lire() {
    if (this.enLecture) return;
    this.reveiller();
    const b = this.bornes(); let p = this.position[etat.mode];
    if (p >= b.fin || (b.boucle && p < b.debut)) p = b.debut;
    this.depart = p; this.enLecture = true; this.tete = p; this.finPrevue = null;
    this.ancres = [{ temps: this.ctx.currentTime + .06, tick: p, vitesse: this.vitesse }];
    this.programmer(p, p, true); this.planifier();
    this.horloge = setInterval(() => this.planifier(), 25);
  }
  arreter(retour) {
    if (this.enLecture) { this.position[etat.mode] = retour ?? this.tick(); clearInterval(this.horloge); this.enLecture = false; this.toutCouper(); }
    else if (retour != null) this.position[etat.mode] = retour;
  }
  placer(tick) { const l = this.enLecture; if (l) this.arreter(); this.position[etat.mode] = Math.max(0, tick); if (l) this.lire(); }
  changerTempo() { // garde la position exacte au moment où le tempo change
    if (!this.enLecture) return;
    const a = this.ancres.at(-1), t = this.ctx.currentTime + AVANCE; if (a.vitesse === this.vitesse) return;
    const u = Math.max(t, a.temps, a.temps + (this.tete - a.tick) / a.vitesse); this.ancres.push({ temps: u, tick: a.tick + (u - a.temps) * a.vitesse, vitesse: this.vitesse });
  }

  planifier() {
    const horizon = this.ctx.currentTime + AVANCE;
    if (this.finPrevue != null) { if (this.ctx.currentTime >= this.finPrevue) { this.arreter(0); this.quandFini?.(); } return; }
    for (let garde = 0; garde < 64; garde++) {
      const a = this.ancres.at(-1), b = this.bornes(), vise = a.tick + (horizon - a.temps) * a.vitesse, cible = Math.min(vise, b.fin);
      if (cible > this.tete) { this.programmer(this.tete, cible); this.tete = cible; }
      if (vise < b.fin) break;
      const temps = a.temps + (Math.max(b.fin, this.tete) - a.tick) / a.vitesse;
      if (!b.boucle) { this.finPrevue = temps; break; }
      this.ancres.push({ temps, tick: b.debut, vitesse: this.vitesse }); this.tete = b.debut;
    }
    if (this.ancres.length > 12) this.ancres.splice(0, this.ancres.length - 12);
  }

  /** Programme ce qui commence entre deux ticks ; avec `reprise`, relance aussi les longues notes déjà entamées. */
  programmer(de, a, reprise = false) {
    const p = etat.projet, anc = this.ancres.at(-1), quandTick = (x) => anc.temps + (x - anc.tick) / anc.vitesse, s = p.swing * PAS / 2;
    const balance = (t) => { const q = ((t % (2 * PAS)) + 2 * PAS) % (2 * PAS); return s * (q < PAS ? q / PAS : 2 - q / PAS); }; // retarde un pas sur deux
    const jouer = (canal, n, pos, d, piste) => {
      const x = pos + balance(n.t), fin = pos + d + balance(n.t + d);
      this.note(canal, n.k, n.v, quandTick(x), Math.max(.03, (fin - x) / anc.vitesse), piste);
    };
    const parcourir = (m, base, debut, fin, piste) => { // une répétition du motif, visible entre debut et fin
      for (const canal of p.canaux) for (const n of m.notes[canal.id] ?? []) {
        if (n.t >= longueur(m)) continue;
        const pos = base + n.t; if (pos < debut || pos >= fin) continue;
        const d = Math.min(n.d, fin - pos);
        if (reprise) { if (pos < de && pos + d > de && sonParId(canal.son)?.sorte === 'tenu') this.note(canal, n.k, n.v, quandTick(de), (pos + d - de) / anc.vitesse, piste); }
        else if (pos >= de && pos < a) jouer(canal, n, pos, d, piste);
      }
    };
    if (etat.mode === 'motif') parcourir(motifActif(), 0, 0, Infinity, null);
    else {
      const solo = p.pistes.some((x) => x.solo), audibles = new Set(p.pistes.filter((x) => !x.muet && (!solo || x.solo)).map((x) => x.id));
      for (const c of p.clips) {
        if (!audibles.has(c.piste) || c.t > a || c.t + c.d <= de) continue;
        const m = motifParId(c.motif), l = longueur(m);
        for (let base = c.t - c.o + Math.floor(Math.max(0, de - c.t + c.o) / l) * l; base < Math.min(a + 1, c.t + c.d); base += l) parcourir(m, base, c.t, c.t + c.d, c.piste);
      }
    }
    if (this.metronome && !reprise) for (let t = Math.ceil(de / TEMPS) * TEMPS; t < a; t += TEMPS) this.clic(quandTick(t), t % MESURE === 0);
  }
  clic(t, fort) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.frequency.value = fort ? 1760 : 1175;
    g.gain.setValueAtTime(fort ? .3 : .18, t); g.gain.setTargetAtTime(0, t + .01, .014); o.connect(g).connect(this.sortie); o.start(t); o.stop(t + .12);
  }
  /** Une piste vient d'être coupée ou isolée : ses notes en cours s'arrêtent tout de suite. */
  pistesChangees() {
    const p = etat.projet, solo = p.pistes.some((x) => x.solo), muettes = new Set(p.pistes.filter((x) => x.muet || (solo && !x.solo)).map((x) => x.id));
    this.toutCouper((v) => v.piste && muettes.has(v.piste));
  }
  niveau() { this.mesure.getFloatTimeDomainData(this.pics); let m = 0; for (const x of this.pics) if (Math.abs(x) > m) m = Math.abs(x); return m; }
}
