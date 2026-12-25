// Fabrique l'application Mac (Apple et Intel), l'essaie, puis crée son installateur : npm run mac, à lancer sur un Mac.
import { packager } from '@electron/packager';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

if (process.platform !== 'darwin') { console.error('À lancer sur un Mac : la signature et l’image disque se font avec ses outils.'); process.exit(1); }
const ici = import.meta.dirname, racine = path.resolve(ici, '..', '..'), { version } = JSON.parse(fs.readFileSync(path.join(racine, 'package.json'), 'utf8')), atelier = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-music-mac-')), sortie = path.join(racine, 'installateurs', 'Installer Nexus Music (Mac).dmg');
const lancer = (f, ...args) => execFileSync(f, args, { stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8' }).trim(), attendre = (ms) => new Promise((r) => setTimeout(r, ms));

const [fait] = await packager({
  dir: racine, out: atelier, name: 'Nexus Music', platform: 'darwin', arch: 'universal', asar: true, overwrite: true, quiet: true, appVersion: version, buildVersion: version, icon: path.join(ici, 'icone.icns'), appBundleId: 'music.nexus.mac', appCategoryType: 'public.app-category.music', darwinDarkModeSupport: true,
  extendInfo: { NSMicrophoneUsageDescription: 'Nexus Music enregistre ta voix ou ton instrument quand tu appuies sur le bouton rouge.', CFBundleDevelopmentRegion: 'fr', CFBundleLocalizations: ['fr', 'en'] },
  ignore: [/^\/(outils|captures|presentation|hote|plugins|installateurs|Application[^/]*|node_modules|\.git|\.github|\.gitignore|\.gitattributes|README\.md|package-lock\.json)($|\/)/, /^\/app\/logo\/original\.png$/, /^\/app\/logo\/icone\.ico$/],
});
const app = path.join(fait, 'Nexus Music.app'), exe = path.join(app, 'Contents', 'MacOS', 'Nexus Music');
for (const f of fs.readdirSync(path.join(app, 'Contents', 'Resources'))) if (/\.lproj$/.test(f) && !/^(fr|en)\.lproj$/.test(f)) fs.rmSync(path.join(app, 'Contents', 'Resources', f), { recursive: true });
lancer('/usr/bin/codesign', '--force', '--deep', '--sign', '-', app); lancer('/usr/bin/codesign', '--verify', '--deep', '--strict', app); // une signature locale : sans elle, un Mac Apple refuse de l'ouvrir
const puces = lancer('/usr/bin/lipo', '-archs', exe); if (!/x86_64/.test(puces) || !/arm64/.test(puces)) throw new Error(`Il manque un processeur : ${puces}`);

/** L'application s'ouvre (cachée et sans son), répond, joue un instrument, puis se ferme sans rien laisser tourner. */
async function essayer(programme) {
  const donnees = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-music-essai-')), p = spawn(programme, ['--remote-debugging-port=0'], { env: { ...process.env, NEXUS_MUSIC_ESSAI: donnees } }); let texte = '', fini = null; p.stderr.on('data', (d) => { texte += d; }); p.on('exit', (c) => { fini = c; });
  try {
    let port, page; for (let i = 0; i < 300 && !port; i++) { await attendre(100); port = texte.match(/127\.0\.0\.1:(\d+)/)?.[1]; } if (!port) throw new Error(`Elle ne s'ouvre pas (sortie ${fini}) : ${texte.slice(0, 600)}`);
    for (let i = 0; i < 100 && !page; i++) { page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === 'page'); if (!page) await attendre(100); }
    const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; }); let n = 0; const js = (expression) => new Promise((r) => { const id = ++n; ws.addEventListener('message', function f(e) { const m = JSON.parse(e.data); if (m.id === id) { ws.removeEventListener('message', f); r(m.result?.result?.value); } }); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } })); });
    for (let i = 0; i < 150 && (await js('document.body?.dataset.pret')) !== '1'; i++) await attendre(100);
    const vu = await js(`[document.title, document.querySelectorAll('.rangee').length, document.documentElement.classList.contains('mac')].join()`), modele = await js(`window.pont.instruments.modele('Essai').then((r) => r.liste.length)`), note = await js(`!!essai.moteur.apercu(essai.etat.projet.canaux[0], 60)`);
    p.kill('SIGTERM'); for (let i = 0; i < 100 && fini === null; i++) await attendre(100); const garde = fs.existsSync(path.join(donnees, 'session.json')); if (!/^(Sans titre|Untitled) – Nexus Music,6,true$/.test(vu) || modele !== 1 || !note || fini === null || !garde) throw new Error(`Essai raté : ${vu}, modèle ${modele}, note ${note}, sortie ${fini}, session ${garde}`);
  } finally { if (fini === null) p.kill('SIGKILL'); }
}
await essayer(exe); console.log(`Application Mac ${version} : ouverte, vérifiée et bien fermée (${puces}).`);

