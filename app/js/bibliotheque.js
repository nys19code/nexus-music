// Bibliothèque : les sons intégrés et ceux des dossiers de l'ordinateur, rangés par rayon. Écouter, puis ajouter au channel rack.
import { SONS, sonParId } from './sons.js';
import { RAYONS, NOMS_STYLES, rayonDe, debutCommun, lireNom, nommer, stylesDuPack, stylesDuSon } from './classement.js';
import { preferences, garderPreferences } from './preferences.js';
import { etat, echantillons, quand, nouveauCanal, changerSon, valider, vitesse, RACINE, MESURE } from './modele.js';
import { $, $$, creer, icone, menu, avis } from './ui.js';
import { tenir, viserSon, demarquer, preparerRack } from './glisser.js';
import { ouvert, ouvrir, fermer, retablir, etatPanneaux } from './panneaux.js';
import { EN, t, langueActive } from './langue.js';
import { importer, ajouterSon, garderSon, nomAutomatique } from './fichiers.js';

const PAGE = 240, NEXUS = 'nexus', SANS = '-', FL = 'FL', PACKS_FL = ['JERSEY', 'DRILL', 'LOFI', 'BANGHIPHOP'], // les packs montrés du dossier FL tant que rien d'autre n'a été choisi
  biblio = window.pont?.bibliotheque;
let moteur, actions, dossiers = [], fichiers = [], visibles = [], caches = new Set(), rayon = 'Kicks', source = '', style = '', cherche = '', montres = PAGE, remplace = null, ecoute = null, demande = 0, lu = false, ouvertePour = false;
const memoire = new Map(); // derniers sons écoutés : { octets, tampon }

/* ---------- contenu ---------- */
const integres = () => caches.has(NEXUS) ? [] : RAYONS.flatMap((r) => SONS.filter((s) => r.elements.includes(s.element)).map((s) => ({ cle: s.id, integre: s, nom: t(s.nom), rayon: r.nom, couleur: s.couleur, source: NEXUS, pack: 'Nexus', styles: [] })));
function ranger(liste) {
  dossiers = liste; fichiers = []; const couleur = Object.fromEntries(RAYONS.map((r) => [r.nom, r.couleur]));
  for (const d of liste) {
    const packs = d.pack ? [[d.nom, d.fichiers]] : Map.groupBy(d.fichiers, (f) => (f.includes('/') ? f.slice(0, f.indexOf('/')) : d.nom)); // un drum pack importé garde son nom, quels que soient ses sous-dossiers
    for (const [pack, l] of packs) { const bruts = l.map((f) => f.slice(f.lastIndexOf('/') + 1).replace(/\.[^.]+$/, '')), debut = debutCommun(bruts), stylesPack = stylesDuPack(pack, l, d.nom); l.forEach((rel, i) => { const r = rayonDe(rel); fichiers.push({ cle: `${d.dossier}|${rel}`, dossier: d.dossier, rel, ...lireNom(bruts[i], debut), rayon: r, couleur: couleur[r], source: `${d.dossier}|${pack}`, pack, stylesPack }); }); }
  }
  nommer(fichiers, SONS.flatMap((s) => [s.nom, EN[s.nom] ?? s.nom])); classerStyles();
  const ordre = new Intl.Collator(langueActive(), { numeric: true, sensitivity: 'base' }); fichiers.sort((a, b) => ordre.compare(a.nom, b.nom)); trier();
}
/** Sépare les packs montrés de ceux que l'on ne veut pas voir. Les fichiers ne sont pas touchés. */
function trier() {
  caches = new Set(preferences.packsCaches ?? dossiers.filter((d) => d.nom === FL).flatMap((d) => { const l = fichiers.filter((f) => f.dossier === d.dossier); return l.some((f) => PACKS_FL.includes(f.pack)) ? [NEXUS, ...l.filter((f) => !PACKS_FL.includes(f.pack)).map((f) => f.source)] : []; }));
  visibles = fichiers.filter((f) => !caches.has(f.source));
}
const styleChoisi = (cle) => { const s = preferences.styles[cle]; return s === SANS ? [] : NOMS_STYLES.includes(s) ? [s] : null; };
function classerStyles() { for (const f of fichiers) { f.styles = [...new Set([...(styleChoisi(f.source) ?? f.stylesPack), ...stylesDuSon(f.rel.slice(f.rel.indexOf('/') + 1))])]; f.mots = f.styles.flatMap((x) => [x, x.replace(/[-\s]/g, ''), x.replace('-', ' '), t(x)]).join(' '); } }
const simple = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function trouves() { const m = simple(cherche).split(/\s+/).filter(Boolean); return [...integres(), ...visibles].filter((s) => (!source || s.source === source) && (!style || (style === SANS ? !s.styles.length : s.styles.includes(style))) && (!m.length || (s.texte = simple(`${s.nom} ${s.pack} ${t(s.rayon)} ${s.mots ?? ''} ${s.bpm ?? ''} ${s.ton ?? ''}`), m.every((x) => s.texte.includes(x))))); }

