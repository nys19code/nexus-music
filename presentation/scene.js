// La présentation de Nexus Music. Tout dépend du seul temps « b », compté en battements (140 par minute) :
// window.seek(secondes) dessine n'importe quelle image. Les pas, les notes et les niveaux sont ceux de la musique que l'on entend.
import { TEMPO, FIN, CANAUX, NOTES, TOUR, MONTEES, BLOCS, PISTES } from './morceau.mjs';
const stage = document.querySelector('#stage'), W = 1920, H = 1080;

/* ---------- outils ---------- */
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, k) => a + (b - a) * k;
const E = {
  lin: (x) => x, out: (x) => 1 - (1 - x) ** 3, in: (x) => x ** 3, io: (x) => (x < .5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2), expo: (x) => (x >= 1 ? 1 : 1 - 2 ** (-10 * x)), inExpo: (x) => (x <= 0 ? 0 : 2 ** (10 * x - 10)),
  quint: (x) => (x < .5 ? 16 * x ** 5 : 1 - (2 - 2 * x) ** 5 / 2), back: (x) => 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2, spring: (x) => (x >= 1 ? 1 : 1 - Math.exp(-6 * x) * Math.cos(11 * x)),
};
/** Avancement de 0 à 1 entre les battements a et z. */
const go = (b, a, z, ease = E.expo) => ease(clamp((b - a) / (z - a)));
const el = (cls, parent, html = '') => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; parent?.append(e); return e; };
const images = [], pic = (src, parent) => { const i = new Image(); i.decoding = 'sync'; i.src = src; parent.append(i); images.push(i); return i; };
const tf = (e, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1, o } = {}) => { e.style.transform = `translate3d(${x}px,${y}px,${z}px) rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg) scale(${s})`; if (o !== undefined) voir(e, o); };
const voir = (e, o) => { e.style.opacity = o; e.style.visibility = o <= .001 ? 'hidden' : 'visible'; };
const rvb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), mele = (a, b, k, o = 1) => { const x = rvb(a), y = rvb(b); return `rgba(${x.map((v, i) => Math.round(lerp(v, y[i], k))).join(',')},${o})`; };
const toile = (parent, l = W, h = H) => { const c = document.createElement('canvas'); c.width = l; c.height = h; parent.append(c); return [c, c.getContext('2d')]; };
/** Une ligne de texte dont chaque mot monte à son tour. Renvoie draw(b, début, fin, écart). */
function ligne(parent, texte, taille, haut, cls = '') {
  const e = el('ligne ' + cls, parent, texte.split('|').map((l) => l.split(' ').map((m) => `<span class="w"><i>${m}</i></span>`).join(' ')).join('<br>')); e.style.fontSize = taille + 'px'; e.style.top = haut + 'px'; const mots = [...e.querySelectorAll('i')];
  return Object.assign((b, de, a = 1e9, ecart = .16) => mots.forEach((m, i) => { const t = Array.isArray(ecart) ? de + ecart[i] : de + i * ecart, k = go(b, t, t + .95), z = go(b, a + i * .04, a + i * .04 + .42, E.in); m.style.transform = `translateY(${(1 - k) * 118 - z * 128}%)`; m.style.visibility = k <= 0 || z >= 1 ? 'hidden' : 'visible'; }), { e });
}
const scenes = [], scene = (de, a, faire) => { const root = el('scene', stage); scenes.push({ de, a, root, draw: faire(root) }); };
const PALETTE = ['#D9736A', '#D9935A', '#CBAE58', '#7FB077', '#55AB98', '#559FC2', '#6A8FDB', '#9480D2', '#C27DAF'], teinte = (k) => { const x = clamp(k, 0, .9999) * (PALETTE.length - 1), i = Math.floor(x); return mele(PALETTE[i], PALETTE[i + 1], x - i); };

/* ---------- la musique, mesurée ---------- */
const octets = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)), json = async (f) => (await fetch(f)).json(), N = await json('niveaux.json'), lieux = await json('images/fenetre.json');
for (const i of [1, 2, 3]) Object.assign(N.niveaux, await json(`niveaux-${i}.json`)); for (const k in N.niveaux) N.niveaux[k] = octets(N.niveaux[k]); const spectre = octets(N.spectre), ondeMorceau = octets(N.onde), ondeVoix = octets(N.voix.l);
const image = (b) => b * 60 / TEMPO * N.ips;
/** Force d'un son, de 0 à 1, avec une retombée douce comme un vrai vumètre. */
const force = (id, b) => { const l = N.niveaux[id], f = Math.floor(image(b)); let m = 0; for (let j = 0; j < 12; j++) m = Math.max(m, (l[f - j] ?? 0) / 255 * (1 - j * .075)); return m; };
const bande = (k, b) => { const f = Math.floor(image(b)), i = clamp(Math.round(k * (N.bandes - 1)), 0, N.bandes - 1); let m = 0; for (let j = 0; j < 9; j++) m = Math.max(m, (spectre[(f - j) * N.bandes + i] ?? 0) / 255 * (1 - j * .1)); return m; };
const coups = {}; for (const n of NOTES) (coups[n.c] ??= []).push(n.b);
/** Choc du dernier coup d'un son : 1 à l'instant du coup, puis s'éteint. */
const choc = (c, b, vite = 4) => { let t = -1e9; for (const x of coups[c]) if (x <= b + 1e-6) t = x; else break; return Math.exp(-(b - t) * vite); };

