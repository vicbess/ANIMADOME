# Isole les sons reconnus (sons.js) en fichiers séparés, pour les placer dans l'ambisonie.
#   audio-analysis\venv-reco\Scripts\python.exe -X utf8 dome-preview\tools\extraire-sons.py <dossier_mix> [--moteur auto|sam|local] [--familles dindon,moteur] [--stems <dossier other.wav, vocals.wav>]
# Écrit <mix>/ambisonie/stems/sons/<son>.flac, 24 bits sans perte (qualité avant légèreté, demande de l'auteur) ; le silence ne pèse presque rien.
#   ... <dossier_mix> --musique   écrit musique.flac (= le mix MOINS ces sons), aussi lourd que le mix : fait seulement quand un son est placé (tools/ambi.ps1), effacé quand il ne sert plus. Additionnés, ils redonnent exactement le mix : rien ne change à l'écoute tant qu'on ne déplace rien.
# Moteurs : sam   = SAM Audio (Meta), à installer avec tools\install-sons.ps1 -Sam après avoir accepté sa licence. Une fois installé, lui seul isole (choix de l'auteur, 30 déc. 2026) : une passe sur tout le passage dans reste + voix, une autour de chaque cri dans le mix entier,
#                   et CLAP garde celle qui ressemble le plus au son cherché. 51 bruits cachés : 16 dB de propreté, 1 raté ; local : 8 dB, 17 ratés. Le filtre local ne sert qu'à dater les cris : sans ces repères, SAM prend la batterie pour un cri répété en rythme.
#           local = filtre provisoire, sans installation, seulement si SAM Audio manque ou échoue
# Ajoute à sons.js : x = { moteur, sons }, src = direction gauche/droite de chaque son isolé (même code que positions.js), niv = son niveau toutes les 0,1 s ('0' = silence, sinon dB = rang du caractère - 63).
# TOUS les sons reconnus assez nettement sont isolés (demande de l'auteur) ; c'est l'onglet AMBISONIE qui n'en montre que l'utile.
import sys, os, json, glob, subprocess, tempfile, shutil, time
import numpy as np, soundfile as sf
from scipy.signal import stft, istft
from scipy.ndimage import median_filter, gaussian_filter1d
ICI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, ICI); REPO = os.path.dirname(os.path.dirname(ICI))
from sons_familles import FAM, lire_js, passages
NF, HO = 2048, 512
def avance(x): print('AVANCE %d/100' % round(60 + 40 * x), flush=True)   # suite de reconnaissance.py : barre de progression de la page
def log(*a): print(time.strftime('[%H:%M:%S]'), *a, flush=True)
arg = lambda n, d: sys.argv[sys.argv.index(n) + 1] if n in sys.argv else d
SAM_PY = os.path.join(REPO, 'audio-analysis', 'venv-sam', 'Scripts', 'python.exe')

def tf(y, sr): return stft(y, sr, nperseg=NF, noverlap=NF - HO, axis=0)[2]            # (freq, canal, temps)
def itf(Z, sr, n): y = istft(Z, sr, nperseg=NF, noverlap=NF - HO, time_axis=-1, freq_axis=0)[1].T; return np.pad(y[:n], ((0, max(0, n - len(y))), (0, 0)))

def masque_local(Y, sr, a, b, autres):
    """Y : spectrogramme d'un extrait ; a, b : le passage (s dans l'extrait) ; autres : passages à ne pas prendre pour du fond"""
    M = np.abs(Y).mean(1); t = np.arange(M.shape[1]) * HO / sr; dehors = (t < a - .1) | (t > b + .1)
    for u, v in autres: dehors &= (t < u) | (t > v)
    if dehors.sum() < 20: dehors = np.ones(len(t), bool)
    fond = np.percentile(M[:, dehors], 75, axis=1); fond = gaussian_filter1d(fond, 2)[:, None]
    m = np.clip(1 - (1.4 * fond / (M + 1e-9)) ** 2, 0, 1); m = median_filter(m, (3, 5)); f = np.arange(M.shape[0]) * sr / NF; m[f < 120] = 0
    return m * np.clip((t - a + .12) / .12, 0, 1) * np.clip((b + .12 - t) / .12, 0, 1)

