# Refait l'analyse du son sur UN passage seulement, quand l'audio à lire a été remplacé par une version de même durée
# qui ne change qu'à cet endroit (quelques minutes au lieu d'une quarantaine). Tout ce qui est hors du passage reste identique.
#   python -X utf8 reanalyse-passage.py <dossier_mix> <début s> <fin s> [--source <fichier à analyser>] [--marge 90] [--work <dossier>] [--essai] [--cpu]
# --source : le fichier analysé (B) quand ce n'est pas l'audio à lire (A), par ex. le WAV d'origine ; reprendre le même genre de fichier que la
#   première analyse, car un MP3 est décalé de quelques dizaines de ms par rapport à son WAV.
# 1. extrait = passage + marge de chaque côté ; mêmes scripts que l'analyse complète (analyze-v2, analyze-stems, analyze-extra) ;
# 2. les mesures qui dépendent de tout le morceau (départs de la piste, nouveauté) sont prises sur la source entière ;
# 3. seul le passage est recollé dans analysis2.js, stems.js, beats.js. features.js est recalculé en entier (10 s, résultat exact).
# Contrôle : dans les marges, où le son n'a pas changé, l'extrait est comparé à l'ancienne analyse. --essai : compare sans rien écrire dans le mix.
# --cpu : calcul sur le processeur, en priorité basse, quand la carte graphique est prise (jeu, Ableton...) ; plus lent.
# Les anciens fichiers sont copiés dans <mix>/clean/backups/. Non refaits : voix.js (tools/voix.py), stems et fichier ambisoniques.
import sys, os, json, time, shutil, subprocess, importlib.util
import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__))
def log(*a): print(time.strftime('[%H:%M:%S]'), *a, flush=True)
def arg(nom, defaut): return sys.argv[sys.argv.index(nom) + 1] if nom in sys.argv else defaut
def run(*cmd): subprocess.run(cmd, check=True)
def module(nom):
    s = importlib.util.spec_from_file_location(nom.replace('-', '_'), os.path.join(ICI, nom + '.py')); m = importlib.util.module_from_spec(s); s.loader.exec_module(m); return m
def ecrire(chemin, var, obj, fin=';\n'):
    with open(chemin + '.tmp', 'w', encoding='utf-8') as f: f.write('window.' + var + '=' + json.dumps(obj, separators=(',', ':')) + fin)
    os.replace(chemin + '.tmp', chemin)