/* ---------- le logo ---------- */
const JAMBES = { g: 'M388 328.9L374 330.5L362 333.5L349 338.8L341.3 344L337.9 347L332.7 353L329 359L323.5 374L322.2 382L321.1 395L321 409L320.9 901L321.3 909L323.6 917L328 923.4L334 927.3L342 929.5L457 929.7L463.3 929L470 926.1L474.2 922L476.3 918L477.5 914L478.1 908L476.7 584L477 582.9L477.5 584L480 594L483.1 602L486.7 607L489 609L492 610.5L497 611.2L501 610.2L504.5 608L506.2 606L508.3 602L509.9 595L509.5 403L508.7 390L507.4 383L504.4 373L497 360.1L492 354.2L485 347.6L477 341.6L472 338.7L456 332.8L440 329.7L417 328.3Z', d: 'M779 331.9L771 334.2L767 336.7L764.6 339L761.6 345L760.3 354L763.6 622L763 623L760.3 617L758 614.5L754 612.4L750 612.1L746 613.5L743.4 616L741.3 620L740.2 625L741.2 864L742.4 877L744.8 888L747.4 896L754 907.9L757.6 913L762 917.4L770 923.3L776 926.4L784 929.4L792 931.3L812 933.7L832 934.4L853 934.3L875 932.2L886 929.2L897 924.2L906.6 917L912.3 911L919.6 899L922.5 892L926.7 877L928.3 865L929.1 853L929.3 839L930.5 391L930.1 352L928.4 345L926.4 341L923.9 338L921 335.6L918 334L910 331.8L904 331.4L780 331.7Z' };
const BARRES = [[538.4, 516.4, 655.6], [582.6, 485.6, 701.8], [627, 448.5, 788.5], [670.5, 516.4, 771.5], [712.1, 561.4, 756.3]], CX = 625.5, CY = 631.4, K0 = .62; let ids = 0;
/** jambes : 0 à 1 ; barres : hauteur de chacune ; ecart : les jambes s'éloignent ; trait : la barre du milieu devient la tête de lecture. */
function logo(parent) {
  const id = 'j' + ++ids, e = el('marque', parent, `<svg viewBox="0 0 1254 1254" fill="#fff"><clipPath id="${id}g"><rect x="300" y="300" width="230" height="650"/></clipPath><clipPath id="${id}d"><rect x="730" y="300" width="230" height="650"/></clipPath><g class="g"><path d="${JAMBES.g}" clip-path="url(#${id}g)"/></g><g class="d"><path d="${JAMBES.d}" clip-path="url(#${id}d)"/></g>${BARRES.map(() => '<rect width="32.500" rx="16.250"/>').join('')}</svg>`);
  const [cg, cd] = e.querySelectorAll('clipPath rect'), g = e.querySelector('.g'), d = e.querySelector('.d'), r = [...e.querySelectorAll('svg > rect')];
  return Object.assign(e, { regler({ x, y, s, jambes = 1, b = null, vie = 1, ecart = 0, trait = 0 }) {
    e.style.transform = `translate(${x}px,${y}px) scale(${s})`; cg.setAttribute('y', 950 - 650 * jambes); cd.setAttribute('y', 300 - 650 * (1 - jambes)); g.setAttribute('transform', `translate(${-ecart} 0)`); d.setAttribute('transform', `translate(${ecart} 0)`);
    BARRES.forEach(([cx, a, z], i) => { const m = (a + z) / 2, f = b === null ? 1 : 1 + ((.62 + bande([.42, .24, .05, .34, .6][i], b) * .75) - 1) * vie, h = Math.max(32.5, (z - a) * f), milieu = i === 2, hh = milieu ? lerp(h, 1300 / s, trait) : h * (1 - trait), l = milieu ? lerp(32.5, 5 / s, trait) : 32.5; r[i].setAttribute('height', hh); r[i].setAttribute('width', l); r[i].setAttribute('rx', l / 2); r[i].setAttribute('x', (milieu ? lerp(cx, CX, trait) : cx) - l / 2); r[i].setAttribute('y', lerp(m, CY, milieu ? trait : 0) - hh / 2); r[i].style.opacity = milieu ? 1 : 1 - trait; });
  } });
}
/** Les barres du logo continuées sur toute la largeur : le spectre de la musique. */
function egaliseur(x, b, vie, o, base = 6) { x.clearRect(0, 0, W, H); if (o <= .002) return; const pas = 44 * K0; for (let i = 9; i * pas < 1000; i++) { const k = (i - 9) / 26, h = base + (bande(k * .92, b) ** 1.35) * 620 * vie * (1 - k * .25); x.fillStyle = teinte(k); x.globalAlpha = o * (1 - k * .35); for (const c of [-1, 1]) { x.beginPath(); x.roundRect(960 + c * i * pas - 10, 540 - h / 2, 20, h, 10); x.fill(); } } x.globalAlpha = 1; }

/* ---------- 1. du premier kick au rythme (0 à 16) ---------- */
const RANGS = [['kick', 0], ['clap', 8], ['hat', 10], ['basse', 12], ['air', 14]], posees = new Map(NOTES.map((n) => [n.c + Math.round(n.b * 4), n.v]));
scene(0, 16, (root) => {
  const fond = el('plein fond', root), d = el('d3', root), g = el('g3', d), col = el('colonne', g), X = (i) => i * 110 + Math.floor(i / 4) * 14 - 846, PY = 124;
  const cases = RANGS.flatMap(([c, t0], r) => Array.from({ length: 16 }, (_, i) => ({ c, r, i, e: el('pas', g), t: r ? t0 + Math.abs(i - (t0 % 4) * 4) * .035 : i ? 4 + i * .04 : -.2 })));
  const T = [ligne(root, 'Tout commence par un kick.', 124, 196), ligne(root, 'Puis un rythme.', 124, 196), ligne(root, 'Un clap.', 124, 150), ligne(root, 'Un hi-hat.', 124, 150), ligne(root, 'Une basse.', 124, 150), ligne(root, 'Une mélodie.', 124, 150)]; RANGS.forEach(([c], r) => { if (r) T[r + 1].e.style.color = mele(CANAUX[c].couleur, '#FFFFFF', .25); });
  return (b) => {
    voir(fond, go(b, 3.8, 6, E.io)); const z = go(b, 3.85, 5.1, E.quint), fusion = go(b, 15.2, 15.85, E.quint), m = Math.floor(b / 4), pas = Math.floor(b * 4) % 16; let n = 0; for (const [, t] of RANGS.slice(1)) n += go(b, t - .15, t + .55, E.io);
    const pli = go(b, 4.4, 7.6, E.io) * (1 - fusion), s = lerp(lerp(3 * (1 + (b < 4 ? choc('kick', b, 5) * .05 : 0)), .97 - .07 * pli, z), 1, fusion), cy = lerp(lerp(690, 610, z), 650, clamp(n)) - 540 - n / 2 * PY * s;
    g.style.transform = `translate3d(0,${lerp(cy, 0, fusion)}px,0) rotateX(${26 * pli}deg) rotateY(${(-9 + (b - 8) * .9) * pli}deg) rotateZ(${1.6 * pli}deg) scale(${s}) translateX(${-X(0) * (1 - z)}px)`;
    col.style.left = X(pas) - 57 + 'px'; col.style.top = -62 + 'px'; col.style.height = n * PY + 124 + 'px'; voir(col, go(b, 4, 4.5, E.lin) * (1 - go(b, 15, 15.25, E.lin)));
    for (const { c, r, i, e, t } of cases) {
      const la = go(b, t, t + .55, E.back); if (b < t) { e.style.visibility = 'hidden'; continue; } const v = posees.get(c + (m * 16 + i)), quand = m * 4 + i / 4, coup = v && b >= quand ? Math.exp(-(b - quand) * 4.5) : 0, [bx, a, y1] = BARRES[r], h = (y1 - a) * K0, f = go(b, 15.2 + r * .03, 15.85 + r * .02, E.quint), l = lerp(100, 32.5 * K0, f), hh = lerp(100, h, f), cx = lerp(X(i), (bx - CX) * K0, f), y = lerp(r * PY, ((a + y1) / 2 - CY) * K0, f), couleur = CANAUX[c].couleur;
      e.style.cssText = `left:${cx - l / 2}px;top:${y - hh / 2}px;width:${l}px;height:${hh}px;border-radius:${lerp(16, l / 2, f)}px;visibility:visible;opacity:${v ? 1 : (1 - f) * Math.min(1, la)};transform:scale(${Math.max(0, la) * (1 + coup * .12)});background:${v ? mele(couleur, '#FFFFFF', Math.max(coup * .55, f), v > .6 ? 1 : lerp(.62, 1, Math.max(coup, f))) : `rgba(255,255,255,${Math.floor(i / 4) % 2 ? .07 : .115})`};box-shadow:${coup > .03 ? `0 0 ${90 * coup}px ${mele(couleur, '#FFFFFF', .1, coup * .8)}` : 'none'};`;
    }
    T[0](b, 0, 3.6, [0, 1, 2, 2.5, 3]); T[1](b, 4, 7.6, [0, .5, 1]); T[2](b, 8, 9.6, .12); T[3](b, 10, 11.6, .12); T[4](b, 12, 13.6, .12); T[5](b, 14, 15.2, .12);
  };
});

