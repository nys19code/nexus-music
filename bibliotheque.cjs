// Bibliothèque : les dossiers de sons et les drum packs choisis par l'utilisateur. On y lit des fichiers audio, on n'y écrit jamais ; les packs en .zip sont décompressés à part.
const fs = require('fs/promises'), path = require('path'), ouvrirZip = require('./zip.cjs');

const AUDIO = /\.(wav|mp3|ogg|flac|m4a|aac|opus)$/i, FICHIERS_MAX = 30000, PROFONDEUR_MAX = 10, TAILLE_MAX = 80 * 1024 * 1024, PACK_MAX = 4 * 1024 ** 3;

module.exports = function installerBibliotheque({ ipcMain, dialog, fenetre, liste, ecrire, depart, packs }) {
  let dossiers = null;
  const lire = async () => (dossiers ??= await fs.readFile(liste(), 'utf8').then((t) => JSON.parse(t).dossiers.map((d) => (typeof d === 'string' ? { dossier: d } : { dossier: d?.dossier, pack: !!d?.pack })).filter((d) => typeof d.dossier === 'string' && path.isAbsolute(d.dossier))).catch(async () => {
    const d = depart(); return d && await fs.stat(d).then((s) => s.isDirectory(), () => false) ? [{ dossier: d }] : []; // première ouverture : Documents\FL s'il existe
  }));
  const garder = () => ecrire(liste(), JSON.stringify({ dossiers: dossiers.map((d) => (d.pack ? d : d.dossier)) }));

  async function parcourir(racine) {
    const trouves = [];
    const voir = async (dossier, rel, niveau) => {
      if (trouves.length >= FICHIERS_MAX) return; const sous = [];
      for (const e of await fs.readdir(dossier, { withFileTypes: true }).catch(() => [])) {
        if (e.name.startsWith('.')) continue;
        if (e.isDirectory() && niveau < PROFONDEUR_MAX) sous.push(voir(path.join(dossier, e.name), `${rel}${e.name}/`, niveau + 1)); else if (e.isFile() && AUDIO.test(e.name) && trouves.length < FICHIERS_MAX) trouves.push(rel + e.name);
      }
      await Promise.all(sous);
    };
    await voir(racine, '', 0); return trouves;
  }
  const tout = async () => Promise.all((await lire()).map(async ({ dossier: d, pack }) => ({ dossier: d, pack: !!pack, nom: path.basename(d) || d, absent: !(await fs.stat(d).then((s) => s.isDirectory(), () => false)), fichiers: (await parcourir(d)).sort() }))); // toujours le même ordre : deux sons jumeaux gardent chacun leur nom d'une ouverture à l'autre

  ipcMain.handle('biblio:lire', tout);
  ipcMain.handle('biblio:ajouter', async (_, { titre }) => {
    await lire(); const r = await dialog.showOpenDialog(fenetre(), { title: String(titre), properties: ['openDirectory'] }); if (r.canceled || !r.filePaths[0]) return null;
    const d = path.resolve(r.filePaths[0]); await inscrire(d, false); return tout();
  });
  async function inscrire(d, pack) { await lire(); const deja = dossiers.find((x) => x.dossier.toLowerCase() === d.toLowerCase()); if (deja) deja.pack = pack; else dossiers.push({ dossier: d, pack }); await garder(); return deja?.dossier ?? d; }

  /** Décompresse seulement les fichiers audio d'une archive, dans le dossier de l'application. */
  async function deballer(zip) {
    const nom = path.basename(zip, path.extname(zip)).replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ').replace(/[. ]+$/, '').trim().slice(0, 80) || 'Pack'; let cible = path.join(packs(), nom); for (let n = 2; await fs.access(cible).then(() => true, () => false); n++) cible = path.join(packs(), `${nom} ${n}`);
    const z = await ouvrirZip(zip), provisoire = `${cible}.tmp`;
    try {
      const l = z.entrees.filter((e) => AUDIO.test(e.nom) && !/(^|\/)(__MACOSX|\.)/.test(e.nom)).slice(0, FICHIERS_MAX); if (!l.length) return null; if (l.reduce((a, e) => a + e.taille, 0) > PACK_MAX) throw new Error('Archive trop lourde');
      const tete = l[0].nom.split('/')[0], commun = l.every((e) => e.nom.startsWith(`${tete}/`)) ? tete.length + 1 : 0; let place = 0;
      for (const e of l) {
        const parts = e.nom.slice(commun).split('/').filter((x) => x && x !== '.' && x !== '..').map((x) => x.replace(/[<>:"|?*\x00-\x1f]/g, '_').replace(/[. ]+$/, '') || '_'), f = path.resolve(provisoire, ...parts); if (!f.startsWith(provisoire + path.sep)) continue;
        try { const o = await z.contenu(e, TAILLE_MAX); place += o.length; if (place > PACK_MAX) throw new Error('Archive trop lourde'); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, o); } catch (err) { if (/lourde|mot de passe/.test(err.message)) throw err; console.info(e.nom, err.message); }
      }
      if (!(await fs.access(provisoire).then(() => true, () => false))) return null; await fs.rename(provisoire, cible); return cible;
    } catch (e) { await fs.rm(provisoire, { recursive: true, force: true }); throw e; } finally { await z.fermer(); }
  }
  /** Importe un drum pack : un dossier reste où il est, un .zip est décompressé. Renvoie aussi le dossier du pack, ou pourquoi ça n'a pas marché. */
  async function importerPack(chemin) {
    try {
      const s = await fs.stat(chemin), zip = !s.isDirectory(); if (zip && !/\.zip$/i.test(chemin)) return { erreur: 'format' };
      const d = zip ? await deballer(chemin) : path.resolve(chemin); if (!d || (!zip && !(await parcourir(d)).length)) return { erreur: 'vide' }; return { pack: await inscrire(d, true), liste: await tout() };
    } catch (e) { console.info(e); return { erreur: /mot de passe/.test(e.message) ? 'protege' : 'illisible' }; }
  }
  ipcMain.handle('biblio:pack', async (_, { titre, zip, genre }) => { const r = await dialog.showOpenDialog(fenetre(), { title: String(titre), properties: [zip ? 'openFile' : 'openDirectory'], ...(zip ? { filters: [{ name: String(genre), extensions: ['zip'] }] } : {}) }); return r.canceled || !r.filePaths[0] ? null : importerPack(r.filePaths[0]); });
  ipcMain.handle('biblio:pack-depose', (_, chemin) => (typeof chemin === 'string' && path.isAbsolute(chemin) ? importerPack(chemin) : { erreur: 'illisible' }));
  /** Oublie un dossier ; ses fichiers ne sont pas touchés. Un pack décompressé par l'application est effacé avec elle : l'archive d'origine reste. */
  ipcMain.handle('biblio:retirer', async (_, dossier) => { await lire(); dossiers = dossiers.filter((d) => d.dossier !== dossier); await garder(); if (typeof dossier === 'string' && path.dirname(path.resolve(dossier)) === path.resolve(packs())) await fs.rm(dossier, { recursive: true, force: true }).catch(() => {}); return tout(); });
  ipcMain.handle('biblio:son', async (_, dossier, rel) => {
    if (!(await lire()).some((d) => d.dossier === dossier) || typeof rel !== 'string' || !AUDIO.test(rel)) throw new Error('Son hors de la bibliothèque');
    const racine = await fs.realpath(dossier), f = await fs.realpath(path.resolve(racine, rel)), r = path.relative(racine, f); if (!r || r.startsWith('..') || path.isAbsolute(r)) throw new Error('Son hors de la bibliothèque');
    if ((await fs.stat(f)).size > TAILLE_MAX) throw new Error('Son trop lourd'); return fs.readFile(f);
  });
};