def masque_modele(Y, son, sr):
    """le modèle rend le son et tout le reste, recréés en mono : on n'en garde que la part du son dans chaque fréquence, appliquée au vrai mix (stéréo, phase et timbre d'origine). Mesuré le 30 déc. 2026 sur 51 bruits cachés : +16 dB de propreté, contre +11 avec le son seul et +8 pour le moteur provisoire"""
    T, R = (np.abs(tf(v[:, None], sr))[:, 0] ** 2 for v in son); n = min(T.shape[1], Y.shape[2]); m = np.zeros((Y.shape[0], Y.shape[2])); m[:, :n] = T[:, :n] / (T[:, :n] + R[:, :n] + 1e-14); return m

def par_sam(travaux, d):
    """travaux : (numéro, extrait mono, sr, phrase, [[début, fin]…]) ; d : dossier temporaire -> lecteur numéro -> (son, reste) en mono ; lève une erreur si SAM Audio ne répond pas"""
    if True:
        L = []
        for i, y, sr, en, anc in travaux: sf.write(os.path.join(d, '%d.wav' % i), y, sr); L.append(dict(i=i, en=en, anc=anc)); taux = sr
        json.dump(L, open(os.path.join(d, 'travaux.json'), 'w'))
        p = subprocess.run([SAM_PY, '-X', 'utf8', os.path.join(ICI, 'sam-separe.py'), d], stdin=subprocess.DEVNULL, capture_output=True, text=True, encoding='utf-8', errors='replace')
        if p.returncode: raise RuntimeError((p.stderr or p.stdout).strip().splitlines()[-1][:300] if (p.stderr or p.stdout).strip() else 'code %d' % p.returncode)
        import soxr
        for t in L:
            if not os.path.exists(os.path.join(d, '%d.out.wav' % t['i'])): raise RuntimeError('passage %d manquant' % t['i'])
        def un(i, q): z, s = sf.read(os.path.join(d, '%d.%s.wav' % (i, q)), always_2d=True); return soxr.resample(z.mean(1), s, taux)
        return lambda i: (un(i, 'out'), un(i, 'res'))

def reperes(y, sr, a, b):
    """instants où le son dépasse nettement, dans l'extrait isolé par le moteur local"""
    h = sr // 50; n = len(y) // h; e = 20 * np.log10(np.sqrt((y[:n * h].reshape(-1, h) ** 2).mean(1)) + 1e-6); t = np.arange(n) / 50; ok = (t >= a - .1) & (t <= b + .1); L = []; i = 0
    if not ok.any(): return L
    on = ok & (e > max(-45, e[ok].max() - 16))
    while i < n:
        if on[i]:
            j = i
            while j < n and on[j:j + 4].any(): j += 1
            if j - i >= 2: L.append([round(max(0, i / 50 - .02), 2), round(min(len(y) / sr, j / 50 + .02), 2)])
            i = j
        else: i += 1
    return L

def juge():
    """CLAP : ressemblance d'un extrait avec la phrase du son, moins sa ressemblance avec de la musique ; None s'il n'est pas installé"""
    try:
        import torch, soxr; from transformers import ClapModel, ClapProcessor; from sons_familles import MUSIQUE
        m = 'laion/larger_clap_general'; C = ClapModel.from_pretrained(m).eval(); F = ClapProcessor.from_pretrained(m); te = lambda x: x if torch.is_tensor(x) else x.pooler_output; nz = lambda z: (z / z.norm(dim=-1, keepdim=True)).numpy(); M = {}
        @torch.no_grad()
        def note(y, sr, en):
            if en not in M: M[en] = nz(te(C.get_text_features(**F(text=[en] + MUSIQUE, return_tensors='pt', padding=True))))
            if len(y) < sr // 20 or abs(y).max() < 1e-4: return -9
            q = M[en] @ nz(te(C.get_audio_features(**F(audio=soxr.resample(y / abs(y).max() * .5, sr, 48000), sampling_rate=48000, return_tensors='pt'))))[0]; return float(q[0] - q[1:].max())
        return note
    except Exception as e: log('CLAP absent (%s) : pas de choix entre les versions' % type(e).__name__); return None

