# Nexus Music

Un studio de musique pour Windows : la façon de travailler de FL Studio (des motifs qu'on assemble), dans une seule fenêtre claire et facile à prendre en main.

https://github.com/user-attachments/assets/a0aef2ed-3375-4c12-99c2-6636c307b0c7

[Télécharger la vidéo en pleine qualité](presentation/Nexus%20Music%20-%20pr%C3%A9sentation.mp4?raw=true) (43 secondes, Full HD, 17 Mo)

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
![Thème clair, en bleu](captures/theme-clair.png)

## Ce que fait l'application

À l'ouverture, l'accueil : les projets enregistrés, avec leur nom et leur image. On les range dans des **dossiers** en les glissant, et on les réunit dans des **albums** dont les titres se glissent dans l'ordre voulu. Sans image choisie, un projet montre le dessin de sa playlist. Clic droit sur un projet, « Ajouter un tag » : un nom et une couleur, affichés à droite de son titre, que la recherche trouve aussi. Une flèche revient à la page d'avant. Le logo en haut à gauche ramène à l'accueil.

Dans un projet, seulement la playlist. Les boutons du bas ouvrent les panneaux : channel rack, piano roll, mixage, bibliothèque, plugins, instruments. Recliquer referme.

Les panneaux se déplacent en glissant leur titre (ou leur bouton) : près d'un bord ils s'y accrochent, ailleurs ils flottent et s'étirent par leurs bords. Double-clic sur le titre : retour à la place d'origine. Les places sont gardées.

- **Channel rack** : un son par ligne, 16 pas par mesure. Volume, position, M (couper), S (isoler), force de chaque pas, swing, remplissage automatique.
- **Piano roll** : poser, déplacer, allonger, couper et copier des notes. Aide aux gammes, accords en un clic, notes des autres sons en gris. La touche H rend le jeu plus humain : on règle le décalage, la force et la durée, sur la sélection ou sur toutes les notes du son.
- **Playlist** : 24 pistes, et autant qu'on veut en plus. Motifs et fichiers audio côte à côte (forme d'onde, volume, fondus, coupe). Clic droit sur un motif : le diviser en un motif par instrument. Boucle sur un passage.
- **Zoom** : la grille s'affine à mesure qu'on zoome, jusqu'à la milliseconde.
- **Micro** : le bouton rouge lance la musique trois secondes avant le curseur ; à l'arrêt, la prise se pose dans la playlist, calée sur ce qu'on entendait.
- **Instruments** : 126 instruments rangés par famille, tous calculés par l'application. Chacun a sa page, avec un clavier (souris, lettres du clavier, clavier MIDI) et ses réglages. Ce qu'on joue pendant l'enregistrement devient un motif dans la playlist.
- **Synthés** : 49 synthés (basses, leads, plucks, claviers, nappes, effets) avec leur page à boutons : quatre macros, filtre que l'on tire à la souris, enveloppe, effets, et un volet « Avancé » pour les oscillateurs et le mouvement. On tourne pendant que ça joue.
- **Plugins** : les effets VST3 (64 bits) installés sur l'ordinateur se glissent sur une piste de la playlist, qui les applique à tout ce qu'elle joue. Chacun tourne dans son propre programme : s'il plante, la musique continue. Un son que l'on tire hors de la fenêtre d'un plugin (le « Drag to DAW » de VOX FX, par exemple) se pose sur une piste ou dans le channel rack ; si le fichier dit d'où il vient dans le morceau, il s'y colle. Les instruments VST ne sont pas pris en charge.
- **Automations** : clic droit sur un bouton (mixage, channel rack, instrument, synthé, plugin, volume général), « Créer une automation ». Une courbe se pose dans la playlist et tourne le bouton pendant la lecture, comme à l'export. Clic : ajouter un point ; tirer le milieu d'un trait : le plier ; double-clic : enlever un point ; le titre déplace le clip.
- **Table de mixage** : une colonne par son, une par piste audio, et le Master.
- **Bibliothèque** : les sons intégrés et ceux des dossiers de l'ordinateur, rangés par genre d'après leur nom. Import de drum packs (dossier ou `.zip`), filtres par style, recherche, écoute aux flèches, tempo et tonalité affichés. Un son se glisse sur une ligne du channel rack (il la remplace), à côté (il s'ajoute) ou sur une piste. Au premier lancement, `Documents\FL` est ajouté s'il existe.
- **Paramètres** : thème clair ou sombre, couleur au choix, langue (français ou anglais), sortie et entrée son (on s'entend pendant l'essai du micro), débits, clavier MIDI.
- Les sons de l'ordinateur ne sont jamais modifiés ; ceux que l'on utilise sont copiés dans le projet.
- **Export** : le morceau, ou le passage en boucle, en WAV (24 bits) ou en MP3 (320 kbit/s). Il est calculé plus vite qu'en direct, avec les plugins et le mixage, exactement comme à l'écoute. Menu du projet, en haut à gauche.
- Annuler et refaire, projets `.nxm` (sons compris), sauvegarde automatique. À la fermeture, l'application propose d'enregistrer ce qui ne l'est pas.

## Raccourcis

| Touche | Effet |
| --- | --- |
| Espace | Lecture ou pause |
| R | Enregistrer, puis arrêter et poser la prise |
| L | Passer de Motif à Morceau |
| F5 | La playlist seule |
| F6, F7, F9 | Channel rack, piano roll, mixage |
| F8, F10, F12 | Bibliothèque, plugins, instruments |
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

## Travailler sur le projet

Il faut [Node.js](https://nodejs.org) 22 ou plus récent.

```
npm install
npm run demarrer     # ouvre l'application
npm run hote         # compile les programmes des plugins et du MP3 (outils C++ de Visual Studio)
npm run essais       # essais complets, sans fenêtre ni son
npm run fabriquer    # crée Application/Nexus Music.exe
```

`node node_modules/electron/cli.js outils/raccourci.cjs` ajoute l’application au menu Démarrer.
