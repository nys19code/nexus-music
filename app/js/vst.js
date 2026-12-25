// Les plugins VST3 trouvés sur l'ordinateur, rangés tout seuls : les instruments dans « Instruments », les effets dans « Plugins ». Leur image est faite une fois, puis gardée.
import { inscrireSon, sonParId, VST } from './sons.js';
import { signaler, COULEURS } from './modele.js';
import { creer, icone } from './ui.js';

const pont = window.pont?.effets;
export const vst = { plugins: [], pret: true, lu: false };
/** Un plugin dont on ne sait pas encore ce qu'il est attend d'être classé avant de se montrer. */
export const effetsVst = () => vst.plugins.filter((p) => p.instrument === false), instrumentsVst = () => vst.plugins.filter((p) => p.instrument);
export const vstPresent = (cle) => vst.plugins.some((p) => p.cle === cle);
const teinte = (nom) => COULEURS[[...nom].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % COULEURS.length];
/** Retient la liste et rend les instruments jouables. */
export function rangerVst(r) {
  if (!r) return; vst.plugins = r.plugins; vst.pret = r.pret ?? vst.pret; vst.lu = true;
  for (const p of instrumentsVst()) { const id = `vst:${p.cle}`; if (!sonParId(id)) inscrireSon({ id, nom: p.nom, famille: VST, element: null, sorte: 'vst', synthe: false, couleur: teinte(p.nom), octave: 0, vst: { plugin: p.cle, nom: p.nom } }); }
  signaler('vst');
}
/** Relit la liste, puis classe ce qui est nouveau : seule la première fois prend un peu de temps. */
export async function lireVst() {
  try { const r = await pont?.lire(); rangerVst(r); if (r?.plugins.some((p) => p.instrument === null)) rangerVst(await pont.classer()); } catch (e) { console.error(e); } if (!vst.lu) { vst.lu = true; signaler('vst'); }
}

const images = new Map();
export const oublierImage = (cle) => images.delete(cle);
const image = (cle) => { if (!images.has(cle)) images.set(cle, (pont?.image(cle) ?? Promise.resolve(null)).then((o) => (o ? URL.createObjectURL(new Blob([o])) : null), () => null)); return images.get(cle); };
export function vignette(cle) {
  const boite = creer('i', { class: 'vignette attend', html: icone('plugins') });
  image(cle).then((u) => { boite.classList.remove('attend'); if (u) boite.replaceChildren(creer('img', { src: u, alt: '', draggable: 'false' })); }); return boite;
}
