// Plugins VST3 : ceux livrés avec Nexus Music, ceux du dossier personnel et ceux déjà installés sur l'ordinateur. Les trouver, dire lesquels sont des instruments, en importer, montrer leur image, et relier chacun à la page.
const { app, ipcMain, utilityProcess, nativeImage } = require('electron');
const fs = require('fs/promises'), os = require('os'), path = require('path'), { createHash } = require('crypto'), { spawn } = require('child_process'), { ARCHIVE, deballer } = require('./archive.cjs');

const MAC = process.platform === 'darwin', VST3 = /\.vst3$/i, existe = (f) => fs.access(f).then(() => true, () => false), dossier = (f) => fs.stat(f).then((s) => s.isDirectory(), () => false), IMPORT_MAX = 6 * 1024 ** 3;
/** Le programme d'un plugin : sous Windows, le fichier .vst3 lui-même ou celui que contient le dossier .vst3 ; sur Mac, c'est toujours un dossier. Vide s'il n'est pas fait pour ce système. */
async function binaire(f) {
  const nom = path.basename(f); if (!(await dossier(f))) return MAC ? '' : f; if (!MAC) return path.join(f, 'Contents', 'x86_64-win', nom);
  const d = path.join(f, 'Contents', 'MacOS'), l = (await fs.readdir(d).catch(() => [])).filter((n) => !n.startsWith('.')); return l.length ? path.join(d, l.includes(nom.slice(0, -5)) ? nom.slice(0, -5) : l[0]) : '';
}
/** Les processeurs pour lesquels un programme est fait, lus dans ses premiers octets. */
async function puces(f) {
  const h = await fs.open(f); try {
    const b = Buffer.alloc(4096), { bytesRead: n } = await h.read(b, 0, 4096, 0); if (n < 64) return [];
    if (!MAC) { const i = b.readUInt32LE(0x3c); return b.toString('latin1', 0, 2) === 'MZ' && i + 6 <= n && b.readUInt16LE(i + 4) === 0x8664 ? ['x64'] : []; }
    const NOMS = { 0x01000007: 'x64', 0x0100000c: 'arm64' }; if (b.readUInt32LE(0) === 0xfeedfacf) return [NOMS[b.readUInt32LE(4)]]; const m = b.readUInt32BE(0), pas = m === 0xcafebabf ? 32 : 20; if (m !== 0xcafebabe && m !== 0xcafebabf) return [];
    return Array.from({ length: Math.min(b.readUInt32BE(4), 16) }, (_, i) => NOMS[b.readUInt32BE(8 + i * pas)]);
  } finally { await h.close(); }
}
const dire = (f, args) => new Promise((ok) => { const p = spawn(f, args, { stdio: ['ignore', 'pipe', 'ignore'] }); let t = ''; p.stdout.on('data', (d) => { t += d; }); p.on('error', () => ok({ code: -1, t })); p.on('close', (code) => ok({ code, t: t.trim() })); });
/** Un Mac Apple sait aussi faire tourner les programmes des Mac Intel, si Rosetta y est installé. */
let rosetta = null; const convient = async (l) => l.includes(process.arch) || (MAC && process.arch === 'arm64' && l.includes('x64') && !(await (rosetta ??= dire('/usr/bin/arch', ['-x86_64', '/usr/bin/true']))).code);

