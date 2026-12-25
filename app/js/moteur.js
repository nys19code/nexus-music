// Moteur audio : programme les notes un peu en avance sur l'horloge du son, pour un rythme exact même si l'écran est occupé.
import { etat, echantillons, motifParId, motifActif, longueur, finMorceau, vitesse, reglage, PAS, TEMPS, MESURE, RACINE } from './modele.js';
import { sonParId, tamponDe, sonTenu } from './sons.js';
import { jouerZones } from './echantillonneur.js';
import { estSynthe, jouerSynthe, valeurs } from './synthe.js';
import { actives, canalA, jouee, maitreA, pisteA, RIEN } from './automation.js';

const AVANCE = .14;
export const gainDe = (v) => v * v * 1.25; // course de volume plus naturelle à l'oreille
const salles = new WeakMap();
/** L'écho d'une salle, calculé une fois par contexte audio : un bruit qui s'éteint, de plus en plus sourd. */
function salle(ctx) {
  let b = salles.get(ctx); if (b) return b; const sr = ctx.sampleRate, n = Math.ceil(2.6 * sr); b = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: sr });
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let g = 1777 + c * 991, y = 0; for (let i = 0; i < n; i++) { const t = i / sr; g = (Math.imul(g, 1664525) + 1013904223) | 0; y += (g / 2147483648 - y) * (.12 + .75 * Math.exp(-t * 2.6)); d[i] = y * Math.exp(-t * 2.7) * Math.min(1, t / .012); } }
  salles.set(ctx, b); return b;
}

/** Saturation : une courbe douce, poussée plus ou moins fort. */
const ARRONDI = Float32Array.from({ length: 2049 }, (_, i) => Math.tanh((i / 1024 - 1) * 3));
function saturation(ctx) { const avant = ctx.createGain(), s = ctx.createWaveShaper(), apres = ctx.createGain(); s.curve = ARRONDI; s.oversample = '2x'; avant.connect(s).connect(apres); return { avant, apres }; }
/** Chorus : deux copies qui traînent un peu, l'une à gauche, l'autre à droite. */
function chorus(ctx) {
  const avant = ctx.createGain(), apres = ctx.createGain(), dose = ctx.createGain(), lent = ctx.createOscillator(); dose.gain.value = 0; lent.frequency.value = .55; avant.connect(apres);
  for (const [cote, retard, sens] of [[-.9, .013, .0032], [.9, .019, -.0032]]) { const d = ctx.createDelay(.05), m = ctx.createGain(), p = ctx.createStereoPanner(); d.delayTime.value = retard; m.gain.value = sens; p.pan.value = cote; lent.connect(m).connect(d.delayTime); avant.connect(d).connect(p).connect(dose); }
  dose.connect(apres); lent.start(); return { avant, apres, dose, lent };
}

