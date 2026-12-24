// Paramètres : sortie et entrée son, leurs débits, et la langue. Tout s'applique tout de suite.
import { preferences as p, garderPreferences } from './preferences.js';
import { t, nombre } from './langue.js';
import { RACINE } from './modele.js';
import { $, creer, icone, avis } from './ui.js';

const DEBITS = [44100, 48000, 88200, 96000, 192000];
let moteur, actions, essaiMicro = null;

/* ---------- appareils ---------- */
/** Les appareils branchés, sans les doublons « par défaut » que Windows ajoute. */
async function appareils(genre) { return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === genre && d.deviceId && !['default', 'communications'].includes(d.deviceId)); }
const trouver = (liste, choix) => choix && (liste.find((d) => d.deviceId === choix.id) ?? liste.find((d) => d.label && d.label === choix.nom));

export function creerContexte() {
  if (p.debitSortie) try { return new AudioContext({ latencyHint: 'interactive', sampleRate: p.debitSortie }); } catch (e) { console.info(e); }
  return new AudioContext({ latencyHint: 'interactive' });
}
let sortieAnnoncee = null;
/** Envoie le son vers la sortie choisie, ou vers celle de Windows si elle n'est plus branchée. */
async function brancherSortie() {
  const d = p.sortie && trouver(await appareils('audiooutput'), p.sortie), id = d?.deviceId ?? '';
  try { if (moteur.ctx.sinkId !== id) await moteur.ctx.setSinkId(id); } catch (e) { console.info(e); }
  if (p.sortie && !d && sortieAnnoncee !== p.sortie.id) { sortieAnnoncee = p.sortie.id; avis(t('La sortie « {nom} » n’est pas branchée : le son passe par celle de Windows.', { nom: p.sortie.nom })); }
  if (d) sortieAnnoncee = null;
}
async function changerDebit(v) {
  const avant = p.debitSortie; p.debitSortie = v;
  const ctx = creerContexte(); if (v && ctx.sampleRate !== v) { p.debitSortie = avant; ctx.close(); avis(t('Ce débit ne marche pas avec cette sortie.')); return; }
  garderPreferences(); await moteur.changerContexte(ctx); await brancherSortie(); actions.debitChange();
}

export async function installerParametres(m, a) {
  moteur = m; actions = a; $('#parametres').addEventListener('click', ouvrirParametres);
  navigator.mediaDevices.addEventListener('devicechange', async () => { await brancherSortie(); $('.parametres')?.actualiser(); });
  await brancherSortie();
}

