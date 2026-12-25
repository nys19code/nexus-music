// Fabrique « installateurs/Installer Nexus Music.exe » à partir de l'application déjà fabriquée et vérifiée : npm run installateur
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ici = import.meta.dirname, racine = path.resolve(ici, '..', '..'), { version } = JSON.parse(fs.readFileSync(path.join(racine, 'package.json'), 'utf8'));
const application = path.resolve(process.argv[2] ?? path.join(racine, 'Application')), sortie = path.join(racine, 'installateurs'), atelier = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-music-installateur-'));
const csc = (but, ...args) => execFileSync(path.join(process.env.SystemRoot, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe'), ['/nologo', '/platform:x64', '/optimize+', '/codepage:65001', `/out:${path.join(atelier, but)}`, ...args], { cwd: ici, stdio: 'inherit' });
try {
  for (const f of ['Nexus Music.exe', 'resources/app.asar', 'resources/nexus-vst.exe', 'resources/nexus-mp3.exe', ...['Diapason', 'VOX FX', 'MASTER'].map((n) => `resources/plugins/${n}.vst3/Contents/x86_64-win/${n}.vst3`), 'resources/Licences.txt', 'LICENSES.chromium.html']) if (!fs.existsSync(path.join(application, f))) throw new Error(`Il manque ${f} : lance d'abord npm run fabriquer.`);
  if (!fs.readFileSync(path.join(application, 'resources', 'app.asar')).includes(`"version": "${version}"`)) throw new Error(`L'application fabriquée n'est pas la version ${version} : lance d'abord npm run fabriquer.`);
  // Dernier contrôle : rien de personnel ne part avec l'application.
  const intime = [Buffer.from(os.homedir()), Buffer.from(os.homedir().replaceAll('\\', '/')), Buffer.from(os.homedir(), 'utf16le')]; for (const f of fs.readdirSync(application, { recursive: true, withFileTypes: true })) if (f.isFile()) { const o = fs.readFileSync(path.join(f.parentPath, f.name)); if (intime.some((x) => o.includes(x))) throw new Error(`Arrêt : un chemin de cet ordinateur est écrit dans ${f.name}`); }
  fs.writeFileSync(path.join(atelier, 'Installateur.cs'), fs.readFileSync(path.join(ici, 'Installateur.cs'), 'utf8').replace('@VERSION@', version));
  const refs = ['System', 'System.Core', 'System.Drawing', 'System.Windows.Forms', 'Microsoft.CSharp'].map((r) => `/r:${r}.dll`);
  csc('paquet.exe', '/target:exe', 'Paquet.cs', 'Commun.cs');
  csc('vide.exe', '/target:winexe', `/win32icon:${path.join(racine, 'app', 'logo', 'icone.ico')}`, '/win32manifest:Installateur.manifest', `/resource:${path.join(racine, 'app', 'logo', 'icone.png')},logo.png`, ...refs, path.join(atelier, 'Installateur.cs'), 'Commun.cs', 'Langues.cs');
  fs.mkdirSync(sortie, { recursive: true }); execFileSync(path.join(atelier, 'paquet.exe'), [application, path.join(atelier, 'vide.exe'), path.join(sortie, 'Installer Nexus Music.exe')], { stdio: 'inherit' });
  execFileSync(path.join(atelier, 'paquet.exe'), ['--controler', application, path.join(sortie, 'Installer Nexus Music.exe')], { stdio: 'inherit' });
} finally { fs.rmSync(atelier, { recursive: true, force: true }); }
