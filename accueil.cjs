// L'accueil : où sont les projets, dans quels dossiers et albums ils sont rangés, leurs images et leurs tags.
// Ranger ne déplace aucun fichier : dossiers, albums et tags ne vivent que dans Nexus Music.
const fs = require('fs/promises'), path = require('path'), { randomUUID, createHash } = require('crypto');

const TICKS = 96, MESURE = 384, IMAGE_MAX = 6 * 1024 * 1024, PROFONDEUR = 3;
const objet = (x) => !!x && typeof x === 'object' && !Array.isArray(x), cle = (v) => typeof v === 'string' && /^[\w-]{1,64}$/.test(v), empreinte = (v) => typeof v === 'string' && /^[0-9a-f]{40}$/.test(v), teinte = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const fini = (v, d, a, b) => (Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d), nomSur = (v, d) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 60) : d);

/** Ce que l'accueil montre d'un projet sans l'ouvrir : tempo, durée et dessin de la playlist. */
function resumer(p) {
  if (!objet(p) || !Array.isArray(p.canaux) || !Array.isArray(p.motifs)) return null; const tempo = fini(p.tempo, 120, 40, 260), rangs = new Map((Array.isArray(p.pistes) ? p.pistes : []).map((x, i) => [x?.id, i])), couleurs = new Map(p.motifs.map((m) => [m?.id, m?.couleur]));
  const clips = (Array.isArray(p.clips) ? p.clips : []).filter((c) => objet(c) && !c.auto && rangs.has(c.piste) && Number.isFinite(c.t) && Number.isFinite(c.d)).map((c) => [rangs.get(c.piste), Math.max(0, Math.round(c.t)), Math.max(1, Math.round(c.d)), c.motif ? couleurs.get(c.motif) : c.couleur]).map((c) => (teinte(c[3]) ? c : [...c.slice(0, 3), '#8A8A91']));
  const fin = clips.reduce((a, c) => Math.max(a, c[1] + c[2]), 0); return { tempo, fin, duree: Math.round(Math.ceil(fin / MESURE) * MESURE / TICKS * 60 / tempo), clips: clips.slice(0, 140), couleurs: [...new Set(p.motifs.map((m) => m?.couleur).filter(teinte))].slice(0, 4) };
}

/** Les tags : un nom et une couleur, partagés par tous les projets. */
const tagsLus = (l) => (Array.isArray(l) ? l : []).filter((x) => objet(x) && cle(x.id)).slice(0, 200).map((x) => ({ id: x.id, nom: nomSur(x.nom, 'Tag').slice(0, 24), couleur: teinte(x.couleur) ? x.couleur : '#8A8A91' }));

