// Paroles du morceau : un texte enregistré avec le projet, où chaque rime se surligne de la couleur que l'on veut.
import { $, creer, icone } from './ui.js';
import { etat, quand, ecrireParoles } from './modele.js';
import { t } from './langue.js';
import { cmd } from './systeme.js';
import { colorier, motSous, suivreTexte } from './surligner.js';

const COULEURS_RIMES = ['#F2C94C', '#F2994A', '#EB6A6A', '#E07BB5', '#A78BFA', '#6FA8F5', '#45C1C4', '#6BC47D'];
let texte, dessous, libre, stylo = null, passe = [], futur = [], dernier = 0, connues = null; // stylo : une couleur, 'gomme', ou rien
const paroles = () => etat.projet.paroles;

/* ---------- affichage ---------- */
/** Les couleurs sont dessinées derrière le texte, avec les mêmes mots au même endroit. */
function peindre() {
  const { texte: s, marques } = paroles(), l = []; let i = 0;
  for (const m of marques) { if (m.a > i) l.push(s.slice(i, m.a)); l.push(creer('mark', { style: `--c:${m.c}` }, s.slice(m.a, m.b))); i = m.b; } dessous.replaceChildren(...l, `${s.slice(i)}\n`);
}
function montrerStylo() {
  for (const b of $('#couleurs-rimes').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.couleur === stylo)); $('#panneau-paroles').classList.toggle('au-stylo', !!stylo);
}
const choisirStylo = (c) => { stylo = c; montrerStylo(); };
function afficher() { if (!texte) return; const { texte: s } = paroles(); if (texte.value !== s) texte.value = s; peindre(); }

/* ---------- écrire ---------- */
const instant = () => ({ ...paroles(), s: texte.selectionStart, e: texte.selectionEnd });
/** Retient l'état d'avant ; ce que l'on tape d'une traite s'annule d'un coup. */
function retenir(avant, suite = false) { const n = performance.now(); if (!suite || n - dernier > 700 || !passe.length) { passe.push(avant); if (passe.length > 300) passe.shift(); } dernier = suite ? n : 0; futur = []; }
const poser = (p) => { ecrireParoles({ texte: p.texte, marques: p.marques }); connues = paroles(); };
function revenir(de, vers) { const p = de.pop(); if (!p) return; vers.push(instant()); dernier = 0; poser(p); afficher(); texte.setSelectionRange(p.s, p.e); }
let avantFrappe = null;
function ecrit() {
  const avant = avantFrappe ?? instant(); avantFrappe = null; const s = texte.value; if (s === avant.texte) return; retenir(avant, true); if (stylo) choisirStylo(null);
  poser({ texte: s, marques: suivreTexte(avant.marques, avant.texte, s, texte.selectionEnd) }); peindre();
}

/* ---------- surligner ---------- */
/** Colorie un passage, sans les espaces de ses bords. `bascule` : déjà de cette couleur, il la perd. */
function surligner(a, b, couleur, bascule = false) {
  const { texte: s, marques } = paroles(); while (a < b && /\s/.test(s[a])) a++; while (b > a && /\s/.test(s[b - 1])) b--; if (a >= b) return false;
  let c = couleur === 'gomme' ? null : couleur; if (bascule && marques.some((m) => m.c === c && m.a <= a && m.b >= b)) c = null;
  const l = colorier(marques, a, b, c, s.length); if (JSON.stringify(l) === JSON.stringify(marques)) return true; retenir(instant()); poser({ texte: s, marques: l }); peindre(); return true;
}
/** Un mot est choisi : la couleur s'y pose. Sinon elle reste en main, et chaque mot cliqué la prend. */
function prendre(couleur) {
  const a = texte.selectionStart, b = texte.selectionEnd; if (a !== b && surligner(a, b, couleur)) { texte.setSelectionRange(b, b); choisirStylo(null); } else choisirStylo(stylo === couleur ? null : couleur); texte.focus({ preventScroll: true });
}
function clique(e) {
  if (!stylo || e.button) return; const a = texte.selectionStart, b = texte.selectionEnd; if (a !== b) { surligner(a, b, stylo); if (e.detail < 2) texte.setSelectionRange(b, b); return; }
  const m = e.detail < 2 ? motSous(paroles().texte, a) : null; if (m) surligner(...m, stylo, true);
}

/* ---------- panneau ---------- */
const garderSelection = (e) => e.preventDefault(); // le texte garde sa sélection quand on clique sur une couleur
function barre() {
  const point = (c, i) => creer('button', { class: 'rime', style: `--c:${c}`, 'data-couleur': c, 'aria-pressed': c === stylo, 'aria-label': t('Couleur {n}', { n: i + 1 }), 'data-aide': 'Surligner : choisis des mots puis une couleur, ou une couleur puis clique sur les mots', onmousedown: garderSelection, onclick: () => prendre(c) });
  libre = creer('input', { type: 'color', value: libre?.value ?? '#C98BFF', tabindex: '-1', 'aria-hidden': true }); libre.addEventListener('change', () => { autre.style.setProperty('--c', libre.value); autre.dataset.couleur = libre.value; prendre(libre.value); });
  const autre = creer('button', { class: 'rime autre', style: `--c:${libre.value}`, 'aria-pressed': false, 'aria-label': t('Autre couleur…'), 'data-aide': 'Choisir une autre couleur', html: icone('plus'), onmousedown: garderSelection, onclick: () => libre.click() });
  $('#couleurs-rimes').replaceChildren(...COULEURS_RIMES.map(point), creer('span', { class: 'autre-couleur' }, autre, libre), creer('i', { class: 'trait' }), creer('button', { class: 'rond', 'data-couleur': 'gomme', 'aria-pressed': stylo === 'gomme', 'aria-label': t('Effacer une couleur'), 'data-aide': 'Enlever la couleur des mots choisis', html: icone('gomme'), onmousedown: garderSelection, onclick: () => prendre('gomme') })); montrerStylo();
}
export function ouvrirParoles() { afficher(); requestAnimationFrame(() => { if (!paroles().texte) texte.focus({ preventScroll: true }); }); }
export const quitterParoles = () => choisirStylo(null);
export function installerParoles() {
  texte = $('#texte-paroles'); dessous = $('#rimes'); barre(); afficher(); connues = paroles();
  texte.addEventListener('beforeinput', (e) => { if (e.inputType === 'historyUndo' || e.inputType === 'historyRedo') { e.preventDefault(); return e.inputType === 'historyUndo' ? revenir(passe, futur) : revenir(futur, passe); } avantFrappe ??= instant(); });
  texte.addEventListener('input', ecrit); texte.addEventListener('mouseup', (e) => setTimeout(() => clique(e))); // la sélection est à jour juste après
  texte.addEventListener('keydown', (e) => {
    const c = e.key.toLowerCase(); if (e.key === 'Escape') { if (stylo) choisirStylo(null); else texte.blur(); }
    else if (cmd(e) && c === 'z') (e.shiftKey ? revenir(futur, passe) : revenir(passe, futur)); else if (cmd(e) && c === 'y') revenir(futur, passe); else return; e.preventDefault(); e.stopPropagation();
  });
  $('#feuille').addEventListener('mousedown', (e) => { if (e.target.id === 'feuille') { e.preventDefault(); texte.focus(); texte.setSelectionRange(texte.value.length, texte.value.length); } });
  quand('projet', () => { if (paroles() !== connues) { connues = paroles(); passe = []; futur = []; choisirStylo(null); } afficher(); }); quand('langue', barre);
}
