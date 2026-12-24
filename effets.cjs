// Effets VST3 installés sur l'ordinateur : les trouver, et relier chacun à la page. Les plugins restent où ils sont.
const { app, ipcMain, utilityProcess } = require('electron');
const fs = require('fs/promises'), path = require('path');

module.exports = function installerEffets({ fenetre, essai }) {
  const racines = essai ? [process.env.NEXUS_MUSIC_VST3].filter(Boolean) : [path.join(process.env.CommonProgramFiles ?? 'C:\\Program Files\\Common Files', 'VST3'), path.join(process.env.LOCALAPPDATA ?? '', 'Programs', 'Common', 'VST3')];
  const hote = app.isPackaged ? path.join(process.resourcesPath, 'nexus-vst.exe') : path.join(__dirname, 'hote', 'fait', 'nexus-vst.exe');
  let connus = new Map(), fil = null;

  /** Un plugin est un fichier .vst3, ou un dossier .vst3 qui contient le fichier. Rien n'est chargé ici : on lit seulement les noms. */
  async function chercher() {
    const trouves = new Map();
    const voir = async (racine, rel, niveau) => {
      for (const e of await fs.readdir(path.join(racine, rel), { withFileTypes: true }).catch(() => [])) {
        const r = path.join(rel, e.name), cle = r.replaceAll('\\', '/');
        if (/\.vst3$/i.test(e.name)) { const f = e.isDirectory() ? path.join(racine, r, 'Contents', 'x86_64-win', e.name) : path.join(racine, r); if (!trouves.has(cle) && await fs.access(f).then(() => true, () => false)) trouves.set(cle, { cle, nom: e.name.slice(0, -5), dossier: rel.split(path.sep)[0] ?? '', fichier: f }); }
        else if (e.isDirectory() && niveau < 4) await voir(racine, r, niveau + 1);
      }
    };
    for (const r of racines) await voir(r, '', 0); connus = trouves; return [...trouves.values()].map(({ cle, nom, dossier }) => ({ cle, nom, dossier }));
  }
  ipcMain.handle('effets:lire', async () => ({ plugins: await chercher(), pret: await fs.access(hote).then(() => true, () => false) }));

  /** Le son passe par un fil à part, pour qu'une fenêtre de Windows occupée ne le coupe jamais. */
  function ouvrirFil() { if (fil) return fil; const f = fil = utilityProcess.fork(path.join(__dirname, 'effets-fil.cjs'), [], { serviceName: 'Nexus Music – effets' }); f.on('exit', () => { if (fil === f) fil = null; }); return f; }
  ipcMain.on('effet:ouvrir', async (e, { plugin, debit, titre, horsLigne, menu }) => {
    const ports = e.ports; if (!connus.size) await chercher(); const nom = String(plugin).toLowerCase().split('/').pop(), p = connus.get(plugin) ?? [...connus.values()].find((x) => x.cle.toLowerCase().split('/').pop() === nom), f = fenetre();
    if (!p || !f) { ports[1].postMessage({ type: 'X', texte: 'absent' }); return; }
    ouvrirFil().postMessage({ hote, fichier: p.fichier, debit: Number(debit), horsLigne: !!horsLigne, titre: String(titre).slice(0, 120), menu: String(menu ?? '{nom}').slice(0, 200), parent: process.pid, fenetre: f.getNativeWindowHandle().readBigUInt64LE().toString() }, ports);
  });
  app.on('will-quit', () => fil?.kill());
};
