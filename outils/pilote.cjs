// Ouvre l'application cachée, sans son et avec des données à part, puis la pilote avec de vrais clics et de vraies touches.
const os = require('os'), fs = require('fs'), path = require('path');
const donnees = process.env.NEXUS_MUSIC_ESSAI ??= fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-music-essai-'));
const { app, BrowserWindow } = require('electron');
app.commandLine.appendSwitch('lang', 'fr'); app.commandLine.appendSwitch('use-fake-device-for-media-stream'); // faux micro et fausses sorties : les essais n'écoutent jamais le vrai micro
require('../principal.cjs');
const mac = process.platform === 'darwin' || !!process.env.NEXUS_MUSIC_MAC, modifs = (l) => (mac ? l.map((m) => (m === 'control' ? 'meta' : m)) : l); // sur Mac, ⌘ remplace Ctrl
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = async function piloter(scenario) {
  await app.whenReady(); await attendre(50);
  const f = BrowserWindow.getAllWindows()[0], w = f.webContents, erreurs = []; f.setContentSize(1440, 860);
  w.on('console-message', (e) => { if (/^ResizeObserver loop/.test(e.message)) return; /* simple avis de Chromium, sans effet */ if (e.level === 'error' || e.level === 'warning') erreurs.push(`${e.message} (${e.sourceId?.split('/').pop()}:${e.lineNumber})`); });
  const js = (code) => w.executeJavaScript(`(async () => (${code}))()`);
  const souris = (type, x, y, o = {}) => w.sendInputEvent({ type, x: Math.round(x), y: Math.round(y), button: o.button ?? 'left', clickCount: o.n ?? (type === 'mouseMove' ? 0 : 1), modifiers: [...modifs(o.mod ?? []), ...(o.tenu ? [`${o.button ?? 'left'}ButtonDown`] : [])] });
  /** Fenêtre cachée, les mouvements ne sont traités qu'à l'image suivante : on attend que le glisser ait vraiment commencé. */
  const enCours = async () => { for (let i = 0; i < 100 && !(await js(`document.documentElement.classList.contains('deplace')`)); i++) { w.invalidate(); await attendre(20); } w.invalidate(); await attendre(80); };
  /** Attend que la page ait vu la souris arriver au point voulu. */
  const arrivee = async ([x, y]) => { for (let i = 0; i < 100 && !(await js(`Math.abs((window.sourisVue ?? [-9, -9])[0] - ${x}) < 2 && Math.abs(window.sourisVue[1] - ${y}) < 2`)); i++) { w.invalidate(); await attendre(20); } await attendre(40); };
  const p = {
    js, attendre, erreurs, donnees, w, f, mac,
    async clic(x, y, o = {}) { souris('mouseMove', x, y, o); await attendre(15); souris('mouseDown', x, y, o); await attendre(15); souris('mouseUp', x, y, o); await attendre(50); },
    async double(x, y) { await p.clic(x, y); souris('mouseDown', x, y, { n: 2 }); souris('mouseUp', x, y, { n: 2 }); await attendre(60); },
    /** b peut être une fonction : elle est appelée une fois le glisser commencé. o.juste est appelé avant de relâcher. */
    async glisser(a, b, o = {}) { if (o.juste) await js(`(window.sourisSuivie ??= (addEventListener('pointermove', (e) => { window.sourisVue = [e.clientX, e.clientY]; }, true), 1))`); souris('mouseMove', ...a, o); await attendre(15); souris('mouseDown', ...a, o); if (typeof b === 'function') { await attendre(12); souris('mouseMove', a[0] + 9, a[1] + 9, { ...o, tenu: true }); await enCours(); b = await b(); } for (let i = 1; i <= 8; i++) { await attendre(12); souris('mouseMove', a[0] + (b[0] - a[0]) * i / 8, a[1] + (b[1] - a[1]) * i / 8, { ...o, tenu: true }); } await attendre(20); if (o.juste) { await enCours(); await arrivee(b); await o.juste(); } souris('mouseUp', ...b, o); await attendre(60); },
    async survoler(x, y) { souris('mouseMove', x, y); await attendre(60); },
    async touche(keyCode, ...modifiers) { if (mac && modifiers.includes('control')) { if (keyCode === 'H') modifiers.push('shift'); if (keyCode === 'Q') keyCode = 'U'; } modifiers = modifs(modifiers); // ⌘H et ⌘Q sont pris par le Mac
      w.sendInputEvent({ type: 'keyDown', keyCode, modifiers }); if (keyCode.length === 1 && !modifiers.length) w.sendInputEvent({ type: 'char', keyCode }); w.sendInputEvent({ type: 'keyUp', keyCode, modifiers }); await attendre(60); },
    centre: (sel) => js(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`),
    async cliquer(sel, o) { await p.clic(...await p.centre(sel), o); },
    async capture(fichier) { await attendre(120); await w.capturePage(); w.invalidate(); await attendre(120); fs.writeFileSync(fichier, (await w.capturePage()).toPNG()); },
  };
  const garde = setTimeout(() => { console.error('Essai trop long, arrêt.'); app.exit(2); }, 150000);
  let code = 0;
  try { for (let i = 0; i < 100 && !(await js('document.body?.dataset.pret === "1"').catch(() => false)); i++) await attendre(100); code = (await scenario(p)) ? 1 : 0; } catch (e) { console.error(e); code = 1; }
  if (erreurs.length) console.log('Messages de la page :\n' + erreurs.join('\n'));
  clearTimeout(garde); console.log('Partie terminée.'); app.exit(code);
};
