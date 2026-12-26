// Seules ces fonctions passent de la page au système.
const { contextBridge, ipcRenderer, webUtils } = require('electron');
// Chaque effet a deux ports : le son, puis les commandes. Ils partent de la page et passent tels quels à Windows.
addEventListener('message', (e) => { if (e.source === window && e.data?.effet && e.ports.length === 2) ipcRenderer.postMessage('effet:ouvrir', e.data.effet, [...e.ports]); });
contextBridge.exposeInMainWorld('pont', {
  mac: process.platform === 'darwin' || process.argv.includes('--comme-un-mac'),
  depart: { fond: process.argv.find((a) => /^--fond=#[0-9a-f]{6}$/i.test(a))?.slice(7) ?? '#141416', pret: () => ipcRenderer.send('ouverture:prete'), quandVisible: (fn) => ipcRenderer.once('ouverture:visible', () => fn()) },
  enregistrer: (p) => ipcRenderer.invoke('projet:enregistrer', p),
  ouvrir: (p) => ipcRenderer.invoke('projet:ouvrir', p),
  lireProjet: (id) => ipcRenderer.invoke('projet:lire', id),
  accueil: {
    ...Object.fromEntries(['lire', 'ranger', 'creer', 'renommer', 'dupliquer', 'supprimer', 'retirer', 'nettoyer', 'image'].map((n) => [n, (...a) => ipcRenderer.invoke(`accueil:${n}`, ...a)])),
    ecrireImage: (octets) => ipcRenderer.invoke('accueil:image-ecrire', octets), ajouter: (f) => ipcRenderer.invoke('accueil:ajouter', webUtils.getPathForFile(f)), montrer: (id) => ipcRenderer.send('accueil:montrer', id),
  },
  lireSession: () => ipcRenderer.invoke('session:lire'),
  ecrireSession: (c) => ipcRenderer.invoke('session:ecrire', c),
  lireSon: (id) => ipcRenderer.invoke('son:lire', id),
  ecrireSon: (id, octets) => ipcRenderer.invoke('son:ecrire', id, octets),
  bibliotheque: { lire: () => ipcRenderer.invoke('biblio:lire'), ajouter: (p) => ipcRenderer.invoke('biblio:ajouter', p), retirer: (d) => ipcRenderer.invoke('biblio:retirer', d), son: (d, rel) => ipcRenderer.invoke('biblio:son', d, rel), importerPack: (p) => ipcRenderer.invoke('biblio:pack', p), packDepose: (f) => ipcRenderer.invoke('biblio:pack-depose', webUtils.getPathForFile(f)) },
  effets: { lire: () => ipcRenderer.invoke('effets:lire'), classer: () => ipcRenderer.invoke('effets:classer'), image: (cle) => ipcRenderer.invoke('effets:image', cle), importer: (p) => ipcRenderer.invoke('effets:importer', p), deposer: (f) => ipcRenderer.invoke('effets:deposer', webUtils.getPathForFile(f)), jeter: (cle) => ipcRenderer.invoke('effets:jeter', cle) },
  instruments: { lire: () => ipcRenderer.invoke('instruments:lire'), son: (f) => ipcRenderer.invoke('instruments:son', f), importer: (p) => ipcRenderer.invoke('instruments:importer', p), deposer: (f) => ipcRenderer.invoke('instruments:deposer', webUtils.getPathForFile(f)), jeter: (nom) => ipcRenderer.invoke('instruments:jeter', nom), modele: (nom) => ipcRenderer.invoke('instruments:modele', nom) },
  perso: { lire: () => ipcRenderer.invoke('perso:lire'), ouvrir: (nom) => ipcRenderer.send('perso:ouvrir', nom) },
  export: { choisir: (p) => ipcRenderer.invoke('export:choisir', p), ecrire: (octets, debit) => ipcRenderer.invoke('export:ecrire', octets, debit), montrer: () => ipcRenderer.send('export:montrer') },
  maj: { chercher: () => ipcRenderer.invoke('maj:chercher'), installer: () => ipcRenderer.invoke('maj:installer'), annuler: () => ipcRenderer.send('maj:annuler'), relancer: (langue) => ipcRenderer.send('maj:relancer', langue), page: () => ipcRenderer.send('maj:page'), suivre: (fn) => ipcRenderer.on('maj:avance', (_, x) => fn(x)) },
  theme: (t) => ipcRenderer.send('theme', t),
  rangerSons: (gardes) => ipcRenderer.invoke('son:ranger', gardes),
  /** `fn` répond faux pour rester ouvert. Windows sait tout de suite que la page s'en occupe : elle peut alors prendre le temps de poser une question. */
  avantFermeture: (fn) => { let encours = false; ipcRenderer.on('avant-fermeture', async () => { ipcRenderer.send('fermeture:vue'); if (encours) return; encours = true; let oui = true; try { oui = (await fn()) !== false; } catch (e) { console.error(e); } encours = false; ipcRenderer.send('fermeture:reponse', oui); }); },
  pleinEcran: () => ipcRenderer.send('plein-ecran'),
});
