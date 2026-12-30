# Reconnaissance des sons d'un mix : QUEL son, QUAND. Complète l'analyse (qui dit seulement quand et de quel côté).
#   audio-analysis\venv-reco\Scripts\python.exe -X utf8 dome-preview\tools\reconnaissance.py <dossier_mix> [--outils animaux,bruits,ambiance] [--phases N] [--stems <dossier other.wav, vocals.wav>]
# Écrit dans <mix> : sons.js (window.SONS, lu par la page). Ne touche ni au descriptif, ni aux animations.
#   BEATs (PretrainedSED) : bruits et voix, image par image (25/s), sur le mix et sur le stem « reste » s'il a été gardé
#   BirdNET 3.0           : espèces d'animaux (oiseaux, volailles, grenouilles, insectes), par fenêtres de 3 s
#   CLAP                  : style, ambiance (indices seulement) et changements d'ambiance = limites de phases proposées
# --outils : seulement ceux-là (animaux = BirdNET, bruits = BEATs, ambiance = CLAP ; titres et artistes : tools/titres.py) ; sans cette option : animaux,bruits,ambiance. Un outil non installé est passé, les autres continuent.
# Les résultats sont des PROPOSITIONS : à relire à l'oreille.
import sys, os, json, glob, subprocess, tempfile, shutil, csv, time
import numpy as np, librosa

ICI = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.dirname(os.path.dirname(ICI)); SED = os.path.join(REPO, 'audio-analysis', 'PretrainedSED')
mix = os.path.abspath(sys.argv[1]); cfg = json.load(open(os.path.join(mix, 'mix.json'), encoding='utf-8-sig')); audio = os.path.join(mix, cfg['audio'])
arg = lambda n, d: type(d)(sys.argv[sys.argv.index(n) + 1]) if n in sys.argv else d
OUT = set(arg('--outils', 'animaux,bruits,ambiance').split(','))
if OUT & {'bruits', 'ambiance'}:
    import torch
    DEV = 'cuda' if torch.cuda.is_available() else 'cpu'
def log(*a): print(time.strftime('[%H:%M:%S]'), *a, flush=True)
PAS = [0, 1]
def avance(n=1): PAS[0] += n; print('AVANCE %d/100' % round(60 * PAS[0] / PAS[1]), flush=True)   # barre de progression de la page (60 % pour la reconnaissance, le reste pour extraire-sons.py)

sys.path.insert(0, ICI)
from sons_familles import FAM, MUSIQUE   # familles, classes et seuils : table commune
PAS_ANIMAL = {'Music', 'Human', 'Gun', 'Fire', 'Explosion', 'Motor vehicle', 'Train', 'Engine', 'Siren', 'Noise', 'Dog', 'Power tools', 'Fireworks', 'Environmental', 'Bell'}
CRICKET = ('cricket', 'katydid', 'cicada', 'conehead', 'grasshopper')

def beats(f):
    """scores BEATs [classe, image] à 25 images/s ; fenêtres de 10 s à moitié recouvrantes (aucune coupure aux raccords)"""
    y = librosa.load(f, sr=16000, mono=True)[0]; N = 160000; H = N // 2; nf = int(len(y) / 640); n = int(np.ceil(len(y) / H)) + 1; y = np.pad(y, (H, N * 2)); w = np.hanning(250) + 1e-3
    S = np.zeros((len(CL), 125 * (n + 2)), np.float32); Z = np.zeros(S.shape[1], np.float32)
    with torch.no_grad():
        for i in range(n):
            s, _ = M(M.mel_forward(torch.from_numpy(y[None, i * H:i * H + N]).float().to(DEV))); p = torch.sigmoid(s)[0].float().cpu().numpy(); S[:, i * 125:i * 125 + 250] += p * w; Z[i * 125:i * 125 + 250] += w
    return (S / np.maximum(Z, 1e-6))[:, 125:125 + nf]

def plages(x, seuil, trou=.6, mini=.12):
    on = np.flatnonzero(x > seuil); out = []
    for i in on:
        if out and (i - out[-1][1]) / 25 <= trou: out[-1][1] = i
        else: out.append([i, i])
    return [(a / 25, (b + 1) / 25, float(x[a:b + 1].max())) for a, b in out if (b - a + 1) / 25 >= mini]

