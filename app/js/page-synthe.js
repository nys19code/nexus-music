// La page d'un synthé : ses sons à gauche, quatre macros, l'onde en direct, et ses réglages en deux volets.
import { SONS, FAMILLES_SYNTHE, sonParId } from './sons.js';
import { montre } from './instruments-perso.js';
import { CHOIX, course, position, depuis, estSynthe, origine, reglee, valeur, valeurs, reglerSynthe, macros, macro, reglerMacro, retouche, division, RECETTES } from './synthe.js';
import { canalActif, valider, borne } from './modele.js';
import { $, $$, creer, icone, rotatif, montrerBulle, cacherBulle } from './ui.js';
import { ouvert } from './panneaux.js';
import { ecouter, placer, enSon } from './bibliotheque.js';
import { decibels } from './decibels.js';
import { t, nombre } from './langue.js';

let moteur, boite, cle = '', volet = 'principal', sale = true; const actuel = () => { const c = canalActif(); return estSynthe(c) ? c : null; };

/* ---------- ce que disent les boutons ---------- */
const pourcent = (v) => t('{n} %', { n: Math.round(v * 100) }), signe = (v) => (v > 0 ? '+' : '') + pourcent(v), rond = (v) => nombre(v >= 100 ? Math.round(v) : v >= 10 ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100);
const hertz = (v) => (v < 1000 ? t('{n} Hz', { n: rond(v) }) : t('{n} kHz', { n: rond(v / 1000) })), duree = (v) => (v < 1 ? t('{n} ms', { n: Math.round(v * 1000) }) : t('{n} s', { n: rond(v) })), entier = (v) => (v > 0 ? `+${v}` : `${v}`);
const TEXTES = {
  octave: entier, voix: (v) => `${v}`, desaccord: (v) => t('{n} centièmes', { n: rond(v) }), accord: (v) => t(Math.abs(v) > 1 ? '{n} demi-tons' : '{n} demi-ton', { n: entier(v) }), coupure: hertz, resonance: (v) => pourcent(v / 24), ouvre: (v) => pourcent(position('ouvre', v)), monteF: duree, chuteF: duree, a: duree, d: duree, r: duree,
  vitesse: (v, c) => (c && reglee(c, 'cale') ? t(division(v)[1]) : hertz(v)), glisse: duree, vibrato: (v) => pourcent(v / 60), brillance: signe,
};
const texte = (n, v, c) => (TEXTES[n] ?? pourcent)(v, c);
export const dire = texte;
const cible = (champ) => () => { const c = actuel(); return c && `canal:${c.id}:${champ}`; };

/* ---------- les commandes ---------- */
function apres() { moteur.synchroniser(); sale = true; }
/** Un bouton de réglage. Le petit arc clair montre jusqu'où une macro l'emmène. */
function bouton(n, titre) {
  const [min, max] = course(n), r = rotatif({ cible: cible(`s.${n}`), nom: t(titre), min, max, depart: position(n, origine(actuel(), n)), texte: (x) => texte(n, depuis(n, x), actuel()), lire: () => { const c = actuel(); return c ? position(n, reglee(c, n)) : min; }, reel: () => { const c = actuel(); return c ? position(n, valeur(c, n)) : min; }, ecrire: (x) => { const c = actuel(); if (!c) return; reglerSynthe(c, n, Math.abs(x - position(n, origine(c, n))) < 1e-6 ? origine(c, n) : depuis(n, x)); apres(); }, finir: () => valider('melange') });
  return creer('div', { class: 'reglage', 'data-reglage': n }, r, creer('span', {}, t(titre)));
}
function deCanal(champ, titre, min, max, depart, dire) { return creer('div', { class: 'reglage', 'data-reglage': champ }, rotatif({ cible: cible(champ), nom: t(titre), min, max, depart, texte: dire, lire: () => actuel()?.[champ] ?? depart, ecrire: (v) => { const c = actuel(); if (c) { c[champ] = v; moteur.synchroniser(); } }, finir: () => valider('melange') }), creer('span', {}, t(titre))); }
function choix(n, nom) { const s = creer('select', { 'data-choix': n, 'aria-label': t(nom) }, ...Object.entries(CHOIX[n]).map(([v, x]) => creer('option', { value: v }, t(x)))); s.addEventListener('change', () => { const c = actuel(); if (c) { reglerSynthe(c, n, s.value); apres(); valider('melange'); } s.blur(); }); return s; }
function coche(n, nom, aide) { return creer('button', { class: 'coche', 'data-coche': n, 'data-aide': aide, onclick: (e) => { const c = actuel(); if (c) { reglerSynthe(c, n, !reglee(c, n)); apres(); valider('melange'); } e.currentTarget.blur(); } }, t(nom)); }
const carte = (titre, entete, ...corps) => creer('section', { class: 'carte', 'aria-label': t(titre) }, creer('header', {}, creer('h3', {}, t(titre)), ...entete), creer('div', { class: 'boutons-synthe' }, ...corps));
const toile = (id, aide) => creer('canvas', { id, ...(aide ? { 'data-aide': aide } : { 'aria-hidden': true }) });

