// Ce qui change d'un ordinateur à l'autre. Sur Mac, ⌘ remplace Ctrl, et les textes parlent du Mac.
export const MAC = !!window.pont?.mac;

/** La touche de commande : Ctrl, ou ⌘ sur Mac. */
export const cmd = (e) => (MAC ? e.metaKey : e.ctrlKey);
/** Molette de zoom. Sur Mac, écarter deux doigts sur le pavé tactile arrive comme une molette avec Ctrl. */
export const zoome = (e) => e.ctrlKey || (MAC && e.metaKey);
/** Clic droit ; sur Mac, Ctrl + clic en est un aussi. */
export const clicDroit = (e) => e.button === 2 || (MAC && !e.button && e.ctrlKey);

const ORDRE = ['fr', 'en', 'ja', 'nl'], PHRASES = {
  'Windows n’a pas pu ouvrir cette archive. Décompresse-la avec WinRAR ou 7-Zip, puis importe le dossier.': ['Le Mac n’a pas pu ouvrir cette archive. Décompresse-la, puis importe le dossier.', 'The Mac could not open this archive. Extract it, then import the folder.', 'Macでこのアーカイブを開けませんでした。展開してから、フォルダーを読み込んでください。', 'De Mac kon dit archief niet openen. Pak het uit en importeer dan de map.'],
  'Ce plugin est fait pour un autre processeur : il faut sa version VST3 64 bits pour Windows.': ['Ce plugin ne marche pas sur le processeur de ce Mac : cherche sa version « Apple Silicon » ou « Universal ».', 'This plugin does not work on this Mac’s processor: look for its “Apple Silicon” or “Universal” version.', 'このプラグインはこのMacのプロセッサでは動きません。「Apple Silicon」版か「Universal」版を探してください。', 'Deze plugin werkt niet op de processor van deze Mac: zoek de versie “Apple Silicon” of “Universal”.'],
  'Ce plugin est fait pour Mac : il faut sa version pour Windows.': ['Ce plugin est fait pour Windows : il faut sa version pour Mac.', 'This plugin is made for Windows: you need its Mac version.', 'このプラグインはWindows用です。Mac版が必要です。', 'Deze plugin is gemaakt voor Windows: je hebt de Mac-versie nodig.'],
  'C’est un ancien plugin VST2 (.dll). Nexus Music lit les plugins VST3.': ['C’est un plugin VST2 ou Audio Unit. Nexus Music lit les plugins VST3.', 'This is a VST2 or Audio Unit plugin. Nexus Music reads VST3 plugins.', 'これはVST2またはAudio Unitプラグインです。Nexus MusicはVST3プラグインに対応しています。', 'Dit is een VST2- of Audio Unit-plugin. Nexus Music leest VST3-plugins.'],
  'Ce plugin ne démarre pas.': ['Ce plugin ne démarre pas. Si le Mac l’a bloqué, autorise-le dans Réglages Système > Confidentialité et sécurité, puis recommence.', 'This plugin does not start. If the Mac blocked it, allow it in System Settings > Privacy & Security, then try again.', 'このプラグインは起動しません。Macがブロックした場合は、システム設定 > プライバシーとセキュリティ で許可してから、もう一度お試しください。', 'Deze plugin start niet. Heeft de Mac hem geblokkeerd? Sta hem toe via Systeeminstellingen > Privacy en beveiliging en probeer het opnieuw.'],
  'Windows n’a pas pu faire le MP3. Choisis WAV à la place.': ['Le Mac n’a pas pu faire ce fichier. Choisis WAV à la place.', 'The Mac could not make this file. Choose WAV instead.', 'Macでこのファイルを作成できませんでした。代わりにWAVを選んでください。', 'De Mac kon dit bestand niet maken. Kies in plaats daarvan WAV.'],
  'Windows bloque l’accès au micro. Autorise-le dans Paramètres > Confidentialité et sécurité > Microphone.': ['Le Mac bloque l’accès au micro. Autorise-le dans Réglages Système > Confidentialité et sécurité > Micro, puis rouvre Nexus Music.', 'The Mac blocks the microphone. Allow it in System Settings > Privacy & Security > Microphone, then reopen Nexus Music.', 'Macがマイクをブロックしています。システム設定 > プライバシーとセキュリティ > マイク で許可してから、Nexus Musicを開き直してください。', 'De Mac blokkeert de microfoon. Sta het toe via Systeeminstellingen > Privacy en beveiliging > Microfoon en open Nexus Music opnieuw.'],
  'L’enregistrement marche dans l’application Windows.': ['L’enregistrement marche dans l’application.', 'Saving works in the app.', '保存はアプリで使えます。', 'Opslaan werkt in de app.'],
  'Choisi par Windows': ['Choisi par le Mac', 'Chosen by the Mac', 'Macの設定どおり', 'Gekozen door de Mac'],
  'Comme Windows': ['Comme le Mac', 'Match the Mac', 'Macに合わせる', 'Zoals de Mac'],
  'La sortie « {nom} » n’est pas branchée : le son passe par celle de Windows.': ['La sortie « {nom} » n’est pas branchée : le son passe par celle du Mac.', 'The output “{nom}” is not plugged in: sound goes through the Mac’s own.', '出力「{nom}」が接続されていません。音はMacの出力から鳴ります。', 'De uitvoer “{nom}” is niet aangesloten: het geluid gaat via die van de Mac.'],
  'Le fichier du projet part dans la corbeille de Windows.': ['Le fichier du projet part dans la corbeille.', 'The project file goes to the Trash.', 'プロジェクトのファイルはゴミ箱に移動します。', 'Het projectbestand gaat naar de prullenmand.'],
  'Musique MP3': ['Musique M4A', 'M4A music', 'M4Aオーディオ', 'M4A-audio'],
};
const TOUCHES = { F6: '⌘1', F7: '⌘2', F9: '⌘3', F8: '⌘4', F10: '⌘5', F12: '⌘6', F4: '⌘7' };
/** Les raccourcis comme on les écrit sur Mac. */
export const touches = (s) => (MAC && s ? s.replace(/Ctrl ?\+ ?(?:Maj|Shift) ?\+ ?/g, '⇧⌘').replace(/Ctrl\+H\b/g, '⇧⌘H').replace(/Ctrl\+Y\b/g, '⇧⌘Z').replace(/Ctrl(?= \+ )/g, '⌘').replace(/Ctrl\+/g, '⌘').replace(/\b(?:Maj|Shift)(?= \+ )/g, '⇧').replace(/\bAlt(?= )/g, '⌥').replace(/\b(?:Suppr|Delete|Del)\b/g, '⌫').replace(/([(（])(F\d+)([)）])/g, (x, a, f, b) => (TOUCHES[f] ? `${a}${TOUCHES[f]}${b}` : x)) : s);
/** Le texte à montrer sur Mac, à partir de sa version dans la langue choisie. */
const connus = new Map();
export function surMac(cle, texte, langue) { const k = `${langue}${cle}`; if (!connus.has(k)) connus.set(k, PHRASES[cle]?.[ORDRE.indexOf(langue)] ?? touches(texte)); return connus.get(k); }
/** ⌘1 à ⌘7 ouvrent les panneaux, comme F4 et F6 à F12 : ces touches règlent le son et la lumière sur un MacBook. */
export const PANNEAU = { Digit1: 'rack', Digit2: 'piano', Digit3: 'mixeur', Digit4: 'biblio', Digit5: 'plugins', Digit6: 'instruments', Digit7: 'paroles' };
document.documentElement.classList.toggle('mac', MAC);
