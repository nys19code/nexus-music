// Mises à jour : la version installée est comparée à la plus récente publiée sur GitHub. La nouvelle est téléchargée, vérifiée, puis prend la place de l'ancienne quand Nexus Music se ferme, et il se rouvre.
// On lit seulement un petit fichier posé à côté des installateurs (outils/annoncer.mjs) : rien ne part de l'ordinateur, et rien ne tourne une fois l'application fermée.
const { app, net, shell, dialog } = require('electron');
const fs = require('fs/promises'), { renameSync, writeFileSync } = require('fs'), os = require('os'), path = require('path'), { createHash } = require('crypto'), { spawn } = require('child_process'), { version: INSTALLEE } = require('./package.json');

const MAC = process.platform === 'darwin', DEPOT = 'nys19code/nexus-music', FICHIER = MAC ? 'Installer-Nexus-Music-Mac.dmg' : 'Installer-Nexus-Music-Windows.exe', PAGE = `https://github.com/${DEPOT}/releases/latest`, TAILLE_MAX = 2 * 1024 ** 3;
const plusRecente = (a, b) => { const [x, y] = [a, b].map((v) => v.split('.').map(Number)), i = x.findIndex((n, k) => n !== y[k]); return i >= 0 && x[i] > y[i]; };
const faute = (code, detail = code) => Object.assign(new Error(detail), { maj: code });
const lancer = (f, ...args) => new Promise((ok, non) => { const p = spawn(f, args, { stdio: ['ignore', 'ignore', 'pipe'] }); let dit = ''; p.stderr.on('data', (d) => { dit += d; }); p.on('error', non); p.on('close', (c) => (c ? non(new Error(`${path.basename(f)} : sortie ${c}, ${dit.slice(0, 300)}`)) : ok())); });

/** Sur un Mac qui refuse le remplacement : titre et explication, dans chaque langue. */
const A_LA_MAIN = {
  fr: ['Encore un geste pour finir la mise à jour', 'Ce Mac ne laisse pas Nexus Music se remplacer tout seul. Dans la fenêtre qui va s’ouvrir, glisse Nexus Music dans Applications, puis choisis « Remplacer ».'],
  en: ['One more step to finish the update', 'This Mac does not let Nexus Music replace itself. In the window that is about to open, drag Nexus Music to Applications, then choose “Replace”.'],
  ja: ['アップデートを完了するにはもう一手間必要です', 'このMacではNexus Musicが自動で置き換わりません。次に開くウィンドウで、Nexus Musicを「アプリケーション」にドラッグし、「置き換える」を選んでください。'],
  nl: ['Nog één stap om de update af te ronden', 'Deze Mac laat Nexus Music zichzelf niet vervangen. Sleep in het venster dat zo opent Nexus Music naar Programma’s en kies dan “Vervang”.'],
};

