# Garde TOUJOURS dans le dossier du mix une version complète et sans perte : <mix>/mix-complet.flac (24 bits). Règle de l'auteur : l'ambisonie ne part jamais d'un MP3 si un original existe.
#   python mix-complet.py <dossier_mix> [--sources <audio> ...]      (avec audio-analysis\venv ; sans --sources : pistes de <mix>\tracks)
# Elle est faite avec les pistes de l'auteur additionnées, ou une seule si elle suffit ; elle est comparée à l'audio de lecture (12 extraits) et n'est écrite que si elle le redonne, au même instant.
# Sans pistes, un audio de lecture déjà sans perte (WAV, FLAC, AIFF) sert de source. Ancienne copie qui correspond encore : gardée ; sinon mise de côté dans pistes-remplacees/. Rien n'est jamais effacé ici.
# Le résultat est noté dans <mix>/analysis-audio.json (« complet » : { fichier, gain, sources }), lu par ambi.ps1. Dernière ligne écrite : « COMPLET: ... ».
import sys, os, json, glob, subprocess, re, time
import numpy as np
from concurrent.futures import ThreadPoolExecutor

SR = 48000; EXT = ('.wav', '.flac', '.aif', '.aiff'); CIBLE = 'mix-complet.flac'
sys.stdout.reconfigure(encoding='utf-8')

def duree(f): return float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], capture_output=True, text=True).stdout or 0)
def lire(f, t, d=4): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-nostdin', '-ss', '%.3f' % t, '-i', f, '-t', str(d), '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout, np.float32).reshape(-1, 2).astype(np.float64)

def ecart(a, b):   # part de a que b n'explique pas (0..1), gain, retard de a en échantillons
    n = min(len(a), len(b)); a, b = a[:n], b[:n]
    if n < SR or (a ** 2).mean() < 1e-6: return None   # extrait presque muet : ne dit rien
    N = 1 << int(np.ceil(np.log2(2 * n))); c = np.fft.irfft(np.fft.rfft(a.mean(1), N) * np.conj(np.fft.rfft(b.mean(1), N)), N); k = int(np.argmax(c)); k = k - N if k > N // 2 else k
    x, y = (a[k:], b[:n - k]) if k >= 0 else (a[:n + k], b[-k:]); g = (x * y).sum() / ((y * y).sum() + 1e-12)
    return float(((x - g * y) ** 2).sum() / (x ** 2).sum()), float(g), k

def juge(ref, blocs):
    q = [e for e in (ecart(a, b) for a, b in zip(ref, blocs)) if e]
    if len(q) < 4: return None
    r = np.array([e[0] for e in q]); g = np.array([e[1] for e in q]); k = np.array([e[2] for e in q])
    return dict(ok=bool(np.median(r) < .03 and (r < .15).mean() > .9 and np.ptp(k[r < .15]) < 48 and g.max() < 1.25 * max(g.min(), 1e-6)), ecart=float(np.median(r)), pire=float(r.max()), gain=float(np.median(g)), retard=float(np.median(k[r < .15]) if (r < .15).any() else 0) / SR * 1000)

def niveau(fs):   # énergie par demi-seconde de la somme des fichiers, d'un bout à l'autre
    f0 = [] if len(fs) == 1 else ['-filter_complex', ''.join('[%d:a]' % i for i in range(len(fs))) + 'amix=inputs=%d:normalize=0:duration=longest' % len(fs)]
    y = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-nostdin'] + [x for f in fs for x in ('-i', f)] + f0 + ['-ac', '1', '-ar', '8000', '-f', 'f32le', '-'], capture_output=True).stdout, np.float32); n = len(y) // 4000
    return 10 * np.log10((y[:n * 4000].reshape(n, 4000).astype(np.float64) ** 2).mean(1) + 1e-12)

def trous(a, b):   # passages d'au moins 1,5 s où l'audio de lecture joue et où la version sans perte est muette ou presque
    n = min(len(a), len(b)); m = (a[:n] > -50) & (b[:n] < a[:n] - 15); out = []; i = 0
    while i < n:
        if m[i]:
            j = i
            while j < n and m[j]: j += 1
            if j - i >= 3: out.append((i / 2, j / 2))
            i = j
        else: i += 1
    return out
