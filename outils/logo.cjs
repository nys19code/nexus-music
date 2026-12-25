// Refait les images du logo à partir de app/logo/original.png : npx electron outils/logo.cjs
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path');
const dossier = path.join(__dirname, '..', 'app', 'logo');

app.whenReady().then(async () => {
  const f = new BrowserWindow({ show: false });
  await f.loadURL('about:blank');
  const source = 'data:image/png;base64,' + fs.readFileSync(path.join(dossier, 'original.png')).toString('base64');
  const images = await f.webContents.executeJavaScript(`(async () => {
    const img = new Image(); img.src = ${JSON.stringify(source)}; await img.decode();
    const L = img.naturalWidth, H = img.naturalHeight, c = new OffscreenCanvas(L, H), x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0);
    // le blanc devient opaque et le noir transparent : la marque garde exactement la forme fournie
    const d = x.getImageData(0, 0, L, H), p = d.data; let g = L, h = H, r = 0, b = 0;
    for (let i = 0; i < p.length; i += 4) {
      const a = Math.min(255, Math.max(0, (Math.max(p[i], p[i + 1], p[i + 2]) - 24) * 1.18)); p[i] = p[i + 1] = p[i + 2] = 255; p[i + 3] = a;
      if (a > 128) { const X = i / 4 % L, Y = Math.floor(i / 4 / L); g = Math.min(g, X); r = Math.max(r, X); h = Math.min(h, Y); b = Math.max(b, Y); }
    }
    x.putImageData(d, 0, 0);
    const l = r - g + 1, ht = b - h + 1, png = async (k) => new Uint8Array(await (await k.convertToBlob({ type: 'image/png' })).arrayBuffer()).toBase64();
    const reduire = async (taille) => createImageBitmap(c, g, h, l, ht, { resizeWidth: Math.round(taille), resizeHeight: Math.round(taille * ht / l), resizeQuality: 'high' });
    const icone = async (n) => {
      const k = new OffscreenCanvas(n, n), y = k.getContext('2d'), m = n < 24 ? 0 : n * .02;
      y.beginPath(); y.roundRect(m, m, n - 2 * m, n - 2 * m, n * .23); y.fillStyle = '#000'; y.fill();
      if (n >= 32) { y.lineWidth = Math.max(1, n / 128); y.strokeStyle = 'rgba(255,255,255,.22)'; y.stroke(); }
      const t = await reduire(n * (n <= 32 ? .74 : .64)); y.drawImage(t, Math.round((n - t.width) / 2), Math.round((n - t.height) / 2)); return png(k);
    };
    const k = new OffscreenCanvas(192, Math.round(192 * ht / l)); k.getContext('2d').drawImage(await reduire(192), 0, 0);
    const tailles = [16, 20, 24, 32, 40, 48, 64, 128, 256], icones = []; for (const n of tailles) icones.push([n, await icone(n)]);
    // Mac : un carré arrondi avec de la marge autour, comme les autres icônes du Dock
    const pomme = async (n) => { const k = new OffscreenCanvas(n, n), y = k.getContext('2d'), m = n * 100 / 1024, l = n - 2 * m; y.beginPath(); y.roundRect(m, m, l, l, l * .225); y.fillStyle = '#000'; y.fill(); if (n >= 64) { y.lineWidth = Math.max(1, n / 256); y.strokeStyle = 'rgba(255,255,255,.2)'; y.stroke(); } const t = await reduire(l * .64); y.drawImage(t, Math.round((n - t.width) / 2), Math.round((n - t.height) / 2)); return png(k); };
    const mac = []; for (const [genre, n] of [['ic11', 32], ['ic12', 64], ['ic07', 128], ['ic13', 256], ['ic08', 256], ['ic14', 512], ['ic09', 512], ['ic10', 1024]]) mac.push([genre, await pomme(n)]);
    // Le fond de la fenêtre d'installation du Mac. Gris moyen : le nom des icônes s'y lit en noir comme en blanc.
    const fond = async (e) => { const k = new OffscreenCanvas(660 * e, 428 * e), y = k.getContext('2d'); y.scale(e, e); const d = y.createLinearGradient(0, 0, 0, 428); d.addColorStop(0, '#8A8A94'); d.addColorStop(1, '#74747E'); y.fillStyle = d; y.fillRect(0, 0, 660, 428); y.strokeStyle = '#FFFFFF'; y.lineWidth = 5; y.lineCap = y.lineJoin = 'round'; y.beginPath(); y.moveTo(292, 150); y.lineTo(366, 150); y.moveTo(346, 130); y.lineTo(367, 150); y.lineTo(346, 170); y.stroke();
      y.fillStyle = 'rgba(20,20,22,.86)'; y.beginPath(); y.roundRect(24, 286, 612, 118, 16); y.fill(); y.textBaseline = 'middle'; const ligne = (t, h, gras, c) => { y.font = (gras ? '600 ' : '') + '14.5px "Segoe UI", sans-serif'; y.fillStyle = c; y.fillText(t, 46, h); };
      ligne('Glisse Nexus Music dans Applications, puis ouvre-le.', 311, true, '#F5F5F7'); ligne('Si le Mac le bloque : Réglages Système > Confidentialité et sécurité > Ouvrir quand même.', 334, false, '#D0D0D6'); ligne('Drag Nexus Music to Applications, then open it.', 361, true, '#F5F5F7'); ligne('If your Mac blocks it: System Settings > Privacy & Security > Open Anyway.', 383, false, '#D0D0D6'); return png(k); };
    return { marque: await png(k), icones, mac, fonds: [await fond(1), await fond(2)], grande: await icone(512) };
  })()`);
  fs.writeFileSync(path.join(dossier, 'marque.png'), Buffer.from(images.marque, 'base64'));
  fs.writeFileSync(path.join(dossier, 'icone.png'), Buffer.from(images.grande, 'base64'));
  const corps = images.icones.map(([, b]) => Buffer.from(b, 'base64')), tete = Buffer.alloc(6 + 16 * corps.length);
  tete.writeUInt16LE(1, 2); tete.writeUInt16LE(corps.length, 4); let ou = tete.length;
  corps.forEach((b, i) => { const n = images.icones[i][0], e = 6 + 16 * i; tete[e] = tete[e + 1] = n % 256; tete.writeUInt16LE(1, e + 4); tete.writeUInt16LE(32, e + 6); tete.writeUInt32LE(b.length, e + 8); tete.writeUInt32LE(ou, e + 12); ou += b.length; });
  fs.writeFileSync(path.join(dossier, 'icone.ico'), Buffer.concat([tete, ...corps]));
  const morceaux = images.mac.map(([genre, b]) => { const o = Buffer.from(b, 'base64'), t = Buffer.alloc(8); t.write(genre, 0, 'latin1'); t.writeUInt32BE(o.length + 8, 4); return Buffer.concat([t, o]); }), icns = Buffer.alloc(8); icns.write('icns', 0, 'latin1'); icns.writeUInt32BE(8 + morceaux.reduce((a, b) => a + b.length, 0), 4);
  const mac = path.join(__dirname, 'mac'); fs.mkdirSync(mac, { recursive: true }); fs.writeFileSync(path.join(mac, 'icone.icns'), Buffer.concat([icns, ...morceaux])); images.fonds.forEach((b, i) => fs.writeFileSync(path.join(mac, i ? 'fond@2x.png' : 'fond.png'), Buffer.from(b, 'base64')));
  console.log('logo refait :', images.icones.length, 'tailles'); app.quit();
}).catch((e) => { console.error(e); app.exit(1); });
