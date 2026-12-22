# Contrôle des règles de l'auteur sur la conservation du son, l'ambisonie et le placement (22 déc. 2026). À lancer avant chaque publication et après toute analyse :
#   audio-analysis\venv\Scripts\python.exe dome-preview\tools\controle-mix.py [<mix> ...]      (sans nom : tous les mix ; ne modifie rien ; code 1 s'il y a une erreur)
import sys, os, json, glob, re, subprocess, importlib.util
import numpy as np
ici = os.path.dirname(os.path.abspath(__file__)); racine = os.path.dirname(ici)
sp = importlib.util.spec_from_file_location('mc', os.path.join(ici, 'mix-complet.py')); mc = importlib.util.module_from_spec(sp); sp.loader.exec_module(mc)
AUDIO = ('.wav', '.flac', '.aif', '.aiff', '.mp3', '.ogg', '.m4a')

def lit(p, d=None):
    if not os.path.exists(p): return d
    t = open(p, encoding='utf-8-sig').read(); return json.loads(t[t.index('{'):t.rindex('}') + 1])

def controle(mix):
    E, A, B = [], [], []; j = lambda *a: os.path.join(mix, *a); mj = lit(j('mix.json')); audio = j(mj['audio'])
    if not os.path.exists(audio): return E, ['audio de lecture absent de cette machine : rien à contrôler'], B
    # 1) mix complet sans perte
    c = j(mc.CIBLE); nv = mc.niveau([audio]); D = mc.duree(audio)
    if not os.path.exists(c): E.append('pas de mix-complet.flac : tools/mix-complet.py <mix> --sources <WAV du mix>')
    else:
        T = [x * max(0, D - 5) for x in np.linspace(.01, .99, 12)]; q = mc.juge([mc.lire(audio, t) for t in T], [mc.lire(c, t) for t in T]); tr = mc.trous(nv, mc.niveau([c]))
        if tr: E.append('mix-complet.flac est muet : ' + ', '.join(mc.ms(a) + ' à ' + mc.ms(b) for a, b in tr))
        elif not q or not q['ok'] or abs(q['retard']) > 2: E.append('mix-complet.flac ne correspond pas à l\'audio de lecture')
        else: B.append('mix-complet.flac sans perte, identique à la lecture d\'un bout à l\'autre, retard %.1f ms' % q['retard'])
        if not (lit(j('analysis-audio.json'), {}).get('complet') or {}).get('fichier'): E.append('mix-complet.flac non déclaré : relancer tools/mix-complet.py')
    # 2) pistes de l'auteur
    p = [f for f in glob.glob(j('tracks', '*')) if f.lower().endswith(AUDIO)]; w = [f for f in p if not f.lower().endswith('.flac')]
    if p and not w: B.append('%d piste(s) de l\'auteur gardée(s) en FLAC' % len(p))
    if w: A.append('pistes pas encore en FLAC : ' + ', '.join(map(os.path.basename, w)))
    if not p: A.append('aucune piste séparée gardée (normal si le mix a été donné en un seul fichier)')
    # 3) ambisonie
    s = lit(j('ambisonie', 'scene.json')); L = glob.glob(j('ambisonie', '*-ambix-o?.w*'))
    if not s or not L: A.append('pas d\'ambisonie calculée ici')
    else:
        f = max(L, key=os.path.getmtime); m = [t for t in s['tracks'] if t.get('part') == 'mix']
        if s.get('mode') != 'around': A.append('répartition « face au nord » au lieu de « tout autour »')
        if m and any(os.path.basename(t['file']) != mc.CIBLE for t in m): E.append('ambisonie faite avec %s, pas avec mix-complet.flac' % ', '.join(os.path.basename(t['file']) for t in m))
        elif m and os.path.exists(c) and os.path.getmtime(f) < os.path.getmtime(c): E.append('ambisonie plus ancienne que mix-complet.flac')
        if m:
            y = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-nostdin', '-i', f, '-af', 'pan=mono|c0=c0', '-ar', '8000', '-f', 'f32le', '-'], capture_output=True).stdout, np.float32); n = len(y) // 4000
            tr = mc.trous(nv, 10 * np.log10((y[:n * 4000].reshape(n, 4000).astype(np.float64) ** 2).mean(1) + 1e-12) + 3)
            if tr: E.append('ambisonie muette : ' + ', '.join(mc.ms(a) + ' à ' + mc.ms(b) for a, b in tr))
            else: B.append('ambisonie « %s » faite avec le mix complet, sans passage muet' % ('tout autour' if s.get('mode') == 'around' else 'face au nord'))
    # 4) directions gauche / droite et réglages « son »
    P = lit(j('positions.js'))
    if not P: E.append('pas de positions.js : les animations ne savent pas d\'où vient le son (tools/positions.py)')
    elif abs(P['dur'] - D) > 5: E.append('positions.js vient d\'une autre version du son')
    else: B.append('directions gauche / droite : %d sources%s' % (len(P['src']), ', %d chants d\'oiseaux' % P['calls']['n'] if P.get('calls') else ''))
    fx = open(j('fxmap.js'), encoding='utf-8').read(); fige = re.findall(r"""n["']?\s*:\s*["']([^"']+)["'][^{}]*?\bson["']?\s*:\s*0\b""", fx)
    if fige: A.append('effets gardés en place exprès (son:0) : ' + ', '.join(sorted(set(fige))))
    r = lit(j('ambisonie', 'reglages.json'), {})
    if r.get('follow') is False: A.append('« Les events suivent les sons » est coupé pour ce mix')
    return E, A, B

if __name__ == '__main__':
    ko = 0
    for m in sys.argv[1:] or sorted(os.path.basename(os.path.dirname(x)) for x in glob.glob(os.path.join(racine, 'mixes', '*', 'mix.json'))):
        E, A, B = controle(os.path.join(racine, 'mixes', m)); ko += len(E); print('== %s : %s' % (m, 'À CORRIGER' if E else 'conforme'))
        for s, l in (('ERREUR', E), ('à savoir', A), ('ok', B)): [print('   %s : %s' % (s, x)) for x in l]
    sys.exit(1 if ko else 0)
