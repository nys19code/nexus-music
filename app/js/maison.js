// L'accueil : les projets enregistrés, rangés dans des dossiers et des albums. Tout se glisse : un projet dans un dossier ou un album, les titres d'un album dans l'ordre voulu.
import { etat, identifiant, nommer } from './modele.js';
import { $, $$, avis, creer, dialogue, fermerMenu, icone, menu, renommer, souris } from './ui.js';
import { tenir } from './glisser.js';
import { TEINTES } from './theme.js';
import * as fichiers from './fichiers.js';
import { ouvrirParametres } from './parametres.js';
import { mettreAJour, traduireMaj } from './maj.js';
import { langueActive, t } from './langue.js';

const { pont } = window, boite = $('#maison'), HAUTEUR = 60; // hauteur d'un titre d'album
let donnees = { projets: [], dossiers: [], albums: [], tags: [], encours: null }, lieu = { genre: 'accueil' }, cherche = '', passage = [], actions, reprise = Promise.resolve(), occupe = false, minuterie = 0;
export const visible = () => !boite.hidden && !boite.classList.contains('part');

/* ---------- les données ---------- */
const projet = (id) => donnees.projets.find((p) => p.id === id), recent = (p) => Math.max(p.vu, p.date), parRecent = (l) => [...l].sort((a, b) => recent(b) - recent(a)), parNom = (l) => [...l].sort((a, b) => a.nom.localeCompare(b.nom, langueActive(), { numeric: true }));
const contenu = (x) => (x.projets ? x.projets.map(projet).filter(Boolean) : parRecent(donnees.projets.filter((p) => p.dossier === x.id)));
const simple = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), nombreDe = (n) => t(n > 1 ? '{n} projets' : '{n} projet', { n });
async function relire() { donnees = await pont.accueil.lire(); if (lieu.id && !donnees[`${lieu.genre}s`].some((x) => x.id === lieu.id)) lieu = { genre: 'accueil' }; dessiner(); }
/** Garde le rangement et le montre. */
async function garder() { dessiner(); await pont.accueil.ranger({ projets: donnees.projets.map(({ id, dossier, image, tags }) => ({ id, dossier, image, tags })), dossiers: donnees.dossiers, albums: donnees.albums, tags: donnees.tags }); }
const essayer = (faire, dire) => async (...a) => { try { return await faire(...a); } catch (e) { console.info(e); avis(t(dire)); await relire(); return null; } };
const chrono = (s) => (s >= 3600 ? `${Math.floor(s / 3600)} h ${String(Math.round(s % 3600 / 60)).padStart(2, '0')}` : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`);
function jour(ms) {
  const d = new Date(ms), a = new Date(), n = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5);
  return n > -7 ? new Intl.RelativeTimeFormat(langueActive(), { numeric: 'auto' }).format(Math.min(0, n), 'day') : d.toLocaleDateString(langueActive(), { day: 'numeric', month: 'short', ...(d.getFullYear() === a.getFullYear() ? {} : { year: 'numeric' }) });
}
const details = (p, ...plus) => [p.resume && t('{n} BPM', { n: Math.round(p.resume.tempo) }), p.resume?.duree ? chrono(p.resume.duree) : null, ...plus].filter(Boolean).join(' · ');

/* ---------- les images ---------- */
const adresses = new Map();
function adresse(id) { if (!adresses.has(id)) adresses.set(id, pont.accueil.image(id).then((o) => (o ? URL.createObjectURL(new Blob([o])) : null), () => null)); return adresses.get(id); }
/** Le dessin de la playlist d'un projet : une barre par clip. */
function arrangement(r, large = 84, haut = 60) {
  if (!r?.clips.length) return Array.from({ length: 13 }, (_, i) => { const h = 8 + 34 * Math.abs(Math.sin(i * 1.9 + .6)) * (1 - Math.abs(i - 6) / 9); return `<rect x="${14 + i * 5.6}" y="${50 - h / 2}" width="2.6" height="${h}" rx="1.3" opacity=".62"/>`; }).join('');
  const rangs = [...new Set(r.clips.map((c) => c[0]))].sort((a, b) => a - b), n = Math.max(4, rangs.length), pas = Math.min(haut / 5.5, haut / n), y0 = 50 - rangs.length * pas / 2, k = large / r.fin;
  return r.clips.map(([rang, d, l]) => `<rect x="${(50 - large / 2 + d * k).toFixed(2)}" y="${(y0 + rangs.indexOf(rang) * pas).toFixed(2)}" width="${Math.max(.7, l * k - .7).toFixed(2)}" height="${(pas * .72).toFixed(2)}" rx="${Math.min(1.5, pas * .3).toFixed(2)}" opacity="${(.92 - .4 * rangs.indexOf(rang) / n).toFixed(2)}"/>`).join('');
}
const teintes = (r) => { const [a, b] = r?.couleurs?.length ? r.couleurs : ['#7F8794', '#5F6672']; return `--a:${a};--b:${b ?? a}`; };
const photo = (id) => { const i = creer('img', { alt: '', draggable: 'false' }); adresse(id).then((u) => { if (u) i.src = u; else i.remove(); }); return i; };
/** L'image d'un projet, d'un dossier ou d'un album ; sans image choisie, un dessin fait à partir de ce qu'il contient. */
function pochette(x, genre = 'projet') {
  const e = creer('span', { class: `pochette ${genre === 'projet' ? '' : genre}`, 'aria-hidden': true }); if (x.image) { e.append(photo(x.image)); return e; }
  if (genre === 'projet') { e.style.cssText = teintes(x.resume); e.innerHTML = `<svg viewBox="0 0 100 100">${arrangement(x.resume)}</svg>`; return e; }
  const l = contenu(x).slice(0, 4); if (l.length) e.append(creer('span', { class: 'mosaique', 'data-n': l.length }, ...l.map((p) => pochette(p)))); else e.innerHTML = icone(genre === 'album' ? 'album' : 'dossier'); return e;
}
/** Réduit une image choisie par l'utilisateur avant de la garder. */
async function reduire(f) { const b = await createImageBitmap(f), k = Math.min(1, 1000 / Math.max(b.width, b.height)), c = new OffscreenCanvas(Math.max(1, Math.round(b.width * k)), Math.max(1, Math.round(b.height * k))); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); b.close(); return new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality: .88 })).arrayBuffer()); }
const lireImage = async (f) => { try { return await reduire(f); } catch (e) { console.info(e); avis(t('Cette image ne se lit pas. Essaie un JPG ou un PNG.')); return null; } };
const choisirImage = () => new Promise((ok) => { const i = $('#fichier-image'); i.value = ''; i.onchange = async () => ok(i.files[0] ? await lireImage(i.files[0]) : null); i.oncancel = () => ok(null); i.click(); });
async function mettreImage(x, octets) { if (!octets) return; x.image = await pont.accueil.ecrireImage(octets); await garder(); }

/* ---------- entrer, sortir ---------- */
const derriere = () => [$('#barre'), $('#atelier'), $('#pied')];
export function fermer(vite = false) { if (boite.hidden) return; fermerMenu(); for (const e of derriere()) e.inert = false; clearTimeout(minuterie); if (vite) boite.hidden = true; else { boite.classList.add('part'); minuterie = setTimeout(() => { boite.hidden = true; boite.classList.remove('part'); }, 240); } }
export async function ouvrir() {
  if (!pont || visible() || $('dialog[open]')) return; await actions.quitter(); await fichiers.garder(); await montrer();
}
async function montrer() { clearTimeout(minuterie); boite.classList.remove('part'); boite.hidden = false; for (const e of derriere()) e.inert = true; cherche = ''; $('#cherche-projets').value = ''; lieu = lieu.genre === 'tous' ? { genre: 'accueil' } : lieu; await relire(); }
/** Fait quelque chose qui mène dans l'application ; reste ici si c'est annulé. */
async function entrer(faire) { if (occupe) return; occupe = true; boite.classList.add('occupe'); try { await reprise; if (await faire()) { actions.entrer(); fermer(); } } finally { occupe = false; boite.classList.remove('occupe'); } }
const continuer = () => entrer(async () => true), ouvrirProjet = (p) => (p.absent ? avis(t('Ce fichier n’est plus à sa place.')) : entrer(async () => (donnees.encours?.projet === p.id && etat.chemin ? true : fichiers.ouvrirProjet(p.id))));

/* ---------- fenêtres ---------- */
/** Un nom et une image, pour créer un projet, un dossier ou un album. */
function formulaire({ titre, exemple, bouton, nom = '', dossier = null }) {
  return new Promise((ok) => {
    let octets = null, rendu = null; const champ = creer('input', { class: 'champ', maxlength: 60, placeholder: exemple, 'aria-label': t('Nom'), autofocus: true }), puits = creer('button', { class: 'puits', type: 'button', 'aria-label': t('Choisir une image'), html: `${icone('image')}<span>${t('Image')}</span>` }), select = dossier !== null && donnees.dossiers.length ? creer('select', { 'aria-label': t('Dossier') }, creer('option', { value: '' }, t('Aucun dossier')), ...parNom(donnees.dossiers).map((d) => creer('option', { value: d.id }, d.nom))) : null; champ.value = nom; if (select) select.value = dossier;
    const montrerImage = (o) => { if (!o) return; octets = o; puits.replaceChildren(creer('img', { src: URL.createObjectURL(new Blob([o])), alt: '' })); }; puits.addEventListener('click', async () => montrerImage(await choisirImage()));
    const d = creer('dialog', { class: 'dialogue nouveau', 'aria-labelledby': 'titre-nouveau' }, creer('form', { onsubmit: (e) => { e.preventDefault(); rendu = { nom: champ.value.trim() || exemple, octets, dossier: select?.value || null }; d.close(); } }, creer('h2', { id: 'titre-nouveau' }, titre), creer('div', { class: 'identite' }, puits, creer('div', {}, champ, select)), creer('div', { class: 'boutons' }, creer('button', { type: 'button', class: 'petit', onclick: () => d.close() }, t('Annuler')), creer('button', { class: 'principal' }, bouton))));
    d.addEventListener('dragover', (e) => e.preventDefault()); d.addEventListener('drop', async (e) => { e.preventDefault(); e.stopPropagation(); const f = e.dataTransfer?.files[0]; if (f) montrerImage(await lireImage(f)); }); d.addEventListener('close', () => { d.remove(); ok(rendu); }); document.body.append(d); d.showModal(); champ.select();
  });
}
/** Un nom libre : « Mon projet », puis « Mon projet 2 »… */
function nomLibre(base, l) { const pris = new Set(l.map((x) => simple(x.nom))); for (let i = 1; ; i++) { const n = i > 1 ? `${base} ${i}` : base; if (!pris.has(simple(n))) return n; } }
async function nouveauProjet(garde = false) {
  if (occupe) return; const r = await formulaire({ titre: t(garde ? 'Enregistrer le projet' : 'Nouveau projet'), exemple: nomLibre(t('Mon projet'), donnees.projets), nom: garde && !/^(Sans titre|Untitled)$/.test(donnees.encours.nom) ? donnees.encours.nom : '', bouton: t(garde ? 'Enregistrer' : 'Créer'), dossier: lieu.genre === 'dossier' ? lieu.id : '' }); if (!r) return; let id = null;
  const creerLe = async () => { const p = await fichiers.creerProjet(r.nom, garde); if (!p) return false; id = p.id; donnees = await pont.accueil.lire(); const x = projet(id); x.dossier = r.dossier; if (r.octets) x.image = await pont.accueil.ecrireImage(r.octets); if (lieu.genre === 'album' && !garde) donnees.albums.find((a) => a.id === lieu.id)?.projets.push(id); await garder(); return true; };
  if (garde) { await reprise; if (await creerLe()) avis(t('Projet enregistré')); } else await entrer(creerLe);
}
async function nouveauGroupe(genre, premier = null) {
  const album = genre === 'album', liste = donnees[`${genre}s`], r = await formulaire({ titre: t(album ? 'Nouvel album' : 'Nouveau dossier'), exemple: nomLibre(t(album ? 'Mon album' : 'Mon dossier'), liste), bouton: t('Créer') }); if (!r) return;
  const x = { id: identifiant(), nom: r.nom, image: null, ...(album ? { projets: premier ? [premier.id] : [] } : {}) }; if (r.octets) x.image = await pont.accueil.ecrireImage(r.octets); liste.push(x); if (premier && !album) premier.dossier = x.id; if (!premier) lieu = { genre, id: x.id }; await garder();
}
/** Coche les projets à mettre dans un dossier ou un album. */
function choisirProjets(x, genre) {
  const dedans = (p) => (genre === 'album' ? x.projets.includes(p.id) : p.dossier === x.id), choisis = new Set(donnees.projets.filter(dedans).map((p) => p.id));
  const d = creer('dialog', { class: 'dialogue choix-projets', 'aria-labelledby': 'titre-choix' }, creer('h2', { id: 'titre-choix' }, t('Projets de « {nom} »', { nom: x.nom })), creer('div', { class: 'liste-choix' }, ...parRecent(donnees.projets).map((p) => { const c = creer('input', { type: 'checkbox' }); c.checked = choisis.has(p.id); c.addEventListener('change', () => (c.checked ? choisis.add(p.id) : choisis.delete(p.id))); return creer('label', {}, pochette(p), creer('span', {}, creer('b', {}, p.nom), creer('small', {}, details(p))), c); })),
    creer('div', { class: 'boutons' }, creer('button', { class: 'petit', onclick: () => d.close() }, t('Annuler')), creer('button', { class: 'principal', onclick: async () => { d.close(); if (genre === 'album') x.projets = [...x.projets.filter((id) => choisis.has(id)), ...[...choisis].filter((id) => !x.projets.includes(id))]; else for (const p of donnees.projets) { if (choisis.has(p.id)) p.dossier = x.id; else if (p.dossier === x.id) p.dossier = null; } await garder(); } }, t('OK')))); d.addEventListener('close', () => d.remove()); document.body.append(d); d.showModal();
}

/* ---------- actions sur un projet, un dossier, un album ---------- */
const renommerProjet = essayer(async (p, nom) => { const encours = donnees.encours?.projet === p.id && etat.chemin, r = await pont.accueil.renommer(p.id, nom); if (encours) { await reprise; const m = etat.modifie; etat.chemin = r.chemin; nommer(r.nom); etat.modifie = m; await fichiers.garder(); } await relire(); }, 'Ce projet n’a pas pu être renommé.');
const dupliquer = essayer(async (p) => { const q = await pont.accueil.dupliquer(p.id, t('{nom} (copie)', { nom: p.nom })); await relire(); if (lieu.genre === 'album') { const a = donnees.albums.find((x) => x.id === lieu.id); a.projets.splice(a.projets.indexOf(p.id) + 1, 0, q.id); await garder(); } }, 'Ce projet n’a pas pu être copié.');
const supprimer = essayer(async (p) => { if (await dialogue(t('Supprimer « {nom} » ?', { nom: p.nom }), t('Le fichier du projet part dans la corbeille de Windows.'), [[t('Annuler'), ''], [t('Supprimer'), 'oui', true]]) !== 'oui') return; await pont.accueil.supprimer(p.id); if (donnees.encours?.projet === p.id && etat.chemin) { await reprise; etat.chemin = null; etat.modifie = true; await fichiers.garder(); } await relire(); }, 'Ce projet n’a pas pu être supprimé.');
const ranger = async (p, dossier) => { p.dossier = dossier; await garder(); }, ajouterA = async (p, a) => { if (!a.projets.includes(p.id)) a.projets.push(p.id); await garder(); };
const lignesImage = (x) => [{ nom: t(x.image ? 'Changer l’image…' : 'Ajouter une image…'), faire: async () => mettreImage(x, await choisirImage()) }, x.image && { nom: t('Retirer l’image'), faire: async () => { x.image = null; await garder(); } }];
const nomDe = (id) => $$(`[data-${lieu.genre === 'album' ? 'titre' : 'projet'}="${id}"] .intitule`, $('#contenu-maison')).at(-1);
function menuProjet(ancre, p) {
  const album = lieu.genre === 'album' && donnees.albums.find((a) => a.id === lieu.id);
  menu(ancre, [{ nom: t('Ouvrir'), inactif: p.absent, faire: () => ouvrirProjet(p) }, { nom: t('Renommer'), inactif: p.absent, faire: () => renommer(nomDe(p.id), p.nom, (n) => renommerProjet(p, n)) }, ...lignesImage(p), { nom: t('Ajouter un tag…'), faire: () => menuTags(ancre, p) }, '-',
    { nom: t('Ranger dans un dossier…'), faire: () => menu(ancre, [p.dossier && { nom: t('Sortir du dossier'), faire: () => ranger(p, null) }, ...parNom(donnees.dossiers).map((d) => ({ nom: d.nom, coche: d.id === p.dossier, faire: () => ranger(p, d.id) })), donnees.dossiers.length ? '-' : null, { nom: t('Nouveau dossier…'), faire: () => nouveauGroupe('dossier', p) }]) },
    { nom: t('Ajouter à un album…'), faire: () => menu(ancre, [...parNom(donnees.albums).map((a) => ({ nom: a.nom, coche: a.projets.includes(p.id), faire: () => ajouterA(p, a) })), donnees.albums.length ? '-' : null, { nom: t('Nouvel album…'), faire: () => nouveauGroupe('album', p) }]) },
    album && { nom: t('Retirer de l’album'), faire: async () => { album.projets = album.projets.filter((id) => id !== p.id); await garder(); } }, '-',
    { nom: t('Dupliquer'), inactif: p.absent, faire: () => dupliquer(p) }, { nom: t('Montrer dans le dossier'), inactif: p.absent, faire: () => pont.accueil.montrer(p.id) }, { nom: t('Retirer de l’accueil'), faire: async () => { await pont.accueil.retirer(p.id); await relire(); } }, { nom: t('Supprimer…'), danger: true, inactif: p.absent, faire: () => supprimer(p) }]);
}
function menuGroupe(ancre, x, genre) {
  const album = genre === 'album', cible = () => (lieu.genre === genre && lieu.id === x.id ? $('.tete-groupe .intitule', boite) : $(`#contenu-maison [data-${genre}="${x.id}"] .intitule`) ?? $(`#nav-maison [data-${genre}="${x.id}"] .intitule`));
  menu(ancre, [{ nom: t('Ouvrir'), faire: () => aller(genre, x.id) }, { nom: t('Renommer'), faire: () => renommer(cible(), x.nom, async (n) => { x.nom = n; await garder(); }) }, ...lignesImage(x), { nom: t('Choisir les projets…'), faire: () => choisirProjets(x, genre) }, '-',
    { nom: t(album ? 'Supprimer l’album…' : 'Supprimer le dossier…'), danger: true, faire: async () => { if (await dialogue(t('Supprimer « {nom} » ?', { nom: x.nom }), t('Tes projets ne sont pas effacés.'), [[t('Annuler'), ''], [t('Supprimer'), 'oui', true]]) !== 'oui') return; donnees[`${genre}s`] = donnees[`${genre}s`].filter((y) => y !== x); if (!album) for (const p of donnees.projets) if (p.dossier === x.id) p.dossier = null; if (lieu.id === x.id) lieu = { genre: 'accueil' }; await garder(); } }]);
}

