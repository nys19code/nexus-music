// Joue morceau.mjs avec Nexus Music (application cachée) et prépare ce que la vidéo montre :
//   musique.wav (le son), niveaux.json (la force de chaque son à chaque image, et le spectre), images/ (la vraie fenêtre).
//   npx electron --force-device-scale-factor=2 presentation/musique.cjs --son | --sons 1/3 | --images
// Dans l'ordre : --son, puis les trois parts de --sons et --images (elles peuvent tourner en même temps).
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), piloter = require('../outils/pilote.cjs'), ici = __dirname, quoi = process.argv.find((a) => /^--(son|sons|images)$/.test(a)), part = process.argv.find((a) => /^\d\/\d$/.test(a)), IPS = 60;
const lireWav = (f) => { const b = fs.readFileSync(f); let p = 12; while (b.toString('latin1', p, p + 4) !== 'data') p += 8 + b.readUInt32LE(p + 4); const n = b.readUInt32LE(p + 4) / 6, sr = b.readUInt32LE(24); return { sr, voies: [0, 1].map((c) => Float32Array.from({ length: n }, (_, i) => b.readIntLE(p + 8 + i * 6 + c * 3, 3) / 8388607)) }; };
/** Transformée de Fourier rapide, sur place. */
function fourier(re, im) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let l = 2; l <= n; l <<= 1) { const a = -2 * Math.PI / l, h = l >> 1; for (let i = 0; i < n; i += l) for (let k = 0; k < h; k++) { const c = Math.cos(a * k), s = Math.sin(a * k), x = re[i + k + h] * c - im[i + k + h] * s, y = re[i + k + h] * s + im[i + k + h] * c; re[i + k + h] = re[i + k] - x; im[i + k + h] = im[i + k] - y; re[i + k] += x; im[i + k] += y; } } }
piloter(async (p) => {
  const { js } = p, M = await import('./morceau.mjs'), donnees = JSON.stringify({ CANAUX: M.CANAUX, NOTES: M.NOTES, BLOCS: M.BLOCS, PISTES: M.PISTES, MONTEES: M.MONTEES, COURBES: M.COURBES, VOIX: M.VOIX, TEMPO: M.TEMPO, FIN: M.FIN });
  await js(`(async () => {
    const M = ${donnees}, { nouveauCanal, nouvellePiste, identifiant, nouveauClipAudio, vitesse, COULEURS } = await import('./js/modele.js'), { garderSon } = await import('./js/fichiers.js'), { wav24 } = await import('./js/wav.js'); window.wav24 = wav24;
    window.canaux = Object.fromEntries(Object.entries(M.CANAUX).map(([id, { son, nom, volume, pan = 0, reglages, couleur }]) => [id, nouveauCanal(son, { nom, volume, pan, couleur, ...(reglages ? { reglages } : {}) })]));
    const pistes = Array.from({ length: 24 }, (_, i) => ({ ...nouvellePiste(i + 1), ...(i < M.PISTES.length ? { nom: M.PISTES[i], couleur: M.BLOCS.find((b) => b.nom === M.PISTES[i]).couleur } : i === M.PISTES.length ? { nom: 'Montées' } : i <= M.PISTES.length + M.COURBES.length ? { nom: M.COURBES.at(M.PISTES.length - i)[1], couleur: '#9480D2' } : {}) })), clips = [], rangs = {};
    const motifs = M.BLOCS.map((b) => { const notes = {}; for (const x of M.NOTES) if (M.CANAUX[x.c].piste === b.nom && x.b >= b.a * 4 && x.b < b.z * 4) (notes[canaux[x.c].id] ??= []).push({ t: Math.round((x.b - b.a * 4) * 96), d: Math.max(4, Math.round(x.d * 96)), k: x.k, v: x.v });
      const m = { id: identifiant(), nom: b.nom + ' ' + (rangs[b.nom] = (rangs[b.nom] ?? 0) + 1), couleur: b.couleur, mesures: b.z - b.a, notes }; clips.push({ id: identifiant(), motif: m.id, piste: pistes[M.PISTES.indexOf(b.nom)].id, t: b.a * 384, d: m.mesures * 384, o: 0 }); return m; });
    essai.charger({ format: 2, nom: 'Mon morceau', tempo: M.TEMPO, swing: 0, maitre: .8, canaux: Object.values(canaux), motifs, pistes, clips, boucle: { active: false, debut: 0, fin: 1536 } });
    // la voix devient une vraie prise, posée sur sa piste, comme après un enregistrement
    for (const k in canaux) canaux[k] = essai.etat.projet.canaux.find((c) => c.id === canaux[k].id); // le projet chargé est une copie
    const sr = essai.moteur.ctx.sampleRate, seul = (ids) => { for (const [k, c] of Object.entries(canaux)) c.solo = ids.includes(k); }; window.seul = seul;
    seul(['voix']); const v = await essai.calculer({ debut: M.VOIX * 384, fin: (M.VOIX + 2) * 384 + 48, boucle: false }, sr), n = Math.round(9.2 * 60 / M.TEMPO * sr); seul([]); const prise = v.voies.map((x) => x.slice(0, n)); for (const x of prise) for (let i = 0; i < 4000; i++) x[n - 1 - i] *= i / 4000; const cleVoix = await garderSon(wav24(prise, sr), 'Prise 1');
    const projet = essai.etat.projet, quoi = projet.clips.findIndex((c) => c.piste === pistes[M.PISTES.indexOf('Voix')].id), piste = projet.pistes[M.PISTES.indexOf('Voix')]; projet.clips.splice(quoi, 1); piste.volume = .894; projet.clips.push(nouveauClipAudio(cleVoix, 'Prise 1', piste.id, M.VOIX * 384, n / sr, { couleur: '#CBAE58' }));
    // les montées : un souffle qui s'ouvre avant chaque temps fort
    for (const [a, z] of M.MONTEES) { const s = (z - a) * 60 / M.TEMPO, N = Math.round(s * sr), out = [new Float32Array(N), new Float32Array(N)]; let g = 5; const alea = () => { g = (Math.imul(g, 1664525) + 1013904223) | 0; return g / 2147483648; };
      for (const x of out) { let l1 = 0, b1 = 0; for (let i = 0; i < N; i++) { const k = i / N, f = 300 * 2 ** (k * 4.6), c = 2 * Math.sin(Math.PI * Math.min(f, sr / 7) / sr), e = alea(); const h = e - l1 - b1 * .7; b1 += c * h; l1 += c * b1; x[i] = b1 * k ** 2.2 * .2 * Math.min(1, (N - i) / 300); } }
      projet.clips.push(nouveauClipAudio(await garderSon(wav24(out, sr), 'Montée'), 'Montée', projet.pistes[M.PISTES.length].id, a * 96, s, { couleur: '#A79C8B' })); }
    // les boutons du synthé tournent tout seuls
    M.COURBES.forEach(([champ, nom, pts], i) => { const a = pts[0][0], z = pts.at(-1)[0]; projet.clips.push({ id: identifiant(), auto: 'canal:' + canaux.synthe.id + ':' + champ, nom, couleur: '#9480D2', piste: projet.pistes[M.PISTES.length + M.COURBES.length - i].id, t: a * 96, d: (z - a) * 96, o: 0, pts: pts.map(([t, v, c]) => ({ t: Math.round((t - a) * 96), v, ...(c ? { c } : {}) })) }); });
    essai.valider('tout', 'pistes', 'playlist', 'canaux', 'motifs'); window.toutMorceau = { debut: 0, fin: M.FIN * 96, boucle: false }; return 1; })()`);
  const rendre = async (duree, sr = 48000) => { const l = await js(`(async () => { const r = await essai.calculer(toutMorceau, ${sr}), n = Math.round(${duree} * ${sr}), v = r.voies.map((x) => { const y = new Float32Array(n); y.set(x.subarray(0, n)); return y; }); window.dernier = v; return { pic: r.pic, n }; })()`); return l; };
  const duree = M.seconde(M.FIN) + .4;
  const images = Math.ceil(duree * IPS), sortie = path.join(ici, 'musique.wav');
  if (quoi === '--son') {
    const r = await rendre(duree), brut = path.join(p.donnees, 'brut.wav'); fs.writeFileSync(brut, Buffer.from(await js(`(() => { const o = new Uint8Array(wav24(dernier, 48000)); let s = ''; for (let i = 0; i < o.length; i += 32768) s += String.fromCharCode(...o.subarray(i, i + 32768)); return btoa(s); })()`), 'base64')); console.log('musique', duree.toFixed(2), 's, crête', r.pic.toFixed(2));
    const { spawnSync } = require('child_process'), lu = spawnSync('ffmpeg', ['-hide_banner', '-i', brut, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' }).stderr, I = +/I:\s+(-?[\d.]+) LUFS/.exec(lu.slice(lu.lastIndexOf('Summary')))[1], gain = -14 - I;
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', brut, '-af', `volume=${gain.toFixed(2)}dB,alimiter=limit=0.89:level=disabled:attack=3:release=60,afade=t=out:st=${(duree - 1.3).toFixed(2)}:d=1.3`, '-c:a', 'pcm_s24le', '-ar', '48000', sortie]); console.log('force', I, 'LUFS, gain', gain.toFixed(1), 'dB');
  }
  if (quoi === '--sons') { // la force de chaque son, joué seul
    const niveaux = {}, moyenne = {}, [i, n] = part.split('/').map(Number), SR = 40000, tranche = Math.round(SR * .023);
    for (const id of [...Object.keys(M.CANAUX).filter((k) => !/^(tour|kit|synthe|humain|voix)/.test(k)), 'tour'].filter((_, k) => k % n === i - 1)) {
      await js(`(seul(${JSON.stringify(id === 'tour' ? Object.keys(M.CANAUX).filter((k) => /^tour/.test(k)) : [id])}), 1)`); await rendre(duree, SR);
      const l = await js(`Array.from({ length: ${images} }, (_, i) => { const a = Math.round(i / ${IPS} * ${SR}); let s = 0; for (let k = a; k < Math.min(dernier[0].length, a + ${tranche}); k++) s += dernier[0][k] ** 2 + dernier[1][k] ** 2; return Math.sqrt(s / 2 / ${tranche}); })`), m = Math.max(...l); niveaux[id] = Buffer.from(l.map((v) => Math.round(Math.sqrt(v / (m || 1)) * 255))).toString('base64'); moyenne[id] = +(20 * Math.log10(m || 1e-9)).toFixed(1);
    }
    console.log('forces par son (dB)', JSON.stringify(moyenne)); p.erreurs.length = 0; fs.writeFileSync(path.join(ici, `niveaux-${i}.json`), JSON.stringify(niveaux));
  }
  if (quoi === '--son') {
    const { sr, voies } = lireWav(sortie), force = (x, y, i) => { const a = Math.round(i / IPS * sr), z = Math.min(x.length, a + 1100); let s = 0; for (let k = a; k < z; k++) s += x[k] ** 2 + y[k] ** 2; return Math.sqrt(s / 2 / 1100); }, niveaux = {};
    { const l = Array.from({ length: images }, (_, i) => force(...voies, i)), m = Math.max(...l); niveaux.tout = Buffer.from(l.map((v) => Math.round(Math.sqrt(v / m) * 255))).toString('base64'); }
    const BANDES = 64, spectre = Buffer.alloc(images * BANDES), N = 4096, fen = Float32Array.from({ length: N }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / N)); let haut = -1e9; const tmp = [];
    for (let i = 0; i < images; i++) { const c = Math.round(i / IPS * sr) - N / 2, re = new Float32Array(N), im = new Float32Array(N); for (let k = 0; k < N; k++) re[k] = ((voies[0][c + k] ?? 0) + (voies[1][c + k] ?? 0)) * fen[k]; fourier(re, im); const l = []; for (let b = 0; b < BANDES; b++) { const f0 = 38 * (11000 / 38) ** (b / BANDES), f1 = 38 * (11000 / 38) ** ((b + 1) / BANDES), a = Math.max(1, Math.floor(f0 * N / sr)), z = Math.max(a + 1, Math.ceil(f1 * N / sr)); let s = 0; for (let k = a; k < z; k++) s = Math.max(s, re[k] ** 2 + im[k] ** 2); const d = 10 * Math.log10(s + 1e-9) + b * .34; l.push(d); if (d > haut) haut = d; } tmp.push(l); }
    tmp.forEach((l, i) => l.forEach((d, b) => { spectre[i * BANDES + b] = Math.round(Math.max(0, Math.min(1, (d - haut + 46) / 44)) * 255); }));
    const G = 960, onde = Buffer.alloc(G); { const pas = voies[0].length / G, l = Array.from({ length: G }, (_, i) => { let s = 0; for (let k = Math.floor(i * pas); k < (i + 1) * pas; k++) s = Math.max(s, Math.abs(voies[0][k] ?? 0)); return s; }), m = Math.max(...l); l.forEach((v, i) => { onde[i] = Math.round(v / m * 255); }); }
    // la voix seule, pour la dessiner pendant l'enregistrement
    const voix = await js(`(async () => { const { echantillons } = await import('./js/modele.js'), x = [...echantillons.values()].find((e) => e.nom === 'Prise 1').tampon, d = x.getChannelData(0), n = 900, p = d.length / n; return { s: x.duration, l: Array.from({ length: n }, (_, i) => { let a = 0, b = 0; for (let k = Math.floor(i * p); k < (i + 1) * p; k++) { a = Math.min(a, d[k]); b = Math.max(b, d[k]); } return Math.max(-a, b); }) }; })()`), mv = Math.max(...voix.l);
    fs.writeFileSync(path.join(ici, 'niveaux.json'), JSON.stringify({ ips: IPS, images, bandes: BANDES, niveaux, spectre: spectre.toString('base64'), onde: onde.toString('base64'), voix: { s: voix.s, l: Buffer.from(voix.l.map((v) => Math.round(v / mv * 255))).toString('base64') } }));
  }
  if (quoi === '--images') {
    p.f.setContentSize(1440, 900); await p.attendre(400); const photo = async (nom) => { await p.capture(path.join(p.donnees, 'x.png')); execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(p.donnees, 'x.png'), '-c:v', 'libwebp', '-lossless', '1', path.join(ici, 'images', nom + '.webp')]); };
    await js(`(document.querySelector('[data-mode=morceau]').click(), essai.placer([]), essai.playlist.toutVoir(), essai.moteur.placer(40 * 384), document.head.append(Object.assign(document.createElement('style'), { textContent: '#accueil { display: none !important }' })), 1)`); await p.attendre(400); await photo('fenetre');
    const lieux = await js(`(() => { const P = essai.playlist, r = P.vue.toile.getBoundingClientRect(), e = essai.etat.projet; return { toile: [r.left, r.top, r.width, r.height], x0: r.left + P.x(0), parTemps: P.px * 96, clips: e.clips.map((c) => { const i = e.pistes.findIndex((y) => y.id === c.piste); return { t: c.t / 96, i, r: [r.left + P.x(c.t), r.top + P.y(i), c.d * P.px, P.y(i + 1) - P.y(i)] }; }).filter((c) => c.r[1] + c.r[3] <= r.bottom).sort((a, b) => a.t - b.t || a.i - b.i) }; })()`);
    await js(`(window.garde = essai.etat.projet.clips, essai.etat.projet.clips = [], essai.valider('playlist'), 1)`); await p.attendre(300); await photo('fenetre-vide'); await js(`(essai.etat.projet.clips = garde, essai.valider('playlist'), 1)`);
    fs.writeFileSync(path.join(ici, 'images', 'fenetre.json'), JSON.stringify(lieux)); console.log('fenêtre', lieux.clips.length, 'clips', JSON.stringify(lieux.toile), 'un temps =', lieux.parTemps.toFixed(2), 'px');
  }
  if (p.erreurs.length) console.log('messages', p.erreurs.slice(0, 5));
});
