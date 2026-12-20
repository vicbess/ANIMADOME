"""Note qu une ou plusieurs phases ont été animées d après leur texte actuel : la page retire le rouge de leur description.
À lancer par l assistant dès qu une phase est en place (jamais avant) :
  python tools/anim-a-jour.py <mix> 05:39 07:12 ...      (ou « tout » pour toutes les phases)
Écrit mixes/<mix>/anim-a-jour.json : { début de phase en s : instant en ms }."""
import io, json, os, sys, time
mix, L = sys.argv[1], sys.argv[2:]
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'mixes', mix)
PH = [p['start'] for p in json.load(io.open(os.path.join(D, 'descriptif.json'), encoding='utf-8-sig'))['phases']]
if not L: sys.exit('aucune phase donnée')
S = PH if L == ['tout'] else [int(a.split(':')[0]) * 60 + int(a.split(':')[1]) for a in L]
X = [s for s in S if s not in PH]
if X: sys.exit('pas un début de phase : %s' % X)
F = os.path.join(D, 'anim-a-jour.json')
O = json.load(io.open(F, encoding='utf-8')) if os.path.exists(F) else {}
O.update({str(s): int(time.time() * 1000) for s in S})
io.open(F, 'w', encoding='utf-8', newline='\n').write(json.dumps(O))
print(mix, len(S), 'phases notées à jour')
