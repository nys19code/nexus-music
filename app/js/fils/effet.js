// Fil audio d'un plugin VST3 : envoie au plugin le son de la piste, ou les notes s'il est un instrument, par paquets, et rend sa réponse après un retard fixe.
const N = 512, T = 1 << 16;
registerProcessor('effet', class extends AudioWorkletProcessor {
  constructor({ processorOptions }) {
    super(); this.retard = processorOptions.retard; this.rendu = [new Float32Array(T), new Float32Array(T)]; this.n = 0; this.vide = 0; this.envoyes = []; this.autos = []; this.notes = processorOptions.instrument ? [] : null; this.tenues = new Set(); this.h = { temps: 0, noire: 0, tempo: 120, lecture: false }; this.ouvert = false; this.neuf();
    this.port.onmessage = ({ data }) => { if (data.son) { this.son = data.son; this.son.onmessage = (e) => this.recevoir(e.data); } if (data.horloge) this.h = data.horloge; if ('ouvert' in data) this.ouvert = data.ouvert; if (data.oublier) this.autos = []; if (data.notes) { this.notes.push(...data.notes); this.ranger(); } if (data.couper) this.couper(...data.couper); if (data.auto) { this.autos.push(...data.auto); this.vide = 0; } if (data.vider) { this.attendu = true; this.dire(); } };
  }
  ranger() { this.notes.sort((a, b) => a[0] - b[0] || a[1] - b[1]); this.vide = 0; } // au même instant, on lâche avant de jouer
  /** Lâche une note plus tôt que prévu ; pas encore partie, elle ne part pas. */
  couper(t, k, id) { const debut = this.notes.find((x) => x[4] === id && x[1]); this.notes = this.notes.filter((x) => x[4] !== id || (x[1] && x[0] < t)); if (!debut || debut[0] < t) this.notes.push([t, 0, k, 0, id]); this.ranger(); }
  neuf() { this.bloc = new ArrayBuffer(24 + N * 8); this.f = new Float32Array(this.bloc, 24); this.i = 0; this.fort = false; }
  /** Pendant un export, le calcul attend que le plugin ait rendu tout ce qu'on lui a donné. */
  dire() { if (this.attendu && !this.envoyes.length) { this.attendu = false; this.port.postMessage('vide'); } }
  recevoir(b) { // un paquet arrivé trop tard est perdu : le suivant reste à l'heure
    const x = new Float32Array(b), m = x.length / 2, base = this.envoyes.shift() + this.retard; if (base < this.n) this.enRetard = (this.enRetard ?? 0) + 1; if (this.notes && this.vide && x.some((y) => Math.abs(y) > 1e-5)) this.vide = 0; for (let i = 0; i < m; i++) { const p = base + i; if (p < this.n) continue; this.rendu[0][p % T] = x[i]; this.rendu[1][p % T] = x[m + i]; } this.dire();
  }
  /** Les notes à la place du son : [combien u32][0], puis [échantillon u32][joue u32][touche i32][force f32][numéro u32][0]. */
  blocNotes(t) {
    let n = 0; while (n < this.notes.length && this.notes[n][0] < t + N / sampleRate) n++; const b = new ArrayBuffer(32 + n * 24), v = new DataView(b, 24); new Uint8Array(b).set(new Uint8Array(this.bloc, 0, 24)); v.setUint32(0, n, true);
    this.notes.splice(0, n).forEach(([quand, joue, k, force, id], i) => { const o = 8 + i * 24; v.setUint32(o, this.ou(quand, t), true); v.setUint32(o + 4, joue, true); v.setInt32(o + 8, k, true); v.setFloat32(o + 12, force, true); v.setUint32(o + 16, id, true); if (joue) this.tenues.add(id); else this.tenues.delete(id); }); return b;
  }
  ou(quand, t) { return Math.max(0, Math.min(N - 1, Math.round((quand - t) * sampleRate))); }
  /** Ajoute au paquet les boutons automatisés qui tournent pendant sa durée : [numéro u32][échantillon u32][valeur f64]. */
  avecAutos(t, bloc) {
    let n = 0; while (n < this.autos.length && this.autos[n][0] < t + N / sampleRate) n++; if (!n) return bloc; const b = new ArrayBuffer(bloc.byteLength + n * 16), v = new DataView(b, bloc.byteLength); new Uint8Array(b).set(new Uint8Array(bloc));
    this.autos.splice(0, n).forEach(([quand, id, x], i) => { v.setUint32(i * 16, id, true); v.setUint32(i * 16 + 4, this.ou(quand, t), true); v.setFloat64(i * 16 + 8, x, true); }); return b;
  }
  process([entree], [sortie]) {
    const g = entree[0], d = entree[1] ?? g, l = sortie[0].length;
    for (let i = 0; i < l; i++) {
      if (g) { this.f[this.i] = g[i]; this.f[N + this.i] = d[i]; if (g[i] || d[i]) this.fort = true; }
      if (++this.i === N) {
        this.vide = this.fort || this.tenues.size || this.h.lecture || this.ouvert ? 0 : this.vide + N; // dix secondes de silence à l'arrêt : le plugin se repose
        if (this.son && this.vide < sampleRate * 10) { const v = new DataView(this.bloc), h = this.h, t = (currentFrame + i + 1 - N) / sampleRate; v.setFloat64(0, Math.max(0, h.lecture ? h.noire + (t - h.temps) * h.tempo / 60 : h.noire), true); v.setFloat64(8, h.tempo, true); v.setUint32(16, (h.lecture ? 1 : 0) | (this.notes ? 2 : 0), true); v.setUint32(20, N, true); this.envoyes.push(this.n + i + 1 - N); this.son.postMessage(this.avecAutos(t, this.notes ? this.blocNotes(t) : this.bloc)); }
        this.neuf();
      }
      const p = (this.n + i) % T; sortie[0][i] = this.rendu[0][p]; if (sortie[1]) sortie[1][i] = this.rendu[1][p]; this.rendu[0][p] = this.rendu[1][p] = 0;
    }
    this.n += l; return true;
  }
});
