// Le dossier personnel « Nexus Music », dans Musique : les projets, et un sous-dossier pour ce que chacun ajoute. Ce qu'on y dépose apparaît dans l'application.
const fs = require('fs/promises'), path = require('path');
const SOUS = { plugins: 'Plugins', kits: 'Drum Kits', instruments: 'Instruments' };

module.exports = function dossierPersonnel({ ipcMain, shell, musique, essai, sans = [] }) {
  const racine = () => path.join(musique(), 'Nexus Music'), dossier = (nom) => path.join(racine(), SOUS[nom]);
  const preparer = () => Promise.all(Object.keys(SOUS).filter((n) => !sans.includes(n)).map((n) => fs.mkdir(dossier(n), { recursive: true }))).catch((e) => console.info(e.message));
  /** Vrai si ce chemin est rangé directement dans l'un des sous-dossiers. */
  const contient = (nom, chemin) => typeof chemin === 'string' && path.dirname(path.resolve(chemin)).toLowerCase() === path.resolve(dossier(nom)).toLowerCase();
  /** Un nom libre dans un sous-dossier, sans rien écraser. */
  async function libre(nom, souhait, ext = '') { const n = souhait.replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').replace(/[. ]+$/, '').trim().slice(0, 80) || 'Sans titre'; let c = path.join(dossier(nom), n + ext); for (let i = 2; await fs.access(c).then(() => true, () => false); i++) c = path.join(dossier(nom), `${n} ${i}${ext}`); return c; }
  /** À la corbeille de Windows, pour pouvoir revenir en arrière. */
  const jeter = (chemin) => (essai ? fs.rm(chemin, { recursive: true, force: true }) : shell.trashItem(chemin));
  const montrer = (chemin) => { if (!essai) shell.openPath(chemin); };
  ipcMain.handle('perso:lire', async () => { await preparer(); return { racine: racine() }; });
  ipcMain.on('perso:ouvrir', async (_, nom) => { await preparer(); montrer(SOUS[nom] ? dossier(nom) : racine()); });
  return { racine, dossier, preparer, contient, libre, jeter, montrer, noms: Object.values(SOUS) };
};