/* ---------- écoute ---------- */
async function charger(s) {
  let m = memoire.get(s.cle); if (m) return m;
  const octets = new Uint8Array(await biblio.son(s.dossier, s.rel)); m = { octets, tampon: await moteur.ctx.decodeAudioData(octets.slice().buffer) };
  memoire.set(s.cle, m); if (memoire.size > 24) memoire.delete(memoire.keys().next().value); return m;
}
function arreter() { demande++; moteur.toutCouper((v) => v.canal === 'libre'); if (ecoute) { clearTimeout(ecoute.fin); ecoute = null; marquer(); } }
const marquer = () => { for (const e of $$('.son[data-son]')) { const joue = e.dataset.son === ecoute?.cle; if (e.classList.toggle('joue', joue) || e.dataset.joue) { e.dataset.joue = joue ? 1 : ''; $('.ic', e).outerHTML = icone(joue ? 'stop' : 'lecture', 'plein'); } } };
export async function ecouter(s, relancer = false) {
  const meme = ecoute?.cle === s.cle; arreter(); if (meme && !relancer) return; const moi = demande, libre = { id: 'libre', libre: true, son: s.cle }; let duree;
  moteur.reveiller();
  if (s.integre) {
    const suite = s.integre.famille === 'Batterie' ? [[0, 0, .5]] : ['Basses', 'Basses synthé'].includes(s.integre.famille) ? [[0, 0, .3], [0, .34, .3], [3, .68, .5]] : [[0, 0, .3], [4, .17, .3], [7, .34, .3], [12, .51, .7]], x = moteur.ctx.currentTime + .01;
    for (const [k, d, l] of suite) moteur.note(libre, RACINE + k, .8, x + d, l); duree = suite.at(-1)[1] + suite.at(-1)[2];
  } else {
    let m; try { m = await charger(s); } catch (e) { console.info(e); if (moi === demande) avis(t('Son illisible : {nom}', { nom: s.nom })); return; }
    if (moi !== demande) return; echantillons.set('ecoute', { nom: s.nom, tampon: m.tampon }); moteur.note({ ...libre, son: 'ecoute' }, RACINE, .8, moteur.ctx.currentTime + .01, m.tampon.duration); duree = m.tampon.duration;
  }
  ecoute = { cle: s.cle, fin: setTimeout(() => { ecoute = null; marquer(); }, duree * 1000 + 60) }; marquer();
}

