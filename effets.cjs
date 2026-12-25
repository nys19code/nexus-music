// Effets VST3 : ceux livrés avec Nexus Music, ceux du dossier personnel et ceux déjà installés sur l'ordinateur. Les trouver, en importer, montrer leur image, et relier chacun à la page.
const { app, ipcMain, utilityProcess, nativeImage } = require('electron');
const fs = require('fs/promises'), os = require('os'), path = require('path'), { createHash } = require('crypto'), { spawn } = require('child_process'), { ARCHIVE, deballer } = require('./archive.cjs');

const VST3 = /\.vst3$/i, existe = (f) => fs.access(f).then(() => true, () => false), dossier = (f) => fs.stat(f).then((s) => s.isDirectory(), () => false), IMPORT_MAX = 6 * 1024 ** 3;
const binaire = async (f) => ((await dossier(f)) ? path.join(f, 'Contents', 'x86_64-win', path.basename(f)) : f); // un plugin est un fichier .vst3, ou un dossier .vst3 qui contient le fichier

module.exports = function installerEffets({ sans, fenetre, essai, perso, dialog, images }) {
  if (sans) { // le programme qui ouvre les plugins n'existe que pour Windows : sur Mac, un effet répond « absent » et la musique passe
    for (const n of ['lire', 'importer', 'deposer', 'jeter']) ipcMain.handle(`effets:${n}`, () => ({ plugins: [], pret: true })); ipcMain.handle('effets:image', () => null); ipcMain.on('effet:ouvrir', (e) => e.ports[1].postMessage({ type: 'X', texte: 'absent' })); return;
  }
  const fournis = app.isPackaged ? path.join(process.resourcesPath, 'plugins') : path.join(__dirname, 'plugins'), systeme = essai ? [process.env.NEXUS_MUSIC_VST3].filter(Boolean) : [path.join(process.env.CommonProgramFiles ?? 'C:\\Program Files\\Common Files', 'VST3'), path.join(process.env.LOCALAPPDATA ?? '', 'Programs', 'Common', 'VST3')];
  const hote = app.isPackaged ? path.join(process.resourcesPath, 'nexus-vst.exe') : path.join(__dirname, 'hote', 'fait', 'nexus-vst.exe');
  let connus = new Map(), fil = null;

  /** Le numéro de version écrit dans le fichier, pour choisir le plus récent de deux plugins du même nom. */
  const versions = new Map();
  async function version(f) { const s = await fs.stat(f), cle = `${f}|${s.size}|${s.mtimeMs}`; if (!versions.has(cle)) { const b = await fs.readFile(f), i = b.indexOf(Buffer.from([0xbd, 4, 0xef, 0xfe])); versions.set(cle, i < 0 || i + 16 > b.length ? 0 : b.readUInt32LE(i + 8) * 2 ** 32 + b.readUInt32LE(i + 12)); } return versions.get(cle); }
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
    connus = trouves; return [...trouves.values()].map(({ cle, nom, dossier: d, origine }) => ({ cle, nom, dossier: d, origine }));
  }
  const trouver = async (cle) => { if (!connus.has(cle)) await chercher(); const nom = String(cle).toLowerCase().split('/').pop(); return connus.get(cle) ?? [...connus.values()].find((x) => x.cle.toLowerCase().split('/').pop() === nom); };
  const liste = async () => ({ plugins: await chercher(), pret: await existe(hote) }); ipcMain.handle('effets:lire', liste);

  /* ---------- l'image d'un plugin ---------- */
  let file = Promise.resolve();
  /** Ouvre l'effet hors de l'écran le temps de photographier sa fenêtre. Renvoie l'image, ou ce que l'hôte a dit. */
  const photographier = (f) => new Promise((ok) => {
    const p = spawn(hote, [f, '48000', '512', String(process.pid), 'Nexus Music', '0', 'image'], { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true }), recu = [], garde = setTimeout(() => p.kill(), 20000); p.stdout.on('data', (d) => recu.push(d)); p.on('error', () => { clearTimeout(garde); ok({}); });
    p.on('close', () => { clearTimeout(garde); let t = Buffer.concat(recu), image = null, refus = ''; while (t.length >= 5) { const n = t.readUInt32LE(0), type = String.fromCharCode(t[4]), c = t.subarray(5, 4 + n); if (t.length < 4 + n) break; if (type === 'X') refus = c.toString(); if (type === 'I') { const width = c.readUInt32LE(0), height = c.readUInt32LE(4), px = Buffer.from(c.subarray(8)); for (let i = 3; i < px.length; i += 4) px[i] = 255; image = nativeImage.createFromBitmap(px, { width, height }).resize({ width: Math.min(width, 480), quality: 'best' }).toPNG(); } t = t.subarray(4 + n); } ok({ image, refus }); });
  });
  /** L'image est faite une fois, puis gardée tant que le plugin ne change pas. */
  async function portrait(p) {
    const s = await fs.stat(p.fichier), f = path.join(images(), `${createHash('sha1').update(`${p.fichier.toLowerCase()}|${s.size}|${s.mtimeMs}`).digest('hex')}.png`), garde = await fs.readFile(f).catch(() => null); if (garde) return { image: garde.length ? garde : null, refus: '' };
    const r = await (file = file.catch(() => {}).then(() => photographier(p.fichier))); await fs.mkdir(images(), { recursive: true }); await fs.writeFile(f, r.image ?? ''); return r; // vide : pas d'image possible, on ne réessaie pas à chaque fois
  }
  ipcMain.handle('effets:image', async (_, cle) => { const p = await trouver(cle); return p ? (await portrait(p).catch((e) => { console.info(e.message); return {}; })).image ?? null : null; });

  /* ---------- importer un plugin téléchargé ---------- */
  /** Le processeur pour lequel un fichier Windows est fait : 0x8664 pour 64 bits. */
  async function machine(f) { const h = await fs.open(f); try { const b = Buffer.alloc(4096), { bytesRead } = await h.read(b, 0, 4096, 0), i = b.readUInt32LE(0x3c); return bytesRead > 64 && b.toString('latin1', 0, 2) === 'MZ' && i + 6 <= bytesRead ? b.readUInt16LE(i + 4) : 0; } finally { await h.close(); } }
  async function chercherVst(racine, niveau = 0) { const l = [], autres = new Set(); for (const e of await fs.readdir(racine, { withFileTypes: true }).catch(() => [])) { const f = path.join(racine, e.name); if (e.name.startsWith('.') || e.name === '__MACOSX' || e.isSymbolicLink()) continue; if (VST3.test(e.name)) l.push(f); else if (e.isDirectory()) { if (niveau < 6) { const x = await chercherVst(f, niveau + 1); l.push(...x.l); x.autres.forEach((y) => autres.add(y)); } } else if (/\.(exe|msi)$/i.test(e.name)) autres.add('installateur'); else if (/\.dll$/i.test(e.name)) autres.add('vst2'); } return { l, autres }; }
  /** Copie un ou plusieurs plugins dans le dossier personnel. Rien n'est lancé avant d'avoir vérifié que le fichier est un VST3 64 bits pour Windows. */
  async function importerPlugin(chemin) {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'nexus-plugin-'));
    try {
      await perso.preparer(); chemin = path.resolve(chemin); const dans = chemin.split(path.sep), i = dans.findIndex((x, k) => VST3.test(x) && k < dans.length - 1); if (i > 0) chemin = dans.slice(0, i + 1).join(path.sep); // le fichier choisi à l'intérieur d'un plugin en dossier
      if (/\.(exe|msi)$/i.test(chemin)) return { erreur: 'installateur' }; if (/\.dll$/i.test(chemin)) return { erreur: 'vst2' }; let source = chemin;
      if (ARCHIVE.test(chemin) && !(await dossier(chemin))) { await deballer(chemin, path.join(tmp, 'a'), { garder: () => true, aplatir: false, totalMax: IMPORT_MAX, nbMax: 60000 }); source = path.join(tmp, 'a'); }
      const { l, autres } = VST3.test(source) ? { l: [source], autres: new Set() } : (await dossier(source)) ? await chercherVst(source) : { l: [], autres: new Set() }; if (!l.length) return { erreur: ['installateur', 'vst2'].find((x) => autres.has(x)) ?? 'aucun' };
      const noms = [], refus = new Set();
      for (const f of l) {
        const nom = path.basename(f), b = await binaire(f), cible = path.join(perso.dossier('plugins'), nom), neuf = `${cible}.tmp`; if (!(await existe(b))) { refus.add('mac'); continue; } if ((await machine(b)) !== 0x8664) { refus.add('bits'); continue; } if (path.resolve(f).toLowerCase() === cible.toLowerCase()) { noms.push(nom); continue; }
        await fs.rm(neuf, { recursive: true, force: true }); await fs.cp(f, neuf, { recursive: true });
        const p = await photographier((await dossier(neuf)) ? path.join(neuf, 'Contents', 'x86_64-win', nom) : neuf); if (p.refus) { await fs.rm(neuf, { recursive: true, force: true }); refus.add(p.refus === 'instrument' ? 'instrument' : 'casse'); continue; }
        try { await fs.rm(cible, { recursive: true, force: true }); await fs.rename(neuf, cible); } catch (e) { await fs.rm(neuf, { recursive: true, force: true }).catch(() => {}); if (!/EBUSY|EPERM|EACCES/.test(e.code)) throw e; refus.add('ouvert'); continue; }
        const vrai = await binaire(cible), s = await fs.stat(vrai); if (p.image) { await fs.mkdir(images(), { recursive: true }); await fs.writeFile(path.join(images(), `${createHash('sha1').update(`${vrai.toLowerCase()}|${s.size}|${s.mtimeMs}`).digest('hex')}.png`), p.image); } noms.push(nom);
      }
      return noms.length ? { ajoutes: noms, refus: [...refus], ...(await liste()) } : { erreur: [...refus][0] ?? 'aucun' };
    } catch (e) { console.info(e); return { erreur: /mot de passe/.test(e.message) ? 'protege' : /lourde/.test(e.message) ? 'lourd' : e.code === 'ENOSPC' ? 'place' : 'illisible' }; } finally { await fs.rm(tmp, { recursive: true, force: true, maxRetries: 3 }).catch(() => {}); }
  }
  ipcMain.handle('effets:importer', async (_, { titre, genre, dossier: d }) => { const r = await dialog.showOpenDialog(fenetre(), { title: String(titre), properties: [d ? 'openDirectory' : 'openFile'], ...(d ? {} : { filters: [{ name: String(genre), extensions: ['vst3', 'zip', 'rar', '7z'] }] }) }); return r.canceled || !r.filePaths[0] ? null : importerPlugin(r.filePaths[0]); });
  ipcMain.handle('effets:deposer', (_, chemin) => (typeof chemin === 'string' && path.isAbsolute(chemin) ? importerPlugin(chemin) : { erreur: 'illisible' }));
  /** Un plugin du dossier personnel part à la corbeille ; les autres restent où ils sont. */
  ipcMain.handle('effets:jeter', async (_, cle) => { const p = await trouver(cle); if (p?.origine === 'perso') try { await perso.jeter(p.chemin); } catch (e) { console.info(e.message); return { erreur: 'ouvert' }; } return liste(); });

  /** Le son passe par un fil à part, pour qu'une fenêtre de Windows occupée ne le coupe jamais. */
  function ouvrirFil() { if (fil) return fil; const f = fil = utilityProcess.fork(path.join(__dirname, 'effets-fil.cjs'), [], { serviceName: 'Nexus Music – effets' }); f.on('exit', () => { if (fil === f) fil = null; }); return f; }
  ipcMain.on('effet:ouvrir', async (e, { plugin, debit, titre, horsLigne, menu }) => {
    const ports = e.ports, p = await trouver(plugin), f = fenetre();
    if (!p || !f) { ports[1].postMessage({ type: 'X', texte: 'absent' }); return; }
    ouvrirFil().postMessage({ hote, fichier: p.fichier, debit: Number(debit), horsLigne: !!horsLigne, titre: String(titre).slice(0, 120), menu: String(menu ?? '{nom}').slice(0, 200), parent: process.pid, fenetre: f.getNativeWindowHandle().readBigUInt64LE().toString() }, ports);
  });
  app.on('will-quit', () => fil?.kill());
};
