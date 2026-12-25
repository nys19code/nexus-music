// Petites pièces d'interface partagées : menus, boutons rotatifs, dialogues, infobulles.
import { borne, COULEURS } from './modele.js';
import { t } from './langue.js';
import { C, melange } from './theme.js';
import { touches } from './systeme.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const icone = (n, c = '') => `<svg class="ic ${c}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
export function creer(balise, attributs = {}, ...enfants) {
  const e = document.createElement(balise);
  for (const [k, v] of Object.entries(attributs)) if (k === 'html') e.innerHTML = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k.startsWith('aria-') && typeof v === 'boolean') e.setAttribute(k, String(v)); else if (v === true) e.setAttribute(k, ''); else if (v !== false && v != null) e.setAttribute(k, k === 'data-aide' ? t(v) : v);
  e.append(...enfants.filter((x) => x != null)); return e;
}

const etouffer = (e) => { e.preventDefault(); e.stopPropagation(); };
/** À la fin d'un glisser : le relâcher ne doit pas compter comme un clic. */
export function sansClic() { addEventListener('click', etouffer, { capture: true, once: true }); setTimeout(() => removeEventListener('click', etouffer, true)); }

/** Appelle fn tout le long du trajet de la souris : un geste rapide ne saute rien. */
export function trajet(a, b, fn, ecart = 7) { const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / ecart)); for (let i = 1; i <= n; i++) fn({ x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n }); }

/* ---------- menus ---------- */
let ouvert = null;
export function fermerMenu(rendre = false) { if (!ouvert) return; const o = ouvert; ouvert = null; o.boite.remove(); o.ancre?.setAttribute?.('aria-expanded', 'false'); if (rendre) o.ancre?.focus?.(); o.boite.quandFerme?.(); }
function montrer(boite, ancre) {
  document.body.append(boite);
  const r = ancre.getBoundingClientRect(), b = boite.getBoundingClientRect(); let y = r.bottom + 6; if (y + b.height > innerHeight - 8) y = Math.max(8, r.top - 6 - b.height);
  boite.style.left = `${borne(r.left, 8, innerWidth - b.width - 8)}px`; boite.style.top = `${y}px`;
  ouvert = { boite, ancre }; ancre.setAttribute?.('aria-expanded', 'true'); cacherBulle();
}
// Échap ferme ce qui est ouvert, même si le clavier est resté ailleurs.
addEventListener('keydown', (e) => { if (e.key !== 'Escape' || !ouvert || ouvert.boite.contains(e.target)) return; etouffer(e); ouvert.boite.echap?.(); fermerMenu(true); }, true);
/** Ancre à la place de la souris, pour un clic droit. */
export const souris = (e) => { const r = { left: e.clientX, right: e.clientX, top: e.clientY, bottom: e.clientY - 4 }; return { getBoundingClientRect: () => r }; };
/** Petite fenêtre de réglages accrochée à un bouton ou à la souris. */
export function fiche(ancre, titre, ...contenu) {
  const meme = ouvert?.ancre === ancre; fermerMenu(); if (meme) return null; const boite = creer('div', { class: 'menu fiche', role: 'dialog', 'aria-label': titre }, creer('h3', {}, titre), ...contenu); montrer(boite, ancre);
  boite.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); fermerMenu(true); } if (e.key !== ' ' || e.target.matches('input:not([type=range]), button')) e.stopPropagation(); }); return boite;
}
/** Une ligne « nom, curseur, valeur » pour une fiche. Double-clic : valeur de départ. */
export function curseur({ nom, min, max, pas = .01, depart, lire, ecrire, finir, texte }) {
  const valeur = creer('output'), i = creer('input', { type: 'range', min, max, step: pas, 'aria-label': nom }), montrerValeur = () => { valeur.textContent = texte(lire()); i.style.setProperty('--p', (lire() - min) / (max - min || 1)); };
  i.value = lire(); montrerValeur(); i.addEventListener('input', () => { ecrire(+i.value); montrerValeur(); }); i.addEventListener('change', () => finir()); i.addEventListener('dblclick', () => { ecrire(depart); i.value = depart; montrerValeur(); finir(); });
  return creer('label', { class: 'ligne-curseur' }, creer('span', {}, nom), i, valeur);
}
/** Lignes : { nom, raccourci, faire, coche, couleur, danger, inactif }, '-' pour un trait, { couleurs, choisie, faire } pour une palette. */
export function menu(ancre, lignes) {
  const meme = ouvert?.ancre === ancre; fermerMenu(); if (meme) return;
  const boite = creer('div', { class: 'menu', role: 'menu' });
  for (const l of lignes.filter(Boolean)) {
    if (l === '-') boite.append(creer('hr'));
    else if (l.couleurs) boite.append(creer('div', { class: 'palette' }, ...COULEURS.map((c, i) => creer('button', { role: 'menuitem', 'aria-label': t('Couleur {n}', { n: i + 1 }), style: `--c:${c}`, 'aria-current': c === l.choisie, onclick: () => { fermerMenu(); l.faire(c); } }))));
    else boite.append(creer('button', { role: 'menuitem', class: l.danger ? 'danger' : null, disabled: !!l.inactif, 'aria-current': !!l.coche, onclick: () => { fermerMenu(); l.faire(); } }, l.couleur ? creer('i', { style: `--c:${l.couleur}` }) : null, creer('span', {}, l.nom), l.raccourci ? creer('kbd', {}, touches(l.raccourci)) : null));
  }
  montrer(boite, ancre);
  boite.addEventListener('keydown', (e) => {
    const b = $$('button:not(:disabled)', boite), i = b.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); b[(i + (e.key === 'ArrowDown' ? 1 : -1) + b.length) % b.length].focus(); }
    if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); fermerMenu(true); }
    e.stopPropagation();
  });
  (boite.querySelector('[aria-current=true]') ?? boite.querySelector('button'))?.focus({ preventScroll: true });
}
addEventListener('pointerdown', (e) => { if (ouvert && !ouvert.boite.contains(e.target) && !ouvert.ancre.contains?.(e.target)) fermerMenu(); }, true);
addEventListener('resize', () => fermerMenu());