export class Moteur {
  constructor(ctx) {
    this.voix = new Set(); this.ancres = []; this.enLecture = false; this.metronome = false;
    this.auto = RIEN; this.cleAuto = ''; this.derniers = new Map(); this.bases = new Map(); // automations en cours, et leur dernière valeur donnée
    this.position = { motif: 0, morceau: 0 }; this.quandFini = null; this.quandHorloge = null; this.effetsDe = () => []; this.mesurer = false; this.installer(ctx);
  }
  /** Construit le chemin du son : canaux et clips audio → piste et ses effets → volume général → limiteur → sortie. Hors de la playlist, les canaux vont droit au volume général. */
  installer(ctx) {
    this.ctx = ctx; this.canaux = new Map(); this.pistes = new Map(); this.compensation = 0; this.essai = null;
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
    const p = etat.projet, t = this.ctx.currentTime, solo = p.canaux.some((c) => c.solo), A = this.auto = this.enLecture && this.mode === 'morceau' ? actives() : RIEN, ici = A === RIEN ? 0 : this.tick();
    this.maitre.gain.setTargetAtTime(gainDe(maitreA(A, p, ici)), t, .012);
    for (const c of p.canaux) {
      let n = this.canaux.get(c.id); if (!n) this.canaux.set(c.id, n = { voies: new Map(), sonde: null }); n.coupe = c.muet || (solo && !c.solo); n.c = c; this.reglerCanal(n, canalA(A, c, ici), t, .012);
    }
    for (const [id, n] of this.canaux) if (!p.canaux.some((c) => c.id === id)) { for (const v of n.voies.values()) { v.pan.disconnect(); v.choeur?.lent.stop(); } this.canaux.delete(id); }
    for (const x of p.pistes) { const n = this.pistes.get(x.id); if (n) this.reglerPiste(n, pisteA(A, x, ici), t, .012); }
    for (const [id, n] of this.pistes) if (!p.pistes.some((x) => x.id === id)) { n.retard.disconnect(); this.pistes.delete(id); for (const c of this.canaux.values()) { c.voies.get(id)?.choeur?.lent.stop(); c.voies.delete(id); } }
    this.accorder();
  }
  reglerCanal(n, c, t, tau) { for (const v of n.voies.values()) { this.habiller(v, c, t); v.gain.gain.setTargetAtTime(n.coupe ? 0 : gainDe(c.volume), t, tau); v.pan.pan.setTargetAtTime(c.pan, t, tau); } }
  reglerPiste(n, x, t, tau) { n.audio.gain.setTargetAtTime(etat.projet.canaux.some((c) => c.solo) ? 0 : gainDe(x.volume), t, tau); n.pan.pan.setTargetAtTime(x.pan, t, tau); }
  /** Un bouton de synthé a tourné : les notes qui sonnent suivent tout de suite. */
  accorder() { const vus = new Map(); for (const x of this.voix) if (x.regler && x.canal !== 'libre') { const c = this.canaux.get(x.canal)?.c; if (!c || c.son !== x.son) continue; if (!vus.has(c)) vus.set(c, valeurs(canalA(this.auto, c, this.tick()))); x.regler(vus.get(c)); } }
  /** Un canal a un départ par piste où il joue, pour que chaque piste garde ses propres effets. */
  voie(id, piste, canal = null) {
    const n = this.canaux.get(id); if (!n) return null; let v = n.voies.get(piste ?? '');
    if (!v) { const c = canal && canal !== n.c ? canal : canalA(this.auto, n.c, this.enLecture ? this.tick() : 0); v = { entree: this.ctx.createGain(), gain: this.ctx.createGain(), pan: this.ctx.createStereoPanner(), sortie: piste ? this.piste(piste).entree : this.maitre, filtres: '' }; v.gain.gain.value = n.coupe ? 0 : gainDe(c.volume); v.pan.pan.value = c.pan; v.entree.connect(v.gain).connect(v.pan).connect(v.sortie); this.habiller(v, c); if (n.sonde) v.pan.connect(n.sonde); if (n.ecran) v.gain.connect(n.ecran); n.voies.set(piste ?? '', v); }
    return v;
  }
  /** L'écoute d'un son qui n'est pas dans le projet, avec ses effets à lui. */
  voieLibre(canal) { let v = this.essai; if (!v) { v = this.essai = { entree: this.ctx.createGain(), gain: this.ctx.createGain(), pan: this.ctx.createStereoPanner(), sortie: this.maitre, filtres: '' }; v.entree.connect(v.gain).connect(v.pan).connect(v.sortie); } this.habiller(v, canal); return v; }
  /** De quoi dessiner l'onde d'un canal pendant qu'il joue. */
  ecran(id) { const n = this.canaux.get(id); if (!n) return null; if (!n.ecran) { n.ecran = this.ctx.createAnalyser(); n.ecran.fftSize = 2048; for (const v of n.voies.values()) v.gain.connect(n.ecran); } return n.ecran; }
  /** Brillance, réverbération et écho d'un instrument, saturation et chorus d'un synthé. Rien n'est ajouté tant que ses réglages sont à zéro. */
  habiller(v, c, t = this.ctx.currentTime) {
    const ctx = this.ctx, fixes = this.auto.canaux.get(c.id)?.fixes, sert = (n, x) => !!x || !!fixes?.has(n), b = reglage(c, 'brillance'), rev = reglage(c, 'reverb'), echo = reglage(c, 'echo'), sat = reglage(c, 'sature'), cho = reglage(c, 'choeur');
    const sourd = sert('brillance', b < 0), clair = sert('brillance', b > 0), chaud = sert('sature', sat), large = sert('choeur', cho), chaine = [sourd, clair, chaud, large].join();
    if (chaine !== v.filtres) { // on ne rebranche que ce qui sert
      v.entree.disconnect(); v.sourd?.disconnect(); v.clair?.disconnect(); v.sat?.apres.disconnect(); v.choeur?.apres.disconnect(); v.sourd = v.clair = null; let x = v.entree; const filtre = (type, f) => { const y = ctx.createBiquadFilter(); y.type = type; y.Q.value = .6; y.frequency.value = f; x.connect(y); return x = y; };
      if (chaud) { v.sat ??= saturation(ctx); x.connect(v.sat.avant); x = v.sat.apres; } if (sourd) v.sourd = filtre('lowpass', 18000); if (clair) v.clair = filtre('highshelf', 2600);
      if (large) { v.choeur ??= chorus(ctx); x.connect(v.choeur.avant); x = v.choeur.apres; } x.connect(v.gain); v.filtres = chaine;
    }
    if (chaud) { const pousse = .34 + sat * sat * 5.5; v.sat.avant.gain.setTargetAtTime(pousse, t, .02); v.sat.apres.gain.setTargetAtTime(.3 / Math.tanh(.9 * pousse), t, .02); } if (large) v.choeur.dose.gain.setTargetAtTime(cho * .85, t, .02);
    v.sourd?.frequency.setTargetAtTime(18000 * 2 ** (Math.min(0, b) * 6), t, .02); v.clair?.gain.setTargetAtTime(Math.max(0, b) * 15, t, .02);
    if (sert('reverb', rev) && !v.rev) { const k = ctx.createConvolver(), g = ctx.createGain(); k.buffer = salle(ctx); g.gain.value = 0; v.pan.connect(k).connect(g).connect(v.sortie); v.rev = g; } v.rev?.gain.setTargetAtTime(rev ** 1.4 * 1.1, t, .03);
    if (sert('echo', echo) && !v.echo) { const d = ctx.createDelay(2), r = ctx.createGain(), f = ctx.createBiquadFilter(), g = ctx.createGain(); r.gain.value = .42; f.type = 'lowpass'; f.frequency.value = 3800; g.gain.value = 0; v.pan.connect(d); d.connect(f).connect(r).connect(d); d.connect(g).connect(v.sortie); v.echo = { d, g }; }
    if (v.echo) { v.echo.d.delayTime.setTargetAtTime(Math.min(1.9, 72 * 60 / (etat.projet.tempo * TEMPS)), t, .05); v.echo.g.gain.setTargetAtTime(echo * .7, t, .03); }
  }
  piste(id) {
    let n = this.pistes.get(id); if (n) return n; const x = etat.projet.pistes.find((y) => y.id === id), c = this.ctx;
    n = { entree: c.createGain(), audio: c.createGain(), pan: c.createStereoPanner(), retard: c.createDelay(this.attenteMax), sonde: null, chaine: [] }; n.audio.gain.value = etat.projet.canaux.some((y) => y.solo) ? 0 : gainDe(x?.volume ?? .8); n.pan.pan.value = x?.pan ?? 0; n.audio.connect(n.pan).connect(n.entree); n.retard.connect(this.maitre); if (this.mesurer) this.sonder(n, n.pan);
    this.pistes.set(id, n); this.brancherPistes(); return n;
  }
  /** Relie chaque piste à ses effets. Un effet met du temps à répondre : les autres pistes attendent autant, pour rester ensemble. */
  brancherPistes() {
    for (const x of etat.projet.pistes) if (x.effets.length && !this.pistes.has(x.id)) return void this.piste(x.id);
    let pire = 0; for (const [id, n] of this.pistes) { n.effets = this.effetsDe(id, this.ctx); n.latence = n.effets.reduce((a, e) => a + e.latence, 0); pire = Math.max(pire, n.latence); }
    this.compensation = pire;
    for (const n of this.pistes.values()) {
      const chaine = n.effets.map((e) => e.noeud); this.derniers.clear(); if (!n.pret || chaine.length !== n.chaine.length || chaine.some((e, i) => e !== n.chaine[i])) { n.entree.disconnect(); for (const e of n.chaine) e.disconnect(); let avant = n.entree; for (const e of chaine) { avant.connect(e); avant = e; } avant.connect(n.retard); n.chaine = chaine; n.pret = true; }
      n.retard.delayTime.value = pire - n.latence;
    }
  }
  /** Mesure le niveau de chaque canal et de chaque piste, seulement quand la table de mixage est ouverte. */
  sonder(n, ...sources) { if (!n.sonde) { n.sonde = this.ctx.createAnalyser(); n.sonde.fftSize = 512; n.vu = new Float32Array(512); } for (const s of sources) s.connect(n.sonde); }
  mesurerCanaux(oui) {
    this.mesurer = oui; for (const [t, l] of [[this.canaux, (n) => [...n.voies.values()].map((v) => v.pan)], [this.pistes, (n) => [n.pan]]]) for (const n of t.values()) if (oui) this.sonder(n, ...l(n)); else if (n.sonde) { for (const s of l(n)) try { s.disconnect(n.sonde); } catch { /* déjà détachée */ } n.sonde = null; }
  }
  niveauDe(id) { let n = this.canaux.get(id) ?? this.pistes.get(id), m = 0; if (this.mesurer && n && !n.sonde) this.mesurerCanaux(true); if (!n?.sonde) return 0; n.sonde.getFloatTimeDomainData(n.vu); for (const x of n.vu) if (Math.abs(x) > m) m = Math.abs(x); return m; }

