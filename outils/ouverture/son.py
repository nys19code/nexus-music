"""Le son de l'ouverture de Nexus Music, entièrement calculé ici (aucun son repris) : cinq notes, un kick, un clap, puis l'écran s'ouvre.
   python outils/ouverture/son.py    ->  app/son/ouverture.mp3   (il faut NumPy et FFmpeg)
   Les instants NOTES, KICK, CLAP et DEPART sont ceux de app/js/ouverture.js."""
import os, subprocess
import numpy as np
SR, NOTES, KICK, CLAP, DEPART, DUREE = 48000, (.060, .164, .268, .372, .476), .684, 1.101, 1.518, 4.1
rng = np.random.default_rng(7); N = int(DUREE * SR)
sec, salle = np.zeros((N, 2)), np.zeros((N, 2))
t_ = lambda d: np.arange(int(d * SR)) / SR
hz = lambda m: 440 * 2 ** ((m - 69) / 12)

def bande(x, bas, haut):
    f, X = np.fft.rfftfreq(len(x), 1 / SR), np.fft.rfft(x, axis=0)
    g = 1 / np.sqrt(1 + (f / haut) ** 6) * (1 - 1 / np.sqrt(1 + (f / max(bas, 1)) ** 6))
    return np.fft.irfft(X * (g[:, None] if x.ndim == 2 else g), len(x), axis=0)
def bords(x, a=.001, r=.02):
    a, r = int(a * SR) + 1, min(int(r * SR) + 1, len(x)); x = x.copy(); s = (-1, 1) if x.ndim == 2 else -1
    x[:a] *= np.linspace(0, 1, a).reshape(s); x[-r:] *= np.linspace(1, 0, r).reshape(s); return x
def pose(x, quand, vol=1., echo=0., cote=0.):
    if x.ndim == 1: x = np.stack([x * np.sqrt((1 - cote) / 2), x * np.sqrt((1 + cote) / 2)], 1) * np.sqrt(2)
    i = int(quand * SR); n = min(len(x), N - i); sec[i:i + n] += x[:n] * vol; salle[i:i + n] += x[:n] * vol * echo

def corde(m, d=.9):                                    # une note pincée, claire : l'aigu s'éteint avant le grave
    t = t_(d); x = sum(np.sin(2 * np.pi * hz(m) * h * t * (1 + .00012 * h * h)) / h ** 1.25 * np.exp(-t * (4.2 + 2.6 * h)) for h in range(1, 12))
    return bords(x + bande(rng.normal(size=len(t)), 2500, 9000) * np.exp(-t * 420) * .5, .0008, .1)
def kick(d=.62, f0=190, f1=47, k=6.5):
    t = t_(d); x = np.tanh(2.1 * np.sin(2 * np.pi * np.cumsum(f1 + (f0 - f1) * np.exp(-t * 30)) / SR) * np.exp(-t * k))
    return bords(x + bande(rng.normal(size=len(t)), 1500, 8000) * np.exp(-t * 500) * .55, .0005, .15)
def clap():
    t = t_(.34); e = sum(np.where(t >= x, np.exp(-(t - x) * k), 0) * v for x, k, v in ((0, 260, .7), (.011, 260, .8), (.021, 240, .8), (.031, 17, 1)))
    return bords(np.stack([bande(rng.normal(size=len(t)), 850, 7000) for _ in 'gd'], 1) * e[:, None], .0005, .08)
def charley(d=.05, k=95): t = t_(d); return bords(bande(rng.normal(size=len(t)), 7500, 16000) * np.exp(-t * k), .0004, .01)
def souffle(d, f0, f1, forme):
    t = t_(d); k = t / d; n = rng.normal(size=(len(t), 2)); out = np.zeros_like(n)
    for i, f in enumerate(np.geomspace(f0, f1, 12)): out += bande(n, f * .6, f * 1.6) * np.clip(1 - abs(k * 11 - i) / 1.3, 0, 1)[:, None]
    return bords(out * forme(k)[:, None], .004, .02)