/* ---------- 2. le logo (16 à 28) ---------- */
const TM = 214; // hauteur du logo à côté du nom
function enseigne(root, haut) {
  const nom = el('nom', root, '<span class="w"><i>Nexus <b>Music</b></i></span>'), t = nom.querySelector('i'), m = logo(root); let gauche = 0, l = 0;
  return { nom, m, get gauche() { return gauche; }, caler: () => { l = nom.offsetWidth; gauche = (W - (TM + 58 + l)) / 2; nom.style.left = gauche + TM + 58 + 'px'; nom.style.top = haut - 106 + 'px'; }, poser: (k, w, o) => {
    const s = lerp(K0, TM / 606, k), x = lerp(960, gauche + TM / 2, k), y = lerp(540, haut, k); m.regler({ x, y, s, ...o }); t.style.transform = `translateX(${(1 - w) * -105}%)`; nom.style.visibility = w <= 0 ? 'hidden' : 'visible'; nom.style.clipPath = `inset(-30px -30px -60px ${Math.max(-30, x + 304 * s + 26 - (gauche + TM + 58))}px)`; } };
}
scene(16, 28.4, (root) => {
  const fond = el('plein fond', root), [, x] = toile(root), ondes = [0, 1].map(() => el('onde', root)), eclair = el('plein', root), br = enseigne(root, 486), a = ligne(root, 'Du premier kick', 74, 636, 'g'), z = ligne(root, 'au morceau fini.', 74, 636, 'g'); eclair.style.background = 'radial-gradient(circle, #fff, rgba(255,255,255,0) 65%)'; a.e.style.color = 'var(--pale)';
  return Object.assign((b) => {
    fond.style.filter = `brightness(${1 + choc('kick', b, 3) * .35})`; const nom = go(b, 18, 19.4, E.quint) * (1 - go(b, 25.6, 26.7, E.quint)), w = go(b, 18.4, 19.7) * (1 - go(b, 25.4, 26.2, E.io)), trait = go(b, 26.7, 27.6, E.quint);
    egaliseur(x, b, lerp(1, .55, nom), go(b, 16, 16.4, E.lin) * lerp(.9, .26, nom) * (1 - go(b, 26.6, 27.3, E.lin)));
    br.poser(nom, w, { jambes: go(b, 16, 17.1), b, vie: go(b, 16.1, 16.6, E.lin) * (1 - trait), ecart: go(b, 26.6, 27.5, E.in) * 1900, trait });
    ondes.forEach((o, i) => { const k = go(b, 16 + i * .25, 18.6 + i * .3, E.out); o.style.width = o.style.height = 300 + k * 2500 + 'px'; o.style.borderWidth = 26 * (1 - k) + 'px'; voir(o, b > 16 + i * .25 ? (1 - k) * .8 : 0); }); voir(eclair, 1 - go(b, 16, 16.9, E.out));
    a(b, 20, 25.2); z(b, 21.5, 25.2);
  }, { caler: () => { br.caler(); a.e.style.right = z.e.style.right = 'auto'; const l = a.e.offsetWidth; a.e.style.left = br.gauche + 'px'; z.e.style.left = br.gauche + l + 22 + 'px'; } });
});