/* ---------- tags ---------- */
const tagsDe = (p) => parNom(p.tags.map((id) => donnees.tags.find((x) => x.id === id)).filter(Boolean));
/** Les tags d'un projet, à droite de son nom. Dans une tuile, à partir du deuxième, il ne reste que leur couleur. */
const pastilles = (p, court) => creer('span', { class: 'tags' }, ...tagsDe(p).map((x, i) => creer('span', { class: `tag${court && i ? ' point' : ''}`, style: `--c:${x.couleur}`, 'data-aide': court ? x.nom : null, 'aria-label': t('Tag : {nom}', { nom: x.nom }) }, x.nom)));
/** Nom et couleur d'un tag. Renvoie `supprimer` si on l'efface, nul si on annule. */
function formulaireTag(tag) {
  return new Promise((ok) => {
    let couleur = tag?.couleur ?? TEINTES.find((c) => !donnees.tags.some((x) => x.couleur === c)) ?? TEINTES[0], rendu = null; const champ = creer('input', { class: 'champ', maxlength: 24, placeholder: t('Nom du tag'), 'aria-label': t('Nom du tag'), autofocus: true }), apercu = creer('span', { class: 'tag' }), teintes = creer('div', { class: 'teintes', role: 'radiogroup', 'aria-label': t('Couleur') }), bouton = creer('button', { class: 'principal' }, t(tag ? 'OK' : 'Créer')); champ.value = tag?.nom ?? '';
    const dire = () => { apercu.textContent = champ.value.trim() || t('Nom du tag'); apercu.style.setProperty('--c', couleur); bouton.disabled = !champ.value.trim(); }, choisir = (c) => { couleur = c; peindre(); }, peindre = () => { const libre = !TEINTES.includes(couleur), autre = creer('input', { type: 'color', value: couleur, 'aria-label': t('Choisir une autre couleur'), oninput: () => { couleur = autre.value.toUpperCase(); dire(); }, onchange: peindre }); teintes.replaceChildren(...TEINTES.map((c, i) => creer('button', { type: 'button', class: 'teinte', role: 'radio', 'aria-checked': c === couleur, 'aria-label': t('Couleur {n}', { n: i + 1 }), style: `--c:${c}`, onclick: () => choisir(c) })), creer('label', { class: `teinte libre${libre ? ' prise' : ''}`, 'data-aide': 'Choisir une autre couleur', style: libre ? `--c:${couleur}` : null }, autre)); dire(); };
    const d = creer('dialog', { class: 'dialogue nouveau nouveau-tag', 'aria-labelledby': 'titre-tag' }, creer('form', { onsubmit: (e) => { e.preventDefault(); if (!champ.value.trim()) return; rendu = { nom: champ.value.trim(), couleur }; d.close(); } }, creer('h2', { id: 'titre-tag' }, t(tag ? 'Modifier le tag' : 'Nouveau tag')), creer('div', { class: 'saisie-tag' }, champ, apercu), teintes, creer('div', { class: 'boutons' }, tag ? creer('button', { type: 'button', class: 'petit danger', onclick: () => { rendu = { supprimer: true }; d.close(); } }, t('Supprimer')) : null, creer('button', { type: 'button', class: 'petit', onclick: () => d.close() }, t('Annuler')), bouton)));
    champ.addEventListener('input', dire); peindre(); d.addEventListener('close', () => { d.remove(); ok(rendu); }); document.body.append(d); d.showModal(); champ.select();
  });
}
async function nouveauTag(p) {
  const r = await formulaireTag(); if (!r) return; let x = donnees.tags.find((y) => simple(y.nom) === simple(r.nom)); if (x) x.couleur = r.couleur; else donnees.tags.push(x = { id: identifiant(), ...r }); if (!p.tags.includes(x.id)) p.tags.push(x.id); await garder();
}
async function modifierTag(x) { const r = await formulaireTag(x); if (!r) return; if (r.supprimer) { donnees.tags = donnees.tags.filter((y) => y !== x); for (const p of donnees.projets) p.tags = p.tags.filter((id) => id !== x.id); } else Object.assign(x, r); await garder(); }
function menuTags(ancre, p) {
  const tous = parNom(donnees.tags), basculer = async (x) => { p.tags = p.tags.includes(x.id) ? p.tags.filter((id) => id !== x.id) : [...p.tags, x.id]; await garder(); };
  menu(ancre, [...tous.map((x) => ({ nom: x.nom, couleur: x.couleur, coche: p.tags.includes(x.id), faire: () => basculer(x) })), tous.length ? '-' : null, { nom: t('Nouveau tag…'), faire: () => nouveauTag(p) }, tous.length && { nom: t('Modifier un tag…'), faire: () => menu(ancre, tous.map((x) => ({ nom: x.nom, couleur: x.couleur, faire: () => modifierTag(x) }))) }]);
}