module.exports = function installerAccueil({ ipcMain, shell, ecrire, propre, ext, essai, fichier, images, musique, session, sauter = [] }) {
  let c = null; const memes = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
  const charger = async () => {
    if (c) return c; let l = {}; try { l = JSON.parse(await fs.readFile(fichier(), 'utf8')); } catch { /* première ouverture */ }
    const liste = (x) => (Array.isArray(x) ? x.filter(objet) : []), rangement = (x) => liste(x).filter((d) => cle(d.id)).map((d) => ({ id: d.id, nom: nomSur(d.nom, 'Sans titre'), image: empreinte(d.image) ? d.image : null }));
    c = { projets: liste(l.projets).filter((p) => cle(p.id) && typeof p.chemin === 'string' && path.isAbsolute(p.chemin)).map((p) => ({ id: p.id, chemin: p.chemin, dossier: cle(p.dossier) ? p.dossier : null, image: empreinte(p.image) ? p.image : null, tags: Array.isArray(p.tags) ? p.tags.filter(cle) : [], vu: fini(p.vu, 0, 0, 9e15), date: fini(p.date, 0, 0, 9e15), taille: fini(p.taille, 0, 0, 9e15), resume: objet(p.resume) ? p.resume : null })),
      dossiers: rangement(l.dossiers), albums: rangement(l.albums).map((a) => ({ ...a, projets: (l.albums.find((x) => x?.id === a.id).projets ?? []).filter(cle) })), tags: tagsLus(l.tags), oublies: Array.isArray(l.oublies) ? l.oublies.filter((x) => typeof x === 'string').slice(-500) : [] };
    return c;
  };
  const garder = () => ecrire(fichier(), JSON.stringify(c)), parId = async (id) => { const p = (await charger()).projets.find((x) => x.id === id); if (!p) throw new Error('Projet inconnu'); return p; };
  const montre = (p, absent = false) => ({ id: p.id, nom: path.basename(p.chemin, path.extname(p.chemin)), dossier: p.dossier, image: p.image, tags: p.tags, vu: p.vu, date: p.date, resume: p.resume, absent });

  /** Retient un fichier de projet ; `contenu` évite de le relire quand on vient de l'écrire. */
  async function noter(chemin, { contenu, vu } = {}) {
    await charger(); let p = c.projets.find((x) => memes(x.chemin, chemin)); if (!p) c.projets.push(p = { id: randomUUID(), chemin, dossier: null, image: null, tags: [], vu: 0, date: 0, taille: 0, resume: null }); c.oublies = c.oublies.filter((x) => !memes(x, chemin));
    const s = await fs.stat(chemin); if (contenu != null || s.mtimeMs !== p.date || s.size !== p.taille || !p.resume) { p.resume = resumer(JSON.parse(contenu ?? await fs.readFile(chemin, 'utf8'))); p.date = s.mtimeMs; p.taille = s.size; } if (vu) p.vu = Date.now(); return p;
  }
  /** Les projets rangés dans le dossier Musique de Windows sont trouvés tout seuls. */
  async function chercher() {
    const trouves = [], voir = async (d, n) => { for (const e of await fs.readdir(d, { withFileTypes: true }).catch(() => [])) { if (e.name.startsWith('.') || trouves.length > 2000) continue; const f = path.join(d, e.name); if (e.isDirectory()) { if (n < PROFONDEUR && !sauter.some((x) => memes(x, f))) await voir(f, n + 1); } else if (e.isFile() && path.extname(e.name).toLowerCase() === `.${ext}`) trouves.push(f); } }; await voir(musique(), 0);
    for (const f of trouves) if (!c.projets.some((p) => memes(p.chemin, f)) && !c.oublies.some((x) => memes(x, f))) await noter(f).then((p) => { if (!p.resume) c.projets.splice(c.projets.indexOf(p), 1); }).catch(() => { c.projets = c.projets.filter((p) => !memes(p.chemin, f)); });
  }
  async function lire() {
    await charger(); await chercher(); const absents = new Set(); await Promise.all(c.projets.map((p) => noter(p.chemin).catch(() => absents.add(p.id)))); let encours = null;
    try { const s = JSON.parse(await fs.readFile(session(), 'utf8')), resume = resumer(s.projet); if (resume) encours = { nom: nomSur(s.projet.nom, ''), modifie: !!s.modifie, resume, projet: s.chemin ? c.projets.find((p) => memes(p.chemin, s.chemin))?.id ?? null : null, vide: !s.chemin && !resume.clips.length && !s.projet.motifs.some((m) => Object.values(m?.notes ?? {}).some((l) => l?.length)) }; } catch { /* pas encore de projet */ }
    await garder(); return { projets: c.projets.map((p) => montre(p, absents.has(p.id))), dossiers: c.dossiers, albums: c.albums, tags: c.tags, encours };
  }
  /** Un nom de fichier libre dans un dossier : « Nom », puis « Nom 2 », « Nom 3 »… */
  async function libre(dossier, nom, sauf) { for (let i = 1; ; i++) { const f = path.join(dossier, `${propre(nom)}${i > 1 ? ` ${i}` : ''}.${ext}`); if ((sauf && memes(f, sauf)) || !(await fs.access(f).then(() => true, () => false))) return f; } }

  let file = Promise.resolve(); // une action à la fois : le classement n'est jamais écrit deux fois en même temps
  const action = (nom, faire) => ipcMain.handle(nom, (_, ...a) => { const r = file.then(() => faire(...a)); file = r.catch(() => {}); return r; });
  action('accueil:lire', lire);
  /** La page envoie tout le rangement ; les chemins, eux, restent ici. */
  action('accueil:ranger', async ({ projets, dossiers, albums, tags }) => {
    await charger(); const net = (l) => l.filter((d) => objet(d) && cle(d.id)).slice(0, 2000).map((d) => ({ id: d.id, nom: nomSur(d.nom, 'Sans titre'), image: empreinte(d.image) ? d.image : null })); c.dossiers = net(dossiers); c.albums = net(albums).map((a) => ({ ...a, projets: [...new Set(albums.find((x) => x.id === a.id).projets.filter((id) => c.projets.some((p) => p.id === id)))] }));
    c.tags = tagsLus(tags); for (const x of projets) { const p = c.projets.find((y) => y.id === x?.id); if (p) { p.dossier = c.dossiers.some((d) => d.id === x.dossier) ? x.dossier : null; p.image = empreinte(x.image) ? x.image : null; p.tags = [...new Set(Array.isArray(x.tags) ? x.tags : [])].filter((id) => c.tags.some((y) => y.id === id)); } } await garder();
  });
  action('accueil:image-ecrire', async (octets) => { const b = Buffer.from(octets); if (!b.length || b.length > IMAGE_MAX) throw new Error('Image trop lourde'); const id = createHash('sha1').update(b).digest('hex'); await fs.mkdir(images(), { recursive: true }); await fs.access(path.join(images(), id)).catch(() => ecrire(path.join(images(), id), b)); return id; });
  ipcMain.handle('accueil:image', (_, id) => (empreinte(id) ? fs.readFile(path.join(images(), id)).catch(() => null) : null));
  /** Efface les images que plus rien ne montre. */
  action('accueil:nettoyer', async () => { await charger(); const g = new Set([...c.projets, ...c.dossiers, ...c.albums].map((x) => x.image)); for (const f of await fs.readdir(images()).catch(() => [])) if (empreinte(f) && !g.has(f)) await fs.unlink(path.join(images(), f)).catch(() => {}); });
  action('accueil:creer', async (nom, contenu) => { const d = path.join(musique(), 'Nexus Music'); await fs.mkdir(d, { recursive: true }); const f = await libre(d, nom), texte = String(contenu); if (!resumer(JSON.parse(texte))) throw new Error('Projet illisible'); await ecrire(f, texte); const p = await noter(f, { contenu: texte, vu: true }); await garder(); return { ...montre(p), chemin: p.chemin }; });
  action('accueil:renommer', async (id, nom) => { const p = await parId(id), f = await libre(path.dirname(p.chemin), nomSur(nom, 'Sans titre'), p.chemin); if (f !== p.chemin) { await fs.rename(p.chemin, f); p.chemin = f; await garder(); } return { ...montre(p), chemin: f }; });
  action('accueil:dupliquer', async (id, nom) => { const p = await parId(id), f = await libre(path.dirname(p.chemin), nom); await fs.copyFile(p.chemin, f); const q = await noter(f); Object.assign(q, { dossier: p.dossier, image: p.image, tags: [...p.tags] }); await garder(); return montre(q); });
  const enlever = (p) => { c.projets = c.projets.filter((x) => x !== p); for (const a of c.albums) a.projets = a.projets.filter((x) => x !== p.id); };
  action('accueil:supprimer', async (id) => { const p = await parId(id); if (essai) await fs.unlink(p.chemin); else await shell.trashItem(p.chemin); enlever(p); await garder(); }); // dans la corbeille de Windows
  action('accueil:retirer', async (id) => { const p = await parId(id); c.oublies.push(p.chemin); enlever(p); await garder(); });
  action('accueil:ajouter', async (chemin) => { if (typeof chemin !== 'string' || path.extname(chemin).toLowerCase() !== `.${ext}`) return null; const p = await noter(chemin); if (!p.resume) { enlever(p); return null; } await garder(); return montre(p); });
  action('projet:lire', async (id) => { const p = await parId(id), contenu = await fs.readFile(p.chemin, 'utf8'); await noter(p.chemin, { contenu, vu: true }); await garder(); return { chemin: p.chemin, nom: montre(p).nom, contenu }; });
  ipcMain.on('accueil:montrer', async (_, id) => { const p = await parId(id).catch(() => null); if (p && !essai) shell.showItemInFolder(p.chemin); });
  /** Appelé quand un projet est enregistré ou ouvert depuis la fenêtre de Windows. */
  return { noter: (chemin, contenu) => (file = file.then(() => noter(chemin, { contenu, vu: true })).then(garder).catch((e) => console.error('accueil', e.message))) };
};
