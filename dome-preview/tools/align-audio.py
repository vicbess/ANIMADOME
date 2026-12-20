# Cale l'audio à lire (A) sur les audios analysés (B). Cause habituelle du décalage : un MP3 exporté sans l'étiquette « LAME / Xing » où l'encodeur
# note le silence qu'il ajoute au début (souvent 2257 échantillons = 47 ms à 48 kHz) : les lecteurs ne peuvent pas le sauter, et le son part après les animations.
# MP3 : l'étiquette manquante est ajoutée, sans réencoder (aucune perte). Autres cas : le début est coupé ou complété. Rien n'est écrit si la mesure n'est pas sûre.
#   python align-audio.py <dossier_mix> [--ref <audio> ...] [--essai]      (avec audio-analysis\venv ; sans --ref : pistes de <mix>\tracks ; --essai : mesure sans corriger)
# Dernière ligne écrite : « AUDIO: ... » (reprise par run-analysis.ps1 et par la fenêtre de fin d'analyse).
import sys, os, json, glob, subprocess, time
import numpy as np
from concurrent.futures import ThreadPoolExecutor

SR = 48000; W = 15 * SR; MAXI = SR          # fenêtres de 15 s, décalage cherché jusqu'à 1 s
EXT = ('.wav', '.flac', '.mp3', '.ogg', '.aif', '.aiff', '.m4a')

def duree(f): return float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], capture_output=True, text=True).stdout or 0)