/* ---------- glisser ---------- */
const nettoyer = () => { for (const e of $$('.visee', boite)) e.classList.remove('visee'); for (const e of $$('.titres li', boite)) { e.style.transform = ''; e.classList.remove('tenu'); } };
/** Prend un projet : il se range dans un dossier ou un album et, dans un album, il change de place. */
function prendre(e, p) {
  if (e.target.closest('.options, input')) return; let faire = null; const album = lieu.genre === 'album' && !cherche ? donnees.albums.find((a) => a.id === lieu.id) : null;
  tenir(e, { nom: p.nom, couleur: p.resume?.couleurs?.[0] ?? 'var(--accent)', defile: '#contenu-maison', commencer: () => fermerMenu(), annuler: nettoyer, finir: () => { nettoyer(); faire?.(); }, viser: (x, y) => {
    nettoyer(); faire = null; const sous = document.elementFromPoint(x, y), but = sous?.closest('[data-depot]'), liste = album && $('.titres', boite);
    if (liste) { const r = liste.getBoundingClientRect(), n = album.projets.filter(projet).length; if (!but && x > r.left - 20 && x < r.right + 20 && y > r.top - HAUTEUR && y < r.bottom + HAUTEUR) { // les autres titres s'écartent
      const visibles = album.projets.filter(projet), i = visibles.indexOf(p.id), j = Math.max(0, Math.min(n - 1, Math.floor((y - r.top) / HAUTEUR))); $$('.titres li', boite).forEach((l, k) => { l.classList.toggle('tenu', k === i); const d = k === i ? j - i : k > i && k <= j ? -1 : k < i && k >= j ? 1 : 0; l.style.transform = d ? `translateY(${d * HAUTEUR}px)` : ''; });
      if (i !== j) faire = () => { visibles.splice(i, 1); visibles.splice(j, 0, p.id); album.projets = [...visibles, ...album.projets.filter((id) => !projet(id))]; garder(); }; return t('Place {n}', { n: j + 1 }); } }
    if (!but) return ''; const [genre, id] = but.dataset.depot.split(':'); let dire = '';
    if (genre === 'dossier' && p.dossier !== id) { const d = donnees.dossiers.find((q) => q.id === id); dire = t('Ranger dans « {nom} »', { nom: d.nom }); faire = () => ranger(p, id); } else if (genre === 'album') { const a = donnees.albums.find((q) => q.id === id); if (!a.projets.includes(p.id)) { dire = t('Ajouter à « {nom} »', { nom: a.nom }); faire = () => ajouterA(p, a); } } else if (genre === 'racine' && p.dossier) { dire = t('Sortir du dossier'); faire = () => ranger(p, null); }
    else if (genre === 'neuf') { dire = t(id === 'album' ? 'Nouvel album avec ce projet' : 'Nouveau dossier avec ce projet'); faire = () => nouveauGroupe(id, p); } if (dire) but.classList.add('visee'); return dire;
  } });
}