const VOLETS = {
  principal: () => [
    carte('Filtre', [], toile('courbe-filtre', 'Glisse le point : à droite plus clair, en haut plus de résonance'), bouton('coupure', 'Coupure'), bouton('resonance', 'Résonance'), bouton('ouvre', 'Ouverture')),
    carte('Enveloppe', [], toile('courbe-volume'), bouton('a', 'Attaque'), bouton('d', 'Déclin'), bouton('s', 'Maintien'), bouton('r', 'Relâche')),
    carte('Effets', [], bouton('sature', 'Saturation'), bouton('choeur', 'Chorus'), bouton('echo', 'Écho'), bouton('reverb', 'Réverb'), bouton('brillance', 'Brillance')),
    carte('Jeu', [coche('mono', 'Mono', 'Une seule note à la fois : idéal pour les basses et les glissades')], bouton('octave', 'Octave'), bouton('glisse', 'Glissé'), bouton('vibrato', 'Vibrato')),
    carte('Sortie', [], deCanal('volume', 'Volume', 0, 1.25, 1, (v) => decibels(v)), deCanal('pan', 'Position', -1, 1, 0, (v) => (Math.abs(v) < .01 ? t('centre') : t(v < 0 ? '{n} % à gauche' : '{n} % à droite', { n: Math.round(Math.abs(v) * 100) })))),
  ],
  avance: () => [
    carte('Oscillateur 1', [choix('forme1', 'Forme de l’oscillateur 1')], bouton('voix', 'Voix'), bouton('desaccord', 'Désaccord'), bouton('largeur', 'Largeur')),
    carte('Oscillateur 2', [choix('forme2', 'Forme de l’oscillateur 2')], bouton('accord', 'Accord'), bouton('niveau2', 'Niveau')),
    carte('Matière', [], bouton('sub', 'Sub'), bouton('souffle', 'Souffle'), bouton('metal', 'Métal')),
    carte('Mouvement', [choix('cible', 'Ce qui bouge'), choix('allure', 'Allure du mouvement'), coche('cale', 'Calé', 'Suit le tempo du morceau')], bouton('vitesse', 'Vitesse'), bouton('force', 'Force')),
    carte('Mouvement du filtre', [choix('filtre', 'Sorte de filtre')], bouton('monteF', 'Montée'), bouton('chuteF', 'Descente')),
  ],
};

/* ---------- les sons à gauche ---------- */
async function prendre(s) { const c = actuel(); if (!c || c.son === s.id) return; await placer(enSon(s), c, false); if (!moteur.enLecture) ecouter(enSon(s), true); }
function liste() {
  const l = creer('nav', { class: 'presets', 'aria-label': t('Sons du synthé') }); for (const f of FAMILLES_SYNTHE) { const sons = SONS.filter((s) => s.synthe && s.famille === f && montre(s)); if (sons.length) l.append(creer('h3', {}, t(f)), ...sons.map((s) => creer('button', { 'data-preset': s.id, style: `--c:${s.couleur}`, onclick: (e) => { e.currentTarget.blur(); prendre(s); } }, t(s.nom)))); } return l;
}
function choisirVolet(v) { volet = v; cle = ''; dessinerSynthe(); }

