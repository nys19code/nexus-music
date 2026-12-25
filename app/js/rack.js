// Channel rack : une ligne par son, un bouton par pas.
import { etat, quand, signaler, valider, motifActif, canalActif, notesDe, enPas, pasDe, basculerPas, longueur, supprimerCanal, identifiant, borne, PAS, RACINE, MESURE } from './modele.js';
import { t } from './langue.js';
import { $, $$, creer, icone, menu, souris, rotatif, renommer, teinte, trajet } from './ui.js';
import { clicDroit } from './systeme.js';

const pourcent = (v) => t('{n} %', { n: Math.round(v * 100) });
const cote = (v) => (Math.abs(v) < .01 ? t('centre') : t(v < 0 ? '{n} % à gauche' : '{n} % à droite', { n: Math.round(Math.abs(v) * 100) }));
let boite, moteur, actions, force = false, largeur = 40, tete, dernier = -1;

export function installerRack(m, a) {
  moteur = m; actions = a; boite = $('#rack .grille-rack');
  quand('projet canaux motif mesures langue', construire);
  quand('theme', () => { for (const c of etat.projet.canaux) peindre(c); }); quand('melange', regler);
  quand('notes', () => { for (const c of etat.projet.canaux) peindre(c); });
  quand('canal', () => $$('.rangee', boite).forEach((r) => r.classList.toggle('choisi', r.dataset.canal === etat.canal)));
  $('#force').addEventListener('click', (e) => { force = !force; e.currentTarget.setAttribute('aria-pressed', force); boite.classList.toggle('force', force); });
  let avant = 0; new ResizeObserver(([x]) => { if (Math.abs(x.contentRect.width - avant) > 2 && x.contentRect.width) { avant = x.contentRect.width; mesurer(); } }).observe($('#rack'));
  gestes(); construire();
}

const xPas = (i) => i * largeur + Math.floor(i / 4) * 8;
export function mesurer() {
  const n = motifActif().mesures * 16, large = $('#rack').clientWidth, fixe = large < 780 ? 312 : 372, place = large - fixe - 28;
  largeur = borne(Math.floor((place - (Math.min(n, 32) / 4 - 1) * 8) / Math.min(n, 32)), 22, 50); boite.style.setProperty('--fixe', `${fixe}px`);
  boite.style.setProperty('--pas', `${largeur}px`); boite.style.setProperty('--long', `${xPas(n) - 8}px`);
  for (const c of etat.projet.canaux) peindre(c);
}

function construire() {
  const m = motifActif(), n = m.mesures * 16; dernier = -1;
  const reperes = creer('div', { class: 'reperes' }); for (let i = 0; i < n; i += 4) reperes.append(creer('span', { class: i % 16 ? null : 'mesure' }, i % 16 ? `${Math.floor(i / 16) + 1}.${i % 16 / 4 + 1}` : `${i / 16 + 1}`));
  boite.replaceChildren(creer('div', { class: 'entete' }, creer('div', { class: 'fixe' }), reperes), ...etat.projet.canaux.map((c) => rangee(c, n)),
    creer('div', { class: 'ajout' }, creer('button', { class: 'petit', onclick: () => actions.choisirSon() , html: `${icone('plus')}${t('Ajouter un son')}` })), (tete = creer('div', { class: 'tete-rack', hidden: true })));
  boite.classList.toggle('force', force); mesurer();
}