  /** Calcule d'avance les sons du projet, pour ne pas ralentir la lecture. */
  *prechauffe() {
    for (const c of etat.projet.canaux) {
      const s = sonParId(c.son); if (!s || !['coup', 'corde'].includes(s.sorte)) continue;
      const touches = new Set([RACINE]), o = reglage(c, 'octave') * 12; for (const m of etat.projet.motifs) for (const n of m.notes[c.id] ?? []) touches.add(n.k);
      for (const k of s.sorte === 'coup' ? [RACINE] : touches) { tamponDe(this.ctx, s, k + s.octave * 12 + o); yield; }
    }
  }

  /** Fait sonner une note. `piste` sert à couper les notes d'une piste rendue muette. */
  note(canal, k, v, t, duree, piste = null) {
    const n = canal.libre ? this.voieLibre(canal) : this.voie(canal.id, piste, canal); if (!n) return null;
    const ctx = this.ctx, porte = ctx.createGain(), s = sonParId(canal.son), att = reglage(canal, 'attaque'), rel = reglage(canal, 'relache'), vib = reglage(canal, 'vibrato'), etire = 2 ** (rel * 3.4), h = k + reglage(canal, 'octave') * 12; let sources, fin, relache;
    t = Math.max(t, ctx.currentTime); if (att) { const e = ctx.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(1, t + att * att * 2.5); porte.connect(e).connect(n.entree); } else porte.connect(n.entree);
    let regler = null;
    if (s?.synthe) {
      const V = valeurs(canal), d = n.derniere?.son === canal.son ? n.derniere : null; if (!d || Math.abs(t - d.t) > .004) n.derniere = { son: canal.son, t, k: h, avant: d && t > d.t ? d.k : null }; // un accord entier glisse depuis la même note
      if (V.mono) for (const x of this.voix) if (x.canal === canal.id && x.piste === piste && x.debut < t - .004 && x.fin > t) this.couper(x, t, .006);
      ({ sources, fin, relache, regler } = { ...jouerSynthe(ctx, porte, s.id, V, h + s.octave * 12, v, t, duree, { de: n.derniere.avant == null ? null : n.derniere.avant + s.octave * 12, tempo: etat.projet.tempo }) });
    } else if (s?.sorte === 'tenu') ({ sources, fin, relache } = sonTenu(ctx, porte, s.id, h + s.octave * 12, v, t, duree, etire));
    else if (s?.sorte === 'zones') { const x = jouerZones(ctx, porte, s.def, h + s.octave * 12, v, t, duree, etire); if (!x) { porte.disconnect(); return null; } ({ sources, fin, relache } = x); }
    else {
      const src = ctx.createBufferSource(), g = ctx.createGain(), coup = !s || s.sorte === 'coup';
      src.buffer = s ? tamponDe(ctx, s, h + s.octave * 12) : echantillons.get(canal.son)?.tampon ?? null;
      if (!src.buffer) { porte.disconnect(); return null; }
      if (coup) src.playbackRate.value = 2 ** ((h - RACINE) / 12);
      g.gain.value = v ** 1.4; fin = t + src.buffer.duration / src.playbackRate.value;
      if (coup) { src.connect(g); if (rel < 0) { const tau = (fin - t) * 2 ** (rel * 5.5) / 2; g.gain.setValueAtTime(v ** 1.4, t); g.gain.setTargetAtTime(0, t + tau * .4, tau); } }
      else { // une frappe douce est aussi plus feutrée, et la note s'éteint quand on la relâche
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = .5; f.frequency.value = Math.min(18000, 900 + 17000 * v ** 1.6 + 1000); src.connect(f).connect(g);
        relache = .07 * etire; g.gain.setValueAtTime(v ** 1.4, t + duree); g.gain.setTargetAtTime(0, t + duree, relache); fin = Math.min(fin, t + duree + relache * 7);
      }
      g.connect(porte); src.start(t); src.stop(fin + .01); sources = [src];
    }
    if (vib) { const o = ctx.createOscillator(), x = ctx.createGain(); o.frequency.value = 5.4; x.gain.setValueAtTime(0, t); x.gain.setTargetAtTime(vib * 55, t + .08, .12); o.connect(x); for (const y of sources) if (y.detune) x.connect(y.detune); o.start(t); o.stop(fin + .05); sources.unshift(o); }
    // La même touche rejouée coupe la précédente, comme sur un vrai instrument.
    if (s?.sorte !== 'tenu') for (const x of this.voix) if (x.canal === canal.id && x.piste === piste && x.k === k && x.fin > t && x.debut < t) this.couper(x, t, .006);
    const voix = { canal: canal.id, son: canal.son, k, piste, sources, porte, debut: t, fin, relache }; if (regler) voix.regler = (V, quand) => { regler(V, true, quand); voix.relache = V.r / 3; };
    this.voix.add(voix); sources.at(-1).onended = () => { this.voix.delete(voix); porte.disconnect(); };
    return voix;
  }
  couper(voix, t = this.ctx.currentTime, douceur = .02) {
    if (!voix) return; t = Math.max(t, this.ctx.currentTime);
    voix.porte.gain.setTargetAtTime(0, t, douceur); voix.fin = t;
    for (const s of voix.sources) try { s.stop(t + douceur * 7); } catch { /* déjà arrêtée */ }
  }
  /** Fait sonner un clip audio à partir du tick `de`, à l'instant `t`. `limite` : instant où la boucle le coupe. */
  jouerClip(c, de, t, v, limite = Infinity, voisins = []) {
    const tampon = echantillons.get(c.audio)?.tampon; if (!tampon) return; const ctx = this.ctx, x0 = Math.max(0, (de - c.t) / v), s = Math.min(c.s, tampon.duration - c.o), reste = Math.min(s - x0, limite - t); if (reste <= .0005) return;
    const src = ctx.createBufferSource(), env = ctx.createGain(), porte = ctx.createGain(), n = this.piste(c.piste), colle = (a, b) => a.audio === b.audio && a.v === b.v && Math.abs(a.o + a.s - b.o) < 1e-4 && Math.abs(a.t + a.d - b.t) < 1e-3; t = Math.max(t, ctx.currentTime);
    // Un bord coupé en plein son claque : on l'adoucit sur 3 ms, sauf entre deux morceaux qui se suivent dans le même fichier.
    const fi = c.fi || (c.o > .0005 && !voisins.some((y) => y !== c && colle(y, c)) ? .003 : 0), fo = c.fo || (c.o + s < tampon.duration - .0005 && !voisins.some((y) => y !== c && colle(c, y)) ? .003 : 0), g = env.gain, niveau = (x) => c.v * Math.min(1, fi ? x / fi : 1, fo ? Math.max(0, s - x) / fo : 1);
    g.setValueAtTime(niveau(x0), t); for (const x of [fi, s - fo, s].sort((a, b) => a - b)) if (x > x0) g.linearRampToValueAtTime(niveau(x), t + x - x0); if (x0 > 0) { porte.gain.setValueAtTime(0, t); porte.gain.linearRampToValueAtTime(1, t + .003); }
    src.buffer = tampon; src.connect(env).connect(porte).connect(n.audio); src.start(t, c.o + x0, reste + .02); if (limite < t + s - x0) porte.gain.setTargetAtTime(0, limite, .002); src.stop(t + reste + (limite < Infinity ? .012 : 0));
    const voix = { canal: null, clip: c.id, sig: this.signature(c, v, limite < t + s - x0), piste: c.piste, sources: [src], porte, debut: t, fin: t + reste }; this.voix.add(voix); src.onended = () => { this.voix.delete(voix); porte.disconnect(); }; return voix;
  }
  signature(c, v, coupe) { return [c.id, c.audio, c.piste, c.t, c.o, c.s, c.v, c.fi, c.fo, v, coupe && etat.projet.boucle.fin].join(); }
  /** Les clips audio des pistes que l'on entend. */
  clipsAudio() { const p = etat.projet, solo = p.pistes.some((x) => x.solo), audibles = new Set(p.pistes.filter((x) => !x.muet && (!solo || x.solo)).map((x) => x.id)); return this.mode === 'morceau' ? p.clips.filter((c) => c.audio && audibles.has(c.piste)) : []; }
  /** Lance l'audio qui commence entre deux ticks ; avec `reprise`, celui qui est déjà entamé au tick `de`. */
  lancerAudio(de, a, reprise = false) {
    const anc = this.ancres.at(-1), v = anc.vitesse, quandTick = (x) => anc.temps + (x - anc.tick) / v, b = this.bornes(), limite = b.boucle ? quandTick(b.fin) : Infinity, l = this.clipsAudio();
    for (const c of l) if (reprise ? c.t < de && c.t + c.d > de : c.t >= de && c.t < a) this.jouerClip(c, reprise ? de : c.t, quandTick(reprise ? de : c.t), v, limite, l);
  }
  /** Un clip, le tempo ou une piste a changé pendant la lecture : seul l'audio concerné repart, au bon endroit. */
  reprendreAudio() {
    const anc = this.ancres.at(-1), v = anc.vitesse, t = Math.max(this.ctx.currentTime, anc.temps + (this.tete - anc.tick) / v), b = this.bornes(), fin = b.boucle ? anc.temps + (b.fin - anc.tick) / v : Infinity, l = this.clipsAudio(), voulus = new Map(l.filter((c) => c.t < this.tete && c.t + c.d > this.tete).map((c) => [this.signature(c, v, c.t + c.d > b.fin && b.boucle), c]));
    for (const x of this.voix) if (x.clip && x.fin > t) { if (voulus.has(x.sig)) voulus.delete(x.sig); else this.couper(x, t, .004); }
    for (const c of voulus.values()) this.jouerClip(c, this.tete, t, v, fin, l);
  }
  /** Lâche une touche tenue : la note s'éteint comme l'instrument le fait. Un coup de batterie va jusqu'au bout. */
  relacher(voix) { if (voix?.relache) this.couper(voix, undefined, Math.max(.008, voix.relache)); }
  toutCouper(filtre = () => true) { for (const v of [...this.voix]) if (filtre(v)) this.couper(v); }

