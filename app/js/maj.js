// Mise à jour : à chaque ouverture, et sur demande depuis l'accueil ou les paramètres. Un clic suffit : téléchargement, installation, réouverture.
import { $, creer } from './ui.js';
import { langueActive, nombre, t } from './langue.js';

const maj = window.pont?.maj, ERREURS = {
  reseau: 'GitHub ne répond pas. Vérifie ta connexion à Internet, puis réessaie.', abime: 'Le fichier reçu est abîmé. Réessaie.', place: 'Il n’y a plus assez de place sur le disque.', applications: 'Glisse d’abord Nexus Music dans ton dossier Applications, puis ouvre-le depuis là.',
  droits: 'Nexus Music n’a pas le droit de se remplacer ici. Télécharge la nouvelle version, puis installe-la par-dessus.', atelier: 'Cette copie de travail ne se met pas à jour toute seule.',
};
let suivre = null; maj?.suivre((x) => suivre?.(x));

function montrer(nouvelle) { const b = $('#maj-maison'); if (!b) return; b.classList.toggle('neuve', !!nouvelle); b.querySelector('span').textContent = nouvelle ? t('Version {n} disponible', { n: nouvelle }) : t('Mises à jour'); }
/** La même petite fenêtre, de la recherche à l'installation. */
function fenetre(trouve) {
  if (!maj || $('.maj[open]')) return; const d = creer('dialog', { class: 'dialogue maj' }); let encours = false;
  const page = (titre, corps, ...boutons) => { d.replaceChildren(creer('h2', {}, titre), ...corps, creer('div', { class: 'boutons' }, ...boutons)); (d.querySelector('.principal') ?? d.querySelector('.boutons button'))?.focus(); }, mot = (x) => creer('p', { role: 'status' }, x), bouton = (nom, faire, principal) => creer('button', { class: principal ? 'principal' : 'petit', onclick: faire }, nom), fermer = () => d.close();
  const rate = (r, encore) => page(t('Mise à jour impossible'), [mot(t(ERREURS[r.erreur] ?? ERREURS.reseau))], bouton(t('Fermer'), fermer), r.erreur === 'droits' ? bouton(t('Ouvrir la page de téléchargement'), () => { maj.page(); fermer(); }, true) : bouton(t('Réessayer'), encore, true));
  const proposer = (r) => page(t('Nexus Music {n} est disponible', { n: r.version }), [mot(t('Tu as la version {n}. La mise à jour pèse {m} Mo. Tes projets, tes sons et tes réglages sont gardés.', { n: r.installee, m: nombre(Math.max(1, Math.round(r.taille / 1048576))) }))], bouton(t('Plus tard'), fermer), bouton(t('Mettre à jour'), installer, true));
  async function chercher() {
    page(t('Recherche d’une mise à jour…'), [mot(t('Un instant.'))], bouton(t('Annuler'), fermer)); const r = await maj.chercher(); if (!d.open) return; if (r.erreur) return rate(r, chercher); montrer(r.nouvelle ? r.version : null);
    if (r.nouvelle) proposer(r); else page(t('Nexus Music est à jour'), [mot(t('Vous possédez déjà la version la plus récente de Nexus Music.')), creer('small', {}, t('Version {n}', { n: r.installee }))], bouton(t('OK'), fermer, true));
  }
  async function installer() {
    const barre = creer('i'), jauge = creer('div', { class: 'avancement', role: 'progressbar', 'aria-label': t('Avancement'), 'aria-valuemin': 0, 'aria-valuemax': 100 }, barre), etape = mot(t('Téléchargement…')), stop = bouton(t('Annuler'), () => { stop.disabled = true; maj.annuler(); }); page(t('Mise à jour en cours…'), [jauge, etape], stop); encours = true;
    suivre = (x) => { barre.style.transform = `scaleX(${x})`; jauge.setAttribute('aria-valuenow', Math.round(x * 100)); etape.textContent = x < 1 ? t('Téléchargement : {n} %', { n: Math.round(x * 100) }) : t('Vérification…'); if (x === 1) stop.disabled = true; };
    const r = await maj.installer(); encours = false; suivre = null; if (r.erreur === 'annule') return fermer(); if (r.erreur) return rate(r, installer); etape.textContent = t('Nexus Music se ferme, puis se rouvre à jour.'); setTimeout(() => { fermer(); maj.relancer(langueActive()); }, 700);
  }
  d.addEventListener('cancel', (e) => { if (encours) e.preventDefault(); }); d.addEventListener('close', () => d.remove()); document.body.append(d); d.showModal(); if (trouve) proposer(trouve); else chercher();
}
export const mettreAJour = () => fenetre();
/** À l'ouverture : sans rien dire si tout est à jour ou s'il n'y a pas d'Internet. */
export async function verifierAuDepart(libre) { if (!maj) return; montrer(null); const r = await maj.chercher(); if (!r.nouvelle) return; montrer(r.version); if (libre() && !$('dialog[open]')) fenetre(r); }
export const traduireMaj = () => { const b = $('#maj-maison'); if (b && !b.classList.contains('neuve')) montrer(null); };