/** Construit la page quand le son change ; sinon, remet seulement les boutons à leur place. */
export function dessinerSynthe() {
  const c = actuel(); if (!c || !ouvert('instrument')) return; const s = sonParId(c.son);
  if (!$('.presets', boite)) boite.replaceChildren(liste(), creer('div', { class: 'corps-synthe' })); const neuve = `${c.id}/${c.son}/${volet}`;
  if (neuve !== cle) {
    const change = !cle.startsWith(`${c.id}/${c.son}/`); cle = neuve;
    $('.corps-synthe', boite).replaceChildren(
      creer('div', { class: 'tete-synthe' }, creer('section', { class: 'carte macros', 'aria-label': t('Macros') }, ...macros(c.son).map(([nom], i) => creer('div', { class: 'reglage', 'data-macro': i }, rotatif({ cible: cible(`m.${i}`), nom: t(nom), min: -1, max: 1, depart: 0, texte: signe, lire: () => { const x = actuel(); return x ? macro(x, i) : 0; }, ecrire: (v) => { const x = actuel(); if (x) { reglerMacro(x, i, v); apres(); suivre(); } }, finir: () => valider('melange') }), creer('span', {}, t(nom))))),
        creer('section', { class: 'ecran' }, toile('onde-synthe'), creer('b', {}, t(s.nom)), creer('small', {}, t(s.famille)))),
      creer('div', { class: 'volets' }, creer('div', { class: 'bascule', role: 'tablist', 'aria-label': t('Réglages du synthé') }, ...[['principal', 'Principal'], ['avance', 'Avancé']].map(([v, n]) => creer('button', { role: 'tab', 'aria-selected': volet === v, 'data-volet': v, onclick: () => choisirVolet(v) }, t(n)))), creer('span', { class: 'pousse' }), creer('button', { class: 'petit', id: 'son-origine', 'data-aide': 'Remet tous les boutons de ce synthé comme au départ', onclick: () => { const x = actuel(); if (!x) return; x.synthe = {}; apres(); valider('melange'); } }, t('Son d’origine'))),
      creer('div', { class: 'cartes' }, ...VOLETS[volet]()));
    brancherFiltre(); for (const b of $$('[data-preset]', boite)) b.setAttribute('aria-pressed', b.dataset.preset === c.son); if (change) { const b = $(`[data-preset="${c.son}"]`, boite), l = $('.presets', boite), y = b ? b.offsetTop - l.offsetTop : l.scrollTop; if (y < l.scrollTop || y > l.scrollTop + l.clientHeight - 40) l.scrollTop = y - l.clientHeight / 2; }
  }
  boite.style.setProperty('--c', c.couleur); suivre(); sale = true; animer();
}
/** Remet boutons, listes et coches d'accord avec le canal. */
function suivre() {
  const c = actuel(); if (!c) return; for (const r of $$('.rotatif', boite)) if (!r.dataset.tourne) r.dessiner();
  for (const s of $$('[data-choix]', boite)) s.value = reglee(c, s.dataset.choix); for (const b of $$('[data-coche]', boite)) b.setAttribute('aria-pressed', reglee(c, b.dataset.coche)); $('#son-origine', boite).disabled = !retouche(c);
}
export function oublier() { cle = ''; boite.replaceChildren(); }

