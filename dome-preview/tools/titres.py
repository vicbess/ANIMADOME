# Titres et artistes d'un mix, cherchés par Shazam (bouton « Chercher les titres » de « Artistes et morceaux ») :
#   audio-analysis\venv-reco\Scripts\python.exe -X utf8 dome-preview\tools\titres.py <dossier_mix> [--pas secondes]
# API non officielle ; seule une EMPREINTE du son part à l'extérieur, jamais l'audio. Lancé seulement quand l'auteur le demande.
# N'écrit aucun fichier : la page montre la liste trouvée, l'auteur la relit et l'enregistre lui-même (chapitres.txt). Sortie : « EXTRAIT n/total mm:ss titre », « TITRE mm:ss titre », puis « TERMINE … ».
import sys, os, json, asyncio, tempfile, subprocess
from shazamio import Shazam

mix = os.path.abspath(sys.argv[1]); audio = os.path.join(mix, json.load(open(os.path.join(mix, 'mix.json'), encoding='utf-8-sig'))['audio'])
if not os.path.exists(audio): print('ERREUR son du mix absent'); sys.exit(3)
mm = lambda t: '%d:%02d' % (int(t) // 60, int(t) % 60)
dur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', audio], capture_output=True, text=True).stdout.strip())
pas = float(sys.argv[sys.argv.index('--pas') + 1]) if '--pas' in sys.argv else 20.0 if dur < 600 else 40.0
T = [k * pas for k in range(int(max(0, dur - 12) // pas) + 1)]; vus = []

async def chercher():
    f = os.path.join(tempfile.gettempdir(), 'animadome_titres_%d.wav' % os.getpid()); rate = 0
    try:
        async with Shazam() as S:
            for n, t in enumerate(T):
                subprocess.run(['ffmpeg', '-v', 'error', '-nostdin', '-y', '-ss', str(t), '-t', '12', '-i', audio, '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', f])
                k = None
                try: r = await asyncio.wait_for(S.recognize(open(f, 'rb').read()), 20); rate = 0; q = r.get('track') if isinstance(r, dict) else None; k = q['subtitle'] + ' – ' + q['title'] if q else None
                except Exception as e: rate += 1; print('ESSAI %s %s' % (mm(t), type(e).__name__), flush=True)
                if rate >= 3: print('ERREUR Shazam ne répond pas'); return False   # 3 extraits de suite sans réponse : le service bloque, on arrête
                vus.append((t, k)); print('EXTRAIT %d/%d %s %s' % (n + 1, len(T), mm(t), k or ''), flush=True)
                if n + 1 < len(T): await asyncio.sleep(3)
    finally:
        if os.path.exists(f): os.remove(f)
    return True

fini = asyncio.run(chercher())
nb = {}
for _, k in vus:
    if k: nb[k] = nb.get(k, 0) + 1
L = []
for t, k in vus:
    if k and nb[k] >= 2 and (not L or L[-1][1] != k): L.append((t, k))   # un titre vu une seule fois n'est pas retenu
if L and L[0][0] <= 2 * pas: L[0] = (0, L[0][1])   # le premier chapitre commence à 0:00
for t, k in L: print('TITRE %s %s' % (mm(t), k))
print('TERMINE %d titre(s) retenu(s), %d vu(s) une seule fois, %d extrait(s)' % (len(L), sum(1 for v in nb.values() if v == 1), len(vus)))
sys.exit(0 if fini else 4)
