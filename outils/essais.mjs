// Lance les parties des essais en même temps : npm run essais
import { spawn } from 'node:child_process';
import path from 'node:path';
import electron from 'electron';
const lancer = (partie) => new Promise((ok) => { const debut = Date.now(); let t = ''; const p = spawn(electron, [path.join(import.meta.dirname, 'essais.cjs'), partie], { env: process.env }); for (const f of [p.stdout, p.stderr]) f.on('data', (d) => { t += d; }); p.on('close', (code) => { console.log(`${t.trim()}\n[${partie} : ${Math.round((Date.now() - debut) / 1000)} s]\n`); ok(code); }); });
const codes = await Promise.all(['panneaux', 'gestes', 'reste', 'tailles', 'reglages', 'biblio', 'glisser'].map(lancer));
process.exit(codes.some(Boolean) ? 1 : 0);
