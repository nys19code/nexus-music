// Vérifie l'application fabriquée : elle s'ouvre (cachée et sans son), répond, puis ne laisse rien tourner une fois fermée.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const donnees = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-music-essai-')), exe = path.resolve(process.argv[2] ?? path.join(import.meta.dirname, '..', 'Application'), 'Nexus Music.exe'), attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const p = spawn(exe, ['--remote-debugging-port=0'], { env: { ...process.env, NEXUS_MUSIC_ESSAI: donnees } }); let texte = '', fini = null; p.stderr.on('data', (d) => { texte += d; }); p.on('exit', (c) => { fini = c; });
let port; for (let i = 0; i < 100 && !port; i++) { await attendre(100); port = texte.match(/127\.0\.0\.1:(\d+)/)?.[1]; }
let page; for (let i = 0; i < 50 && !page; i++) { page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === 'page'); if (!page) await attendre(100); }
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; }); let n = 0;
const js = (expression) => new Promise((r) => { const id = ++n; ws.addEventListener('message', function f(e) { const m = JSON.parse(e.data); if (m.id === id) { ws.removeEventListener('message', f); r(m.result?.result?.value); } }); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } })); });
for (let i = 0; i < 80 && (await js('document.body?.dataset.pret')) !== '1'; i++) await attendre(100);
const vu = await js(`document.title + ' | ' + document.querySelectorAll('.rangee').length + ' sons | logo ' + document.querySelector('.marque').naturalWidth`); 
spawn('taskkill', ['/PID', String(p.pid)]); // demande de fermeture normale de Windows, comme la croix de la fenêtre
for (let i = 0; i < 50 && fini === null; i++) await attendre(100);
const ok = vu === 'Sans titre – Nexus Music | 6 sons | logo 192' && fini === 0 && fs.existsSync(path.join(donnees, 'session.json')); console.log(ok ? 'Application fabriquée : ouverte, vérifiée et bien fermée.' : `RATÉ : ${vu}, sortie ${fini}`); if (fini === null) p.kill(); process.exit(ok ? 0 : 1);