/* ---------- 3. la mélodie (27,5 à 40,4) ---------- */
scene(27.5, 40.5, (root) => {
  const fond = el('plein fond', root), d = el('d3', root), g = el('g3', d), L = 2600, HT = 1130, [c, x] = toile(g, L, HT), PX = 300, RG = 34, X0 = L / 2, Y = (k) => (84 - k) * RG + 8, GAMME = new Set([0, 1, 3, 5, 7, 8, 10]); c.style.cssText = `left:${-L / 2}px;top:${-HT / 2}px`; c.style.borderRadius = '30px';
  const t1 = ligne(root, 'Écris ta mélodie, note par note.', 98, 104), t2 = ligne(root, 'Un accord ? Un seul clic.', 98, 104), notes = NOTES.filter((n) => (n.c === 'air' || n.c === 'accords') && n.b >= 28 && n.b < 45), temps = [...new Set(notes.filter((n) => n.c === 'accords').map((n) => n.b))], parait = new Map(temps.map((t, i) => [t, 34 + i * .4])), haut = new Map(temps.map((t) => [t, Math.max(...notes.filter((n) => n.b === t && n.c === 'accords').map((n) => n.k))]));
  return (b) => {
    voir(fond, 1); const ouvre = go(b, 27.6, 28.7, E.quint), p = go(b, 28.2, 30, E.io), part = go(b, 39.2, 40.3, E.in);
    g.style.transform = `translate3d(0,${205 * p - part * 420}px,${-part * 1500}px) rotateX(${50 * p}deg) rotateZ(${(-7 + (b - 34) * .5) * p}deg) scale(${lerp(1, .98, p)})`; voir(g, 1 - go(b, 39.6, 40.3, E.lin)); c.style.clipPath = `inset(0 ${(1 - ouvre) * 50}% round 30px)`;
    x.fillStyle = '#19191C'; x.fillRect(0, 0, L, HT); for (let k = 52; k <= 84; k++) { const ici = notes.find((n) => n.k === k && b >= n.b && b < n.b + Math.max(.3, n.d) && (n.c === 'air' || b >= parait.get(n.b))); x.fillStyle = GAMME.has(k % 12) ? '#26262A' : '#1B1B1E'; x.fillRect(0, Y(k), L, RG - 1.5); if (ici) { x.fillStyle = mele(CANAUX[ici.c].couleur, '#FFFFFF', .1, .2 * Math.exp(-(b - ici.b) * 1.2)); x.fillRect(0, Y(k), L, RG - 1.5); } if (k % 12 === 8) { x.fillStyle = 'rgba(255,255,255,.05)'; x.fillRect(0, Y(k), L, RG - 1.5); } }
    for (let q = Math.floor((b - 5) * 4); q < (b + 5) * 4; q++) { x.fillStyle = `rgba(255,255,255,${q % 16 ? q % 4 ? .035 : .09 : .24})`; x.fillRect(X0 + (q / 4 - b) * PX - 1, 0, q % 16 ? 2 : 3, HT); }
    for (const n of notes) { const pop = n.c === 'accords' ? go(b, parait.get(n.b), parait.get(n.b) + .5, E.back) : 1; if (b < (parait.get(n.c === 'accords' ? n.b : -1) ?? 0)) continue; const X = X0 + (n.b - b) * PX, l = n.d * PX - 6, joue = b >= n.b && b < n.b + n.d, passe = b >= n.b + n.d, k = b >= n.b ? Math.exp(-(b - n.b) * 2.4) : 0, coul = CANAUX[n.c].couleur; if (X > L || X + l < 0) continue;
      const nx = X + 3, ny = Y(n.k) + 2, nh = RG - 6; x.save(); x.translate(nx, ny + nh / 2); x.scale(clamp(pop, 0, 1.3), clamp(pop, 0, 1.3)); if (joue) { x.shadowColor = coul; x.shadowBlur = 20 + 60 * k; } x.fillStyle = mele(coul, '#FFFFFF', joue ? .25 + .6 * k : .06, passe ? .5 : 1); x.beginPath(); x.roundRect(0, -nh / 2, l, nh, 9); x.fill(); x.restore();
      if (k > .02) { const r = x.createRadialGradient(X0, ny + nh / 2, 0, X0, ny + nh / 2, 190); r.addColorStop(0, mele(coul, '#FFFFFF', .5, k * .75)); r.addColorStop(1, mele(coul, '#FFFFFF', 0, 0)); x.fillStyle = r; x.fillRect(X0 - 190, ny - 180, 380, 390); } }
    x.shadowColor = '#fff'; x.shadowBlur = 26 * ouvre; x.fillStyle = '#fff'; x.fillRect(X0 - 2.5, 0, 5, HT); x.shadowBlur = 0;
    if (b > 32.8 && b < 39.4) { // la main qui pose les accords
      const i = clamp(Math.floor((b - 34 + .4) / .4), 0, temps.length - 1), t = temps[i], prec = temps[Math.max(0, i - 1)], k = i ? go(b, 33.6 + i * .4, 33.6 + i * .4 + .34, E.io) : 1, entre = go(b, 32.8, 33.9, E.io), cx = X0 + (lerp(prec, t, k) - b) * PX + 26 + (1 - entre) * 900, cy = Y(lerp(haut.get(prec), haut.get(t), k)) + 18 + (1 - entre) * 500, dernier = parait.get(t), clic = b >= dernier ? Math.exp(-(b - dernier) * 6) : 0;
      if (cx > X0 + 30) { x.globalAlpha = Math.min(1, entre * 2) * clamp((cx - X0 - 30) / 60) * (1 - go(b, 38.6, 39.2, E.lin)); if (clic > .03) { x.strokeStyle = `rgba(255,255,255,${clic})`; x.lineWidth = 5; x.beginPath(); x.arc(cx, cy, 20 + 90 * (1 - clic), 0, 7); x.stroke(); } x.save(); x.translate(cx, cy); x.scale(3.6 - clic * .5, 4.4 - clic * .6); x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 24; x.beginPath(); for (const [px, py] of [[0, 0], [0, 17], [4.4, 12.9], [7.2, 19.2], [10.2, 17.9], [7.4, 11.7], [13.5, 11.7]]) x.lineTo(px, py); x.closePath(); x.fillStyle = '#fff'; x.fill(); x.shadowBlur = 0; x.strokeStyle = '#0A0A0C'; x.lineWidth = 1.2; x.stroke(); x.restore(); x.globalAlpha = 1; } }
    const voile = x.createLinearGradient(0, 0, 0, 300); voile.addColorStop(0, `rgba(14,14,16,${.9 * p})`); voile.addColorStop(1, 'rgba(14,14,16,0)'); x.fillStyle = voile; x.fillRect(0, 0, L, 300);
    t1(b, 28.8, 33, .14); t2(b, 33.6, 39, .14);
  };
});

/* ---------- 4. la vraie fenêtre (39,6 à 49) ---------- */
/** Grossissement du zoom, d'un seul mouvement de la fenêtre entière jusqu'à la milliseconde. */
const loupe = (b) => { const u = clamp((b - 47) / 8.35); return 2 ** (14.3 * lerp(u, u * u * (3 - 2 * u), .6)); };
scene(39.6, 49, (root) => {
  const fond = el('plein fond', root), d = el('d3', root), g = el('g3', d), f = el('fenetre', g); fond.style.background = 'radial-gradient(circle at 70% 45%, #27272C, #0C0C0E 62%)'; pic('images/fenetre-vide.webp', f); pic('images/fenetre.webp', f).style.display = 'none';
  const clips = lieux.clips.map(({ t, r: [x, y, l, h] }, i) => { const e = el('clip', f); e.style.cssText = `left:${x}px;top:${y + 1}px;width:${l}px;height:${h - 2}px;background-position:${-x}px ${-y - 1}px`; return { e, t: 40.6 + i * .105 }; }), tete = el('tete', f), compteur = el('compteur', f); el('jouer', f); tete.style.top = '131px'; tete.style.height = '708px';
  const t1 = ligne(root, 'Assemble|ton morceau.', 104, 380, 'g'), t2 = ligne(root, 'C’est celui|que tu entends.', 104, 380, 'g'); for (const t of [t1, t2]) t.e.style.left = '104px';
  return (b) => {
    const k = go(b, 39.6, 41.2, E.quint), droit = go(b, 46.6, 47.8, E.io), v = b - 40, px = lieux.x0 + b * lieux.parTemps, cible = [px - 720, 653 - 450], s = loupe(b);
    g.style.transform = `translate3d(${lerp(565 + v * 5, -cible[0] * s, droit)}px,${lerp((1 - k) * 1200 + 10, -cible[1] * s, droit)}px,${(1 - k) * 300}px) rotateX(${lerp(lerp(-34, 8, k), 0, droit)}deg) rotateY(${lerp(-24 + v * .7, 0, droit)}deg) rotateZ(${3 * (1 - droit)}deg) scale(${s})`;
    for (const c of clips) { const a = go(b, c.t, c.t + .7, E.out), r = go(b, c.t, c.t + .75, E.back); c.e.style.transform = `translate3d(0,${(1 - a) * -46}px,${(1 - a) * 190}px) scale(${lerp(1.25, 1, r)})`; voir(c.e, clamp((b - c.t) * 6)); }
    tete.style.left = px - 1 + 'px'; const q = Math.floor(b * 4 + 1e-6), sec = Math.floor(b * 60 / TEMPO); compteur.innerHTML = `${Math.floor(q / 16) + 1}.${Math.floor(q / 4) % 4 + 1}.${q % 4 + 1}<small>0:${String(sec).padStart(2, '0')}</small>`;
    t1(b, 40.7, 43.7); t2(b, 44.2, 46.8); voir(root, b < 48.98 ? 1 : 0);
  };
});

