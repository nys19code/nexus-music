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
    return { marque: await png(k), icones, grande: await icone(512) };
  })()`);
  fs.writeFileSync(path.join(dossier, 'marque.png'), Buffer.from(images.marque, 'base64'));
  fs.writeFileSync(path.join(dossier, 'icone.png'), Buffer.from(images.grande, 'base64'));
  const corps = images.icones.map(([, b]) => Buffer.from(b, 'base64')), tete = Buffer.alloc(6 + 16 * corps.length);
  tete.writeUInt16LE(1, 2); tete.writeUInt16LE(corps.length, 4); let ou = tete.length;
  corps.forEach((b, i) => { const n = images.icones[i][0], e = 6 + 16 * i; tete[e] = tete[e + 1] = n % 256; tete.writeUInt16LE(1, e + 4); tete.writeUInt16LE(32, e + 6); tete.writeUInt32LE(b.length, e + 8); tete.writeUInt32LE(ou, e + 12); ou += b.length; });
  fs.writeFileSync(path.join(dossier, 'icone.ico'), Buffer.concat([tete, ...corps]));
  console.log('logo refait :', images.icones.length, 'tailles'); app.quit();
}).catch((e) => { console.error(e); app.exit(1); });