def choisir(S):
    P = {k: L for k, L in passages(S['ev']).items() if k in FAM}; vu = arg('--familles', '')
    if vu: return {k: P[k] for k in vu.split(',') if k in P}
    P = {k: [q for q in L if q[2] >= .2] for k, L in P.items()}; poids = {k: sum((b - a) * s for a, b, s in L) for k, L in P.items()}
    return {k: P[k] for k in sorted(poids, key=lambda k: -poids[k]) if poids[k] >= .25}

def source(mix, cfg):
    """(fichier du mix complet lisible par soundfile, infos, gain, fichier temporaire)"""
    ca = {}; q = os.path.join(mix, 'analysis-audio.json')
    if os.path.exists(q): ca = json.load(open(q, encoding='utf-8-sig')).get('complet') or {}
    src = os.path.join(mix, ca['fichier']) if ca.get('fichier') and os.path.exists(os.path.join(mix, ca['fichier'])) else os.path.join(mix, cfg['audio']); gain = float(ca.get('gain', 1)) if src.endswith('mix-complet.flac') else 1.0
    tmp = None
    try: inf = sf.info(src)
    except Exception: tmp = os.path.join(tempfile.gettempdir(), 'animadome_ext_%d.wav' % os.getpid()); subprocess.run(['ffmpeg', '-v', 'error', '-nostdin', '-y', '-i', src, '-ac', '2', '-c:a', 'pcm_f32le', '-rf64', 'auto', tmp], check=True); src = tmp; inf = sf.info(src)
    return src, inf, gain, tmp
Q24 = 2 ** 23
def lire(fh, n, gain):
    """extrait du mix en entiers 24 bits : la somme des fichiers écrits est exacte"""
    x = fh.read(n, dtype='float64', always_2d=True); x = (x if x.shape[1] > 1 else np.repeat(x, 2, 1))[:, :2]   # en float64 : lu en entiers, un fichier flottant ne serait pas mis à l'échelle
    return np.clip(np.round(x * gain * Q24), -Q24, Q24 - 1).astype(np.int64)
def ecrire(f, v): f.write((np.clip(v, -Q24, Q24 - 1) * 256).astype(np.int32))

def musique(mix, cfg):
    dst = os.path.join(mix, 'ambisonie', 'stems', 'sons'); L = [f for f in json.load(open(os.path.join(dst, 'liste.json'), encoding='utf-8')) if f != 'musique.flac']
    src, inf, gain, tmp = source(mix, cfg); part = os.path.join(dst, 'musique.part.flac'); F = [sf.SoundFile(os.path.join(dst, f)) for f in L]; B = inf.samplerate * 10
    with sf.SoundFile(src) as fh, sf.SoundFile(part, 'w', inf.samplerate, 2, 'PCM_24') as w:
        for o in range(0, inf.frames, B):
            v = lire(fh, B, gain)
            for f in F: y = f.read(len(v), dtype='int32', always_2d=True).astype(np.int64) // 256; v[:len(y)] -= y
            ecrire(w, v); print('PROGRESS %.3f' % min(1, (o + B) / inf.frames), flush=True)
    for f in F: f.close()
    os.replace(part, os.path.join(dst, 'musique.flac'))
    if tmp: os.remove(tmp)
    return 0

