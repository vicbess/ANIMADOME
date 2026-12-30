# Direction gauche / droite de chaque son, mesurée sur la stéréo -> <mix>/positions.js (window.POS), lu par la page (sonDir) :
# une animation peut ainsi naître du côté d'où vient son son. Valable pour tout mix ; s'il manque des pistes, on mesure ce qui existe.
#   python positions.py <dossier_mix> [--piste <nom>] [--stems <dossier drums/bass/vocals/other.wav>] [--pistes <dossier>]   (--pistes : où retrouver les audios déjà analysés, une fois leurs copies effacées ; avec audio-analysis\venv)
#   src   : une direction toutes les 0,1 s. Stems : drums bass vocals other guitar piano wind reverb ; bandes du mix entier : low lowmid mid high ;
#           pistes séparées de l'auteur : leur nom de fichier. Caractère '0' = silence, sinon (index - 32) / 31 : -1 gauche, 0 centre, +1 droite.
#   calls : direction et origine de chaque chant de voix.js (mesurés sur les fréquences du chant seulement) ; une piste séparée de l'auteur qui porte le chant passe avant les stems.
import sys, os, json, glob, subprocess, datetime
import numpy as np, soundfile as sf
from scipy.ndimage import gaussian_filter1d

AL = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_'
NOMS = {'batterie': 'drums', 'basse': 'bass', 'voix': 'vocals', 'guitare': 'guitar', 'piano': 'piano', 'reste': 'rest', 'vents': 'wind', 'reverb': 'reverb',
        'drums': 'drums', 'bass': 'bass', 'vocals': 'vocals', 'other': 'other'}
BANDES = {'low': (30, 250), 'lowmid': (250, 900), 'mid': (900, 2500), 'high': (2500, 10000)}
EXT = ('.wav', '.flac', '.mp3', '.ogg', '.aif', '.aiff', '.m4a')

def duree(f):
    try: return sf.info(f).duration
    except Exception: return float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], capture_output=True, text=True).stdout or 0)

