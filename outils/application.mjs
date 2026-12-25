// Ouvre l'application fabriquée, cachée, sans son et avec des données à part, et permet de lui parler.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
export const jusqua = async (test, ms = 10000) => { for (const fin = Date.now() + ms; Date.now() < fin; await attendre(100)) { const r = await test(); if (r) return r; } return null; };
export async function ouvrirApplication(exe, env = {}) {
  const donnees = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-music-essai-')), p = spawn(exe, ['--remote-debugging-port=0'], { env: { ...process.env, NEXUS_MUSIC_ESSAI: donnees, ...env } }); let texte = '', fini = null; for (const f of [p.stdout, p.stderr]) f.on('data', (d) => { texte += d; }); p.on('exit', (c, s) => { fini = c ?? s; });
  try {
    const port = await jusqua(() => { if (fini !== null) throw new Error(`Elle ne s'ouvre pas (sortie ${fini}) : ${texte.slice(0, 600)}`); return texte.match(/127\.0\.0\.1:(\d+)/)?.[1]; }, 30000); if (!port) throw new Error(`Elle ne répond pas : ${texte.slice(0, 600)}`);
    const page = await jusqua(async () => (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === 'page')), ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; }); let n = 0; const attentes = new Map();
    ws.onmessage = (e) => { const m = JSON.parse(e.data); attentes.get(m.id)?.(m.result?.result?.value); attentes.delete(m.id); }; ws.onclose = () => { for (const r of attentes.values()) r(undefined); attentes.clear(); };
    const js = (expression) => new Promise((r) => { if (ws.readyState !== 1) return r(undefined); const id = ++n; attentes.set(id, r); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } })); });
    if (!(await jusqua(async () => await js('document.body?.dataset.pret') === '1', 20000))) throw new Error(`La page ne s'affiche pas : ${texte.slice(0, 600)}`);
    return { p, js, donnees, sortie: () => fini, texte: () => texte };
  } catch (e) { p.kill('SIGKILL'); throw e; }
}
/** Les trois effets livrés démarrent pour de vrai, chacun dans son programme. Renvoie ce qui ne va pas, ou une chaîne vide. */
export async function essayerEffets(js) {
  const noms = ['Diapason', 'VOX FX', 'MASTER'], trouves = JSON.parse(await js(`window.pont.effets.lire().then((r) => JSON.stringify(r.plugins.map((x) => [x.cle, x.nom])))`) ?? '[]'), absents = noms.filter((n) => !trouves.some((x) => x[1] === n)); if (absents.length) return `${absents} : absent de l'application (${JSON.stringify(trouves)})`;
  await js(`(${JSON.stringify(trouves.filter((x) => noms.includes(x[1])))}.forEach(([cle, nom]) => essai.ajouterEffet(essai.etat.projet.pistes[0], { cle, nom }, false)), 1)`);
  const etat = () => js(`JSON.stringify(essai.etatEffets().map((x) => [x.nom, x.pret, x.mort]))`); return await jusqua(async () => await js(`essai.etatEffets().filter((x) => x.pret && !x.mort).length === 3`), 45000) ? '' : `effets pas prêts : ${await etat()}`;
}
