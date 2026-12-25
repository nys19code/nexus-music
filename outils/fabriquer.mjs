// Fabrique l'application Windows dans le dossier « Application » : npm run fabriquer
// Avec --attendre, patiente si Nexus Music est ouvert et fait l'échange dès qu'il est fermé.
import { packager } from '@electron/packager';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { compilerHote } from './hote.mjs';

const racine = path.resolve(import.meta.dirname, '..'), { version } = JSON.parse(await fs.readFile(path.join(racine, 'package.json'), 'utf8')), patienter = process.argv.includes('--attendre');
const atelier = await fs.mkdtemp(path.join(os.tmpdir(), 'nexus-music-')), cible = path.join(racine, 'Application'), nouveau = `${cible}.nouveau`, ancien = `${cible}.ancien`;
const effacer = (d) => fs.rm(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }), attendre = (ms) => new Promise((r) => setTimeout(r, ms));

if (!compilerHote({ dire: false })) { console.error('Il manque les outils C++ de Visual Studio : sans eux, les plugins ne marcheraient pas.'); process.exit(1); }
const [fait] = await packager({
  dir: racine, out: atelier, name: 'Nexus Music', platform: 'win32', arch: 'x64', asar: true, overwrite: true, quiet: true, appVersion: version, icon: path.join(racine, 'app', 'logo', 'icone.ico'),
  win32metadata: { CompanyName: 'Nexus', FileDescription: 'Nexus Music', ProductName: 'Nexus Music', InternalName: 'Nexus Music' },
  extraResource: [...['nexus-vst.exe', 'nexus-mp3.exe'].map((f) => path.join(racine, 'hote', 'fait', f)), path.join(racine, 'plugins'), path.join(racine, 'plugins', 'Licences.txt')], // les trois effets fournis
  ignore: [/^\/(outils|captures|presentation|hote|plugins|plugins-mac|installateurs|Application[^/]*|node_modules|\.git|\.github|\.gitignore|\.gitattributes|README\.md|package-lock\.json)($|\/)/, /^\/app\/logo\/original\.png$/],
});
for (const f of await fs.readdir(path.join(fait, 'locales'))) if (!/^(fr|en-US)\.pak$/.test(f)) await fs.rm(path.join(fait, 'locales', f)); // seulement le français et l'anglais
await effacer(nouveau); await fs.cp(fait, nouveau, { recursive: true }); await effacer(atelier);

// La nouvelle version est essayée avant de prendre la place de l'ancienne.
if (spawnSync(process.execPath, [path.join(import.meta.dirname, 'essai-fabrique.mjs'), nouveau], { stdio: 'inherit' }).status) { console.error('La nouvelle version ne marche pas : l’ancienne reste en place.'); process.exit(1); }

// Windows refuse de déplacer une application ouverte : on attend, ou on le dit.
await effacer(ancien);
for (let dit = false; ; await attendre(500)) {
  try { await fs.rename(cible, ancien); break; } catch (e) {
    if (e.code === 'ENOENT') break;
    if (!patienter) { console.error('Ferme Nexus Music, puis relance la fabrication.'); process.exit(1); }
    if (!dit) { dit = true; console.log('Prête. L’échange se fera quand Nexus Music sera fermé.'); }
  }
}
for (let i = 0; ; i++) try { await fs.rename(nouveau, cible); break; } catch (e) { if (i > 20) { await fs.rename(ancien, cible).catch(() => {}); throw e; } await attendre(250); }
await effacer(ancien);
console.log(`Nexus Music ${version} : ${path.join(cible, 'Nexus Music.exe')}`);
