// Seules ces fonctions passent de la page à Windows.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('pont', {
  enregistrer: (p) => ipcRenderer.invoke('projet:enregistrer', p),
  ouvrir: (p) => ipcRenderer.invoke('projet:ouvrir', p),
  lireSession: () => ipcRenderer.invoke('session:lire'),
  ecrireSession: (c) => ipcRenderer.invoke('session:ecrire', c),
  lireSon: (id) => ipcRenderer.invoke('son:lire', id),
  ecrireSon: (id, octets) => ipcRenderer.invoke('son:ecrire', id, octets),
  rangerSons: (gardes) => ipcRenderer.invoke('son:ranger', gardes),
  avantFermeture: (fn) => ipcRenderer.on('avant-fermeture', async () => { try { await fn(); } finally { ipcRenderer.send('ferme'); } }),
  pleinEcran: () => ipcRenderer.send('plein-ecran'),
});
