# Nexus Music

Un studio de musique pour Windows : la façon de travailler de FL Studio (des motifs qu'on assemble), dans une seule fenêtre claire et facile à prendre en main.

![Channel rack et playlist](captures/channel-rack.png)
![Piano roll](captures/piano-roll.png)

## Ce que fait l'application

- **Channel rack** : un son par ligne, 16 pas par mesure. Volume, position, M (couper), S (isoler), force de chaque pas, swing, remplissage automatique.
- **Piano roll** : poser, déplacer, allonger, couper et copier des notes. Aide aux gammes, accords en un clic, notes des autres sons en gris.
- **Playlist** : 24 pistes, et autant qu'on veut en plus. Poser les motifs sur des pistes, les répéter en tirant leur bord, les couper, les copier. Boucle sur un passage.
- **Paramètres** : sortie et entrée son, leurs débits, langue (français ou anglais).
- **73 sons intégrés**, calculés par l'application, et import de fichiers audio (glisser-déposer).
- Annuler et refaire, projets `.nxm` (sons importés compris), sauvegarde automatique.

Pas encore de plugins, de table de mixage, d'enregistrement au micro ni d'export du morceau.

## Raccourcis

| Touche | Effet |
| --- | --- |
| Espace | Lecture ou pause |
| L | Passer de Motif à Morceau |
| F5, F6, F7 | Playlist, channel rack, piano roll |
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
