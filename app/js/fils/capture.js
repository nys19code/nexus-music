// Fil audio du micro : rend ce qu'il entend, avec le numéro exact du premier échantillon.
registerProcessor('capture', class extends AudioWorkletProcessor {
  constructor() { super(); this.neuf(); this.port.onmessage = () => { this.fini = true; }; }
  neuf() { this.g = new Float32Array(1024); this.d = null; this.i = 0; }
  process([entree]) {
    if (this.fini) return false; const g = entree[0], d = entree[1]; if (!this.i) this.debut = currentFrame;
    if (g) this.g.set(g, this.i); if (d) { this.d ??= this.g.slice(); this.d.set(d, this.i); } this.i += 128;
    if (this.i >= 1024) { const l = [this.g.buffer]; if (this.d) l.push(this.d.buffer); this.port.postMessage({ n: this.debut, g: this.g, d: this.d }, l); this.neuf(); } return true;
  }
});
