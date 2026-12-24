// Projets, sons importés et sauvegarde automatique.
import { etat, echantillons, reglagesEffets, charger, projetVide, nouveauCanal, valider, signaler, nommer } from './modele.js';
import { avis, dialogue } from './ui.js';
import { sonParId } from './sons.js';
import { lireReglages } from './effets.js';
import { t } from './langue.js';

const { pont } = window, TAILLE_MAX = 80 * 1024 * 1024;
const cles = () => [...new Set([...etat.projet.canaux.map((c) => c.son), ...etat.projet.clips.map((c) => c.audio ?? '')].filter((s) => s.startsWith('fichier:')))];
/** Les réglages des plugins posés sur les pistes, à garder avec le projet. */
const effets = () => Object.fromEntries(etat.projet.pistes.flatMap((p) => p.effets).filter((e) => reglagesEffets.has(e.id)).map((e) => [e.id, reglagesEffets.get(e.id)]));
function reprendreEffets(l) { reglagesEffets.clear(); for (const [id, r] of Object.entries(l ?? {})) if (/^[\w-]{1,64}$/.test(id) && typeof r === 'string' && /^[A-Za-z0-9+/]*={0,2}$/.test(r)) reglagesEffets.set(id, r); }
let contexte, avantFermer, attente = 0, occupe = Promise.resolve();

/** `finir` termine ce qui est en cours (une prise au micro) avant de changer de projet ou de fermer. */
export function installerFichiers(lireContexte, finir) {
  contexte = lireContexte; avantFermer = finir;
  pont?.avantFermeture(async () => { await avantFermer(); await lireReglages(); await garder(); });
}
/** Sauvegarde automatique, un instant après chaque changement. */
export function garderBientot() { clearTimeout(attente); attente = setTimeout(garder, 900); }
function garder() {
  clearTimeout(attente); if (!pont) return Promise.resolve();
  const contenu = JSON.stringify({ projet: etat.projet, chemin: etat.chemin, modifie: etat.modifie, sons: Object.fromEntries(cles().map((c) => [c, echantillons.get(c)?.nom])), effets: effets() });
  return (occupe = occupe.then(() => pont.ecrireSession(contenu)).catch((e) => { console.error(e); avis(t('La sauvegarde automatique n’a pas pu se faire.')); }));
}

async function recevoir(cle, nom, octets, ecrire = true) {
  const tampon = await contexte().decodeAudioData(octets.slice().buffer);
  echantillons.set(cle, { nom, octets, tampon }); if (ecrire) await pont?.ecrireSon(cle.slice(8), octets);
}

export async function reprendreSession() {
  const lu = await pont?.lireSession(); if (!lu) return false;
  try {
    const s = JSON.parse(lu), manquants = [];
    for (const [cle, nom] of Object.entries(s.sons ?? {})) if (/^fichier:[0-9a-f]{40}$/.test(cle)) { const o = await pont.lireSon(cle.slice(8)); try { await recevoir(cle, nom, new Uint8Array(o), false); } catch { manquants.push(nom); } }
    reprendreEffets(s.effets); charger(s.projet, { chemin: s.chemin ?? null, modifie: !!s.modifie });
    if (manquants.length) avis(t('Son introuvable : {nom}', { nom: manquants.join(', ') }));
    pont.rangerSons(cles().map((c) => c.slice(8))); return true;
  } catch (e) { console.error(e); avis(t('Le dernier projet n’a pas pu être rouvert.')); return false; }
}

/** Demande quoi faire du projet en cours avant de le remplacer. Renvoie faux pour annuler. */
async function quitter() {
  await avantFermer(); if (!etat.modifie) return true;
  const r = await dialogue(t('Enregistrer le projet ?'), t('Les derniers changements de « {nom} » ne sont pas dans un fichier.', { nom: etat.projet.nom }), [[t('Annuler'), ''], [t('Ne pas enregistrer'), 'non'], [t('Enregistrer'), 'oui', true]]);
  return r === 'oui' ? enregistrer() : r === 'non';
}
export async function nouveau(projet = projetVide()) { if (!(await quitter())) return false; charger(projet); garderBientot(); return true; }

