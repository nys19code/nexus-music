// Le temps se lit en minutes et secondes : 1:02, jamais 62 secondes.
export function enTemps(s, decimales = 0) {
  const k = 10 ** decimales, n = Math.floor(Math.max(0, s) * k + 1e-6), total = Math.floor(n / k), h = Math.floor(total / 3600), m = Math.floor(total / 60) % 60, deux = (v) => String(v).padStart(2, '0');
  return `${h ? `${h}:${deux(m)}` : m}:${deux(total % 60)}${decimales ? `.${String(n % k).padStart(decimales, '0')}` : ''}`;
}
