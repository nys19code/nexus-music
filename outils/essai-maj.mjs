// Essai complet de la mise à jour : une application installée par le vrai installateur trouve une version plus récente, la télécharge, se ferme, est remplacée, puis se rouvre.
// Seulement sur les ordinateurs prêtés par GitHub : ici, on installe pour de bon. node outils/essai-maj.mjs <installateur>
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { annonce } from './annoncer.mjs';
import { attendre, jusqua, ouvrirApplication } from './application.mjs';

if (!process.env.GITHUB_ACTIONS) { console.error('Cet essai installe Nexus Music pour de bon : il ne tourne que sur les ordinateurs de GitHub.'); process.exit(1); }
const MAC = process.platform === 'darwin', installateur = path.resolve(process.argv[2]), octets = fs.readFileSync(installateur), nom = MAC ? 'Installer-Nexus-Music-Mac.dmg' : 'Installer-Nexus-Music-Windows.exe', lieu = path.join(fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'nexus maj '))), 'Mes applications'); fs.mkdirSync(lieu, { recursive: true }); // le nom entier : Windows en donne parfois un abrégé
const lancer = (f, ...args) => execFileSync(f, args, { encoding: 'utf8' }).trim(), ps = (code) => lancer('powershell', '-NoProfile', '-Command', code), dire = (t) => console.log(`  ok   ${t}`), exiger = (vrai, quoi, detail = '') => { if (!vrai) throw new Error(`${quoi} ${detail}`); dire(quoi); };
const application = path.join(lieu, MAC ? 'Nexus Music.app' : 'Nexus Music'), exe = MAC ? path.join(application, 'Contents', 'MacOS', 'Nexus Music') : path.join(application, 'Nexus Music.exe');
/** Les programmes ouverts depuis ce dossier, ou depuis celui des téléchargements de l'application. */
const ouverts = () => (MAC ? lancer('/bin/ps', '-axo', 'pid=,command=').split('\n').filter((l) => l.includes(lieu)).map((l) => l.trim()) : ps(`Get-Process | Where-Object { $_.Path -and ($_.Path.StartsWith('${lieu.replaceAll("'", "''")}', 'OrdinalIgnoreCase') -or $_.Path -like '*mises-a-jour*') } | ForEach-Object { "$($_.Id) $($_.Path)" }`).split(/\r?\n/).filter(Boolean));