/* ---------- 5. le zoom (48,5 à 56) ---------- */
// Le souffle qui monte, recalculé comme dans musique.cjs : on voit les vrais échantillons du son que l'on entend.
const SR = 48000, montee = (() => { const [a, z] = MONTEES[1], n = Math.round((z - a) * 60 / TEMPO * SR), o = new Float32Array(n); let g = 5, l1 = 0, b1 = 0; const alea = () => { g = (Math.imul(g, 1664525) + 1013904223) | 0; return g / 2147483648; }; let m = 0; for (let i = 0; i < n; i++) { const k = i / n, f = 300 * 2 ** (k * 4.6), c = 2 * Math.sin(Math.PI * Math.min(f, SR / 7) / SR), h = alea() - l1 - b1 * .7; b1 += c * h; l1 += c * b1; o[i] = b1 * k ** 2.2 * Math.min(1, (n - i) / 300); m = Math.max(m, Math.abs(o[i])); } return o.map((v) => v / m); })();
const etages = [montee]; while (etages.at(-1).length > 4000) { const p = etages.at(-1), n = p.length >> 2, o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = Math.max(...[0, 1, 2, 3].map((j) => Math.abs(p[i * 4 + j]))); etages.push(o); }
scene(48.5, 56, (root) => {
  const [, x] = toile(root), textes = [['Zoome.', 49.2, 50.5], ['Encore.', 50.9, 52.3], ['Encore.', 52.6, 53.6]].map(([t, a, z]) => [ligne(root, t, 150, 86), a, z]), fin = ligne(root, 'Jusqu’à la milliseconde.', 150, 86), regle = el('plein', root), trait = el('', regle), nomR = el('', regle); trait.style.cssText = 'position:absolute;top:950px;height:4px;background:#fff;border-radius:2px'; nomR.style.cssText = 'position:absolute;top:968px;left:0;right:0;text-align:center;font-size:52px;font-weight:650;letter-spacing:-.02em';
  const MS = TEMPO / 60000, UNITES = [[4, '1 mesure'], [1, '1 temps'], [.25, '1 pas'], [100 * MS, '100 ms'], [10 * MS, '10 ms'], [MS, '1 ms']], [d0, d1] = MONTEES[1], C = CANAUX;
  return (b) => {
    const G = loupe(b), S = lieux.parTemps * G, gr = Math.min(G, 9) / 9, cible = 55.31, c = cible - (cible - Math.min(b, cible)) * Math.min(1, 90 / S) ** 1.05, muet = go(b, 55.42, 55.6, E.out), X = (t) => 960 + (t - c) * S, bloc = (t0, t1, rang, coul, titre, corps) => { const y = 540 + (rang - PISTES.length) * 486 * gr - 234 * gr, h = 468 * gr, a = Math.max(-40, X(t0)), z = Math.min(W + 40, X(t1)); if (z < 0 || a > W) return; x.fillStyle = mele(coul, '#1E1E21', .52); x.beginPath(); x.roundRect(a, y, z - a, h, 30 * gr); x.fill(); x.save(); x.clip(); x.fillStyle = mele(coul, '#1E1E21', .34); x.fillRect(a, y, z - a, Math.min(16 * G, 100)); corps?.(a, z); x.fillStyle = 'rgba(255,255,255,.92)'; x.font = `600 ${Math.min(11 * G, 52)}px "Segoe UI Variable Text"`; x.fillText(titre, Math.max(a, 0) + Math.min(6 * G, 40), y + Math.min(11 * G, 68)); x.restore(); };
    x.fillStyle = '#17171A'; x.fillRect(0, 0, W, H); for (let i = -3; i <= 3; i++) if (i % 2 === 0) { x.fillStyle = '#1C1C1F'; x.fillRect(0, 540 + (i * 486 - 243) * gr, W, 486 * gr); }
    // le quadrillage s'affine avec le zoom
    let unite = UNITES[0]; for (const u of UNITES) { const e = u[0] * S; if (e < 26) continue; if (e >= 90) unite = u; const o = clamp((e - 26) / 90) * .16, p0 = u[1].endsWith('ms') ? Math.round(cible / u[0]) * u[0] : 0, a = Math.floor((c - 990 / S - p0) / u[0]), z = Math.ceil((c + 990 / S - p0) / u[0]); x.fillStyle = `rgba(255,255,255,${o})`; for (let i = a; i <= z; i++) x.fillRect(X(p0 + i * u[0]) - 1, 0, 2, H); }
    for (const B of BLOCS) if (PISTES.indexOf(B.nom) > PISTES.length - 5) bloc(B.a * 4, B.z * 4, PISTES.indexOf(B.nom), B.couleur, B.nom); for (const M of [MONTEES[0], MONTEES[2]]) bloc(...M, PISTES.length, '#A79C8B', 'Montée');
    bloc(d0, d1, PISTES.length, '#A79C8B', 'Montée', (a, z) => { const m = 540 + 50 * gr, h = 172 * gr * (1 - muet), parPx = (60 / TEMPO * SR) / S; x.fillStyle = x.strokeStyle = '#E9E2D6'; let e = 0; while (e < etages.length - 1 && 4 ** (e + 1) < parPx) e++;
      if (parPx > 1.2) { const l = etages[e], f = 4 ** e; for (let i = Math.floor(Math.max(0, a)); i < Math.min(W, z); i += 2) { const s0 = ((i - 960) / S + c - d0) * 60 / TEMPO * SR / f; let v = 0; for (let q = Math.max(0, Math.floor(s0)); q <= s0 + parPx * 2 / f && q < l.length; q++) v = Math.max(v, Math.abs(l[q])); x.fillRect(i, m - Math.max(1.5, v * h), 2, Math.max(3, v * h * 2)); } }
      else { const s0 = ((0 - 960) / S + c - d0) * 60 / TEMPO * SR, s1 = s0 + W * parPx, px = (s) => (s / SR / 60 * TEMPO + d0 - c) * S + 960; x.lineWidth = 6; x.lineJoin = 'round'; x.beginPath(); for (let s = Math.max(0, Math.floor(s0) - 1); s <= Math.min(montee.length - 1, s1 + 2); s++) x.lineTo(px(s), m - montee[s] * h * 1.1); x.stroke(); const o = clamp((1 / parPx - 5) / 8); if (o > 0) { x.globalAlpha = o; x.fillStyle = '#fff'; for (let s = Math.max(0, Math.floor(s0)); s <= Math.min(montee.length - 1, s1 + 1); s++) { x.beginPath(); x.arc(px(s), m - montee[s] * h * 1.1, 9, 0, 7); x.fill(); } x.globalAlpha = 1; } } });
    if (muet > 0) { x.fillStyle = `rgba(0,0,0,${muet})`; x.fillRect(0, 0, W, H); x.fillStyle = `rgba(255,255,255,${muet})`; x.fillRect(0, 588, W, 5); }
    const tx = X(b); if (tx > -20 && tx < W + 20) { x.shadowColor = '#fff'; x.shadowBlur = 24; x.fillStyle = '#fff'; x.fillRect(tx - 2.5, 0, 5, H); x.shadowBlur = 0; }
    const ombre = x.createLinearGradient(0, 0, 0, 300); ombre.addColorStop(0, 'rgba(12,12,14,.94)'); ombre.addColorStop(.7, 'rgba(12,12,14,.7)'); ombre.addColorStop(1, 'rgba(12,12,14,0)'); x.globalAlpha = go(b, 49, 49.6, E.lin); x.fillStyle = ombre; x.fillRect(0, 0, W, 300); x.save(); x.translate(0, H); x.scale(1, -1); x.fillRect(0, 0, W, 300); x.restore(); x.globalAlpha = 1;
    const l = unite[0] * S; trait.style.width = Math.min(l, 1700) + 'px'; trait.style.left = 960 - Math.min(l, 1700) / 2 + 'px'; nomR.textContent = unite[1]; voir(regle, go(b, 49.2, 49.6, E.lin) * (1 - muet));
    for (const [t, a, z] of textes) t(b, a, z); fin(b, 53.7, 55, .12); voir(root, go(b, 48.7, 48.86, E.lin));
  };
});

