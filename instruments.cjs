// Instruments ajoutés par chacun, rangés dans Musique\Nexus Music\Instruments : une description (instrument.json ou .sfz) et ses sons, ou un simple dossier de notes enregistrées.
// Un instrument est une description, jamais un programme : rien n'est lancé. Voir « exemples/Mon instrument/Guide.txt ».
const fs = require('fs/promises'), os = require('os'), path = require('path'), { createHash } = require('crypto'), { ARCHIVE, deballer } = require('./archive.cjs');

const AUDIO = /\.(wav|aif|aiff|flac|ogg|mp3|m4a)$/i, ZONES_MAX = 512, SON_MAX = 80 * 1024 ** 2, TOTAL_MAX = 200 * 1024 ** 2, TEXTE_MAX = 4 * 1024 ** 2, ETAPES = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const refus = (code, detail = '') => Object.assign(new Error(code), { refus: code, detail: String(detail).slice(0, 200) });
/** « C4 », « f#3 » ou 60 → 60 : le do du milieu est C4, comme dans la norme MIDI. */
const note = (x) => { if (Number.isFinite(x)) return x; const m = /^\s*([a-g])([#♯b♭]?)(-?\d)\s*$/i.exec(x ?? ''); return m ? (+m[3] + 1) * 12 + ETAPES[m[1].toLowerCase()] + (m[2] ? (/[#♯]/.test(m[2]) ? 1 : -1) : 0) : /^\s*\d{1,3}\s*$/.test(x ?? '') ? +x : null; };
/** La note écrite dans un nom de fichier : « Piano_F#4_doux.wav » → 66. La dernière trouvée est la bonne. */
const noteDuNom = (nom) => note([...path.basename(nom, path.extname(nom)).matchAll(/(?<![a-z])([a-g][#♯b♭]?-?\d)(?![a-z\d])/gi)].at(-1)?.[1]);

/** Ce qu'un .wav dit de lui-même : son débit, sa boucle. */
async function infosWav(f) {
  const h = await fs.open(f); try {
    const lire = async (n, p) => { const b = Buffer.alloc(n), { bytesRead } = await h.read(b, 0, n, p); return bytesRead === n ? b : null; }, r = {}; let b = await lire(12, 0); if (b?.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8) !== 'WAVE') return r;
    for (let p = 12, i = 0; i < 64 && (b = await lire(8, p)); i++) { const nom = b.toString('latin1', 0, 4), t = b.readUInt32LE(4); if (nom === 'fmt ' && (b = await lire(16, p + 8))) r.debit = b.readUInt32LE(4); if (nom === 'smpl' && t >= 60 && (b = await lire(60, p + 8)) && b.readUInt32LE(28)) r.boucle = [b.readUInt32LE(44), b.readUInt32LE(48) + 1]; p += 8 + t + (t & 1); } return r;
  } finally { await h.close(); }
}

/** Le format libre SFZ : les réglages utiles à une note simple. Le reste est laissé de côté. */
function lireSfz(texte, nom) {
  texte = texte.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ''); for (const [, a, b] of [...texte.matchAll(/#define[ \t]+(\$\w+)[ \t]+(\S+)/g)].sort((x, y) => y[1].length - x[1].length)) texte = texte.replaceAll(a, b);
  const niveaux = { control: {}, global: {}, master: {}, group: {} }, ordre = Object.keys(niveaux), zones = [];
  for (const [, titre, corps] of texte.matchAll(/<(\w+)>([^<]*)/g)) {
    const o = {}; for (const ligne of corps.split(/\r?\n/)) for (const [, k, v] of ligne.matchAll(/(\w+)=(.*?)(?=\s+\w+=|\s*$)/g)) o[k] = v.trim();
    if (niveaux[titre]) { niveaux[titre] = o; for (const n of ordre.slice(ordre.indexOf(titre) + 1)) niveaux[n] = {}; continue; } if (titre !== 'region') continue;
    const r = { ...niveaux.global, ...niveaux.master, ...niveaux.group, ...o }, n = (k, d) => (Number.isFinite(parseFloat(r[k])) ? parseFloat(r[k]) : d); if (!r.sample || r.sample.startsWith('*') || (r.trigger && !/^(attack|first)$/.test(r.trigger)) || n('seq_position', 1) > 1 || n('lorand', 0) > 0 || r.on_locc64 || (r.sw_last && r.sw_default && note(r.sw_last) !== note(r.sw_default))) continue;
    const cle = note(r.key), decale = n('note_offset', 0), z = { fichier: (niveaux.control.default_path ?? '') + r.sample, note: note(r.pitch_keycenter) ?? cle ?? 60, de: (note(r.lokey) ?? cle ?? 0) + decale, a: (note(r.hikey) ?? cle ?? 127) + decale, force: [n('lovel', 0), n('hivel', 127)], volume: 10 ** (n('volume', 0) / 20), accord: n('tune', n('pitch', 0)) + n('transpose', 0) * 100, position: n('pan', 0) / 100 };
    if (z.a < 0 || z.de > 127) continue; if (n('pitch_keytrack', 100) === 0) z.fixe = true; for (const [k, v, f] of [['attaque', 'ampeg_attack', 1], ['chute', 'ampeg_decay', 1], ['tenue', 'ampeg_sustain', .01], ['relache', 'ampeg_release', 1]]) if (r[v] !== undefined) z[k] = n(v, 0) * f;
    const mode = r.loop_mode ?? r.loopmode; if (mode === 'one_shot') z.entier = true; else if (mode !== 'no_loop') { z.tours = [n('loop_start', n('loopstart', -1)), n('loop_end', n('loopend', -2)) + 1]; z.tourne = !!mode; } zones.push(z);
  }
  return { nom, zones };
}
/** Une zone sans limites va jusqu'à mi-chemin de ses voisines, pour que chaque touche réponde. */
function completer(zones) {
  const groupes = Map.groupBy(zones, (z) => JSON.stringify(z.force ?? null)); for (const l of groupes.values()) { const s = l.toSorted((a, b) => a.note - b.note), notes = [...new Set(s.map((z) => z.note))]; for (const z of s) { const i = notes.indexOf(z.note); z.de ??= i ? Math.floor((notes[i - 1] + z.note) / 2) + 1 : 0; z.a ??= i < notes.length - 1 ? Math.floor((z.note + notes[i + 1]) / 2) : 127; } } return zones;
}

module.exports = function instruments({ ipcMain, dialog, fenetre, perso, modele }) {
  const racine = () => path.resolve(perso.dossier('instruments')), dedans = (f, d = racine()) => { const x = path.relative(path.resolve(d), path.resolve(f)); return !!x && !x.startsWith('..') && !path.isAbsolute(x); };
  /** Les descriptions trouvées dans un dossier (ou le fichier lui-même). Sans description, ses notes enregistrées. */
  async function descriptions(d) {
    const s = await fs.stat(d); if (s.isFile()) return /\.(json|sfz)$/i.test(d) ? [d] : []; const l = [], sons = [];
    const voir = async (x, niveau) => { for (const e of await fs.readdir(x, { withFileTypes: true }).catch(() => [])) { const f = path.join(x, e.name); if (e.name.startsWith('.') || e.name === '__MACOSX' || e.isSymbolicLink()) continue; if (e.isDirectory()) { if (niveau < 5) await voir(f, niveau + 1); } else if (/^instrument\.json$/i.test(e.name) || /\.sfz$/i.test(e.name)) l.push(f); else if (/\.json$/i.test(e.name) && (await fs.stat(f)).size < TEXTE_MAX && /"nexus-instrument"/.test(await fs.readFile(f, 'utf8'))) l.push(f); else if (AUDIO.test(e.name)) sons.push(f); } }; await voir(d, 0);
    return l.length ? l.sort().slice(0, 64) : sons.length ? [{ dossier: d, sons: sons.sort((a, b) => a.localeCompare(b, 'fr', { numeric: true })) }] : [];
  }
  /** Lit une description et vérifie ses fichiers. `limite` : le dossier dont ils ne peuvent pas sortir. */
  async function lire(x, limite) {
    let brut, base; if (typeof x === 'string') {
      if ((await fs.stat(x)).size > TEXTE_MAX) throw refus('lourd'); const texte = (await fs.readFile(x, 'utf8')).replace(/^\uFEFF/, ''); base = path.dirname(x);
      if (/\.sfz$/i.test(x)) brut = lireSfz(texte, path.basename(x, path.extname(x))); else { try { brut = JSON.parse(texte); } catch (e) { throw refus('json', e.message); } if (!brut || typeof brut !== 'object' || brut.format !== 'nexus-instrument') throw refus('format'); if (typeof brut.nom !== 'string' || !brut.nom.trim()) throw refus('nom'); }
    } else {
      base = x.dossier; const notes = x.sons.map((f) => ({ fichier: path.relative(base, f), note: noteDuNom(f) })); if (x.sons.length === 1) notes[0].note ??= 60; if (notes.some((z) => z.note == null) && notes.filter((z) => z.note != null).length < notes.length / 2) throw refus('notes'); const vues = new Set();
      brut = { nom: path.basename(base), zones: notes.filter((z) => z.note != null && !vues.has(z.note) && vues.add(z.note)) }; // une seule prise par touche
    }
    if (!brut.zones) { if (!brut.reglages || typeof brut.reglages !== 'object') throw refus('contenu'); return { brut, poids: [], fichiers: [] }; }
    if (!Array.isArray(brut.zones) || !brut.zones.length) throw refus('vide'); if (brut.zones.length > ZONES_MAX) throw refus('lourd'); const poids = new Map(), infos = new Map(), zones = [];
    for (const z of brut.zones) {
      if (!z || typeof z.fichier !== 'string') throw refus('contenu'); const f = path.resolve(base, z.fichier.replaceAll('\\', '/')); if (!AUDIO.test(f) || !dedans(f, limite)) throw refus('manquant', z.fichier); if (!poids.has(f)) { const s = await fs.stat(f).catch(() => null); if (!s?.isFile()) throw refus('manquant', z.fichier); if (s.size > SON_MAX) throw refus('lourd'); poids.set(f, s.size); }
      const n = note(z.note) ?? noteDuNom(f) ?? 60, de = note(z.de), a = note(z.a), y = { ...z, fichier: f, note: n, de: de ?? undefined, a: a ?? undefined };
      if (z.tours) { if (!infos.has(f)) infos.set(f, /\.wav$/i.test(f) ? await infosWav(f).catch(() => ({})) : {}); const i = infos.get(f), debit = i.debit ?? 44100, [x0, x1] = z.tours[0] >= 0 && z.tours[1] > z.tours[0] ? z.tours : i.boucle ?? []; y.boucle = x1 > x0 ? [x0 / debit, x1 / debit] : z.tourne; delete y.tours; delete y.tourne; } zones.push(y);
    }
    if ([...poids.values()].reduce((a, b) => a + b, 0) > TOTAL_MAX) throw refus('lourd'); return { brut: { ...brut, zones: completer(zones) }, poids: [...poids.values()], fichiers: [...poids.keys()] };
  }
  /** Tout ce que contient le dossier Instruments, erreurs comprises : on peut ainsi corriger son fichier et revenir voir. */
  async function tout() {
    await perso.preparer(); const r = racine(), l = [];
    for (const e of (await fs.readdir(r, { withFileTypes: true }).catch(() => [])).sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true }))) {
      const haut = path.join(r, e.name); if (e.name.startsWith('.') || /\.tmp$/.test(e.name) || e.isSymbolicLink()) continue; const limite = e.isDirectory() ? haut : r;
      for (const x of await descriptions(haut).catch(() => [])) {
        const cle = path.relative(r, typeof x === 'string' ? x : x.dossier).replaceAll('\\', '/'), entree = { cle, haut: e.name };
        try { const { brut, poids } = await lire(x, limite); if (brut.zones) for (const z of brut.zones) z.fichier = path.relative(r, z.fichier).replaceAll('\\', '/'); const sans = JSON.stringify({ ...brut, zones: brut.zones?.map((z) => ({ ...z, fichier: path.posix.basename(z.fichier) })) }); entree.id = `instrument:${createHash('sha1').update(sans + poids.join()).digest('hex')}`; entree.brut = brut; } catch (err) { entree.erreur = err.refus ?? 'illisible'; entree.detail = err.detail ?? ''; if (!err.refus) console.info(cle, err.message); } l.push(entree);
      }
    }
    return l;
  }
  async function importer(chemin) {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'nexus-instrument-'));
    try {
      await perso.preparer(); chemin = path.resolve(chemin); const s = await fs.stat(chemin); if (dedans(chemin)) return { ajoute: path.relative(racine(), chemin).split(path.sep)[0], liste: await tout() }; let source = chemin, nom = path.basename(chemin);
      if (s.isFile() && ARCHIVE.test(chemin)) { nom = nom.replace(ARCHIVE, ''); source = path.join(tmp, 'a'); await deballer(chemin, source, { garder: (n) => AUDIO.test(n) || /\.(json|sfz|txt|md|pdf)$/i.test(n), totalMax: TOTAL_MAX * 4, fichierMax: SON_MAX, nbMax: 4000 }); }
      else if (s.isFile()) { // une description seule : on ne copie qu'elle et les sons qu'elle cite
        if (!/\.(json|sfz)$/i.test(nom)) return { erreur: 'format' }; const { fichiers } = await lire(chemin, path.resolve(path.dirname(chemin), '..', '..')), court = /^instrument\.json$/i.test(nom) ? path.basename(path.dirname(chemin)) : nom.replace(/\.\w+$/, ''); let haut = path.dirname(chemin); while (fichiers.some((f) => !dedans(f, haut))) haut = path.dirname(haut);
        const cible = await perso.libre('instruments', court, fichiers.length ? '' : '.json'); if (!fichiers.length) await fs.copyFile(chemin, cible); else { for (const f of [chemin, ...fichiers]) { const vers = path.join(`${cible}.tmp`, path.relative(haut, f)); await fs.mkdir(path.dirname(vers), { recursive: true }); await fs.copyFile(f, vers); } await fs.rename(`${cible}.tmp`, cible); } return { ajoute: path.basename(cible), liste: await tout() };
      }
      const l = await descriptions(source); if (!l.length) return { erreur: 'aucun' }; let faute = null, bons = 0; for (const x of l) try { await lire(x, source); bons++; } catch (e) { if (!e.refus) throw e; faute ??= e; } if (!bons) return { erreur: faute.refus, detail: faute.detail };
      const cible = await perso.libre('instruments', nom); let place = 0, nb = 0; await fs.cp(source, `${cible}.tmp`, { recursive: true, filter: async (f) => { const x = await fs.lstat(f); if (x.isDirectory()) return !path.basename(f).startsWith('.') || f === source; if (!x.isFile() || !(AUDIO.test(f) || /\.(json|sfz|txt|md|pdf)$/i.test(f))) return false; if ((place += x.size) > TOTAL_MAX * 4 || ++nb > 4000) throw refus('lourd'); return true; } });
      await fs.rename(`${cible}.tmp`, cible); return { ajoute: path.basename(cible), liste: await tout() };
    } catch (e) { console.info(e.message); return { erreur: e.refus ?? (/mot de passe/.test(e.message) ? 'protege' : /lourde/.test(e.message) ? 'lourd' : e.code === 'ENOSPC' ? 'place' : 'illisible'), detail: e.detail }; } finally { await fs.rm(tmp, { recursive: true, force: true, maxRetries: 3 }).catch(() => {}); }
  }
  ipcMain.handle('instruments:lire', tout);
  ipcMain.handle('instruments:son', async (_, rel) => { const f = path.resolve(racine(), String(rel)); if (!dedans(f) || !AUDIO.test(f) || !dedans(await fs.realpath(f), await fs.realpath(racine())) || (await fs.stat(f)).size > SON_MAX) throw new Error('Son refusé'); return fs.readFile(f); });
  ipcMain.handle('instruments:importer', async (_, { titre, genre, dossier }) => { const r = await dialog.showOpenDialog(fenetre(), { title: String(titre), properties: [dossier ? 'openDirectory' : 'openFile'], ...(dossier ? {} : { filters: [{ name: String(genre), extensions: ['json', 'sfz', 'zip', 'rar', '7z'] }] }) }); return r.canceled || !r.filePaths[0] ? null : importer(r.filePaths[0]); });
  ipcMain.handle('instruments:deposer', (_, chemin) => (typeof chemin === 'string' && path.isAbsolute(chemin) ? importer(chemin) : { erreur: 'illisible' }));
  ipcMain.handle('instruments:jeter', async (_, haut) => { const f = path.join(racine(), path.basename(String(haut))); if (perso.contient('instruments', f)) await perso.jeter(f); return tout(); });
  /** Un modèle à modifier : la description d'un synthé et son guide, dans un dossier neuf. */
  ipcMain.handle('instruments:modele', async (_, nom) => { await perso.preparer(); const cible = await perso.libre('instruments', String(nom)); await fs.mkdir(cible); for (const f of await fs.readdir(modele)) await fs.writeFile(path.join(cible, f), await fs.readFile(path.join(modele, f))); perso.montrer(cible); return { ajoute: path.basename(cible), liste: await tout() }; });
};
