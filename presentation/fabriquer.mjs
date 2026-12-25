// Fabrique « Nexus Music - présentation.mp4 » à partir de scene.html et de musique.wav.
//   node fabriquer.mjs                      la vidéo entière (1920 × 1080, 60 images par seconde)
//   node fabriquer.mjs --verifier           dessine chaque image sans rien garder, pour trouver une erreur en quelques secondes
//   node fabriquer.mjs --images 1.5,6,12    seulement ces instants, en JPEG, dans le dossier donné par --vers
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const FPS = 60, WORKERS = Number(arg('ateliers', 6)), stills = arg('images', '')?.split(',').filter(Boolean).map(Number), OUT = arg('vers', path.join(HERE, 'Nexus Music - présentation.mp4'));
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-video-')), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.wav': 'audio/wav', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png' };
const server = http.createServer((q, r) => {
  const parts = decodeURIComponent(new URL(q.url, 'http://x').pathname).split('/').filter(Boolean), file = path.join(HERE, ...parts);
  if (!file.startsWith(HERE)) return r.writeHead(403).end();
  fs.readFile(file, (e, d) => (e ? r.writeHead(404).end() : r.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }).end(d)));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/scene.html?fabrique`, chromes = [];
const run = (cmd, args) => new Promise((ok, no) => { const p = spawn(cmd, args, { stdio: ['ignore', 'inherit', 'inherit'] }); p.on('close', (c) => (c ? no(new Error(cmd + ' ' + c)) : ok())); });

/** Un Chrome sans fenêtre, prêt à dessiner n'importe quel instant. */
async function painter(n) {
  const dir = path.join(TMP, 'chrome' + n), p = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + dir, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--mute-audio', '--hide-scrollbars', '--force-color-profile=srgb', 'about:blank'], { stdio: 'ignore' }); chromes.push(p);
  let port; for (let i = 0; i < 100 && !port; i++) { await wait(100); try { port = fs.readFileSync(path.join(dir, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch { /* pas encore prêt */ } }
  const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === 'page'), ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
  let id = 0; const w = new Map(); ws.onmessage = (m) => { const j = JSON.parse(m.data); if (j.id) { w.get(j.id)(j); w.delete(j.id); } else if (j.method === 'Runtime.exceptionThrown') console.log('ERREUR', j.params.exceptionDetails.exception?.description?.slice(0, 400)); };
  const send = (method, params = {}) => new Promise((ok, no) => { w.set(++id, (j) => (j.error ? no(new Error(method + ' ' + j.error.message)) : ok(j.result))); ws.send(JSON.stringify({ id, method, params })); });
  const js = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
  await send('Page.enable'); await send('Runtime.enable'); await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false }); await send('Page.navigate', { url });
  let info; for (let i = 0; i < 100 && !info; i++) { await wait(100); info = await js('window.ready || null').catch(() => null); }
  if (!info) throw new Error('La scène ne se charge pas.');
  if (info.lost.length) console.log('images manquantes', info.lost);
  return { info, js, shot: async (t, quality = 96) => { await js(`window.seek(${t})`); return Buffer.from((await send('Page.captureScreenshot', { format: 'jpeg', quality, optimizeForSpeed: true })).data, 'base64'); } };
}
const t0 = Date.now();
try {
  if (process.argv.includes('--verifier')) {
    const c = await painter(0); console.log(await c.js(`(() => { const l = []; for (let f = 0; f < ${FPS} * window.ready.seconds; f++) try { window.seek(f / ${FPS}); } catch (e) { l.push((f / ${FPS}).toFixed(2) + ' s : ' + e.message); } return l.length ? l.length + ' images ratées, ' + l.slice(0, 6).join(' | ') : 'toutes les images se dessinent'; })()`));
  } else if (stills.length) {
    fs.mkdirSync(OUT, { recursive: true }); const list = [...stills];
    await Promise.all(Array.from({ length: Math.min(3, list.length) }, async (_, n) => { const c = await painter(n); if (!n) console.log(c.info.images, 'images,', c.info.seconds, 's'); for (let t; (t = list.shift()) !== undefined;) fs.writeFileSync(path.join(OUT, `t${t.toFixed(2).padStart(5, '0')}.jpg`), await c.shot(t, 88)); }));
  } else {
    const first = await painter(0), total = Math.round(first.info.seconds * FPS), size = Math.ceil(total / WORKERS), parts = [];
    await Promise.all(Array.from({ length: WORKERS }, async (_, n) => {
      const c = n ? await painter(n) : first, file = path.join(TMP, `partie${n}.mkv`); parts[n] = file;
      const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', FPS, '-i', '-', '-c:v', 'libx264', '-preset', 'ultrafast', '-qp', '8', '-pix_fmt', 'yuv444p', file].map(String), { stdio: ['pipe', 'inherit', 'inherit'] }), done = new Promise((ok) => ff.on('close', ok));
      for (let f = n * size; f < Math.min(total, (n + 1) * size); f++) if (!ff.stdin.write(await c.shot(f / FPS))) await new Promise((r) => ff.stdin.once('drain', r));
      ff.stdin.end(); await done; console.log('partie', n + 1, Math.round((Date.now() - t0) / 1000) + ' s');
    }));
    fs.writeFileSync(path.join(TMP, 'liste.txt'), parts.map((p) => `file '${p.replace(/\\/g, '/')}'`).join('\n'));
    const music = path.join(HERE, 'musique.wav'), sound = fs.existsSync(music);
    await run('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', path.join(TMP, 'liste.txt'), ...(sound ? ['-i', music, '-c:a', 'aac', '-b:a', '256k'] : []), '-c:v', 'libx264', '-preset', 'fast', '-crf', '18', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', '-shortest', OUT]);
    console.log('vidéo', (fs.statSync(OUT).size / 1048576).toFixed(1) + ' Mo');
  }
} catch (e) { console.log('ERREUR', e.message); process.exitCode = 1; } finally {
  for (const p of chromes) p.kill(); server.close(); await wait(600); try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { /* Chrome se ferme encore */ }
  console.log(Math.round((Date.now() - t0) / 1000) + ' s'); process.exit();
}