ms = lambda t: '%02d:%02d' % (t // 60, t % 60)

def main():
    mix = sys.argv[1]; src = sys.argv[sys.argv.index('--sources') + 1:] if '--sources' in sys.argv else sorted(f for f in glob.glob(os.path.join(mix, 'tracks', '*')) if f.lower().endswith(EXT))
    audio = os.path.join(mix, json.load(open(os.path.join(mix, 'mix.json'), encoding='utf-8-sig'))['audio']); note = os.path.join(mix, 'analysis-audio.json'); cible = os.path.join(mix, CIBLE)
    def noter(c):
        o = json.load(open(note, encoding='utf-8-sig')) if os.path.exists(note) else None
        if o is None: return print('analysis-audio.json absent : ambisonie à lancer après une analyse')
        o.pop('complet', None)
        if c: o['complet'] = c
        open(note, 'w', encoding='utf-8', newline='').write(json.dumps(o, ensure_ascii=False, indent=1))
    codec = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=codec_name', '-of', 'csv=p=0', audio], capture_output=True, text=True).stdout.strip()
    if codec.startswith('pcm') or codec in ('flac', 'alac'): src = [audio]   # le contenu, pas l'extension
    D = min([duree(audio)] + [duree(f) for f in src]); T = [x * max(0, D - 5) for x in np.linspace(.01, .99, 12)]
    with ThreadPoolExecutor(6) as ex:
        L = lambda f: list(ex.map(lambda t: lire(f, t), T)); ref = L(audio)
        if os.path.exists(cible) and '--sources' not in sys.argv:
            j = juge(ref, L(cible))
            if j and j['ok'] and abs(j['retard']) < 2 and not trous(niveau([audio]), niveau([cible])): noter(dict(fichier=CIBLE, gain=round(j['gain'], 3), sources=[])); return print('COMPLET: copie sans perte déjà là, elle correspond à l\'audio de lecture')
        if not src: noter(None); return print("COMPLET: ATTENTION, aucune version sans perte du mix : l'ambisonie part de l'audio de lecture compressé. Donne le WAV ou le FLAC du mix en B dans « Select Audio files »")
        P = {f: L(f) for f in src}
        def somme(i): n = min(len(P[f][i]) for f in src); return sum(P[f][i][:n] for f in src)
        essais = [(src, juge(ref, [somme(i) for i in range(len(T))]))] + ([([f], juge(ref, P[f])) for f in src] if len(src) > 1 else [])
    for s, j in essais: print('  %s : %s' % (' + '.join(os.path.basename(x) for x in s), 'pas assez de son' if not j else 'écart médian %.1f %%, pire extrait %.1f %%, gain %.3f, retard %.1f ms%s' % (100 * j['ecart'], 100 * j['pire'], j['gain'], j['retard'], '' if j['ok'] else ' (ne redonne pas le mix)')))
    bons = [e for e in essais if e[1] and (e[1]['ok'] or e[1]['ecart'] < .03)]
    if bons:   # contrôle d'un bout à l'autre : une piste exportée avec un passage muet ferait une ambisonie muette au même endroit
        with ThreadPoolExecutor(3) as ex: nv = list(ex.map(niveau, [[audio]] + [e[0] for e in bons]))
        tr = [trous(nv[0], q) for q in nv[1:]]; vus = min(tr, key=lambda q: sum(b - a for a, b in q)); bons = [e for e, q in zip(bons, tr) if not q and e[1]['ok']]
        if vus and not bons: noter(None); return print('COMPLET: ATTENTION, tes pistes sont muettes alors que le mix joue (' + ', '.join(ms(a) + ' à ' + ms(b) for a, b in vus) + ") : pas de version complète sans perte, l'ambisonie part de l'audio de lecture. Donne le WAV ou le FLAC du mix entier")
    if not bons: noter(None); return print("COMPLET: ATTENTION, tes pistes ne redonnent pas exactement l'audio de lecture : pas de version complète sans perte")
    s, j = min(bons, key=lambda e: e[1]['ecart']); part = cible + '.part.flac'; ent = [x for f in s for x in ('-i', f)]
    f0 = '' if len(s) == 1 else ''.join('[%d:a]' % i for i in range(len(s))) + 'amix=inputs=%d:normalize=0:duration=longest' % len(s); vol = 1.0
    if f0:   # la somme des pistes peut dépasser le maximum : baissée d'un bloc juste ce qu'il faut (le gain noté le compense)
        r = subprocess.run(['ffmpeg', '-hide_banner', '-nostdin'] + ent + ['-filter_complex', f0 + ',astats=measure_perchannel=none:measure_overall=Peak_level', '-f', 'null', '-'], capture_output=True, text=True, encoding='utf-8', errors='replace').stderr
        pk = 10 ** (float(re.findall(r'Peak level dB:\s*(-?[\d.]+)', r)[-1]) / 20); vol = min(1.0, .9999 / pk); print('  crête de la somme : %.3f%s' % (pk, '' if vol == 1 else ', baissée à %.3f' % vol))
    dec = 0 if abs(j['retard']) < 2 else j['retard'] / 1000   # audio de lecture en retard (MP3 sans étiquette : 47 ms) ou en avance : la copie est calée sur lui, sinon l'ambisonie sonnerait à côté des animations
    fin = ([] if vol == 1 else ['volume=%.6f:precision=float' % vol]) + ([] if not dec else ['adelay=%.4f:all=1' % (dec * 1000)] if dec > 0 else ['atrim=start=%.6f' % -dec, 'asetpts=PTS-STARTPTS'])
    fl = ['-filter_complex', ','.join(([f0] if f0 else ['[0:a]anull']) + fin)] if f0 or fin else []
    if dec: print('  calée sur l\'audio de lecture : %+.1f ms' % (1000 * dec))
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostdin', '-loglevel', 'error', '-y'] + ent + fl + ['-map_metadata', '-1', '-c:a', 'flac', '-sample_fmt', 's32', '-bits_per_raw_sample', '24', part], capture_output=True, text=True, encoding='utf-8', errors='replace')
    if r.returncode or abs(duree(part) - max(duree(f) for f in s) - dec) > .05:
        if os.path.exists(part): os.remove(part)
        noter(None); print(r.stderr[:400]); print('COMPLET: ATTENTION, copie sans perte impossible'); sys.exit(1)
    if os.path.exists(cible):   # d'un autre audio : mise de côté
        od = os.path.join(mix, 'pistes-remplacees', time.strftime('%Y%m%d-%H%M%S')); os.makedirs(od, exist_ok=True); os.replace(cible, os.path.join(od, CIBLE))
    os.replace(part, cible); noter(dict(fichier=CIBLE, gain=round(j['gain'] / vol, 3), sources=[os.path.basename(f) for f in s]))
    print('COMPLET: version complète sans perte gardée : %s (%d Mo), faite avec %s' % (CIBLE, os.path.getsize(cible) / 1e6, ' + '.join(os.path.basename(f) for f in s)))
if __name__ == '__main__': main()
