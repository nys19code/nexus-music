// Channel rack, piano roll, table de mixage, bibliothèque, plugins, instruments, paroles : les ouvrir, les fermer, les déplacer. Un panneau est accroché à un bord ou flotte au-dessus de la playlist.
import { $, $$, creer, cacherBulle, fermerMenu, sansClic } from './ui.js';
import { borne } from './modele.js';

const NOMS = ['rack', 'piano', 'mixeur', 'biblio', 'plugins', 'instruments', 'instrument', 'paroles'], LIEUX = ['bas', 'gauche', 'droite', 'libre'], SEPARE = 8, CENTRE_MIN = 420, L_MIN = 340, H_MIN = 230, APPROCHE = 60;
// cote : largeur sur un bord (nulle : selon la fenêtre) ; x, y, l, h : place quand il flotte
const DEPART = { rack: { lieu: 'bas', cote: null, x: 40, y: 60, l: 960, h: 390 }, piano: { lieu: 'bas', cote: null, x: 70, y: 90, l: 1000, h: 470 }, mixeur: { lieu: 'bas', cote: null, x: 60, y: 80, l: 980, h: 400 },
  biblio: { lieu: 'droite', cote: null, x: 100, y: 40, l: 460, h: 560 }, plugins: { lieu: 'droite', cote: 340, x: 120, y: 50, l: 360, h: 460 }, instruments: { lieu: 'droite', cote: 340, x: 140, y: 60, l: 380, h: 560 }, instrument: { lieu: 'libre', cote: 620, x: 170, y: 360, l: 900, h: 390 }, paroles: { lieu: 'droite', cote: 400, x: 160, y: 40, l: 460, h: 600 } };
const MESURES = { instrument: [560, 330] }, GABARITS = { simple: { l: 900, h: 390, mini: [560, 330] }, synthe: { l: 1040, h: 620, mini: [600, 420] } }; let gabarit = 'simple'; // taille minimale d'un panneau qui flotte, quand elle est particulière
let lu = {}; try { lu = JSON.parse(localStorage.getItem('panneaux')) ?? {}; } catch { /* illisible : places de départ */ }
const places = Object.fromEntries(NOMS.map((n) => { const p = { ...DEPART[n] }, v = lu[n] ?? {}; if (LIEUX.includes(v.lieu)) p.lieu = v.lieu; for (const c of ['cote', 'x', 'y', 'l', 'h']) if (Number.isFinite(v[c])) p[c] = v[c]; return [n, p]; }));
let part = borne(Number.isFinite(lu.part) ? lu.part : .55, .22, .78), grand = null, dessus = 10, atelier, suites;
const ouverts = new Set(), panneau = (n) => $(`#panneau-${n}`), garder = () => localStorage.setItem('panneaux', JSON.stringify({ ...places, instrument: { ...places.instrument, ...places.instrument.tailles?.simple, ...(gabarit === 'simple' ? { l: places.instrument.l, h: places.instrument.h, x: places.instrument.x, y: places.instrument.y } : {}), tailles: undefined }, part }));

/** La page d'un synthé demande plus de place que celle d'un instrument simple : quand elle flotte, elle garde une taille pour chacune. */
export function gabaritInstrument(sorte) {
  if (sorte === gabarit) return; const p = places.instrument; (p.tailles ??= {})[gabarit] = { l: p.l, h: p.h, x: p.x, y: p.y }; gabarit = sorte; const g = GABARITS[sorte], v = p.tailles[sorte]; MESURES.instrument = g.mini;
  if (v) Object.assign(p, v); else { const bas = p.y + p.h; p.l = g.l; p.h = g.h; p.y = Math.max(0, bas - g.h); } if (ouverts.has('instrument')) disposer();
}
export const ouvert = (nom) => ouverts.has(nom);
export const etatPanneaux = () => ({ ouverts: [...ouverts], grand, places: structuredClone(places), part });
const occupant = (lieu, sauf) => (lieu === 'libre' ? undefined : NOMS.find((n) => n !== sauf && ouverts.has(n) && places[n].lieu === lieu));
const cote = (n) => places[n].cote ?? (n === 'biblio' ? borne(Math.round(atelier.clientWidth * .31), 330, 440) : borne(Math.round(atelier.clientWidth * .48), 480, 740));

