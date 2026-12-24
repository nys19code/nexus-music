// Fil audio d'un effet VST3 : envoie le son de la piste au plugin par paquets, et rend sa réponse après un retard fixe.
const N = 512, T = 1 << 16;
registerProcessor('effet', class extends AudioWorkletProcessor {
  constructor({ processorOptions }) {
    super(); this.retard = processorOptions.retard; this.rendu = [new Float32Array(T), new Float32Array(T)]; this.n = 0; this.vide = 0; this.envoyes = []; this.autos = []; this.h = { temps: 0, noire: 0, tempo: 120, lecture: false }; this.ouvert = false; this.neuf();
    this.port.onmessage = ({ data }) => { if (data.son) { this.son = data.son; this.son.onmessage = (e) => this.recevoir(e.data); } if (data.horloge) this.h = data.horloge; if ('ouvert' in data) this.ouvert = data.ouvert; if (data.oublier) this.autos = []; if (data.auto) { this.autos.push(...data.auto); this.vide = 0; } if (data.vider) { this.attendu = true; this.dire(); } };
  }
  neuf() { this.bloc = new ArrayBuffer(24 + N * 8); this.f = new Float32Array(this.bloc, 24); this.i = 0; this.fort = false; }
  /** Pendant un export, le calcul attend que le plugin ait rendu tout ce qu'on lui a donné. */
  dire() { if (this.attendu && !this.envoyes.length) { this.attendu = false; this.port.postMessage('vide'); } }
  recevoir(b) { // un paquet arrivé trop tard est perdu : le suivant reste à l'heure
    const x = new Float32Array(b), m = x.length / 2, base = this.envoyes.shift() + this.retard; for (let i = 0; i < m; i++) { const p = base + i; if (p < this.n) continue; this.rendu[0][p % T] = x[i]; this.rendu[1][p % T] = x[m + i]; } this.dire();
  }
  /** Ajoute au paquet les boutons automatisés qui tournent pendant sa durée : [numéro u32][échantillon u32][valeur f64]. */
  avecAutos(t) {
    let n = 0; while (n < this.autos.length && this.autos[n][0] < t + N / sampleRate) n++; if (!n) return this.bloc; const b = new ArrayBuffer(this.bloc.byteLength + n * 16), v = new DataView(b, this.bloc.byteLength); new Uint8Array(b).set(new Uint8Array(this.bloc));
    this.autos.splice(0, n).forEach(([quand, id, x], i) => { v.setUint32(i * 16, id, true); v.setUint32(i * 16 + 4, Math.max(0, Math.min(N - 1, Math.round((quand - t) * sampleRate))), true); v.setFloat64(i * 16 + 8, x, true); }); return b;
  }
  process([entree], [sortie]) {
    const g = entree[0], d = entree[1] ?? g, l = sortie[0].length;
    for (let i = 0; i < l; i++) {
      if (g) { this.f[this.i] = g[i]; this.f[N + this.i] = d[i]; if (g[i] || d[i]) this.fort = true; }
      if (++this.i === N) {
        this.vide = this.fort || this.h.lecture || this.ouvert ? 0 : this.vide + N; // dix secondes de silence à l'arrêt : le plugin se repose
        if (this.son && this.vide < sampleRate * 10) { const v = new DataView(this.bloc), h = this.h, t = (currentFrame + i + 1 - N) / sampleRate; v.setFloat64(0, Math.max(0, h.lecture ? h.noire + (t - h.temps) * h.tempo / 60 : h.noire), true); v.setFloat64(8, h.tempo, true); v.setUint32(16, h.lecture ? 1 : 0, true); v.setUint32(20, N, true); this.envoyes.push(this.n + i + 1 - N); this.son.postMessage(this.avecAutos(t)); }
        this.neuf();
      }
      const p = (this.n + i) % T; sortie[0][i] = this.rendu[0][p]; if (sortie[1]) sortie[1][i] = this.rendu[1][p]; this.rendu[0][p] = this.rendu[1][p] = 0;
    }
    this.n += l; return true;
  }
});
