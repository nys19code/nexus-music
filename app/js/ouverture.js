// L'ouverture de Nexus Music : chaque barre du logo sonne comme une note, les deux jambes du N claquent sur un kick,
// puis les barres traversent l'écran comme un égaliseur et l'ouvrent sur l'accueil.
// Passe avant app.js, pour couvrir la page dès que la fenêtre se montre : l'accueil se prépare derrière et prévient avec window.ouverture.prete().
// Tout bouge avec transform et opacity : l'animation reste fluide pendant que la page travaille.
window.ouverture = (() => {
  let prete, finir; const accueil = new Promise((ok) => { prete = ok; }), accueilOuTard = Promise.race([accueil, new Promise((ok) => { setTimeout(ok, 10000); })]), finie = new Promise((ok) => { finir = ok; }), ici = { prete, finie, enCours: false };
  let p = {}; try { p = JSON.parse(localStorage.getItem('preferences')) ?? {}; } catch { /* réglages illisibles : ceux de départ */ }
  const demande = new URLSearchParams(location.search), pont = window.pont;
  if (!pont?.depart || p.ouverture === 'non' || (demande.has('essai') && !demande.has('ouverture'))) { pont?.depart?.pret(); finir(); return ici; }

  // En millisecondes, les mêmes instants que dans outils/ouverture/son.py : cinq notes, le kick, le clap, puis le départ.
  const TEMPS = 416.7, NOTES = [60, 164, 268, 372, 476], KICK = 684, CLAP = 1101, DEPART = 1518, OUVRE = DEPART + 215;
  const JAMBES = ['M388 328.9L374 330.5L362 333.5L349 338.8L341.3 344L337.9 347L332.7 353L329 359L323.5 374L322.2 382L321.1 395L321 409L320.9 901L321.3 909L323.6 917L328 923.4L334 927.3L342 929.5L457 929.7L463.3 929L470 926.1L474.2 922L476.3 918L477.5 914L478.1 908L476.7 584L477 582.9L477.5 584L480 594L483.1 602L486.7 607L489 609L492 610.5L497 611.2L501 610.2L504.5 608L506.2 606L508.3 602L509.9 595L509.5 403L508.7 390L507.4 383L504.4 373L497 360.1L492 354.2L485 347.6L477 341.6L472 338.7L456 332.8L440 329.7L417 328.3Z', 'M779 331.9L771 334.2L767 336.7L764.6 339L761.6 345L760.3 354L763.6 622L763 623L760.3 617L758 614.5L754 612.4L750 612.1L746 613.5L743.4 616L741.3 620L740.2 625L741.2 864L742.4 877L744.8 888L747.4 896L754 907.9L757.6 913L762 917.4L770 923.3L776 926.4L784 929.4L792 931.3L812 933.7L832 934.4L853 934.3L875 932.2L886 929.2L897 924.2L906.6 917L912.3 911L919.6 899L922.5 892L926.7 877L928.3 865L929.1 853L929.3 839L930.5 391L930.1 352L928.4 345L926.4 341L923.9 338L921 335.6L918 334L910 331.8L904 331.4L780 331.7Z'];
  const BARRES = [[538.4, 516.4, 655.6], [582.6, 485.6, 701.8], [627, 448.5, 788.5], [670.5, 516.4, 771.5], [712.1, 561.4, 756.3]], CX = 625.5, CY = 631.4, LARGE = 32.5, ECART = 43.4; // le logo, dans ses propres unités
  const COULEURS = ['#D9736A', '#D9935A', '#CBAE58', '#7FB077', '#55AB98', '#559FC2', '#6A8FDB', '#9480D2', '#C27DAF']; // celles des sons
  const lire = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), teinte = (k) => { const x = Math.min(.9999, Math.max(0, k)) * (COULEURS.length - 1), i = Math.floor(x), a = lire(COULEURS[i]), b = lire(COULEURS[i + 1]); return `rgb(${a.map((v, j) => Math.round(v + (b[j] - v) * (x - i))).join(' ')})`; };
  const el = (classe, parent, style = {}) => { const e = document.createElement('div'); e.className = classe; for (const [n, v] of Object.entries(style)) e.style.setProperty(n, v); parent.append(e); return e; };
  const pause = (ms) => new Promise((r) => setTimeout(r, ms)), px = (v) => `${Math.round(v * 100) / 100}px`;

  const fond = pont.depart.fond, [r, v, b] = lire(fond), boite = el('ouverture', document.body, { '--o-fond': fond, '--o-encre': r * .3 + v * .59 + b * .11 > 128 ? '#1D1D1F' : '#F5F5F7' }); boite.setAttribute('aria-hidden', 'true'); ici.enCours = true;
  const son = new Audio(); son.preload = 'auto'; if (p.ouverture !== 'muet') son.src = 'son/ouverture.mp3';
  let passe = false;
  const enlever = () => { boite.remove(); ici.enCours = false; finir(); };
  const passer = (e) => {
    e?.preventDefault(); e?.stopPropagation(); if (passe) return; passe = true;
    const baisse = setInterval(() => { son.volume = Math.max(0, son.volume - .08); if (!son.volume) { son.pause(); clearInterval(baisse); } }, 25);
    accueilOuTard.then(() => boite.animate([{ opacity: getComputedStyle(boite).opacity }, { opacity: 0 }], { duration: 200, fill: 'forwards' }).finished).then(enlever, enlever);
  };
  const touche = (e) => { if (!['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) passer(e); };
  boite.addEventListener('pointerdown', passer); addEventListener('keydown', touche, true); finie.then(() => removeEventListener('keydown', touche, true));

  /** Joue une suite d'images de `debut` à `fin`, comptés depuis le début de l'ouverture. */
  let zero = null; const joue = (e, images, debut, fin, easing = 'linear', fill = 'both') => { const a = e.animate(images, { delay: debut, duration: fin - debut, easing, fill }); a.startTime = zero; return a; };
  const VITE = 'cubic-bezier(.16,1,.3,1)', LOURD = 'cubic-bezier(.7,0,.84,0)', DOUX = 'cubic-bezier(.65,0,.2,1)';

  function dessiner() {
    const W = innerWidth, H = innerHeight, repos = Math.min(W, H) * .32 / 610, pas = Math.max(24, Math.round(ECART * repos * 2)), grand = pas / ECART, n = Math.ceil(W / 2 / pas) + 2, demi = Math.ceil(Math.max(H, screen.availHeight) / 2) + pas; // la fenêtre peut encore s'agrandir en route
    // Le rideau : des bandes de la couleur du fond, coupées au milieu. Chacune s'ouvrira comme une barre d'égaliseur.
    const bandes = []; for (let i = -n; i <= n; i++) bandes.push([i, ...['haut', 'bas'].map((c) => el(`o-bande ${c}`, boite, { left: `calc(50% + ${i * pas - pas / 2}px)`, width: `${pas + 1}px`, 'border-radius': c === 'haut' ? `0 0 ${pas / 2}px ${pas / 2}px` : `${pas / 2}px ${pas / 2}px 0 0`, height: `calc(50% + ${pas / 2}px)` }))]);
    const lueur = el('o-lueur', boite), scene = el('o-scene', boite), hauteurs = (i) => { const k = Math.abs(i) / n; return H * (.13 + .5 * Math.exp(-k * 2.1) * (.55 + .45 * Math.abs(Math.sin(i * 1.7 + .9)))); };

    // Les barres du logo, puis celles qui le continuent jusqu'aux bords. Chacune est faite de deux moitiés qui se recouvrent au milieu et glissent de part et d'autre : ses bouts restent ronds à toutes les hauteurs, même quand elle se coupe en deux.
    const barres = [], l = LARGE * grand, long = Math.ceil(H * .42); for (let i = -n; i <= n; i++) {
      const b = BARRES[i + 2], x = b ? (b[0] - CX) * grand : i * pas, y = b ? ((b[1] + b[2]) / 2 - CY) * grand : 0, place = el('o-place', scene, { left: px(x - l / 2), top: px(y), width: px(l) });
      const moities = [-1, 1].map((c) => { const cadre = el('o-moitie', place, { height: `${long + l / 2}px`, top: c < 0 ? `${-long}px` : `${-l / 2}px`, width: '100%', 'border-radius': c < 0 ? `0 0 ${l / 2}px ${l / 2}px` : `${l / 2}px ${l / 2}px 0 0` }), corps = el('o-corps', cadre, { height: `${long + l / 2}px`, width: '100%', top: c < 0 ? `${long}px` : `${-long}px`, 'border-radius': c < 0 ? `${l / 2}px ${l / 2}px 0 0` : `0 0 ${l / 2}px ${l / 2}px`, background: b ? 'none' : teinte(.5 + i / n * .5) }), couche = (c2) => el('o-plein', corps, { 'border-radius': 'inherit', background: c2, opacity: 0 }); return { c, cadre, corps, encre: b && couche('var(--o-encre)'), note: b && couche(COULEURS[[0, 2, 3, 5, 7][i + 2]]), couleur: b && couche(teinte(.5 + i / n * .5)) }; });
      barres.push({ i, x, y, place, moities, logo: !!b, h: b ? (b[2] - b[1]) * grand : hauteurs(i) });
    }
    const jambes = JAMBES.map((d, c) => { // chacune glisse derrière un bord invisible : la gauche monte, la droite descend
      const [x, y, l, h] = c ? [738, 329, 195, 608] : [318, 326, 195, 607], cadre = el('o-jambe', scene, { left: px((x - CX) * grand), top: px((y - CY) * grand), width: px(l * grand), height: px(h * grand) }), dedans = el('o-plein', cadre);
      dedans.innerHTML = `<svg viewBox="${x} ${y} ${l} ${h}" width="100%" height="100%"><path d="${d}"/></svg>`; return { cadre, dedans, cote: c ? 1 : -1 };
    });
    return { W, H, n, pas, demi, bandes, lueur, scene, barres, jambes, hauteurs, k0: repos / grand };
  }

  function animer({ W, n, pas, lueur, scene, barres, jambes, hauteurs, k0 }) {
    const s = (k) => `scale(${k})`;
    // La vue : un léger recul, un coup sur le kick, un plus petit sur le clap, puis on entre dans le son.
    const D = DEPART + 340, o = (t) => t / D; scene.animate([
      { transform: s(k0 * 1.16), offset: 0, easing: 'cubic-bezier(.3,0,.3,1)' }, { transform: s(k0 * 1.02), offset: o(KICK - 20), easing: 'ease-out' }, { transform: s(k0 * 1.09), offset: o(KICK + 45), easing: VITE }, { transform: s(k0), offset: o(CLAP - 10), easing: 'ease-out' },
      { transform: s(k0 * 1.035), offset: o(CLAP + 40), easing: 'ease-in-out' }, { transform: s(k0 * .94), offset: o(DEPART - 30), easing: 'cubic-bezier(.5,0,.1,1)' }, { transform: s(1), offset: 1 }], { duration: D, fill: 'both' }).startTime = zero;
    joue(lueur, [{ opacity: 0, transform: s(.5) }, { opacity: 1, transform: s(.8), offset: .1 }, { opacity: 0, transform: s(1.35) }], KICK - 15, KICK + 620, 'ease-out');
    // Les jambes claquent sur le kick, puis s'écartent et tirent l'égaliseur jusqu'aux bords.
    for (const { cadre, dedans, cote } of jambes) { joue(dedans, [{ transform: `translateY(${-cote * 101}%)` }, { transform: 'none' }], KICK - 215, KICK, LOURD); joue(cadre, [{ transform: 'none' }, { transform: `translateX(${cote * W * .72}px)` }], DEPART - 40, DEPART + 430, 'cubic-bezier(.55,0,.55,.9)'); }
    // Une barre prend une suite de hauteurs, données en part de sa hauteur normale.
    const monter = (b, images, options) => { for (const m of b.moities) m.corps.animate(images.map(([k, offset, easing = 'ease-in-out']) => ({ transform: `translateY(${m.c * b.h * k / 2}px)`, offset, easing })), { fill: 'both', ...options }).startTime = zero; };
    const teindre = (b, quoi, ...reste) => { for (const m of b.moities) joue(m[quoi], ...reste); };
    // À partir du départ, chacune bat au rythme jusqu'à ce que l'accueil soit prêt.
    const battre = (b, debut, k, creux) => monter(b, [[k, 0, 'cubic-bezier(.3,0,.5,1)'], [k * creux, .72, 'cubic-bezier(.4,0,.4,1)'], [k, 1]], { delay: debut, duration: TEMPS, iterations: 24, fill: 'forwards' });
    for (const b of barres) {
      const arrive = DEPART + 20 + Math.abs(b.i) / n * 250, creux = .5 + .3 * Math.abs(Math.sin(b.i * 2.3));
      if (!b.logo) { monter(b, [[0, 0, 'cubic-bezier(.2,.7,.4,1)'], [1.18, .62], [1, 1]], { delay: arrive, duration: 210 }); joue(b.place, [{ opacity: 0 }, { opacity: 1 }], arrive, arrive + 40); battre(b, arrive + 210, 1, creux); continue; }
      const t = NOTES[b.i + 2], e = [.72, .6, .5, .66, .78][b.i + 2], g = [1.1, 1.16, 1.12, 1.18, 1.12][b.i + 2], f = DEPART + 60, q = (x) => (x - t + 20) / (f - t + 20), vers = hauteurs(b.i) / b.h;
      monter(b, [[0, 0, 'cubic-bezier(.2,.8,.3,1)'], [g * 1.12, q(t + 62)], [.92, q(t + 150)], [1, q(KICK - (2 - b.i) * 4 - 10), 'ease-out'], [g, q(KICK + 45)], [e, q(KICK + 208)], [1.02, q(KICK + 312)], [(e + 1) / 2, q(CLAP - 15), 'ease-out'], [g, q(CLAP + 45)], [e * .85, q(DEPART - 50), 'cubic-bezier(.5,0,.2,1)'], [vers, 1]], { delay: t - 20, duration: f - t + 20 }); // la note, puis les coups du kick et du clap
      joue(b.place, [{ opacity: 0 }, { opacity: 1 }], t - 20, t + 10); teindre(b, 'encre', [{ opacity: 0 }, { opacity: 1 }], t + 90, t + 110); teindre(b, 'encre', [{ opacity: 1 }, { opacity: 0 }], DEPART + 150, DEPART + 170, 'linear', 'forwards'); // l'encre se retire sous une couleur pleine : elle ne dépasse pas sur les bords
      teindre(b, 'note', [{ opacity: 1 }, { opacity: 1, offset: .3 }, { opacity: 0 }], t - 20, t + 460, 'ease-in-out'); teindre(b, 'couleur', [{ opacity: 0 }, { opacity: 1 }], DEPART - 60, DEPART + 150);
      joue(b.place, [{ transform: 'none' }, { transform: `translate(${b.i * pas - b.x}px,${-b.y}px)` }], DEPART - 40, DEPART + 170, DOUX); battre(b, f, vers, creux);
    }
  }

  /** L'écran s'ouvre par le milieu, du centre vers les bords : chaque bande emporte sa barre, et l'accueil apparaît. */
  function ouvrir({ n, H, demi, bandes, barres }, quand) {
    const l = []; bandes.forEach(([i, ...deux], rang) => {
      const t = quand + Math.abs(i) / n * 260, h = H * (.07 + .1 * Math.abs(Math.sin(i * 1.7 + .9))), images = (c) => [{ transform: 'none', easing: 'cubic-bezier(.3,0,.4,1)' }, { transform: `translateY(${c * h}px)`, offset: .36, easing: 'cubic-bezier(.6,0,.25,1)' }, { transform: `translateY(${c * demi}px)` }];
      barres[rang].moities.forEach((m, k) => l.push(joue(deux[k], images(m.c), t, t + 580), joue(m.cadre, images(m.c), t, t + 580), joue(m.cadre, [{ opacity: 1 }, { opacity: 1, offset: .3 }, { opacity: 0 }], t, t + 470)));
    }); return l;
  }

  /** La carte graphique prépare chaque effet la première fois qu'elle le dessine, et l'image se fige pendant ce temps. On lui montre donc tout avant la première note, derrière un voile de la couleur du fond. */
  async function chauffer(d) {
    const voile = el('o-voile', boite), fin = performance.now() + 900, images = (n) => new Promise((ok) => { const f = () => (n-- ? requestAnimationFrame(f) : ok()); f(); }); zero = document.timeline.currentTime; animer(d); const ouverture = ouvrir(d, OUVRE), toutes = boite.getAnimations({ subtree: true }); toutes.forEach((a) => a.pause());
    for (const t of [KICK + 60, OUVRE + 220, 0]) { if (t && performance.now() > fin) continue; if (!t) ouverture.forEach((a) => a.cancel()); toutes.forEach((a) => { if (t || !ouverture.includes(a)) a.currentTime = t; }); await images(2); }
    return () => { voile.remove(); zero = document.timeline.currentTime + 16; for (const a of toutes) if (!ouverture.includes(a)) a.startTime = zero; };
  }

  (async () => {
    const visible = new Promise((ok) => pont.depart.quandVisible(ok));
    if (p.sortie?.id && son.src) await Promise.race([son.setSinkId(String(p.sortie.id)).catch(() => {}), pause(400)]); // la sortie choisie dans les paramètres
    await Promise.race([accueil, pause(700)]); pont.depart.pret(); await Promise.race([visible, pause(4000)]); // la fenêtre se montre quand l'accueil est dessiné : pas d'écran vide avant la première note
    for (let i = 0, l = 0, h = 0; i < 12; i++) { if (l === innerWidth && h === innerHeight) break; l = innerWidth; h = innerHeight; await pause(30); } // la fenêtre finit de prendre sa taille
    if (passe) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { await accueilOuTard; if (!passe) { passe = true; await boite.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' }).finished; enlever(); } return; } // animations coupées dans Windows ou macOS
    const d = dessiner(), partir = await chauffer(d); if (passe) return; if (son.src) { son.volume = .6; await Promise.race([son.play().catch(() => {}), pause(250)]); } if (passe) return;
    partir(); await accueilOuTard; if (passe) return; // au pire, l'accueil finit par se montrer
    const quand = Math.max(OUVRE, document.timeline.currentTime - zero + 40), fin = ouvrir(d, quand); await pause(zero + quand - document.timeline.currentTime - 25); if (passe) return;
    boite.style.background = 'none'; await Promise.all(fin.map((a) => a.finished)); if (!passe) { passe = true; enlever(); }
  })().catch((e) => { console.info(e); if (!passe) { passe = true; enlever(); } });
  return ici;
})();