  /** Écoute rapide d'un son, hors lecture. */
  apercu(canal, k = RACINE, v = .8, duree = .35) { this.reveiller(); return this.note(canal, k, v, this.ctx.currentTime + .004, duree); }
  reveiller() { if (this.ctx.state === 'suspended') this.ctx.resume(); }

  /* ---------- lecture ---------- */
  /** Ce que l'on joue, « motif » ou « morceau », et l'attente la plus longue entre deux pistes, en secondes : l'export a les siennes. */
  get mode() { return etat.mode; }
  get attenteMax() { return 3; }
  get vitesse() { return vitesse(); }
  bornes() {
    if (this.enregistre) return { debut: 0, fin: Infinity, boucle: false }; // une prise peut dépasser la fin du morceau
    if (this.mode === 'motif') return { debut: 0, fin: longueur(motifActif()), boucle: true };
    const b = etat.projet.boucle; return b.active ? { debut: b.debut, fin: b.fin, boucle: true } : { debut: 0, fin: finMorceau(), boucle: false };
  }
  tick() { // où en est la lecture, pour l'affichage
    if (!this.enLecture) return this.position[this.mode];
    const t = this.ctx.currentTime - this.retard; let a = this.ancres[0];
    for (const x of this.ancres) if (x.temps <= t) a = x;
    return Math.max(a.tick, a.tick + (t - a.temps) * a.vitesse);
  }
  /** Instant où un tick de la lecture en cours passe, dans le temps du contexte audio. */
  instant(tick) { const a = this.ancres.at(-1); return a.temps + (tick - a.tick) / a.vitesse; }
  /** Retard entre l'instant programmé d'un son et le moment où on l'entend. */
  get retard() { return (this.ctx.outputLatency || 0) + (this.mode === 'morceau' ? this.compensation : 0); }
  /** `attente` : secondes de silence avant de partir. */
  lire({ attente = 0 } = {}) {
    if (this.enLecture) return;
    this.reveiller();
    const b = this.bornes(); let p = this.position[this.mode];
    if (p >= b.fin || (b.boucle && p < b.debut)) p = b.debut;
    for (const n of this.canaux.values()) for (const v of n.voies.values()) v.derniere = null; // la première note ne glisse de nulle part
    this.depart = p; this.enLecture = true; this.tete = p; this.finPrevue = null;
    this.ancres = [{ temps: this.ctx.currentTime + .06 + attente, tick: p, vitesse: this.vitesse }]; this.audioChange = false;
    this.programmer(p, p, true); this.lancerAudio(p, p, true); this.planifier(); this.quandHorloge?.();
    this.horloge = setInterval(() => this.planifier(), 25);
  }
  arreter(retour) {
    if (this.enLecture) { this.position[this.mode] = retour ?? this.tick(); clearInterval(this.horloge); this.enLecture = false; this.toutCouper(); this.lacherAutos(); this.quandHorloge?.(); }
    else if (retour != null) this.position[this.mode] = retour;
  }
  placer(tick) { const l = this.enLecture; if (l) this.arreter(); this.position[this.mode] = Math.max(0, tick); if (l) this.lire(); }
  changerTempo() { // garde la position exacte au moment où le tempo change
    if (!this.enLecture) return;
    const a = this.ancres.at(-1), t = this.ctx.currentTime + AVANCE; if (a.vitesse === this.vitesse) return;
    const u = Math.max(t, a.temps, a.temps + (this.tete - a.tick) / a.vitesse); this.ancres.push({ temps: u, tick: a.tick + (u - a.temps) * a.vitesse, vitesse: this.vitesse }); this.audioChange = true; this.synchroniser(); this.quandHorloge?.();
  }

