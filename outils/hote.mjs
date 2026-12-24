// Compile le programme qui fait tourner les effets VST3 (il faut les outils C++ de Visual Studio) : npm run hote
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const racine = path.resolve(import.meta.dirname, '..'), source = path.join(racine, 'hote'), sortie = path.join(source, 'fait'), date = (f) => fs.statSync(f, { throwIfNoEntry: false })?.mtimeMs ?? 0;
/** Compile seulement ce qui a changé. Renvoie faux sans compilateur. */
export function compilerHote({ dire = true } = {}) {
  const buts = [['hote.cpp', 'nexus-vst.exe', []], ['mp3.cpp', 'nexus-mp3.exe', []], ['essai.cpp', 'Essai.vst3', ['/LD']]].filter(([s, f]) => date(path.join(sortie, f)) < Math.max(date(path.join(source, s)), date(path.join(source, 'vst3.h')))); if (!buts.length) return true;
  const vswhere = path.join(process.env['ProgramFiles(x86)'] ?? '', 'Microsoft Visual Studio', 'Installer', 'vswhere.exe'); if (!fs.existsSync(vswhere)) return false;
  const vs = execFileSync(vswhere, ['-latest', '-products', '*', '-requires', 'Microsoft.VisualStudio.Component.VC.Tools.x86.x64', '-property', 'installationPath'], { encoding: 'utf8' }).trim(); if (!vs) return false;
  fs.mkdirSync(sortie, { recursive: true }); const lignes = buts.map(([s, f, o]) => `cl /nologo /std:c++20 /utf-8 /O2 /MT /EHsc /W3 /DUNICODE /D_UNICODE ${o.join(' ')} "${path.join(source, s)}" /Fe:"${path.join(sortie, f)}" /Fo:"${path.join(sortie, s)}.obj" ${o.length ? '/link user32.lib' : ''} || exit /b 1`);
  const cmd = path.join(sortie, 'compiler.cmd'); fs.writeFileSync(cmd, ['@echo off', 'chcp 65001 >nul', `call "${path.join(vs, 'VC', 'Auxiliary', 'Build', 'vcvars64.bat')}" >nul || exit /b 1`, ...lignes].join('\r\n'));
  const r = spawnSync('cmd', ['/d', '/s', '/c', `""${cmd}""`], { encoding: 'utf8', windowsVerbatimArguments: true }); if (dire || r.status) console.log((r.stdout + r.stderr).trim()); if (r.status) throw new Error('Le programme des effets ne se compile pas.'); return true;
}
if (process.argv[1] === import.meta.filename) { if (!compilerHote()) { console.error('Il manque les outils C++ de Visual Studio.'); process.exit(1); } console.log(fs.readdirSync(sortie).join(' ')); }
