// Partie Windows : la fenêtre, les fichiers de projet et la sauvegarde automatique.
const { app, BrowserWindow, ipcMain, dialog, Menu } = require('electron');
const fs = require('fs/promises'), path = require('path');

const essai = process.env.NEXUS_MUSIC_ESSAI; // dossier de données à part pendant les essais, sans son
if (essai) app.setPath('userData', essai);
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

let fenetre = null;
const donnees = (...p) => path.join(app.getPath('userData'), ...p);
const EXT = 'nxm', FILTRES = [{ name: 'Projet Nexus Music', extensions: [EXT] }];

/** Écrit à côté puis remplace : une coupure de courant ne peut pas laisser un fichier à moitié écrit. */
async function ecrire(chemin, contenu) {
  const tmp = `${chemin}.tmp`;
  await fs.writeFile(tmp, contenu); await fs.rename(tmp, chemin);
}

function ouvrir() {
  fenetre = new BrowserWindow({
    width: 1440, height: 880, minWidth: 1080, minHeight: 660, show: false, backgroundColor: '#0E0F13', icon: path.join(__dirname, 'app', 'logo', 'icone.ico'),
    titleBarStyle: 'hidden', titleBarOverlay: { color: '#0E0F13', symbolColor: '#C9C9CF', height: 55 },
    webPreferences: { preload: path.join(__dirname, 'pont.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false, spellcheck: false },
  });
  if (essai) fenetre.webContents.setAudioMuted(true);
  else fenetre.once('ready-to-show', () => { fenetre.maximize(); fenetre.show(); });
  fenetre.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  fenetre.webContents.on('will-navigate', (e) => e.preventDefault());
  fenetre.webContents.session.setPermissionRequestHandler((_, __, repondre) => repondre(false));

  // Avant de fermer, la page termine sa sauvegarde ; si elle ne répond pas, on ferme quand même.
  let pret = false;
  fenetre.on('close', (e) => {
    if (pret) return;
    e.preventDefault(); const finir = () => { if (!pret) { pret = true; fenetre?.destroy(); } };
    ipcMain.once('ferme', finir); fenetre.webContents.send('avant-fermeture'); setTimeout(finir, 2500);
  });
  fenetre.on('closed', () => { fenetre = null; });
  fenetre.webContents.on('render-process-gone', () => { pret = true; });
  fenetre.loadFile(path.join(__dirname, 'app', 'index.html'), essai ? { query: { essai: '1' } } : {});
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (fenetre) { if (fenetre.isMinimized()) fenetre.restore(); fenetre.focus(); } });
  app.whenReady().then(() => { Menu.setApplicationMenu(null); ouvrir(); });
  app.on('window-all-closed', () => app.quit()); // rien ne reste en arrière-plan
}

ipcMain.handle('projet:enregistrer', async (_, { chemin, nom, contenu }) => {
  if (!chemin) {
    const propre = String(nom || 'Sans titre').replace(/[<>:"/\\|?*\x00-\x1f]/g, '').trim() || 'Sans titre';
    const r = await dialog.showSaveDialog(fenetre, { title: 'Enregistrer le projet', defaultPath: path.join(app.getPath('music'), `${propre}.${EXT}`), filters: FILTRES });
    if (r.canceled) return null;
    chemin = r.filePath;
  }
  if (path.extname(chemin).toLowerCase() !== `.${EXT}`) chemin += `.${EXT}`;
  await ecrire(chemin, String(contenu));
  return { chemin, nom: path.basename(chemin, path.extname(chemin)) };
});
ipcMain.handle('projet:ouvrir', async () => {
  const r = await dialog.showOpenDialog(fenetre, { title: 'Ouvrir un projet', filters: FILTRES, properties: ['openFile'] });
  if (r.canceled) return null;
  return { chemin: r.filePaths[0], nom: path.basename(r.filePaths[0], path.extname(r.filePaths[0])), contenu: await fs.readFile(r.filePaths[0], 'utf8') };
});

ipcMain.handle('session:lire', () => fs.readFile(donnees('session.json'), 'utf8').catch(() => null));
ipcMain.handle('session:ecrire', (_, contenu) => ecrire(donnees('session.json'), String(contenu)));
const son = (id) => { if (!/^[0-9a-f]{40}$/.test(id)) throw new Error('Son inconnu'); return donnees('sons', id); };
ipcMain.handle('son:lire', (_, id) => fs.readFile(son(id)).catch(() => null));
ipcMain.handle('son:ecrire', async (_, id, octets) => { const f = son(id); await fs.mkdir(donnees('sons'), { recursive: true }); await fs.access(f).catch(() => ecrire(f, Buffer.from(octets))); });
/** Supprime les sons importés que la session n'utilise plus. */
ipcMain.handle('son:ranger', async (_, gardes) => {
  for (const f of await fs.readdir(donnees('sons')).catch(() => [])) if (/^[0-9a-f]{40}$/.test(f) && !gardes.includes(f)) await fs.unlink(donnees('sons', f)).catch(() => {});
});
ipcMain.on('plein-ecran', () => fenetre?.setFullScreen(!fenetre.isFullScreen()));
