// Exporter le morceau : le même moteur que l'écoute, mais calculé d'une traite, plus vite qu'en direct. Ce qu'on entend est ce qu'on obtient.
import { etat, finMorceau, vitesse } from './modele.js';
import { Moteur } from './moteur.js';
import { copierEffets, EffetPerdu } from './effets.js';
import { wav24, pcm16 } from './wav.js';
import { preferences, garderPreferences } from './preferences.js';
import { $, avis, creer } from './ui.js';
import { t, nombre } from './langue.js';
import { MAC } from './systeme.js';
import { enTemps } from './temps.js';

const PAQUET = 8192, AVANT = .5, QUEUE = 12, SILENCE = 3e-5; // échantillons calculés à la fois ; secondes avant le début (retirées ensuite) et laissées à la fin pour les échos
export class Annule extends Error {}

class Rendu extends Moteur {
  get mode() { return 'morceau'; }
  get attenteMax() { return 12; }
  get toutCalculer() { return true; }
  bornes() { return this.zone; }
}
/** Calcule un passage du morceau. `suivre(part)` dit où on en est, de 0 à 1 ; `arret.demande` l'interrompt. */
export async function calculer(zone, debit, suivre = () => {}, arret = {}) {
  const verifier = () => { if (arret.demande) throw new Annule(); }, v = vitesse(), utile = Math.round((zone.fin - zone.debut) / v * debit), effets = await copierEffets(debit, PAQUET, verifier);
  try {
    verifier(); const queue = zone.boucle ? 0 : Math.round(QUEUE * debit), depart = Math.round(AVANT * debit) + effets.attente + Math.floor(.006 * debit); // le limiteur retient le son 6 ms
    const total = Math.ceil((depart + utile + queue) / 128) * 128, ctx = new OfflineAudioContext(2, total, debit), m = new Rendu(ctx); m.zone = zone; await effets.brancher(ctx, { temps: AVANT, noire: zone.debut / 96 }); m.effetsDe = m.effetsDuCanal = effets.de; m.instrumentDe = effets.instrument; m.brancherPistes();
    m.ancres = [{ temps: AVANT, tick: zone.debut, vitesse: v }]; m.tete = zone.debut; m.programmer(zone.debut, zone.debut, true); m.lancerAudio(zone.debut, zone.debut, true);
    const avancer = (temps) => { const a = Math.min(zone.fin, zone.debut + (temps + PAQUET / debit + .15 - AVANT) * v); if (a > m.tete) { m.programmer(m.tete, a); m.tete = a; } }; avancer(0);
    const rendu = await new Promise((ok, non) => {
      const poser = (i) => { const f = i * PAQUET; if (f < total) ctx.suspend(f / debit).then(async () => {
        try { verifier(); avancer(f / debit); await effets.vider(); verifier(); suivre(f / total); poser(i + 1); } catch (e) { m.sortie.disconnect(); non(e); } ctx.resume();
      }, non); };
      poser(1); ctx.startRendering().then(ok, non);
    });
    const voies = [0, 1].map((c) => rendu.getChannelData(c).subarray(depart)); let pic = 0, bout = 0; for (const x of voies) for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > pic) pic = a; if (a > SILENCE && i > bout) bout = i; }
    const n = zone.boucle ? utile : Math.min(voies[0].length, Math.max(utile, bout + Math.round(.05 * debit))), doux = Math.round(.004 * debit), g = pic > .999 ? .999 / pic : 1; // jamais de saturation dans le fichier
    for (const x of voies) for (let i = 0; i < n; i++) x[i] *= g * Math.min(1, (n - 1 - i) / doux); return { voies: voies.map((x) => x.subarray(0, n)), debit, pic, absents: effets.absents };
  } finally { effets.fermer(); }
}