module.exports = function misesAJour({ ipcMain, fenetre, essai, dossier }) {
  const site = essai ? process.env.NEXUS_MUSIC_MAJ : null;  // les essais ont leur propre page, sur cet ordinateur
  let choisie = null, prete = null, arret = null, partir = false;

  async function chercher() {
    if (essai && !site) return { installee: INSTALLEE, nouvelle: false };
    const r = await net.fetch(site ? `${site}/mise-a-jour.json` : `${PAGE}/download/mise-a-jour.json`, { cache: 'no-store', signal: AbortSignal.timeout(15000) }); if (!r.ok) throw faute('reseau', `GitHub répond ${r.status}`);
    const d = await r.json(), derniere = /^\d+\.\d+\.\d+$/.exec(d.version)?.[0]; if (!derniere) throw faute('reseau', `Version illisible : ${d.version}`);
    if (!plusRecente(derniere, INSTALLEE)) { choisie = null; if (!prete) fs.rm(dossier(), { recursive: true, force: true }).catch(() => {}); return { installee: INSTALLEE, nouvelle: false }; } // le téléchargement de la dernière fois ne sert plus
    const { taille, sha256 } = d.fichiers?.[FICHIER] ?? {}; if (!/^[0-9a-f]{64}$/.test(sha256) || !(taille > 0 && taille < TAILLE_MAX)) throw faute('reseau', 'Cette version n’est pas encore prête');
    choisie = { version: derniere, adresse: `${site ?? `https://github.com/${DEPOT}/releases/download/v${derniere}`}/${FICHIER}`, taille, empreinte: sha256 }; return { installee: INSTALLEE, nouvelle: true, version: derniere, taille };
  }

  const juste = async (f, c) => { const h = createHash('sha256'), o = await fs.open(f); try { for await (const b of o.createReadStream()) h.update(b); } finally { await o.close().catch(() => {}); } return h.digest('hex') === c.empreinte; };
  /** Télécharge, et ne garde le fichier que s'il est exactement celui qui est annoncé. */
  async function telecharger(c, dire, signal) {
    const but = path.join(dossier(), `${c.version} ${FICHIER}`), tmp = `${but}.tmp`; if (await juste(but, c).catch(() => false)) return but;
    await fs.rm(dossier(), { recursive: true, force: true }); await fs.mkdir(dossier(), { recursive: true }); const muet = new AbortController(); let garde; const veiller = () => { clearTimeout(garde); garde = setTimeout(() => muet.abort(), 30000); }; veiller();
    try {
      const r = await net.fetch(c.adresse, { cache: 'no-store', signal: AbortSignal.any([signal, muet.signal]) }); if (!r.ok || !r.body) throw faute('reseau', `GitHub répond ${r.status}`); const o = await fs.open(tmp, 'w'), h = createHash('sha256'); let n = 0;
      try { for await (const b of r.body) { veiller(); n += b.length; if (n > c.taille) throw faute('abime'); h.update(b); await o.writeFile(b); dire(n / c.taille); } } finally { await o.close(); }
      if (n !== c.taille || h.digest('hex') !== c.empreinte) throw faute('abime'); await fs.rename(tmp, but); return but;
    } catch (e) { await fs.rm(tmp, { force: true }).catch(() => {}); throw e.maj || e.code === 'ENOSPC' ? e : signal.aborted ? faute('annule') : faute('reseau', e.message); } finally { clearTimeout(garde); }
  }

  /** Sur Mac, la nouvelle application est sortie de son image disque et contrôlée à côté de l'ancienne : à la fermeture, il ne reste qu'à échanger les deux. */
  async function preparerMac(image) {
    const actuelle = process.execPath.replace(/\/Contents\/MacOS\/[^/]+$/, ''), parent = path.dirname(actuelle); if (/\/AppTranslocation\/|^\/Volumes\//.test(actuelle)) throw faute('applications'); await fs.access(parent, fs.constants.W_OK).catch(() => { throw faute('droits'); });
    const atelier = await fs.mkdtemp(path.join(parent, '.nexus-music-')), volume = await fs.mkdtemp(path.join(os.tmpdir(), 'nexus-music-maj-')), neuve = path.join(atelier, 'Nexus Music.app');
    try {
      await lancer('/usr/bin/hdiutil', 'attach', '-quiet', '-nobrowse', '-noautoopen', '-readonly', '-mountpoint', volume, image);
      try { await lancer('/usr/bin/ditto', path.join(volume, 'Nexus Music.app'), neuve); } finally { await lancer('/usr/bin/hdiutil', 'detach', '-quiet', '-force', volume).catch((e) => console.info(e.message)); }
      await lancer('/usr/bin/codesign', '--verify', '--deep', '--strict', neuve); return { actuelle, neuve, atelier, image };
    } catch (e) { await fs.rm(atelier, { recursive: true, force: true }).catch(() => {}); throw e.maj ? e : faute('abime', e.message); } finally { await fs.rmdir(volume).catch(() => {}); }
  }
  async function installer(dire) {
    if (!app.isPackaged && !essai) throw faute('atelier'); if (!choisie) await chercher(); if (!choisie) throw faute('reseau'); if (prete?.version === choisie.version) return; // déjà prête : la fermeture avait été annulée
    arret = new AbortController(); const c = choisie, fichier = await telecharger(c, dire, arret.signal); prete = { version: c.version, fichier, ...(MAC && app.isPackaged ? await preparerMac(fichier) : {}) };
  }

  /** Une fois tout fermé. */
  function echanger() {
    if (!partir || !prete) return; partir = false; const suite = (f, args, cwd) => spawn(f, args, { detached: true, stdio: 'ignore', cwd }).unref();
    if (!app.isPackaged) return writeFileSync(path.join(dossier(), 'lancee.txt'), prete.version); // essais
    if (!MAC) return suite(prete.fichier, ['/mise-a-jour', `/dossier=${path.dirname(process.execPath)}`, `/langue=${langue}`], os.tmpdir());
    const { actuelle, neuve, atelier, image } = prete, ancienne = path.join(atelier, 'ancienne.app');
    try { renameSync(actuelle, ancienne); try { renameSync(neuve, actuelle); } catch (e) { renameSync(ancienne, actuelle); throw e; } } catch (e) {
      console.info(e.message); const [message, detail] = A_LA_MAIN[langue]; dialog.showMessageBoxSync({ type: 'info', message, detail });
      return suite('/bin/sh', ['-c', '/usr/bin/open "$1"; /bin/rm -rf "$2"', 'nexus', image, atelier], '/');
    }
    suite('/bin/sh', ['-c', 'n=0; while kill -0 "$1" 2>/dev/null && [ $n -lt 150 ]; do sleep .2; n=$((n+1)); done; /usr/bin/open "$2"; /bin/rm -rf "$3"', 'nexus', String(process.pid), actuelle, atelier], '/'); // il attend la fin de celle-ci, rouvre la nouvelle, efface l'ancienne, et s'arrête
  }
  app.on('will-quit', echanger); let langue = 'fr';

  const repondre = (faire) => async (...a) => { try { return (await faire(...a)) ?? {}; } catch (e) { console.info('Mise à jour :', e.message); return { installee: INSTALLEE, erreur: e.maj ?? (e.code === 'ENOSPC' ? 'place' : 'reseau') }; } };
  ipcMain.handle('maj:chercher', repondre(chercher)); ipcMain.handle('maj:installer', repondre((e) => { let dernier = -1; return installer((x) => { const k = Math.floor(x * 100); if (k !== dernier && !e.sender.isDestroyed()) { dernier = k; e.sender.send('maj:avance', k / 100); } }); }));
  ipcMain.on('maj:annuler', () => arret?.abort()); ipcMain.on('maj:page', () => { if (!essai) shell.openExternal(PAGE); });
  ipcMain.on('maj:relancer', (_, l) => { if (!prete) return; langue = l in A_LA_MAIN ? l : 'en'; partir = true; fenetre()?.close(); }); ipcMain.on('fermeture:reponse', (_, oui) => { if (!oui) partir = false; }); // l'utilisateur a préféré rester
};
