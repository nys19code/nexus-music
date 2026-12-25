// Couleurs posées sur un texte : des passages [début, fin[ qui ne se chevauchent jamais, et qui suivent leurs mots quand le texte change.

/** Remet des passages en ordre : dans le texte, triés, sans chevauchement, ceux de même couleur réunis. */
export function rangerMarques(marques, longueur) {
  const l = [];
  for (const m of [...marques].sort((x, y) => x.a - y.a)) {
    const a = Math.max(0, l.at(-1)?.b ?? 0, m.a), b = Math.min(longueur, m.b); if (b <= a) continue;
    if (l.length && l.at(-1).b === a && l.at(-1).c === m.c) l.at(-1).b = b; else l.push({ a, b, c: m.c });
  }
  return l;
}
/** Colorie un passage ; une couleur nulle l'efface. */
export function colorier(marques, a, b, c, longueur) {
  const l = []; for (const m of marques) { if (m.a < a) l.push({ ...m, b: Math.min(m.b, a) }); if (m.b > b) l.push({ ...m, a: Math.max(m.a, b) }); } if (c) l.push({ a, b, c }); return rangerMarques(l, longueur);
}
/** Le texte a changé, le curseur est maintenant à `curseur` : les couleurs restent sur leurs mots. */
export function suivreTexte(marques, avant, apres, curseur) {
  let s = 0; while (s < apres.length - curseur && s < avant.length && avant[avant.length - 1 - s] === apres[apres.length - 1 - s]) s++;
  let p = 0; const max = Math.min(avant.length, apres.length) - s; while (p < max && avant[p] === apres[p]) p++;
  const fin = avant.length - s, ecart = apres.length - avant.length, neuf = apres.length - s; // [p, fin[ est devenu [p, neuf[
  return rangerMarques(marques.map((m) => ({ a: m.a < p ? m.a : m.a >= fin ? m.a + ecart : neuf, b: m.b <= p ? m.b : m.b >= fin ? m.b + ecart : p, c: m.c })), apres.length);
}
/** Le mot sous le curseur, ou rien. */
export function motSous(texte, i) {
  const debut = texte.lastIndexOf('\n', i - 1) + 1, bout = texte.indexOf('\n', i), ligne = texte.slice(debut, bout < 0 ? undefined : bout), mots = [...new Intl.Segmenter(undefined, { granularity: 'word' }).segment(ligne)].filter((x) => x.isWordLike);
  const m = mots.find((x) => i - debut >= x.index && i - debut <= x.index + x.segment.length); return m ? [debut + m.index, debut + m.index + m.segment.length] : null;
}