/* ---------- 6. un instrument par temps (56 à 64) ---------- */
scene(56, 64, (root) => {
  const pans = TOUR.map(([, nom, couleur], i) => { const e = el('plein', root); e.style.background = `linear-gradient(160deg, ${mele(couleur, '#FFFFFF', .12)}, ${mele(couleur, '#141416', .22)})`; const t = el('ligne', e, `<span class="w"><i>${nom}</i></span>`); t.style.cssText += `;font-size:${nom.length > 10 ? 236 : 270}px;top:352px;color:#121214`; return { e, m: t.querySelector('i') }; });
  const compte = el('compte', root, '<span></span><small>au clavier, à la souris ou en MIDI</small>'); compte.style.color = '#121214'; const nb = compte.firstChild, clavier = el('plein', root), touches = new Map(), LB = 1920 / 21; let i = 0;
  for (let k = 60; k < 96; k++) { if ([1, 3, 6, 8, 10].includes(k % 12)) continue; const e = el('touche', clavier); e.style.cssText = `left:${i * LB + 1.5}px;width:${LB - 3}px;height:330px`; touches.set(k, { e, x: i * LB, noire: false }); i++; }
  for (let k = 61; k < 95; k++) if ([1, 3, 6, 8, 10].includes(k % 12)) { const e = el('touche', clavier); e.style.cssText = `left:${touches.get(k - 1).x + LB - 28}px;width:56px;height:206px;bottom:116px`; touches.set(k, { e, noire: true }); }
  const notes = NOTES.filter((n) => /^tour/.test(n.c));
  return (b) => {
    const t = clamp(Math.floor(b) - 56, 0, 7); pans.forEach(({ e, m }, j) => { const k = go(b, 56 + j, 56.42 + j), s = 100 * (1 - k); e.style.visibility = b < 56 + j || b > 57.5 + j ? 'hidden' : 'visible'; e.style.clipPath = j ? [`inset(0 0 0 ${s}%)`, `inset(${s}% 0 0 0)`, `inset(0 ${s}% 0 0)`, `inset(0 0 ${s}% 0)`][j % 4] : 'none'; m.style.transform = `translateY(${(1 - go(b, 56.02 + j, 56.6 + j)) * 112}%) scale(${1 + (b - 56 - j) * .02})`; });
    nb.textContent = Math.min(95, 12 * (t + 1)) + ' instruments'; compte.style.transform = `scale(${1 + Math.exp(-(b - 56 - t) * 6) * .05})`; compte.style.transformOrigin = '0 50%'; clavier.style.transform = `translateY(${(1 - go(b, 56, 56.8)) * 360}px)`;
    for (const [k, { e, noire }] of touches) { const n = notes.findLast((n) => n.k === k && b >= n.b && b < n.b + n.d + .1), a = n ? Math.exp(-(b - n.b) * 1.5) : 0, coul = TOUR[t][2]; e.style.background = noire ? (n ? mele(coul, '#141416', .25 + .3 * (1 - a)) : 'linear-gradient(#303034, #141416 85%)') : n ? mele(coul, '#FFFFFF', .3 * (1 - a)) : 'linear-gradient(#DCDCE0, #FFFFFF 30%)'; e.style.boxShadow = noire ? '0 10px 18px rgba(0,0,0,.45)' : 'inset 0 -10px 0 rgba(0,0,0,.09)'; e.style.transform = `translateY(${n ? 9 : 0}px)`; }
    root.style.transform = b < 56.4 ? `scale(${1 + (1 - go(b, 56, 56.4)) * .08})` : 'none';
  };
});