/* ---------- infobulles ---------- */
let bulle = null, attente = 0;
export function cacherBulle() { clearTimeout(attente); bulle?.remove(); bulle = null; }
export function montrerBulle(cible, texte) {
  cacherBulle(); bulle = creer('div', { class: 'bulle' }, texte); document.body.append(bulle);
  const r = cible.getBoundingClientRect(), b = bulle.getBoundingClientRect(); let y = r.bottom + 8; if (y + b.height > innerHeight - 6) y = r.top - b.height - 8;
  bulle.style.left = `${borne(r.left + r.width / 2 - b.width / 2, 6, innerWidth - b.width - 6)}px`; bulle.style.top = `${y}px`;
}
document.addEventListener('pointerover', (e) => { const c = e.target.closest?.('[data-aide]'); if (!c || e.buttons) return; clearTimeout(attente); if (bulle) montrerBulle(c, c.dataset.aide); else attente = setTimeout(() => c.isConnected && montrerBulle(c, c.dataset.aide), 480); });
document.addEventListener('pointerout', (e) => { const c = e.target.closest?.('[data-aide]'); if (c && !c.contains(e.relatedTarget) && !c.dataset.tourne) cacherBulle(); });
document.addEventListener('pointerdown', () => cacherBulle(), true);
for (const b of document.querySelectorAll('button[data-aide]:not([aria-label])')) if (!b.textContent.trim()) b.setAttribute('aria-label', b.dataset.aide);

/** Ce que les automations font des boutons ; rempli par automation-vue.js. */
export const automates = { valeur: () => undefined, existe: () => false, texte: () => '' };
/** Relie une commande à ce qu'elle règle : un clic droit dessus propose alors une automation. */
export function lier(e, cible, nom) { if (cible) { e.dataset.cible = cible; e.dataset.nom = nom; } else delete e.dataset.cible; e.classList.toggle('automatise', !!cible && automates.existe(cible)); return cible ? automates.valeur(cible) : undefined; }

