// Essais de l'application, en deux parties indépendantes : « gestes » ou « reste ». Tout lancer : npm run essais
const fs = require('fs'), path = require('path'), { dialog } = require('electron');
const piloter = require('./pilote.cjs'), captures = process.env.CAPTURES;
const partie = process.argv.at(-1); let ratés = 0; const verifier = (nom, ok, detail = '') => { if (!ok) ratés++; console.log(`${ok ? '  ok  ' : 'RATÉ  '} ${nom}${ok ? '' : `  → ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`); };

piloter(async (p) => {
  const { js } = p, image = (n) => captures && p.capture(path.join(captures, `${n}.png`));
  const E = 'essai.etat', P = `${E}.projet`, notes = (i) => js(`(essai.motifActif().notes[${P}.canaux[${i}].id] ?? []).map((n) => ({...n}))`), clips = () => js(`${P}.clips.map((c) => ({...c, rang: ${P}.pistes.findIndex((t) => t.id === c.piste), nom: ${P}.motifs.find((m) => m.id === c.motif).nom }))`);
  const pas = (canal, i) => p.centre(`.rangee:nth-of-type(${canal + 2}) [data-pas="${i}"]`), option = async (texte) => p.clic(...await js(`(() => { const r = [...document.querySelectorAll('.menu button')].find((b) => b.textContent.startsWith(${JSON.stringify(texte)})).getBoundingClientRect(); return [r.left + 20, r.top + 10]; })()`));

  if (partie !== 'reste') {
  console.log('\nChannel rack');
  await p.clic(...await pas(0, 0)); await p.clic(...await pas(0, 4)); verifier('un clic allume un pas', (await notes(0)).map((n) => n.t).join() === '0,96', await notes(0));
  await p.clic(...await pas(0, 4)); verifier('un second clic l’éteint', (await notes(0)).length === 1);
  await p.glisser(await pas(2, 0), await pas(2, 7)); verifier('glisser peint huit pas', (await notes(2)).length === 8, await notes(2));
  await p.glisser(await pas(2, 6), await pas(2, 7), { button: 'right' }); verifier('le clic droit efface', (await notes(2)).length === 6, await notes(2));
  await p.touche('Z', 'control'); verifier('Ctrl+Z rend les pas effacés', (await notes(2)).length === 8); await p.touche('Y', 'control'); verifier('Ctrl+Y les efface à nouveau', (await notes(2)).length === 6);
  await p.cliquer('#force'); { const [x, y] = await pas(0, 0); await p.glisser([x, y], [x, y + 9]); } const v = (await notes(0))[0].v; verifier('la force d’un pas se règle', v > .1 && v < .4, v); await p.cliquer('#force');
  { const [x, y] = await p.centre('.rangee .rotatif'); await p.glisser([x, y], [x, y - 40]); } verifier('le volume se tourne', await js(`${P}.canaux[0].volume > 1`), await js(`${P}.canaux[0].volume`));
  await p.cliquer('.rangee:nth-of-type(3) .muet'); verifier('M coupe le son', await js(`${P}.canaux[1].muet && essai.moteur.canaux.size === 6`)); await p.cliquer('.rangee:nth-of-type(3) .muet');
  await p.cliquer('.rangee:nth-of-type(3) .rond:last-child'); await option('Remplir tous les 4'); verifier('remplir tous les 4 pas', (await notes(1)).length === 4);
  await p.cliquer('.ajout button'); await image('sons'); await js(`[...document.querySelectorAll('.son')].find((s) => s.textContent.includes('Lead')).querySelector('.petit').click()`); await p.attendre(200); await p.touche('Escape'); await p.attendre(150); verifier('ajouter un son', await js(`${P}.canaux.length === 7 && ${P}.canaux[6].son === 'lead' && !document.querySelector('dialog[open]')`));
  await p.cliquer('#plus-mesure'); verifier('allonger le motif', await js('essai.motifActif().mesures === 2 && document.querySelectorAll(".rangee")[0].querySelectorAll("[data-pas]").length === 32')); verifier('la fenêtre garde sa largeur', await js('document.querySelector("#barre").offsetWidth === innerWidth && document.querySelector("#rack").clientWidth < innerWidth')); await image('rack'); await p.cliquer('#moins-mesure');

  console.log('\nPiano roll');
  await p.cliquer('.rangee:nth-of-type(7) [aria-label^="Piano roll"]'); await p.attendre(150);
  const point = (t, k) => js(`(() => { const r = document.querySelector('#toile-piano canvas').getBoundingClientRect(), v = essai.piano; return [r.left + v.x(${t}), r.top + v.y(${k}) + v.hl / 2]; })()`);
  verifier('le bouton clavier ouvre le bon son', await js(`${E}.onglet === 'piano' && ${E}.canal === ${P}.canaux[5].id`));
  await p.clic(...await point(5, 60)); await p.clic(...await point(101, 64)); verifier('un clic pose une note calée', JSON.stringify((await notes(5)).map((n) => [n.t, n.d, n.k])) === '[[0,24,60],[96,24,64]]', await notes(5));
  await p.glisser(await point(194, 67), await point(280, 67)); let n = (await notes(5)).at(-1); verifier('tirer à droite allonge la nouvelle note', n.t === 192 && n.d === 96, n);
  await p.glisser(await point(200, 67), await point(248, 65)); n = (await notes(5)).at(-1); verifier('déplacer une note', n.t === 240 && n.k === 65 && n.d === 96, n);
  await p.glisser(await point(334, 65), await point(286, 65)); n = (await notes(5)).at(-1); verifier('le bord droit change la durée', n.t === 240 && n.d === 48, n);
  await p.clic(...await point(101, 64), { button: 'right' }); verifier('clic droit supprime la note', (await notes(5)).length === 2);
  await p.touche('A', 'control'); await p.touche('D', 'control'); n = await notes(5); verifier('Ctrl+D duplique à la suite et allonge le motif', n.length === 4 && n[2].t === 288 && await js('essai.motifActif().mesures') === 2, n);
  await p.touche('Up', 'shift'); verifier('Maj+flèche monte d’une octave', (await notes(5))[2].k === 72, await notes(5));
  await p.touche('Z', 'control'); await p.touche('Z', 'control'); verifier('deux annulations', (await notes(5)).length === 2 && await js('essai.motifActif().mesures') === 1);
  await js(`(() => { for (const [s, x] of [['#gamme', 'mineur'], ['#tonique', '9'], ['#accord', 'gamme']]) { const e = document.querySelector(s); e.value = x; e.dispatchEvent(new Event('change')); } })()`);
  await p.clic(...await point(101, 57)); n = (await notes(5)).slice(2).map((x) => x.k); verifier('accord de la mineur posé en un clic', n.join() === '57,60,64', n);
  await p.clic(...await point(150, 61), {}); n = (await notes(5)).slice(5).map((x) => x.k); verifier('la gamme évite les fausses notes', n.every((k) => [0, 2, 4, 5, 7, 9, 11].includes(k % 12)), n); await image('piano');
  await js(`(() => { for (const [s, x] of [['#gamme', ''], ['#accord', '']]) { const e = document.querySelector(s); e.value = x; e.dispatchEvent(new Event('change')); } })()`);
  await p.touche('C'); verifier('C choisit les ciseaux', await js('essai.piano.outil === "couper"')); await p.clic(...await point(264, 65)); n = await notes(5); verifier('couper une note en deux', n.filter((x) => x.k === 65).map((x) => x.d).join() === '24,24', n); await p.touche('P');
  await js(`document.querySelector('#toile-piano .defile').scrollTop`); { const f = await js(`(() => { const r = document.querySelector('#toile-piano canvas').getBoundingClientRect(); return [r.left + essai.piano.x(0) + 3, r.bottom - 60]; })()`); await p.glisser(f, [f[0], f[1] + 35]); } n = (await notes(5))[0]; verifier('la force se règle sous les notes', n.v > .1 && n.v < .6, n);

  console.log('\nPlaylist');
  const lieu = (mesure, rang) => js(`(() => { const r = document.querySelector('#toile-playlist canvas').getBoundingClientRect(), v = essai.playlist; return [r.left + v.x(${mesure} * 384), r.top + v.y(${rang}) + 34]; })()`);
  await p.clic(...await lieu(.4, 0)); let c = await clips(); verifier('un clic pose le motif', c.length === 1 && c[0].t === 0 && c[0].d === 384 && c[0].rang === 0, c);
  await p.glisser(await lieu(.5, 0), await lieu(2.5, 1)); c = await clips(); verifier('déplacer un clip vers une autre piste', c[0].t === 768 && c[0].rang === 1, c);
  await p.glisser(await lieu(2.97, 1), await lieu(4.97, 1)); c = await clips(); verifier('tirer le bord répète le motif', c[0].d === 1152, c);
  await p.glisser(await lieu(3.5, 1), await lieu(3.5, 2), { mod: ['shift'] }); c = await clips(); verifier('Maj + glisser copie le clip', c.length === 2 && c[1].rang === 2 && c[1].t === 768 && c[0].rang === 1, c);
  await p.touche('C'); await p.clic(...await lieu(3, 2)); c = await clips(); verifier('couper un clip', c.length === 3 && c[1].d === 384 && c[2].t === 1152 && c[2].d === 768, c); await p.touche('P');
  await p.clic(...await lieu(4, 2), { button: 'right' }); verifier('clic droit supprime un clip', (await clips()).length === 2);
  await p.cliquer('#ajouter-motif'); await p.glisser(await p.centre('.motif:nth-child(2) .nom-motif'), await lieu(6.3, 0)); c = await clips(); verifier('glisser un motif depuis la liste', c.length === 3 && c[2].nom === 'Motif 2' && c[2].t === 6 * 384 && c[2].rang === 0, c);
  await p.double(...await lieu(2.5, 1)); verifier('double-clic ouvre le motif du clip', await js('essai.motifActif().nom === "Motif 1"'));
  await p.touche('A', 'control'); await p.touche('Delete'); verifier('tout effacer', (await clips()).length === 0); await p.touche('Z', 'control'); verifier('et revenir en arrière', (await clips()).length === 3);
  { const y = await js(`document.querySelector('#toile-playlist canvas').getBoundingClientRect().top + 7`), a = (await lieu(2, 0))[0], b = (await lieu(3, 0))[0]; await p.glisser([a + 2, y], [b, y]); } verifier('tracer une boucle au-dessus des mesures', await js(`JSON.stringify(${P}.boucle)`) === '{"active":true,"debut":768,"fin":1152}', await js(`${P}.boucle`));
  await image('playlist');

  console.log('\nLecture');
  await js(`document.querySelector('[data-mode=morceau]').click()`); await p.touche('Space'); await p.attendre(700); let t = await js('essai.moteur.tick()'); verifier('Espace lance la boucle au bon endroit', t > 768 && t < 1152 && await js('essai.moteur.enLecture'), t);
  await p.attendre(1900); t = await js('essai.moteur.tick()'); verifier('la boucle recommence sans sortir', t >= 768 && t < 1152, t);
  const mesure = await js(`(async () => { const m = essai.moteur, a = m.tick(), x = m.ctx.currentTime; await new Promise((r) => setTimeout(r, 400)); return ((m.tick() - a + 384) % 384) / ((m.ctx.currentTime - x) * 192); })()`); verifier('le tempo est juste (120 BPM)', Math.abs(mesure - 1) < .04, mesure);
  await p.touche('Space'); const arret = await js('essai.moteur.tick()'); await p.attendre(150); verifier('Espace met en pause sur place', await js('!essai.moteur.enLecture && essai.moteur.tick()') === arret && arret > 768); await p.cliquer('#stop'); verifier('Stop revient au début de la boucle', await js('essai.moteur.tick()') === 768);
  await p.cliquer('#boucle'); await js('essai.moteur.placer(6.7 * 384)'); await p.touche('Space'); await p.attendre(1100); verifier('le morceau s’arrête à la fin', await js('!essai.moteur.enLecture && essai.moteur.tick() === 0 && document.querySelector("#lecture").getAttribute("aria-label") === "Lecture"'));
  await p.attendre(700); verifier('plus aucune note ne traîne', await js('essai.moteur.voix.size === 0'), await js('essai.moteur.voix.size'));

  }
  if (partie !== 'gestes') {
  await js('(essai.charger(essai.projetExemple()), 1)');
  console.log('\nSon');
  const son = await js(`(async () => {
    const { SONS } = await import('./js/sons.js'), { nouveauCanal, projetVide } = await import('./js/modele.js'), sr = 44100, out = [], garde = ${E}.projet;
    for (const s of SONS) {
      const pr = projetVide(); pr.canaux = [nouveauCanal(s.id)]; ${E}.projet = pr; const o = new OfflineAudioContext(2, sr * 1.6, sr), m = new essai.Moteur(o); m.note(pr.canaux[0], 69, .9, .05, .8);
      const b = await o.startRendering(), x = b.getChannelData(0), y = b.getChannelData(1); let pic = 0, faux = 0, avant = 0; for (let i = 0; i < x.length; i++) { const v = Math.max(Math.abs(x[i]), Math.abs(y[i])); if (!Number.isFinite(v)) faux++; if (v > pic) pic = v; if (i < sr * .045) avant = Math.max(avant, v); }
      let f = 0; if (s.sorte !== 'coup') { const d = Math.floor(sr * .35), n = 6000, attendu = 440 * 2 ** s.octave; let mieux = -1; for (let l = Math.floor(sr / attendu / 1.5); l < sr / attendu * 2.2; l++) { let a = 0, e1 = 0, e2 = 0; for (let i = 0; i < n; i++) { a += x[d + i] * x[d + i + l]; e1 += x[d + i] ** 2; e2 += x[d + i + l] ** 2; } a /= Math.sqrt(e1 * e2) || 1; if (a > mieux) { mieux = a; f = sr / l / attendu; } } }
      out.push([s.nom, pic, faux, avant, f]);
    } ${E}.projet = garde; return out; })()`);
  verifier(`les ${son.length} sons sonnent, sans saturer`, son.every(([, pic, faux, avant]) => pic > .08 && pic <= 1 && !faux && avant < .001), son.filter(([, pic, faux, avant]) => !(pic > .08 && pic <= 1 && !faux && avant < .001))); verifier('les instruments sont accordés', son.every(([, , , , f]) => !f || Math.abs(f - 1) < .035 || Math.abs(f - .5) < .018), son.filter(([, , , , f]) => f && Math.abs(f - 1) >= .035)); if (process.env.DETAILS) console.log(son.map(([a, b, , , f]) => `${a} ${b.toFixed(2)} ${f ? f.toFixed(3) : ''}`).join(' | '));
  const rendu = await js(`(async () => {
    const garde = ${E}.projet, gm = ${E}.mode, sr = 44100, pr = essai.projetExemple(); ${E}.projet = pr; ${E}.mode = 'morceau'; const tps = pr.tempo * 96 / 60, duree = 16 * 384 / tps, o = new OfflineAudioContext(2, Math.ceil(sr * (duree + 1)), sr), m = new essai.Moteur(o);
    m.ancres = [{ temps: 0, tick: 0, vitesse: tps }]; m.programmer(0, 16 * 384); const nb = m.voix.size, b = await o.startRendering(), x = b.getChannelData(0); let pic = 0; for (const v of x) pic = Math.max(pic, Math.abs(v));
    const force = (a, z) => { let s = 0; for (let i = Math.floor(a * sr); i < z * sr; i++) s += x[i] * x[i]; return Math.sqrt(s / ((z - a) * sr)); }, me = 384 / tps, kick = 4 * me;
    ${E}.projet = garde; ${E}.mode = gm; return { nb, pic, debut: force(0, 4 * me), plein: force(8 * me, 16 * me), kick: force(kick, kick + .05) / force(kick - .06, kick - .01) }; })()`);
  verifier('l’exemple est rendu en entier', rendu.nb === 468 && rendu.pic > .4 && rendu.pic <= 1.0 && rendu.plein > rendu.debut && rendu.kick > 2, rendu); if (process.env.DETAILS) console.log(rendu);
  const rythme = await js(`(async () => { // un rimshot par pas : on mesure l'instant exact de chaque attaque
    const { nouveauCanal, projetVide, basculerPas } = await import('./js/modele.js'), garde = ${E}.projet, gm = ${E}.mode, gi = ${E}.motif, sr = 44100, pr = projetVide(); pr.canaux = [nouveauCanal('rim')]; ${E}.projet = pr; ${E}.mode = 'motif'; ${E}.motif = pr.motifs[0].id; for (let i = 0; i < 16; i++) basculerPas(pr.motifs[0], pr.canaux[0].id, i, true);
    const o = new OfflineAudioContext(1, sr * 2.2, sr), m = new essai.Moteur(o); m.ancres = [{ temps: .02, tick: 0, vitesse: 192 }]; for (let a = 0; a < 384; a += 7) m.programmer(a, Math.min(384, a + 7)); const x = (await o.startRendering()).getChannelData(0), l = [];
    for (let i = 1, der = -9999; i < x.length; i++) if (Math.abs(x[i]) > .02 && i - der > sr * .06) { l.push(i / sr); der = i; } ${E}.projet = garde; ${E}.mode = gm; ${E}.motif = gi; return l.map((v, i) => v - l[0] - i * .125); })()`);
  verifier('seize pas joués à la milliseconde près', rythme.length === 16 && rythme.every((e) => Math.abs(e) < .001), rythme);

  for (const l of [1080, 1280, 1920]) { // les barres d'outils tiennent dans la fenêtre, à toutes les tailles
    p.f.setContentSize(l, l === 1080 ? 660 : 900); await p.attendre(350); await js('(essai.onglet("piano"), document.querySelector("#tonique").hidden = false, 1)'); await p.attendre(150); await image('taille-' + l);
    const trop = await js(`[...document.querySelectorAll('.outils, #barre, #barre > div')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => (e.id || e.className) + ' ' + e.scrollWidth + '>' + e.clientWidth)`); verifier(`tout tient à ${l} de large`, !trop.length && await js('innerWidth') === l, trop);
  } p.f.setContentSize(1440, 860); await p.attendre(250); await js('(essai.onglet("rack"), 1)');

  console.log('\nFichiers');
  const net = () => js(`(async () => JSON.stringify((await import('./js/modele.js')).verifier(${P})))()`), avant = await net(), chemin = path.join(p.donnees, 'Mon morceau.nxm'); dialog.showSaveDialog = async () => ({ canceled: false, filePath: chemin }); dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [chemin] });
  await js(`(async () => { const n = 8000, b = new DataView(new ArrayBuffer(44 + n * 2)), t = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0))); t(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); t(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 16000, true); b.setUint32(28, 32000, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); t(36, 'data'); b.setUint32(40, n * 2, true); for (let i = 0; i < n; i++) b.setInt16(44 + i * 2, Math.sin(i / 6) * 20000, true); await essai.fichiers.importer([new File([b.buffer], 'Ma boucle.wav')]); await essai.fichiers.importer([new File(['pas du son'], 'faux.mp3')]); })()`);
  verifier('importer un fichier audio, refuser un faux', await js(`${P}.canaux.length === 10 && ${P}.canaux[9].nom === 'Ma boucle' && ${P}.canaux[9].son.startsWith('fichier:')`));
  await p.touche('S', 'control'); await p.attendre(300); verifier('enregistrer le projet', fs.existsSync(chemin) && await js(`!${E}.modifie && ${P}.nom === 'Mon morceau'`)); const enregistre = await net();
  await js('essai.fichiers.nouveau()'); verifier('nouveau projet', await js(`${P}.clips.length === 0 && ${P}.canaux.length === 6`)); await js('essai.fichiers.ouvrir()'); await p.attendre(200); verifier('rouvrir donne exactement le même projet', await net() === enregistre && enregistre !== avant && await js('!!essai.moteur.apercu(essai.etat.projet.canaux[9])'));
  fs.writeFileSync(chemin, '{"n":1}'); await js('essai.fichiers.ouvrir()'); verifier('un fichier abîmé est refusé sans rien perdre', await net() === enregistre && /pas un projet/.test(await js('document.querySelector(".avis").textContent')));
  await p.attendre(1100); p.w.reload(); await p.attendre(400); for (let i = 0; i < 60 && !(await js('document.body?.dataset.pret === "1"').catch(() => false)); i++) await p.attendre(100);
  verifier('tout revient après une fermeture', await net() === enregistre && await js('!!essai.moteur.apercu(essai.etat.projet.canaux[9])'));
  }
  verifier('aucune erreur dans la page', p.erreurs.filter((e) => !/fichiers\.js/.test(e)).length === 0, p.erreurs);
  console.log(ratés ? `\n${ratés} essai(s) raté(s)` : '\nTout est bon.'); return ratés;
});