/* ---------- dessiner ---------- */
function aller(genre, id) { if (lieu.genre !== genre || lieu.id !== id) passage.push(lieu); if (genre === 'accueil') passage = []; lieu = { genre, id }; cherche = ''; $('#cherche-projets').value = ''; dessiner(); $('#contenu-maison').scrollTop = 0; }
/** Revient à la page d'avant ; sans page d'avant, à l'accueil. Une page supprimée entre-temps est sautée. */
function revenir() {
  if (cherche) { cherche = ''; $('#cherche-projets').value = ''; return dessiner(); } if (lieu.genre === 'accueil') return; let l; do l = passage.pop() ?? { genre: 'accueil' }; while (l.id && !donnees[`${l.genre}s`].some((x) => x.id === l.id)); lieu = l; dessiner(); $('#contenu-maison').scrollTop = 0;
}
const options = (nom, faire) => creer('button', { class: 'rond options', 'aria-label': t('Options de « {nom} »', { nom }), 'aria-haspopup': 'menu', html: icone('plus-options'), onclick: (e) => { e.stopPropagation(); faire(e.currentTarget); } });
function tuileProjet(p) {
  return creer('div', { class: `tuile${p.absent ? ' absent' : ''}`, 'data-projet': p.id, onpointerdown: (e) => prendre(e, p), onclick: (e) => { if (!e.target.closest('.options, input')) ouvrirProjet(p); }, oncontextmenu: (e) => { e.preventDefault(); menuProjet(souris(e), p); } },
    creer('button', { class: 'face', 'aria-label': t('Ouvrir « {nom} »', { nom: p.nom }) }, pochette(p)), options(p.nom, (b) => menuProjet(b, p)), creer('div', { class: 'nom-tags' }, creer('b', { class: 'intitule' }, p.nom), pastilles(p, true)), creer('small', {}, p.absent ? t('Fichier introuvable') : details(p, jour(recent(p)))));
}
function tuileGroupe(x, genre) {
  const n = contenu(x).length; return creer('div', { class: `tuile ${genre}`, [`data-${genre}`]: x.id, 'data-depot': `${genre}:${x.id}`, onclick: (e) => { if (!e.target.closest('.options, input')) aller(genre, x.id); }, oncontextmenu: (e) => { e.preventDefault(); menuGroupe(souris(e), x, genre); } },
    creer('button', { class: 'face', 'aria-label': t('Ouvrir « {nom} »', { nom: x.nom }) }, pochette(x, genre)), options(x.nom, (b) => menuGroupe(b, x, genre)), creer('b', { class: 'intitule' }, x.nom), creer('small', {}, nombreDe(n)));
}
const tuileNeuve = (genre, nom) => creer('div', { class: `tuile neuve ${genre}`, 'data-depot': `neuf:${genre}`, onclick: () => nouveauGroupe(genre) }, creer('button', { class: 'face' }, creer('span', { class: `pochette ${genre}`, html: icone('plus') }), creer('span', { class: 'intitule' }, nom)));
const section = (titre, ...l) => creer('section', {}, creer('header', {}, creer('h2', {}, titre)), ...l), PROJETS_MAX = 12, grille = (l, classe = '') => creer('div', { class: `grille-maison ${classe}` }, ...l), vide = (texte, ...b) => creer('div', { class: 'rien' }, creer('p', {}, texte), ...b);
function hero() {
  const e = donnees.encours; if (!e || e.vide) return null; const p = e.projet && projet(e.projet), x = { nom: p?.nom ?? e.nom, image: p?.image, resume: e.resume };
  return creer('section', { class: 'hero', style: teintes(e.resume), 'aria-label': t('Reprendre') }, creer('div', { class: 'fond-hero', 'aria-hidden': true, html: `<svg viewBox="-120 0 340 100" preserveAspectRatio="none">${e.resume.clips.length ? arrangement(e.resume, 330, 84) : ''}</svg>` }), pochette(x), creer('div', { class: 'texte-hero' }, creer('small', {}, t('Reprendre')), creer('div', { class: 'nom-tags' }, creer('h2', {}, x.nom), p ? pastilles(p) : null), creer('p', {}, details(x, !p ? t('pas encore dans un fichier') : e.modifie ? t('modifié, pas encore enregistré') : jour(recent(p)))),
    creer('div', {}, creer('button', { class: 'principal', id: 'continuer', onclick: continuer }, t('Continuer')), p ? null : creer('button', { class: 'petit', id: 'garder-projet', onclick: () => nouveauProjet(true) }, t('Enregistrer…')))));
}
function vueGroupe(x, genre) {
  const album = genre === 'album', l = contenu(x), total = l.reduce((a, p) => a + (p.resume?.duree ?? 0), 0), ajouter = creer('button', { class: 'petit', id: 'choisir-projets', html: icone('plus'), onclick: () => choisirProjets(x, genre) }); ajouter.append(t('Ajouter des projets'));
  const tete = creer('header', { class: `tete-groupe ${genre}` }, creer('button', { class: 'face', 'aria-label': t('Changer l’image'), 'data-aide': 'Changer l’image', onclick: async () => mettreImage(x, await choisirImage()) }, pochette(x, genre)), creer('div', {}, creer('small', {}, t(album ? 'Album' : 'Dossier')), creer('h1', { class: 'intitule', 'data-aide': 'Double-clic : renommer', ondblclick: (e) => renommer(e.currentTarget, x.nom, async (n) => { x.nom = n; await garder(); }) }, x.nom), creer('p', {}, [nombreDe(l.length), total ? chrono(total) : null].filter(Boolean).join(' · ')), creer('div', {}, donnees.projets.length ? ajouter : null, options(x.nom, (b) => menuGroupe(b, x, genre)))));
  if (!l.length) return [tete, vide(t(album ? 'Glisse des projets sur cet album dans la colonne de gauche. Ils restent aussi dans leur dossier.' : 'Glisse des projets sur ce dossier pour les ranger ici.'))]; if (!album) return [tete, grille(l.map(tuileProjet))];
  return [tete, creer('ol', { class: 'titres', 'aria-label': t('Titres de l’album') }, ...l.map((p, i) => creer('li', { 'data-titre': p.id, tabindex: 0, class: p.absent ? 'absent' : null, onpointerdown: (e) => prendre(e, p), onclick: (e) => { if (!e.target.closest('.options, input')) ouvrirProjet(p); }, oncontextmenu: (e) => { e.preventDefault(); menuProjet(souris(e), p); }, onkeydown: (e) => { const s = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (e.target !== e.currentTarget) return; if (e.key === 'Enter') ouvrirProjet(p); if (s && e.altKey && l[i + s]) { e.preventDefault(); const a = x.projets.indexOf(p.id), b = x.projets.indexOf(l[i + s].id); [x.projets[a], x.projets[b]] = [x.projets[b], x.projets[a]]; garder(); $$('.titres li', boite)[i + s].focus(); } } },
    creer('span', { class: 'numero' }, `${i + 1}`), pochette(p), creer('div', { class: 'nom-tags' }, creer('b', { class: 'intitule' }, p.nom), pastilles(p)), creer('small', {}, p.absent ? t('Fichier introuvable') : p.resume ? t('{n} BPM', { n: Math.round(p.resume.tempo) }) : ''), creer('small', { class: 'temps' }, p.resume?.duree ? chrono(p.resume.duree) : '–'), options(p.nom, (b) => menuProjet(b, p)))))];
}
function dessiner() {
  const ligne = (genre, x, nom, vignette, n, depot) => creer('div', { class: 'ligne-nav', [`data-${genre}`]: x?.id ?? '', 'data-depot': depot, 'aria-current': !cherche && lieu.genre === genre && lieu.id === x?.id, onclick: (e) => { if (!e.target.closest('input')) aller(genre, x?.id); }, oncontextmenu: x ? (e) => { e.preventDefault(); menuGroupe(souris(e), x, genre); } : null }, creer('button', { 'aria-label': nom }, vignette), creer('span', { class: 'intitule' }, nom), n == null ? null : creer('small', {}, `${n}`)), glyphe = (n) => creer('span', { html: icone(n) });
  const tete = (genre, titre, nom) => creer('div', { class: 'tete-nav', 'data-depot': `neuf:${genre}` }, creer('h3', {}, titre), creer('button', { class: 'rond', id: `ajouter-${genre}`, 'aria-label': nom, 'data-aide': nom, html: icone('plus'), onclick: () => nouveauGroupe(genre) }));
  $('#nav-maison').replaceChildren(ligne('accueil', null, t('Accueil'), glyphe('maison'), null, 'racine:'), ligne('tous', null, t('Tous les projets'), glyphe('grille'), donnees.projets.length), tete('dossier', t('Dossiers'), t('Nouveau dossier')), ...parNom(donnees.dossiers).map((d) => ligne('dossier', d, d.nom, d.image ? pochette(d, 'dossier') : glyphe('dossier'), contenu(d).length, `dossier:${d.id}`)), tete('album', t('Albums'), t('Nouvel album')), ...parNom(donnees.albums).map((a) => ligne('album', a, a.nom, pochette(a, 'album'), contenu(a).length, `album:${a.id}`)));
  const c = $('#contenu-maison'), y = c.scrollTop, x = lieu.id && donnees[`${lieu.genre}s`].find((q) => q.id === lieu.id); let l; const titre = (n) => creer('h1', {}, n);
  if (cherche) { const m = simple(cherche).split(/\s+/).filter(Boolean), trouve = (q) => { const s = simple([q.nom, ...(q.tags ? tagsDe(q).map((x) => x.nom) : [])].join(' ')); return m.every((w) => s.includes(w)); }, p = parRecent(donnees.projets).filter(trouve), g = [...donnees.dossiers.filter(trouve).map((d) => tuileGroupe(d, 'dossier')), ...donnees.albums.filter(trouve).map((a) => tuileGroupe(a, 'album'))]; l = [titre(t('Recherche')), g.length ? grille(g, 'groupes') : null, p.length ? grille(p.map(tuileProjet)) : g.length ? null : vide(t('Aucun projet de ce nom.'))]; }
  else if (x) l = vueGroupe(x, lieu.genre);
  else if (lieu.genre === 'tous') l = [titre(t('Tous les projets')), donnees.projets.length ? grille(parRecent(donnees.projets).map(tuileProjet)) : vide(t('Tes projets enregistrés apparaîtront ici.'))];
  else {
    const libres = parRecent(donnees.projets.filter((p) => !p.dossier)); l = [titre(t('Accueil')), hero(), donnees.projets.length || donnees.dossiers.length || donnees.albums.length ? section(t('Projets'), libres.length > PROJETS_MAX ? creer('button', { class: 'voir-tout', onclick: () => aller('tous') }, t('Tout voir')) : null, libres.length ? grille(libres.slice(0, PROJETS_MAX).map(tuileProjet)) : vide(t('Tous tes projets sont rangés dans des dossiers.'))) : section(t('Projets'), vide(t('Tes projets enregistrés apparaîtront ici.'), creer('button', { class: 'principal', onclick: () => nouveauProjet() }, t('Nouveau projet')), creer('button', { class: 'petit', id: 'exemple-maison', onclick: () => entrer(actions.exemple) }, t('Écouter un exemple')))),
      section(t('Dossiers'), grille([...parNom(donnees.dossiers).map((d) => tuileGroupe(d, 'dossier')), tuileNeuve('dossier', t('Nouveau dossier'))], 'groupes')), section(t('Albums'), grille([...parNom(donnees.albums).map((a) => tuileGroupe(a, 'album')), tuileNeuve('album', t('Nouvel album'))], 'groupes'))];
  }
  $('#retour-maison').hidden = !cherche && lieu.genre === 'accueil'; c.replaceChildren(...l.filter(Boolean)); c.scrollTop = y; const sujet = lieu.genre === 'accueil' ? donnees.encours?.resume : x ? contenu(x)[0]?.resume : null; boite.style.cssText = teintes(sujet);
}

