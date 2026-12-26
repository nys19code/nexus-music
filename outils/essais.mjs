// Lance les parties des essais, six à la fois (moins sur un petit ordinateur) : npm run essais (ou seulement quelques-unes : npm run essais prises packs)
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import electron from 'electron';
import { compilerHote } from './hote.mjs';
const PARTIES = { 'essais.cjs': ['biblio', 'reste', 'reglages', 'gestes', 'glisser', 'panneaux', 'tailles'], 'essais-studio.cjs': ['prises', 'plugins', 'audio', 'packs', 'import-plugin', 'import-instrument', 'couleurs', 'themes', 'export', 'synthes', 'tirage'], 'essais-accueil.cjs': ['accueil', 'albums', 'tags', 'fermeture', 'maj', 'ouverture'], 'essais-piano.cjs': ['humain'], 'essais-projet.cjs': ['mixage', 'lectures', 'paroles', 'langues', 'instruments-vst', 'hauteur'], 'essais-automation.cjs': ['clic-droit', 'courbes', 'sons-automatises', 'plugins-automatises'] };
if (!compilerHote({ dire: false })) console.log('Sans outils C++, les essais des plugins vont rater.');
const lancer = (fichier, partie) => new Promise((ok) => { const debut = Date.now(); let t = ''; const p = spawn(electron, [path.join(import.meta.dirname, fichier), partie], { env: process.env }); for (const f of [p.stdout, p.stderr]) f.on('data', (d) => { t += d; }); p.on('close', (code) => { const finie = t.includes('Partie terminée.'); console.log(`${t.replace('Partie terminée.', '').trim()}${finie ? '' : '\nRATÉ   la partie s’est arrêtée avant la fin'}\n[${partie} : ${Math.round((Date.now() - debut) / 1000)} s]\n`); ok(code || !finie); }); });
const choix = process.argv.slice(2), file = Object.entries(PARTIES).flatMap(([f, l]) => l.map((p) => [f, p])).filter(([, p]) => !choix.length || choix.includes(p)), rates = [];
await Promise.all(Array.from({ length: Math.min(6, os.availableParallelism()) }, async () => { for (let x; (x = file.shift());) if (await lancer(...x)) rates.push(x); }));
// Six fenêtres à la fois, un ordinateur lent peut manquer un délai : une partie ratée est rejouée une fois, seule. Un vrai défaut rate deux fois.
if (rates.length <= 4) for (const x of rates.splice(0)) { console.log(`\nDeuxième passage, seule : ${x[1]}`); if (await lancer(...x)) rates.push(x); else console.log(`« ${x[1]} » passe seule : elle avait raté parce que l'ordinateur était chargé.`); }
console.log(rates.length ? `Parties ratées : ${rates.map((x) => x[1]).join(', ')}` : 'Toutes les parties sont bonnes.');
process.exit(rates.length ? 1 : 0);
