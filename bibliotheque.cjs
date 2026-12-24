// Bibliothèque : les dossiers de sons choisis par l'utilisateur. On y lit des fichiers audio, on n'y écrit jamais.
const fs = require('fs/promises'), path = require('path');

const AUDIO = /\.(wav|mp3|ogg|flac|m4a|aac|opus)$/i, FICHIERS_MAX = 30000, PROFONDEUR_MAX = 10, TAILLE_MAX = 80 * 1024 * 1024;

module.exports = function installerBibliotheque({ ipcMain, dialog, fenetre, liste, ecrire, depart }) {
  let dossiers = null;
  const lire = async () => (dossiers ??= await fs.readFile(liste(), 'utf8').then((t) => JSON.parse(t).dossiers.filter((d) => typeof d === 'string' && path.isAbsolute(d))).catch(async () => {
    const d = depart(); return d && await fs.stat(d).then((s) => s.isDirectory(), () => false) ? [d] : []; // première ouverture : Documents\FL s'il existe
  }));
  const garder = () => ecrire(liste(), JSON.stringify({ dossiers }));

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
  const tout = async () => Promise.all((await lire()).map(async (d) => ({ dossier: d, nom: path.basename(d) || d, absent: !(await fs.stat(d).then((s) => s.isDirectory(), () => false)), fichiers: await parcourir(d) })));

  ipcMain.handle('biblio:lire', tout);
  ipcMain.handle('biblio:ajouter', async (_, { titre }) => {
    await lire(); const r = await dialog.showOpenDialog(fenetre(), { title: String(titre), properties: ['openDirectory'] }); if (r.canceled || !r.filePaths[0]) return null;
    const d = path.resolve(r.filePaths[0]); if (!dossiers.some((x) => x.toLowerCase() === d.toLowerCase())) { dossiers.push(d); await garder(); }
    return tout();
  });
  /** Oublie un dossier ; ses fichiers ne sont pas touchés. */
  ipcMain.handle('biblio:retirer', async (_, dossier) => { await lire(); dossiers = dossiers.filter((d) => d !== dossier); await garder(); return tout(); });
  ipcMain.handle('biblio:son', async (_, dossier, rel) => {
    if (!(await lire()).includes(dossier) || typeof rel !== 'string' || !AUDIO.test(rel)) throw new Error('Son hors de la bibliothèque');
    const racine = await fs.realpath(dossier), f = await fs.realpath(path.resolve(racine, rel)), r = path.relative(racine, f); if (!r || r.startsWith('..') || path.isAbsolute(r)) throw new Error('Son hors de la bibliothèque');
    if ((await fs.stat(f)).size > TAILLE_MAX) throw new Error('Son trop lourd'); return fs.readFile(f);
  });
};
