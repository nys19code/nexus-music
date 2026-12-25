// Décompresse une archive téléchargée (.zip, .rar ou .7z) dans un dossier neuf. Rien n'est lancé, et rien ne s'écrit hors de ce dossier.
const fs = require('fs/promises'), path = require('path'), { spawn } = require('child_process'), ouvrirZip = require('./zip.cjs');

const ARCHIVE = /\.(zip|rar|7z)$/i, INUTILE = /(^|\/)(__MACOSX|\.)/, existe = (f) => fs.access(f).then(() => true, () => false);
const lancer = (programme, args) => new Promise((ok) => { let dit = '', faute = ''; const p = spawn(programme, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }), garde = setTimeout(() => p.kill(), 15 * 60e3); p.stdout.on('data', (d) => { if (dit.length < 64e6) dit += d.toString('latin1'); }); p.stderr.on('data', (d) => { if (faute.length < 1e5) faute += d; }); p.on('error', (e) => { clearTimeout(garde); ok({ code: -1, dit, faute: e.message }); }); p.on('exit', (code) => { clearTimeout(garde); ok({ code: code ?? -1, dit, faute }); }); });

/** Tous les vrais fichiers d'un dossier : jamais un raccourci, qui pourrait mener ailleurs. `liens` garde ceux qui restent à l'intérieur : certains plugins Mac en ont besoin. */
async function fichiersDe(racine, rel = '', l = [], liens = false) { for (const e of await fs.readdir(path.join(racine, rel), { withFileTypes: true })) { const r = rel ? `${rel}/${e.name}` : e.name; if (e.isSymbolicLink()) { const f = path.join(racine, r), vers = liens ? await fs.readlink(f) : '/'; if (path.isAbsolute(vers) || !path.resolve(path.dirname(f), vers).startsWith(path.resolve(racine) + path.sep)) await fs.rm(f, { force: true }); } else if (e.isDirectory()) await fichiersDe(racine, r, l, liens); else if (e.isFile()) l.push(r); } return l; }

async function parZip(chemin, cible, { garder, fichierMax, totalMax, nbMax }) {
  const z = await ouvrirZip(chemin);
  try {
    const l = z.entrees.filter((e) => !e.nom.endsWith('/') && garder(e.nom) && !INUTILE.test(e.nom)).slice(0, nbMax); if (l.reduce((a, e) => a + e.taille, 0) > totalMax) throw new Error('Archive trop lourde'); let place = 0;
    for (const e of l) {
      const parts = e.nom.split('/').filter((x) => x && x !== '.' && x !== '..').map((x) => x.replace(/[<>:"|?*\x00-\x1f]/g, '_').replace(/[. ]+$/, '') || '_'), f = path.resolve(cible, ...parts); if (!f.startsWith(cible + path.sep)) continue;
      try { const o = await z.contenu(e, fichierMax); place += o.length; if (place > totalMax) throw new Error('Archive trop lourde'); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, o); } catch (err) { if (/lourde|mot de passe/.test(err.message)) throw err; console.info(e.nom, err.message); }
    }
  } finally { await z.fermer(); }
}
/** Windows et macOS savent lire .rar et .7z avec leur commande « tar » ; sinon, WinRAR ou 7-Zip s'ils sont installés. */
async function parSysteme(chemin, cible, { garder, totalMax, nbMax, liens }) {
  const windows = process.platform === 'win32', tar = windows ? path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : '/usr/bin/tar', liste = await lancer(tar, ['-tvf', chemin]); let protege = /encrypt|passphrase|password/i.test(liste.faute), fait = false;
  if (!liste.code) {
    const tailles = liste.dit.split('\n').map((x) => /^-\S*\s+\S+\s+\S+\s+\S+\s+(\d+)\s/.exec(x)).filter(Boolean).map((x) => +x[1]); if (tailles.length > nbMax * 2 || tailles.reduce((a, b) => a + b, 0) > totalMax) throw new Error('Archive trop lourde');
    const r = await lancer(tar, ['-xf', chemin, '-C', cible]); fait = !r.code; protege ||= /encrypt|passphrase|password/i.test(r.faute); if (!fait) console.info(r.faute.slice(0, 300));
  }
  if (!fait && !protege && windows) for (const [f, args] of [['WinRAR\\UnRAR.exe', ['x', '-y', '-p-', '-idq', '--', chemin, cible + path.sep]], ['7-Zip\\7z.exe', ['x', '-y', '-p', `-o${cible}`, '--', chemin]]]) {
    const programme = path.join(process.env.ProgramFiles ?? 'C:\\Program Files', f); if (!(await existe(programme))) continue; await fs.rm(cible, { recursive: true, force: true }); await fs.mkdir(cible, { recursive: true }); const r = await lancer(programme, args); fait = !r.code; protege = r.code === 11 || /password/i.test(r.faute); if (fait || protege) break;
  }
  if (protege) throw new Error('Archive protégée par un mot de passe'); if (!fait) throw new Error('Archive illisible');
  let place = 0; for (const r of await fichiersDe(cible, '', [], liens)) { const f = path.join(cible, r); if (!garder(r) || INUTILE.test(r)) await fs.rm(f, { force: true }); else if ((place += (await fs.stat(f)).size) > totalMax) throw new Error('Archive trop lourde'); }
}

/** Décompresse dans `cible`, y compris les archives trouvées à l'intérieur. `garder` choisit les fichiers voulus ; `liens` laisse macOS s'en charger, pour garder les droits et les raccourcis d'un plugin Mac. Renvoie leurs chemins. */
async function deballer(chemin, cible, { garder, aplatir = true, fichierMax = 2 ** 31, totalMax = 4 * 1024 ** 3, nbMax = 30000, liens = false }, niveau = 0) {
  const o = { garder: (n) => garder(n) || (niveau < 2 && ARCHIVE.test(n)), fichierMax: niveau ? fichierMax : 2 ** 31, totalMax, nbMax, liens }; cible = path.resolve(cible); await fs.mkdir(cible, { recursive: true });
  if (/\.zip$/i.test(chemin) && !liens) await parZip(chemin, cible, { ...o, fichierMax: Math.max(fichierMax, 1024 ** 3) }); else await parSysteme(chemin, cible, o);
  for (const r of await fichiersDe(cible, '', [], liens)) if (ARCHIVE.test(r)) { const f = path.join(cible, r), dans = f.replace(ARCHIVE, ''), libre = (await existe(dans)) ? `${dans} (archive)` : dans; await deballer(f, libre, { garder, aplatir, fichierMax, totalMax, nbMax, liens }, niveau + 1).catch((e) => console.info(r, e.message)); await fs.rm(f, { force: true }); }
  if (aplatir) for (let i = 0; i < 4; i++) { const l = await fs.readdir(cible, { withFileTypes: true }); if (l.length !== 1 || !l[0].isDirectory()) break; const vide = `${cible}.niveau`; await fs.rename(path.join(cible, l[0].name), vide); await fs.rmdir(cible); await fs.rename(vide, cible); } // un seul dossier à l'intérieur : il ne sert à rien
  return fichiersDe(cible, '', [], liens);
}
module.exports = { ARCHIVE, deballer, fichiersDe };