mix = os.path.abspath(sys.argv[1]); T0, T1 = float(sys.argv[2]), float(sys.argv[3]); essai = '--essai' in sys.argv
marge = float(arg('--marge', '90')); work = os.path.abspath(arg('--work', os.path.join(os.environ.get('TEMP', '.'), 'animadome_passage_%d' % os.getpid())))
V2 = os.path.join(ICI, 'analyze-v2.py'); os.makedirs(work, exist_ok=True)
if '--cpu' in sys.argv:
    os.environ['CUDA_VISIBLE_DEVICES'] = '-1'; os.environ['OMP_NUM_THREADS'] = os.environ['MKL_NUM_THREADS'] = str(max(2, (os.cpu_count() or 4) // 2))
    if os.name == 'nt': import ctypes; k32 = ctypes.windll.kernel32; k32.GetCurrentProcess.restype = ctypes.c_void_p; k32.SetPriorityClass(ctypes.c_void_p(k32.GetCurrentProcess()), 0x4000)   # hérité par les étapes
    src = open(V2, encoding='utf-8').read().replace("device='cuda'", "device='cpu'"); V2 = os.path.join(work, 'analyze-v2-cpu.py'); open(V2, 'w', encoding='utf-8').write(src)
v2, ap = module('analyze-v2'), module('apply-analysis-v2')
A = ap.read_js(os.path.join(mix, 'analysis2.js'), 'ANALYSIS2'); ST = ap.read_js(os.path.join(mix, 'stems.js'), 'STEMS'); BT = ap.read_js(os.path.join(mix, 'beats.js'), 'BEATS')
if len(A['tracks']) != 1: sys.exit('ce mix a été analysé avec plusieurs pistes séparées : refaire l\'analyse complète')
audio = os.path.join(mix, json.load(open(os.path.join(mix, 'mix.json'), encoding='utf-8-sig'))['audio'].replace('/', os.sep))
source = os.path.abspath(arg('--source', audio))
dur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', source], capture_output=True, text=True, check=True).stdout)
if abs(dur - A['dur']) > .5: sys.exit('durée différente (%.1f s, analyse %.1f s) : refaire l\'analyse complète' % (dur, A['dur']))
O = int(max(0, T0 - marge)); E = min(dur, T1 + marge)   # décalage en secondes entières : les pas de 0,1 s, 25 et 50 images/s restent alignés

# --- 1. extrait, dans un mix provisoire
ex, w2 = os.path.join(work, 'extrait'), os.path.join(work, 'v2'); os.makedirs(ex, exist_ok=True)
wav = os.path.join(ex, 'extrait.wav')
if not os.path.exists(wav): run('ffmpeg', '-v', 'error', '-y', '-i', source, '-af', 'atrim=%d:%.3f,asetpts=PTS-STARTPTS' % (O, E), '-c:a', 'pcm_s24le', wav)
json.dump({'audio': 'extrait.wav'}, open(os.path.join(ex, 'mix.json'), 'w'))
log('extrait de %d s à %d s' % (O, E))
if not os.path.exists(os.path.join(ex, 'fini')):
    run(sys.executable, '-X', 'utf8', V2, ex, '--work', w2)
    sd = os.path.join(w2, 'demucs', 'htdemucs_ft', 'extrait'); sj = os.path.join(ex, 'stems.js')
    run(sys.executable, '-X', 'utf8', os.path.join(ICI, 'analyze-stems.py'), sd, sj); run(sys.executable, '-X', 'utf8', os.path.join(ICI, 'analyze-extra.py'), sd, sj)
    open(os.path.join(ex, 'fini'), 'w').close()
XA = ap.read_js(os.path.join(ex, 'analysis2.js'), 'ANALYSIS2'); XS = ap.read_js(os.path.join(ex, 'stems.js'), 'STEMS')

# --- 2. mesures de la piste sur l'audio entier
pe = os.path.join(work, 'entier.json')
if not os.path.exists(pe):
    log('départs de la piste et nouveauté sur la source entière'); y, sr = v2.load_mono(source)
    on, env, mel, fr = v2.superflux_onsets(y, sr); del env, mel; en = v2.envelopes(y, sr)
    y = v2.librosa.resample(y, orig_sr=sr, target_sr=22050)
    nv = v2.novelty(v2.librosa.power_to_db(v2.librosa.feature.melspectrogram(y=y, sr=22050, n_fft=4096, hop_length=11025, n_mels=64, fmax=11000), top_db=80))
    json.dump({'onsets': on, 'env': en, 'nov': np.round(nv, 2).tolist()}, open(pe, 'w'))
F = json.load(open(pe))

# --- 3. recollage
def tt(o): return o[0] if isinstance(o, (list, tuple)) else o
def dec(L): return [[round(o[0] + O, 3)] + list(o[1:]) if isinstance(o, (list, tuple)) else round(o + O, 3) for o in L]
def evts(vieux, neuf, ecart=.05):   # événements datés : le passage vient de « neuf », sans doublon aux deux raccords
    g = [o for o in vieux if tt(o) < T0]; d = [o for o in vieux if tt(o) >= T1]; a = tt(g[-1]) if g else -9; b = tt(d[0]) if d else 1e9
    return g + [o for o in neuf if T0 <= tt(o) < T1 and tt(o) - a >= ecart and b - tt(o) >= ecart] + d
def serie(vieux, neuf, pas, o=0):   # valeurs régulières ; o = début de « neuf » en secondes
    r = list(vieux); i0, i1 = round(T0 / pas), min(round(T1 / pas), len(r)); k = round(o / pas); r[i0:i1] = neuf[i0 - k:i1 - k]
    if len(r) != len(vieux): sys.exit('recollage : longueur modifiée')
    return r
def zones(): return [(O + 20, T0 - 5), (T1 + 5, E - 20)]
def ctl_e(nom, vieux, neuf, tol=.05):   # part des événements retrouvés à 50 ms près dans les marges
    r = []
    for a, b in zones():
        p = np.array([tt(o) for o in vieux if a <= tt(o) < b]); q = np.array([tt(o) for o in neuf if a <= tt(o) < b])
        hit = lambda u, v: int((np.abs(u[:, None] - v[None]).min(1) <= tol).sum()) if len(u) and len(v) else 0
        r.append('%d/%d retrouvés, %d en trop' % (hit(p, q), len(p), len(q) - hit(q, p)))
    log('  contrôle %-9s avant : %s ; après : %s' % (nom, *r))
def ctl_s(nom, vieux, neuf, pas, o):
    r = []
    for a, b in zones():
        p = np.array(vieux[int(a / pas):int(b / pas)], float); q = np.array(neuf[int((a - o) / pas):int((b - o) / pas)], float); r.append('%.2f' % np.median(np.abs(p - q)))
    log('  contrôle %-9s écart médian avant : %s ; après : %s' % (nom, *r))

tr = A['tracks'][0]; nn = next(iter(A['novelty']))
ctl_e('piste', tr['onsets'], F['onsets'])
for k in A['drums']: ctl_e(k, A['drums'][k], dec(XA['drums'][k]))
ctl_e('temps', A['beats'], dec(XA['beats'])); ctl_e('1er temps', A['downbeats'], dec(XA['downbeats']))
nv_, nx = list(zip(ST['notes']['t'], ST['notes']['z'])), dec(list(zip(XS['notes']['t'], XS['notes']['z']))); ctl_e('notes', nv_, nx)
for k in ('bass', 'other', 'drums', 'vocals', 'high', 'gutty'): ctl_s(k, ST[k]['v'], XS[k]['v'], .1, O)
ctl_s('gut', ST['gut']['v'], XS['gut']['v'], .02, O); ctl_s('nouveauté', A['novelty'][nn]['v'], F['nov'], .5, 0)

tr['onsets'] = evts(tr['onsets'], F['onsets'])
for k in ('rms', 'cen', 'lo', 'hi'): tr['env'][k] = serie(tr['env'][k], F['env'][k], 1 / tr['env']['fps'])
for k in A['drums']: A['drums'][k] = evts(A['drums'][k], dec(XA['drums'][k]))
A['beats'] = evts(A['beats'], dec(XA['beats']), .2); A['downbeats'] = [t for t in evts(A['downbeats'], dec(XA['downbeats']), .6)]
from scipy.signal import find_peaks
nv = serie(A['novelty'][nn]['v'], F['nov'], .5); pk, _ = find_peaks(nv, height=.25, distance=6, prominence=.15)
A['novelty'][nn]['v'] = nv; A['novelty'][nn]['peaks'] = evts(A['novelty'][nn]['peaks'], [[round(p * .5, 1), round(float(nv[p]), 2)] for p in pk], 3)
b = np.array(A['beats']); tp = []
for t0 in np.arange(0, A['dur'], 10):
    s = b[(b >= t0) & (b < t0 + 10)]
    if len(s) >= 3: iv = np.diff(s); tp.append([float(t0), round(60 / np.median(iv), 1), round(float(iv.std() / iv.mean()), 2)])
A['tempo'] = tp

# kicks et frappes : règle de apply-analysis-v2 appliquée à côté, puis seul le passage est repris
pr = os.path.join(work, 'applique'); os.makedirs(pr, exist_ok=True); ecrire(os.path.join(pr, 'analysis2.js'), 'ANALYSIS2', A)
for f in ('beats.js', 'stems.js'): shutil.copyfile(os.path.join(mix, f), os.path.join(pr, f))
run(sys.executable, '-X', 'utf8', os.path.join(ICI, 'apply-analysis-v2.py'), pr)
NB, NS = ap.read_js(os.path.join(pr, 'beats.js'), 'BEATS'), ap.read_js(os.path.join(pr, 'stems.js'), 'STEMS')
for cible, neuf in ((BT, NB), (ST, NS)):
    for k, s, ec in (('kick', 'kickS', .12), ('hit', 'hitS', .06)):
        r = evts(list(zip(cible[k], cible[s])), list(zip(neuf[k], neuf[s])), ec); cible[k], cible[s] = [o[0] for o in r], [o[1] for o in r]
ST['beats'], ST['downbeats'] = A['beats'], A['downbeats']
for k in ('bass', 'other', 'drums', 'vocals', 'high', 'gutty'): ST[k]['v'] = serie(ST[k]['v'], XS[k]['v'], .1, O)
ST['gut']['v'] = serie(ST['gut']['v'], XS['gut']['v'], .02, O)
r = evts(nv_, nx, .14); ST['notes'] = {'t': [o[0] for o in r], 'z': [o[1] for o in r]}
log('passage : %d kicks, %d frappes, %d notes, %d temps' % tuple(sum(T0 <= t < T1 for t in x) for x in (ST['kick'], ST['hit'], ST['notes']['t'], A['beats'])))

if essai: log('ESSAI : rien n\'a été écrit dans le mix'); sys.exit(0)
sv = os.path.join(mix, 'clean', 'backups', 'avant-analyse-passage-' + time.strftime('%Y%m%d-%H%M%S')); os.makedirs(sv)
for f in ('analysis2.js', 'analysis2.report.md', 'beats.js', 'stems.js', 'features.js'):
    if os.path.exists(os.path.join(mix, f)): shutil.copyfile(os.path.join(mix, f), os.path.join(sv, f))
if '--source' in sys.argv:   # la piste analysée porte désormais le nom de la nouvelle source
    vf, nom = tr['file'], os.path.splitext(os.path.basename(source))[0]; A['novelty'] = {nom: A['novelty'][nn]}; tr['name'], tr['file'] = nom, os.path.basename(source)
    ty = os.path.join(mix, 'analysis-types.json')
    if os.path.exists(ty):
        shutil.copyfile(ty, os.path.join(sv, 'analysis-types.json')); J = json.load(open(ty, encoding='utf-8-sig'))
        for f in J.get('files', []):
            if f.get('name') == vf: f['name'] = tr['file']
        json.dump(J, open(ty, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
ecrire(os.path.join(mix, 'analysis2.js'), 'ANALYSIS2', A); ecrire(os.path.join(mix, 'beats.js'), 'BEATS', BT); ecrire(os.path.join(mix, 'stems.js'), 'STEMS', ST)
if any(k in ST for k in ('guitar', 'piano', 'wind', 'reverb')):   # stems en plus : seules leurs courbes sont refaites sur le passage
    ty = [n for n, k in (('6s', 'guitar'), ('wind', 'wind'), ('reverb', 'reverb')) if k in ST]; xs = os.path.join(work, 'plus')
    run('powershell', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', os.path.join(ICI, 'extra-stems.ps1'), '-MixDir', xs, '-Source', wav, '-Py', sys.executable, '-Extra', ','.join(ty))
    run(sys.executable, '-X', 'utf8', os.path.join(ICI, 'stem-curves.py'), mix, '--piste', 'extrait', '--extrait', os.path.join(xs, 'ambisonie', 'stems'), str(O), str(T0), str(T1))
if os.path.exists(os.path.join(mix, 'descriptif.json')): v2.phase_report(mix, {'tracks': A['tracks']}, A['drums'], A, A['novelty'], A['tempo'])
run('powershell', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', os.path.join(ICI, 'analyze-mix.ps1'), '-Audio', audio, '-OutDir', mix, '-NoAudioCopy')
log('TERMINE : recharge la page. Sauvegarde : ' + os.path.relpath(sv, mix))
if '--work' not in sys.argv: shutil.rmtree(work, ignore_errors=True)
