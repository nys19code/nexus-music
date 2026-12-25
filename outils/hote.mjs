// Compile le programme qui fait tourner les effets VST3 : npm run hote. Il faut les outils C++ de Visual Studio, ou ceux de Xcode sur Mac.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const racine = path.resolve(import.meta.dirname, '..'), source = path.join(racine, 'hote'), sortie = path.join(source, 'fait'), date = (f) => fs.statSync(f, { throwIfNoEntry: false })?.mtimeMs ?? 0;
/** Pour les processeurs Apple et Intel à la fois. Un plugin y est un dossier, avec sa fiche et sa signature. */
function surMac(buts, dire) {
  if (spawnSync('/usr/bin/xcrun', ['--find', 'clang++']).status) return false;
  for (const [s, f] of buts) {
    const plugin = s.startsWith('essai'), but = path.join(sortie, f), nom = path.basename(f), paquet = path.join(sortie, `${nom}.vst3`); fs.mkdirSync(path.dirname(but), { recursive: true });
    if (plugin) fs.writeFileSync(path.join(paquet, 'Contents', 'Info.plist'), `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict>${Object.entries({ CFBundleExecutable: nom, CFBundleIdentifier: `music.nexus.${nom.toLowerCase().replace(' ', '-')}`, CFBundleName: nom, CFBundlePackageType: 'BNDL', CFBundleShortVersionString: '1.0.0', CFBundleVersion: '1.0.0' }).map(([a, b]) => `<key>${a}</key><string>${b}</string>`).join('')}</dict></plist>\n`);
    const r = spawnSync('/usr/bin/xcrun', ['clang++', '-x', 'objective-c++', '-std=c++20', '-fobjc-arc', '-fblocks', '-O2', '-Wall', '-Wno-deprecated-declarations', '-Wno-unused-function', '-fvisibility=hidden', '-arch', 'arm64', '-arch', 'x86_64', '-mmacosx-version-min=12.0', ...(plugin ? ['-bundle'] : []), path.join(source, s), '-framework', 'Cocoa', '-o', but], { encoding: 'utf8' });
    if (dire || r.status) console.log((r.stdout + r.stderr).trim()); if (r.status) throw new Error('Le programme des effets ne se compile pas.'); execFileSync('/usr/bin/codesign', ['--force', '--sign', '-', plugin ? paquet : but], { stdio: 'pipe' });
  }
  return true;
}
/** Compile seulement ce qui a changé. Renvoie faux sans compilateur. */
export function compilerHote({ dire = true } = {}) {
  const commun = Math.max(...['vst3.h', 'commun.h'].map((f) => date(path.join(source, f)))), change = ([s, f]) => date(path.join(sortie, f)) < Math.max(date(path.join(source, s)), commun); fs.mkdirSync(sortie, { recursive: true });
  if (process.platform === 'darwin') return surMac([['hote.mm', 'nexus-vst'], ['essai.cpp', 'Essai.vst3/Contents/MacOS/Essai'], ['essai-instrument.cpp', 'Essai Synthe.vst3/Contents/MacOS/Essai Synthe']].filter(change), dire);
  const buts = [['hote.cpp', 'nexus-vst.exe', []], ['mp3.cpp', 'nexus-mp3.exe', []], ['essai.cpp', 'Essai.vst3', ['/LD']], ['essai-instrument.cpp', 'Essai Synthe.vst3', ['/LD']]].filter(change); if (!buts.length) return true;
  const vswhere = path.join(process.env['ProgramFiles(x86)'] ?? '', 'Microsoft Visual Studio', 'Installer', 'vswhere.exe'); if (!fs.existsSync(vswhere)) return false;
  const vs = execFileSync(vswhere, ['-latest', '-products', '*', '-requires', 'Microsoft.VisualStudio.Component.VC.Tools.x86.x64', '-property', 'installationPath'], { encoding: 'utf8' }).trim(); if (!vs) return false;
  const lignes = buts.map(([s, f, o]) => `cl /nologo /std:c++20 /utf-8 /O2 /MT /EHsc /W3 /DUNICODE /D_UNICODE ${o.join(' ')} "${path.join(source, s)}" /Fe:"${path.join(sortie, f)}" /Fo:"${path.join(sortie, s)}.obj" ${o.length ? '/link user32.lib' : ''} || exit /b 1`);
  const cmd = path.join(sortie, 'compiler.cmd'); fs.writeFileSync(cmd, ['@echo off', 'chcp 65001 >nul', `call "${path.join(vs, 'VC', 'Auxiliary', 'Build', 'vcvars64.bat')}" >nul || exit /b 1`, ...lignes].join('\r\n'));
  const r = spawnSync('cmd', ['/d', '/s', '/c', `""${cmd}""`], { encoding: 'utf8', windowsVerbatimArguments: true }); if (dire || r.status) console.log((r.stdout + r.stderr).trim()); if (r.status) throw new Error('Le programme des effets ne se compile pas.'); return true;
}
if (process.argv[1] === import.meta.filename) { if (!compilerHote()) { console.error('Il manque les outils C++ (Visual Studio, ou Xcode sur Mac).'); process.exit(1); } console.log(fs.readdirSync(sortie).join(' ')); }