/* ---------- ajout ---------- */
/** Met un son dans le channel rack : à la place de celui d'un canal, dont les notes et les réglages restent, ou en plus. */
export async function placer(s, canal = null, dire = true) {
  const avant = canal?.nom;
  try {
    if (!s.integre) { const { octets } = await charger(s); await ajouterSon(octets, s.nom, { remplacer: canal, couleur: s.couleur }); }
    else if (canal) { if (nomAutomatique(canal)) { canal.nom = t(s.integre.nom); canal.couleur = s.integre.couleur; } changerSon(canal, s.integre.id); valider('canaux', 'canal'); }
    else { const c = nouveauCanal(s.integre.id); etat.projet.canaux.push(c); etat.canal = c.id; valider('canaux', 'canal'); }
  } catch (e) { console.info(e); avis(t('Son illisible : {nom}', { nom: s.nom })); return false; }
  if (dire) avis(canal ? t('« {avant} » remplacé par « {nom} »', { avant, nom: s.nom }) : t('« {nom} » ajouté au channel rack', { nom: s.nom })); return true;
}
async function ajouter(s, bouton) {
  const canal = remplace; if (!(await placer(s, canal))) return;
  if (canal) { arreter(); remplace = null; if (ouvertePour) fermer('biblio'); else dessinerBibliotheque(); ouvrir('rack'); return; }
  bouton.innerHTML = icone('coche'); setTimeout(() => { bouton.innerHTML = icone('plus'); }, 1200);
}

/* ---------- glisser un son vers le channel rack ou la playlist ---------- */
const sonDe = (cle) => [...integres(), ...visibles].find((x) => x.cle === cle);
/** Un son intégré, tel que la liste le décrit. */
export const enSon = (s) => ({ cle: s.id, integre: s, nom: t(s.nom), couleur: s.couleur });
/** Dans le channel rack il remplace une ligne ou s'ajoute ; un fichier audio se pose aussi directement sur une piste. */
export function glisserSon(e, s, panneau) {
  if (e.button || e.target.closest('.ajouter')) return; let avant, cible = null; const sons = s.integre ? null : { noms: [s.nom], couleur: s.couleur, duree: MESURE };
  tenir(e, {
    nom: s.nom, couleur: s.couleur, commencer: () => { avant = etatPanneaux().ouverts; arreter(); preparerRack(panneau); if (sons) charger(s).then((m) => { sons.duree = m.tampon.duration * vitesse(); }, () => {}); },
    viser: (x, y) => { cible = viserSon(x, y, sons); return cible?.texte ?? ''; }, annuler: () => { demarquer(); retablir(avant); },
    finir: () => { demarquer(); if (!cible) return retablir(avant); if (cible.genre === 'piste') { retablir(avant); return poserSurPiste(s, cible); } placer(s, cible.canal ?? null); },
  });
}
async function poserSurPiste(s, cible) { try { const { octets } = await charger(s); actions.poserAudio([{ cle: await garderSon(octets, s.nom), nom: s.nom, couleur: s.couleur }], cible); } catch (e) { console.info(e); avis(t('Son illisible : {nom}', { nom: s.nom })); } }

/* ---------- drum packs ---------- */
const REFUS = { format: 'Choisis un dossier ou un fichier .zip.', vide: 'Aucun fichier audio dans ce pack.', protege: 'Ce fichier .zip est protégé par un mot de passe.', illisible: 'Ce pack n’a pas pu être lu.' };
/** Range un pack qui vient d'être importé et montre ses sons. */
function recevoirPack(r) {
  if (!r) return; if (r.erreur) return void avis(t(REFUS[r.erreur] ?? REFUS.illisible)); lu = true; ranger(r.liste); const d = dossiers.find((x) => x.dossier === r.pack); source = `${r.pack}|${d.nom}`; if (caches.delete(source) && preferences.packsCaches) { preferences.packsCaches = [...caches]; garderPreferences(); trier(); }
  rayon = style = ''; cherche = $('#cherche-sons').value = ''; montres = PAGE; ouvrir('biblio'); dessinerBibliotheque(); avis(t('« {nom} » ajouté : {n} sons', { nom: d.nom, n: d.fichiers.length }));
}
export async function importerPack(zip) { try { recevoirPack(await biblio?.importerPack({ titre: t('Importer un drum pack'), genre: t('Fichier .zip'), zip })); } catch (e) { console.error(e); avis(t(REFUS.illisible)); } }
export async function deposerPacks(liste) { for (const f of liste) try { recevoirPack(await biblio?.packDepose(f)); } catch (e) { console.error(e); avis(t(REFUS.illisible)); } }