# ---- 1. BEATs
src = [('mix', audio)] + [('reste', f) for f in sorted(glob.glob(os.path.join(mix, 'ambisonie', 'stems', '*', 'reste.flac')))[:1]] + [('voix', f) for f in sorted(glob.glob(os.path.join(mix, 'ambisonie', 'stems', '*', 'voix.flac')))[:1]]
if '--stems' in sys.argv: src = src[:1] + [(n, f) for n, f in (('reste', os.path.join(arg('--stems', ''), 'other.wav')), ('voix', os.path.join(arg('--stems', ''), 'vocals.wav'))) if os.path.exists(f)]   # pendant l'analyse : les stems du calcul, avant leur effacement
EV = []; NIV = {}   # NIV : niveau BEATs par seconde sur le mix, pour confirmer CLAP
dur = float(librosa.get_duration(path=audio)); PAS[1] = 2 * len(src) * ('bruits' in OUT) + min(2, len(src)) * ('animaux' in OUT) + 2 * ('ambiance' in OUT) or 1
if 'bruits' in OUT and not os.path.isdir(SED): log('BEATs non installé : étape passée'); OUT.discard('bruits')
if 'bruits' in OUT:
    cwd = os.getcwd(); os.chdir(SED); sys.path.insert(0, SED)
    from data_util import audioset_classes
    from models.beats.BEATs_wrapper import BEATsWrapper
    from models.prediction_wrapper import PredictionsWrapper
    CL = list(audioset_classes.as_strong_train_classes); M = PredictionsWrapper(BEATsWrapper(), checkpoint='BEATs_strong_1').eval().to(DEV); os.chdir(cwd)
    for nom, f in src:
        S = beats(f); log('BEATs :', nom); avance(2)
        for k, d in FAM.items():
            x = S[[CL.index(q) for q in d['b'] if q in CL]].max(0)
            if nom == 'mix': NIV[k] = x
            for a, b, s in plages(x, d['tb'] if nom == 'mix' else max(.22, d['tb'])):   # un stem a des restes de séparation : plus sévère
                EV.append({'t': round(a, 2), 'e': round(b, 2), 'k': k, 's': round(s, 2), 'o': 'BEATs/' + nom})
    del M; torch.cuda.empty_cache() if DEV == 'cuda' else None