/** Place chaque panneau dans la fenêtre. */
export function disposer() {
  const L = atelier.clientWidth, H = atelier.clientHeight; if (!L) return; const g = occupant('gauche'), d = occupant('droite'), b = occupant('bas');
  let lg = g ? Math.max(300, cote(g)) : 0, ld = d ? Math.max(300, cote(d)) : 0; const reste = L - CENTRE_MIN - (g ? SEPARE : 0) - (d ? SEPARE : 0); if (lg + ld > reste) { const k = Math.max(0, reste) / (lg + ld); lg = Math.floor(lg * k); ld = Math.floor(ld * k); }
  atelier.style.gridTemplate = `"gauche sg haut sd droite" minmax(0, ${b ? 1 - part : 1}fr) "gauche sg sb sd droite" ${b ? SEPARE : 0}px "gauche sg bas sd droite" minmax(0, ${b ? part : 0}fr) / ${lg}px ${g ? SEPARE : 0}px minmax(0, 1fr) ${d ? SEPARE : 0}px ${ld}px`;
  for (const n of NOMS) {
    const e = panneau(n), p = places[n], flotte = p.lieu === 'libre' && grand !== n; e.hidden = !ouverts.has(n); e.classList.toggle('flotte', flotte); e.classList.toggle('grand', grand === n); e.style.gridArea = flotte || grand === n ? 'auto' : p.lieu;
    if (flotte) { const [lm, hm] = MESURES[n] ?? [L_MIN, H_MIN]; p.l = borne(p.l, lm, L); p.h = borne(p.h, hm, H); p.x = borne(p.x, 0, L - p.l); p.y = borne(p.y, 0, H - p.h); } situer(n, flotte);
    e.inert = !!grand && grand !== n; $('.agrandir', e).setAttribute('aria-pressed', grand === n);
  }
  $('#haut').inert = !!grand; for (const [lieu, n] of [['bas', b], ['gauche', g], ['droite', d]]) { const s = $(`#separateur-${lieu}`); s.hidden = !n || !!grand; }
  $$('#pied [data-onglet]').forEach((x) => x.setAttribute('aria-pressed', ouverts.has(x.dataset.onglet)));
}
function situer(n, flotte = true) { const s = panneau(n).style, p = places[n]; for (const [c, v] of [['left', p.x], ['top', p.y], ['width', p.l], ['height', p.h]]) s[c] = flotte ? `${Math.round(v)}px` : ''; }
function devant(n) { if (places[n].lieu === 'libre') panneau(n).style.zIndex = ++dessus; else panneau(n).style.zIndex = ''; }
function changer() { disposer(); suites.change(); }

/** Ouvre un panneau à sa place ; celui qui occupait déjà ce bord se ferme. */
export function ouvrir(nom) {
  if (grand !== nom) grand = null; const nouveau = !ouverts.has(nom), autre = occupant(places[nom].lieu, nom); if (nouveau && autre) retirer(autre);
  ouverts.add(nom); devant(nom); changer(); if (nouveau) suites.ouvre(nom);
}
function retirer(nom) { if (!ouverts.delete(nom)) return; if (grand === nom) grand = null; suites.ferme(nom); }
export function fermer(nom) { retirer(nom); changer(); }
export function toutFermer() { NOMS.forEach(retirer); changer(); }
export function basculer(nom) { if (ouverts.has(nom) && (!grand || grand === nom)) fermer(nom); else ouvrir(nom); }
/** Pour les essais et les captures : ouvre ces panneaux, à leur place de départ ou à celles données. */
export function placer(noms, lieux = {}) { toutFermer(); gabarit = 'simple'; MESURES.instrument = GABARITS.simple.mini; delete places.instrument.tailles; for (const n of NOMS) Object.assign(places[n], DEPART[n], lieux[n] ? { lieu: lieux[n] } : {}); noms.forEach(ouvrir); }
/** Remet exactement les panneaux qui étaient ouverts à un moment donné. */
export function retablir(noms) { for (const n of NOMS) if (!noms.includes(n)) retirer(n); for (const n of noms) if (!ouverts.has(n)) ouvrir(n); changer(); }

