// Range un fichier audio dans un rayon d'après son nom et ses dossiers, et nettoie son nom.
export const RAYONS = [ // nom, couleur, éléments intégrés qui y vont
  ['Kicks', '#D9736A', ['Kick']], ['Snares', '#CBAE58', ['Snare']], ['Claps et snaps', '#D9935A', ['Clap']], ['Hi-hats fermés', '#559FC2', ['Hi-hat fermé']], ['Hi-hats ouverts', '#559FC2', ['Hi-hat ouvert']],
  ['Cymbales', '#6A8FDB', ['Crash', 'Ride']], ['Percussions', '#A79C8B', ['Rimshot', 'Tom', 'Conga', 'Shaker', 'Cowbell']], ['808 et basses', '#9480D2', ['808', 'Basse', 'Basse ronde', 'Basse synthé']],
  ['Claviers et cloches', '#55AB98', ['Piano', 'Piano électrique', 'Clavecin', 'Orgue', 'Cloches']], ['Instruments', '#D9935A', ['Guitare', 'Violons', 'Harpe', 'Cuivres', 'Bois']], ['Synthés', '#C27DAF', ['Lead', 'Pluck', 'Nappe', 'Clavier synthé', 'Effet synthé']],
  ['Voix', '#C27DAF', ['Chœur']], ['Boucles', '#7FB077', []], ['Effets', '#6A8FDB', []], ['Autres', '#A79C8B', []],
].map(([nom, couleur, elements]) => ({ nom, couleur, elements }));

const VOIX = /\b(vox|voices?|vocals?|voix|acapellas?|ad ?libs?|chants?|sung|phrases?|choir|pre ?drop)\b/, BOUCLE = /\b(loops?|melod(y|ies|ie)|breaks?|breakdown|fills?|stems?|patterns?|boucles?)\b|\b\d{2,3} ?(bpm|pbm)\b/, EFFET = /\bs?fx\b/;
const REGLES = [ // dans cet ordre : « Open Hihat » avant « Hihat », « Bass Kick » avant « Bass »
  ['Hi-hats ouverts', /\b(open ?(hi ?)?hats?|hi ?hats? open|nice open|gt open|ohh?)\b/], ['Hi-hats fermés', /\b(hi ?hats?|hats?|tambhat|hh|chh)\b/], ['Cymbales', /\b(crash(es)?|rides?|cymbals?|splash|china|cymbales?)\b/],
  ['Claps et snaps', /\b(claps?|clapp|snaps?)\b/], ['Snares', /\b(snares?|snr)\b/], ['Kicks', /\b(kicks?|kck|bass ?drums?)\b/],
  ['Percussions', /\b(percs?|percussions?|percussive|rims?|rimshots?|toms?|shakers?|tamb|tambourines?|cowbells?|congas?|bongos?|stomps?|triangles?|claves?|woodblocks?|maracas?|drumline)\b/], ['808 et basses', /\b(808s?|bass(es)?|basse|subs?)\b/],
  ['Effets', /\b(noises?|risers?|sweeps?|impacts?|scratch|sirens?|gun|guns|gunshot|explosion|whip|backspins?|lasers?|vinyl|crackle|foley|ambiences?|transitions?|uplifters?|downlifters?|effets?)\b/],
  ['Claviers et cloches', /\b(keys?|pianos?|rhodes|organs?|bells?|glock|glockenspiel|vibraphone|mallets?|kalimba|harpsichord|celesta|marimba|wurlitzer|clavinet)\b/],
  ['Instruments', /\b(guitars?|banjo|lute|koto|strings?|violins?|cello|harp|sitar|flutes?|piccolo|horns?|brass|trumpet|sax|instr|instruments?)\b/], ['Synthés', /\b(synths?|leads?|pads?|plucks?|stabs?|arps?|chords?|shots?)\b/],
];
const PREFIXES = { BASS: '808 et basses', BELL: 'Claviers et cloches', KEYS: 'Claviers et cloches', INSTR: 'Instruments', LEAD: 'Synthés', PAD: 'Synthés', PLUCK: 'Synthés', SYNTH: 'Synthés' };
const mots = (s) => s.toLowerCase().replace(/[^a-z0-9àâçéèêëîïôöûüù]+/g, ' ').trim(), selon = (s) => REGLES.find(([, r]) => r.test(s))?.[0];