  planifier() {
    const horizon = this.ctx.currentTime + AVANCE;
    if (this.finPrevue != null) { if (this.ctx.currentTime >= this.finPrevue) { this.arreter(0); this.quandFini?.(); } return; }
    if (this.audioChange) { this.audioChange = false; this.reprendreAudio(); }
    for (let garde = 0; garde < 64; garde++) {
      const a = this.ancres.at(-1), b = this.bornes(), vise = a.tick + (horizon - a.temps) * a.vitesse, cible = Math.min(vise, b.fin);
      if (cible > this.tete) { this.programmer(this.tete, cible); this.tete = cible; }
      if (vise < b.fin) break;
      const temps = a.temps + (Math.max(b.fin, this.tete) - a.tick) / a.vitesse;
      if (!b.boucle) { this.finPrevue = temps; break; }
      this.ancres.push({ temps, tick: b.debut, vitesse: this.vitesse }); this.tete = b.debut; this.lancerAudio(b.debut, b.debut, true); this.quandHorloge?.();
    }
    if (this.ancres.length > 12) this.ancres.splice(0, this.ancres.length - 12);
  }

  /** Programme ce qui commence entre deux ticks ; avec `reprise`, relance aussi les longues notes déjà entamées. */
  programmer(de, a, reprise = false) {
    const p = etat.projet, anc = this.ancres.at(-1), quandTick = (x) => anc.temps + (x - anc.tick) / anc.vitesse, s = p.swing * PAS / 2, file = [], A = this.auto = this.mode === 'morceau' ? actives() : RIEN;
    const balance = (t) => { const q = ((t % (2 * PAS)) + 2 * PAS) % (2 * PAS); return s * (q < PAS ? q / PAS : 2 - q / PAS); }; // retarde un pas sur deux
    const jouer = (canal, n, pos, d, piste) => {
      const x = pos + balance(n.t), fin = pos + d + balance(n.t + d);
      file.push([canalA(A, canal, pos), n.k, n.v, quandTick(x), Math.max(.03, (fin - x) / anc.vitesse), piste]);
    };
    const parcourir = (m, base, debut, fin, piste) => { // une répétition du motif, visible entre debut et fin
      for (const canal of p.canaux) for (const n of m.notes[canal.id] ?? []) {
        if (n.t >= longueur(m)) continue;
        const pos = base + n.t; if (pos < debut || pos >= fin) continue;
        const d = Math.min(n.d, fin - pos);
        if (reprise) { if (pos < de && pos + d > de && (sonParId(canal.son)?.sorte === 'tenu' || sonParId(canal.son)?.tient)) this.note(canalA(A, canal, de), n.k, n.v, quandTick(de), (pos + d - de) / anc.vitesse, piste); }
        else if (pos >= de && pos < a) jouer(canal, n, pos, d, piste);
      }
    };
    if (this.mode === 'motif') parcourir(motifActif(), 0, 0, Infinity, null);
    else {
      const solo = p.pistes.some((x) => x.solo), audibles = new Set(p.pistes.filter((x) => !x.muet && (!solo || x.solo)).map((x) => x.id));
      if (!reprise) this.lancerAudio(de, a);
      for (const c of p.clips) {
        if (c.audio || c.auto) continue;
        if (!audibles.has(c.piste) || c.t > a || c.t + c.d <= de) continue;
        const m = motifParId(c.motif), l = longueur(m);
        for (let base = c.t - c.o + Math.floor(Math.max(0, de - c.t + c.o) / l) * l; base < Math.min(a + 1, c.t + c.d); base += l) parcourir(m, base, c.t, c.t + c.d, c.piste);
      }
    }
    for (const x of file.sort((x, y) => x[3] - y[3])) this.note(...x); // dans l'ordre du temps : une note glisse depuis celle d'avant
    this.automatiser(de, a, reprise);
    if (this.metronome && !reprise) for (let t = Math.ceil(de / TEMPS) * TEMPS; t < a; t += TEMPS) this.clic(quandTick(t) + (this.mode === 'morceau' ? this.compensation : 0), t % MESURE === 0);
  }
  /** Fait tourner les boutons automatisés entre deux ticks, par petits pas qui tombent toujours aux mêmes endroits : l'écoute et l'export donnent le même son. */
  automatiser(de, a, reprise) {
    const A = this.auto; if (A.cle !== this.cleAuto) { if (this.cleAuto) this.lacherAutos(); this.cleAuto = A.cle; this.auto = A; } if (A === RIEN) return;
    const anc = this.ancres.at(-1), grain = Math.max(1, Math.round(anc.vitesse * .01)), effets = new Map(), pas = (x) => this.tournerAutos(x, Math.max(this.ctx.currentTime, anc.temps + (x - anc.tick) / anc.vitesse), effets);
    if (A.effets.size) for (const n of this.pistes.values()) { let avant = 0; for (const e of n.effets ?? []) { if (A.effets.has(e.id)) effets.set(e.id, { e, avant, l: [] }); avant += e.latence; } } // le son met du temps à arriver à chaque effet : ses boutons attendent autant
    if (reprise) { this.derniers.clear(); pas(de); } else for (let x = Math.ceil(de / grain) * grain; x < a; x += grain) pas(x);
    for (const { e, l } of effets.values()) if (l.length) e.noeud.port.postMessage({ auto: l });
  }
  tournerAutos(x, t, effets) {
    const A = this.auto, p = etat.projet, bouge = (cle, v) => { if (this.derniers.has(cle) ? this.derniers.get(cle) === v : v === undefined) return false; this.derniers.set(cle, v); return true; }, un = (id, l) => l.reduce((r, [champ, clips]) => bouge(`${id}/${champ}`, jouee(clips, x)) || r, false), tau = .008;
    const g = A.cibles.get('maitre'); if (g && bouge('maitre', jouee(g, x))) this.maitre.gain.setTargetAtTime(gainDe(maitreA(A, p, x)), t + this.compensation, tau);
    for (const [id, l] of A.pistes) { const neuve = !this.pistes.has(id), n = this.piste(id); if (un(id, l) || neuve) this.reglerPiste(n, pisteA(A, p.pistes.find((y) => y.id === id), x), t, tau); }
    for (const [id, l] of A.canaux) {
      const n = this.canaux.get(id); if (!n || !un(id, l)) continue; const c = canalA(A, n.c, x); this.reglerCanal(n, c, t, tau);
      if (estSynthe(c)) { let V = null; for (const w of this.voix) if (w.regler && w.canal === id && w.son === c.son && w.debut <= t && w.fin > t) w.regler(V ??= valeurs(c), t); }
    }
    for (const [id, l] of A.effets) { const f = effets.get(id); for (const [param, clips] of l) { const main = clips[0].b ?? clips[0].pts[0].v; this.bases.set(`${id}:${param}`, main); if (!f) continue; const v = jouee(clips, x) ?? main; if (bouge(`${id}/${param}`, v)) f.l.push([t + f.avant, +param, v]); } }
  }
  /** Les boutons reviennent où la main les a mis, et ce qui était prévu pour eux est oublié. */
  lacherAutos() {
    if (!this.cleAuto) return; this.cleAuto = ''; this.derniers.clear(); const t = this.ctx.currentTime, oublier = (...l) => { for (const x of l) x?.cancelScheduledValues(t); }; oublier(this.maitre.gain);
    for (const n of this.canaux.values()) for (const v of n.voies.values()) oublier(v.gain.gain, v.pan.pan, v.sourd?.frequency, v.clair?.gain, v.sat?.avant.gain, v.sat?.apres.gain, v.choeur?.dose.gain, v.rev?.gain, v.echo?.g.gain, v.echo?.d.delayTime);
    for (const n of this.pistes.values()) { oublier(n.audio.gain, n.pan.pan); for (const e of n.effets ?? []) { const l = [...this.bases].filter(([c]) => c.startsWith(`${e.id}:`)).map(([c, v]) => [0, +c.split(':')[1], v]); if (l.length) e.noeud.port.postMessage({ oublier: true, auto: l }); } }
    this.bases.clear(); this.synchroniser();
  }
  /** Où en est un bouton automatisé, de 0 à 1 ; rien si la main le tient. */
  automation(cible) { const l = this.enLecture ? this.auto.cibles.get(cible) : null; return l ? jouee(l, this.tick()) : undefined; }
  clic(t, fort) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.frequency.value = fort ? 1760 : 1175;
    g.gain.setValueAtTime(fort ? .3 : .18, t); g.gain.setTargetAtTime(0, t + .01, .014); o.connect(g).connect(this.sortie); o.start(t); o.stop(t + .12);
  }
  /** Une piste vient d'être coupée ou isolée : ses notes en cours s'arrêtent tout de suite. */
  pistesChangees() {
    const p = etat.projet, solo = p.pistes.some((x) => x.solo), muettes = new Set(p.pistes.filter((x) => x.muet || (solo && !x.solo)).map((x) => x.id));
    this.toutCouper((v) => v.piste && muettes.has(v.piste)); this.audioChange = true;
  }
  niveau() { this.mesure.getFloatTimeDomainData(this.pics); let m = 0; for (const x of this.pics) if (Math.abs(x) > m) m = Math.abs(x); return m; }
}
