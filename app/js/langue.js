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
  'Crayon': 'Pencil', 'Sélection': 'Select', 'Gomme': 'Eraser', 'Couper': 'Cut', 'Mesure': 'Bar', 'Temps': 'Beat', 'Pas': 'Step', 'Libre': 'Free', 'Boucle': 'Loop',
  'Couper cette piste': 'Mute this track', 'Écouter cette piste seule': 'Solo this track', 'Vider la piste': 'Clear track', 'Supprimer la piste': 'Delete track', 'Supprimer le motif': 'Delete pattern', 'Ouvrir {nom}': 'Open {nom}', '1 mes.': '1 bar', '{n} mes.': '{n} bars',
  // éditeur
  'Panneaux': 'Panels', 'Fermer ce panneau': 'Close this panel', 'Glisser : déplacer le panneau, vers un bord pour l’y accrocher · Double-clic : le remettre à sa place': 'Drag: move the panel, to an edge to dock it · Double-click: put it back in its place', 'Agrandir ou réduire ce panneau': 'Expand or shrink this panel', 'Les sons et leurs pas (F6)': 'Sounds and their steps (F6)', 'Les notes d’un son (F7)': 'Notes of one sound (F7)', 'Channel rack': 'Channel rack', 'Piano roll': 'Piano roll', 'Motif ouvert dans l’éditeur': 'Pattern open in the editor', 'Longueur du motif': 'Pattern length', 'Raccourcir': 'Shorten', 'Allonger': 'Lengthen',
  '1 mesure': '1 bar', '{n} mesures': '{n} bars', 'Force des pas': 'Step velocity', 'Règle la force de chaque pas en glissant de haut en bas': 'Set the velocity of each step by dragging up and down', 'Swing': 'Swing', 'Retarde un pas sur deux pour un rythme plus balancé': 'Delays every other step for a looser groove',
  'Son joué par ces notes': 'Sound played by these notes', 'Outil du piano roll': 'Piano roll tool', 'Grille : où se calent les notes': 'Grid: where notes snap', 'Gamme': 'Scale', 'Accord': 'Chord', 'Pose un accord entier en un clic': 'Places a whole chord in one click',
  'Met en valeur les notes qui vont ensemble : les nouvelles notes se posent dessus (Alt pour passer outre)': 'Highlights notes that go together: new notes land on them (hold Alt to ignore)', 'Montrer en gris les notes des autres sons': 'Show notes of the other sounds in grey',
 'Nouveau motif': 'New pattern', 'Ajouter un son…': 'Add a sound…', 'Aucun son': 'No sound',
  // channel rack
  'Couper ce son': 'Mute this sound', 'Écouter ce son seul': 'Solo this sound', 'Volume': 'Volume', 'Position': 'Pan', '{n} %': '{n}%', 'centre': 'center', '{n} % à gauche': '{n}% left', '{n} % à droite': '{n}% right', '{nom} : {valeur}': '{nom}: {valeur}', '{nom}, pas {n}': '{nom}, step {n}',
  'Ouvrir ce son dans le piano roll': 'Open this sound in the piano roll', 'Options de ce son': 'Options for this sound', 'Options': 'Options', 'Écouter {nom}': 'Listen to {nom}', 'Ajouter un son': 'Add a sound', 'Tout': 'All',
  'Remplir tous les 2 pas': 'Fill every 2 steps', 'Remplir tous les 4 pas': 'Fill every 4 steps', 'Remplir tous les 8 pas': 'Fill every 8 steps', 'Décaler d’un pas à gauche': 'Shift one step left', 'Décaler d’un pas à droite': 'Shift one step right', 'Vider ce son dans le motif': 'Clear this sound in the pattern',
  'Changer de son…': 'Change sound…', 'Renommer': 'Rename', 'Dupliquer': 'Duplicate', 'Monter': 'Move up', 'Descendre': 'Move down', 'Supprimer ce son': 'Delete this sound', 'Couleur {n}': 'Color {n}', 'Nouveau nom': 'New name',
  // piano roll
  '1/16 (pas)': '1/16 (step)', '1/8 triolet': '1/8 triplet', '1/16 triolet': '1/16 triplet', 'Aucune': 'None', 'Majeure': 'Major', 'Mineure': 'Minor', 'Mineure harmonique': 'Harmonic minor', 'Pentatonique majeure': 'Major pentatonic', 'Pentatonique mineure': 'Minor pentatonic', 'Blues': 'Blues', 'Dorien': 'Dorian',
  'Note seule': 'Single note', 'De la gamme': 'From the scale', 'Majeur': 'Major', 'Mineur': 'Minor', 'Septième': 'Seventh', 'Majeur 7': 'Major 7', 'Mineur 7': 'Minor 7', 'Sus 2': 'Sus 2', 'Sus 4': 'Sus 4', 'Diminué': 'Diminished', 'Quinte': 'Fifth',
  'Do (C)': 'C', 'Do# (C#)': 'C#', 'Ré (D)': 'D', 'Ré# (D#)': 'D#', 'Mi (E)': 'E', 'Fa (F)': 'F', 'Fa# (F#)': 'F#', 'Sol (G)': 'G', 'Sol# (G#)': 'G#', 'La (A)': 'A', 'La# (A#)': 'A#', 'Si (B)': 'B', 'Force': 'Velocity', 'Clique dans la grille pour poser une note': 'Click in the grid to place a note',
  // aide en bas
  'Clic : allumer ou éteindre un pas · Glisser : en peindre plusieurs · Clic droit : effacer · Icône clavier : écrire une mélodie avec ce son': 'Click: turn a step on or off · Drag: paint several · Right-click: erase · Keyboard icon: write a melody with this sound',


  'Clic : poser une note, tirer à droite pour l’allonger · Bords : changer la durée · Clic droit : supprimer · Maj + glisser : copier · Ctrl + glisser : sélectionner': 'Click: place a note, drag right to lengthen it · Edges: change length · Right-click: delete · Shift + drag: copy · Ctrl + drag: select',
  'Glisser dans le vide : sélectionner · Ctrl+C, Ctrl+V : copier, coller · Ctrl+D : dupliquer à la suite · Suppr : effacer': 'Drag on empty space: select · Ctrl+C, Ctrl+V: copy, paste · Ctrl+D: duplicate after · Del: erase', 'Clic ou glisser : effacer': 'Click or drag: erase', 'Clic : couper en deux à cet endroit': 'Click: cut in two at this spot',
  // projet et fichiers
  'Sans titre': 'Untitled', 'Motif {n}': 'Pattern {n}', 'Piste {n}': 'Track {n}', '{nom} (copie)': '{nom} (copy)', 'Exemple': 'Example', 'Batterie': 'Drums', 'Basse': 'Bass', 'Accords': 'Chords', 'Mélodie': 'Melody', 'Son': 'Sound',
  'Nouveau projet': 'New project', 'Ouvrir…': 'Open…', 'Enregistrer': 'Save', 'Enregistrer sous…': 'Save as…', 'Ctrl+Maj+S': 'Ctrl+Shift+S', 'Renommer le projet': 'Rename project', 'Ouvrir l’exemple': 'Open the example', 'Paramètres…': 'Settings…',
  'Enregistrer le projet': 'Save project', 'Ouvrir un projet': 'Open a project', 'Projet Nexus Music': 'Nexus Music project', 'Enregistrer le projet ?': 'Save the project?', 'Les derniers changements de « {nom} » ne sont pas dans un fichier.': 'The latest changes to “{nom}” are not saved to a file.', 'Annuler': 'Cancel', 'Ne pas enregistrer': 'Don’t save',
  'La sauvegarde automatique n’a pas pu se faire.': 'Autosave failed.', 'Son introuvable : {nom}': 'Sound not found: {nom}', 'Son illisible : {nom}': 'Unreadable sound: {nom}', 'Le dernier projet n’a pas pu être rouvert.': 'The last project could not be reopened.', 'L’enregistrement marche dans l’application Windows.': 'Saving works in the Windows app.', 'Projet enregistré': 'Project saved',
  'Impossible d’enregistrer ici. Essaie un autre dossier.': 'Can’t save here. Try another folder.', 'Ce fichier n’est pas un projet Nexus Music.': 'This file is not a Nexus Music project.', '{nom} est trop lourd (80 Mo au plus).': '{nom} is too large (80 MB at most).', '{nom} n’est pas un fichier audio lisible.': '{nom} is not a readable audio file.',
  // bibliothèque
  'Bibliothèque': 'Library', 'Tous les sons, intégrés et de ton ordinateur (F8)': 'Every sound, built in and from your computer (F8)', 'Chercher un son': 'Search for a sound', 'D’où viennent les sons': 'Where the sounds come from', 'Tous les sons': 'All sounds', 'Sons Nexus': 'Nexus sounds', 'Dossiers': 'Folders', 'Les dossiers et les packs montrés ici': 'The folders and packs shown here', 'Genre de son': 'Kind of sound', '{nom} ({n})': '{nom} ({n})', 'Remplacer « {nom} »': 'Replace “{nom}”', '« {avant} » remplacé par « {nom} »': '“{avant}” replaced with “{nom}”',
  'Ajouter un dossier de sons…': 'Add a sound folder…', 'Retirer « {nom} » de la liste': 'Remove “{nom}” from the list', 'Aucun son trouvé': 'No sound found', 'Styles': 'Styles', 'Tous les styles': 'All styles', 'Sans style': 'No style', 'Électro': 'Electro', 'Choisir les packs…': 'Choose the packs…', 'Packs de la bibliothèque': 'Library packs', 'Style de {nom}': 'Style of {nom}', 'Coche les packs à montrer : rien n’est effacé de ton ordinateur. Le style est deviné d’après les noms, corrige-le s’il est faux.': 'Tick the packs to show: nothing is deleted from your computer. The style is guessed from the names, fix it if it is wrong.', 'Automatique ({nom})': 'Automatic ({nom})', 'Afficher la suite ({n})': 'Show more ({n})', 'Ajouter au channel rack': 'Add to the channel rack', 'Prendre ce son': 'Use this sound', '« {nom} » ajouté au channel rack': '“{nom}” added to the channel rack',
  'Kicks': 'Kicks', 'Snares': 'Snares', 'Claps et snaps': 'Claps and snaps', 'Hi-hats fermés': 'Closed hi-hats', 'Hi-hats ouverts': 'Open hi-hats', 'Cymbales': 'Cymbals', 'Percussions': 'Percussion', '808 et basses': '808s and basses', 'Claviers et cloches': 'Keys and bells', 'Instruments': 'Instruments', 'Voix': 'Vocals', 'Boucles': 'Loops', 'Effets': 'Effects', 'Autres': 'Other',
  'Changer le son de « {nom} »': 'Change the sound of “{nom}”', 'Fermer': 'Close', 'Ajouter {nom}': 'Add {nom}', 'Choisir {nom}': 'Choose {nom}',
  // paramètres
  'Paramètres': 'Settings', 'Langue': 'Language', 'Sortie son': 'Sound output', 'Débit de sortie': 'Output rate', 'Entrée son': 'Sound input', 'Débit d’entrée': 'Input rate', 'Choisi par Windows': 'Chosen by Windows', 'Automatique': 'Automatic', '{n} kHz': '{n} kHz', '{nom} (débranché)': '{nom} (unplugged)', 'Tester': 'Test', 'Arrêter': 'Stop',
  'Un débit plus haut demande plus de travail à l’ordinateur. En cas de doute, garde Automatique.': 'A higher rate asks more of your computer. If in doubt, keep Automatic.',
  'Parle ou joue : la barre doit bouger. Reçu à {n} kHz.': 'Speak or play: the bar should move. Received at {n} kHz.', 'Windows bloque l’accès au micro. Autorise-le dans Paramètres > Confidentialité et sécurité > Microphone.': 'Windows is blocking the microphone. Allow it in Settings > Privacy & security > Microphone.', 'Cette entrée ne répond pas. Vérifie qu’elle est bien branchée.': 'This input isn’t responding. Check that it is plugged in.',
  'La sortie « {nom} » n’est pas branchée : le son passe par celle de Windows.': 'The output “{nom}” is not plugged in: sound goes through the Windows one.', 'Ce débit ne marche pas avec cette sortie.': 'This rate doesn’t work with this output.',
  // sons intégrés
  'Synthés': 'Synths', 'Kick': 'Kick', 'Kick lourd': 'Heavy kick', 'Kick court': 'Short kick', 'Kick doux': 'Soft kick', 'Snare': 'Snare', 'Snare sec': 'Dry snare', 'Snare ample': 'Big snare', 'Clap': 'Clap', 'Clap sec': 'Dry clap', 'Clap large': 'Wide clap',
  'Hi-hat fermé': 'Closed hi-hat', 'Hi-hat court': 'Short hi-hat', 'Hi-hat doux': 'Soft hi-hat', 'Hi-hat ouvert': 'Open hi-hat', 'Hi-hat mi-ouvert': 'Half-open hi-hat', 'Hi-hat ouvert long': 'Long open hi-hat', 'Rimshot': 'Rimshot', 'Rimshot grave': 'Low rimshot', 'Rimshot clair': 'Bright rimshot', 'Tom': 'Tom', 'Tom aigu': 'High tom', 'Tom grave': 'Low tom',
  'Crash': 'Crash', 'Crash court': 'Short crash', 'Crash sombre': 'Dark crash', 'Ride': 'Ride', 'Ride cloche': 'Ride bell', 'Ride doux': 'Soft ride', 'Conga': 'Conga', 'Conga aiguë': 'High conga', 'Conga étouffée': 'Muted conga', 'Shaker': 'Shaker', 'Shaker court': 'Short shaker', 'Shaker doux': 'Soft shaker', 'Cowbell': 'Cowbell', 'Cowbell aiguë': 'High cowbell', 'Cowbell étouffée': 'Muted cowbell',
  '808': '808', 'Basse 808': '808 bass', '808 courte': 'Short 808', '808 saturée': 'Driven 808', 'Basse ronde': 'Round bass', 'Basse douce': 'Soft bass', 'Basse feutrée': 'Muted bass', 'Basse synthé': 'Synth bass', 'Basse carrée': 'Square bass', 'Basse acide': 'Acid bass',
  'Piano': 'Piano', 'Piano doux': 'Soft piano', 'Piano brillant': 'Bright piano', 'Piano électrique': 'Electric piano', 'Électrique doux': 'Soft electric', 'Électrique brillant': 'Bright electric', 'Orgue': 'Organ', 'Orgue doux': 'Soft organ', 'Orgue plein': 'Full organ', 'Cloches': 'Bells', 'Boîte à musique': 'Music box', 'Vibraphone': 'Vibraphone',
  'Guitare': 'Guitar', 'Guitare nylon': 'Nylon guitar', 'Guitare étouffée': 'Muted guitar', 'Violons': 'Violins', 'Violons doux': 'Soft violins', 'Violons piqués': 'Staccato violins', 'Lead': 'Lead', 'Lead carré': 'Square lead', 'Lead doux': 'Soft lead', 'Pluck': 'Pluck', 'Pluck court': 'Short pluck', 'Pluck doux': 'Soft pluck', 'Nappe': 'Pad', 'Nappe claire': 'Bright pad', 'Nappe sombre': 'Dark pad',
  // enregistrement, plugins, mixage, instruments, thèmes
  'Aucun plugin dans la liste.': 'No plugins in the list.', 'Aucun plugin VST3 trouvé sur cet ordinateur.': 'No VST3 plugins found on this computer.', 'Clic : choisir et écouter ce son': 'Click: choose and preview this sound',
  '« {nom} » ajouté : {n} sons': '“{nom}” added: {n} sounds', 'Importer un drum pack': 'Import a drum pack', 'Fichier .zip': '.zip file', 'Un drum pack (dossier)…': 'A drum pack (folder)…',
  'Un drum pack (.zip)…': 'A drum pack (.zip)…', 'Un fichier audio…': 'An audio file…', '« {nom} » n’a pas de fenêtre de réglages.': '“{nom}” has no settings window.', 'Une piste prend huit effets au plus.': 'A track takes up to eight effects.',
  '« {nom} » ajouté à « {piste} »': '“{nom}” added to “{piste}”', 'Activer {nom}': 'Turn on {nom}', 'arrêté': 'stopped', 'Monter {nom}': 'Move {nom} up',
  'Retirer {nom}': 'Remove {nom}', 'Aucun effet. Glisse un plugin sur la piste pour l’ajouter.': 'No effects. Drag a plugin onto the track to add it.', 'Effets de « {nom} »': 'Effects on “{nom}”', 'Ouvrir les plugins': 'Open the plugins',
  'Prise {n}': 'Take {n}', 'Notes': 'Notes', 'La prise n’a pas pu être gardée.': 'The take could not be saved.', 'Prise posée, mais le micro n’a presque rien entendu. Vérifie l’entrée son dans les Paramètres.': 'Take placed, but the microphone heard almost nothing. Check the sound input in Settings.',
  'Prise posée dans « {nom} »': 'Take placed in “{nom}”', '« {nom} » posé dans la playlist': '“{nom}” placed in the playlist', 'Poser sur « {nom} »': 'Place on “{nom}”', 'Ajouter à « {nom} »': 'Add to “{nom}”',
  'Dépose-le sur une piste de la playlist': 'Drop it on a playlist track', 'Aucun instrument trouvé': 'No instrument found', 'Instrument': 'Instrument', 'Clavier MIDI : {nom}': 'MIDI keyboard: {nom}',
  'Aucun clavier MIDI branché': 'No MIDI keyboard connected', '« {nom} » est déjà utilisé par une autre application.': '“{nom}” is already used by another app.', 'Clavier MIDI prêt : {nom}': 'MIDI keyboard ready: {nom}', 'Master': 'Master',
  'Audio': 'Audio', 'Choisir une autre couleur': 'Choose another colour', 'Thème': 'Theme', 'Sombre': 'Dark',
  'Clair': 'Light', 'Comme Windows': 'Match Windows', 'Couleur': 'Colour', 'Neutre': 'Neutral',
  'Apparence': 'Appearance', 'Cette entrée sert à enregistrer ta voix. Mets un casque : sinon le micro enregistre aussi la musique.': 'This input records your voice. Wear headphones, or the microphone will pick up the music too.', 'Clavier MIDI': 'MIDI keyboard', 'Tous ceux qui sont branchés': 'All connected keyboards',
  'Joue : le son choisi dans le channel rack répond, ou l’instrument dont la page est ouverte.': 'Play: the sound selected in the channel rack answers, or the instrument whose page is open.', 'Aucun clavier MIDI branché. Branche-le quand tu veux : il est reconnu tout de suite.': 'No MIDI keyboard connected. Plug one in whenever you like: it is recognised right away.', 'Effets de la piste…': 'Track effects…', 'Ouvrir': 'Open',
  'Dupliquer le motif': 'Duplicate the pattern', 'Diviser par instrument': 'Split by instrument', '« {nom} » divisé en {n} motifs': '“{nom}” split into {n} patterns', 'Coller ici': 'Paste here',
  'Copier': 'Copy', 'Dupliquer à la suite': 'Duplicate after', 'Supprimer ({n})': 'Delete ({n})', 'Supprimer': 'Delete',
  'Suppr': 'Del', 'Volume et fondus…': 'Volume and fades…', 'Nom': 'Name', '{n} s': '{n} s',
  'Réglages du son': 'Sound settings', 'Fondu au début': 'Fade in', 'Fondu à la fin': 'Fade out', 'Son introuvable': 'Sound not found',
  'Retirer de cette liste': 'Remove from this list', 'Glisse un plugin sur une piste de la playlist : il s’applique à tout ce que joue cette piste.': 'Drag a plugin onto a playlist track: it applies to everything the track plays.', 'Il manque une partie de Nexus Music : les plugins ne peuvent pas s’ouvrir.': 'Part of Nexus Music is missing: plugins cannot open.', 'Ajouter un plugin installé': 'Add an installed plugin',
  'Ouvrir l’instrument': 'Open the instrument', 'Enregistrer une prise': 'Record a take', 'Tout voir (0)': 'Show everything (0)', 'Importer': 'Import',
  'Importer un drum pack ou un fichier audio': 'Import a drum pack or an audio file', 'Table de mixage': 'Mixer', 'Plugins': 'Plugins', 'Chercher un instrument': 'Search for an instrument',
  'Instrument précédent': 'Previous instrument', 'Choisir l’instrument': 'Choose the instrument', 'Instrument suivant': 'Next instrument', 'Écrire ses notes dans le piano roll': 'Write its notes in the piano roll',
  'Enregistre ce que tu joues et le pose dans la playlist': 'Records what you play and places it in the playlist', 'Cale les notes jouées sur la grille quand l’enregistrement se termine': 'Snaps the played notes to the grid when recording ends', 'Monter ou descendre d’une octave (flèches gauche et droite)': 'Go up or down an octave (left and right arrows)', 'Octave du dessous': 'Lower octave',
  'Octave du dessus': 'Higher octave', 'Clavier de l’instrument': 'Instrument keyboard', 'Le volume de chaque son (F9)': 'The volume of each sound (F9)', 'Les effets à glisser sur une piste (F10)': 'Effects to drag onto a track (F10)',
  'Pianos, guitares, cordes, synthés… (F12)': 'Pianos, guitars, strings, synths… (F12)', 'Placer avant': 'Move earlier', 'Retirer de la piste': 'Remove from the track', 'Ajouter au channel rack et ouvrir l’instrument': 'Add to the channel rack and open the instrument',
  'Volume. Double-clic : revenir à 80 %': 'Volume. Double-click: back to 80%', 'Clic : choisir la piste où enregistrer. Double-clic : renommer': 'Click: choose the track to record on. Double-click: rename', 'Effets de cette piste': 'Effects on this track', 'Ajouter à une piste': 'Add to a track',
  'Clic : écouter. Double-clic : ouvrir l’instrument': 'Click: preview. Double-click: open the instrument', 'L’enregistrement commence…': 'Recording starts…', 'Caler': 'Snap', 'Mixage': 'Mixer',
  'Fichiers audio': 'Audio files', 'Fichier audio': 'Audio file', 'Clic : écouter · Glisser dans le channel rack : ajouter ou remplacer un son · Glisser sur une piste : le poser dans la playlist': 'Click: preview · Drag to the channel rack: add or replace a sound · Drag onto a track: place it in the playlist', 'Glisser un curseur : régler le volume · Double-clic : revenir à 80 % · M : couper · S : écouter seul': 'Drag a fader: set the volume · Double-click: back to 80% · M: mute · S: solo',
  'Glisser un plugin sur une piste : l’ajouter · Clic sur les effets d’une piste : les ouvrir, les couper ou les retirer': 'Drag a plugin onto a track: add it · Click a track’s effects: open, bypass or remove them', 'Clic : écouter · + ou double-clic : ouvrir l’instrument · Glisser dans le channel rack : ajouter ou remplacer un son': 'Click: preview · + or double-click: open the instrument · Drag to the channel rack: add or replace a sound', 'Souris, lettres du clavier ou clavier MIDI : jouer · Flèches gauche et droite : changer d’octave · Glisser un bouton : le régler': 'Mouse, computer keys or MIDI keyboard: play · Left and right arrows: change octave · Drag a knob: adjust it', 'Clic : poser le motif choisi · Glisser un clip : le déplacer · Bords : l’allonger ou le raccourcir · Clic droit : toutes les actions · Maj + glisser : copier · Ctrl + molette : zoomer': 'Click: place the selected pattern · Drag a clip: move it · Edges: lengthen or shorten it · Right-click: all actions · Shift + drag: copy · Ctrl + wheel: zoom',
  'Choisis un dossier ou un fichier .zip.': 'Choose a folder or a .zip file.', 'Aucun fichier audio dans ce pack.': 'There are no audio files in this pack.', 'Ce fichier .zip est protégé par un mot de passe.': 'This .zip file is password-protected.', 'Ce pack n’a pas pu être lu.': 'This pack could not be read.',
  '« {nom} » n’est pas installé sur cet ordinateur : la piste joue sans lui.': '“{nom}” is not installed on this computer: the track plays without it.', '« {nom} » s’est arrêté : la piste joue sans lui.': '“{nom}” stopped: the track plays without it.', 'Relancer ce plugin': 'Restart this plugin', 'Ouvrir la fenêtre du plugin': 'Open the plugin window',
  'Arrêté avant le début : rien n’a été enregistré.': 'Stopped before the start: nothing was recorded.', 'Aucune note jouée : rien n’a été enregistré.': 'No notes played: nothing was recorded.', 'Arrêter et poser la prise dans la playlist (R)': 'Stop and place the take in the playlist (R)', 'Enregistrer le micro à partir du curseur (R). Clic droit : choisir quoi enregistrer': 'Record the microphone from the cursor (R). Right-click: choose what to record',
  'Enregistrer ce que tu joues à partir du curseur (R). Clic droit : choisir quoi enregistrer': 'Record what you play from the cursor (R). Right-click: choose what to record', 'Enregistrer le micro et les notes à partir du curseur (R). Clic droit : choisir quoi enregistrer': 'Record the microphone and the notes from the cursor (R). Right-click: choose what to record', 'Le micro': 'The microphone', 'Les notes jouées': 'The notes played',
  'Le micro et les notes': 'The microphone and the notes', 'Octave': 'Octave', 'Attaque': 'Attack', 'Relâche': 'Release',
  'Brillance': 'Brightness', 'Vibrato': 'Vibrato', 'Réverb': 'Reverb', 'Écho': 'Echo',
  'Basses': 'Basses', 'Basse électrique': 'Electric bass', 'Basse slap': 'Slap bass', 'Contrebasse': 'Double bass',
  'Basse reese': 'Reese bass', 'Basse wobble': 'Wobble bass', 'Pianos': 'Pianos', 'Piano droit': 'Upright piano',
  'Piano feutré': 'Felt piano', 'Piano bastringue': 'Honky-tonk piano', 'Claviers': 'Keys', 'Électrique FM': 'FM electric',
  'Clavecin': 'Harpsichord', 'Clavinet': 'Clavinet', 'Orgues': 'Organs', 'Orgue d’église': 'Church organ',
  'Accordéon': 'Accordion', 'Cloches et lames': 'Bells and mallets', 'Marimba': 'Marimba', 'Kalimba': 'Kalimba',
  'Steel drum': 'Steel drum', 'Cloches tubulaires': 'Tubular bells', 'Célesta': 'Celesta', 'Glockenspiel': 'Glockenspiel',
  'Xylophone': 'Xylophone', 'Guitares': 'Guitars', 'Guitare folk': 'Folk guitar', 'Guitare 12 cordes': '12-string guitar',
  'Guitare électrique': 'Electric guitar', 'Guitare saturée': 'Distorted guitar', 'Accords saturés': 'Power chords', 'Ukulélé': 'Ukulele',
  'Banjo': 'Banjo', 'Mandoline': 'Mandolin', 'Cordes': 'Strings', 'Violons trémolo': 'Tremolo violins',
  'Violon solo': 'Solo violin', 'Violoncelle': 'Cello', 'Contrebasse à l’archet': 'Bowed double bass', 'Pizzicato': 'Pizzicato',
  'Harpe': 'Harp', 'Koto': 'Koto', 'Sitar': 'Sitar', 'Trompette': 'Trumpet',
  'Cuivres': 'Brass', 'Section de cuivres': 'Brass section', 'Saxophone alto': 'Alto saxophone', 'Trombone': 'Trombone',
  'Cor': 'French horn', 'Saxophone ténor': 'Tenor saxophone', 'Tuba': 'Tuba', 'Flûte': 'Flute',
  'Bois': 'Woodwinds', 'Flûte de pan': 'Pan flute', 'Clarinette': 'Clarinet', 'Hautbois': 'Oboe',
  'Harmonica': 'Harmonica', 'Basson': 'Bassoon', 'Chœur « ah »': '“Ah” choir', 'Chœur': 'Choir',
  'Chœur « ou »': '“Ooh” choir', 'Voix solo': 'Solo voice', 'Leads': 'Leads', 'Supersaw': 'Supersaw',
  'Lead 8 bits': '8-bit lead', 'Cuivres synthé': 'Synth brass', 'Thérémine': 'Theremin', 'Plucks': 'Plucks',
  'Stab': 'Stab', 'Nappes': 'Pads', 'Nappe de verre': 'Glass pad', 'Nappe chorale': 'Choir pad',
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