/** Accroche un panneau à un bord ; s'il est pris, les deux échangent leur place. */
function accrocher(nom, lieu, ancien, etaitOuvert) {
  const autre = occupant(lieu, nom); places[nom].lieu = lieu;
  if (autre && !etaitOuvert && ancien === lieu) retirer(autre); else if (autre) { const pris = ancien === lieu || occupant(ancien, autre); places[autre].lieu = pris ? 'libre' : ancien; devant(autre); }
  devant(nom); garder(); changer();
}

/* ---------- déplacer ---------- */
/** Bord visé par la souris, en coordonnées de l'atelier. */
function bordVise(x, y) { const L = atelier.clientWidth, H = atelier.clientHeight, d = { gauche: x, droite: L - x, bas: H - y }, [lieu, ecart] = Object.entries(d).sort((a, b) => a[1] - b[1])[0]; return ecart < APPROCHE ? lieu : null; }
function montrerBord(nom, lieu) {
  const e = $('#bord'); e.hidden = !lieu; if (!lieu) return; const c = lieu === 'bas' ? 0 : Math.min(places[nom].cote ?? cote(nom), atelier.clientWidth - CENTRE_MIN);
  Object.assign(e.style, lieu === 'bas' ? { left: '0', right: '0', top: `${(1 - part) * 100}%`, width: '' } : { top: '0', width: `${c}px`, left: lieu === 'gauche' ? '0' : 'auto', right: lieu === 'droite' ? '0' : 'auto' });
}
/** Suit la souris après un appui sur l'en-tête du panneau ou sur son bouton en bas. */
function saisir(nom, e, bouton = false) {
  if (e.button || e.pointerType === 'touch') return; const x0 = e.clientX, y0 = e.clientY, source = e.currentTarget, id = e.pointerId; let g = null;
  const commencer = () => {
    g = { avant: structuredClone(places), ouverts: [...ouverts], grand, etaitOuvert: ouverts.has(nom), ancien: places[nom].lieu, vise: null }; const a = atelier.getBoundingClientRect(), r = g.etaitOuvert ? panneau(nom).getBoundingClientRect() : null, p = places[nom], flottait = p.lieu === 'libre' && !grand; grand = null;
    p.l = Math.min(p.l, a.width); g.dx = bouton || !r ? p.l / 2 : flottait ? x0 - r.left : borne((x0 - r.left) / r.width * p.l, 30, p.l - 90); g.dy = bouton || !r ? 22 : borne(y0 - r.top, 8, 40); g.a = a;
    p.lieu = 'libre'; if (!g.etaitOuvert) ouvrir(nom); fermerMenu(); cacherBulle(); document.documentElement.classList.add('deplace'); source.setPointerCapture(id); devant(nom); suivre(x0, y0); changer();
  };
  const suivre = (x, y) => { const p = places[nom]; p.x = borne(x - g.a.left - g.dx, 0, g.a.width - p.l); p.y = borne(y - g.a.top - g.dy, 0, Math.max(0, g.a.height - p.h)); situer(nom); g.vise = bordVise(x - g.a.left, y - g.a.top); montrerBord(nom, g.vise); };
  const bouger = (a) => { if (!g) { if (Math.hypot(a.clientX - x0, a.clientY - y0) < 6) return; commencer(); } suivre(a.clientX, a.clientY); };
  const finir = (garde) => {
    for (const [t, f] of ecoutes) removeEventListener(t, f, true); if (!g) return; document.documentElement.classList.remove('deplace'); $('#bord').hidden = true; if (source.hasPointerCapture(id)) source.releasePointerCapture(id);
    sansClic();
    if (!garde) { for (const n of NOMS) Object.assign(places[n], g.avant[n]); retablir(g.ouverts); grand = g.grand; changer(); } else if (g.vise) accrocher(nom, g.vise, g.ancien, g.etaitOuvert); else { garder(); changer(); }
  };
  const ecoutes = [['pointermove', bouger], ['pointerup', () => finir(true)], ['pointercancel', () => finir(false)], ['blur', (a) => { if (a.target === window) finir(false); }], ['keydown', (a) => { if (g && a.key === 'Escape') { a.preventDefault(); a.stopPropagation(); finir(false); } }]];
  for (const [t, f] of ecoutes) addEventListener(t, f, true);
}

