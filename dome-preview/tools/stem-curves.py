# Courbes de niveau des stems en plus (guitare, piano, vents, réverb) -> clés guitar / piano / wind / reverb de stems.js, {hop:0.1, v:[dB]}.
# La page affiche une case par stem présent dans stems.js : un stem sans courbe n'a donc pas de case.
#   python stem-curves.py <dossier_mix> --piste <nom> --types 6s,wind,reverb            courbes entières depuis ambisonie/stems/<nom>*/
#   python stem-curves.py <dossier_mix> --piste <nom> --extrait <dossier_stems> <décalage s> <t0> <t1>   ne remplace que le passage t0-t1, lu dans un extrait séparé à part
import sys, os, json
import numpy as np, soundfile as sf

OU = {'guitar': ('6s', '', 'guitare.flac'), 'piano': ('6s', '', 'piano.flac'), 'wind': ('wind', '-vents', 'vents.flac'), 'reverb': ('reverb', '-reverb', 'reverb.flac')}

def niveau(chemin):   # même mesure que analyze-stems.py : RMS du mono par pas de 0,1 s, en dB
    out = []
    with sf.SoundFile(chemin) as f:
        h = round(f.samplerate * .1)
        for b in f.blocks(blocksize=h * 600, dtype='float32', always_2d=True):
            y = b.mean(axis=1); n = len(y) // h; out.append(np.sqrt((y[:n * h].reshape(n, h) ** 2).mean(1)))
    return [round(float(x), 1) for x in 20 * np.log10(np.concatenate(out) + 1e-6)]

def main():
    mix = os.path.abspath(sys.argv[1]); a = sys.argv; piste = a[a.index('--piste') + 1]; p = os.path.join(mix, 'stems.js')
    t = open(p, encoding='utf-8').read(); S = json.loads(t[t.index('=') + 1:].strip().rstrip(';')); n = len(S['other']['v']); fait = []
    ext = a[a.index('--extrait') + 1:a.index('--extrait') + 5] if '--extrait' in a else None
    types = a[a.index('--types') + 1].split(',') if '--types' in a else ['6s', 'wind', 'reverb']
    for k, (ty, suf, fic) in OU.items():
        f = os.path.join(ext[0] if ext else os.path.join(mix, 'ambisonie', 'stems'), piste + suf, fic)
        if not os.path.exists(f): f = f[:-5] + '.wav'   # stems gardés avant le passage au FLAC
        if ty not in types or not os.path.exists(f): continue
        v = niveau(f)
        if ext:
            if k not in S: continue
            o, i0, i1 = (round(float(x) * 10) for x in ext[1:]); i1 = min(i1, n)
            if len(v) < i1 - o: sys.exit('extrait trop court : ' + f)
            r = list(S[k]['v']); r[i0:i1] = v[i0 - o:i1 - o]; v = r
        elif abs(len(v) - n) > 5: print('stem ignoré (durée différente du mix) :', fic); continue
        S[k] = {'hop': .1, 'v': (v + [-120.0] * n)[:n]}; fait.append(k)
    with open(p + '.tmp', 'w', encoding='utf-8') as fh: fh.write('window.STEMS=' + json.dumps(S, separators=(',', ':')) + ';\n')
    os.replace(p + '.tmp', p); print('courbes des stems en plus :', ', '.join(fait) or 'aucune')

if __name__ == '__main__': main()