/* ---------- essai du micro : seulement sur demande, rien n'est enregistré ---------- */
function arreterMicro() { const e = essaiMicro; essaiMicro = null; if (!e) return; clearInterval(e.minuterie); e.flux?.getTracks().forEach((x) => x.stop()); e.ctx?.close(); e.fin(); }
async function testerMicro(barre, texte, bouton) {
  if (essaiMicro) return arreterMicro();
  const e = essaiMicro = { fin: () => { barre.style.transform = 'scaleX(0)'; texte.textContent = ''; bouton.textContent = t('Tester'); } }; bouton.textContent = t('Arrêter');
  try {
    const d = trouver(await appareils('audioinput'), p.entree);
    e.flux = await navigator.mediaDevices.getUserMedia({ audio: { ...(d ? { deviceId: { exact: d.deviceId } } : {}), ...(p.debitEntree ? { sampleRate: { ideal: p.debitEntree } } : {}), echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    if (essaiMicro !== e) { e.flux.getTracks().forEach((x) => x.stop()); return; }
    e.ctx = new AudioContext(p.debitEntree ? { sampleRate: p.debitEntree } : {}); const a = e.ctx.createAnalyser(), v = new Float32Array(a.fftSize); e.ctx.createMediaStreamSource(e.flux).connect(a);
    texte.textContent = t('Parle ou joue : la barre doit bouger. Reçu à {n} kHz.', { n: nombre(e.ctx.sampleRate / 1000) }); let niveau = 0;
    e.minuterie = setInterval(() => { a.getFloatTimeDomainData(v); let m = 0; for (const x of v) m = Math.max(m, Math.abs(x)); niveau = Math.max(m, niveau * .92); barre.style.transform = `scaleX(${Math.min(1, Math.sqrt(niveau))})`; }, 33);
  } catch (err) { console.info(err); arreterMicro(); texte.textContent = t(err.name === 'NotAllowedError' ? 'Windows bloque l’accès au micro. Autorise-le dans Paramètres > Confidentialité et sécurité > Microphone.' : 'Cette entrée ne répond pas. Vérifie qu’elle est bien branchée.'); }
}
function testerSortie() { moteur.reveiller(); const c = { id: 'libre', libre: true, son: 'epiano' }, d = moteur.ctx.currentTime + .02; [0, 4, 7, 12].forEach((k, i) => moteur.note(c, RACINE + k, .8, d + i * .13, .6)); }

/* ---------- fenêtre ---------- */
export function ouvrirParametres() {
  if ($('.parametres')) return;
  const corps = creer('div', { class: 'reglages' }), d = creer('dialog', { class: 'parametres' });
  const choix = (nom, id, options, valeur, changer) => { const s = creer('select', { id, onchange: () => changer(s.value) }, ...options.map(([v, n]) => creer('option', { value: v }, n))); s.value = valeur; return [creer('label', { for: id }, nom), s]; };
  const remplir = async () => {
    const [sorties, entrees] = [await appareils('audiooutput'), await appareils('audioinput')]; if (!d.isConnected) return; arreterMicro();
    const liste = (l, pref) => { const o = [['', t('Choisi par Windows')], ...l.map((x) => [x.deviceId, x.label || x.deviceId.slice(0, 8)])]; if (pref && !trouver(l, pref)) o.push(['absent', t('{nom} (débranché)', { nom: pref.nom })]); return o; };
    const valeur = (l, pref) => (pref ? trouver(l, pref)?.deviceId ?? 'absent' : ''), garder = (champ, l) => (v) => { if (v === 'absent') return; const x = l.find((y) => y.deviceId === v); p[champ] = x ? { id: x.deviceId, nom: x.label } : null; garderPreferences(); };
    const debits = [[0, t('Automatique')], ...DEBITS.map((v) => [v, t('{n} kHz', { n: nombre(v / 1000) })])];
    const barre = creer('i'), texte = creer('p', { role: 'status' }), micro = creer('button', { class: 'petit', id: 'tester-entree', onclick: () => testerMicro(barre, texte, micro) }, t('Tester')), rien = () => creer('span');
    corps.replaceChildren(
      ...choix(t('Sortie son'), 'sortie-son', liste(sorties, p.sortie), valeur(sorties, p.sortie), async (v) => { garder('sortie', sorties)(v); await brancherSortie(); }), creer('button', { class: 'petit', id: 'tester-sortie', onclick: testerSortie }, t('Tester')),
      ...choix(t('Débit de sortie'), 'debit-sortie', debits, p.debitSortie, async (v) => { await changerDebit(+v); remplir(); }), rien(), creer('p', {}, t('Un débit plus haut demande plus de travail à l’ordinateur. En cas de doute, garde Automatique.')), creer('hr'),
      ...choix(t('Entrée son'), 'entree-son', liste(entrees, p.entree), valeur(entrees, p.entree), (v) => { garder('entree', entrees)(v); arreterMicro(); }), micro,
      ...choix(t('Débit d’entrée'), 'debit-entree', debits, p.debitEntree, (v) => { p.debitEntree = +v; garderPreferences(); arreterMicro(); }), rien(), creer('div', { class: 'niveau-micro' }, barre), texte, creer('p', {}, t('L’enregistrement n’existe pas encore dans Nexus Music : ces choix sont gardés pour son arrivée.')), creer('hr'),
      creer('span', { id: 'titre-langue' }, t('Langue')), creer('div', { class: 'bascule', role: 'radiogroup', 'aria-labelledby': 'titre-langue' }, ...[['fr', 'Français'], ['en', 'English']].map(([l, nom]) => creer('button', { role: 'radio', 'aria-checked': p.langue === l, lang: l, onclick: () => { if (p.langue === l) return; actions.langue(l); entete(); remplir().then(() => $(`.parametres [lang=${l}]`)?.focus()); } }, nom))));
  };
  const entete = () => { d.querySelector('header')?.remove(); d.prepend(creer('header', {}, creer('h2', {}, t('Paramètres')), creer('button', { class: 'rond', 'aria-label': t('Fermer'), html: icone('fermer'), onclick: () => d.close() }))); };
  d.append(corps); entete(); d.actualiser = remplir;
  d.addEventListener('close', () => { arreterMicro(); moteur.toutCouper((v) => v.canal === 'libre'); d.remove(); }); d.addEventListener('pointerdown', (e) => { if (e.target === d) d.close(); });
  document.body.append(d); d.showModal(); remplir();
}
