// Refait les images du README avec le morceau d'exemple : npx electron outils/captures.cjs
const path = require('path'), fs = require('fs'), piloter = require('./pilote.cjs'), dossier = path.join(__dirname, '..', 'captures'); fs.mkdirSync(dossier, { recursive: true });
piloter(async (p) => {
  await p.js(`(essai.charger(essai.projetExemple()), document.querySelector('[data-mode=morceau]').click(), essai.moteur.placer(384 * 5.4), 1)`); await p.capture(path.join(dossier, 'playlist.png')); await p.js(`(essai.placer(['rack']), 1)`); await p.attendre(200); await p.capture(path.join(dossier, 'channel-rack.png'));
  await p.js(`(async () => { const { signaler } = await import('./js/modele.js'); essai.etat.motif = essai.etat.projet.motifs[4].id; essai.etat.canal = essai.etat.projet.canaux.find((c) => c.son === 'pluck').id; signaler('motif', 'canal'); essai.moteur.placer(384 * 9.3); essai.placer(['piano']); })()`); await p.attendre(200); await p.capture(path.join(dossier, 'piano-roll.png'));
  await p.js(`(async () => { const { signaler } = await import('./js/modele.js'); essai.etat.motif = essai.etat.projet.motifs[0].id; signaler('motif'); })()`); await p.js(`(essai.placer(['rack', 'biblio']), document.querySelector('[data-rayon=""]').click(), 1)`); await p.attendre(300); await p.capture(path.join(dossier, 'bibliotheque.png'));
});
