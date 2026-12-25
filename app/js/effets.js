// Plugins VST3 du projet : les effets des pistes et des sons, et les instruments. Chacun tourne dans son propre programme. S'il s'arrête, le son passe sans lui.
import { etat, quand, reglagesEffets, identifiant, valider, signaler, porteurParId, pluginsDuProjet, longueur, motifParId } from './modele.js';
import { creer, icone, fiche, fermerMenu, menu, souris, avis, $ } from './ui.js';
import { t } from './langue.js';

const RETARD = 3072, enCours = new Map(), modules = new WeakMap(); // RETARD : échantillons laissés au plugin pour répondre
let moteur, tirage, garder = () => {}, automatiser = () => {};
const charge = (ctx) => { let p = modules.get(ctx); if (!p) modules.set(ctx, p = ctx.audioWorklet.addModule('js/fils/effet.js')); return p; };
const base64 = (b) => new Uint8Array(b).toBase64(), texte = (b) => new TextDecoder().decode(b);

/** Ce qu'il faut pour le fil audio d'un plugin. */
const reglagesNoeud = (retard, instrument) => ({ numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit', processorOptions: { retard, instrument } });
/** Lance le programme d'un plugin et relie son entrée et sa sortie au moteur. */
async function demarrer({ e, porteur, canal, instrument }, ctx) {
  const x = { id: e.id, ctx, plugin: e.plugin, nom: e.nom, porteur: porteur.id, canal, instrument, pret: false, mort: false, latence: 0, attentes: [], listes: [], touches: [] }; enCours.set(e.id, x);
  try {
    await charge(ctx); if (enCours.get(e.id) !== x) return; x.noeud = new AudioWorkletNode(ctx, 'effet', reglagesNoeud(RETARD, instrument));
    const son = new MessageChannel(), c = new MessageChannel(); x.noeud.port.postMessage({ son: son.port1 }, [son.port1]); x.port = c.port1; x.port.onmessage = ({ data }) => recevoir(x, data);
    window.postMessage({ effet: { plugin: e.plugin, debit: ctx.sampleRate, titre: porteur.nom === e.nom ? e.nom : `${e.nom} – ${porteur.nom}`, menu: `${t('Créer une automation : {nom}')}|${t('Ce bouton ne peut pas être automatisé')}` } }, '*', [son.port2, c.port2]);
  } catch (err) { console.error(err); perdre(x, 'fil'); }
}
/** Les réglages à la main des boutons automatisés d'un plugin : il les retrouve au démarrage et après la lecture. */
const mains = (id) => etat.projet.clips.filter((c) => c.auto?.startsWith(`effet:${id}:`) && c.b != null).map((c) => [0, +c.auto.split(':')[2], c.b]);
/** Retard que le son a déjà pris en arrivant à ce plugin, en secondes : l'heure lue par le plugin est en avance d'autant. */
const avantDe = (x) => moteur.avantEffet(x.id);
function recevoir(x, { type, octets, texte: message, sons }) {
  if (enCours.get(x.id) !== x) return;
  if (type === 'O') {
    const d = JSON.parse(texte(octets)); if (d.instrument && !x.instrument) return perdre(x, 'instrument'); x.pluginLatence = d.latence; const r = reglagesEffets.get(x.id); if (r) x.port.postMessage({ type: 'R', octets: Uint8Array.fromBase64(r).buffer });
    x.latence = (RETARD + d.latence) / x.ctx.sampleRate; x.pret = true; horloge(x); { const l = mains(x.id); if (l.length) x.noeud.port.postMessage({ auto: l }); } moteur.brancherPistes(); if (x.aOuvrir) ouvrirFenetre(x.id); signaler('effets'); for (const f of x.attentes.splice(0)) f();
  } else if (type === 'L') { x.latence = (RETARD + new DataView(octets).getUint32(0, true)) / x.ctx.sampleRate; moteur.brancherPistes(); }
  else if (type === 'D') { clearTimeout(x.demande); x.demande = setTimeout(() => x.port.postMessage({ type: 'S' }), 400); }
  else if (type === 'S') { reglagesEffets.set(x.id, base64(octets)); garder(); for (const f of x.attentes.splice(0)) f(); }
  else if (type === 'T') { for (const { id, v } of JSON.parse(texte(octets))) { x.touches = [id, ...x.touches.filter((y) => y !== id)].slice(0, 6); for (const c of etat.projet.clips) if (c.auto === `effet:${x.id}:${id}`) { c.b = v; moteur.bases.set(`${x.id}:${id}`, v); garder(); } } }
  else if (type === 'M') { const { id, nom, v } = JSON.parse(texte(octets)); automatiser(`effet:${x.id}:${id}`, nom, v); }
  else if (type === 'N') { const l = JSON.parse(texte(octets)); for (const f of x.listes.splice(0)) f(l); }
  else if (type === 'V') { x.ouvert = true; x.noeud.port.postMessage({ ouvert: true }); }
  else if (type === 'F') { x.ouvert = false; x.noeud.port.postMessage({ ouvert: false }); if (octets.byteLength) avis(t('« {nom} » n’a pas de fenêtre de réglages.', { nom: x.nom })); else x.port.postMessage({ type: 'S' }); }
  else if (type === 'G') tirage.commencer(x.id, JSON.parse(texte(octets)).fichiers, avantDe(x)); else if (type === 'g') tirage.suivre(x.id, octets).catch((e) => console.error(e)); else if (type === 'Q') tirage.recevoirSons(x.id, sons);
  else if (type === 'X') perdre(x, octets ? texte(octets) : message); else if (type === 'fin') perdre(x, message);
}
/** Le plugin manque ou s'est arrêté : la piste joue sans lui, et on le dit. */
function perdre(x, raison) {
  if (x.mort) return; console.info('effet perdu', x.nom, raison); tirage.abandonner(x.id); x.mort = true; x.pret = false; x.absent = raison === 'absent'; moteur.brancherPistes(); for (const f of x.attentes.splice(0)) f(); signaler('effets');
  avis(t(raison === 'instrument' ? '« {nom} » est un instrument : ajoute-le depuis l’onglet Instruments.' : x.instrument ? (x.absent ? '« {nom} » n’est pas installé sur cet ordinateur : ce son reste muet.' : '« {nom} » s’est arrêté. Rouvre-le depuis sa page d’instrument.') : x.absent ? '« {nom} » n’est pas installé sur cet ordinateur : le son passe sans lui.' : '« {nom} » s’est arrêté : le son passe sans lui.', { nom: x.nom }));
}
function arreter(x) { enCours.delete(x.id); tirage.abandonner(x.id); clearTimeout(x.demande); try { x.port?.postMessage({ type: 'fermer' }); } catch { /* déjà fermé */ } x.noeud?.disconnect(); setTimeout(() => x.port?.close(), 1500); for (const f of x.attentes.splice(0)) f(); }
/** Où en est la musique. L'instrument reçoit ses notes à l'heure juste : son horloge tient compte de l'attente d'avant. */
function horloge(x) { const m = moteur, a = m.enLecture ? m.ancres.at(-1) : null; x.noeud?.port.postMessage({ horloge: a ? { temps: a.temps + (x.instrument ? avantDe(x) : 0), noire: a.tick / 96, tempo: etat.projet.tempo, lecture: x.canal || etat.mode === 'morceau' } : { temps: 0, noire: m.position.morceau / 96, tempo: etat.projet.tempo, lecture: false } }); }

/** Démarre ce qui manque, arrête ce qui ne sert plus. */
function accorder() {
  const voulus = new Map(pluginsDuProjet().map((p) => [p.e.id, p])); for (const x of [...enCours.values()]) if (!voulus.has(x.id) || x.ctx !== moteur.ctx) arreter(x);
  for (const [id, p] of voulus) { const x = enCours.get(id); if (!x) demarrer(p, moteur.ctx); else x.porteur = p.porteur.id; } moteur.brancherPistes();
}
export function installerEffets(m, options) {
  moteur = m; ({ garder, automatiser, tirage } = options); m.quandHorloge = () => { for (const x of enCours.values()) horloge(x); };
  const prets = (id, ctx) => (porteurParId(id)?.effets ?? []).filter((e) => e.actif).map((e) => enCours.get(e.id)).filter((x) => x?.pret && x.ctx === ctx);
  m.effetsDe = m.effetsDuCanal = prets; m.instrumentDe = (id, ctx) => { const x = enCours.get(porteurParId(id)?.vst?.id); return x?.pret && x.ctx === ctx ? x : null; };
  quand('projet pistes canaux', accorder);
}
/* ---------- export ---------- */
export class EffetPerdu extends Error { constructor(nom) { super(`effet perdu : ${nom}`); this.nom = nom; } }
/** Des copies des effets, avec les mêmes réglages, pour calculer le morceau sans toucher à ceux que l'on entend. Le calcul s'arrête tous les `paquet` échantillons et les attend. */
export async function copierEffets(debit, paquet, verifier) {
  await lireReglages(); const p = etat.projet, solo = p.pistes.some((x) => x.solo), soloSon = p.canaux.some((x) => x.solo), retard = paquet + 1024, copies = [], absents = [];
  const pistes = p.pistes.filter((x) => !x.muet && (!solo || x.solo) && p.clips.some((c) => c.piste === x.id && !c.auto)), motifs = [...new Set(p.clips.filter((c) => c.motif && pistes.some((x) => x.id === c.piste)).map((c) => c.motif))].map(motifParId);
  const canaux = p.canaux.filter((c) => !c.muet && (!soloSon || c.solo) && motifs.some((m) => m.notes[c.id]?.some((n) => n.t < longueur(m)))); // ceux que l'on entend
  for (const x of pluginsDuProjet()) if (x.e.actif !== false && (x.canal ? canaux : pistes).includes(x.porteur)) { if (effetMort(x.e)) absents.push(x.e.nom); else copies.push(copier(x, debit)); }
  const fermer = () => { for (const x of copies) { try { x.port.postMessage({ type: 'fermer' }); } catch { /* déjà fermé */ } x.noeud?.disconnect(); setTimeout(() => x.port.close(), 1500); } };
  try { await Promise.all(copies.map((x) => x.demarrer())); verifier(); } catch (e) { fermer(); throw e; }
  const pire = (l) => Math.max(0, ...l.map((x) => copies.filter((c) => c.porteur === x.id).reduce((a, c) => a + retard + c.retenu, 0)));
  return {
    absents, fermer, attente: pire(p.canaux) + pire(p.pistes), de: (id) => copies.filter((c) => c.porteur === id && !c.instrument), instrument: (id) => copies.find((c) => c.porteur === id && c.instrument) ?? null, vider: () => Promise.all(copies.map((x) => x.vider())),
    async brancher(ctx, { temps, noire }) {
      if (copies.length) await charge(ctx); for (const x of copies) { x.latence = (retard + x.retenu) / debit; x.noeud = new AudioWorkletNode(ctx, 'effet', reglagesNoeud(retard, x.instrument)); x.noeud.port.onmessage = () => x.repondre('vide'); x.noeud.port.postMessage({ son: x.son, horloge: { temps, noire, tempo: p.tempo, lecture: true } }, [x.son]); }
    },
  };
}
function copier({ e, porteur, instrument }, debit) {
  const son = new MessageChannel(), c = new MessageChannel(); let attendu = null, mort = false;
  const attendre = (type, faire, ms = 20000) => new Promise((ok, non) => { if (mort) return non(new EffetPerdu(e.nom)); const m = setTimeout(() => { attendu = null; non(new EffetPerdu(e.nom)); }, ms); attendu = { type, ok: (v) => { clearTimeout(m); attendu = null; ok(v); }, non: () => { clearTimeout(m); attendu = null; non(new EffetPerdu(e.nom)); } }; faire(); });
  const x = {
    id: e.id, porteur: porteur.id, instrument, port: c.port1, son: son.port1, retenu: 0, repondre: (type, v) => { if (attendu?.type === type) attendu.ok(v); }, vider: () => attendre('vide', () => x.noeud.port.postMessage({ vider: true })),
    async demarrer() {
      x.retenu = JSON.parse(texte(await attendre('O', () => window.postMessage({ effet: { plugin: e.plugin, debit, titre: e.nom, horsLigne: true } }, '*', [son.port2, c.port2])))).latence; const r = reglagesEffets.get(e.id);
      if (r) { await attendre('S', () => { c.port1.postMessage({ type: 'R', octets: Uint8Array.fromBase64(r).buffer }); c.port1.postMessage({ type: 'S' }); }); await new Promise((ok) => setTimeout(ok, 300)); } // certains finissent de se régler un peu après
    },
  };
  c.port1.onmessage = ({ data }) => { if (data.type === 'L') x.retenu = new DataView(data.octets).getUint32(0, true); else if (data.type === 'X' || data.type === 'fin') { mort = true; attendu?.non(); } else x.repondre(data.type, data.octets); }; return x;
}

export const relancerEffets = accorder; // après un changement de débit
export const effetMort = (e) => !!enCours.get(e.id)?.mort;
export const etatEffets = () => [...enCours.values()].map((x) => ({ id: x.id, nom: x.nom, pret: x.pret, mort: x.mort, ouvert: !!x.ouvert, latence: x.latence }));
/** Pour les essais : une commande envoyée telle quelle au programme d'un effet. */
export const commander = (id, type, octets) => enCours.get(id)?.port.postMessage({ type, octets });
/** Lit les réglages de tous les plugins, avant d'enregistrer ou de fermer. */
export async function lireReglages() { await Promise.all([...enCours.values()].filter((x) => x.pret).map((x) => new Promise((ok) => { x.attentes.push(ok); x.port.postMessage({ type: 'S' }); setTimeout(ok, 900); }))); }

/** `porteur` : une piste, ou un son de la table de mixage. */
export function ajouterEffet(porteur, plugin, ouvrir = true) {
  if (porteur.effets.length >= 8) { avis(t('Huit plugins au plus au même endroit.')); return null; }
  const e = { id: identifiant(), plugin: plugin.cle, nom: plugin.nom, actif: true }; porteur.effets = [...porteur.effets, e]; valider('pistes'); if (ouvrir) ouvrirFenetre(e.id); avis(t('« {nom} » ajouté à « {piste} »', { nom: e.nom, piste: porteur.nom })); return e;
}
export function ouvrirFenetre(id) { const x = enCours.get(id); if (!x || x.mort) return; if (x.pret) { x.aOuvrir = false; x.port.postMessage({ type: 'E' }); } else x.aOuvrir = true; }

/** Les boutons qu'une automation peut tourner dans un plugin : [{ id, nom, v }]. */
export const boutonsDe = (id) => new Promise((ok) => { const x = enCours.get(id); if (!x?.pret) return ok([]); x.listes.push(ok); x.port.postMessage({ type: 'N' }); setTimeout(() => ok([]), 3000); });
/** Choisir un bouton dans une liste, pour les plugins où le clic droit ne suffit pas. Les derniers touchés viennent en premier. */
async function choisirBouton(e, ancre) {
  const l = await boutonsDe(e.id), x = enCours.get(e.id); if (!l.length) return void avis(t('« {nom} » n’a aucun bouton à automatiser.', { nom: e.nom })); const recents = x.touches.map((id) => l.find((y) => y.id === id)).filter(Boolean), deja = new Set(etat.projet.clips.map((c) => c.auto));
  const ligne = (y) => ({ nom: y.nom, coche: deja.has(`effet:${e.id}:${y.id}`), faire: () => automatiser(`effet:${e.id}:${y.id}`, y.nom, y.v) }); fermerMenu(); const autres = l.filter((y) => !recents.includes(y)); menu(ancre, [...recents.map(ligne), recents.length && autres.length ? '-' : null, ...autres.map(ligne)]);
}

/** Repart de zéro avec un plugin arrêté. */
export function relancer(id) { const x = enCours.get(id); if (x) arreter(x); accorder(); }
/** La liste des effets d'une piste ou d'un son : les ouvrir, les couper, changer leur ordre, les retirer. */
export function ouvrirEffets(porteur, ancre) {
  const liste = creer('div', { class: 'liste-effets' }), remplir = () => {
    const p = porteurParId(porteur.id); if (!p) return fermerMenu(); const changer = (f) => { f(); valider('pistes'); remplir(); };
    liste.replaceChildren(...p.effets.map((e, i) => { const mort = effetMort(e); return creer('div', { class: `effet${e.actif ? '' : ' inactif'}` },
      creer('button', { class: 'interrupteur', role: 'switch', 'aria-checked': e.actif, 'aria-label': t('Activer {nom}', { nom: e.nom }), onclick: () => changer(() => { p.effets = p.effets.map((x) => (x === e ? { ...x, actif: !x.actif } : x)); }) }),
      creer('button', { class: 'nom-effet', 'data-aide': mort ? 'Relancer ce plugin' : 'Ouvrir la fenêtre du plugin', onclick: () => { if (mort) { relancer(e.id); remplir(); } ouvrirFenetre(e.id); if (!mort) fermerMenu(); } }, e.nom, mort ? creer('small', {}, t('arrêté')) : null),
      creer('button', { class: 'rond', 'aria-label': t('Automatiser {nom}', { nom: e.nom }), 'data-aide': 'Automatiser un bouton de ce plugin', disabled: mort, html: icone('courbe'), onclick: (ev) => { const r = ev.currentTarget.getBoundingClientRect(); choisirBouton(e, souris({ clientX: r.left, clientY: r.bottom + 4 })); } }),
      creer('button', { class: 'rond', 'aria-label': t('Monter {nom}', { nom: e.nom }), 'data-aide': 'Placer avant', disabled: !i, html: icone('haut'), onclick: () => changer(() => { const l = [...p.effets]; l.splice(i, 1); l.splice(i - 1, 0, e); p.effets = l; }) }),
      creer('button', { class: 'rond', 'aria-label': t('Retirer {nom}', { nom: e.nom }), 'data-aide': 'Retirer', html: icone('fermer'), onclick: () => changer(() => { p.effets = p.effets.filter((x) => x !== e); }) })); }),
      ...(p.effets.length ? [] : [creer('p', {}, t('Aucun effet. Glisse un plugin ici pour l’ajouter.'))]));
  };
  remplir(); fiche(ancre, t('Effets de « {nom} »', { nom: porteur.nom }), liste, creer('button', { class: 'petit', onclick: () => { fermerMenu(); $('#pied [data-onglet=plugins]')?.getAttribute('aria-pressed') === 'true' || $('#pied [data-onglet=plugins]').click(); } }, t('Ouvrir les plugins')));
}