def lire(f, sr=24000):   # lecture par blocs de 60 s à 24 kHz (assez pour les oiseaux), sans charger le fichier entier
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-nostdin', '-i', f, '-ac', '2', '-ar', str(sr), '-f', 'f32le', '-'], stdout=subprocess.PIPE)
    while True:
        b = p.stdout.read(sr * 60 * 8)
        if not b: break
        yield np.frombuffer(b[:len(b) // 8 * 8], np.float32).reshape(-1, 2)
    p.wait()

def energies(f, bandes, sr=24000):   # énergie gauche et droite par pas de 0,1 s dans chaque bande
    h = sr // 10; fr = np.fft.rfftfreq(h, 1 / sr); M = np.array([(fr >= a) & (fr < b) for a, b in bandes], np.float32); out = []
    for y in lire(f, sr):
        n = -(-len(y) // h); y = np.pad(y, ((0, n * h - len(y)), (0, 0))).reshape(n, h, 2) * np.hanning(h)[None, :, None]
        out.append(np.einsum('tfc,bf->tbc', np.abs(np.fft.rfft(y, axis=1)) ** 2, M))
    return np.concatenate(out)   # (temps, bande, canal)

def pan(L, R): return (np.sqrt(R) - np.sqrt(L)) / (np.sqrt(R) + np.sqrt(L) + 1e-12)

def code(E, n):   # lissage de 0,15 s pondéré par l'énergie : un instant fort compte plus qu'un instant faible
    E = np.pad(E[:n], ((0, max(0, n - len(E))), (0, 0))); t = E.sum(1); seuil = max(np.percentile(t, 98) * 1e-4, 1e-7)
    G = gaussian_filter1d(E.astype(np.float64), 1.5, axis=0); p = pan(G[:, 0], G[:, 1])
    i = np.where(gaussian_filter1d(t.astype(np.float64), 1.5) > seuil, np.clip(np.round(32 + 31 * p), 1, 63), 0).astype(int)
    v = p[i > 0]; print('    actif %3.0f %%, sur un côté (> 3 dB) %3.0f %% du temps actif, médiane %+.2f' % (100 * (i > 0).mean(), 100 * (abs(v) > .17).mean() if len(v) else 0, np.median(v) if len(v) else 0))
    return ''.join(AL[k] for k in i)

def chants(calls, fichiers, solos=(), sr=24000):   # chaque chant : fréquences du chant dans le mix, puis où elles sont les plus fortes parmi les stems
    N = 2048; fr = np.fft.rfftfreq(N, 1 / sr); w = np.hanning(N); nc = len(calls); EM = np.full(nc, np.inf); bins = [None] * nc; P = np.zeros(nc); noms = [k for k in fichiers if k != 'mix']; best = np.zeros((nc, len(noms)))
    for nom, fs in fichiers.items():
        flux = [lire(f, sr) for f in fs]; off = 0; reste = np.zeros((0, 2)); j = 0
        while True:
            y = [next(q, None) for q in flux]
            fin = all(q is None for q in y)
            if not fin: m = max(len(q) for q in y if q is not None); y = np.sum([np.pad(q, ((0, m - len(q)), (0, 0))) for q in y if q is not None], axis=0); reste = np.concatenate([reste, y])
            while j < nc and (fin or (calls[j][0] + calls[j][1] + .2) * sr < off + len(reste)):
                t, d, z0, z1 = calls[j][:4]; a = int((t - .02) * sr) - off; b = max(a + N, int((t + d + .02) * sr) - off); x = reste[max(0, a):b]
                if len(x) >= N:
                    k = np.arange(0, len(x) - N + 1, N // 2); S = np.abs(np.fft.rfft(x[k[:, None] + np.arange(N)] * w[None, :, None], axis=1)) ** 2
                    if nom == 'mix':
                        T = S.sum(2); bd = (fr > 1800 * 5 ** min(z0, z1) * .8) & (fr < 1800 * 5 ** max(z0, z1) * 1.25); T = T * bd[None]; bins[j] = T > T.max(1, keepdims=True) * .1
                        E = (S * bins[j][:, :, None]).sum((0, 1)); P[j] = pan(*E); EM[j] = E.sum()
                    elif bins[j] is not None and bins[j].shape[0] == S.shape[0]: best[j, noms.index(nom)] = (S * bins[j][:, :, None]).sum()
                j += 1
            if fin: break
            g = max(0, int((calls[j][0] - 1) * sr) - off) if j < nc else len(reste); g = min(g, len(reste)); reste = reste[g:]; off += g
    ks = [noms.index(k) for k in solos]   # le chant est-il dans une piste séparée (au moins 30 % de son énergie dans le mix) ?
    dom = np.where(best.max(1) > 0, best.argmax(1), -1) if noms else np.full(nc, -1)
    for k in ks: dom = np.where(best[:, k] > .3 * EM, k, dom)
    return P, noms, dom

def main():
    mix = os.path.abspath(sys.argv[1]); a = sys.argv; cfg = json.load(open(os.path.join(mix, 'mix.json'), encoding='utf-8-sig')); audio = os.path.join(mix, cfg['audio']); D = duree(audio); n = int(D * 10) + 1
    opt = lambda k: a[a.index(k) + 1] if k in a else ''
    amb = os.path.join(mix, 'ambisonie', 'stems'); F = {}; piste = opt('--piste'); bon = lambda f: abs(duree(f) - D) < 5
    if opt('--stems'):
        for f in glob.glob(os.path.join(glob.escape(opt('--stems')), '*.wav')):
            k = NOMS.get(os.path.splitext(os.path.basename(f))[0]); F.update({k: [f]} if k and bon(f) else {})
    if os.path.isdir(amb):   # stems gardés pour l'ambisonie : la piste la plus récente qui dure autant que le mix
        R = {}
        for f in glob.glob(os.path.join(glob.escape(amb), '*', '*.*')):
            if not f.lower().endswith(('.wav', '.flac')): continue
            d = os.path.basename(os.path.dirname(f))
            if d == 'sons': continue   # sons reconnus isolés (extraire-sons.py) : pas un jeu de stems
            r = d[:-6] if d.endswith('-vents') else d[:-7] if d.endswith('-reverb') else d; R.setdefault(r, []).append(f)
        R = {r: fs for r, fs in R.items() if (not piste or r == piste) and bon(fs[0])}
        if R:
            piste = max(R, key=lambda r: max(os.path.getmtime(f) for f in R[r]))
            for f in R[piste]:
                k = NOMS.get(os.path.splitext(os.path.basename(f))[0])
                if k and k not in F: F[k] = [f]
    if 'other' not in F and 'rest' in F: F['other'] = [F[k][0] for k in ('guitar', 'piano', 'rest') if k in F]
    F.pop('rest', None); src = {}
    print('mix entier :'); E = energies(audio, list(BANDES.values()))
    for i, k in enumerate(BANDES): print('  ' + k); src[k] = code(E[:, i], n)
    for k, fs in F.items():
        E = sum(energies(f, [(30 if k in ('drums', 'bass') else 120, 11000)])[:n + 1, 0] for f in fs); print('  stem', k); src[k] = code(E, n)
    solos = {}; q = os.path.join(mix, 'analysis-types.json'); choisis = {x['name'] for x in json.load(open(q, encoding='utf-8-sig')).get('files', [])} if os.path.exists(q) else set()
    for d in [x for x in (os.path.join(mix, 'tracks'), os.path.join(mix, 'ambisonie', 'pistes'), opt('--pistes')) if x]:   # pistes séparées données par l'auteur
        for f in sorted(os.listdir(d)) if os.path.isdir(d) else []:
            b = os.path.splitext(f)[0]
            if b in src or not f.lower().endswith(EXT) or (d == opt('--pistes') and f not in choisis) or not bon(os.path.join(d, f)): continue
            print('  piste', f); src[b] = code(energies(os.path.join(d, f), [(60, 11000)])[:, 0], n)
            if b != piste: solos[b] = [os.path.join(d, f)]
    o = dict(v=1, date=datetime.date.today().isoformat(), dur=round(D, 1), piste=piste, stems=sorted(F), src=src)
    p = os.path.join(mix, 'voix.js')
    if os.path.exists(p):
        t = open(p, encoding='utf-8').read(); C = json.loads(t[t.index('=') + 1:].strip().rstrip(';'))['calls']
        if C:
            P, noms, dom = chants(C, dict([('mix', [audio])] + [(k, F[k]) for k in ('vocals', 'guitar', 'piano', 'wind', 'other', 'drums') if k in F and not (k == 'other' and len(F[k]) > 1)] + ([('rest', F['other'][-1:])] if len(F.get('other', [])) > 1 else []) + list(solos.items())), list(solos))
            o['calls'] = dict(n=len(C), last=C[-1][0], p=''.join(AL[int(k)] for k in np.clip(np.round(32 + 31 * P), 1, 63)), noms=noms, s=''.join(AL[int(d)] if d >= 0 else '-' for d in dom))
            print('  chants : %d, sur un côté %.0f %%, ' % (len(C), 100 * (abs(P) > .17).mean()) + ', '.join('%s %d' % (k, (dom == i).sum()) for i, k in enumerate(noms)))
    p = os.path.join(mix, 'positions.js')
    with open(p + '.tmp', 'w', encoding='utf-8') as fh: fh.write('window.POS=' + json.dumps(o, ensure_ascii=False, separators=(',', ':')) + ';\n')
    os.replace(p + '.tmp', p); print('positions écrites :', ', '.join(src), '(%d ko)' % (os.path.getsize(p) // 1024))

if __name__ == '__main__': main()