# ---- 2. BirdNET
BN = os.path.join(os.path.dirname(sys.executable), 'birdnet-analyze.exe')
if 'animaux' in OUT and not os.path.exists(BN): log('BirdNET non installé : étape passée'); OUT.discard('animaux')
if 'animaux' in OUT:
    tmp = tempfile.mkdtemp(prefix='animadome_reco_')
    try:
        for nom, f in src[:2]:
            d = os.path.join(tmp, nom); subprocess.run([BN, f, '-o', d, '--rtype', 'csv', '--min_conf', '0.25', '--overlap', '1.5', '--quiet'], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            rows = []
            for c in glob.glob(os.path.join(d, '*.csv')):
                for r in csv.DictReader(open(c, encoding='utf-8-sig')):
                    if 'Common name' in r: rows.append((float(r['Start (s)']), float(r['End (s)']), r['Common name'], float(r['Confidence'])))
            log('BirdNET :', nom, len(rows), 'fenêtres'); avance()
            fus = {}
            for a, b, n, s in sorted(rows):
                k = next((q for q, d in FAM.items() if d['n'] and n in d['n']), None)
                if k is None:
                    if n in PAS_ANIMAL: continue
                    k = 'insecte' if any(x in n.lower() for x in CRICKET) else 'grenouille' if any(x in n.lower() for x in ('frog', 'toad')) else 'oiseau'
                    if s < .4: continue
                L = fus.setdefault((k, n), [])
                if L and a <= L[-1]['e'] + .1: L[-1]['e'] = b; L[-1]['s'] = max(L[-1]['s'], round(s, 2))
                else: L.append({'t': a, 'e': b, 'k': k, 's': round(s, 2), 'o': 'BirdNET/' + nom, 'n': n})
            EV += [e for L in fus.values() for e in L]
    finally: shutil.rmtree(tmp, ignore_errors=True)

# ---- 3. CLAP : style, ambiance, limites de phases
SEC = []
if 'ambiance' in OUT:
    from transformers import ClapModel, ClapProcessor
    m = 'laion/larger_clap_general'; C = ClapModel.from_pretrained(m).to(DEV).eval(); F = ClapProcessor.from_pretrained(m); te = lambda x: x if torch.is_tensor(x) else x.pooler_output
    HOP = 1.0; WIN = 5.0; y = librosa.load(audio, sr=48000, mono=True)[0]; n = int(dur / HOP); y = np.pad(y, (int(WIN * 24000), int(WIN * 48000))); X = []
    STY = ['ambient', 'techno', 'tribal techno', 'trap', 'dubstep', 'drum and bass', 'psytrance', 'house', 'dub', 'hip hop', 'experimental electronic', 'jazz', 'rock', 'classical', 'downtempo', 'breakbeat', 'glitch hop', 'funk', 'world music', 'bass house']
    AMB = {'sombre': 'dark and menacing', 'drôle': 'playful and funny', 'calme': 'calm and peaceful', 'entraînant': 'energetic and driving', 'mystérieux': 'mysterious', 'épique': 'epic', 'mélancolique': 'melancholic', 'joyeux': 'joyful', 'agressif': 'aggressive', 'hypnotique': 'hypnotic', 'rêveur': 'dreamy', 'groovy': 'groovy'}
    with torch.no_grad():
        for i in range(0, n, 16):
            e = te(C.get_audio_features(**F(audio=[y[int(k * HOP * 48000):int((k * HOP + WIN) * 48000)] for k in range(i, min(n, i + 16))], sampling_rate=48000, return_tensors='pt').to(DEV))); X.append((e / e.norm(dim=-1, keepdim=True)).cpu().numpy())
        X = np.concatenate(X)
        def txt(L): T = te(C.get_text_features(**F(text=L, return_tensors='pt', padding=True).to(DEV))); return (T / T.norm(dim=-1, keepdim=True)).cpu().numpy()
        # deuxième avis sur les bruitages que BEATs entend mal : CLAP au-dessus de son seuil ET une trace dans BEATs
        ref = (X @ txt(MUSIQUE).T).max(1)
        for k, d in FAM.items():
            if 'c' not in d or k not in NIV: continue
            q = (X @ txt(d['c']).T).max(1) - ref
            for i in np.flatnonzero(q > d['tc']):
                a, b = max(0, i * HOP - 2.5), min(dur, i * HOP + 2.5); z = NIV[k][int(a * 25):int(b * 25)]
                if not len(z) or z.max() <= .015: continue
                c = a + float(z.argmax()) / 25; o = next((e for e in reversed(EV) if e['k'] == k and e['o'] == 'CLAP'), None); s = round(float(min(.6, .2 + q[i] - d['tc'])), 2)
                if o and c - .75 <= o['e'] + 1: o['e'] = round(max(o['e'], min(dur, c + .75)), 2); o['s'] = max(o['s'], s)
                else: EV.append({'t': round(max(0, c - .75), 2), 'e': round(min(dur, c + .75), 2), 'k': k, 's': s, 'o': 'CLAP'})
        sty = X @ txt(['This is a %s track' % s for s in STY]).T; amb = X @ txt(['%s music' % s for s in AMB.values()]).T
    log('CLAP : style, ambiance,', n, 'positions'); avance(2)
    def nouveaute(X, k):
        X = X - X.mean(0); X = X / (np.linalg.norm(X, axis=1, keepdims=True) + 1e-9); S = X @ X.T; u = np.arange(-k, k) + .5; g = np.exp(-u ** 2 / (2 * (k / 2) ** 2)) * np.sign(u); K = np.outer(g, g); P = np.pad(S, k, mode='edge')
        return np.array([(P[i:i + 2 * k, i:i + 2 * k] * K).sum() for i in range(len(S))])
    v = nouveaute(X, max(6, min(15, int(dur / 25)))); N = arg('--phases', max(3, int(round(dur / (30 if dur < 600 else 85))))); ecart = max(8, dur / N / 3); PH = []
    for i in np.argsort(-v):
        t = i * HOP
        if ecart / 2 < t < dur - ecart / 2 and all(abs(t - q[0]) >= ecart for q in PH): PH.append((t, float(v[i] / v.max())))
        if len(PH) >= N - 1: break
    PH.sort()
    try:   # calées sur le premier temps le plus proche (2 s au plus)
        s = open(os.path.join(mix, 'stems.js'), encoding='utf-8').read(); db = np.array(json.loads(s[s.index('=') + 1:].strip().rstrip(';')).get('downbeats') or []); PH = [(float(db[np.argmin(abs(db - t))]) if len(db) and abs(db - t).min() <= 2 else t, q) for t, q in PH]
    except Exception as e: log('phases non calées sur les temps :', type(e).__name__)
    B = [0] + [t for t, _ in PH] + [dur]; top = lambda s, L, a, b, k=3: [(list(L)[i], round(float(s[int(a / HOP):max(int(a / HOP) + 1, int(b / HOP))].mean(0)[i]), 2)) for i in np.argsort(-s[int(a / HOP):max(int(a / HOP) + 1, int(b / HOP))].mean(0))[:k]]
    SEC = [{'t': round(a, 2), 'e': round(b, 2), 'style': top(sty, STY, a, b), 'ambiance': top(amb, AMB, a, b)} for a, b in zip(B, B[1:])]

EV.sort(key=lambda e: (e['t'], e['k']))

# ---- 4. sorties
with open(os.path.join(mix, 'sons.js'), 'w', encoding='utf-8') as f: f.write('window.SONS=' + json.dumps({'v': 1, 'dur': round(dur, 2), 'ev': EV, 'sections': SEC}, ensure_ascii=False, separators=(',', ':')) + ';\n')
log('TERMINE :', len(EV), 'sons,', len(SEC), 'phases proposées')
