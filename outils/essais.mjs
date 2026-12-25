// Lance les parties des essais, six à la fois : npm run essais (ou seulement quelques-unes : npm run essais prises packs)
import { spawn } from 'node:child_process';
import path from 'node:path';
import electron from 'electron';
const PARTIES = { 'essais.cjs': ['biblio', 'reste', 'reglages', 'gestes', 'glisser', 'panneaux', 'tailles'], 'essais-studio.cjs': ['prises', 'plugins', 'audio', 'packs', 'import-plugin', 'import-instrument', 'couleurs', 'themes', 'export', 'synthes', 'tirage'], 'essais-accueil.cjs': ['accueil', 'albums', 'tags', 'fermeture'], 'essais-piano.cjs': ['humain'], 'essais-automation.cjs': ['clic-droit', 'courbes', 'sons-automatises', 'plugins-automatises'] };
const lancer = (fichier, partie) => new Promise((ok) => { const debut = Date.now(); let t = ''; const p = spawn(electron, [path.join(import.meta.dirname, fichier), partie], { env: process.env }); for (const f of [p.stdout, p.stderr]) f.on('data', (d) => { t += d; }); p.on('close', (code) => { console.log(`${t.trim()}\n[${partie} : ${Math.round((Date.now() - debut) / 1000)} s]\n`); ok(code); }); });
const choix = process.argv.slice(2), file = Object.entries(PARTIES).flatMap(([f, l]) => l.map((p) => [f, p])).filter(([, p]) => !choix.length || choix.includes(p)), codes = [];
await Promise.all(Array.from({ length: 6 }, async () => { for (let x; (x = file.shift());) codes.push(await lancer(...x)); }));
process.exit(codes.some(Boolean) ? 1 : 0);
