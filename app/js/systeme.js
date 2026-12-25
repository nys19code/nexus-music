// Ce qui change d'un ordinateur à l'autre. Sur Mac, ⌘ remplace Ctrl, et les textes parlent du Mac.
export const MAC = !!window.pont?.mac;

/** La touche de commande : Ctrl, ou ⌘ sur Mac. */
export const cmd = (e) => (MAC ? e.metaKey : e.ctrlKey);
/** Molette de zoom. Sur Mac, écarter deux doigts sur le pavé tactile arrive comme une molette avec Ctrl. */
export const zoome = (e) => e.ctrlKey || (MAC && e.metaKey);
/** Clic droit ; sur Mac, Ctrl + clic en est un aussi. */
export const clicDroit = (e) => e.button === 2 || (MAC && !e.button && e.ctrlKey);

const PHRASES = {
  'Windows n’a pas pu ouvrir cette archive. Décompresse-la avec WinRAR ou 7-Zip, puis importe le dossier.': ['Le Mac n’a pas pu ouvrir cette archive. Décompresse-la, puis importe le dossier.', 'The Mac could not open this archive. Extract it, then import the folder.'],
  'Windows n’a pas pu faire le MP3. Choisis WAV à la place.': ['Le Mac n’a pas pu faire ce fichier. Choisis WAV à la place.', 'The Mac could not make this file. Choose WAV instead.'],
  'Windows bloque l’accès au micro. Autorise-le dans Paramètres > Confidentialité et sécurité > Microphone.': ['Le Mac bloque l’accès au micro. Autorise-le dans Réglages Système > Confidentialité et sécurité > Micro, puis rouvre Nexus Music.', 'The Mac blocks the microphone. Allow it in System Settings > Privacy & Security > Microphone, then reopen Nexus Music.'],
  'L’enregistrement marche dans l’application Windows.': ['L’enregistrement marche dans l’application.', 'Saving works in the app.'],
  'Choisi par Windows': ['Choisi par le Mac', 'Chosen by the Mac'],
  'Comme Windows': ['Comme le Mac', 'Match the Mac'],
  'La sortie « {nom} » n’est pas branchée : le son passe par celle de Windows.': ['La sortie « {nom} » n’est pas branchée : le son passe par celle du Mac.', 'The output “{nom}” is not plugged in: sound goes through the Mac’s own.'],
  'Le fichier du projet part dans la corbeille de Windows.': ['Le fichier du projet part dans la corbeille.', 'The project file goes to the Trash.'],
  'Musique MP3': ['Musique M4A', 'M4A music'],
};
const TOUCHES = { F6: '⌘1', F7: '⌘2', F9: '⌘3', F8: '⌘4', F12: '⌘5' };
/** Les raccourcis comme on les écrit sur Mac. */
export const touches = (s) => (MAC && s ? s.replace(/Ctrl ?\+ ?(?:Maj|Shift) ?\+ ?/g, '⇧⌘').replace(/Ctrl\+H\b/g, '⇧⌘H').replace(/Ctrl\+Y\b/g, '⇧⌘Z').replace(/Ctrl(?= \+ )/g, '⌘').replace(/Ctrl\+/g, '⌘').replace(/\b(?:Maj|Shift)(?= \+ )/g, '⇧').replace(/\bAlt(?= )/g, '⌥').replace(/\bSuppr\b/g, '⌫').replace(/\((F\d+)\)/g, (x, f) => (TOUCHES[f] ? `(${TOUCHES[f]})` : x)) : s);
/** Le texte à montrer sur Mac, à partir de sa version française et de celle de la langue choisie. */
const connus = new Map();
export function surMac(cle, texte, anglais) { const k = `${anglais ? 'en' : 'fr'}${cle}`; if (!connus.has(k)) connus.set(k, PHRASES[cle]?.[anglais ? 1 : 0] ?? touches(texte)); return connus.get(k); }
/** ⌘1 à ⌘5 ouvrent les panneaux, comme F6 à F12 : ces touches règlent le son et la lumière sur un MacBook. */
export const PANNEAU = { Digit1: 'rack', Digit2: 'piano', Digit3: 'mixeur', Digit4: 'biblio', Digit5: 'instruments' };
document.documentElement.classList.toggle('mac', MAC);