function rangee(c, n) {
  const r = creer('div', { class: `rangee${c.id === etat.canal ? ' choisi' : ''}`, 'data-canal': c.id, style: `--c:${c.couleur}` });
  const petit = (lettre, champ, aide) => creer('button', { class: `ms ${champ}`, 'aria-pressed': c[champ], 'aria-label': t('{nom} : {valeur}', { nom: t(aide), valeur: c.nom }), 'data-aide': aide, onclick: () => { c[champ] = !c[champ]; moteur.synchroniser(); valider('melange'); } }, lettre);
  const regler = (nom, champ, min, max, depart, texte) => rotatif({ cible: () => `canal:${c.id}:${champ}`, nom, min, max, depart, texte, lire: () => c[champ], ecrire: (v) => { c[champ] = v; moteur.synchroniser(); }, finir: () => valider('melange') });
  const texte = creer('span', {}, c.nom);
  const pas = creer('div', { class: 'pas' }); for (let i = 0; i < n; i++) pas.append(creer('button', { 'data-pas': i, tabindex: -1, 'aria-label': t('{nom}, pas {n}', { nom: c.nom, n: i + 1 }), class: Math.floor(i / 4) % 2 ? 'pair' : null }));
  pas.append(creer('canvas', { hidden: true }));
  r.append(creer('div', { class: 'fixe' },
    petit('M', 'muet', 'Couper ce son'), petit('S', 'solo', 'Écouter ce son seul'),
    creer('div', { class: 'nom', role: 'button', tabindex: 0, 'aria-label': t('Écouter {nom}', { nom: c.nom }), 'data-aide': 'Clic : écouter. Double-clic : ouvrir l’instrument', onkeydown: (e) => { if (e.key === 'Enter') { choisirCanal(c); moteur.apercu(c); } }, onclick: () => { choisirCanal(c); moteur.apercu(c); }, ondblclick: () => actions.ouvrirInstrument(c), oncontextmenu: (e) => { e.preventDefault(); options(c, souris(e), texte); } }, creer('i'), texte),
    regler(t('Volume'), 'volume', 0, 1.25, 1, pourcent), regler(t('Position'), 'pan', -1, 1, 0, cote),
    creer('button', { class: 'rond', 'aria-label': t('{nom} : {valeur}', { nom: t('Piano roll'), valeur: c.nom }), 'data-aide': 'Ouvrir ce son dans le piano roll', onclick: () => { choisirCanal(c); actions.ouvrir('piano'); }, html: icone('touches') }),
    creer('button', { class: 'rond', 'aria-label': t('{nom} : {valeur}', { nom: t('Options'), valeur: c.nom }), 'data-aide': 'Options de ce son', 'aria-haspopup': 'menu', onclick: (e) => options(c, e.currentTarget, texte), html: icone('plus-options') })), pas);
  r.classList.toggle('eteint', eteint(c)); return r;
}
/** Les réglages de volume ont changé ailleurs (table de mixage, page d'un instrument) : les boutons suivent. */
function regler() { for (const r of $$('.rangee', boite)) { const c = etat.projet.canaux.find((x) => x.id === r.dataset.canal); if (!c) continue; for (const x of ['muet', 'solo']) $(`.${x}`, r).setAttribute('aria-pressed', c[x]); $$('.rotatif', r).forEach((x) => x.dessiner()); r.classList.toggle('eteint', eteint(c)); } }
const eteint = (c) => c.muet || (etat.projet.canaux.some((x) => x.solo) && !c.solo);
export function choisirCanal(c) { if (etat.canal !== c.id) { etat.canal = c.id; signaler('canal'); } }

function options(c, ancre, texte) {
  const m = motifActif(), l = notesDe(m, c.id), p = etat.projet.canaux, i = p.indexOf(c);
  const remplir = (ecart) => { m.notes[c.id] = []; for (let x = 0; x < m.mesures * 16; x += ecart) basculerPas(m, c.id, x, true); valider('notes'); };
  const decaler = (s) => { const fin = longueur(m); for (const n of l) if (n.t < fin) n.t = (n.t + s * PAS + fin) % fin; valider('notes'); };
  const bouger = (s) => { p.splice(i, 1); p.splice(i + s, 0, c); valider('canaux'); };
  menu(ancre, [
    { nom: t('Remplir tous les 2 pas'), faire: () => remplir(2) }, { nom: t('Remplir tous les 4 pas'), faire: () => remplir(4) }, { nom: t('Remplir tous les 8 pas'), faire: () => remplir(8) }, '-',
    { nom: t('Décaler d’un pas à gauche'), faire: () => decaler(-1), inactif: !l.length }, { nom: t('Décaler d’un pas à droite'), faire: () => decaler(1), inactif: !l.length }, { nom: t('Vider ce son dans le motif'), faire: () => { m.notes[c.id] = []; valider('notes'); }, inactif: !l.length }, '-',
    { nom: t('Ouvrir l’instrument'), faire: () => actions.ouvrirInstrument(c) }, { nom: t('Changer de son…'), faire: () => actions.choisirSon(c) }, { nom: t('Renommer'), faire: () => renommer(texte, c.nom, (v) => { c.nom = v; valider('canaux'); }) },
    { nom: t('Dupliquer'), faire: () => { const k = { ...c, id: identifiant(), nom: `${c.nom} 2` }; p.splice(i + 1, 0, k); for (const x of etat.projet.motifs) if (x.notes[c.id]?.length) x.notes[k.id] = structuredClone(x.notes[c.id]); etat.canal = k.id; moteur.synchroniser(); valider('canaux'); } },
    { nom: t('Monter'), faire: () => bouger(-1), inactif: i === 0 }, { nom: t('Descendre'), faire: () => bouger(1), inactif: i === p.length - 1 },
    { couleurs: true, choisie: c.couleur, faire: (v) => { c.couleur = v; valider('canaux'); } }, '-',
    { nom: t('Supprimer ce son'), danger: true, faire: () => { supprimerCanal(c); moteur.synchroniser(); valider('canaux', 'notes'); } },
  ]);
}