def main():
    mix = os.path.abspath(sys.argv[1]); cfg = json.load(open(os.path.join(mix, 'mix.json'), encoding='utf-8-sig'))
    if '--musique' in sys.argv: return musique(mix, cfg)
    pj = os.path.join(mix, 'sons.js')
    if not os.path.exists(pj): log('pas de sons.js : lancer d\'abord reconnaissance.py'); return 2
    S = lire_js(pj); P = choisir(S); dst = os.path.join(mix, 'ambisonie', 'stems', 'sons'); lm = os.path.join(dst, 'liste.json')
    anciens = json.load(open(lm, encoding='utf-8')) if os.path.exists(lm) else []   # seulement les fichiers écrits par cet outil
    if not P: log('aucun son assez net à isoler'); return 0
    src, inf, gain, tmp = source(mix, cfg); sr, N = inf.samplerate, inf.frames; D = N / sr
    # analyse sur « reste + voix » si ces stems existent (même fréquence) : la batterie et la basse n'entrent pas dans le son isolé
    st = [f for n in ('reste', 'voix') for f in glob.glob(os.path.join(glob.escape(os.path.join(mix, 'ambisonie', 'stems')), '*', n + '.flac'))[:1]]
    if '--stems' in sys.argv: st = [f for f in (os.path.join(arg('--stems', ''), n) for n in ('other.wav', 'vocals.wav')) if os.path.exists(f)]
    st = [f for f in st if sf.info(f).samplerate == sr and abs(sf.info(f).frames - N) < sr]
    def extrait(f, a, n): y = sf.read(f, start=min(a, sf.info(f).frames), frames=n, dtype='float32', always_2d=True)[0]; y = y if y.shape[1] > 1 else np.repeat(y, 2, 1); return np.pad(y[:, :2], ((0, n - len(y)), (0, 0)))
    moteur = arg('--moteur', 'auto'); moteur = ('sam' if os.path.exists(SAM_PY) else 'local') if moteur == 'auto' else moteur
    pas_j, marge = (8, 2) if moteur == 'sam' else (20, 4)
    FINS = set(); note = None
    def local(k, ia, n, ab): Y = tf(prendre(ia, n), sr); return itf(Y * masque_local(Y, sr, *ab, [(q[0] - ia / sr, q[1] - ia / sr) for q in P[k]])[:, None, :], sr, n)
    J = []   # (famille, début extrait, longueur, [passage dans l'extrait])
    prendre = lambda ia, n: sum(extrait(f, ia, n) for f in st) if st else extrait(src, ia, n)
    for k, L in P.items():
        for a, b, s in L:
            while a < b:   # SAM Audio : 12 s au plus par extrait (au-delà, une carte de 8 Go déborde et tout ralentit)
                c = min(b, a + pas_j); u = max(0, a - marge); v = min(D, c + marge); ia, n = int(u * sr), int((v - u) * sr); J.append((k, ia, n, [a - u, c - u])); a = c
    log('%d sons, %d passages, source : %s' % (len(P), len(J), 'reste + voix' if st else 'mix entier')); R = None; dt = tempfile.mkdtemp(prefix='animadome_iso_')   # extraits sur le disque : un mix d'une heure en a des centaines
    if moteur == 'sam':
        def travaux():   # 2i : tout le passage, dans reste + voix ; 2i+1 : autour des cris repérés, dans le mix entier
            for i, (k, ia, n, ab) in enumerate(J):
                yield 2 * i, prendre(ia, n).mean(1), sr, FAM[k]['en'], [ab]
                rep = reperes(local(k, ia, n, ab).mean(1), sr, *ab)
                if rep: FINS.add(i); yield 2 * i + 1, extrait(src, ia, n).mean(1), sr, FAM[k]['en'], rep
        try: R = par_sam(travaux(), dt); log('SAM Audio : %d passages isolés, %d avec repères' % (len(J), len(FINS))); note = juge()
        except Exception as e: log('SAM Audio indisponible (%s) : moteur provisoire' % e); moteur = 'local'
    os.makedirs(dst, exist_ok=True); T = {k: [] for k in P}
    choix = {}
    for i, (k, ia, n, ab) in enumerate(J):
        if i * 20 // len(J) != (i - 1) * 20 // len(J): avance((.5 if R else 0) + (.2 if R else .7) * i / len(J))
        def net(Y):   # deux sons au même moment : le suivant se sert dans ce qui reste, jamais deux fois la même matière
            for L in T.values():
                for ib, z in L:
                    u, v = max(ia, ib), min(ia + n, ib + len(z))
                    if u < v: Y[u - ia:v - ia] -= z[u - ib:v - ib] / gain
            return Y
        r = np.arange(n) / sr; fen = (np.clip((r - ab[0] + .35) / .1, 0, 1) * np.clip((ab[1] + .35 - r) / .1, 0, 1))[:, None]
        def par_modele(j, Y): Z = tf(Y, sr); return itf(Z * masque_modele(Z, R(j), sr)[:, None, :], sr, n) * fen
        def par_local(): Z = tf(net(prendre(ia, n)), sr); return itf(Z * masque_local(Z, sr, *ab, [(q[0] - ia / sr, q[1] - ia / sr) for q in P[k]])[:, None, :], sr, n)
        if not R: y = par_local()
        else:
            E = [('passage entier', par_modele(2 * i, net(prendre(ia, n))))]
            if note:
                if i in FINS: E.append(('repères', par_modele(2 * i + 1, net(extrait(src, ia, n)))))
                g = slice(int(ab[0] * sr), int(ab[1] * sr))
                if len(E) > 1: E.sort(key=lambda q: -note(q[1][g].mean(1), sr, FAM[k]['en']))
            y = E[0][1]; choix[E[0][0]] = choix.get(E[0][0], 0) + 1
        y = y * gain
        u, v = max(0, int((ab[0] - .6) * sr)), min(n, int((ab[1] + .6) * sr)); f = os.path.join(dt, 'x%d.npy' % i); np.save(f, y[u:v].astype(np.float32)); T[k].append((ia + u, np.load(f, mmap_mode='r')))   # rien au-delà du passage et de ses fondus
    if choix: log('versions gardées :', ', '.join('%s %d' % q for q in choix.items()))
    noms = {k: k.replace(' ', '-') for k in P}; W = {k: sf.SoundFile(os.path.join(dst, noms[k] + '.part.flac'), 'w', sr, 2, 'PCM_24') for k in P}; pas = sr // 10; EN = {k: [] for k in P}; verse = 0; B = pas * 300
    with sf.SoundFile(src) as fh:
        for o in range(0, N, B):
            avance(.7 + .3 * o / N)
            x = (lire(fh, B, gain) / Q24).astype(np.float32); reste = x.copy(); Q = {}
            for k in P:
                y = np.zeros_like(x)
                for ia, z in T[k]:
                    a, b = max(o, ia), min(o + len(x), ia + len(z))
                    if a < b: y[a - o:b - o] += z[a - ia:b - ia]
                Q[k] = y; reste -= y
            trop = reste - np.clip(reste, -.9998, .9998)   # retirer un son peut faire dépasser le reste : ce dépassement repart dans le son le plus fort du moment, la somme reste exacte
            if trop.any(): fort = max(P, key=lambda k: float((np.abs(Q[k]) * np.abs(trop)).sum())); Q[fort] = Q[fort] + trop; verse += int((trop != 0).any(1).sum())
            for k, y in Q.items():
                ecrire(W[k], np.round(y * float(Q24)).astype(np.int64)); q = np.pad(y, ((0, -len(y) % pas), (0, 0))).reshape(-1, pas, 2); EN[k].append((q ** 2).sum(1))
    for f in W.values(): f.close()
    neufs = [noms[k] + '.flac' for k in P]
    for f in neufs: os.replace(os.path.join(dst, f[:-5] + '.part.flac'), os.path.join(dst, f))
    for f in set(anciens) | {'musique.flac'}:   # l'ancienne musique restante ne correspond plus
        if f not in neufs and os.path.basename(f) == f and os.path.exists(os.path.join(dst, f)): os.remove(os.path.join(dst, f))
    json.dump(neufs, open(lm, 'w', encoding='utf-8'), ensure_ascii=False)
    if verse: log('dépassements reversés : %.2f s' % (verse / sr))
    from positions import code
    S['src'] = {}
    for k in P: print('   ', k, end=''); S['src'][k] = code(np.concatenate(EN[k]), int(D * 10) + 1)
    from positions import AL
    S['niv'] = {}
    for k in P: e = 10 * np.log10(np.concatenate(EN[k]).sum(1) / (2 * pas) + 1e-12); S['niv'][k] = ''.join(AL[0] if v < -62 else AL[int(min(63, round(v + 63)))] for v in e)
    S['x'] = {'moteur': moteur, 'sons': {k: noms[k] for k in P}}
    with open(pj + '.tmp', 'w', encoding='utf-8') as f: f.write('window.SONS=' + json.dumps(S, ensure_ascii=False, separators=(',', ':')) + ';\n')
    os.replace(pj + '.tmp', pj)
    if tmp: os.remove(tmp)
    T.clear(); L = z = None; import gc; gc.collect(); shutil.rmtree(dt, ignore_errors=True)
    log('TERMINE : %s ; moteur %s' % (', '.join(neufs), moteur)); return 0

if __name__ == '__main__': sys.exit(main())