/* ---------- 7. la voix, puis ses plugins (64 à 76,2) ---------- */
scene(64, 76.4, (root) => {
  const fond = el('plein fond', root), [, x] = toile(root), chiffres = ['3', '2', '1'].map((c) => el('chiffre', root, `<span>${c}</span>`)), t1 = ligne(root, 'Enregistre ta voix.', 124, 150), t2 = ligne(root, 'Pose tes plugins dessus.', 104, 890), d = el('d3', root), g = el('g3', d);
  const fen = [['vox-fx', 'VOX FX', 740, 812 / 1242, -615, 22, -110, 72.5], ['master', 'MASTER', 740, 832 / 1282, 615, -22, -110, 73.5], ['diapason', 'Diapason', 650, 636 / 922, 0, 0, 90, 73]].map(([n, nom, l, q, px, ry, z, t]) => { const e = el('plugin', g); e.style.cssText = `width:${l}px;height:${l * q}px;left:${-l / 2}px;top:${-l * q / 2}px`; pic(`images/${n}.webp`, e); const eti = el('ligne', root, nom); eti.style.cssText += `;top:790px;font-size:40px;font-weight:650;letter-spacing:-.01em;color:var(--doux);left:${px * .97}px;right:${-px * .97}px`; return { e, eti, px, ry, z, t }; }), PAS = 15, DUREE = 8, voix = (t) => { const i = t / (N.voix.s * TEMPO / 60) * ondeVoix.length; return i < 0 ? 0 : (ondeVoix[Math.floor(i)] ?? 0) / 255; };
  return (b) => {
    x.clearRect(0, 0, W, H); voir(fond, go(b, 66.9, 68.5, E.io)); chiffres.forEach((c, i) => { const k = go(b, 64 + i, 64.5 + i, E.back), z = go(b, 64.75 + i, 65 + i, E.in); c.style.transform = `scale(${lerp(1.7, 1, k) * (1 - z * .3)})`; voir(c, b < 64 + i || b >= 65 + i ? 0 : clamp((b - 64 - i) * 12) * (1 - z)); });
    if (b < 67) { const p = (b - 64) / 3; x.lineWidth = 14; x.strokeStyle = 'rgba(255,255,255,.12)'; x.beginPath(); x.arc(960, 540, 250, 0, 7); x.stroke(); x.strokeStyle = '#E0524D'; x.lineCap = 'round'; x.beginPath(); x.arc(960, 540, 250, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(p)); x.stroke(); }
    const plein = go(b, 66.95, 67.5, E.back), part = go(b, 67.5, 68.15, E.quint), range = go(b, 71.9, 72.8, E.quint), sort = go(b, 75.4, 76.2, E.in), tx = lerp(960, 1330, part), ty = 600;
    if (b > 67.9) { // la voix s'écrit derrière la tête, puis devient une prise posée sur sa piste
      const s = lerp(1, .8, range), y = lerp(ty, 128, range) - sort * 420, dec = (b < 72 ? b : 72) - 68, x0 = (t) => lerp(tx - (dec - t) * 240, 960 + (t - 2) * 330, range), rouge = go(b, 71.95, 72.4, E.lin);
      if (range > .01) { x.globalAlpha = range; x.fillStyle = mele('#CBAE58', '#1E1E21', .5); x.beginPath(); x.roundRect(x0(0) - 30, y - 84, x0(4) - x0(0) + 60, 168, 26); x.fill(); x.globalAlpha = 1; }
      for (let t = 0; t < Math.min(dec, 4); t += PAS / 240) { const X = x0(t); if (X < -20) continue; const h = Math.max(9, voix(t) * 380 * lerp(1, .34, range)), neuf = b < 72 ? Math.exp(-(dec - t) * 3) : 0; x.fillStyle = mele(mele2('#E0524D', '#EBD48E', rouge), '#FFFFFF', neuf * .7); x.beginPath(); x.roundRect(X, y - h / 2, 8 * s, h, 4); x.fill(); } }
    if (b > 66.95) { const r = lerp(lerp(250, 150, plein), 23, part) * (1 + (b < 67.5 ? 0 : force('rim', b) * .1)) * (1 - range); if (part > .5) { x.fillStyle = `rgba(255,255,255,${(part - .5) * 2 * (1 - range)})`; x.fillRect(tx + 12, ty - 230, 5, 460); } if (r > .5) { x.fillStyle = '#E0524D'; x.beginPath(); x.arc(lerp(960, tx + 14, part), lerp(540, ty - 250, part), r, 0, 7); x.fill(); } }
    fen.forEach(({ e, eti, px, ry, z, t }, i) => { const k = go(b, t, t + 1.1, E.expo); voir(eti, go(b, t + .3, t + .8, E.lin) * (1 - go(b, 75.1, 75.4, E.lin))); tf(e, { x: px * lerp(1.9, 1, k), y: -28 + (1 - k) * 760 + Math.sin(b * 1.1 + i) * 7 + sort * 900, z: z + (1 - k) * 500, ry: ry + (1 - k) * -ry * 1.6, rx: (1 - k) * -30 + sort * 30, o: clamp((b - t) * 5) }); });
    t1(b, 67, 71.4, .18); t2(b, 73.8, 75, .12);
  };
});
function mele2(a, b, k) { const x = rvb(a), y = rvb(b); return '#' + x.map((v, i) => Math.round(lerp(v, y[i], k)).toString(16).padStart(2, '0')).join(''); }

/* ---------- 8. la table de mixage (76 à 84,4) ---------- */
scene(75.9, 84.5, (root) => {
  const fond = el('plein fond', root), d = el('d3', root), g = el('g3', d), ids = ['kick', 'clap', 'hat', 'basse', 'accords', 'nappe', 'air', 'cloches', 'choeur', 'tout'], noms = ['Kick', 'Clap', 'Hi-hat', '808', 'Accords', 'Nappe', 'Mélodie', 'Célesta', 'Chœur', 'Master'], T = [['Règle chaque son.', 76.4, 79.6], ['Isole la batterie.', 80, 81.6], ['Remets tout.', 82, 83.6]].map(([t, a, z]) => [ligne(root, t, 116, 92), a, z]);
  const voies = ids.map((id, i) => { const couleur = CANAUX[id]?.couleur ?? '#F5F5F7', e = el('voie', g, `<div class="teinte" style="background:${couleur}"></div><div class="titre">${noms[i]}</div>${id === 'tout' ? '' : '<div class="ms" style="left:27px">M</div><div class="ms s" style="left:83px">S</div>'}<div class="rail" style="left:38px"><i></i></div><div class="rail" style="left:107px"><i style="background:${couleur}"></i></div><div class="bouton"></div>`); e.style.left = -875 + i * 176 + (id === 'tout' ? 14 : 0) + 'px'; e.style.top = '-250px'; const [a, z] = e.querySelectorAll('.rail i'); a.style.background = 'linear-gradient(0deg, #55AB98 0 55%, #CBAE58 82%, #D9736A)'; return { id, e, niveau: a, vol: z, bouton: e.querySelector('.bouton'), s: e.querySelector('.s'), base: [.8, .72, .6, .66, .62, .55, .82, .5, .6, .8][i] }; }), DEPART = [.45, .5, .35, .9, .3, .75, .5, .25, .4, .8];
  return (b) => {
    const seul = go(b, 80, 80.15, E.lin) * (1 - go(b, 82, 82.15, E.lin)), fin = go(b, 83.55, 84.35, E.in);
    g.style.transform = `translate3d(${(b - 80) * -6}px,${70 - fin * 20}px,0) rotateX(${14 * (1 - fin)}deg) rotateY(${(-5 + (b - 76) * 1.2) * (1 - fin)}deg) scale(.945) scaleY(${1 - fin * .985})`;
    voies.forEach(({ id, e, niveau, vol, bouton, s, base }, i) => { const k = go(b, 75.95 + i * .07, 77 + i * .07), bat = i < 3, h = lerp(DEPART[i], base, go(b, 77 + (i * 7 % 10) * .24, 77.7 + (i * 7 % 10) * .24, E.spring)), v = (id === 'tout' ? force('tout', b) : force(id, b)) ** 1.3; e.style.transform = `translateY(${(1 - k) * 900}px)`; voir(e, bat || id === 'tout' ? 1 : 1 - seul * .72);
      niveau.style.clipPath = `inset(${(1 - clamp(v * (id === 'tout' ? .95 : .55 + base * .5))) * 100}% 0 0 0)`; vol.style.height = 460 * h + 'px'; bouton.style.top = 160 + 460 * (1 - h) - 15 + 'px'; if (s) { const on = bat && seul > .5; s.style.background = on ? '#CBAE58' : ''; s.style.color = on ? '#141416' : ''; s.style.transform = `scale(${1 + (bat ? Math.exp(-Math.abs(b - 80.05) * 7) : 0) * .25})`; } });
    for (const [t, a, z] of T) t(b, a, z, .12);
  };
});

