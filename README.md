# Nexus Music

Un studio de musique : la façon de travailler de FL Studio (des motifs qu'on assemble), dans une seule fenêtre claire et facile à prendre en main.

## Installer

**[Télécharger pour Windows](https://github.com/nys19code/nexus-music/releases/latest/download/Installer-Nexus-Music-Windows.exe)** (Windows 10 ou 11, 64 bits), puis ouvrir le fichier. Pas besoin d'être administrateur. Windows peut afficher « Windows a protégé votre ordinateur », parce que l'application n'a pas de certificat payant : « Informations complémentaires », puis « Exécuter quand même ».

Tout est là dès le départ : les sons et les 126 instruments de Nexus Music, et les effets Diapason (justesse de la voix), VOX FX et MASTER, sous Windows comme sur Mac.

Ensuite, plus rien à retélécharger : à l'ouverture, Nexus Music regarde s'il existe une version plus récente, et l'installe en un clic. On peut aussi le lui demander, dans l'accueil (« Mises à jour ») ou dans les paramètres. Projets, sons et réglages sont gardés. Les versions 0.14.1 et plus anciennes n'ont pas encore cette fonction : il faut télécharger la nouvelle une dernière fois.

**[Télécharger pour Mac](https://github.com/nys19code/nexus-music/releases/latest/download/Installer-Nexus-Music-Mac.dmg)** (puces Apple et Intel, macOS 13 ou plus récent), ouvrir le fichier, puis glisser Nexus Music dans Applications. Si le Mac bloque la première ouverture, pour la même raison : Réglages Système > Confidentialité et sécurité > « Ouvrir quand même ». Sur Mac, l’export se fait en WAV ou en M4A.

https://github.com/user-attachments/assets/87271a84-854b-4316-911a-cae16d976a90

[Télécharger la vidéo en pleine qualité](presentation/Nexus%20Music%20-%20pr%C3%A9sentation.mp4?raw=true) (1 minute, Full HD, 23 Mo)

![L’accueil : projets, dossiers et albums](captures/accueil.png)
![Un album, à ranger dans l’ordre voulu](captures/album.png)
![La playlist](captures/playlist.png)
![Des automations dessinées dans la playlist](captures/automation.png)
![Table de mixage et plugins](captures/mixage.png)
![La page d'un synthé](captures/synthe.png)

![La page d'un instrument](captures/instrument.png)
![Channel rack](captures/channel-rack.png)
![Piano roll](captures/piano-roll.png)
![Bibliothèque](captures/bibliotheque.png)
![Les paroles, avec leurs rimes en couleur](captures/paroles.png)
![Thème clair, en bleu](captures/theme-clair.png)

## Ce que fait l'application

Au lancement, une courte animation : chaque barre du logo joue sa note, le N claque sur un kick, puis l'écran s'ouvre comme un égaliseur. Un clic ou une touche la passe. Le son, ou toute l'animation, se coupe dans les paramètres.

À l'ouverture, l'accueil : les projets enregistrés, avec leur nom et leur image. On les range dans des **dossiers** en les glissant, et on les réunit dans des **albums** dont les titres se glissent dans l'ordre voulu. Sans image choisie, un projet montre le dessin de sa playlist. Clic droit sur un projet, « Ajouter un tag » : un nom et une couleur, affichés à droite de son titre, que la recherche trouve aussi. Une flèche revient à la page d'avant. Le logo en haut à gauche ramène à l'accueil.

Dans un projet, seulement la playlist. Les boutons du bas ouvrent les panneaux : channel rack, piano roll, mixage, bibliothèque, plugins, instruments, paroles. Recliquer referme.

Les panneaux se déplacent en glissant leur titre (ou leur bouton) : près d'un bord ils s'y accrochent, ailleurs ils flottent et s'étirent par leurs bords. Double-clic sur le titre : retour à la place d'origine. Les places sont gardées.

- **Channel rack** : un son par ligne, 16 pas par mesure. Volume, position, M (couper), S (isoler), force de chaque pas, swing, remplissage automatique. Son bouton de lecture, comme celui du piano roll, joue le motif seul ; celui du haut joue le morceau.
- **Piano roll** : poser, déplacer, allonger, couper et copier des notes. Aide aux gammes, accords en un clic, notes des autres sons en gris. La touche H rend le jeu plus humain : on règle le décalage, la force et la durée, sur la sélection ou sur toutes les notes du son.
- **Playlist** : 24 pistes, et autant qu'on veut en plus. Motifs et fichiers audio côte à côte (forme d'onde, volume, fondus, coupe). Chaque piste peut avoir sa couleur, reprise dans le mixage. Clic droit sur un motif : le diviser en un motif par instrument. Boucle sur un passage.
- **Zoom** : la grille s'affine à mesure qu'on zoome, jusqu'à la milliseconde.
- **Micro** : le bouton rouge lance la musique trois secondes avant le curseur ; à l'arrêt, la prise se pose dans la playlist, calée sur ce qu'on entendait.
- **Paroles** : écrire son texte à côté de la musique, et surligner les rimes en couleur : une couleur, puis un clic par mot. Les couleurs suivent leurs mots quand le texte change. Tout est gardé dans le projet.
- **Métronome** : quatre sons, noires, croches, triolets ou doubles, volume, premier temps accentué, décompte avant d'enregistrer, tempo tapé en rythme. Il s'écoute aussi tout seul.
- **Instruments** : 126 instruments rangés par famille, tous calculés par l'application. Chacun a sa page, avec un clavier (souris, lettres du clavier, clavier MIDI) et ses réglages. Ce qu'on joue pendant l'enregistrement devient un motif dans la playlist.
- **Ses propres instruments** : « Importer un instrument » accepte un dossier de notes enregistrées, un instrument `.sfz`, ou une description en texte (`instrument.json`), seule ou en archive. « Créer le mien à partir d’un modèle » en prépare un à modifier ; le [guide](exemples/Mon%20instrument/Guide.txt) explique tout (français et anglais). Un projet emporte les instruments qu'il utilise.
- **Synthés** : 49 synthés (basses, leads, plucks, claviers, nappes, effets) avec leur page à boutons : quatre macros, filtre que l'on tire à la souris, enveloppe, effets, et un volet « Avancé » pour les oscillateurs et le mouvement. On tourne pendant que ça joue.
- **Plugins** : les plugins VST3 (64 bits) déjà sur l'ordinateur sont trouvés et rangés tout seuls : les instruments dans « Instruments », où ils se jouent et s'enregistrent comme les autres, les effets dans « Plugins ». Un effet se glisse sur une piste de la playlist, qui l'applique à tout ce qu'elle joue, ou sur une colonne du mixage, pour un seul son. Chacun tourne dans son propre programme : s'il plante, la musique continue. Un son que l'on tire hors de la fenêtre d'un plugin (le « Drag to DAW » de VOX FX, par exemple) se pose sur une piste ou dans le channel rack ; si le fichier dit d'où il vient dans le morceau, il s'y colle. « Importer un plugin » en ajoute un téléchargé, en fichier ou en archive.
- **Automations** : clic droit sur un bouton (mixage, channel rack, instrument, synthé, plugin, volume général), « Créer une automation ». Une courbe se pose dans la playlist et tourne le bouton pendant la lecture, comme à l'export. Clic : ajouter un point ; tirer le milieu d'un trait : le plier ; double-clic : enlever un point ; le titre déplace le clip.
- **Table de mixage** : une colonne par son, une par piste audio, et le Master. Les volumes sont en décibels ; un clic sur la valeur permet de la taper.
- **Hauteur des sons** : jouer un son plus haut ou plus bas change sa note, pas sa vitesse : il garde sa durée.
- **Bibliothèque** : les sons intégrés et ceux des dossiers de l'ordinateur, rangés par genre d'après leur nom. Les drum kits téléchargés s'ajoutent en les déposant dans la fenêtre (dossier, `.zip`, `.rar` ou `.7z`). Filtres par style, recherche, écoute aux flèches, tempo et tonalité affichés. Un son se glisse sur une ligne du channel rack (il la remplace), à côté (il s'ajoute) ou sur une piste. Au premier lancement, `Documents\FL` est ajouté s'il existe.
- **Dossier Nexus Music**, dans Musique : les projets, et trois sous-dossiers (Plugins, Drum Kits, Instruments). Ce qu'on y range apparaît dans l'application.
- **Paramètres** : thème clair ou sombre, couleur au choix, langue (français, anglais, japonais ou néerlandais), sortie et entrée son (on s'entend pendant l'essai du micro), débits, clavier MIDI.
- Les sons de l'ordinateur ne sont jamais modifiés ; ceux que l'on utilise sont copiés dans le projet.
- **Export** : le morceau, ou le passage en boucle, en WAV (24 bits) ou en MP3 (320 kbit/s). Il est calculé plus vite qu'en direct, avec les plugins et le mixage, exactement comme à l'écoute. Menu du projet, en haut à gauche.
- Annuler et refaire, projets `.nxm` (sons compris), sauvegarde automatique. À la fermeture, l'application propose d'enregistrer ce qui ne l'est pas.

## Raccourcis

| Touche | Effet |
| --- | --- |
| Espace | Lecture ou pause : le motif dans le channel rack et le piano roll, le morceau partout ailleurs |
| R | Enregistrer, puis arrêter et poser la prise |
| F5 | La playlist seule |
| F6, F7, F9 | Channel rack, piano roll, mixage |
| F8, F10, F12, F4 | Bibliothèque, plugins, instruments, paroles |
| P, E, D, C | Crayon, sélection, gomme, ciseaux |
| H | Dans le piano roll : rendre plus humain |
| Ctrl + E | Exporter en audio |
| Ctrl + H | L'accueil |
| Ctrl + , | Paramètres |
| Clic droit | Créer l'automation d'un bouton ; le menu d'un clip ou d'un motif ; effacer dans le channel rack et le piano roll |
| Maj + glisser | Copier |
| Ctrl + D | Dupliquer à la suite |
| Ctrl + molette, Alt + molette | Zoom en largeur, en hauteur |
| 0 | Tout voir |
| Alt en glissant | Ignorer la grille |

Sur Mac, ⌘ remplace Ctrl, ⌘1 à ⌘7 ouvrent les panneaux et ⇧⌘H l'accueil.

## Travailler sur le projet

Il faut [Node.js](https://nodejs.org) 22 ou plus récent.

```
npm install
npm run demarrer     # ouvre l'application
npm run hote         # compile les programmes des plugins et du MP3 (outils C++ de Visual Studio, ou outils de développement d’Apple)
npm run essais       # essais complets, sans fenêtre ni son
npm run fabriquer    # crée Application/Nexus Music.exe
npm run installateur # crée installateurs/Installer Nexus Music.exe
npm run mac          # sur un Mac : crée et essaie installateurs/Installer Nexus Music (Mac).dmg
```

`node node_modules/electron/cli.js outils/raccourci.cjs` ajoute l’application au menu Démarrer.

`python outils/ouverture/son.py` recalcule le son de l’animation d’ouverture (il faut NumPy et FFmpeg).

Pour publier : changer la version dans `package.json`, puis envoyer l'étiquette (`git tag v1.2.3`). Un Windows et un Mac de GitHub essaient tout, fabriquent les deux installateurs, vérifient qu'une version installée se met à jour, puis les mettent sur la page de téléchargement ([publier.yml](.github/workflows/publier.yml)). Envoyer la branche `essai` fait la même chose sans rien publier.

## Licence

Nexus Music est un logiciel libre, sous licence [GNU GPL, version 3 ou ultérieure](LICENSE). Copyright © 2026 nys19code.

- Tu peux l'utiliser, le modifier et le partager, même pour faire de la musique que tu vends : tes morceaux sont à toi.
- Si tu partages une version modifiée, tu dois aussi partager son code, sous la même licence.
- Il est fourni sans aucune garantie.

Les plugins Diapason, VOX FX et MASTER, fournis avec l'application, ne sont pas couverts par cette licence : voir [plugins/Licences.txt](plugins/Licences.txt).
