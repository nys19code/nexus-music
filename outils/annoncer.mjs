// Le petit fichier que l'application lit pour savoir s'il existe une version plus récente : node outils/annoncer.mjs <version> <installateurs…> > mise-a-jour.json
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export function annonce(version, fichiers, noms = fichiers.map((f) => path.basename(f))) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`Version illisible : ${version}`);
  return { version, fichiers: Object.fromEntries(fichiers.map((f, i) => { const o = fs.readFileSync(f); return [noms[i], { taille: o.length, sha256: createHash('sha256').update(o).digest('hex') }]; })) };
}
if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) console.log(JSON.stringify(annonce(process.argv[2], process.argv.slice(3)), null, 2));
