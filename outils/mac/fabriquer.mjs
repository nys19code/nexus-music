// Fabrique l'application Mac (Apple et Intel), l'essaie, puis crée son installateur : npm run mac, à lancer sur un Mac.
import { packager } from '@electron/packager';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { attendre, essayerEffets, jusqua, ouvrirApplication } from '../application.mjs';
import { compilerHote } from '../hote.mjs';

if (process.platform !== 'darwin') { console.error('À lancer sur un Mac : la signature et l’image disque se font avec ses outils.'); process.exit(1); }
const ici = import.meta.dirname, racine = path.resolve(ici, '..', '..'), { version } = JSON.parse(fs.readFileSync(path.join(racine, 'package.json'), 'utf8')), atelier = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-music-mac-')), sortie = path.join(racine, 'installateurs', 'Installer Nexus Music (Mac).dmg');
const lancer = (f, ...args) => execFileSync(f, args, { stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8' }).trim();
if (!compilerHote({ dire: false })) { console.error('Il manque les outils de développement d’Apple : sans eux, les plugins ne marcheraient pas.'); process.exit(1); }

const [fait] = await packager({
  dir: racine, out: atelier, name: 'Nexus Music', platform: 'darwin', arch: 'universal', asar: true, overwrite: true, quiet: true, appVersion: version, buildVersion: version, icon: path.join(ici, 'icone.icns'), appBundleId: 'music.nexus.mac', appCategoryType: 'public.app-category.music', darwinDarkModeSupport: true,
  extendInfo: { NSMicrophoneUsageDescription: 'Nexus Music enregistre ta voix ou ton instrument quand tu appuies sur le bouton rouge.', CFBundleDevelopmentRegion: 'fr', CFBundleLocalizations: ['fr', 'en', 'ja', 'nl'] },
  ignore: [/^\/(outils|captures|presentation|hote|plugins|plugins-mac|installateurs|Application[^/]*|node_modules|\.git|\.github|\.gitignore|\.gitattributes|README\.md|package-lock\.json)($|\/)/, /^\/app\/logo\/original\.png$/, /^\/app\/logo\/icone\.ico$/],
});
const app = path.join(fait, 'Nexus Music.app'), exe = path.join(app, 'Contents', 'MacOS', 'Nexus Music');
for (const f of fs.readdirSync(path.join(app, 'Contents', 'Resources'))) if (/\.lproj$/.test(f) && !/^(fr|en|ja|nl)\.lproj$/.test(f)) fs.rmSync(path.join(app, 'Contents', 'Resources', f), { recursive: true });
// Les effets et le programme qui les fait tourner : déjà faits pour les deux processeurs, ils entrent une fois l'application assemblée.
const dedans = path.join(app, 'Contents', 'Resources'); lancer('/usr/bin/ditto', path.join(racine, 'plugins-mac'), path.join(dedans, 'plugins')); fs.copyFileSync(path.join(racine, 'plugins', 'Licences.txt'), path.join(dedans, 'Licences.txt')); lancer('/usr/bin/ditto', path.join(racine, 'hote', 'fait', 'nexus-vst'), path.join(dedans, 'nexus-vst'));
for (const n of ['Diapason', 'VOX FX', 'MASTER']) { const v = path.join(dedans, 'plugins', `${n}.vst3`), b = path.join(v, 'Contents', 'MacOS', n); if (fs.statSync(b).size < 1e6) throw new Error(`${n} n'est pas là : lance d'abord git lfs pull`); fs.chmodSync(b, 0o755); lancer('/usr/bin/codesign', '--verify', '--strict', v); }
lancer('/usr/bin/codesign', '--force', '--deep', '--sign', '-', app); lancer('/usr/bin/codesign', '--verify', '--deep', '--strict', app); // une signature locale : sans elle, un Mac Apple refuse de l'ouvrir
const puces = lancer('/usr/bin/lipo', '-archs', exe); for (const f of [exe, path.join(dedans, 'nexus-vst')]) { const l = lancer('/usr/bin/lipo', '-archs', f); if (!/x86_64/.test(l) || !/arm64/.test(l)) throw new Error(`Il manque un processeur dans ${path.basename(f)} : ${l}`); }

/** L'application s'ouvre (cachée et sans son), répond, joue un instrument, fait tourner ses trois effets, puis se ferme sans rien laisser tourner. */
async function essayer(programme) {
  const a = await ouvrirApplication(programme), tournent = () => { try { return lancer('/usr/bin/pgrep', '-x', 'nexus-vst').split('\n').length; } catch { return 0; } };
  try {
    const vu = await a.js(`[document.title, document.querySelectorAll('.rangee').length, document.documentElement.classList.contains('mac')].join()`), modele = await a.js(`window.pont.instruments.modele('Essai').then((r) => r.liste.length)`), note = await a.js(`!!essai.moteur.apercu(essai.etat.projet.canaux[0], 60)`), effets = await essayerEffets(a.js), pendant = (await jusqua(() => tournent() === 3 && 3, 30000)) ?? tournent(); // au premier démarrage, d'autres programmes demandent un instant à chaque plugin ce qu'il est
    a.p.kill('SIGTERM'); await jusqua(() => a.sortie() !== null); await jusqua(() => !tournent(), 3000); const garde = fs.existsSync(path.join(a.donnees, 'session.json')); if (!/^(Sans titre|Untitled) – Nexus Music,6,true$/.test(vu) || modele !== 1 || !note || effets || pendant !== 3 || tournent() || a.sortie() === null || !garde) throw new Error(`Essai raté : ${vu}, modèle ${modele}, note ${note}, effets ${effets || 'bons'} (${pendant} pendant, ${tournent()} après), sortie ${a.sortie()}, session ${garde}\n${a.texte().slice(-1500)}`);
  } finally { if (a.sortie() === null) a.p.kill('SIGKILL'); }
}
await essayer(exe); console.log(`Application Mac ${version} : ouverte, vérifiée et bien fermée (${puces}, à partir de macOS ${lancer('/usr/bin/plutil', '-extract', 'LSMinimumSystemVersion', 'raw', path.join(app, 'Contents', 'Info.plist'))}).`);

// L'image disque : on glisse l'application dans Applications.
const toutFermer = () => execFileSync('/usr/bin/osascript', ['-e', 'tell application "Finder" to close every window'], { timeout: 20000 });
/** Ouvre une image disque et retient son disque : si le système ne la retire qu'à moitié, son dossier n'existe plus, mais le disque se laisse encore éjecter. */
let disque = null; const attacher = (image, ...options) => { disque = lancer('/usr/bin/hdiutil', 'attach', '-noautoopen', ...options, '-mountpoint', volume, image).match(/^\/dev\/disk\d+/m)[0]; };
const detacher = async () => {
  for (let i = 0; lancer('/usr/bin/hdiutil', 'info').split(/\s+/).includes(disque); i++) {
    if (i === 25) throw new Error(`${disque} ne se laisse pas éjecter`);
    try { execFileSync('/usr/bin/hdiutil', ['detach', ...(i > 5 ? ['-force'] : []), disque], { timeout: 30000, stdio: 'inherit' }); } catch (e) { // Spotlight lit parfois encore l'image : tout y est déjà écrit, on peut la retirer de force
      console.info(`Éjection ${i + 1} : ${e.message}`); if (i === 5) spawnSync('/usr/sbin/lsof', [volume], { timeout: 15000, stdio: 'inherit' }); await attendre(2000);
    }
  }
};
const scene = path.join(atelier, 'scene'), brute = path.join(atelier, 'brute.dmg'), volume = '/Volumes/Nexus Music'; fs.mkdirSync(path.join(scene, '.background'), { recursive: true }); lancer('/usr/bin/ditto', app, path.join(scene, 'Nexus Music.app')); fs.symlinkSync('/Applications', path.join(scene, 'Applications'));
lancer('/usr/bin/tiffutil', '-cathidpicheck', path.join(ici, 'fond.png'), path.join(ici, 'fond@2x.png'), '-out', path.join(scene, '.background', 'fond.tiff'));
lancer('/usr/bin/hdiutil', 'create', '-quiet', '-volname', 'Nexus Music', '-srcfolder', scene, '-fs', 'HFS+', '-format', 'UDRW', '-ov', brute); attacher(brute);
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
const installee = path.join(atelier, 'Applications', 'Nexus Music.app'); attacher(sortie, '-readonly');
try { if (process.env.CAPTURES) { try { lancer('/usr/bin/open', volume); await attendre(4000); lancer('/usr/sbin/screencapture', '-x', path.join(process.env.CAPTURES, 'installateur.png')); toutFermer(); } catch (e) { console.info(`Pas de photo de l'installateur : ${e.message}`); } } lancer('/usr/bin/ditto', path.join(volume, 'Nexus Music.app'), installee); } finally { await detacher(); }
// Comme chez quelqu'un qui l'a téléchargée, puis autorisée dans Réglages Système : la marque du téléchargement reste sur chaque fichier.
lancer('/usr/bin/codesign', '--verify', '--deep', '--strict', installee); lancer('/usr/bin/xattr', '-w', '-r', 'com.apple.quarantine', `00c1;${Math.floor(Date.now() / 1000).toString(16)};Safari;`, installee); await essayer(path.join(installee, 'Contents', 'MacOS', 'Nexus Music'));
console.log(`${sortie} : ${Math.round(fs.statSync(sortie).size / 1048576)} Mo, installé et rouvert avec succès.`); fs.rmSync(atelier, { recursive: true, force: true });