/** Met à jour l'affichage d'un son : ses pas, ou un aperçu de ses notes si elles viennent du piano roll. */
function peindre(c) {
  const r = $(`.rangee[data-canal="${c.id}"]`, boite); if (!r) return;
  const m = motifActif(), l = m.notes[c.id] ?? [], simple = enPas(l), pas = $('.pas', r), toile = $('canvas', pas);
  r.classList.toggle('notes', !simple); toile.hidden = simple;
  if (simple) {
    const allumes = new Map(l.map((n) => [pasDe(n), n.v]));
    for (const b of pas.children) if (b !== toile) { const v = allumes.get(+b.dataset.pas); b.classList.toggle('oui', v != null); b.setAttribute('aria-pressed', v != null); b.style.setProperty('--v', v ?? 0); }
    return;
  }
  const d = devicePixelRatio, w = xPas(m.mesures * 16) - 8, h = 34, x = toile.getContext('2d'), ks = l.map((n) => n.k), bas = Math.min(...ks) - 1, haut = Math.max(...ks) + 1, hn = Math.min(6, (h - 8) / (haut - bas + 1));
  toile.width = w * d; toile.height = h * d; toile.style.width = `${w}px`; x.scale(d, d);
  x.fillStyle = teinte(c.couleur, .16); x.fillRect(0, 0, w, h); x.fillStyle = c.couleur;
  for (const n of l) { const y = 4 + (haut - n.k) / Math.max(1, haut - bas) * (h - 8 - hn), a = n.t / longueur(m) * w; if (a < w) x.fillRect(a, y, Math.max(2, n.d / longueur(m) * w - 1), Math.max(2, hn)); }
}

/* ---------- gestes ---------- */
function gestes() {
  let geste = null; const cible = (q) => { const b = document.elementFromPoint(q.x, q.y)?.closest?.('[data-pas]'); return b && boite.contains(b) ? b : null; };
  const canalDe = (b) => etat.projet.canaux.find((c) => c.id === b.closest('.rangee').dataset.canal);
  const doser = (b, e) => { const n = notesDe(motifActif(), canalDe(b).id).find((x) => pasDe(x) === +b.dataset.pas); if (!n) return; const r = b.getBoundingClientRect(); n.v = borne(1 - (e.clientY - r.top) / r.height, .05, 1); b.style.setProperty('--v', n.v); };
  boite.addEventListener('contextmenu', (e) => e.preventDefault());
  boite.addEventListener('pointerdown', (e) => {
    if (e.target.tagName === 'CANVAS') { const c = canalDe(e.target); choisirCanal(c); actions.ouvrir('piano'); return; }
    const b = e.target.closest('[data-pas]'); if (!b || e.button === 1) return;
    e.preventDefault(); const c = canalDe(b), allume = b.classList.contains('oui'); choisirCanal(c);
    if (force && !e.button && !clicDroit(e)) { if (!allume) { basculerPas(motifActif(), c.id, +b.dataset.pas, true); peindre(c); } geste = { force: true, rangee: b.closest('.rangee'), y: e.clientY }; doser(b, e); }
    else { geste = { allumer: clicDroit(e) ? false : !allume, vus: new Set(), q: { x: e.clientX, y: e.clientY } }; poser(b, geste, true); }
    boite.setPointerCapture(e.pointerId);
  });
  const poser = (b, g, son) => { const c = canalDe(b), cle = c.id + b.dataset.pas; if (g.vus.has(cle) || b.closest('.rangee').classList.contains('notes')) return; g.vus.add(cle); if (b.classList.contains('oui') === g.allumer) return; basculerPas(motifActif(), c.id, +b.dataset.pas, g.allumer); peindre(c); if (son && g.allumer && !moteur.enLecture) moteur.apercu(c); };
  boite.addEventListener('pointermove', (e) => {
    if (!geste) return;
    if (geste.force) { for (const b of geste.rangee.querySelectorAll('.pas button')) { const r = b.getBoundingClientRect(); if (e.clientX >= r.left && e.clientX < r.right) { doser(b, e); break; } } }
    else { const q = { x: e.clientX, y: e.clientY }; trajet(geste.q, q, (x) => { const b = cible(x); if (b) poser(b, geste, false); }); geste.q = q; }
  });
  const fin = () => { if (geste) { geste = null; valider('notes'); } };
  boite.addEventListener('pointerup', fin); boite.addEventListener('pointercancel', fin);
}

/** Colonne claire qui suit la lecture. */
export function suivreRack(tick, visible) {
  if (!tete) return; const i = visible ? Math.floor(tick / PAS) : -1; if (i === dernier) return; dernier = i;
  tete.hidden = i < 0; if (i < 0) return;
  tete.style.transform = `translateX(${xPas(i)}px)`;
  const z = $('#rack'), x = xPas(i); if (moteur.enLecture && z.scrollWidth > z.clientWidth + 4 && (x < z.scrollLeft || x + largeur > z.scrollLeft + z.clientWidth - 320)) z.scrollLeft = Math.max(0, x - 8);
}
