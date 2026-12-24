// Fabrique l'application Windows dans le dossier « Application » : npm run fabriquer
import { packager } from '@electron/packager';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const racine = path.resolve(import.meta.dirname, '..'), { version } = JSON.parse(await fs.readFile(path.join(racine, 'package.json'), 'utf8'));
const atelier = await fs.mkdtemp(path.join(os.tmpdir(), 'nexus-music-')), cible = path.join(racine, 'Application');

const [fait] = await packager({
  dir: racine, out: atelier, name: 'Nexus Music', platform: 'win32', arch: 'x64', asar: true, overwrite: true, quiet: true, appVersion: version, icon: path.join(racine, 'app', 'logo', 'icone.ico'),
  win32metadata: { CompanyName: 'Nexus', FileDescription: 'Nexus Music', ProductName: 'Nexus Music', InternalName: 'Nexus Music' },
  ignore: [/^\/(outils|captures|Application|node_modules|\.git|\.gitignore|README\.md|package-lock\.json)($|\/)/, /^\/app\/logo\/original\.png$/],
});
for (const f of await fs.readdir(path.join(fait, 'locales'))) if (!/^(fr|en-US)\.pak$/.test(f)) await fs.rm(path.join(fait, 'locales', f)); // seulement le français, et l'anglais en secours

// L'ancienne version n'est remplacée que si la nouvelle est prête ; ouverte, elle ne peut pas l'être.
const ancien = `${cible}.ancien`;
await fs.rm(ancien, { recursive: true, force: true });
try { await fs.rename(cible, ancien); } catch (e) { if (e.code !== 'ENOENT') { console.error('Ferme Nexus Music, puis relance la fabrication.'); process.exit(1); } }
await fs.cp(fait, cible, { recursive: true });
await fs.rm(ancien, { recursive: true, force: true }); await fs.rm(atelier, { recursive: true, force: true });
console.log(`Nexus Music ${version} : ${path.join(cible, 'Nexus Music.exe')}`);
