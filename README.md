# Nexus Music

Un studio de musique pour Windows : la façon de travailler de FL Studio (des motifs qu'on assemble), dans une seule fenêtre claire et facile à prendre en main.

![La playlist, seule à l'ouverture](captures/playlist.png)
![Channel rack](captures/channel-rack.png)
![Piano roll](captures/piano-roll.png)
![Bibliothèque](captures/bibliotheque.png)

## Ce que fait l'application

À l'ouverture, seulement la playlist. Les boutons du bas ouvrent le channel rack, le piano roll ou la bibliothèque ; recliquer referme.

Les trois panneaux se déplacent en glissant leur titre (ou leur bouton) : près d'un bord ils s'y accrochent, ailleurs ils flottent et s'étirent par leurs bords. Double-clic sur le titre : retour à la place d'origine. Les places sont gardées.

- **Channel rack** : un son par ligne, 16 pas par mesure. Volume, position, M (couper), S (isoler), force de chaque pas, swing, remplissage automatique.
- **Piano roll** : poser, déplacer, allonger, couper et copier des notes. Aide aux gammes, accords en un clic, notes des autres sons en gris.
- **Playlist** : 24 pistes, et autant qu'on veut en plus. Poser les motifs sur des pistes, les répéter en tirant leur bord, les couper, les copier. Boucle sur un passage.
- **Paramètres** : sortie et entrée son, leurs débits, langue (français ou anglais).
- **Bibliothèque** : 73 sons intégrés, calculés par l'application, et tous ceux des dossiers de l'ordinateur que l'on choisit, rangés par genre d'après leur nom. Filtres par style (Jersey, Drill, Boom bap, Trap…) devinés d'après le nom des packs et corrigeables, recherche, écoute aux flèches, tempo et tonalité affichés. Chaque son a un nom unique à l'écran ; les fichiers gardent le leur. Au premier lancement, `Documents\FL` est ajouté s'il existe ; la roue dentée choisit les packs à montrer.
- **Glisser un son** de la bibliothèque dans le channel rack : sur une ligne, il remplace le son en gardant ses notes et ses réglages ; ailleurs, il s'ajoute.
- Les sons de l'ordinateur ne sont jamais modifiés ; ceux que l'on utilise sont copiés dans le projet.
- Annuler et refaire, projets `.nxm` (sons importés compris), sauvegarde automatique.

Pas encore de plugins, de table de mixage, d'enregistrement au micro ni d'export du morceau.

## Raccourcis

| Touche | Effet |
| --- | --- |
| Espace | Lecture ou pause |
| L | Passer de Motif à Morceau |
| F6, F7, F8 | Ouvrir ou fermer le channel rack, le piano roll, la bibliothèque |
| F5 | La playlist seule |
| P, E, D, C | Crayon, sélection, gomme, ciseaux |
| Ctrl + , | Paramètres |
| Clic droit | Effacer |
| Maj + glisser | Copier |
| Ctrl + D | Dupliquer à la suite |
| Ctrl + molette, Alt + molette | Zoom en largeur, en hauteur |
| Alt en glissant | Ignorer la grille |

## Travailler sur le projet

Il faut [Node.js](https://nodejs.org) 22 ou plus récent.

```
npm install
npm run demarrer     # ouvre l'application
npm run essais       # essais complets, sans fenêtre ni son
npm run fabriquer    # crée Application/Nexus Music.exe
```

`node node_modules/electron/cli.js outils/raccourci.cjs` ajoute l’application au menu Démarrer.