/* ---------- les dessins ---------- */
function preparer(e) { const l = e.clientWidth, h = e.clientHeight, d = devicePixelRatio; if (!l) return null; if (e.width !== Math.round(l * d) || e.height !== Math.round(h * d)) { e.width = Math.round(l * d); e.height = Math.round(h * d); } const x = e.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, l, h); const s = getComputedStyle(e); x.lineJoin = 'round'; x.lineCap = 'round'; return { x, l, h, c: s.color, gris: s.borderTopColor }; }
function tracer({ x, h, c }, points, plein = true) { x.beginPath(); points.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.strokeStyle = c; x.lineWidth = 1.8; x.stroke(); if (!plein) return; x.lineTo(points.at(-1)[0], h); x.lineTo(points[0][0], h); x.closePath(); x.globalAlpha = .16; x.fillStyle = c; x.fill(); x.globalAlpha = 1; }
const HARMONIQUES = { sine: (n) => +(n === 1), triangle: (n) => (n % 2 ? (n % 4 === 1 ? 1 : -1) / (n * n) : 0), sawtooth: (n) => (n % 2 ? 1 : -1) / n, square: (n) => (n % 2 ? 1 / n : 0) };
const formes = new Map();
/** Un cycle d'une forme d'onde, sur 256 points. */
function cycle(nom) {
  let l = formes.get(nom); if (l) return l; l = new Float32Array(256); const h = HARMONIQUES[nom] ?? ((n) => (nom === 'verre' ? { 1: 1, 4: .32, 7: .14 }[n] ?? 0 : nom === 'tirettes' ? [1, .9, .7, .5, 0, .35, 0, .3][n - 1] ?? 0 : Math.abs(Math.sin(Math.PI * n * (nom === 'puls12' ? .125 : .25))) / n));
  for (let i = 0; i < 256; i++) for (let n = 1; n <= 24; n++) l[i] += h(n) * Math.sin(Math.PI * 2 * n * i / 256); const m = Math.max(...l.map(Math.abs)); for (let i = 0; i < 256; i++) l[i] /= m; formes.set(nom, l); return l;
}
const direct = new Float32Array(2048);
function dessinerOnde(c, V) {
  const g = preparer($('#onde-synthe', boite)); if (!g) return false; const { x, l, h, gris } = g, y0 = h / 2 + 8, haut = h * .36; x.strokeStyle = gris; x.lineWidth = 1; x.beginPath(); x.moveTo(0, y0); x.lineTo(l, y0); x.stroke(); const a = moteur.ecran(c.id); let fort = 0; if (a) { a.getFloatTimeDomainData(direct); for (const v of direct) if (Math.abs(v) > fort) fort = Math.abs(v); }
  if (fort > .002) { let d = 0; while (d < 1000 && !(direct[d] <= 0 && direct[d + 1] > 0)) d++; if (d === 1000) d = 0; const n = 900, k = haut / Math.max(fort, .12); tracer(g, Array.from({ length: Math.floor(l / 1.5) }, (_, i) => { const j = d + i * 1.5 / l * n, q = Math.floor(j); return [i * 1.5, y0 - (direct[q] + (direct[q + 1] - direct[q]) * (j - q)) * k]; }), false); return true; }
  const A = cycle(V.forme1), B = cycle(V.forme2), r = 2 ** (V.accord / 12), pts = []; let m = .001; for (let i = 0; i <= l; i += 1.5) { const p = i / l * 3, v = Math.tanh((A[Math.floor(p * 256) % 256] + V.niveau2 * .75 * B[Math.floor(p * r * 256) % 256] + V.sub * .7 * Math.sin(Math.PI * p)) * (1 + V.sature * 3)); m = Math.max(m, Math.abs(v)); pts.push([i, v]); } g.x.globalAlpha = .55; tracer(g, pts.map(([i, v]) => [i, y0 - v / m * haut * .72]), false); return false;
}
const FREQ = Float32Array.from({ length: 100 }, (_, i) => 30 * (18000 / 30) ** (i / 99)), M = new Float32Array(100), P = new Float32Array(100); let sonde = null;
function dessinerFiltre(c, V) {
  const e = $('#courbe-filtre', boite), g = e && preparer(e); if (!g) return; const { x, l, h, gris } = g; if (sonde?.context !== moteur.ctx) sonde = moteur.ctx.createBiquadFilter(); const n = RECETTES[c.son].raide ? 2 : 1; sonde.type = V.filtre; sonde.frequency.value = V.coupure; sonde.Q.value = V.filtre === 'bandpass' ? .5 + V.resonance / 3 : V.resonance / n; sonde.getFrequencyResponse(FREQ, M, P);
  x.strokeStyle = gris; x.lineWidth = 1; for (const f of [100, 1000, 10000]) { const a = Math.log(f / 30) / Math.log(600) * l; x.beginPath(); x.moveTo(a, 0); x.lineTo(a, h); x.stroke(); } const y = (m) => borne(h * .48 - 20 * Math.log10(Math.max(1e-5, m ** n)) * h / 62, 2, h + 6); tracer(g, [...M].map((m, i) => [i / 99 * l, y(m)]));
  const px = borne(Math.log(V.coupure / 30) / Math.log(600) * l, 5, l - 5), py = borne(h * .48 - V.resonance / 24 * h * .4, 5, h - 5); x.beginPath(); x.arc(px, py, 4.5, 0, 7); x.fillStyle = '#fff'; x.fill(); x.lineWidth = 1.5; x.strokeStyle = 'rgb(0 0 0 / .35)'; x.stroke();
}
function dessinerVolume(V) { const e = $('#courbe-volume', boite), g = e && preparer(e); if (!g) return; const { l, h } = g, part = (n) => .06 + .94 * position(n, V[n]), a = part('a') * l * .27, d = part('d') * l * .27, r = part('r') * l * .3, tenu = Math.max(6, l - a - d - r), y = (v) => h - 3 - v * (h - 9), courbe = (x0, n, de, vers) => Array.from({ length: 13 }, (_, i) => { const k = i / 12, u = (1 - Math.exp(-3.6 * k)) / (1 - Math.exp(-3.6)); return [x0 + n * k, y(de + (vers - de) * u)]; }); tracer(g, [...courbe(1, a, 0, 1), ...courbe(1 + a, d, 1, V.s), ...courbe(1 + a + d + tenu, r - 2, V.s, 0)]); }
/** Le point du filtre se tire à la souris : la coupure et la résonance d'un seul geste. */
function brancherFiltre() {
  const e = $('#courbe-filtre', boite); if (!e) return; let tient = false; const viser = (ev) => { const c = actuel(); if (!c) return; const r = e.getBoundingClientRect(), f = 30 * 600 ** borne((ev.clientX - r.left) / r.width, 0, 1), q = borne((r.height * .48 - (ev.clientY - r.top)) / (r.height * .4), 0, 1) * 24; reglerSynthe(c, 'coupure', +borne(f, 40, 18000).toPrecision(4)); reglerSynthe(c, 'resonance', Math.round(q * 10) / 10); apres(); suivre(); montrerBulle(e, `${hertz(reglee(c, 'coupure'))} · ${pourcent(q / 24)}`); };
  e.addEventListener('pointerdown', (ev) => { if (ev.button) return; ev.preventDefault(); e.setPointerCapture(ev.pointerId); e.dataset.tourne = 1; tient = true; viser(ev); }); e.addEventListener('pointermove', (ev) => tient && viser(ev)); const fin = () => { if (!tient) return; tient = false; delete e.dataset.tourne; cacherBulle(); valider('melange'); }; e.addEventListener('pointerup', fin); e.addEventListener('pointercancel', fin);
}
let boucle = 0, sonnait = false;
/** Redessine l'onde tant que la page est ouverte ; au repos, rien n'est recalculé. */
function animer() {
  if (boucle) return; const image = () => {
    boucle = 0; const c = actuel(); if (!c || !ouvert('instrument') || !$('#onde-synthe', boite)) return; boucle = requestAnimationFrame(image); if (document.hidden || (!sale && !sonnait && !moteur.voix.size)) return;
    const V = valeurs(c); sonnait = dessinerOnde(c, V); if (sale) { dessinerFiltre(c, V); dessinerVolume(V); } sale = false;
  }; boucle = requestAnimationFrame(image);
}

export function installerSynthe(m) { moteur = m; boite = $('#synthe'); new ResizeObserver(() => { sale = true; animer(); }).observe(boite); }