/** `rel` : chemin dans le dossier, séparé par des « / ». */
export function rayonDe(rel) {
  const parts = rel.replace(/\.[^./]+$/, '').split('/'), brut = parts.pop(), nom = mots(brut.replace(/\([^)]*\)/g, ' ')) || mots(brut), dossiers = parts.map(mots).reverse(), chemin = [nom, ...dossiers];
  if (chemin.some((s) => VOIX.test(s))) return 'Voix'; if (chemin.some((s) => BOUCLE.test(s))) return 'Boucles'; if (EFFET.test(nom)) return 'Effets';
  const tete = brut.match(/(?:^| - )(BASS|BELL|KEYS|INSTR|LEAD|PAD|PLUCK|SYNTH) /)?.[1]; if (tete) return PREFIXES[tete];
  for (const s of chemin) { const r = selon(s) ?? (EFFET.test(s) ? 'Effets' : null); if (r === 'Hi-hats fermés' && !/\b(closed|ferm)/.test(nom) && dossiers.some((d) => selon(d) === 'Hi-hats ouverts')) return 'Hi-hats ouverts'; if (r) return r; }
  return 'Autres';
}

const SEPARE = /^[\s\-–_.]+/;
const morceaux = (s) => s.match(/[^\s\-–_]+[\s\-–_]*/g) ?? [];
/** Combien de mots sont communs au début de tous les noms d'un pack (« Cymatics - », « PG LOP ») : inutiles à l'écran. S'arrête avant un mot qui dit ce qu'est le son. */
export function debutCommun(noms) {
  if (noms.length < 3) return 0; const liste = (n) => morceaux(n).map(mots); let commun = liste(noms[0]);
  for (const n of noms) { const m = liste(n); let i = 0; while (i < commun.length && i < m.length - 1 && commun[i] === m[i]) i++; commun = commun.slice(0, i); if (!i) return 0; }
  const arret = commun.findIndex((s) => !s || /^\d/.test(s) || selon(s) || VOIX.test(s) || BOUCLE.test(s) || EFFET.test(s)); return arret < 0 ? commun.length : arret;
}
/** « Dreamscape - 80 BPM D# Min » → { nom: 'Dreamscape', bpm: 80, ton: 'D# min' } */
export function lireNom(brut, debut = 0) {
  let s = (debut ? morceaux(brut).slice(debut).join('') : brut).replace(SEPARE, '').replace(/(\w)_(s|t|re|ll|d|m|ve)\b/g, '$1’$2').replaceAll('_', ' '), bpm = null, ton = null;
  s = s.replace(/[\s-]*\b(\d{2,3}) ?(?:bpm|pbm)\b/i, (_, v) => { bpm = +v; return ' '; });
  s = s.replace(/[\s-]*\b([A-G]) ?([#b]?) ?(maj|min)(?:or)?\b/i, (_, n, a, m) => { ton = `${n.toUpperCase()}${a} ${m.toLowerCase()}`; return ' '; });
  if (!ton) s = s.replace(/\s+-\s+([A-G][#b]?)\s*$|\s*\(([A-G][#b]?)\)/, (_, a, b) => { ton = a ?? b; return ' '; });
  s = s.replace(/^[!\s]+/, '').replace(/\s+/g, ' ').replace(/[\s\-–]+$/, '').trim(); return { nom: s || brut, bpm, ton };
}

/* ---------- styles ---------- */
const STYLES = [ // d'après le nom d'un pack, de ses dossiers ou du son
  ['Jersey', /\b(jersey|bmore|baltimore)\b/], ['Drill', /\bdrill\b/], ['Boom bap', /\bboom ?bap\b/], ['Hip-hop', /hip ?hop\b/], ['Trap', /\btrap\b/], ['Plugg', /\b(plugg\w*|pierre)\b/], ['Rage', /\b(rage|yeat)\b/], ['Phonk', /\bphonk\b/], ['Lo-fi', /\blo ?fi\b/],
  ['R&B', /\b(rnb|r b)\b/], ['Afro', /\b(afro\w*|amapiano)\b/], ['Reggaeton', /\b(reggaeton|dembow)\b/], ['House', /\bhouse\b/], ['Techno', /\btechno\b/], ['Électro', /\b(edm|electro|dubstep|trance|future bass)\b/], ['Pop', /^pop\b|\bpop (kit|pack|drums?|vocals?)\b/],
];
export const NOMS_STYLES = STYLES.map(([n]) => n);
// Un pack qui ne dit pas son style mais cite souvent ces artistes est un pack de trap.
const TRAP = /\b(spinz|zay|zaytoven|southside|808 mafia|wheezy|wondagurl|tay keith|metro boomin|shawty redd|yung chop|carti|eestbound|yeat)\b/;
const decolle = (s) => mots(s.replace(/([a-zà-ÿ])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')), stylesDans = (s) => STYLES.filter(([, r]) => r.test(s)).map(([n]) => n);
const sansExtension = (rel) => rel.replace(/\.[^./]+$/, '');

/** Style d'un pack : son nom, puis celui du dossier choisi, puis ce que disent ses fichiers. */
export function stylesDuPack(pack, rels, dossier = '') {
  for (const nom of [pack, dossier]) { const l = stylesDans(decolle(nom)); if (l.length) return l; }
  const textes = rels.map((r) => decolle(sansExtension(r))), assez = (n, part) => n / textes.length >= .5 || (n > 1 && n / textes.length >= part), nets = STYLES.filter(([, r]) => assez(textes.filter((x) => r.test(x)).length, .3)).map(([n]) => n);
  return nets.length ? nets : assez(textes.filter((x) => TRAP.test(x)).length, .05) ? ['Trap'] : [];
}
/** Styles que le son annonce lui-même : « Drill Snare » d'un pack Jersey est aussi de la drill. `rel` est le chemin dans le pack. */
export const stylesDuSon = (rel) => stylesDans(decolle(sansExtension(rel)));

/* ---------- noms uniques ---------- */
const SINGULIERS = { Kicks: 'Kick', Snares: 'Snare', 'Claps et snaps': 'Clap', 'Hi-hats fermés': 'Hihat', 'Hi-hats ouverts': 'Open Hihat', Cymbales: 'Crash', Percussions: 'Perc', '808 et basses': '808', 'Claviers et cloches': 'Keys', Instruments: 'Instrument', Synthés: 'Synth', Voix: 'Vox', Boucles: 'Loop', Effets: 'FX', Autres: 'Son' };
/** Deux noms de même clé se confondent à la lecture : « Kick no. 2 », « Kick-2 » et « kick 02 ». */
export const cleNom = (s) => mots(s).replace(/\bno (?=\d)/g, '').replace(/\b0+(?=\d)/g, '').replace(/\bopen ?(hi ?)?hats?\b/g, 'openhat').replace(/\b(hi ?)?hats?\b/g, 'hat').replace(/\bpercussions?\b/g, 'perc');
/** « Kick no. 02 » → ['Kick', 2]. 808, 909… sont des noms de machines, pas des numéros. */
function numero(nom) {
  const m = nom.match(/^(.*?\S)\s*(?:\bno\.?\s*(\d{1,3})|\((\d{1,3})\)|(?<=\s)(\d{1,3}))$/i) ?? nom.match(/^([^\s-]+)-(\d{1,3})$/) ?? nom.match(/^([a-z]{1,2})(\d{1,3})$/i), n = m && +(m[2] ?? m[3] ?? m[4]);
  return m && ![505, 606, 707, 808, 909].includes(n) ? [m[1].replace(/[\s-]+$/, ''), n] : [nom, null];
}
/** « KIDBoomBapKit » → « KID » : ce qui distingue le pack, sans les mots que tous les packs portent. */
function etiquette(pack) {
  const s = pack.replace(/([a-zà-ÿ])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').replace(/\([^)]*\)|\b(drums?|samples?|sounds?|kits?|packs?|vol\.?|boom ?bap)\b/gi, ' ').replace(/[_\s]+/g, ' ').trim() || pack;
  return s.replace(/\b[A-ZÀ-Þ]{4,}\b/g, (m) => m[0] + m.slice(1).toLowerCase());
}
/** Donne à chaque son un nom qu'aucun autre ne porte. Les fichiers gardent le leur. `reserves` : noms déjà pris par les sons intégrés. */
export function nommer(sons, reserves = []) {
  const groupes = new Map(), pris = new Set(reserves.map(cleNom)), bases = new Set(reserves.map((n) => cleNom(numero(n)[0])));
  for (const s of sons) { let [base, n] = numero(s.nom); if (n != null && base.length < 3) base = SINGULIERS[s.rayon]; const cle = cleNom(base); if (!groupes.has(cle)) groupes.set(cle, []); groupes.get(cle).push({ s, base, n }); }
  for (const [cle, l] of groupes) {
    const packs = new Map(l.map((x) => [x.s.source, x.s])), marquer = packs.size > 1 || bases.has(cle), styles = [...packs.values()].map((s) => s.stylesPack[0]);
    for (const { s, base, n } of l) {
      const style = s.stylesPack[0], marque = style && styles.filter((x) => x === style).length === 1 ? style : etiquette(s.pack), bout = marquer && !` ${cle} `.includes(` ${cleNom(marque)} `) ? (base.includes(' - ') ? ` (${marque})` : ` ${marque}`) : '';
      s.nom = `${base}${bout}${n == null ? '' : ` ${n}`}`;
    }
  }
  for (const s of sons) { // ce qui se ressemble encore : le sous-dossier, puis le pack, puis un numéro
    const parent = s.rel.split('/').at(-2) ?? '', essais = [s.nom, ...(parent ? [`${s.nom} (${parent})`] : []), `${s.nom} (${etiquette(s.pack)})`]; let nom = essais.find((x) => !pris.has(cleNom(x)));
    for (let i = 2; !nom; i++) if (!pris.has(cleNom(`${s.nom} (${i})`))) nom = `${s.nom} (${i})`;
    s.nom = nom; pris.add(cleNom(nom));
  }
}