/* ---------- la fenêtre ---------- */
const temps = (s) => enTemps(Math.round(s)), taille = (o) => t('{n} Mo', { n: nombre(o < 1e7 ? Math.max(.1, Math.round(o / 1e5) / 10) : Math.round(o / 1e6)) });
export async function ouvrirExport(moteur, terminer) {
  if ($('dialog[open]')) return; await terminer(); if (moteur.enLecture) moteur.arreter(); $('#lecture').blur();
  if (!etat.projet.clips.some((c) => !c.auto)) return void avis(t('La playlist est vide : pose d’abord un motif ou un son.')); if (!window.pont) return void avis(t('L’enregistrement marche dans l’application Windows.'));
  const p = etat.projet, b = p.boucle, d = creer('dialog', { class: 'export', 'aria-labelledby': 'titre-export' }), arret = {}; let quoi = b.active ? 'boucle' : 'tout', travail = false;
  const zone = () => (quoi === 'boucle' ? { debut: b.debut, fin: b.fin, boucle: true } : { debut: 0, fin: finMorceau(), boucle: false }), debit = () => (preferences.format === 'mp3' && ![44100, 48000].includes(moteur.ctx.sampleRate) ? 48000 : moteur.ctx.sampleRate);
  const titre = (x) => creer('h2', { id: 'titre-export' }, x), boutons = (...l) => creer('div', { class: 'boutons' }, ...l), fermer = (nom, principal) => creer('button', { class: principal ? 'principal' : 'petit', onclick: () => d.close() }, nom);
  const bascule = (id, nom, options, valeur, faire) => [creer('span', { id }, nom), creer('div', { class: 'bascule', role: 'radiogroup', 'aria-labelledby': id }, ...options.map(([v, n]) => creer('button', { role: 'radio', 'aria-checked': valeur === v, 'data-valeur': v, onclick: () => { faire(v); choisir(); $(`.export [data-valeur=${v}]`)?.focus(); } }, n)))];
  function choisir() {
    const { debut, fin } = zone(), s = (fin - debut) / vitesse(), mp3 = preferences.format === 'mp3', coupe = [...p.pistes, ...p.canaux].some((x) => x.muet || x.solo);
    d.replaceChildren(titre(t('Exporter le morceau')), creer('div', { class: 'reglages' }, ...bascule('titre-format', t('Format'), [['wav', 'WAV'], ['mp3', MAC ? 'M4A' : 'MP3']], preferences.format, (v) => { preferences.format = v; garderPreferences(); }), creer('p', {}, t(mp3 ? 'Léger : pour l’envoyer ou l’écouter partout.' : 'La meilleure qualité : pour le retravailler ou le publier.')),
      ...(b.active ? bascule('titre-quoi', t('Partie'), [['tout', t('Tout le morceau')], ['boucle', t('Passage en boucle')]], quoi, (v) => { quoi = v; }) : []), creer('span', {}, t('Durée')), creer('span', { class: 'duree' }, `${temps(s)} · ${t('environ {taille}', { taille: taille(s * (mp3 ? (MAC ? 32000 : 40000) : debit() * 6)) })}`), ...(coupe ? [creer('p', {}, t('Comme à l’écoute : ce qui est coupé (M) ou isolé (S) l’est aussi dans le fichier.'))] : [])),
    boutons(fermer(t('Annuler')), creer('button', { class: 'principal', id: 'lancer-export', autofocus: true, onclick: lancer }, t('Exporter…'))));
  }
  async function lancer() {
    const format = preferences.format, f = await window.pont.export.choisir({ nom: p.nom, format, titre: t('Exporter le morceau'), genre: t(format === 'mp3' ? 'Musique MP3' : 'Son WAV') }); if (!f || !d.isConnected) return;
    const barre = creer('i'), etape = creer('p', { role: 'status' }, t('Préparation…')), stop = creer('button', { class: 'petit', id: 'annuler-export', onclick: () => { arret.demande = true; stop.disabled = true; } }, t('Annuler')), jauge = creer('div', { class: 'avancement', role: 'progressbar', 'aria-label': t('Avancement'), 'aria-valuemin': 0, 'aria-valuemax': 100 }, barre); arret.demande = false; travail = true;
    d.replaceChildren(titre(t('Export en cours…')), jauge, etape, boutons(stop)); stop.focus(); const suivre = (x) => { barre.style.transform = `scaleX(${x})`; jauge.setAttribute('aria-valuenow', Math.round(x * 100)); etape.textContent = t('Calcul du son : {n} %', { n: Math.round(x * 100) }); };
    try {
      const r = await calculer(zone(), debit(), suivre, arret); if (r.pic < SILENCE) throw Object.assign(new Error('silence'), { dire: 'On n’entend rien dans cette partie : des pistes sont peut-être coupées.' });
      suivre(1); stop.disabled = true; etape.textContent = t('Écriture du fichier…'); await new Promise((ok) => setTimeout(ok, 30)); const o = await window.pont.export.ecrire(format === 'mp3' ? pcm16(r.voies) : wav24(r.voies, r.debit), r.debit);
      travail = false; d.replaceChildren(titre(t('Morceau exporté')), creer('p', { class: 'fichier' }, creer('b', {}, f.nom), creer('span', {}, `${temps(r.voies[0].length / r.debit)} · ${taille(o)}`)), ...(r.absents.length ? [creer('p', {}, t('Sans {nom} : ce plugin ne répond pas, tu ne l’entends pas non plus dans Nexus Music.', { nom: r.absents.join(', ') }))] : []), boutons(creer('button', { class: 'petit', id: 'montrer-export', onclick: () => window.pont.export.montrer() }, t('Montrer dans le dossier')), fermer(t('Fermer'), true))); $('.principal', d).focus();
    } catch (e) {
      travail = false; if (e instanceof Annule) return void d.close(); console.info(e);
      d.replaceChildren(titre(t('L’export n’a pas marché')), creer('p', {}, e instanceof EffetPerdu ? t('« {nom} » s’est arrêté pendant l’export. Réessaie, ou coupe ce plugin sur sa piste.', { nom: e.nom }) : t(e.dire ?? (e.name === 'NotSupportedError' || e instanceof RangeError ? 'Le morceau est trop long pour être calculé d’un coup. Exporte-le en plusieurs passages, avec la boucle.' : /MP3/.test(e.message) ? 'Windows n’a pas pu faire le MP3. Choisis WAV à la place.' : 'Impossible d’écrire ici. Essaie un autre dossier.'))), boutons(fermer(t('Fermer')), creer('button', { class: 'principal', onclick: choisir }, t('Réessayer')))); $('.principal', d).focus();
    }
  }
  d.addEventListener('cancel', (e) => { if (travail) { e.preventDefault(); $('#annuler-export')?.click(); } }); d.addEventListener('close', () => d.remove()); d.addEventListener('pointerdown', (e) => { if (e.target === d && !travail) d.close(); });
  choisir(); document.body.append(d); d.showModal();
}
