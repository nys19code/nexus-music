// Partie système (Windows et Mac) : la fenêtre, les fichiers de projet et la sauvegarde automatique.
const { app, BrowserWindow, ipcMain, dialog, Menu, shell, systemPreferences } = require('electron');
const fs = require('fs/promises'), { readFileSync } = require('fs'), path = require('path'), { spawn } = require('child_process');

const essai = process.env.NEXUS_MUSIC_ESSAI; // dossier de données à part pendant les essais, sans son
if (essai) app.setPath('userData', essai);
const MAC = process.platform === 'darwin', commeMac = MAC || !!(essai && process.env.NEXUS_MUSIC_MAC); // les essais peuvent montrer la page du Mac sous Windows
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

let fenetre = null;
const donnees = (...p) => path.join(app.getPath('userData'), ...p);
const EXT = 'nxm', filtres = (genre) => [{ name: String(genre || 'Nexus Music'), extensions: [EXT] }];

/** Écrit à côté puis remplace : une coupure de courant ne peut pas laisser un fichier à moitié écrit. */
async function ecrire(chemin, contenu) {
  const tmp = `${chemin}.tmp`;
  await fs.writeFile(tmp, contenu); await fs.rename(tmp, chemin);
}

/** Couleurs de la dernière ouverture, pour que la fenêtre n'apparaisse pas noire avec un thème clair. */
const hex = (v, d) => (/^#[0-9a-f]{6}$/i.test(v) ? v : d); let theme = { fond: '#141416', symbole: '#CBCBD1' };
const lireTheme = () => { try { const t = JSON.parse(readFileSync(donnees('theme.json'), 'utf8')); theme = { fond: hex(t.fond, theme.fond), symbole: hex(t.symbole, theme.symbole) }; } catch { /* première ouverture */ } };
ipcMain.on('theme', (_, t) => { const n = { fond: hex(t?.fond, theme.fond), symbole: hex(t?.symbole, theme.symbole) }; if (n.fond === theme.fond && n.symbole === theme.symbole) return; theme = n; fenetre?.setBackgroundColor(n.fond); if (!MAC) fenetre?.setTitleBarOverlay({ color: n.fond, symbolColor: n.symbole, height: 55 }); ecrire(donnees('theme.json'), JSON.stringify(n)).catch(() => {}); });

function ouvrir() {
  lireTheme();
  fenetre = new BrowserWindow({
    width: 1440, height: 880, minWidth: 1080, minHeight: 660, show: false, enableLargerThanScreen: !!essai, backgroundColor: theme.fond, titleBarStyle: 'hidden',
    ...(MAC ? { trafficLightPosition: { x: 18, y: 20 } } : { icon: path.join(__dirname, 'app', 'logo', 'icone.ico'), titleBarOverlay: { color: theme.fond, symbolColor: theme.symbole, height: 55 } }),
    webPreferences: { preload: path.join(__dirname, 'pont.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false, spellcheck: false, additionalArguments: [`--fond=${theme.fond}`, ...(commeMac ? ['--comme-un-mac'] : [])] },
  });
  if (essai) fenetre.webContents.setAudioMuted(true);
  // La fenêtre se montre quand la page est prête à lancer son animation (au pire, un peu après sa première image), et l'animation part quand elle est à l'écran.
  const dessinee = new Promise((ok) => fenetre.once('ready-to-show', ok)), prete = new Promise((ok) => ipcMain.once('ouverture:prete', ok));
  dessinee.then(() => Promise.race([prete, new Promise((ok) => setTimeout(ok, 1500))])).then(() => { if (!fenetre) return; if (!essai) { fenetre.maximize(); fenetre.show(); } fenetre.webContents.send('ouverture:visible'); });
  fenetre.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  fenetre.webContents.on('will-navigate', (e) => e.preventDefault());
  // Seuls le micro, le choix de la sortie son et les claviers MIDI sont permis, et seulement à notre page.
  const MIDI = new Set(['midi', 'midiSysex']); // Electron demande le second même quand la page ne veut que les notes
  const page = fenetre.webContents, notre = (wc) => wc === page && wc.getURL().startsWith('file://');
  page.session.setPermissionRequestHandler(async (wc, droit, repondre, d) => repondre(notre(wc) && (!MAC || droit !== 'media' || essai || await systemPreferences.askForMediaAccess('microphone')) && ((droit === 'media' && !d.mediaTypes?.includes('video')) || droit === 'speaker-selection' || MIDI.has(droit))));
  page.session.setPermissionCheckHandler((wc, droit, _, d) => !!wc && notre(wc) && ((droit === 'media' && d.mediaType !== 'video') || droit === 'speaker-selection' || MIDI.has(droit)));

  // Avant de fermer, la page propose d'enregistrer et termine sa sauvegarde. Si elle ne donne aucun signe de vie, on ferme quand même.
  let pret = false, garde = 0; const finir = () => { if (!pret) { pret = true; fenetre?.destroy(); } };
  ipcMain.on('fermeture:vue', () => clearTimeout(garde)); ipcMain.on('fermeture:reponse', (_, oui) => { if (oui) finir(); });
  fenetre.on('close', (e) => { if (pret) return; e.preventDefault(); if (fenetre.isMinimized()) fenetre.restore(); clearTimeout(garde); garde = setTimeout(finir, 2500); fenetre.webContents.send('avant-fermeture'); });
  fenetre.on('closed', () => { fenetre = null; });
  fenetre.webContents.on('render-process-gone', () => { pret = true; });
  fenetre.loadFile(path.join(__dirname, 'app', 'index.html'), essai ? { query: { essai: '1', ...(process.env.NEXUS_MUSIC_ACCUEIL ? { accueil: '1' } : {}), ...(process.env.NEXUS_MUSIC_OUVERTURE ? { ouverture: '1' } : {}) } } : {});
}

/** Sur Mac, copier, coller, masquer et quitter passent par le menu en haut de l'écran. */
function menuMac() {
  const fr = app.getLocale().startsWith('fr'), l = (role, a, b) => ({ role, label: fr ? a : b });
  return Menu.buildFromTemplate([
    { label: 'Nexus Music', submenu: [l('about', 'À propos de Nexus Music', 'About Nexus Music'), { type: 'separator' }, l('hide', 'Masquer Nexus Music', 'Hide Nexus Music'), l('hideOthers', 'Masquer les autres', 'Hide Others'), l('unhide', 'Tout afficher', 'Show All'), { type: 'separator' }, l('quit', 'Quitter Nexus Music', 'Quit Nexus Music')] },
    { label: fr ? 'Édition' : 'Edit', submenu: [l('cut', 'Couper', 'Cut'), l('copy', 'Copier', 'Copy'), l('paste', 'Coller', 'Paste'), l('selectAll', 'Tout sélectionner', 'Select All')] },
    { label: fr ? 'Fenêtre' : 'Window', submenu: [l('minimize', 'Placer dans le Dock', 'Minimize'), l('togglefullscreen', 'Plein écran', 'Full Screen'), l('close', 'Fermer', 'Close')] },
  ]);
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (fenetre) { if (fenetre.isMinimized()) fenetre.restore(); fenetre.focus(); } });
  app.whenReady().then(() => { Menu.setApplicationMenu(MAC ? menuMac() : null); ouvrir(); });
  app.on('window-all-closed', () => app.quit()); // rien ne reste en arrière-plan
}

const musique = () => (essai ? donnees('Musique') : app.getPath('music')), perso = require('./perso.cjs')({ ipcMain, shell, musique, essai: !!essai }); app.whenReady().then(perso.preparer);
const propre = (nom) => String(nom || 'Sans titre').replace(/[<>:"/\\|?*\x00-\x1f]/g, '').trim() || 'Sans titre';
const accueil = require('./accueil.cjs')({ ipcMain, shell, ecrire, propre, ext: EXT, essai: !!essai, fichier: () => donnees('accueil.json'), images: () => donnees('images'), session: () => donnees('session.json'), musique, sauter: perso.noms.map((n) => path.join(perso.racine(), n)) });
ipcMain.handle('projet:enregistrer', async (_, { chemin, nom, contenu, titre, genre }) => {
  if (!chemin) {
    const r = await dialog.showSaveDialog(fenetre, { title: titre, defaultPath: path.join(app.getPath('music'), `${propre(nom)}.${EXT}`), filters: filtres(genre) });
    if (r.canceled) return null;
    chemin = r.filePath;
  }
  if (path.extname(chemin).toLowerCase() !== `.${EXT}`) chemin += `.${EXT}`;
  await ecrire(chemin, String(contenu)); await accueil.noter(chemin, String(contenu));
  return { chemin, nom: path.basename(chemin, path.extname(chemin)) };
});
ipcMain.handle('projet:ouvrir', async (_, { titre, genre }) => {
  const r = await dialog.showOpenDialog(fenetre, { title: titre, filters: filtres(genre), properties: ['openFile'] });
  if (r.canceled) return null;
  const chemin = r.filePaths[0], contenu = await fs.readFile(chemin, 'utf8'); await accueil.noter(chemin, contenu); return { chemin, nom: path.basename(chemin, path.extname(chemin)), contenu };
});

/* ---------- export du morceau ---------- */
let cible = null; // la page n'écrit que là où l'utilisateur l'a dit dans la fenêtre de Windows
ipcMain.handle('export:choisir', async (_, { nom, format, titre, genre }) => {
  const ext = format !== 'mp3' ? 'wav' : MAC ? 'm4a' : 'mp3', r = await dialog.showSaveDialog(fenetre, { title: titre, defaultPath: path.join(cible ? path.dirname(cible.chemin) : app.getPath('music'), `${propre(nom)}.${ext}`), filters: [{ name: String(genre), extensions: [ext] }] }); if (r.canceled) return null;
  const chemin = path.extname(r.filePath).toLowerCase() === `.${ext}` ? r.filePath : `${r.filePath}.${ext}`; cible = { chemin, ext }; return { nom: path.basename(chemin) };
});
const programme = (f, args, entree) => new Promise((ok, non) => { const p = spawn(f, args, { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true }); let dit = ''; p.stderr.on('data', (d) => { dit += d; }); p.on('error', (e) => non(new Error(`MP3 : ${e.message}`))); p.on('exit', (c) => (c ? non(new Error(`MP3 : sortie ${c}, ${dit}`)) : ok())); p.stdin.on('error', () => {}); p.stdin.end(entree); });
/** L'encodeur du Mac lit un fichier : un en-tête WAV devant le son (16 bits, stéréo). */
async function enM4a(o, debit, sortie) { const t = Buffer.alloc(44), brut = `${sortie}.wav`; t.write('RIFF', 0); t.writeUInt32LE(36 + o.length, 4); t.write('WAVEfmt ', 8); t.writeUInt32LE(16, 16); t.writeUInt16LE(1, 20); t.writeUInt16LE(2, 22); t.writeUInt32LE(debit, 24); t.writeUInt32LE(debit * 4, 28); t.writeUInt16LE(4, 32); t.writeUInt16LE(16, 34); t.write('data', 36); t.writeUInt32LE(o.length, 40); try { await fs.writeFile(brut, t); await fs.appendFile(brut, o); await programme('/usr/bin/afconvert', ['-f', 'm4af', '-d', 'aac', '-b', '256000', '-q', '127', brut, sortie]); } finally { await fs.unlink(brut).catch(() => {}); } }
/** Un WAV arrive tout fait. Pour un fichier léger, la page donne le son et le système l'encode : en MP3 sous Windows, en M4A sur Mac, qui ne sait pas faire de MP3. */
ipcMain.handle('export:ecrire', async (_, octets, debit) => {
  const { chemin, ext } = cible, o = Buffer.from(octets.buffer, octets.byteOffset, octets.byteLength); if (ext === 'wav') { await ecrire(chemin, o); return o.length; }
  const tmp = `${chemin}.tmp`, mp3 = app.isPackaged ? path.join(process.resourcesPath, 'nexus-mp3.exe') : path.join(__dirname, 'hote', 'fait', 'nexus-mp3.exe'); await fs.writeFile(tmp, ''); // un dossier interdit se voit ici, pas dans l'encodeur
  try { await (MAC ? enM4a(o, Number(debit), tmp) : programme(mp3, [tmp, String(Number(debit))], o)); await fs.rename(tmp, chemin); } catch (e) { await fs.unlink(tmp).catch(() => {}); throw e; }
  return (await fs.stat(chemin)).size;
});
ipcMain.on('export:montrer', () => { if (cible && !essai) shell.showItemInFolder(cible.chemin); });

ipcMain.handle('session:lire', () => fs.readFile(donnees('session.json'), 'utf8').catch(() => null));
ipcMain.handle('session:ecrire', (_, contenu) => ecrire(donnees('session.json'), String(contenu)));
const son = (id) => { if (!/^[0-9a-f]{40}$/.test(id)) throw new Error('Son inconnu'); return donnees('sons', id); };
ipcMain.handle('son:lire', (_, id) => fs.readFile(son(id)).catch(() => null));
ipcMain.handle('son:ecrire', async (_, id, octets) => { const f = son(id); await fs.mkdir(donnees('sons'), { recursive: true }); await fs.access(f).catch(() => ecrire(f, Buffer.from(octets))); });
/** Supprime les sons importés que la session n'utilise plus. */
ipcMain.handle('son:ranger', async (_, gardes) => {
  for (const f of await fs.readdir(donnees('sons')).catch(() => [])) if (/^[0-9a-f]{40}$/.test(f) && !gardes.includes(f)) await fs.unlink(donnees('sons', f)).catch(() => {});
});
require('./bibliotheque.cjs')({ ipcMain, dialog, ecrire, fenetre: () => fenetre, liste: () => donnees('bibliotheque.json'), packs: () => donnees('packs'), perso, depart: () => (essai || MAC ? null : path.join(app.getPath('documents'), 'FL')) });
require('./instruments.cjs')({ ipcMain, dialog, fenetre: () => fenetre, perso, modele: path.join(__dirname, 'exemples', 'Mon instrument') });
require('./effets.cjs')({ fenetre: () => fenetre, essai: !!essai, perso, dialog, images: () => donnees('vignettes') });
require('./mise-a-jour.cjs')({ ipcMain, fenetre: () => fenetre, essai: !!essai, dossier: () => donnees('mises-a-jour') });
ipcMain.on('plein-ecran', () => fenetre?.setFullScreen(!fenetre.isFullScreen()));
