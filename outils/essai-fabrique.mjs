// Vérifie l'application fabriquée : elle s'ouvre (cachée et sans son), répond, fait tourner un effet, puis ne laisse rien tourner une fois fermée.
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const donnees = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-music-essai-')), exe = path.resolve(process.argv[2] ?? path.join(import.meta.dirname, '..', 'Application'), 'Nexus Music.exe'), attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const p = spawn(exe, ['--remote-debugging-port=0'], { env: { ...process.env, NEXUS_MUSIC_ESSAI: donnees, NEXUS_MUSIC_VST3: path.join(import.meta.dirname, '..', 'hote', 'fait') } }); let texte = '', fini = null; p.stderr.on('data', (d) => { texte += d; }); p.on('exit', (c) => { fini = c; });
let port; for (let i = 0; i < 100 && !port; i++) { await attendre(100); port = texte.match(/127\.0\.0\.1:(\d+)/)?.[1]; }
let page; for (let i = 0; i < 50 && !page; i++) { page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === 'page'); if (!page) await attendre(100); }
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; }); let n = 0;
const js = (expression) => new Promise((r) => { const id = ++n; ws.addEventListener('message', function f(e) { const m = JSON.parse(e.data); if (m.id === id) { ws.removeEventListener('message', f); r(m.result?.result?.value); } }); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } })); });
for (let i = 0; i < 80 && (await js('document.body?.dataset.pret')) !== '1'; i++) await attendre(100);
const vu = await js(`document.title + ' | ' + document.querySelectorAll('.rangee').length + ' sons | logo ' + document.querySelector('.marque').naturalWidth`); 
const note = await js(`!!essai.moteur.apercu(essai.etat.projet.canaux[0], 60)`);
const effets = () => (execFileSync('tasklist', ['/FI', 'IMAGENAME eq nexus-vst.exe', '/FO', 'CSV', '/NH'], { encoding: 'latin1' }).match(/nexus-vst/g) ?? []).length, avant = effets();
await js(`(window.pont.effets.lire().then(() => essai.ajouterEffet(essai.etat.projet.pistes[0], { cle: 'Essai.vst3', nom: 'Essai' }, false)), 1)`); let effet; for (let i = 0; i < 80 && !effet; i++) { await attendre(100); effet = await js(`!!essai.etatEffets()[0]?.pret`); } const fournis = await js(`window.pont.effets.lire().then((r) => JSON.stringify(r))`), complet = ['Diapason', 'VOX FX', 'MASTER'].every((x) => fournis.includes(`${x}.vst3`)) && await js(`window.pont.instruments.modele('Essai').then((r) => r.liste.length === 1)`); const midi = await js(`navigator.requestMIDIAccess().then(() => true, () => false)`), pendant = effets();
spawn('taskkill', ['/PID', String(p.pid)]); // demande de fermeture normale de Windows, comme la croix de la fenêtre
for (let i = 0; i < 50 && fini === null; i++) await attendre(100);
await attendre(600); const reste = effets(), essaiMp3 = path.join(donnees, 'essai.mp3'), mp3 = spawnSync(path.join(path.dirname(exe), 'resources', 'nexus-mp3.exe'), [essaiMp3, '48000'], { input: Buffer.alloc(192000) }).status === 0 && fs.statSync(essaiMp3).size > 20000; const ok = effet && note && mp3 && midi && complet && pendant === avant + 1 && reste === avant && vu === 'Sans titre – Nexus Music | 6 sons | logo 192' && fini === 0 && fs.existsSync(path.join(donnees, 'session.json')); console.log(ok ? 'Application fabriquée : ouverte, vérifiée et bien fermée.' : `RATÉ : ${vu}, sortie ${fini}, effet ${effet} (${avant}, ${pendant}, ${reste}), midi ${midi}, note ${note}, mp3 ${mp3}, plugins et modèle fournis ${complet}`); if (fini === null) p.kill(); process.exit(ok ? 0 : 1);