export async function enregistrer(sous = false) {
  if (!pont) { avis(t('L’enregistrement marche dans l’application Windows.')); return false; }
  try {
    await lireReglages(); const sons = Object.fromEntries(cles().filter((c) => echantillons.has(c)).map((c) => { const e = echantillons.get(c); return [c, { nom: e.nom, donnees: e.octets.toBase64() }]; }));
    const r = await pont.enregistrer({ chemin: sous ? null : etat.chemin, nom: etat.projet.nom, titre: t('Enregistrer le projet'), genre: t('Projet Nexus Music'), contenu: JSON.stringify({ ...etat.projet, sons, reglages: effets() }) });
    if (!r) return false;
    etat.chemin = r.chemin; nommer(r.nom);
    etat.modifie = false; signaler('historique'); avis(t('Projet enregistré')); return true;
  } catch (e) { console.error(e); avis(t('Impossible d’enregistrer ici. Essaie un autre dossier.')); return false; }
}
export async function ouvrir() {
  if (!pont || !(await quitter())) return;
  try {
    const r = await pont.ouvrir({ titre: t('Ouvrir un projet'), genre: t('Projet Nexus Music') }); if (!r) return; const p = JSON.parse(r.contenu), manquants = [];
    for (const [cle, s] of Object.entries(p.sons ?? {})) if (/^fichier:[0-9a-f]{40}$/.test(cle)) try { await recevoir(cle, String(s.nom ?? 'Son'), Uint8Array.fromBase64(s.donnees)); } catch { manquants.push(s?.nom); }
    reprendreEffets(p.reglages); charger({ ...p, nom: r.nom }, { chemin: r.chemin }); garderBientot(); if (manquants.length) avis(t('Son illisible : {nom}', { nom: manquants.join(', ') }));
  } catch (e) { console.error(e); avis(t('Ce fichier n’est pas un projet Nexus Music.')); }
}

/** Vrai tant que le canal porte le nom de son son : il change alors avec lui. Un nom tapé à la main reste. */
export const nomAutomatique = (c) => [t(sonParId(c.son)?.nom ?? ''), echantillons.get(c.son)?.nom].includes(c.nom);
/** Garde une copie du son avec le projet ; renvoie sa clé. */
export async function garderSon(octets, nom) { const cle = 'fichier:' + [...new Uint8Array(await crypto.subtle.digest('SHA-1', octets))].map((b) => b.toString(16).padStart(2, '0')).join(''); if (!echantillons.has(cle)) await recevoir(cle, nom.slice(0, 40), octets); return cle; }
/** Garde le son, puis crée un canal ou change le son d'un canal. */
async function poser(octets, titre, { remplacer = null, couleur } = {}) {
  const nom = titre.slice(0, 40), cle = await garderSon(octets, nom); if (remplacer && etat.projet.canaux.includes(remplacer)) { if (nomAutomatique(remplacer)) { remplacer.nom = nom; if (couleur) remplacer.couleur = couleur; } remplacer.son = cle; } else { const c = nouveauCanal(cle, { nom, ...(couleur ? { couleur } : {}) }); etat.projet.canaux.push(c); etat.canal = c.id; }
}
export async function ajouterSon(octets, nom, options) { await poser(octets, nom, options); valider('canaux', 'canal'); }

/** Ajoute des fichiers audio au channel rack, ou remplace le son d'un canal. */
export async function importer(fichiers, remplacer = null) {
  let nb = 0;
  for (const f of fichiers) {
    if (f.size > TAILLE_MAX) { avis(t('{nom} est trop lourd (80 Mo au plus).', { nom: f.name })); continue; }
    try {
      await poser(new Uint8Array(await f.arrayBuffer()), f.name.replace(/\.[^.]+$/, ''), { remplacer }); nb++; if (remplacer) break;
    } catch (e) { console.error(e); avis(t('{nom} n’est pas un fichier audio lisible.', { nom: f.name })); }
  }
  if (nb) valider('canaux', 'canal'); return nb;
}

/** Lit des fichiers audio pour les poser dans la playlist : { cle, nom } pour chacun. */
export async function lireAudio(fichiers) {
  const l = []; for (const f of fichiers) { if (f.size > TAILLE_MAX) { avis(t('{nom} est trop lourd (80 Mo au plus).', { nom: f.name })); continue; } const nom = f.name.replace(/\.[^.]+$/, '').slice(0, 40); try { l.push({ cle: await garderSon(new Uint8Array(await f.arrayBuffer()), nom), nom }); } catch (e) { console.info(e); avis(t('{nom} n’est pas un fichier audio lisible.', { nom: f.name })); } } return l;
}
/** Une prise au micro devient un fichier WAV en 24 bits, gardé avec le projet. */
export function poserPrise(voies, debit, nom) {
  const n = voies[0].length, k = voies.length, o = new Uint8Array(44 + n * k * 3), v = new DataView(o.buffer), mot = (p, s) => { for (let i = 0; i < 4; i++) o[p + i] = s.charCodeAt(i); };
  mot(0, 'RIFF'); v.setUint32(4, 36 + n * k * 3, true); mot(8, 'WAVE'); mot(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, k, true); v.setUint32(24, debit, true); v.setUint32(28, debit * k * 3, true); v.setUint16(32, k * 3, true); v.setUint16(34, 24, true); mot(36, 'data'); v.setUint32(40, n * k * 3, true);
  let p = 44; for (let i = 0; i < n; i++) for (let c = 0; c < k; c++) { const x = Math.round(Math.max(-1, Math.min(1, voies[c][i])) * 8388607); o[p++] = x & 255; o[p++] = x >> 8 & 255; o[p++] = x >> 16 & 255; } return garderSon(o, nom);
}