/* ---------- changer la taille ---------- */
/** Un panneau flottant s'étire par ses bords et ses coins. */
function etirer(nom, bords, e) {
  if (e.button) return; e.preventDefault(); e.stopPropagation(); const s = e.currentTarget, x0 = e.clientX, y0 = e.clientY, [lm, hm] = MESURES[nom] ?? [L_MIN, H_MIN], d = { ...places[nom] }, L = atelier.clientWidth, H = atelier.clientHeight; s.setPointerCapture(e.pointerId); devant(nom);
  const suivre = (a) => {
    const p = places[nom], dx = a.clientX - x0, dy = a.clientY - y0;
    if (bords.includes('e')) p.l = borne(d.l + dx, lm, L - d.x); if (bords.includes('s')) p.h = borne(d.h + dy, hm, H - d.y);
    if (bords.includes('o')) { p.x = borne(d.x + dx, 0, d.x + d.l - lm); p.l = d.x + d.l - p.x; } if (bords.includes('n')) { p.y = borne(d.y + dy, 0, d.y + d.h - hm); p.h = d.y + d.h - p.y; }
    situer(nom); suites.change();
  };
  s.addEventListener('pointermove', suivre); s.addEventListener('lostpointercapture', () => { s.removeEventListener('pointermove', suivre); garder(); }, { once: true });
}
/** Les barres entre la playlist et les panneaux accrochés. */
function separateur(lieu) {
  const s = $(`#separateur-${lieu}`), mettre = (v) => { if (lieu === 'bas') part = borne(v, .22, .78); else places[occupant(lieu)].cote = borne(Math.round(v), 300, atelier.clientWidth - CENTRE_MIN); changer(); };
  s.addEventListener('pointerdown', (e) => {
    s.setPointerCapture(e.pointerId); const r = atelier.getBoundingClientRect(), suivre = (a) => mettre(lieu === 'bas' ? (r.bottom - a.clientY) / r.height : (lieu === 'gauche' ? a.clientX - r.left : r.right - a.clientX) - SEPARE / 2);
    s.addEventListener('pointermove', suivre); s.addEventListener('lostpointercapture', () => { s.removeEventListener('pointermove', suivre); garder(); }, { once: true });
  });
  s.addEventListener('dblclick', () => { if (lieu === 'bas') part = .55; else places[occupant(lieu)].cote = null; changer(); garder(); });
  s.addEventListener('keydown', (e) => { const d = { bas: { ArrowUp: .04, ArrowDown: -.04 }, gauche: { ArrowRight: 24, ArrowLeft: -24 }, droite: { ArrowLeft: 24, ArrowRight: -24 } }[lieu][e.key]; if (d) { e.preventDefault(); e.stopPropagation(); mettre((lieu === 'bas' ? part : cote(occupant(lieu))) + d); garder(); } });
}

/** `ouvre` et `ferme` reçoivent le nom du panneau ; `change` est appelé après chaque nouvelle disposition. */
export function installerPanneaux(s) {
  suites = s; atelier = $('#atelier'); ['bas', 'gauche', 'droite'].forEach(separateur);
  for (const nom of NOMS) {
    const e = panneau(nom), entete = $('.outils', e);
    entete.addEventListener('pointerdown', (a) => { if (!a.target.closest('button, input, select, label, .pas-a-pas')) saisir(nom, a); });
    entete.addEventListener('dblclick', (a) => { if (a.target.closest('button, input, select, label, .pas-a-pas')) return; grand = null; const autre = occupant(DEPART[nom].lieu, nom); if (autre) retirer(autre); Object.assign(places[nom], DEPART[nom]); devant(nom); garder(); changer(); });
    e.addEventListener('pointerdown', () => devant(nom), true); $('.agrandir', e).addEventListener('click', () => { grand = grand === nom ? null : nom; changer(); }); $('.fermer', e).addEventListener('click', () => fermer(nom));
    for (const b of ['n', 's', 'e', 'o', 'ne', 'no', 'se', 'so']) e.append(creer('i', { class: 'poignee', 'data-bord': b, 'aria-hidden': true, onpointerdown: (a) => etirer(nom, b, a) }));
    const bouton = $(`#pied [data-onglet=${nom}]`); if (!bouton) continue; bouton.addEventListener('click', () => basculer(nom)); bouton.addEventListener('pointerdown', (a) => saisir(nom, a, true)); // la page d'un instrument s'ouvre depuis lui
  }
  new ResizeObserver(() => changer()).observe(atelier); disposer();
}
