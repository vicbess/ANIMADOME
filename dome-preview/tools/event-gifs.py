"""Vignettes animées de l'Event Bank : assets/events/<nom>.gif, et leurs mesures (mesures.js : partie visible, teintes, surface), une par event de l'outil (BANK et TOOL_LIB), dessinée par la page elle-même (evVignette).
À relancer après l'ajout ou la modification d'un event de l'outil. Un event sans GIF reste visible : la page le dessine à l'ouverture.
Usage : serveur lancé (serve.ps1 -Port 8766), puis python tools/event-gifs.py [nom d'event ...]   (GUIDE_URL : autre adresse ; GIF_MIX : mix où chercher les sons, le premier sert aux events sans son)
Modules : websocket-client, pillow. Edge sans fenêtre, profil jetable ; rien n'est écrit par la page."""
import base64, io, json, os, subprocess, sys, tempfile, time, unicodedata, urllib.request, re
from concurrent.futures import ThreadPoolExecutor
import websocket
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'assets', 'events')
URL = os.environ.get('GUIDE_URL', 'http://localhost:8766') + '/show.html?mix='
MIX = os.environ.get('GIF_MIX', 'pyrobeats,sylvasonic,bass-cour').split(',')
PORT, EDGE, W, N, COUL = 9337, r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe', 208, 14, 24   # dessinée en 208 px, réduite à 104
JS = """const n=%s, src=evLibEvent(n,40); if(!src) return null; eventView=true; window.EV_MESURES=null; const m=evMesure(src,[40,51.35,73.3,96.85,120.1,151.7,188.25,203.9]); evMesMem.set(n,m); const v=evVignette(evBankCopie(src),%d,%d), c=document.createElement('canvas'); c.width=v.w*v.im.length; c.height=v.w; const x=c.getContext('2d'); v.im.forEach((m,i)=>x.drawImage(m,i*v.w,0));
const d=x.getImageData(0,0,c.width,c.height).data; let s=0; for(let i=0;i<d.length;i+=16) s+=Math.max(0,Math.max(d[i],d[i+1],d[i+2])-50); return { m, ms:v.ms, s:s/d.length, live:src.fx.some(evLive), neutre:evPoseMem.get(n).neutre, png:c.toDataURL('image/png').split(',')[1] };"""

def slug(n): return re.sub('[^a-z0-9]+', '-', ''.join(c for c in unicodedata.normalize('NFD', n) if not unicodedata.combining(c)).lower())

class Page:
    def __init__(self, mix):
        t = json.loads(urllib.request.urlopen(urllib.request.Request(f'http://127.0.0.1:{PORT}/json/new?about:blank', method='PUT')).read())
        self.ws = websocket.create_connection(t['webSocketDebuggerUrl'], suppress_origin=True, timeout=120); self.n = 0
        self.send('Page.enable'); self.send('Page.addScriptToEvaluateOnNewDocument', source="(()=>{ const F=window.fetch; window.fetch=(u,o)=>o&&o.method&&o.method!=='GET'?Promise.resolve(new Response('OK')):F(u,o); navigator.sendBeacon=()=>true; })()")
        self.send('Page.navigate', url=URL + mix); time.sleep(5)
    def send(self, method, **p):
        self.n += 1; self.ws.send(json.dumps({'id': self.n, 'method': method, 'params': p}))
        while True:
            m = json.loads(self.ws.recv())
            if m.get('id') == self.n: return m.get('result', {})
    def js(self, code):
        r = self.send('Runtime.evaluate', expression='(async()=>{' + code + '})()', awaitPromise=True, returnByValue=True)
        if 'exceptionDetails' in r: raise RuntimeError(r['exceptionDetails']['exception'].get('description', code)[:400])
        return r['result'].get('value')

def ecrire(nom, r):
    b = Image.open(io.BytesIO(base64.b64decode(r['png']))).convert('RGB'); im = [b.crop((i * W, 0, i * W + W, W)).resize((W // 2, W // 2), Image.LANCZOS) for i in range(N)]
    bande = Image.new('RGB', (W // 2 * N, W // 2)); [bande.paste(m, (i * W // 2, 0)) for i, m in enumerate(im)]; px = [p for p in bande.getdata() if max(p) > 45] or [(35, 35, 44)]   # palette commune, tirée des pixels allumés (sinon le noir la prend toute)
    col = Image.new('RGB', (len(px), 1)); col.putdata(px); q = col.quantize(COUL - 3, Image.Quantize.MEDIANCUT).getpalette()[:(COUL - 3) * 3]; pal = Image.new('P', (1, 1)); pal.putpalette([0, 0, 0, 16, 16, 20, 32, 32, 40] + q)
    im = [m.quantize(palette=pal, dither=Image.Dither.NONE) for m in im]; f = os.path.join(OUT, slug(nom) + '.gif')
    im[0].save(f, save_all=True, append_images=im[1:], duration=int(min(200, max(60, r['ms'])) // 10 * 10), loop=0, optimize=True, disposal=1); return os.path.getsize(f)

def main():
    os.makedirs(OUT, exist_ok=True); prof = tempfile.mkdtemp()
    edge = subprocess.Popen([EDGE, '--headless=new', f'--remote-debugging-port={PORT}', f'--user-data-dir={prof}', '--window-size=1280,720', '--mute-audio', '--enable-unsafe-swiftshader', 'about:blank'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(40):
            try: urllib.request.urlopen(f'http://127.0.0.1:{PORT}/json/version').read(); break
            except OSError: time.sleep(.25)
        with ThreadPoolExecutor(len(MIX)) as ex:
            pages = list(ex.map(Page, MIX)); noms = sys.argv[1:] or pages[0].js("return [...new Set([...Object.keys(BANK),...Object.keys(TOOL_LIB)])]")
            def tout(p): return {n: p.js(JS % (json.dumps(n), N, W)) for n in noms if p is pages[0] or n in sons}
            sons = set(); A = tout(pages[0]); sons = {n for n, r in A.items() if r and r['live'] and n not in ('EmptyBars',)}
            reste = list(ex.map(tout, pages[1:])); total = 0; mes = {}
            for n, r in A.items():
                if not r: print('absent', n); continue
                for B in reste:
                    q = B.get(n)
                    if q and ((r['neutre'] and not q['neutre']) or (r['neutre'] == q['neutre'] and q['s'] > r['s'] * 1.3)): r = q
                t = ecrire(n, r); total += t; mes[n] = {'v': A[n]['m']['v'], 't': r['m']['t'], 's': r['m']['s']}
                if r['neutre'] or r['s'] < .02: print('à regarder :', n, 'neutre' if r['neutre'] else '', round(r['s'], 2))
            if not sys.argv[1:]:
                with open(os.path.join(OUT, 'mesures.js'), 'w', encoding='utf-8', newline='\n') as f: f.write('/* écrit par tools/event-gifs.py : ne pas éditer (v : partie visible, t : étendue des teintes, s : surface éclairée) */\nwindow.EV_MESURES=' + json.dumps(mes, ensure_ascii=False, separators=(',', ':')) + ';\n')
            for n in noms:
                m = pages[0].js(f'return evSansListe({json.dumps(n)})')
                if m: print('À RANGER (obligatoire) :', n, '->', ' et '.join(m))
            print(len(A), 'vignettes,', total // 1024, 'Ko au total')
    finally:
        edge.terminate()

if __name__ == '__main__': main()