module.exports = function installerEffets({ fenetre, essai, perso, dialog, images }) {
  const fournis = app.isPackaged ? path.join(process.resourcesPath, 'plugins') : path.join(__dirname, MAC ? 'plugins-mac' : 'plugins'), systeme = essai ? [process.env.NEXUS_MUSIC_VST3].filter(Boolean) : MAC ? ['/Library/Audio/Plug-Ins/VST3', path.join(os.homedir(), 'Library', 'Audio', 'Plug-Ins', 'VST3')] : [path.join(process.env.CommonProgramFiles ?? 'C:\\Program Files\\Common Files', 'VST3'), path.join(process.env.LOCALAPPDATA ?? '', 'Programs', 'Common', 'VST3')];
  const HOTE = MAC ? 'nexus-vst' : 'nexus-vst.exe', hote = app.isPackaged ? path.join(process.resourcesPath, HOTE) : path.join(__dirname, 'hote', 'fait', HOTE);
  /** De quoi lancer l'hôte avec ce plugin : un plugin qui n'existe que pour les Mac Intel fait passer l'hôte par Rosetta. */
  const lanceur = async (f) => (MAC && process.arch === 'arm64' && !(await puces(f)).includes('arm64') ? ['/usr/bin/arch', '-x86_64', hote] : [hote]);
  let connus = new Map(), fil = null;

  /** Le numéro de version écrit dans le plugin, pour choisir le plus récent de deux plugins du même nom. */
  const versions = new Map();
  async function version(f) { const s = await fs.stat(f), cle = `${f}|${s.size}|${s.mtimeMs}`; if (!versions.has(cle) && MAC) { const n = (await dire('/usr/bin/plutil', ['-extract', 'CFBundleShortVersionString', 'raw', '-o', '-', path.join(path.dirname(f), '..', 'Info.plist')])).t.split('.').map((x) => parseInt(x, 10) || 0); versions.set(cle, ((n[0] ?? 0) * 65536 + (n[1] ?? 0)) * 2 ** 32 + (n[2] ?? 0) * 65536 + (n[3] ?? 0)); }
    if (!versions.has(cle)) { const b = await fs.readFile(f), i = b.indexOf(Buffer.from([0xbd, 4, 0xef, 0xfe])); versions.set(cle, i < 0 || i + 16 > b.length ? 0 : b.readUInt32LE(i + 8) * 2 ** 32 + b.readUInt32LE(i + 12)); } return versions.get(cle); }
  /** Rien n'est chargé ici : on lit seulement les noms. */
  async function chercher() {
    const trouves = new Map();
    const voir = async (racine, origine, rel, niveau) => {
      for (const e of await fs.readdir(path.join(racine, rel), { withFileTypes: true }).catch(() => [])) {
        const r = path.join(rel, e.name), cle = r.replaceAll('\\', '/'), chemin = path.join(racine, r); if (e.name.startsWith('.')) continue;
        if (VST3.test(e.name)) { const f = await binaire(chemin); if (!trouves.has(cle) && await existe(f)) trouves.set(cle, { cle, nom: e.name.slice(0, -5), dossier: rel.split(path.sep)[0] ?? '', origine, chemin, fichier: f }); }
        else if (e.isDirectory() && niveau < 4) await voir(racine, origine, r, niveau + 1);
      }
    };
    await voir(perso.dossier('plugins'), 'perso', '', 0); for (const r of systeme) await voir(r, 'systeme', '', 0);
    for (const e of await fs.readdir(fournis, { withFileTypes: true }).catch(() => [])) { // livré avec Nexus Music et déjà installé : le plus récent des deux
      if (!VST3.test(e.name)) continue; const chemin = path.join(fournis, e.name), fichier = await binaire(chemin), nom = e.name.slice(0, -5); if (!(await existe(fichier))) continue; const deja = [...trouves.values()].find((x) => x.nom.toLowerCase() === nom.toLowerCase());
      if (!deja) trouves.set(e.name, { cle: e.name, nom, dossier: '', origine: 'fourni', chemin, fichier }); else if (deja.origine === 'systeme' && await version(fichier) > await version(deja.fichier)) Object.assign(deja, { chemin, fichier });
    }
    connus = trouves; await lireGenres(); for (const p of trouves.values()) p.genre = genres.get(await empreinte(p.fichier).catch(() => '')); return [...trouves.values()].map(({ cle, nom, dossier: d, origine, genre }) => ({ cle, nom: genre?.instrument && genre.nom ? genre.nom : nom, dossier: d, origine, instrument: genre ? genre.instrument : null }));
  }
  const trouver = async (cle) => { if (!connus.has(cle)) await chercher(); const nom = String(cle).toLowerCase().split('/').pop(); return connus.get(cle) ?? [...connus.values()].find((x) => x.cle.toLowerCase().split('/').pop() === nom); };
  const liste = async () => ({ plugins: await chercher(), pret: await existe(hote) }); ipcMain.handle('effets:lire', liste);

  /* ---------- instrument ou effet ---------- */
  /** Un fichier et sa date : ce que l'on sait d'un plugin ne vaut plus s'il change. */
  const empreinte = async (f) => { const s = await fs.stat(f); return createHash('sha1').update(`${f.toLowerCase()}|${s.size}|${s.mtimeMs}`).digest('hex'); };
  /** Les programmes qui examinent un plugin ne durent qu'un instant ; si l'on ferme l'application à ce moment-là, ils se ferment avec elle. */
  const passagers = new Set(), suivre = (p) => { passagers.add(p); p.on('close', () => passagers.delete(p)); return p; };
  const genres = new Map(), carnet = () => path.join(images(), 'genres.json'); let genresLus = false, classement = null;
  async function lireGenres() { if (genresLus) return; genresLus = true; try { for (const [e, g] of Object.entries(JSON.parse(await fs.readFile(carnet(), 'utf8')))) if (typeof g?.instrument === 'boolean') genres.set(e, { instrument: g.instrument, nom: typeof g.nom === 'string' ? g.nom.slice(0, 60) : '' }); } catch { /* rien de noté */ } }
  /** Demande au plugin ce qu'il est, sans l'ouvrir. S'il ne répond pas, on le tient pour un effet. */
  const demander = async (f) => { const [programme, ...avant] = await lanceur(f); return new Promise((ok) => {
    const p = suivre(spawn(programme, [...avant, f, '48000', '512', String(process.pid), 'Nexus Music', '0', 'genre'], { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true })), recu = [], garde = setTimeout(() => p.kill(), 20000); p.stdout.on('data', (d) => recu.push(d)); p.on('error', () => { clearTimeout(garde); ok(null); });
    p.on('close', () => { clearTimeout(garde); const b = Buffer.concat(recu); try { const n = b.readUInt32LE(0), r = b[4] === 75 ? JSON.parse(b.subarray(5, 4 + n).toString()) : null; ok({ instrument: !!r?.instrument, nom: String(r?.nom ?? '').trim().slice(0, 60) }); } catch { ok({ instrument: false, nom: '' }); } });
  }); };
  /** Classe les plugins que l'on ne connaît pas encore, trois à la fois, une fois pour toutes. */
  async function classer() {
    if (!(await existe(hote))) return liste(); await chercher(); const file = [...connus.values()].filter((p) => !p.genre); let neufs = 0;
    await Promise.all([1, 2, 3].map(async () => { for (let p; (p = file.shift());) try { const e = await empreinte(p.fichier), g = await demander(p.fichier); if (g) { genres.set(e, g); neufs++; } } catch (e) { console.info(e.message); } }));
    if (neufs) { await fs.mkdir(images(), { recursive: true }); await fs.writeFile(carnet(), JSON.stringify(Object.fromEntries(genres))).catch((e) => console.info(e.message)); } return liste();
  }
  const classerUneFois = () => (classement ??= classer().finally(() => { classement = null; })); ipcMain.handle('effets:classer', classerUneFois);

  /* ---------- l'image d'un plugin ---------- */
  let file = Promise.resolve();
  /** Ouvre l'effet hors de l'écran le temps de photographier sa fenêtre. Renvoie l'image, ou ce que l'hôte a dit. */
  const photographier = async (f, [programme, ...avant] = [hote]) => new Promise((ok) => {
    const p = suivre(spawn(programme, [...avant, f, '48000', '512', String(process.pid), 'Nexus Music', '0', 'image'], { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true })), recu = []; let trop = false; const garde = setTimeout(() => { trop = true; p.kill(); }, 20000); p.stdout.on('data', (d) => recu.push(d)); p.on('error', () => { clearTimeout(garde); ok({}); });
    p.on('close', () => { clearTimeout(garde); let t = Buffer.concat(recu), image = null, refus = '', charge = false; while (t.length >= 5) { const n = t.readUInt32LE(0), type = String.fromCharCode(t[4]), c = t.subarray(5, 4 + n); if (t.length < 4 + n) break; if (type === 'X') refus = c.toString(); if (type === 'O') charge = true; if (type === 'I') { const width = c.readUInt32LE(0), height = c.readUInt32LE(4), px = Buffer.from(c.subarray(8)); for (let i = 3; i < px.length; i += 4) px[i] = 255; image = nativeImage.createFromBitmap(px, { width, height }).resize({ width: Math.min(width, 480), quality: 'best' }).toPNG(); } t = t.subarray(4 + n); } if (!charge && !trop) refus ||= 'arrêt'; ok({ image, refus }); }); // arrêté sans un mot : il plante en s'ouvrant
  });
  /** L'image est faite une fois, puis gardée tant que le plugin ne change pas. */
  async function portrait(p) {
    const f = path.join(images(), `${await empreinte(p.fichier)}.png`), garde = await fs.readFile(f).catch(() => null); if (garde) return { image: garde.length ? garde : null, refus: '' };
    const r = await (file = file.catch(() => {}).then(async () => photographier(p.fichier, await lanceur(p.fichier)))); await fs.mkdir(images(), { recursive: true }); await fs.writeFile(f, r.image ?? ''); return r; // vide : pas d'image possible, on ne réessaie pas à chaque fois
  }
  ipcMain.handle('effets:image', async (_, cle) => { const p = await trouver(cle); return p ? (await portrait(p).catch((e) => { console.info(e.message); return {}; })).image ?? null : null; });

  /* ---------- importer un plugin téléchargé ---------- */
  const INSTALLE = MAC ? /\.(pkg|mpkg|dmg|app)$/i : /\.(exe|msi)$/i, ANCIEN = MAC ? /\.(vst|component)$/i : /\.dll$/i; // ce qui n'est pas un VST3 à copier : un programme d'installation, un plugin d'un autre genre
  async function chercherVst(racine, niveau = 0) { const l = [], autres = new Set(); for (const e of await fs.readdir(racine, { withFileTypes: true }).catch(() => [])) { const f = path.join(racine, e.name); if (e.name.startsWith('.') || e.name === '__MACOSX' || e.isSymbolicLink()) continue; if (VST3.test(e.name)) l.push(f); else if (INSTALLE.test(e.name)) autres.add('installateur'); else if (ANCIEN.test(e.name)) autres.add('vst2'); else if (e.isDirectory()) { if (niveau < 6) { const x = await chercherVst(f, niveau + 1); l.push(...x.l); x.autres.forEach((y) => autres.add(y)); } } } return { l, autres }; }
  /** Copie un ou plusieurs plugins dans le dossier personnel. Rien n'est lancé avant d'avoir vérifié que le fichier est un VST3 pour ce système et ce processeur. */
  async function importerPlugin(chemin) {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'nexus-plugin-'));
    try {
      await perso.preparer(); chemin = path.resolve(chemin); const dans = chemin.split(path.sep), i = dans.findIndex((x, k) => VST3.test(x) && k < dans.length - 1); if (i > 0) chemin = dans.slice(0, i + 1).join(path.sep); // le fichier choisi à l'intérieur d'un plugin en dossier
      if (INSTALLE.test(chemin)) return { erreur: 'installateur' }; if (ANCIEN.test(chemin)) return { erreur: 'vst2' }; let source = chemin;
      if (ARCHIVE.test(chemin) && !(await dossier(chemin))) { await deballer(chemin, path.join(tmp, 'a'), { garder: () => true, aplatir: false, totalMax: IMPORT_MAX, nbMax: 60000, liens: MAC }); source = path.join(tmp, 'a'); }
      const { l, autres } = VST3.test(source) ? { l: [source], autres: new Set() } : (await dossier(source)) ? await chercherVst(source) : { l: [], autres: new Set() }; if (!l.length) return { erreur: ['installateur', 'vst2'].find((x) => autres.has(x)) ?? 'aucun' };
      const noms = [], refus = new Set();
      for (const f of l) {
        const nom = path.basename(f), b = await binaire(f), cible = path.join(perso.dossier('plugins'), nom), neuf = `${cible}.tmp`; if (!(await existe(b))) { refus.add('mac'); continue; } if (!(await convient(await puces(b)))) { refus.add('bits'); continue; } if (path.resolve(f).toLowerCase() === cible.toLowerCase()) { noms.push(nom); continue; }
        await fs.rm(neuf, { recursive: true, force: true }); await fs.cp(f, neuf, { recursive: true, verbatimSymlinks: true });
        const dedans = (await dossier(neuf)) ? path.join(neuf, path.relative(f, b)) : neuf, p = await photographier(dedans, await lanceur(dedans)); if (p.refus) { await fs.rm(neuf, { recursive: true, force: true }); refus.add('casse'); continue; }
        try { await fs.rm(cible, { recursive: true, force: true }); await fs.rename(neuf, cible); } catch (e) { await fs.rm(neuf, { recursive: true, force: true }).catch(() => {}); if (!/EBUSY|EPERM|EACCES/.test(e.code)) throw e; refus.add('ouvert'); continue; }
        if (p.image) { await fs.mkdir(images(), { recursive: true }); await fs.writeFile(path.join(images(), `${await empreinte(await binaire(cible))}.png`), p.image); } noms.push(nom);
      }
      return noms.length ? { ajoutes: noms, refus: [...refus], ...(await classer()) } : { erreur: [...refus][0] ?? 'aucun' };
    } catch (e) { console.info(e); return { erreur: /mot de passe/.test(e.message) ? 'protege' : /lourde/.test(e.message) ? 'lourd' : e.code === 'ENOSPC' ? 'place' : 'illisible' }; } finally { await fs.rm(tmp, { recursive: true, force: true, maxRetries: 3 }).catch(() => {}); }
  }
  ipcMain.handle('effets:importer', async (_, { titre, genre, dossier: d }) => { const r = await dialog.showOpenDialog(fenetre(), { title: String(titre), properties: d ? ['openDirectory'] : MAC ? ['openFile', 'openDirectory'] : ['openFile'], ...(d ? {} : { filters: [{ name: String(genre), extensions: ['vst3', 'zip', 'rar', '7z'] }] }) }); return r.canceled || !r.filePaths[0] ? null : importerPlugin(r.filePaths[0]); });
  ipcMain.handle('effets:deposer', (_, chemin) => (typeof chemin === 'string' && path.isAbsolute(chemin) ? importerPlugin(chemin) : { erreur: 'illisible' }));
  /** Un plugin du dossier personnel part à la corbeille ; les autres restent où ils sont. */
  ipcMain.handle('effets:jeter', async (_, cle) => { const p = await trouver(cle); if (p?.origine === 'perso') try { await perso.jeter(p.chemin); } catch (e) { console.info(e.message); return { erreur: 'ouvert' }; } return liste(); });

  /** Le son passe par un fil à part, pour qu'une fenêtre de Windows occupée ne le coupe jamais. */
  function ouvrirFil() { if (fil) return fil; const f = fil = utilityProcess.fork(path.join(__dirname, 'effets-fil.cjs'), [], { serviceName: 'Nexus Music – effets' }); f.on('exit', () => { if (fil === f) fil = null; }); return f; }
  ipcMain.on('effet:ouvrir', async (e, { plugin, debit, titre, horsLigne, menu }) => {
    const ports = e.ports, p = await trouver(plugin), f = fenetre();
    if (!p || !f) { ports[1].postMessage({ type: 'X', texte: 'absent' }); return; }
    ouvrirFil().postMessage({ hote: await lanceur(p.fichier), fichier: p.fichier, debit: Number(debit), horsLigne: !!horsLigne, titre: String(titre).slice(0, 120), menu: String(menu ?? '{nom}').slice(0, 200), parent: process.pid, fenetre: MAC ? f.getMediaSourceId().split(':')[1] : f.getNativeWindowHandle().readBigUInt64LE().toString() }, ports);
  });
  app.on('will-quit', () => { fil?.kill(); for (const p of passagers) p.kill(); });
};