def nappe(notes, d, attaque, chute, brillant):         # plusieurs dents de scie légèrement désaccordées, dont l'aigu se referme
    t = t_(d); out = np.zeros((len(t), 2))
    for m in notes:
        for de, p in ((-.11, .1), (-.05, .7), (0, .5), (.05, .3), (.11, .9)):
            f = hz(m + de); s = np.zeros(len(t))
            for h in range(1, int(min(28, 12000 / f)) + 1): s += np.sin(2 * np.pi * f * h * t + rng.random() * 6.28) / h * np.exp(-t * h * brillant) * (1 / (1 + (h * f / 4200) ** 2))
            out += np.stack([s * np.sqrt(1 - p), s * np.sqrt(p)], 1)
    return bords(out * (np.clip(t / attaque, 0, 1) * np.exp(-t * chute))[:, None], .002, .5) / len(notes) / 2.2
def basse(m, d, k):
    t = t_(d); return bords(np.tanh(1.5 * (np.sin(2 * np.pi * hz(m) * t) + .28 * np.sin(4 * np.pi * hz(m) * t))) * np.exp(-t * k), .004, .2)

for i, (quand, m) in enumerate(zip(NOTES, (62, 66, 69, 73, 78))): pose(corde(m), quand - .003, .30 + .02 * i, .55, (i - 2) * .22)   # une note par barre
pose(souffle(.2, 400, 2400, lambda k: k ** 2.2), KICK - .205, .16, .2)                                                            # les jambes arrivent
pose(kick(), KICK - .002, .95, .06); pose(basse(38, .8, 3.2), KICK, .34); pose(nappe((62, 66, 69, 73), .85, .004, 4.6, .28), KICK, .62, .45)
pose(clap(), CLAP - .003, .34, .4); pose(nappe((62, 66, 69, 76), .5, .004, 7, .4), CLAP, .34, .4)
for i in range(8): pose(charley(), KICK + i * .10417, (.10, .05, .085, .05)[i % 4], .1, .25 if i % 2 else -.25)
pose(souffle(DEPART - CLAP + .02, 500, 9000, lambda k: k ** 2.6), CLAP, .30, .3)                                                   # l'élan
pose(kick(.9, 210, 41, 4.2), DEPART - .002, 1., .08); pose(basse(38, 2.3, 1.5), DEPART, .42)                                       # le départ
pose(nappe((50, 57, 62, 66, 69, 73, 76), 2.5, .006, 1.35, .11), DEPART, 1.15, .75)
pose(souffle(1.0, 900, 11000, lambda k: np.where(k < .3, (k / .3) ** 1.2, ((1 - k) / .7) ** 1.8)), DEPART, .24, .5)                # l'égaliseur s'étend, puis l'écran s'ouvre
for i, m in enumerate((74, 78, 81, 85, 88, 90)): pose(corde(m, 1.2), DEPART + .06 + i * .0521, .13 - .008 * i, .9, (-1) ** i * (.25 + .1 * i))

L = int(1.7 * SR); ir = bande(rng.normal(size=(L, 2)) * np.exp(-np.arange(L) / SR * 3.9)[:, None], 240, 7000); ir[:int(.011 * SR)] = 0; ir /= np.sqrt((ir ** 2).sum(0))
F = 2 ** int(np.ceil(np.log2(N + L))); out = sec + .55 * np.fft.irfft(np.fft.rfft(salle, F, axis=0) * np.fft.rfft(ir, F, axis=0), F, axis=0)[:N]
out = np.tanh(bande(out, 28, 17500) * 1.05); out[-int(1.3 * SR):] *= (np.linspace(1, 0, int(1.3 * SR)) ** 1.6)[:, None]; out *= .72 / abs(out).max()
dest = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'app', 'son', 'ouverture.mp3'); os.makedirs(os.path.dirname(dest), exist_ok=True)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '192k', dest], input=(out * 32767).astype('<i2').tobytes(), check=True)
print(os.path.getsize(dest) // 1024, 'Ko ; niveau par dixième de seconde :', ' '.join(f'{20 * np.log10(np.sqrt((out[i:i + SR // 10] ** 2).mean()) + 1e-6):.0f}' for i in range(0, N, SR // 10)))