// 1. Installer, comme la première fois.
if (MAC) { const v = fs.mkdtempSync(path.join(os.tmpdir(), 'image-')); lancer('/usr/bin/hdiutil', 'attach', '-quiet', '-nobrowse', '-noautoopen', '-readonly', '-mountpoint', v, installateur); lancer('/usr/bin/ditto', path.join(v, 'Nexus Music.app'), application); try { lancer('/usr/bin/hdiutil', 'detach', '-force', v); } catch (e) { console.info(`L'image reste ouverte : ${e.message}`); } }
else exiger(spawnSync(installateur, ['/silencieux', `/dossier=${application}`]).status === 0, 'l’installateur installe', fs.existsSync(path.join(os.tmpdir(), 'nexus-music-installation.txt')) ? fs.readFileSync(path.join(os.tmpdir(), 'nexus-music-installation.txt'), 'utf8') : '');
const raccourci = MAC ? null : path.join(process.env.APPDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Nexus Music.lnk'); if (!MAC) { exiger(fs.existsSync(raccourci), 'le raccourci est dans le menu Démarrer'); fs.rmSync(raccourci); } // enlevé par l'utilisateur : une mise à jour ne doit pas le remettre

// 2. Une fausse page GitHub annonce une version 99.
const serveur = http.createServer((q, r) => { r.end(q.url.endsWith('/mise-a-jour.json') ? JSON.stringify(annonce('99.0.0', [installateur], [nom])) : octets); }); await new Promise((r) => serveur.listen(0, '127.0.0.1', r)); const site = `http://127.0.0.1:${serveur.address().port}`;
let a = null;
try {
  a = await ouvrirApplication(exe, { NEXUS_MUSIC_MAJ: site, NEXUS_MUSIC_ACCUEIL: '1' }); exiger(await jusqua(() => a.js(`/99\\.0\\.0/.test(document.querySelector('.maj[open] h2')?.textContent)`)), 'l’application installée voit la nouvelle version');
  const temoin = path.join(application, ...(MAC ? ['Contents'] : []), 'ancienne version.txt'), avant = a.p.pid; fs.writeFileSync(temoin, 'x'); // il disparaît avec l'ancienne version
  await a.js(`(document.querySelector('.maj .principal').click(), 1)`); let dernier = ''; const ferme = await jusqua(async () => { if (a.sortie() !== null) return true; dernier = await a.js(`document.querySelector('.maj[open]')?.innerText`) ?? dernier; return false; }, 90000); exiger(ferme, 'elle télécharge, vérifie, puis se ferme', dernier);
  exiger(await jusqua(() => !fs.existsSync(temoin) && fs.existsSync(exe), 60000), 'la nouvelle version a pris la place de l’ancienne', `${fs.readdirSync(lieu)} | ${ouverts().join(' ; ')}`);
  exiger(await jusqua(() => ouverts().some((l) => !l.startsWith(`${avant} `) && l.includes(MAC ? 'Contents/MacOS/Nexus Music' : 'Nexus Music.exe')), 30000), 'et elle s’est rouverte toute seule', ouverts().join(' ; '));
  await attendre(4000); if (process.env.CAPTURES && MAC) lancer('/usr/sbin/screencapture', '-x', path.join(process.env.CAPTURES, 'maj-rouverte.png')); exiger(ouverts().some((l) => l.includes(MAC ? 'Contents/MacOS/Nexus Music' : 'Nexus Music.exe')), 'elle reste ouverte');
  exiger(await jusqua(() => fs.readdirSync(lieu).join() === path.basename(application), 15000), 'il ne reste rien de l’ancienne à côté', fs.readdirSync(lieu).join()); exiger(await jusqua(() => !ouverts().some((l) => /mises-a-jour|\/bin\/sh/.test(l)), 15000), 'et plus rien ne tourne pour la mise à jour', ouverts().join(' ; '));
  if (MAC) { lancer('/usr/bin/codesign', '--verify', '--deep', '--strict', application); dire('la signature est intacte'); } else exiger(!fs.existsSync(raccourci), 'le raccourci enlevé n’est pas revenu');

  // 3. Ouverte pour de vrai, sans le mode essai qui cache la fenêtre : c'est ce que voit une personne.
  const fermer = () => { for (const l of ouverts()) try { process.kill(parseInt(l, 10), 'SIGKILL'); } catch { /* déjà fermé */ } }; fermer(); await jusqua(() => !ouverts().length, 15000);
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('NEXUS_MUSIC'))); if (MAC) execFileSync('/usr/bin/open', [application], { env }); else spawn(exe, [], { env, detached: true, stdio: 'ignore' }).unref();
  const fenetres = () => (MAC ? Number(lancer('/usr/bin/osascript', '-l', 'JavaScript', '-e', `ObjC.import('CoreGraphics'); ObjC.deepUnwrap(ObjC.castRefToObject($.CGWindowListCopyWindowInfo($.kCGWindowListOptionOnScreenOnly, 0))).filter((f) => f.kCGWindowOwnerName === 'Nexus Music' && f.kCGWindowLayer === 0 && f.kCGWindowBounds.Width > 800).length`)) : Number(ps(`@(Get-Process | Where-Object { $_.Path -and $_.Path.StartsWith('${lieu.replaceAll("'", "''")}', 'OrdinalIgnoreCase') -and $_.MainWindowHandle -ne 0 }).Count`)));
  const visible = await jusqua(() => fenetres() > 0, 30000); await attendre(4000);
  if (process.env.CAPTURES) { const f = path.join(process.env.CAPTURES, 'fenetre-visible.png'); if (MAC) lancer('/usr/sbin/screencapture', '-x', f); } exiger(visible, 'ouverte normalement, sa fenêtre se voit', ouverts().join(' ; '));
  console.log('Mise à jour complète : tout est bon.');
} catch (e) { console.error(`RATÉ   ${e.message}\n${a?.texte().slice(-2000) ?? ''}`); process.exitCode = 1; }
finally { for (const l of ouverts()) try { process.kill(parseInt(l, 10), 'SIGKILL'); } catch { /* déjà fermé */ } serveur.close(); serveur.closeAllConnections(); }
