// Range un fichier audio dans un rayon d'après son nom et ses dossiers, et nettoie son nom.
export const RAYONS = [ // nom, couleur, éléments intégrés qui y vont
  ['Kicks', '#FF7A6B', ['Kick']], ['Snares', '#F5CF4E', ['Snare']], ['Claps et snaps', '#FFA24B', ['Clap']], ['Hi-hats fermés', '#4CC3F0', ['Hi-hat fermé']], ['Hi-hats ouverts', '#4CC3F0', ['Hi-hat ouvert']],
  ['Cymbales', '#6C9BFF', ['Crash', 'Ride']], ['Percussions', '#C9B79C', ['Rimshot', 'Tom', 'Conga', 'Shaker', 'Cowbell']], ['808 et basses', '#A688FF', ['808', 'Basse ronde', 'Basse synthé']],
  ['Claviers et cloches', '#45D1A8', ['Piano', 'Piano électrique', 'Orgue', 'Cloches']], ['Instruments', '#FFA24B', ['Guitare', 'Violons']], ['Synthés', '#F083D2', ['Lead', 'Pluck', 'Nappe']],
  ['Voix', '#F083D2', []], ['Boucles', '#8BD769', []], ['Effets', '#6C9BFF', []], ['Autres', '#C9B79C', []],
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
