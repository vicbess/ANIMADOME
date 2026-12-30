# Descriptif proposé d'après les sons entendus : une phase par changement d'ambiance (sons.js), racontée avec les sons reconnus dedans.
#   python descriptif-sons.py <dossier_mix>
# Écrit <mix>/descriptif-propose.txt (même mise en page que le descriptif). RÈGLE : le descriptif de l'auteur n'est JAMAIS touché ; seul le modèle vide d'un mix tout neuf (une phase « Début », rien d'autre) est remplacé.
# Rien n'est inventé : chaque phrase vient d'un son reconnu ou d'une mesure (style, ambiance). Les idées d'animations citent des effets qui existent ; aucune n'est créée.
import sys, os, json, re
ICI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, ICI)
from sons_familles import FAM, lire_js, passages

def mm(t): return '%02d:%02d' % (int(t) // 60, int(t) % 60)
def court(t): return '%d:%02d' % (int(t) // 60, int(t) % 60)
def liste(L): return L[0] if len(L) == 1 else ', '.join(L[:-1]) + ' et ' + L[-1]

def sons_de(P, a, b):
    """sons d'une phase, du plus présent au moins présent : [(son, durée × confiance, [[début, fin]…])]"""
    out = []
    for k, L in P.items():
        q = [[max(a, x), min(b, y), s] for x, y, s in L if y > a and x < b and s >= .2 and min(b, y) - max(a, x) > .3]
        if q and k in FAM: out.append((k, sum((y - x) * s for x, y, s in q), [[x, y] for x, y, s in q]))
    return sorted(out, key=lambda x: -x[1])

def rediger(S, titre):
    P = passages(S['ev']); dur = S['dur']; SEC = S.get('sections') or [dict(t=0, e=dur, style=[], ambiance=[])]
    L = [titre + ' – DESCRIPTIF (proposition automatique, écrite d\'après les sons reconnus : à relire à l\'oreille)', '', '=' * 70, '']; vus = set(); bornes = [int(round(s['t'])) for s in SEC] + [int(-(-dur // 1))]
    for i, s in enumerate(SEC):
        a, b = bornes[i], bornes[i + 1]
        if b <= a: continue
        X = sons_de(P, a, b); st = [x[0] for x in s.get('style', [])[:1]]; am = [x[0] for x in s.get('ambiance', [])[:2]]
        neuf = next((k for k, p, _ in X if k not in vus and p >= .25 * X[0][1]), None); k0 = neuf or (X[0][0] if X else None)   # titre : le son qui apparaît, sinon le plus présent
        if k0: t = FAM[k0]['dit'] if neuf else liste([k for k, _, _ in X[:3]]).capitalize() + (' encore' if len(X) == 1 else ''); vus.update(k for k, _, _ in X)
        else: t = 'La musique seule' if vus else 'La musique s\'installe'
        L.append('[%s => %s] %s' % (mm(a), mm(b), t))
        if X:
            for k, _, q in sorted(X[:4], key=lambda x: x[2][0][0]): L.append('%s %s.%s' % (FAM[k]['dit'], 'à ' + court(q[0][0]) if len(q) == 1 else '%d fois, la première à %s' % (len(q), court(q[0][0])), ' (son peu sûr)' if FAM[k].get('faible') else ''))
        else: L.append('Aucun bruit reconnu dans ce passage : la musique porte seule.')
        fx = list(dict.fromkeys(f for k, _, _ in X[:4] for f in FAM[k]['fx']))
        if fx: L.append('Idées d\'animations qui existent déjà : %s.' % ', '.join(fx))
        son = ['%s (%s)' % (k, ', '.join('%s à %s' % (court(x), court(y)) for x, y in q[:4]) + ('…' if len(q) > 4 else '')) for k, _, q in X]
        ton = ' ; '.join(filter(None, ['style : ' + st[0] if st else '', 'ambiance : ' + liste(am) if am else '']))
        L.append('_Son : %s._' % ' ; '.join(filter(None, [', '.join(son), ton])) if son or ton else '_Son : aucun indice._'); L.append('')
    return '\n'.join(L)

def vierge(t):   # le modèle écrit par le serveur à la création d'un mix : une seule phase « Début », sans une ligne de texte
    L = [x.strip() for x in t.lstrip('\ufeff').splitlines()]; L = [x for x in L if x and not x.startswith('=')]
    return len(L) == 2 and L[0].endswith('DESCRIPTIF') and re.match(r'^\[00:00 => \d\d:\d\d\] Début$', L[1]) is not None

def main():
    mix = os.path.abspath(sys.argv[1]); cfg = json.load(open(os.path.join(mix, 'mix.json'), encoding='utf-8-sig')); pj = os.path.join(mix, 'sons.js')
    if not os.path.exists(pj): print('pas de sons.js : lancer d\'abord reconnaissance.py'); return 2
    t = rediger(lire_js(pj), cfg.get('title', os.path.basename(mix)))
    def ecrire(p):
        with open(p + '.tmp', 'w', encoding='utf-8', newline='\n') as f: f.write(t)
        os.replace(p + '.tmp', p)
    d = os.path.join(mix, cfg['descriptif']); pp = os.path.join(mix, 'descriptif-propose.txt')
    if os.path.exists(d) and vierge(open(d, encoding='utf-8-sig').read()):   # pas de copie en double dans le dossier du mix
        ecrire(d); print('DESCRIPTIF: rempli d\'après les sons entendus (il était vide)')
    else: ecrire(pp); print('DESCRIPTIF: proposition écrite dans descriptif-propose.txt ; le tien n\'a pas été touché')
    return 0
if __name__ == '__main__': sys.exit(main())
