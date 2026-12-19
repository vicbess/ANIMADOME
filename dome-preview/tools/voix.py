# Suit les « voix » d'un mix directement sur l'audio (sans pistes séparées) et écrit <mix>/voix.js :
#   mel  : hauteur (0..1, 130 à 1050 Hz, échelle des notes) et force de la mélodie tenue (saxophone, flûte, orgue...)
#   drone: force du bourdon grave harmonique (didgeridoo), ins : force des insectes (aigus continus)
#   calls: chants d'oiseaux [début, durée, hauteur de départ, hauteur d'arrivée (0..1, 1,8 à 9 kHz), force]
#   python voix.py <dossier_mix>      (avec audio-analysis\venv)
import sys, os, json, subprocess
import numpy as np
from scipy.ndimage import median_filter, gaussian_filter1d

mix = os.path.abspath(sys.argv[1])
cfg = json.load(open(os.path.join(mix, 'mix.json'), encoding='utf-8-sig'))
SR = 22050; HOP = 441; N = 2048   # 50 images/s
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', os.path.join(mix, cfg['audio']), '-ac', '1', '-ar', str(SR), '-f', 's16le', '-'], capture_output=True, check=True).stdout
y = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768
win = np.hanning(N).astype(np.float32); nf = (len(y) - N) // HOP
fr = np.fft.rfftfreq(N, 1 / SR)
NB = 73; f0 = 130 * 2 ** (np.arange(NB) / 24)          # 3 octaves par quarts de ton
W = np.zeros((NB, len(fr)), np.float32)                # somme harmonique
for i, f in enumerate(f0):
    for h, a in ((1, 1), (2, .8), (3, .6), (4, .4), (5, .3)):
        W[i] += a * np.exp(-.5 * ((fr - f * h) / 8) ** 2)
    W[i] -= .35 * np.exp(-.5 * ((fr - f * .5) / 8) ** 2)
hb = (fr >= 1800) & (fr <= 9000); hf = fr[hb]
mel = np.zeros((nf, NB), np.float32); bt = np.zeros(nf); bp = np.zeros(nf); bs = np.zeros(nf); dr = np.zeros(nf); ins = np.zeros(nf); wide = np.zeros(nf)
B = 2000
for s in range(0, nf, B):
    e = min(nf, s + B); idx = np.arange(N)[None] + HOP * np.arange(s, e)[:, None]
    S = np.abs(np.fft.rfft(y[idx] * win, axis=1)).astype(np.float32)
    L = np.sqrt(S); med = median_filter(L[:, :220], size=(1, 31)); pk = np.maximum(0, L[:, :220] - med * 1.3)
    mel[s:e] = np.maximum(0, pk @ W[:, :220].T)
    H = S[:, hb]; m = H.argmax(1); bp[s:e] = hf[m]; pkv = H.max(1); md = np.median(H, axis=1) + 1e-4
    bs[s:e] = pkv; bt[s:e] = pkv / md                  # hauteur et pureté du pic aigu
    dr[s:e] = np.sqrt((S[:, (fr > 50) & (fr < 190)] ** 2).sum(1)); ins[s:e] = np.percentile(S[:, fr > 5200], 60, axis=1); wide[s:e] = S.sum(1)
# mélodie : pic le plus stable (lissage 0,14 s puis Viterbi), les percussions sont écartées car trop brèves
M = gaussian_filter1d(median_filter(mel, size=(13, 1)), 3, axis=0)
nrm = np.maximum(M.max(1, keepdims=True), np.percentile(M.max(1), 30)); C = M / nrm
dp = C[0].copy(); bk = np.zeros((nf, NB), np.int16); J = np.arange(NB); pen = .045 * np.minimum(np.abs(J[:, None] - J[None]), 14)
for t in range(1, nf):
    q = dp[None] - pen; b = q.argmax(1); bk[t] = b; dp = q[J, b] + C[t]
p = np.zeros(nf, int); p[-1] = dp.argmax()
for t in range(nf - 1, 0, -1): p[t - 1] = bk[t, p[t]]
amp = M[np.arange(nf), p]
loc = gaussian_filter1d(amp, 50 * 20); amp = np.clip(amp / np.maximum(np.percentile(amp, 97) * .35, loc * 2.2), 0, 1)
# bourdon et insectes : partie tenue seulement (minimum glissant), calée sur le 95e centile
def held(x, w):
    k = np.stack([np.roll(x, j) for j in range(0, w, max(1, w // 12))]); return gaussian_filter1d(np.percentile(k, 25, axis=0), w / 2)
D = held(dr, 30); D = np.clip(D / np.percentile(D, 80), 0, 1); I = held(ins, 60); I = np.clip(np.sqrt(I / np.percentile(I, 97)), 0, 1)
# chants : suites d'images au pic aigu net (pureté) et continu
ref = gaussian_filter1d(bs, 50 * 8); ok = (bt > 14) & (bs > .55 * ref) & (bs > np.percentile(bs, 12))
calls = []; t = 0
while t < nf:
    if not ok[t]: t += 1; continue
    a = t; last = t; t += 1
    while t < nf and t - last <= 2 and t - a < 60:
        if ok[t] and abs(np.log2(bp[t] / bp[last])) < .3: last = t
        elif ok[t] and t - last > 1: break
        t += 1
    if last - a >= 2:
        g = np.arange(a, last + 1)[ok[a:last + 1]]; n3 = max(1, len(g) // 3)
        z = lambda f: float(np.clip(np.log2(f / 1800) / np.log2(5), 0, 1))
        calls.append([a * HOP / SR, (last - a + 1) * HOP / SR, z(np.median(bp[g[:n3]])), z(np.median(bp[g[-n3:]])), float(bs[a:last + 1].max() / ref[a])])
    t = last + 1
s = np.array([c[4] for c in calls]); hi = np.percentile(s, 97)
calls = [[round(c[0] + N / 2 / SR, 2), round(c[1], 2), round(c[2], 2), round(c[3], 2), round(min(1., c[4] / hi), 2)] for c in calls]
AL = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_'
def enc(x, st): v = x[::st]; return ''.join(AL[int(k)] for k in np.clip(np.round(v * 63), 0, 63))
off = int(round(N / 2 / HOP)); sh = lambda x: np.concatenate([np.full(off, x[0]), x])
o = dict(v=1, hop=.1, pitch=enc(sh(p / (NB - 1)), 5), amp=enc(sh(gaussian_filter1d(amp, 3)), 5), drone=enc(sh(D), 5), ins=enc(sh(I), 5), calls=calls)
open(os.path.join(mix, 'voix.js'), 'w', encoding='utf-8').write('window.VOIX=' + json.dumps(o, separators=(',', ':')) + ';')
print('ok', nf / 50, 's,', len(calls), 'chants')
d = [float(x) for x in sys.argv[2:]]
for a, b in zip(d[::2], d[1::2]):
    print('== %d:%02d' % (a // 60, a % 60))
    for k in np.arange(a, b, 6):
        i, j = int(k * 50), min(nf, int((k + 6) * 50)); c = [x for x in calls if k <= x[0] < k + 6]
        print('%d:%02d mel %s amp %.2f drone %.2f ins %.2f chants %d forts %d' % (k // 60, k % 60, ' '.join('%2d' % p[q] for q in range(i, j, 25)), amp[i:j].mean(), D[i:j].mean(), I[i:j].mean(), len(c), sum(x[4] > .5 for x in c)))
