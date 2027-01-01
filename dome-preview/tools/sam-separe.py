# SAM Audio (Meta) : lancé par extraire-sons.py dans son propre environnement (audio-analysis\venv-sam). <dossier> contient travaux.json et N.wav ;
# écrit N.out.wav (le son) et N.res.wav (tout le reste), en mono 48 kHz.
# Le son est décrit deux fois au modèle : par une phrase (« turkey gobbling ») et par le moment où il a été reconnu (ancres). Modèle : variable ANIMADOME_SAM, sinon « small » (le meilleur des trois sur les bruitages d'après Meta, et le seul qui tient sur 8 Go).
# Sans les modules inutiles ici (juges, repérage des moments, images) : 10 Go de téléchargement et 4 Go de mémoire en moins.
import sys, os, json, types, time
from importlib.machinery import ModuleSpec
def factice(n, k=()):   # modules exigés à l'import mais jamais utilisés ici : lecture de vidéos (DLL de ffmpeg souvent absentes sous Windows), noms d'expériences (paquet vide sur PyPI)
    try: __import__(n)
    except Exception:
        for c in [q for q in sys.modules if q == n or q.startswith(n + '.')]: del sys.modules[c]
        m = types.ModuleType(n); m.__spec__ = ModuleSpec(n, None); m.__path__ = []; m.__version__ = '0'; [setattr(m, c, None) for c in k]; sys.modules[n] = m
factice('torchcodec'); factice('torchcodec.decoders', ('AudioDecoder', 'VideoDecoder')); factice('torchcodec.encoders', ('AudioEncoder',)); factice('randomname')
import numpy as np, torch, torchaudio, soundfile as sf
from sam_audio import SAMAudio, SAMAudioProcessor
d = sys.argv[1]; copie = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), 'audio-analysis', 'sam-audio-small')   # modèle installé depuis une copie (install-sons.ps1 -ModeleSam) : aucun compte demandé
nom = os.environ.get('ANIMADOME_SAM') or (copie if os.path.isfile(os.path.join(copie, 'checkpoint.pt')) else 'facebook/sam-audio-small'); dev = 'cuda' if torch.cuda.is_available() else 'cpu'; t0 = time.time()
from huggingface_hub import snapshot_download
try: nom = nom if os.path.isdir(nom) else snapshot_download(nom, local_files_only=True)   # déjà sur le disque : aucune connexion
except Exception: nom = snapshot_download(nom)
P = SAMAudioProcessor.from_pretrained(nom); M = SAMAudio._from_pretrained(model_id=nom, cache_dir=None, force_download=False, proxies=None, resume_download=None, local_files_only=True, token=None, visual_ranker=None, text_ranker=None, span_predictor=None).eval(); sr = P.audio_sampling_rate
M.vision_encoder.model = None; M = M.to(dev); print('modele charge en %.0f s, %.1f Go' % (time.time() - t0, torch.cuda.memory_allocated() / 1e9 if dev == 'cuda' else 0), flush=True)
L = json.load(open(os.path.join(d, 'travaux.json')))
for n, t in enumerate(L):
    x, s = sf.read(os.path.join(d, '%d.wav' % t['i']), dtype='float32', always_2d=True); x = torchaudio.functional.resample(torch.from_numpy(x.T.copy()), s, sr)
    b = P(audios=[x], descriptions=[t['en']], anchors=[[['+', a, z] for a, z in t['anc']]] if t['anc'] else None).to(dev); torch.manual_seed(t.get('graine', 0))
    with torch.inference_mode(), torch.autocast(dev, dtype=torch.bfloat16, enabled=dev == 'cuda'): r = M.separate(b, predict_spans=False, reranking_candidates=1)
    for q, y in (('out', r.target), ('res', r.residual)): sf.write(os.path.join(d, '%d.%s.wav' % (t['i'], q)), np.clip(y[0].float().cpu().numpy().reshape(-1), -1, 1), sr, 'FLOAT')
    del b, r; torch.cuda.empty_cache()   # extraits de longueurs différentes : sans ça la mémoire de la carte se morcelle, déborde, et tout ralentit
    print('passage %d/%d' % (n + 1, len(L)), flush=True)
print('fini en %.0f s, pointe %.1f Go' % (time.time() - t0, torch.cuda.max_memory_allocated() / 1e9 if dev == 'cuda' else 0), flush=True)
