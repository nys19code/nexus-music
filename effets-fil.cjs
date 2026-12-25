// Fil des effets : un programme « nexus-vst » par effet, et le va-et-vient du son et des commandes entre lui et la page.
const { spawn } = require('child_process'), fs = require('fs/promises'), path = require('path');
const nomDe = (f) => path.basename(f).normalize('NFC'); // le Mac écrit les accents en deux morceaux
/** Les fichiers qu'un plugin donne à glisser. Eux seuls sont lus : la page ne choisit jamais un chemin. */
const lireTires = (json) => Promise.all(JSON.parse(json).fichiers.map(async (f) => { try { if ((await fs.stat(f)).size > 80 * 1024 * 1024) return { nom: nomDe(f), lourd: true }; const b = await fs.readFile(f); return { nom: nomDe(f), octets: b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; } catch { return { nom: nomDe(f) }; } }));
process.parentPort.on('message', ({ data, ports: [son, commandes] }) => {
  const p = spawn(data.hote[0], [...data.hote.slice(1), data.fichier, String(data.debit), '1024', String(data.parent), data.titre, data.fenetre, data.horsLigne ? 'export' : 'direct', data.menu], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: false });
  let recu = [], total = 0, fini = false;
  const envoyer = (type, contenu) => { if (fini) return; const e = Buffer.allocUnsafe(5); e.writeUInt32LE((contenu?.byteLength ?? 0) + 1); e[4] = type.charCodeAt(0); p.stdin.write(contenu?.byteLength ? Buffer.concat([e, Buffer.from(contenu)]) : e); };
  const finir = (texte) => { if (fini) return; fini = true; commandes.postMessage({ type: 'fin', texte }); setTimeout(() => { son.close(); commandes.close(); }, 200); };
  p.stdin.on('error', () => {}); p.on('error', (e) => finir(e.message)); p.on('exit', (code) => finir(`sortie ${code}`));
  p.stdout.on('data', (d) => {
    recu.push(d); total += d.length; if (total < 4) return; let t = recu.length > 1 ? Buffer.concat(recu) : d;
    while (t.length >= 4) { const n = t.readUInt32LE(0); if (t.length < 4 + n) break; const type = String.fromCharCode(t[4]), c = t.buffer.slice(t.byteOffset + 5, t.byteOffset + 4 + n); if (type === 'A') son.postMessage(c); else { commandes.postMessage({ type, octets: c }); if (type === 'G') lireTires(Buffer.from(c).toString()).then((sons) => { if (!fini) commandes.postMessage({ type: 'Q', sons }); }, () => {}); } t = t.subarray(4 + n); }
    recu = t.length ? [t] : []; total = t.length;
  });
  son.on('message', (e) => envoyer('A', e.data)); commandes.on('message', (e) => { if (e.data.type === 'fermer') { if (!fini) p.stdin.end(); } else envoyer(e.data.type, e.data.octets); });
  commandes.on('close', () => { if (!fini) p.stdin.end(); }); son.start(); commandes.start();
});