/* ---------- affichage ---------- */
function ligne(s) {
  const infos = [s.pack, s.bpm && `${s.bpm} BPM`, s.ton].filter(Boolean).join(' · '), aide = remplace ? 'Prendre ce son' : 'Ajouter au channel rack';
  const plus = creer('button', { class: 'rond ajouter', 'aria-label': t(remplace ? 'Choisir {nom}' : 'Ajouter {nom}', { nom: s.nom }), 'data-aide': aide, html: icone(remplace ? 'coche' : 'plus'), onclick: () => ajouter(s, plus) });
  return creer('div', { class: `son${remplace && remplace.son === s.cle ? ' choisi' : ''}`, 'data-son': s.cle, style: `--c:${s.couleur}` }, creer('button', { class: 'ecouter', 'aria-label': t('Écouter {nom}', { nom: s.nom }), onclick: () => ecouter(s), html: icone('lecture', 'plein') }, creer('span', {}, s.nom), creer('small', {}, infos)), plus);
}
export function dessinerBibliotheque() {
  if (!ouvert('biblio')) return;
  let l = trouves(); if (rayon && !cherche && !l.some((s) => s.rayon === rayon)) rayon = ''; const vus = rayon ? l.filter((s) => s.rayon === rayon) : l, bouton = (nom, titre, nb) => creer('button', { role: 'tab', 'aria-selected': rayon === nom, 'data-rayon': nom, disabled: !nb && rayon !== nom, onclick: () => { rayon = nom; montres = PAGE; dessinerBibliotheque(); $('#sons').scrollTop = 0; $(`#rayons [data-rayon="${nom}"]`)?.focus({ preventScroll: true }); } }, creer('span', {}, titre), creer('small', {}, String(nb)));
  const nb = Map.groupBy(l, (s) => s.rayon); $('#rayons').replaceChildren(bouton('', t('Tout'), l.length), ...RAYONS.filter((r) => nb.has(r.nom) || r.nom === rayon).map((r) => bouton(r.nom, t(r.nom), nb.get(r.nom)?.length ?? 0)));
  const genre = $('#genre-sons'); genre.replaceChildren(creer('option', { value: '' }, t('{nom} ({n})', { nom: t('Tout'), n: l.length })), ...RAYONS.filter((r) => nb.has(r.nom) || r.nom === rayon).map((r) => creer('option', { value: r.nom }, t('{nom} ({n})', { nom: t(r.nom), n: nb.get(r.nom)?.length ?? 0 })))); genre.value = rayon;
  const fin = vus.length > montres ? [creer('button', { class: 'petit suite-sons', onclick: () => { montres += PAGE; dessinerBibliotheque(); } }, t('Afficher la suite ({n})', { n: vus.length - montres }))] : !vus.length ? [creer('p', { class: 'vide' }, t('Aucun son trouvé'))] : [];
  if (lu && !dossiers.length && !cherche) fin.push(creer('button', { class: 'petit suite-sons', onclick: ajouterDossier }, t('Ajouter un dossier de sons…')));
  $('#sons').replaceChildren(...vus.slice(0, montres).map(ligne), ...fin); marquer();
  const choix = $('#source-sons'), groupes = dossiers.map((d) => { const packs = [...new Set(visibles.filter((f) => f.dossier === d.dossier).map((f) => f.pack))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })); return creer('optgroup', { label: d.absent ? t('{nom} (débranché)', { nom: d.nom }) : d.nom }, ...packs.map((p) => creer('option', { value: `${d.dossier}|${p}` }, p))); });
  choix.replaceChildren(creer('option', { value: '' }, t('Tous les sons')), caches.has(NEXUS) ? '' : creer('option', { value: NEXUS }, t('Sons Nexus')), ...groupes.filter((g) => g.children.length || g.label !== FL)); choix.value = source; if (choix.selectedIndex < 0) { source = ''; return dessinerBibliotheque(); }
  dessinerStyles();
  $('#titre-biblio').textContent = remplace ? t('Changer le son de « {nom} »', { nom: remplace.nom }) : t('Bibliothèque');
}
/** Un bouton par style présent : ceux des packs seulement, pour ne pas en montrer un par son isolé. */
function dessinerStyles() {
  const packs = Map.groupBy(visibles, (f) => f.source), presents = new Set([...packs].flatMap(([cle, l]) => styleChoisi(cle) ?? l[0].stylesPack)), noms = NOMS_STYLES.filter((n) => presents.has(n)), barre = $('#styles'); barre.hidden = !fichiers.length;
  const sans = noms.length && [...integres(), ...visibles].some((s) => !s.styles.length);
  if (style && !(style === SANS ? sans : presents.has(style))) { style = ''; return dessinerBibliotheque(); }
  const puce = (nom, titre) => creer('button', { class: 'petit', 'data-style': nom, 'aria-pressed': style === nom, onclick: () => { style = style === nom ? '' : nom; montres = PAGE; dessinerBibliotheque(); $('#sons').scrollTop = 0; $(`#styles [data-style="${nom}"]`)?.focus({ preventScroll: true }); } }, titre);
  barre.replaceChildren(puce('', t('Tous les styles')), ...noms.map((n) => puce(n, t(n))), ...(sans ? [puce(SANS, t('Sans style'))] : []), creer('button', { class: 'rond', id: 'choisir-packs', 'aria-label': t('Choisir les packs…'), 'data-aide': 'Choisir les packs…', html: icone('reglages'), onclick: ouvrirPacks }));
}
/** Quels packs montrer, et de quel style ils sont. */
function ouvrirPacks() {
  if ($('.packs[open]')) return; $('.packs')?.remove(); const montrer = (cle, oui) => { const c = new Set(caches); oui ? c.delete(cle) : c.add(cle); preferences.packsCaches = [...c]; garderPreferences(); trier(); dessinerBibliotheque(); };
  const ligne = (cle, nom, n, suite) => [creer('label', {}, creer('input', { type: 'checkbox', checked: !caches.has(cle), 'data-montrer': nom, onchange: (e) => montrer(cle, e.target.checked) }), creer('span', {}, nom), creer('small', {}, String(n))), suite];
  const packs = [...Map.groupBy(fichiers, (f) => f.source)].sort(([, a], [, b]) => a[0].pack.localeCompare(b[0].pack, undefined, { numeric: true })).flatMap(([cle, l]) => {
    const s = creer('select', { 'data-pack': l[0].pack, 'aria-label': t('Style de {nom}', { nom: l[0].pack }), onchange: () => { if (s.value) preferences.styles[cle] = s.value; else delete preferences.styles[cle]; garderPreferences(); classerStyles(); dessinerBibliotheque(); } }, creer('option', { value: '' }, t('Automatique ({nom})', { nom: l[0].stylesPack.map((x) => t(x)).join(', ') || t('Sans style') })), creer('option', { value: SANS }, t('Sans style')), ...NOMS_STYLES.map((n) => creer('option', { value: n }, t(n)))); s.value = preferences.styles[cle] ?? ''; if (s.selectedIndex < 0) s.value = '';
    return ligne(cle, l[0].pack, l.length, s);
  });
  const d = creer('dialog', { class: 'parametres packs', 'aria-labelledby': 'titre-packs' }, creer('header', {}, creer('h2', { id: 'titre-packs' }, t('Packs de la bibliothèque')), creer('button', { class: 'rond', 'aria-label': t('Fermer'), html: icone('fermer'), onclick: () => d.close() })), creer('p', {}, t('Coche les packs à montrer : rien n’est effacé de ton ordinateur. Le style est deviné d’après les noms, corrige-le s’il est faux.')), creer('div', { class: 'reglages liste-packs' }, ...ligne(NEXUS, t('Sons Nexus'), SONS.length, creer('span')), ...packs));
  d.addEventListener('close', () => { d.remove(); $('#choisir-packs')?.focus(); }); d.addEventListener('pointerdown', (e) => { if (e.target === d) d.close(); }); document.body.append(d); d.showModal();
}
async function relire(liste) { try { const l = await liste; if (l) { ranger(l); lu = true; dessinerBibliotheque(); } } catch (e) { console.error(e); } }
const ajouterDossier = () => { source = ''; return relire(biblio?.ajouter({ titre: t('Ajouter un dossier de sons…') })); };

