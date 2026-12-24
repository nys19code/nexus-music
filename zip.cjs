// Lit une archive .zip : la liste de ses fichiers, puis leur contenu un par un. N'écrit rien.
const fs = require('fs/promises'), zlib = require('zlib'), { promisify } = require('util'), gonfler = promisify(zlib.inflateRaw);
module.exports = async function ouvrirZip(chemin) {
  const f = await fs.open(chemin), { size } = await f.stat(), lire = async (pos, n) => { const b = Buffer.alloc(n), { bytesRead } = await f.read(b, 0, n, pos); if (bytesRead < n) throw new Error('Archive coupée'); return b; };
  try {
    const n = Math.min(size, 65557), fin = await lire(size - n, n), i = fin.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6])); if (i < 0) throw new Error('Ce n’est pas une archive .zip'); let nb = fin.readUInt16LE(i + 10), taille = fin.readUInt32LE(i + 12), debut = fin.readUInt32LE(i + 16);
    if (nb === 0xffff || debut === 0xffffffff || taille === 0xffffffff) { const l = await lire(size - n + i - 20, 20); if (l.readUInt32LE(0) !== 0x07064b50) throw new Error('Archive illisible'); const g = await lire(Number(l.readBigUInt64LE(8)), 56); nb = Number(g.readBigUInt64LE(32)); taille = Number(g.readBigUInt64LE(40)); debut = Number(g.readBigUInt64LE(48)); }
    if (taille > 256 * 1024 * 1024) throw new Error('Archive trop grande'); const c = await lire(debut, taille), entrees = [];
    for (let p = 0, k = 0; k < nb && p + 46 <= c.length && c.readUInt32LE(p) === 0x02014b50; k++) {
      const l = c.readUInt16LE(p + 28), x = c.readUInt16LE(p + 30), z = c.readUInt16LE(p + 32), utf8 = c.readUInt16LE(p + 8) & 0x800, brut = c.subarray(p + 46, p + 46 + l), nom = brut.toString('utf8'); let comprime = c.readUInt32LE(p + 20), clair = c.readUInt32LE(p + 24), pos = c.readUInt32LE(p + 42);
      for (let q = p + 46 + l, bout = q + x; q + 4 <= bout; q += 4 + c.readUInt16LE(q + 2)) if (c.readUInt16LE(q) === 1) { let r = q + 4; if (clair === 0xffffffff) { clair = Number(c.readBigUInt64LE(r)); r += 8; } if (comprime === 0xffffffff) { comprime = Number(c.readBigUInt64LE(r)); r += 8; } if (pos === 0xffffffff) pos = Number(c.readBigUInt64LE(r)); }
      entrees.push({ nom: (utf8 || !nom.includes('\ufffd') ? nom : brut.toString('latin1')).replaceAll('\\', '/'), chiffre: !!(c.readUInt16LE(p + 8) & 1), methode: c.readUInt16LE(p + 10), comprime, taille: clair, pos }); p += 46 + l + x + z;
    }
    return { entrees, fermer: () => f.close(), async contenu(e, max) {
      if (e.chiffre) throw new Error('Archive protégée par un mot de passe'); if (e.taille > max || e.comprime > max) throw new Error('Fichier trop lourd'); const t = await lire(e.pos, 30); if (t.readUInt32LE(0) !== 0x04034b50) throw new Error('Archive illisible');
      const b = await lire(e.pos + 30 + t.readUInt16LE(26) + t.readUInt16LE(28), e.comprime); if (e.methode === 0) return b; if (e.methode === 8) return gonfler(b, { maxOutputLength: max }); throw new Error('Compression inconnue');
    } };
  } catch (e) { await f.close(); throw e; }
};
