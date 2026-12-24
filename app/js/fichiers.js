// Projets, sons importés et sauvegarde automatique.
import { etat, echantillons, charger, projetVide, nouveauCanal, valider, signaler, nommer } from './modele.js';
import { avis, dialogue } from './ui.js';

const { pont } = window, TAILLE_MAX = 80 * 1024 * 1024;
const cles = () => [...new Set(etat.projet.canaux.map((c) => c.son).filter((s) => s.startsWith('fichier:')))];
let ctx, attente = 0, occupe = Promise.resolve();

export function installerFichiers(contexte) {
  ctx = contexte;
  pont?.avantFermeture(() => garder());
}
/** Sauvegarde automatique, un instant après chaque changement. */
export function garderBientot() { clearTimeout(attente); attente = setTimeout(garder, 900); }
function garder() {
  clearTimeout(attente); if (!pont) return Promise.resolve();
  const contenu = JSON.stringify({ projet: etat.projet, chemin: etat.chemin, modifie: etat.modifie, sons: Object.fromEntries(cles().map((c) => [c, echantillons.get(c)?.nom])) });
  return (occupe = occupe.then(() => pont.ecrireSession(contenu)).catch((e) => { console.error(e); avis('La sauvegarde automatique n’a pas pu se faire.'); }));
}

async function recevoir(cle, nom, octets, ecrire = true) {
  const tampon = await ctx.decodeAudioData(octets.slice().buffer);
  echantillons.set(cle, { nom, octets, tampon }); if (ecrire) await pont?.ecrireSon(cle.slice(8), octets);
}

export async function reprendreSession() {
  const lu = await pont?.lireSession(); if (!lu) return false;
  try {
    const s = JSON.parse(lu), manquants = [];
    for (const [cle, nom] of Object.entries(s.sons ?? {})) if (/^fichier:[0-9a-f]{40}$/.test(cle)) { const o = await pont.lireSon(cle.slice(8)); try { await recevoir(cle, nom, new Uint8Array(o), false); } catch { manquants.push(nom); } }
    charger(s.projet, { chemin: s.chemin ?? null, modifie: !!s.modifie });
    if (manquants.length) avis(`Son introuvable : ${manquants.join(', ')}`);
    pont.rangerSons(cles().map((c) => c.slice(8))); return true;
  } catch (e) { console.error(e); avis('Le dernier projet n’a pas pu être rouvert.'); return false; }
}

/** Demande quoi faire du projet en cours avant de le remplacer. Renvoie faux pour annuler. */
async function quitter() {
  if (!etat.modifie) return true;
  const r = await dialogue('Enregistrer le projet ?', `Les derniers changements de « ${etat.projet.nom} » ne sont pas dans un fichier.`, [['Annuler', ''], ['Ne pas enregistrer', 'non'], ['Enregistrer', 'oui', true]]);
  return r === 'oui' ? enregistrer() : r === 'non';
}
export async function nouveau(projet = projetVide()) { if (!(await quitter())) return false; charger(projet); garderBientot(); return true; }

export async function enregistrer(sous = false) {
  if (!pont) { avis('L’enregistrement marche dans l’application Windows.'); return false; }
  try {
    const sons = Object.fromEntries(cles().filter((c) => echantillons.has(c)).map((c) => { const e = echantillons.get(c); return [c, { nom: e.nom, donnees: e.octets.toBase64() }]; }));
    const r = await pont.enregistrer({ chemin: sous ? null : etat.chemin, nom: etat.projet.nom, contenu: JSON.stringify({ ...etat.projet, sons }) });
    if (!r) return false;
    etat.chemin = r.chemin; nommer(r.nom);
    etat.modifie = false; signaler('historique'); avis('Projet enregistré'); return true;
  } catch (e) { console.error(e); avis('Impossible d’enregistrer ici. Essaie un autre dossier.'); return false; }
}
export async function ouvrir() {
  if (!pont || !(await quitter())) return;
  try {
    const r = await pont.ouvrir(); if (!r) return; const p = JSON.parse(r.contenu), manquants = [];
    for (const [cle, s] of Object.entries(p.sons ?? {})) if (/^fichier:[0-9a-f]{40}$/.test(cle)) try { await recevoir(cle, String(s.nom ?? 'Son'), Uint8Array.fromBase64(s.donnees)); } catch { manquants.push(s?.nom); }
    charger({ ...p, nom: r.nom }, { chemin: r.chemin }); garderBientot(); if (manquants.length) avis(`Son illisible : ${manquants.join(', ')}`);
  } catch (e) { console.error(e); avis('Ce fichier n’est pas un projet Nexus Music.'); }
}

/** Ajoute des fichiers audio au channel rack, ou remplace le son d'un canal. */
export async function importer(fichiers, remplacer = null) {
  let nb = 0;
  for (const f of fichiers) {
    if (f.size > TAILLE_MAX) { avis(`${f.name} est trop lourd (80 Mo au plus).`); continue; }
    try {
      const octets = new Uint8Array(await f.arrayBuffer()), cle = 'fichier:' + [...new Uint8Array(await crypto.subtle.digest('SHA-1', octets))].map((b) => b.toString(16).padStart(2, '0')).join(''), nom = f.name.replace(/\.[^.]+$/, '').slice(0, 40);
      await recevoir(cle, nom, octets);
      if (remplacer) { remplacer.son = cle; remplacer.nom = nom; } else { const c = nouveauCanal(cle, { nom }); etat.projet.canaux.push(c); etat.canal = c.id; }
      nb++; if (remplacer) break;
    } catch (e) { console.error(e); avis(`${f.name} n’est pas un fichier audio lisible.`); }
  }
  if (nb) valider('canaux', 'canal'); return nb;
}
