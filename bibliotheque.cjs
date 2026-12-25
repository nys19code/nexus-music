// Bibliothèque : les drum kits du dossier personnel, et les autres dossiers de sons choisis par l'utilisateur, où l'on n'écrit jamais.
const fs = require('fs/promises'), path = require('path'), { ARCHIVE, deballer } = require('./archive.cjs');

const AUDIO = /\.(wav|mp3|ogg|flac|m4a|aac|opus|aiff?)$/i, FICHIERS_MAX = 30000, PROFONDEUR_MAX = 10, TAILLE_MAX = 80 * 1024 * 1024, PACK_MAX = 4 * 1024 ** 3, COPIE_MAX = 3 * 1024 ** 3;

module.exports = function installerBibliotheque({ ipcMain, dialog, fenetre, liste, ecrire, depart, packs, perso }) {
  let dossiers = null, vues = []; // vues : les archives du dossier personnel déjà ouvertes
  const lire = async () => (dossiers ??= await fs.readFile(liste(), 'utf8').then((t) => { const x = JSON.parse(t); vues = Array.isArray(x.vues) ? x.vues.filter((v) => typeof v === 'string').slice(-500) : []; return x.dossiers.map((d) => (typeof d === 'string' ? { dossier: d } : { dossier: d?.dossier, pack: !!d?.pack })).filter((d) => typeof d.dossier === 'string' && path.isAbsolute(d.dossier)); }).catch(async () => {
    const d = depart(); return d && await fs.stat(d).then((s) => s.isDirectory(), () => false) ? [{ dossier: d }] : []; // première ouverture : Documents\FL s'il existe
  }));
  const garder = () => ecrire(liste(), JSON.stringify({ dossiers: dossiers.map((d) => (d.pack ? d : d.dossier)), vues }));

  async function parcourir(racine, seuls = false) {
    const trouves = [];
    const voir = async (dossier, rel, niveau) => {
      if (trouves.length >= FICHIERS_MAX) return; const sous = [];
      for (const e of await fs.readdir(dossier, { withFileTypes: true }).catch(() => [])) {
        if (e.name.startsWith('.')) continue;
        if (e.isDirectory() && !seuls && niveau < PROFONDEUR_MAX) sous.push(voir(path.join(dossier, e.name), `${rel}${e.name}/`, niveau + 1)); else if (e.isFile() && AUDIO.test(e.name) && trouves.length < FICHIERS_MAX) trouves.push(rel + e.name);
      }
      await Promise.all(sous);
    };
    await voir(racine, '', 0); return trouves;
  }
  const dansPerso = (d) => perso.contient('kits', d) || path.resolve(d).toLowerCase() === path.resolve(perso.dossier('kits')).toLowerCase();
  const tout = async () => { const m = await miens(); return Promise.all([...m, ...(await lire()).filter((d) => !dansPerso(d.dossier))].map(async ({ dossier: d, pack, perso: mien, seuls }) => ({ dossier: d, pack: !!pack, perso: !!mien, seuls: !!seuls, nom: path.basename(d) || d, absent: !(await fs.stat(d).then((s) => s.isDirectory(), () => false)), fichiers: (await parcourir(d, seuls)).sort() }))); }; // toujours le même ordre : deux sons jumeaux gardent chacun leur nom d'une ouverture à l'autre

  ipcMain.handle('biblio:lire', tout);
  ipcMain.handle('biblio:ajouter', async (_, { titre }) => {
    await lire(); const r = await dialog.showOpenDialog(fenetre(), { title: String(titre), properties: ['openDirectory'] }); if (r.canceled || !r.filePaths[0]) return null;
    const d = path.resolve(r.filePaths[0]); await inscrire(d, false); return tout();
  });
  async function inscrire(d, pack) { await lire(); const deja = dossiers.find((x) => x.dossier.toLowerCase() === d.toLowerCase()); if (deja) deja.pack = pack; else dossiers.push({ dossier: d, pack }); await garder(); return deja?.dossier ?? d; }

  /** Décompresse seulement les fichiers audio d'une archive, dans le dossier personnel. */
  async function ouvrirKit(archive) {
    const cible = await perso.libre('kits', path.basename(archive).replace(ARCHIVE, '')), provisoire = `${cible}.tmp`; await fs.rm(provisoire, { recursive: true, force: true });
    try { const l = await deballer(archive, provisoire, { garder: (n) => AUDIO.test(n), fichierMax: TAILLE_MAX, totalMax: PACK_MAX, nbMax: FICHIERS_MAX }); if (!l.length) return null; await fs.rename(provisoire, cible); return cible; } finally { await fs.rm(provisoire, { recursive: true, force: true }).catch(() => {}); }
  }
  /** Copie les sons d'un dossier téléchargé : on peut ensuite effacer le téléchargement. Trop lourd, il reste où il est. */
  async function copierKit(d) {
    const l = await parcourir(d); if (!l.length) return null; let place = 0; for (const f of l) { place += (await fs.stat(path.join(d, f))).size; if (place > COPIE_MAX) return inscrire(d, true); }
    const cible = await perso.libre('kits', path.basename(d) || 'Kit'), provisoire = `${cible}.tmp`; await fs.rm(provisoire, { recursive: true, force: true });
    try { for (const f of l) { const vers = path.join(provisoire, f); await fs.mkdir(path.dirname(vers), { recursive: true }); await fs.copyFile(path.join(d, f), vers); } await fs.rename(provisoire, cible); return cible; } catch (e) { await fs.rm(provisoire, { recursive: true, force: true }).catch(() => {}); if (e.code === 'ENOSPC') return inscrire(d, true); throw e; }
  }
  /** Importe un drum kit, dossier ou archive. Renvoie aussi le dossier du kit, ou pourquoi ça n'a pas marché. */
  async function importerPack(chemin) {
    try {
      await perso.preparer(); chemin = path.resolve(chemin); const s = await fs.stat(chemin), archive = !s.isDirectory(); if (archive && !ARCHIVE.test(chemin)) return { erreur: 'format' };
      const d = archive ? await ouvrirKit(chemin) : perso.contient('kits', chemin) ? chemin : await copierKit(chemin); if (!d) return { erreur: 'vide' }; return { pack: d, liste: await tout() };
    } catch (e) { console.info(e); return { erreur: /mot de passe/.test(e.message) ? 'protege' : /lourde/.test(e.message) ? 'lourd' : e.code === 'ENOSPC' ? 'place' : /\.(rar|7z)$/i.test(chemin) ? 'rar' : 'illisible' }; }
  }
  /** Ce qui est rangé dans « Drum Kits » : un kit par dossier. Une archive déposée là est ouverte une fois, à côté d'elle. */
  let suite = Promise.resolve(); const miens = () => (suite = suite.catch(() => {}).then(lireMiens)); // l'un après l'autre : une archive ne s'ouvre pas deux fois
  async function lireMiens() {
    const racine = perso.dossier('kits'), lireTout = () => fs.readdir(racine, { withFileTypes: true }).catch(() => []); await lire();
    for (const e of await lireTout()) if (e.isFile() && ARCHIVE.test(e.name)) { const f = path.join(racine, e.name), s = await fs.stat(f).catch(() => null), marque = s && `${e.name}|${s.size}|${Math.round(s.mtimeMs)}`; if (!s || vues.includes(marque)) continue; try { await ouvrirKit(f); } catch (err) { console.info(e.name, err.message); if (err.code === 'EBUSY') continue; } vues.push(marque); await garder(); }
    const l = await lireTout(), kits = l.filter((e) => e.isDirectory() && !e.name.startsWith('.') && !e.name.endsWith('.tmp')).map((e) => ({ dossier: path.join(racine, e.name), pack: true, perso: true })); if (l.some((e) => e.isFile() && AUDIO.test(e.name))) kits.push({ dossier: racine, pack: true, perso: true, seuls: true }); return kits;
  }
  ipcMain.handle('biblio:pack', async (_, { titre, zip, genre }) => { const r = await dialog.showOpenDialog(fenetre(), { title: String(titre), properties: [zip ? 'openFile' : 'openDirectory'], ...(zip ? { filters: [{ name: String(genre), extensions: ['zip', 'rar', '7z'] }] } : {}) }); return r.canceled || !r.filePaths[0] ? null : importerPack(r.filePaths[0]); });
  ipcMain.handle('biblio:pack-depose', (_, chemin) => (typeof chemin === 'string' && path.isAbsolute(chemin) ? importerPack(chemin) : { erreur: 'illisible' }));
  /** Oublie un dossier ; ses fichiers ne sont pas touchés. Un kit du dossier personnel part à la corbeille. */
  ipcMain.handle('biblio:retirer', async (_, dossier) => { await lire(); if (perso.contient('kits', dossier)) { await perso.jeter(path.resolve(dossier)); return tout(); } dossiers = dossiers.filter((d) => d.dossier !== dossier); await garder(); if (typeof dossier === 'string' && path.dirname(path.resolve(dossier)) === path.resolve(packs())) await fs.rm(dossier, { recursive: true, force: true }).catch(() => {}); return tout(); });
  ipcMain.handle('biblio:son', async (_, dossier, rel) => {
    if (typeof dossier !== 'string' || !((await lire()).some((d) => d.dossier === dossier) || dansPerso(dossier)) || typeof rel !== 'string' || !AUDIO.test(rel)) throw new Error('Son hors de la bibliothèque');
    const racine = await fs.realpath(dossier), f = await fs.realpath(path.resolve(racine, rel)), r = path.relative(racine, f); if (!r || r.startsWith('..') || path.isAbsolute(r)) throw new Error('Son hors de la bibliothèque');
    if ((await fs.stat(f)).size > TAILLE_MAX) throw new Error('Son trop lourd'); return fs.readFile(f);
  });
};