/** Ouvre la bibliothèque ; avec un canal, pour changer son son. */
export function choisirSon(canal = null) {
  remplace = canal; const s = canal && sonParId(canal.son); if (s) { rayon = RAYONS.find((r) => r.elements.includes(s.element)).nom; source = style = ''; cherche = $('#cherche-sons').value = ''; montres = PAGE; }
  ouvertePour = !!canal && !ouvert('biblio'); ouvrir('biblio'); dessinerBibliotheque(); if (s) $('#sons .choisi')?.scrollIntoView({ block: 'nearest' });
}
export function ouvrirBibliotheque() { dessinerBibliotheque(); relire(biblio?.lire()); } // relit les dossiers à chaque ouverture
export function quitterBibliotheque() { remplace = null; arreter(); }

export function installerBibliotheque(m, a) {
  moteur = m; actions = a; quand('langue', () => { classerStyles(); dessinerBibliotheque(); }); quand('canaux projet', () => { if (remplace && !etat.projet.canaux.includes(remplace)) { remplace = null; dessinerBibliotheque(); } });
  const champ = $('#cherche-sons'); champ.addEventListener('input', () => { if (champ.value && !cherche) rayon = ''; cherche = champ.value; montres = PAGE; dessinerBibliotheque(); $('#sons').scrollTop = 0; });
  champ.addEventListener('keydown', (e) => { if (e.key === 'Escape') { champ.value = ''; champ.dispatchEvent(new Event('input')); champ.blur(); } if (e.key === 'ArrowDown') { e.preventDefault(); $('#sons .ecouter')?.focus(); } });
  $('#source-sons').addEventListener('change', (e) => { source = e.target.value; if (source && source !== NEXUS) rayon = ''; montres = PAGE; dessinerBibliotheque(); e.target.blur(); });
  const importerFichiers = () => { const i = $('#fichiers-audio'), canal = remplace; i.multiple = !canal; i.value = ''; i.onchange = async () => { if (await importer([...i.files], canal)) ouvrir('rack'); }; i.click(); };
  $('#importer-son').addEventListener('click', (e) => menu(e.currentTarget, [{ nom: t('Un drum pack (dossier)…'), faire: () => importerPack(false) }, { nom: t('Un drum pack (.zip)…'), faire: () => importerPack(true) }, '-', { nom: t('Un fichier audio…'), faire: importerFichiers }]));
  $('#dossiers-sons').addEventListener('click', (e) => menu(e.currentTarget, [{ nom: t('Choisir les packs…'), faire: ouvrirPacks }, { nom: t('Ajouter un dossier de sons…'), faire: ajouterDossier }, dossiers.length ? '-' : null, ...dossiers.map((d) => ({ nom: t('Retirer « {nom} » de la liste', { nom: d.nom }), faire: () => relire(biblio.retirer(d.dossier)) }))]));
  $('#genre-sons').addEventListener('change', (e) => { rayon = e.target.value; montres = PAGE; dessinerBibliotheque(); $('#sons').scrollTop = 0; e.target.blur(); });
  $('#sons').addEventListener('pointerdown', (e) => { const l = e.target.closest('.son'); if (l) glisserSon(e, sonDe(l.dataset.son), 'biblio'); });
  $('#sons').addEventListener('keydown', (e) => { // flèches : passer d'un son à l'autre en les écoutant
    const pas = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!pas || !e.target.closest('.son')) return; e.preventDefault(); e.stopPropagation();
    const l = $$('#sons .ecouter'), colonnes = Math.max(1, getComputedStyle($('#sons')).gridTemplateColumns.split(' ').length), i = l.indexOf($('.ecouter', e.target.closest('.son'))) + pas * (/Down|Up/.test(e.key) ? colonnes : 1), b = l[i]; if (!b) return;
    b.focus(); const cle = b.parentElement.dataset.son, s = sonDe(cle); ecouter(s, true);
  });
}
