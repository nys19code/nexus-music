// Français et anglais. Le texte français sert de clé ; {nom} et {n} sont remplacés par une valeur.
import { preferences, garderPreferences } from './preferences.js';

export const EN = {
  // barre du haut
  'Modifications non enregistrées dans un fichier': 'Changes not saved to a file', 'Annuler (Ctrl+Z)': 'Undo (Ctrl+Z)', 'Refaire (Ctrl+Y)': 'Redo (Ctrl+Y)', 'Ce que joue le bouton lecture': 'What the play button plays',
  'Joue en boucle le motif ouvert (L pour changer)': 'Loops the open pattern (L to switch)', 'Joue toute la playlist (L pour changer)': 'Plays the whole playlist (L to switch)', 'Motif': 'Pattern', 'Morceau': 'Song',
  'Arrêter et revenir au début': 'Stop and go back to the start', 'Lecture': 'Play', 'Pause': 'Pause', 'Lecture ou pause (Espace)': 'Play or pause (Space)', 'Mesure . temps . pas': 'Bar . beat . step',
  'Tempo : glisse vers le haut ou le bas, utilise la molette, ou tape un nombre': 'Tempo: drag up or down, use the wheel, or type a number', 'Tempo': 'Tempo', 'BPM': 'BPM', 'Métronome': 'Metronome',
  'Répéter un passage de la playlist : règle-le avec la bande au-dessus des mesures': 'Repeat part of the playlist: set it with the strip above the bars', 'Volume général': 'Master volume', 'Paramètres (Ctrl+,)': 'Settings (Ctrl+,)',
  // playlist
  'Playlist': 'Playlist', 'Motifs': 'Patterns', 'Nouveau': 'New', 'Outil de la playlist': 'Playlist tool', 'Grille': 'Grid', 'Grille : où se calent les clips': 'Grid: where clips snap', 'Dézoomer (Ctrl + molette)': 'Zoom out (Ctrl + wheel)', 'Zoomer (Ctrl + molette)': 'Zoom in (Ctrl + wheel)',
   'Piste': 'Track', 'Crée un rythme dans le channel rack, puis clique ici pour le poser.': 'Make a beat in the channel rack, then click here to place it.', 'Ouvrir le channel rack': 'Open the channel rack', 'Écouter un exemple': 'Listen to an example', 'Taille des panneaux': 'Panel size',
  'Crayon': 'Pencil', 'Sélection': 'Select', 'Gomme': 'Eraser', 'Couper': 'Cut', 'Mesure': 'Bar', 'Temps': 'Beat', 'Pas': 'Step', 'Libre': 'Free', 'Boucle': 'Loop', 'Double-clic pour renommer': 'Double-click to rename',
  'Couper cette piste': 'Mute this track', 'Écouter cette piste seule': 'Solo this track', 'Vider la piste': 'Clear track', 'Supprimer la piste': 'Delete track', 'Supprimer le motif': 'Delete pattern', 'Ouvrir {nom}': 'Open {nom}', '1 mes.': '1 bar', '{n} mes.': '{n} bars',
  // éditeur
  'Panneaux': 'Panels', 'Fermer ce panneau (F5)': 'Close this panel (F5)', 'Agrandir ou réduire ce panneau': 'Expand or shrink this panel', 'Les sons et leurs pas (F6)': 'Sounds and their steps (F6)', 'Les notes d’un son (F7)': 'Notes of one sound (F7)', 'Channel rack': 'Channel rack', 'Piano roll': 'Piano roll', 'Motif ouvert dans l’éditeur': 'Pattern open in the editor', 'Longueur du motif': 'Pattern length', 'Raccourcir': 'Shorten', 'Allonger': 'Lengthen',
  '1 mesure': '1 bar', '{n} mesures': '{n} bars', 'Force des pas': 'Step velocity', 'Règle la force de chaque pas en glissant de haut en bas': 'Set the velocity of each step by dragging up and down', 'Swing': 'Swing', 'Retarde un pas sur deux pour un rythme plus balancé': 'Delays every other step for a looser groove',
  'Son joué par ces notes': 'Sound played by these notes', 'Outil du piano roll': 'Piano roll tool', 'Grille : où se calent les notes': 'Grid: where notes snap', 'Gamme': 'Scale', 'Accord': 'Chord', 'Pose un accord entier en un clic': 'Places a whole chord in one click',
  'Met en valeur les notes qui vont ensemble : les nouvelles notes se posent dessus (Alt pour passer outre)': 'Highlights notes that go together: new notes land on them (hold Alt to ignore)', 'Montrer en gris les notes des autres sons': 'Show notes of the other sounds in grey',
  'Dépose tes fichiers audio pour les ajouter au channel rack': 'Drop your audio files to add them to the channel rack', 'Nouveau motif': 'New pattern', 'Ajouter un son…': 'Add a sound…', 'Aucun son': 'No sound',
  // channel rack
  'Couper ce son': 'Mute this sound', 'Écouter ce son seul': 'Solo this sound', 'Clic : écouter. Double-clic : renommer': 'Click: listen. Double-click: rename', 'Volume': 'Volume', 'Position': 'Pan', '{n} %': '{n}%', 'centre': 'center', '{n} % à gauche': '{n}% left', '{n} % à droite': '{n}% right', '{nom} : {valeur}': '{nom}: {valeur}', '{nom}, pas {n}': '{nom}, step {n}',
  'Ouvrir ce son dans le piano roll': 'Open this sound in the piano roll', 'Options de ce son': 'Options for this sound', 'Options': 'Options', 'Écouter {nom}': 'Listen to {nom}', 'Ajouter un son': 'Add a sound', 'Tout': 'All',
  'Remplir tous les 2 pas': 'Fill every 2 steps', 'Remplir tous les 4 pas': 'Fill every 4 steps', 'Remplir tous les 8 pas': 'Fill every 8 steps', 'Décaler d’un pas à gauche': 'Shift one step left', 'Décaler d’un pas à droite': 'Shift one step right', 'Vider ce son dans le motif': 'Clear this sound in the pattern',
  'Changer de son…': 'Change sound…', 'Renommer': 'Rename', 'Dupliquer': 'Duplicate', 'Monter': 'Move up', 'Descendre': 'Move down', 'Supprimer ce son': 'Delete this sound', 'Couleur {n}': 'Color {n}', 'Nouveau nom': 'New name',
  // piano roll
  '1/16 (pas)': '1/16 (step)', '1/8 triolet': '1/8 triplet', '1/16 triolet': '1/16 triplet', 'Aucune': 'None', 'Majeure': 'Major', 'Mineure': 'Minor', 'Mineure harmonique': 'Harmonic minor', 'Pentatonique majeure': 'Major pentatonic', 'Pentatonique mineure': 'Minor pentatonic', 'Blues': 'Blues', 'Dorien': 'Dorian',
  'Note seule': 'Single note', 'De la gamme': 'From the scale', 'Majeur': 'Major', 'Mineur': 'Minor', 'Septième': 'Seventh', 'Majeur 7': 'Major 7', 'Mineur 7': 'Minor 7', 'Sus 2': 'Sus 2', 'Sus 4': 'Sus 4', 'Diminué': 'Diminished', 'Quinte': 'Fifth',
  'Do (C)': 'C', 'Do# (C#)': 'C#', 'Ré (D)': 'D', 'Ré# (D#)': 'D#', 'Mi (E)': 'E', 'Fa (F)': 'F', 'Fa# (F#)': 'F#', 'Sol (G)': 'G', 'Sol# (G#)': 'G#', 'La (A)': 'A', 'La# (A#)': 'A#', 'Si (B)': 'B', 'Force': 'Velocity', 'Clique dans la grille pour poser une note': 'Click in the grid to place a note',
  // aide en bas
  'Clic : allumer ou éteindre un pas · Glisser : en peindre plusieurs · Clic droit : effacer · Icône clavier : écrire une mélodie avec ce son': 'Click: turn a step on or off · Drag: paint several · Right-click: erase · Keyboard icon: write a melody with this sound',
  'Clic : écouter · + : ajouter au channel rack · Flèches : passer d’un son à l’autre en les écoutant': 'Click: listen · +: add to the channel rack · Arrow keys: move from sound to sound while listening',
  'Clic : poser le motif choisi · Glisser un clip : le déplacer · Bords : l’allonger ou le raccourcir · Clic droit : supprimer · Maj + glisser : copier · Double-clic : ouvrir': 'Click: place the chosen pattern · Drag a clip: move it · Edges: lengthen or shorten · Right-click: delete · Shift + drag: copy · Double-click: open',
  'Clic : poser une note, tirer à droite pour l’allonger · Bords : changer la durée · Clic droit : supprimer · Maj + glisser : copier · Ctrl + glisser : sélectionner': 'Click: place a note, drag right to lengthen it · Edges: change length · Right-click: delete · Shift + drag: copy · Ctrl + drag: select',
  'Glisser dans le vide : sélectionner · Ctrl+C, Ctrl+V : copier, coller · Ctrl+D : dupliquer à la suite · Suppr : effacer': 'Drag on empty space: select · Ctrl+C, Ctrl+V: copy, paste · Ctrl+D: duplicate after · Del: erase', 'Clic ou glisser : effacer': 'Click or drag: erase', 'Clic : couper en deux à cet endroit': 'Click: cut in two at this spot',
  // projet et fichiers
  'Sans titre': 'Untitled', 'Motif {n}': 'Pattern {n}', 'Piste {n}': 'Track {n}', '{nom} (copie)': '{nom} (copy)', 'Exemple': 'Example', 'Batterie': 'Drums', 'Basse': 'Bass', 'Accords': 'Chords', 'Mélodie': 'Melody', 'Son': 'Sound',
  'Nouveau projet': 'New project', 'Ouvrir…': 'Open…', 'Enregistrer': 'Save', 'Enregistrer sous…': 'Save as…', 'Ctrl+Maj+S': 'Ctrl+Shift+S', 'Renommer le projet': 'Rename project', 'Ouvrir l’exemple': 'Open the example', 'Paramètres…': 'Settings…',
  'Enregistrer le projet': 'Save project', 'Ouvrir un projet': 'Open a project', 'Projet Nexus Music': 'Nexus Music project', 'Enregistrer le projet ?': 'Save the project?', 'Les derniers changements de « {nom} » ne sont pas dans un fichier.': 'The latest changes to “{nom}” are not saved to a file.', 'Annuler': 'Cancel', 'Ne pas enregistrer': 'Don’t save',
  'La sauvegarde automatique n’a pas pu se faire.': 'Autosave failed.', 'Son introuvable : {nom}': 'Sound not found: {nom}', 'Son illisible : {nom}': 'Unreadable sound: {nom}', 'Le dernier projet n’a pas pu être rouvert.': 'The last project could not be reopened.', 'L’enregistrement marche dans l’application Windows.': 'Saving works in the Windows app.', 'Projet enregistré': 'Project saved',
  'Impossible d’enregistrer ici. Essaie un autre dossier.': 'Can’t save here. Try another folder.', 'Ce fichier n’est pas un projet Nexus Music.': 'This file is not a Nexus Music project.', '{nom} est trop lourd (80 Mo au plus).': '{nom} is too large (80 MB at most).', '{nom} n’est pas un fichier audio lisible.': '{nom} is not a readable audio file.',
  // bibliothèque
  'Bibliothèque': 'Library', 'Tous les sons, intégrés et de ton ordinateur (F8)': 'Every sound, built in and from your computer (F8)', 'Chercher un son': 'Search for a sound', 'D’où viennent les sons': 'Where the sounds come from', 'Tous les sons': 'All sounds', 'Sons Nexus': 'Nexus sounds', 'Dossiers': 'Folders', 'Les dossiers de ton ordinateur montrés ici': 'The folders of your computer shown here',
  'Ajouter un dossier de sons…': 'Add a sound folder…', 'Retirer « {nom} » de la liste': 'Remove “{nom}” from the list', 'Aucun son trouvé': 'No sound found', 'Styles': 'Styles', 'Tous les styles': 'All styles', 'Sans style': 'No style', 'Électro': 'Electro', 'Changer le style des packs': 'Change the style of the packs', 'Style des packs': 'Pack styles', 'Le style est deviné d’après les noms. Corrige-le ici s’il est faux.': 'The style is guessed from the names. Fix it here if it is wrong.', 'Automatique ({nom})': 'Automatic ({nom})', 'Afficher la suite ({n})': 'Show more ({n})', 'Ajouter au channel rack': 'Add to the channel rack', 'Prendre ce son': 'Use this sound', '« {nom} » ajouté au channel rack': '“{nom}” added to the channel rack',
  'Kicks': 'Kicks', 'Snares': 'Snares', 'Claps et snaps': 'Claps and snaps', 'Hi-hats fermés': 'Closed hi-hats', 'Hi-hats ouverts': 'Open hi-hats', 'Cymbales': 'Cymbals', 'Percussions': 'Percussion', '808 et basses': '808s and basses', 'Claviers et cloches': 'Keys and bells', 'Instruments': 'Instruments', 'Voix': 'Vocals', 'Boucles': 'Loops', 'Effets': 'Effects', 'Autres': 'Other',
  'Changer le son de « {nom} »': 'Change the sound of “{nom}”', 'Importer un fichier audio': 'Import an audio file', 'Fermer': 'Close', 'Ajouter {nom}': 'Add {nom}', 'Choisir {nom}': 'Choose {nom}',
  // paramètres
  'Paramètres': 'Settings', 'Langue': 'Language', 'Sortie son': 'Sound output', 'Débit de sortie': 'Output rate', 'Entrée son': 'Sound input', 'Débit d’entrée': 'Input rate', 'Choisi par Windows': 'Chosen by Windows', 'Automatique': 'Automatic', '{n} kHz': '{n} kHz', '{nom} (débranché)': '{nom} (unplugged)', 'Tester': 'Test', 'Arrêter': 'Stop',
  'Un débit plus haut demande plus de travail à l’ordinateur. En cas de doute, garde Automatique.': 'A higher rate asks more of your computer. If in doubt, keep Automatic.', 'L’enregistrement n’existe pas encore dans Nexus Music : ces choix sont gardés pour son arrivée.': 'Recording doesn’t exist in Nexus Music yet: these choices are kept for when it arrives.',
  'Parle ou joue : la barre doit bouger. Reçu à {n} kHz.': 'Speak or play: the bar should move. Received at {n} kHz.', 'Windows bloque l’accès au micro. Autorise-le dans Paramètres > Confidentialité et sécurité > Microphone.': 'Windows is blocking the microphone. Allow it in Settings > Privacy & security > Microphone.', 'Cette entrée ne répond pas. Vérifie qu’elle est bien branchée.': 'This input isn’t responding. Check that it is plugged in.',
  'La sortie « {nom} » n’est pas branchée : le son passe par celle de Windows.': 'The output “{nom}” is not plugged in: sound goes through the Windows one.', 'Ce débit ne marche pas avec cette sortie.': 'This rate doesn’t work with this output.',
  // sons intégrés
  'Synthés': 'Synths', 'Kick': 'Kick', 'Kick lourd': 'Heavy kick', 'Kick court': 'Short kick', 'Kick doux': 'Soft kick', 'Snare': 'Snare', 'Snare sec': 'Dry snare', 'Snare ample': 'Big snare', 'Clap': 'Clap', 'Clap sec': 'Dry clap', 'Clap large': 'Wide clap',
  'Hi-hat fermé': 'Closed hi-hat', 'Hi-hat court': 'Short hi-hat', 'Hi-hat doux': 'Soft hi-hat', 'Hi-hat ouvert': 'Open hi-hat', 'Hi-hat mi-ouvert': 'Half-open hi-hat', 'Hi-hat ouvert long': 'Long open hi-hat', 'Rimshot': 'Rimshot', 'Rimshot grave': 'Low rimshot', 'Rimshot clair': 'Bright rimshot', 'Tom': 'Tom', 'Tom aigu': 'High tom', 'Tom grave': 'Low tom',
  'Crash': 'Crash', 'Crash court': 'Short crash', 'Crash sombre': 'Dark crash', 'Ride': 'Ride', 'Ride cloche': 'Ride bell', 'Ride doux': 'Soft ride', 'Conga': 'Conga', 'Conga aiguë': 'High conga', 'Conga étouffée': 'Muted conga', 'Shaker': 'Shaker', 'Shaker court': 'Short shaker', 'Shaker doux': 'Soft shaker', 'Cowbell': 'Cowbell', 'Cowbell aiguë': 'High cowbell', 'Cowbell étouffée': 'Muted cowbell',
  '808': '808', 'Basse 808': '808 bass', '808 courte': 'Short 808', '808 saturée': 'Driven 808', 'Basse ronde': 'Round bass', 'Basse douce': 'Soft bass', 'Basse feutrée': 'Muted bass', 'Basse synthé': 'Synth bass', 'Basse carrée': 'Square bass', 'Basse acide': 'Acid bass',
  'Piano': 'Piano', 'Piano doux': 'Soft piano', 'Piano brillant': 'Bright piano', 'Piano électrique': 'Electric piano', 'Électrique doux': 'Soft electric', 'Électrique brillant': 'Bright electric', 'Orgue': 'Organ', 'Orgue doux': 'Soft organ', 'Orgue plein': 'Full organ', 'Cloches': 'Bells', 'Boîte à musique': 'Music box', 'Vibraphone': 'Vibraphone',
  'Guitare': 'Guitar', 'Guitare nylon': 'Nylon guitar', 'Guitare étouffée': 'Muted guitar', 'Violons': 'Violins', 'Violons doux': 'Soft violins', 'Violons piqués': 'Staccato violins', 'Lead': 'Lead', 'Lead carré': 'Square lead', 'Lead doux': 'Soft lead', 'Pluck': 'Pluck', 'Pluck court': 'Short pluck', 'Pluck doux': 'Soft pluck', 'Nappe': 'Pad', 'Nappe claire': 'Bright pad', 'Nappe sombre': 'Dark pad',
};

export function t(texte, valeurs) {
  const r = preferences.langue === 'en' ? EN[texte] ?? texte : texte;
  return valeurs ? r.replace(/\{(\w+)\}/g, (_, c) => valeurs[c]) : r;
}
export const langueActive = () => preferences.langue;
export const nombre = (v) => v.toLocaleString(preferences.langue, { maximumFractionDigits: 2, useGrouping: false });

/* ---------- textes écrits dans index.html ---------- */
const fixes = [];
export function installerLangue() {
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) { const n = w.currentNode, s = n.data.trim(); if (s in EN) fixes.push([(v) => { n.data = n.data.replace(n.data.trim(), v); }, s]); }
  for (const a of ['data-aide', 'aria-label', 'placeholder']) for (const e of document.querySelectorAll(`[${a}]`)) { const s = e.getAttribute(a); if (s in EN) fixes.push([(v) => e.setAttribute(a, v), s]); }
  appliquer();
}
function appliquer() { document.documentElement.lang = preferences.langue; for (const [mettre, s] of fixes) mettre(t(s)); }
export function choisirLangue(l) { preferences.langue = l; garderPreferences(); appliquer(); }