/* ---------- 9. l'export (84 à 92) ---------- */
scene(84.1, 92, (root) => {
  const fond = el('plein fond', root), [, x] = toile(root), carte = el('carte', root, '<div class="vignette"></div><div class="fichier"></div><div class="taille"></div>'), [vign, y] = toile(carte.querySelector('.vignette'), 168, 168), nomF = carte.querySelector('.fichier'), taille = carte.querySelector('.taille'), t1 = ligne(root, 'Exporte.', 150, 130), t2 = ligne(root, 'En WAV ou en MP3.', 104, 210), pc = el('ligne', root), NB = 96; pc.style.cssText += ';top:850px;font-size:62px;font-weight:650;color:var(--pale);font-variant-numeric:tabular-nums'; void vign;
  const h = Array.from({ length: NB }, (_, i) => Math.max(...Array.from({ length: 10 }, (_, j) => ondeMorceau[i * 10 + j] / 255)));
  return (b) => {
    x.clearRect(0, 0, W, H); const av = go(b, 85, 88, E.io), serre = go(b, 88, 88.8, E.quint), c = go(b, 88.35, 89.2, E.back), fin = go(b, 91.3, 91.95, E.quint);
    if (serre < 1) h.forEach((v, i) => { const k = go(b, 84.15 + Math.abs(i - NB / 2) * .009, 85 + Math.abs(i - NB / 2) * .009, E.back), fait = clamp(av * NB - i), X = lerp(960 + (i - NB / 2 + .5) * 16.6, 960 - 352 + (i - NB / 2) * .8, serre), l = lerp(10, 2, serre), hh = Math.max(8, v ** 1.7 * 440 * k * lerp(1, .22, serre) * (1 + (fait > 0 && fait < 1 ? .15 : 0))); x.globalAlpha = 1 - go(b, 88.55, 88.8, E.lin); x.fillStyle = mele(PALETTE[(i * 5) % 9], '#FFFFFF', fait, lerp(.75, 1, fait)); x.beginPath(); x.roundRect(X - l / 2, 560 - hh / 2, l, hh, l / 2); x.fill(); }); x.globalAlpha = 1;
    pc.textContent = Math.round(av * 100) + ' %'; voir(pc, go(b, 84.9, 85.2, E.lin) * (1 - go(b, 87.9, 88.2, E.lin)));
    const mp3 = b >= 90; carte.style.transform = `scale(${lerp(.6, 1, c) * (1 - fin * .97) * (1 + (mp3 ? Math.exp(-(b - 90) * 6) * .05 : 0))})`; voir(carte, clamp((b - 88.35) * 5)); nomF.textContent = 'Mon morceau.' + (mp3 ? 'mp3' : 'wav'); taille.textContent = mp3 ? '0:43 · 1,7 Mo' : '0:43 · 12 Mo';
    y.clearRect(0, 0, 168, 168); y.fillStyle = teinte(mp3 ? .55 : .02); for (let i = 0; i < 13; i++) { const hh = 12 + h[i * 7 + 4] ** 1.2 * 92; y.beginPath(); y.roundRect(24 + i * 9.4, 84 - hh / 2, 6, hh, 3); y.fill(); }
    t1(b, 84.3, 87.8); t2(b, 88.5, 91.2, .14);
  };
});

/* ---------- 10. la fin (92 à 100) ---------- */
scene(92, 101.2, (root) => {
  const fond = el('plein fond', root), [, x] = toile(root), onde = el('onde', root), eclair = el('plein', root), br = enseigne(root, 470), puce = el('puce', root, '<svg viewBox="0 0 24 24" fill="#fff"><path d="M3 5.300l7.500-1v7.200H3zM11.500 4.150 21 2.800v8.700h-9.500zM3 12.500h7.500v7.200l-7.500-1zM11.500 12.500H21v8.700l-9.500-1.350z"/></svg><span>Pour Windows</span>'), note = el('ligne', root, 'La musique de cette vidéo a été composée dans Nexus Music.'); note.style.cssText += ';top:968px;font-size:31px;font-weight:500;letter-spacing:-.005em;color:var(--pale)'; eclair.style.background = 'radial-gradient(circle, #fff, rgba(255,255,255,0) 65%)';
  return Object.assign((b) => {
    const nom = go(b, 93, 94.4, E.quint), w = go(b, 93.4, 94.7); fond.style.filter = `brightness(${1 + choc('kick', b, 1.6) * .4})`; egaliseur(x, b, lerp(1, .7, nom), go(b, 92, 92.4, E.lin) * lerp(.9, .3, nom)); br.poser(nom, w, { jambes: go(b, 92, 93), b, vie: go(b, 92.1, 92.6, E.lin) });
    const k = go(b, 92, 94.8, E.out); onde.style.width = onde.style.height = 300 + k * 2500 + 'px'; onde.style.borderWidth = 26 * (1 - k) + 'px'; voir(onde, (1 - k) * .8); voir(eclair, 1 - go(b, 92, 93, E.out));
    const p = go(b, 95, 96.1, E.back); puce.style.left = 960 - puce.offsetWidth / 2 + 'px'; puce.style.top = '660px'; puce.style.transform = `translateY(${(1 - p) * 40}px) scale(${.8 + p * .2})`; voir(puce, clamp((b - 95) * 4)); voir(note, go(b, 96.2, 97.2, E.lin)); voir(root, 1 - go(b, 99, 100.6, E.io));
  }, { caler: () => br.caler() });
});

/* ---------- départ ---------- */
window.seek = (s) => { const b = s * TEMPO / 60; for (const { de, a, root, draw } of scenes) { const ici = b >= de && b < a; root.style.display = ici ? '' : 'none'; if (ici) draw(b); } };
await document.fonts.ready; const lost = []; await Promise.all(images.map((i) => i.decode().catch(() => lost.push(i.src)))); for (const { draw, root } of scenes) { root.style.display = ''; draw.caler?.(); }
window.seek(0); window.ready = { seconds: FIN * 60 / TEMPO + .35, images: images.length, lost };
if (!location.search.includes('fabrique')) { stage.style.transform = `scale(${Math.min(innerWidth / W, innerHeight / H)})`; const son = new Audio('musique.wav'); son.controls = true; son.style.cssText = 'position:fixed;left:20px;bottom:20px;z-index:9'; document.body.append(son); const tour = () => { window.seek(son.currentTime); requestAnimationFrame(tour); }; tour(); }