/* ---------- installation ---------- */
/** `a` : quitter (arrêter ce qui joue), entrer (l'application revient), exemple. */
export function installerMaison(a) {
  actions = a; $('#nouveau-projet').addEventListener('click', () => nouveauProjet()); $('#importer-projet').addEventListener('click', () => entrer(fichiers.ouvrir)); $('#reglages-maison').addEventListener('click', ouvrirParametres); $('#maj-maison').addEventListener('click', mettreAJour); $('#vers-accueil').addEventListener('click', ouvrir);
  $('#retour-maison').addEventListener('click', revenir); addEventListener('mouseup', (e) => { if (e.button === 3 && visible() && !$('dialog[open]')) { e.preventDefault(); revenir(); } }); // le bouton « précédent » de la souris aussi
  $('#cherche-projets').addEventListener('input', (e) => { cherche = e.target.value.trim(); dessiner(); });
  addEventListener('keydown', (e) => { if (e.altKey && e.key === 'ArrowLeft' && visible() && !$('dialog[open], .menu') && !e.target.closest?.('input')) { e.preventDefault(); return revenir(); } if (e.key !== 'Escape' || e.defaultPrevented || !visible() || $('dialog[open], .menu') || e.target.closest?.('.renommer')) return; if (cherche) { cherche = ''; $('#cherche-projets').value = ''; dessiner(); } else if (donnees.encours) continuer(); });
  // depuis l'Explorateur : un projet entre dans la liste, une image habille ce qu'elle touche
  const vise = (e) => e.target.closest?.('[data-projet], [data-titre], [data-dossier], [data-album]'), quoi = (b) => { const d = b?.dataset ?? {}, id = d.projet ?? d.titre; return id ? projet(id) : d.dossier ? donnees.dossiers.find((x) => x.id === d.dossier) : d.album ? donnees.albums.find((x) => x.id === d.album) : null; };
  for (const n of ['dragenter', 'dragleave', 'dragover', 'drop']) addEventListener(n, async (e) => {
    if (!visible() || $('dialog[open]')) return; e.preventDefault(); e.stopImmediatePropagation(); for (const x of $$('.visee', boite)) x.classList.remove('visee'); const b = vise(e); if (n === 'dragover' && quoi(b)) b.classList.add('visee'); if (n !== 'drop') return;
    const l = [...e.dataTransfer?.files ?? []], cible = quoi(b), image = l.find((f) => f.type.startsWith('image/')); if (image) return void (cible ? mettreImage(cible, await lireImage(image)) : avis(t('Dépose l’image sur un projet, un dossier ou un album.')));
    let nb = 0; for (const f of l) { const p = await pont.accueil.ajouter(f).catch(() => null); if (!p) { avis(t('{nom} n’est pas un projet Nexus Music.', { nom: f.name })); continue; } nb++; donnees = await pont.accueil.lire(); if (lieu.genre === 'dossier') projet(p.id).dossier = lieu.id; if (lieu.genre === 'album') { const a = donnees.albums.find((x) => x.id === lieu.id); if (!a.projets.includes(p.id)) a.projets.push(p.id); } await garder(); } if (nb) dessiner();
  }, true);
}
/** À l'ouverture de Nexus Music : l'accueil d'abord, pendant que le dernier projet se recharge derrière. */
export async function commencer(chargement) { reprise = chargement; if (!pont) return fermer(true); await montrer(); pont.accueil.nettoyer(); }
export function traduireMaison() { traduireMaj(); if (!boite.hidden) dessiner(); }
