// Ajoute Nexus Music au menu Démarrer. À lancer depuis un terminal Windows : node node_modules/electron/cli.js outils/raccourci.cjs
const { app, shell } = require('electron'), fs = require('fs'), path = require('path');
const dossier = path.join(__dirname, '..', 'Application'), exe = path.join(dossier, 'Nexus Music.exe'), lien = path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Nexus Music.lnk');
app.whenReady().then(() => {
  if (!fs.existsSync(exe)) { console.log('Application introuvable : lance d’abord npm run fabriquer'); return app.exit(1); }
  const ok = shell.writeShortcutLink(lien, { target: exe, cwd: dossier, icon: exe, iconIndex: 0, description: 'Nexus Music' });
  console.log(ok ? `OK ${lien} -> ${shell.readShortcutLink(lien).target}` : 'Raccourci impossible'); app.exit(ok ? 0 : 1);
});