/* ---------- bouton rotatif ---------- */
/** Glisser vers le haut ou le bas, molette, flèches ; double-clic pour revenir à la valeur de départ. */
/** `reel`, s'il est donné : la valeur vraiment entendue, quand autre chose que la main la déplace. `cible` : ce qu'une automation peut régler. */
export function rotatif({ nom, min, max, depart, lire, ecrire, finir, texte, reel, cible }) {
  const e = creer('div', { class: 'rotatif', role: 'slider', tabindex: 0, 'aria-label': nom, 'aria-valuemin': min, 'aria-valuemax': max, html: '<svg viewBox="0 0 32 32"><path class="fond"/><path class="arc"/><path class="ajout"/><line/></svg>' });
  const pt = (a, r) => { const x = (a - 90) * Math.PI / 180; return `${16 + r * Math.cos(x)} ${16 + r * Math.sin(x)}`; };
  const arc = (a, b) => { if (a > b) [a, b] = [b, a]; return b - a < .5 ? '' : `M${pt(a, 13)}A13 13 0 ${b - a > 180 ? 1 : 0} 1 ${pt(b, 13)}`; };
  const angle = (v) => -135 + 270 * (v - min) / (max - min);
  $('.fond', e).setAttribute('d', arc(-135, 135));
  const dessiner = () => { const joue = cible ? lier(e, cible(), nom) : undefined, v = joue === undefined || e.dataset.tourne ? lire() : min + joue * (max - min), a = angle(v); $('.arc', e).setAttribute('d', arc(angle(min < 0 ? 0 : min), a)); if (reel) $('.ajout', e).setAttribute('d', arc(a, angle(reel()))); const [x1, y1] = pt(a, 4).split(' '), [x2, y2] = pt(a, 9.5).split(' '), l = $('line', e); l.setAttribute('x1', x1); l.setAttribute('y1', y1); l.setAttribute('x2', x2); l.setAttribute('y2', y2); e.setAttribute('aria-valuenow', v.toFixed(2)); e.setAttribute('aria-valuetext', texte(v)); e.dataset.aide = t('{nom} : {valeur}', { nom, valeur: texte(v) }); };
  const mettre = (v, fin) => { ecrire(borne(v, min, max)); dessiner(); montrerBulle(e, texte(lire())); if (fin) finir(); };
  let y0, v0, minuterie;
  e.addEventListener('pointerdown', (ev) => { if (ev.button) return; ev.preventDefault(); e.focus({ preventScroll: true }); e.setPointerCapture(ev.pointerId); y0 = ev.clientY; v0 = lire(); e.dataset.tourne = 1; });
  e.addEventListener('pointermove', (ev) => { if (!e.dataset.tourne) return; let v = v0 + (y0 - ev.clientY) / (ev.shiftKey ? 600 : 150) * (max - min); if (Math.abs(v - depart) < (max - min) * .015) v = depart; mettre(v); });
  const lacher = () => { if (e.dataset.tourne) { delete e.dataset.tourne; cacherBulle(); finir(); } };
  e.addEventListener('pointerup', lacher); e.addEventListener('pointercancel', lacher);
  e.addEventListener('dblclick', () => mettre(depart, true));
  e.addEventListener('wheel', (ev) => { ev.preventDefault(); ev.stopPropagation(); mettre(lire() - Math.sign(ev.deltaY) * (max - min) / 40); clearTimeout(minuterie); minuterie = setTimeout(finir, 400); }, { passive: false });
  e.addEventListener('keydown', (ev) => { const s = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[ev.key]; if (s) { ev.preventDefault(); ev.stopPropagation(); mettre(lire() + s * (max - min) / 40, true); } });
  e.dessiner = dessiner; dessiner(); return e;
}

/* ---------- dialogue et renommage ---------- */
export function dialogue(titre, texte, boutons) {
  return new Promise((ok) => {
    const d = creer('dialog', { class: 'dialogue' }, creer('h2', {}, titre), creer('p', {}, texte), creer('div', { class: 'boutons' }, ...boutons.map(([nom, valeur, principal]) => creer('button', { class: principal ? 'principal' : 'petit', autofocus: !!principal, onclick: () => { d.returnValue = valeur; d.close(); } }, nom))));
    d.addEventListener('close', () => { ok(d.returnValue || null); d.remove(); }); document.body.append(d); d.showModal();
  });
}
/** Remplace un texte par un champ le temps de le renommer. */
export function renommer(cible, valeur, finir, nom = t('Nouveau nom')) {
  const i = creer('input', { class: 'renommer', maxlength: 60, 'aria-label': nom }); i.value = valeur; let fait = false;
  const fin = (garder) => { if (fait) return; fait = true; const v = i.value.trim(); i.replaceWith(cible); if (garder && v && v !== valeur) finir(v); };
  cible.replaceWith(i); i.focus(); i.select();
  i.addEventListener('blur', () => fin(true)); for (const t of ['pointerdown', 'click', 'dblclick']) i.addEventListener(t, (e) => e.stopPropagation());
  i.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') fin(true); if (e.key === 'Escape') fin(false); });
}
let effacerAvis = 0;
export function avis(texte) { $('.avis')?.remove(); const a = creer('div', { class: 'avis', role: 'status' }, texte); document.body.append(a); clearTimeout(effacerAvis); effacerAvis = setTimeout(() => a.remove(), 4200); }

/** Mélange une couleur avec le fond des panneaux ; sert aux dessins des toiles. */
export const teinte = (hex, force, fond = C.panneau) => melange(hex, fond, force);
