// Paramètres : apparence, langue, son et claviers MIDI. Tout s'applique tout de suite.
import { preferences as p, garderPreferences } from './preferences.js';
import { t, nombre, LANGUES } from './langue.js';
import { RACINE, quand } from './modele.js';
import { $, creer, icone, avis } from './ui.js';
import { TEINTES, appliquerTheme } from './theme.js';
import { claviers, choisirMidi } from './jeu.js';
import { mettreAJour } from './maj.js';

const DEBITS = [44100, 48000, 88200, 96000, 192000];
let moteur, actions, essaiMicro = null, partie = 'apparence';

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
  garderPreferences(); await actions.avantDebit(); await moteur.changerContexte(ctx); await brancherSortie(); actions.debitChange();
}

export async function installerParametres(m, a) {
  moteur = m; actions = a; $('#parametres').addEventListener('click', ouvrirParametres);
  navigator.mediaDevices.addEventListener('devicechange', async () => { await brancherSortie(); $('.parametres')?.actualiser?.(); }); quand('midi', () => $('.parametres')?.actualiser?.());
  await brancherSortie();
}

/** Ouvre l'entrée son choisie dans les paramètres, sans les traitements prévus pour les appels, qui abîment la voix chantée. */
export async function ouvrirMicro({ mono = false } = {}) {
  const d = trouver(await appareils('audioinput'), p.entree); return navigator.mediaDevices.getUserMedia({ audio: { ...(d ? { deviceId: { exact: d.deviceId } } : {}), ...(p.debitEntree ? { sampleRate: { ideal: p.debitEntree } } : {}), ...(mono ? { channelCount: { ideal: 1 }, latency: { ideal: .005 } } : {}), echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
}

/* ---------- essai du micro : seulement sur demande, rien n'est enregistré ---------- */
function arreterMicro() { const e = essaiMicro; essaiMicro = null; if (!e) return; clearInterval(e.minuterie); e.flux?.getTracks().forEach((x) => x.stop()); e.ctx?.close(); e.fin(); }
/** La barre montre le niveau et la voix ressort dans la sortie choisie, telle qu'elle serait enregistrée. Si le micro reprend les enceintes, le son s'emballe : le retour se coupe. */
async function testerMicro(barre, texte, bouton) {
  if (essaiMicro) return arreterMicro();
  const e = essaiMicro = { fin: () => { barre.style.transform = 'scaleX(0)'; texte.textContent = ''; bouton.textContent = t('Tester'); } }; bouton.textContent = t('Arrêter');
  try {
    e.flux = await ouvrirMicro({ mono: true });
    if (essaiMicro !== e) { e.flux.getTracks().forEach((x) => x.stop()); return; }
    e.ctx = new AudioContext({ latencyHint: 'interactive', ...(p.debitEntree ? { sampleRate: p.debitEntree } : {}) }); const a = e.ctx.createAnalyser(), v = new Float32Array(a.fftSize), retour = e.ctx.createGain(), s = e.ctx.createMediaStreamSource(e.flux); s.connect(a); try { await e.ctx.setSinkId(moteur.ctx.sinkId); } catch (err) { console.info(err); } if (essaiMicro !== e) return;
    retour.gain.setValueAtTime(0, e.ctx.currentTime); retour.gain.linearRampToValueAtTime(1, e.ctx.currentTime + .15); s.connect(retour).connect(e.ctx.destination); e.retour = retour; let fort = 0;
    texte.textContent = t('Parle ou joue : la barre bouge et tu t’entends. Reçu à {n} kHz.', { n: nombre(e.ctx.sampleRate / 1000) }); let niveau = 0;
    e.minuterie = setInterval(() => { a.getFloatTimeDomainData(v); let m = 0; for (const x of v) m = Math.max(m, Math.abs(x)); fort = m > .97 ? fort + 1 : 0; if (fort > 20 && e.retour) { retour.disconnect(); e.retour = null; texte.textContent = t('Retour coupé : le son saturait. Mets un casque, ou baisse le micro.'); } niveau = Math.max(m, niveau * .92); barre.style.transform = `scaleX(${Math.min(1, Math.sqrt(niveau))})`; }, 33);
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
    const bascule = (id, nom, options, valeur, faire) => [creer('span', { id }, nom), creer('div', { class: 'bascule', role: 'radiogroup', 'aria-labelledby': id }, ...options.map(([v, n, attributs]) => creer('button', { role: 'radio', 'aria-checked': valeur() === v, 'data-valeur': v, ...attributs, onclick: () => { if (valeur() === v) return; faire(v); Promise.resolve(remplir()).then(() => $(`.parametres [data-valeur="${v}"]`)?.focus()); } }, n)))];
    const teinter = (c) => { p.couleur = c; garderPreferences(); appliquerTheme(); }, pastille = (c, nom) => creer('button', { class: `teinte${c ? '' : ' neutre'}`, role: 'radio', 'aria-checked': p.couleur === c, 'aria-label': nom, 'data-teinte': c ?? 'neutre', style: c ? `--c:${c}` : null, onclick: () => { teinter(c); remplir(); } });
    const libre = p.couleur && !TEINTES.includes(p.couleur), champ = creer('input', { type: 'color', value: p.couleur ?? '#5B8DEF', 'aria-label': t('Choisir une autre couleur'), oninput: () => teinter(champ.value.toUpperCase()), onchange: () => remplir() }), clv = claviers(), midi = p.midi && clv.find((x) => x.id === p.midi.id || x.name === p.midi.nom);
    const parties = {
      apparence: () => [...bascule('titre-theme', t('Thème'), [['sombre', t('Sombre')], ['clair', t('Clair')], ['systeme', t('Comme Windows')]], () => p.theme, (v) => { p.theme = v; garderPreferences(); appliquerTheme(); }),
        creer('span', { id: 'titre-couleur' }, t('Couleur')), creer('div', { class: 'teintes', role: 'radiogroup', 'aria-labelledby': 'titre-couleur' }, pastille(null, t('Neutre')), ...TEINTES.map((c, i) => pastille(c, t('Couleur {n}', { n: i + 1 }))), creer('label', { class: `teinte libre${libre ? ' prise' : ''}`, 'data-aide': 'Choisir une autre couleur', style: libre ? `--c:${p.couleur}` : null }, champ)), creer('hr'),
        ...bascule('titre-langue', t('Langue'), Object.entries(LANGUES).map(([l, nom]) => [l, nom, { lang: l }]), () => p.langue, (l) => { actions.langue(l); entete(); }), creer('hr'),
        ...bascule('titre-ouverture', t('Animation d’ouverture'), [['son', t('Avec le son')], ['muet', t('Sans le son')], ['non', t('Aucune')]], () => p.ouverture, (v) => { p.ouverture = v; garderPreferences(); }), creer('hr'),
        creer('span', {}, t('Dossier Nexus Music')), creer('button', { class: 'petit', id: 'ouvrir-dossier', onclick: () => window.pont?.perso.ouvrir('') }, t('Ouvrir le dossier')), creer('p', {}, t('Tes plugins, tes drum kits et tes instruments sont rangés là, dans Musique. Ce que tu y déposes apparaît dans l’application.')), creer('hr'),
        creer('span', {}, t('Mises à jour')), creer('button', { class: 'petit', id: 'chercher-maj', onclick: mettreAJour }, t('Chercher une mise à jour'))],
      son: () => [...choix(t('Sortie son'), 'sortie-son', liste(sorties, p.sortie), valeur(sorties, p.sortie), async (v) => { garder('sortie', sorties)(v); arreterMicro(); await brancherSortie(); }), creer('button', { class: 'petit', id: 'tester-sortie', onclick: testerSortie }, t('Tester')),
        ...choix(t('Débit de sortie'), 'debit-sortie', debits, p.debitSortie, async (v) => { await changerDebit(+v); remplir(); }), rien(), creer('p', {}, t('Un débit plus haut demande plus de travail à l’ordinateur. En cas de doute, garde Automatique.')), creer('hr'),
        ...choix(t('Entrée son'), 'entree-son', liste(entrees, p.entree), valeur(entrees, p.entree), (v) => { garder('entree', entrees)(v); arreterMicro(); }), micro,
        ...choix(t('Débit d’entrée'), 'debit-entree', debits, p.debitEntree, (v) => { p.debitEntree = +v; garderPreferences(); arreterMicro(); }), rien(), creer('div', { class: 'niveau-micro' }, barre), texte, creer('p', {}, t('Cette entrée sert à enregistrer ta voix. Mets un casque : sinon le micro reprend le son des enceintes.'))],
      midi: () => [...choix(t('Clavier MIDI'), 'clavier-midi', [['', t('Tous ceux qui sont branchés')], ...clv.map((x) => [x.id, x.name]), ...(p.midi && !midi ? [['absent', t('{nom} (débranché)', { nom: p.midi.nom })]] : [])], p.midi ? midi?.id ?? 'absent' : '', (v) => { if (v !== 'absent') choisirMidi(clv.find((x) => x.id === v) ?? null); }), rien(),
        creer('p', {}, clv.length ? t('Joue : le son choisi dans le channel rack répond, ou l’instrument dont la page est ouverte.') : t('Aucun clavier MIDI branché. Branche-le quand tu veux : il est reconnu tout de suite.'))],
    };
    corps.dataset.partie = partie; corps.replaceChildren(...parties[partie]());
  };
  const entete = () => { d.querySelector('header')?.remove(); d.querySelector('.parties')?.remove(); d.prepend(creer('header', {}, creer('h2', {}, t('Paramètres')), creer('button', { class: 'rond', 'aria-label': t('Fermer'), html: icone('fermer'), onclick: () => d.close() })), creer('div', { class: 'bascule parties', role: 'tablist' }, ...[['apparence', 'Apparence'], ['son', 'Son'], ['midi', 'Clavier MIDI']].map(([v, nom]) => creer('button', { role: 'tab', 'data-partie': v, 'aria-selected': partie === v, onclick: () => { partie = v; entete(); remplir(); $(`.parametres [data-partie=${v}]`)?.focus(); } }, t(nom))))); };
  d.append(corps); entete(); d.actualiser = remplir;
  d.addEventListener('close', () => { arreterMicro(); moteur.toutCouper((v) => v.canal === 'libre'); d.remove(); }); d.addEventListener('pointerdown', (e) => { if (e.target === d) d.close(); });
  document.body.append(d); d.showModal(); remplir();
}