// L'image disque : on glisse l'application dans Applications.
const toutFermer = () => execFileSync('/usr/bin/osascript', ['-e', 'tell application "Finder" to close every window'], { timeout: 20000 }), detacher = async () => { for (let i = 0; ; i++) try { return lancer('/usr/bin/hdiutil', 'detach', '-quiet', volume); } catch (e) { if (i > 8) throw e; await attendre(1500); } };
const scene = path.join(atelier, 'scene'), brute = path.join(atelier, 'brute.dmg'), volume = '/Volumes/Nexus Music'; fs.mkdirSync(path.join(scene, '.background'), { recursive: true }); lancer('/usr/bin/ditto', app, path.join(scene, 'Nexus Music.app')); fs.symlinkSync('/Applications', path.join(scene, 'Applications'));
lancer('/usr/bin/tiffutil', '-cathidpicheck', path.join(ici, 'fond.png'), path.join(ici, 'fond@2x.png'), '-out', path.join(scene, '.background', 'fond.tiff'));
lancer('/usr/bin/hdiutil', 'create', '-quiet', '-volname', 'Nexus Music', '-srcfolder', scene, '-fs', 'HFS+', '-format', 'UDRW', '-ov', brute); lancer('/usr/bin/hdiutil', 'attach', '-quiet', '-noautoopen', '-mountpoint', volume, brute);
try {
  execFileSync('/usr/bin/osascript', ['-e', `tell application "Finder"
  tell disk "Nexus Music"
    open
    set current view of container window to icon view
    set toolbar visible of container window to false
    set statusbar visible of container window to false
    set the bounds of container window to {200, 120, 860, 576}
    set o to the icon view options of container window
    set arrangement of o to not arranged
    set icon size of o to 112
    set text size of o to 13
    set background picture of o to file ".background:fond.tiff"
    set position of item "Nexus Music.app" of container window to {180, 150}
    set position of item "Applications" of container window to {480, 150}
    close
    open
    delay 1
    set the bounds of container window to {200, 120, 850, 566}
    delay 1
    set the bounds of container window to {200, 120, 860, 576}
    delay 3
  end tell
end tell`], { timeout: 60000, stdio: 'inherit' }); // refermer puis rouvrir : sans cela, le Finder n'applique ni le fond ni la taille des icônes
  toutFermer();
} catch (e) { console.info(`La fenêtre de l'installateur reste simple : ${e.message}`); }
if (!fs.existsSync(path.join(volume, '.DS_Store'))) console.info('Le Finder n’a pas gardé l’apparence de la fenêtre.'); lancer('/bin/sync'); await detacher();
fs.mkdirSync(path.dirname(sortie), { recursive: true }); lancer('/usr/bin/hdiutil', 'convert', '-quiet', brute, '-format', 'ULMO', '-ov', '-o', sortie); lancer('/usr/bin/hdiutil', 'verify', '-quiet', sortie);

// Dernier contrôle : l'application telle qu'elle sort de l'installateur.
const installee = path.join(atelier, 'Applications', 'Nexus Music.app'); lancer('/usr/bin/hdiutil', 'attach', '-quiet', '-readonly', '-noautoopen', '-mountpoint', volume, sortie);
try { if (process.env.CAPTURES) { try { lancer('/usr/bin/open', volume); await attendre(4000); lancer('/usr/sbin/screencapture', '-x', path.join(process.env.CAPTURES, 'installateur.png')); toutFermer(); } catch (e) { console.info(`Pas de photo de l'installateur : ${e.message}`); } } lancer('/usr/bin/ditto', path.join(volume, 'Nexus Music.app'), installee); } finally { await detacher(); }
lancer('/usr/bin/codesign', '--verify', '--deep', '--strict', installee); await essayer(path.join(installee, 'Contents', 'MacOS', 'Nexus Music'));
console.log(`${sortie} : ${Math.round(fs.statSync(sortie).size / 1048576)} Mo, installé et rouvert avec succès.`); fs.rmSync(atelier, { recursive: true, force: true });