def fenetres(f, debuts):   # décodage d'un bout à l'autre, comme un lecteur : un saut direct dans un MP3 sans étiquette serait imprécis
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-nostdin', '-i', f, '-ac', '1', '-ar', str(SR), '-f', 's16le', '-'], stdout=subprocess.PIPE)
    out = [np.zeros(W, np.float32) for _ in debuts]; pos = 0
    while True:
        b = p.stdout.read(SR * 2 * 30)
        if not b: break
        y = np.frombuffer(b[:len(b) // 2 * 2], np.int16).astype(np.float32) / 32768
        for o, d in zip(out, debuts):
            a, z = max(d, pos), min(d + W, pos + len(y))
            if z > a: o[a - d:z - d] = y[a - pos:z - pos]
        pos += len(y)
        if pos > debuts[-1] + W: p.kill(); break
    p.stdout.close(); p.wait(); return out

def mesurer(audio, refs):   # (décalage en échantillons, positif = A en retard ; nombre de fenêtres d'accord ; fenêtres utilisables)
    D = min([duree(audio)] + [duree(r) for r in refs]); deb = [int(x * max(0, D - 16) * SR) for x in np.linspace(.04, .96, 12)]
    with ThreadPoolExecutor(4) as ex: X = list(ex.map(lambda f: fenetres(f, deb), [audio] + list(refs)))   # 4 décodages à la fois au plus
    off = []
    for a, *r in zip(*X):
        r = np.sum(r, axis=0)
        if min(np.sqrt((a ** 2).mean()), np.sqrt((r ** 2).mean())) < 1e-3: continue
        F = np.fft.rfft(a, 2 * W) * np.conj(np.fft.rfft(r, 2 * W)); c = np.fft.irfft(F); c = np.concatenate([c[-MAXI:], c[:MAXI + 1]]); k = int(c.argmax())
        if c[k] / (np.linalg.norm(a) * np.linalg.norm(r)) > .3: off.append(k - MAXI)
    if not off: return 0, 0, 0
    m = int(round(np.median(off))); return m, sum(abs(x - m) <= 48 for x in off), len(off)

def etiqueter(src, dst, n):   # ajoute (ou complète) l'étiquette du MP3 : n échantillons à 48 kHz à sauter au début
    sr = int(subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=sample_rate', '-of', 'csv=p=0', src], capture_output=True, text=True).stdout.split()[0]); b = open(src, 'rb').read(200000); i = 0
    if b[:3] == b'ID3': i = 10 + (b[6] << 21 | b[7] << 14 | b[8] << 7 | b[9])
    if max(b[i:i + 1500].find(b'Xing'), b[i:i + 1500].find(b'Info')) >= 0: return False   # étiquette déjà là : le décalage a une autre cause
    d = round(n * sr / SR) - 529   # un lecteur saute le délai écrit + 529 (retard du décodeur)
    if not 0 <= d <= 4095: return False
    if subprocess.run(['ffmpeg', '-v', 'error', '-nostdin', '-y', '-i', src, '-map', '0:a:0', '-c', 'copy', '-id3v2_version', '0', '-write_xing', '1', '-f', 'mp3', dst]).returncode: return False
    with open(dst, 'r+b') as f:
        h = f.read(1500); x = max(h.find(b'Xing'), h.find(b'Info'))
        if x < 0: return False
        f.seek(x + 141); f.write(bytes([d >> 4, (d & 15) << 4, 0]))
    return True

def main():
    a = sys.argv[1:]; essai = '--essai' in a; mix = os.path.abspath(a[0]); cfg = json.load(open(os.path.join(mix, 'mix.json'), encoding='utf-8-sig')); audio = os.path.join(mix, cfg['audio'])
    refs = [x for x in a[a.index('--ref') + 1:] if not x.startswith('--')] if '--ref' in a else [f for f in sorted(glob.glob(os.path.join(glob.escape(mix), 'tracks', '*'))) if f.lower().endswith(EXT)]
    if not refs: print('AUDIO: une seule piste, rien à caler'); return
    n, ok, tot = mesurer(audio, refs); ms = n / SR * 1000; print("décalage de l'audio à lire : %+.1f ms (%d fenêtres d'accord sur %d)" % (ms, ok, tot))
    if tot < 3 or ok < .7 * tot: print("AUDIO: calage non vérifié (les audios à analyser ressemblent trop peu à l'audio à lire, ou le décalage varie)"); return
    if abs(ms) < 2: print("AUDIO: l'audio à lire est bien calé sur les audios analysés"); return
    sens = 'de retard' if ms > 0 else "d'avance"
    if essai: print("AUDIO: l'audio à lire a %.0f ms %s (essai : rien corrigé)" % (abs(ms), sens)); return
    e = os.path.splitext(audio)[1].lower(); tmp = audio + '.cale' + e; fait = ms > 0 and e == '.mp3' and etiqueter(audio, tmp, n); comment = 'sans réencodage'
    if not fait:
        cod = {'.mp3': ['-c:a', 'libmp3lame', '-b:a', '320k'], '.m4a': ['-c:a', 'aac', '-b:a', '320k'], '.ogg': ['-c:a', 'libvorbis', '-q:a', '9'], '.flac': ['-c:a', 'flac']}.get(e, ['-c:a', 'pcm_s24le'] + (['-rf64', 'auto'] if e == '.wav' else [])); comment = 'fichier réencodé'
        subprocess.run(['ffmpeg', '-v', 'error', '-nostdin', '-y', '-i', audio, '-map', '0:a:0', '-af', 'atrim=start=%.6f,asetpts=PTS-STARTPTS' % (ms / 1000) if ms > 0 else 'adelay=%d:all=1' % round(-ms)] + cod + [tmp], check=True)
    n2, ok2, tot2 = mesurer(tmp, refs)
    if tot2 < 3 or ok2 < .7 * tot2 or abs(n2) > 96: os.remove(tmp); print("AUDIO: l'audio à lire a %.0f ms %s ; correction non sûre, fichier laissé tel quel" % (abs(ms), sens)); return
    for k in range(20):   # la page peut être en train de lire le fichier
        try: os.replace(tmp, audio); break
        except PermissionError: time.sleep(1)
    else: os.remove(tmp); print("AUDIO: l'audio à lire a %.0f ms %s ; fichier occupé, non corrigé : mets la lecture en pause et relance" % (abs(ms), sens)); return
    print("reste : %+.2f ms" % (n2 / SR * 1000)); print("AUDIO: l'audio à lire avait %.0f ms %s, il a été recalé (%s)" % (abs(ms), sens, comment))

if __name__ == '__main__': main()
