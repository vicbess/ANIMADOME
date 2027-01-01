"""Tutoriels en images (docs/img/) : un GIF par grande étape, plus guide.json (lu par help.js, bouton « ? »). Les mêmes GIF illustrent le README.
Usage : serveur lancé sur 8766 (serve.ps1 -Port 8766), puis python tools/guide-gifs.py [n° d'étape ...]   (GUIDE_URL et GUIDE_PORT : autre adresse, autre port d'Edge)
Modules Python : websocket-client et pillow (dans un venv à part). Edge sans fenêtre, profil jetable ; toute écriture de la page est bloquée (rien n'est enregistré, envoyé ni publié).
Une image = (titre, astuce, script qui prépare l'écran puis rend le ou les éléments à montrer[, options]) ; options : clic (point ou élément à cliquer d'abord), anim (nombre d'images animées, instant de départ), large (largeur minimale cadrée).
Mix montré : pyrobeats, sauf 4e valeur de l'étape. L'étape « ambi » demande un mix dont l'ambisonie est créée, avec un son ajouté et placé (GUIDE_AMBI : son nom, sylvasonic par défaut)."""
import base64, io, json, os, subprocess, sys, tempfile, time, urllib.request
import websocket
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'docs', 'img')
URL = os.environ.get('GUIDE_URL', 'http://localhost:8766') + '/show.html?mix='
PORT = int(os.environ.get('GUIDE_PORT', '9333'))
EDGE = r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
VW, VH, DPR, W, H, TOP, PAS = 1280, 720, 1.5, 1000, 580, 92, 220   # fenêtre, netteté, taille de l'image, bandeau du titre, ms entre deux images animées

BLOCK = """
(()=>{ const F=window.fetch; let gj=null; window.fetch=(u,o)=>{ const s=String(u); if(o&&o.method&&o.method!=='GET'&&!/anim-versions|rec-ambi\?do=(list|status)&/.test(s)){ if(/name=graphs\.json/.test(s)) gj=o.body; return Promise.resolve(new Response('OK')); } if(gj!==null&&/graphs\.json\?/.test(s)) return Promise.resolve(new Response(gj)); return F(u,o); }; navigator.sendBeacon=()=>true; })();   /* l'animation nodale de démonstration reste en mémoire : la page la relit comme si elle était enregistrée */
"""
HELPERS = """
window.W8=ms=>new Promise(r=>setTimeout(r,ms)); window.gQ=s=>document.querySelector(s);
window.gB=t=>[...document.querySelectorAll('button,.tab,[role=button]')].find(x=>x.offsetParent&&x.textContent.trim().toLowerCase().startsWith(t.toLowerCase()));
window.gTL=(t,y)=>{ const r=gQ('#tl').getBoundingClientRect(); return { x:r.left+(t-VW0)/(VW1-VW0)*r.width, y:r.top+y*r.height/gQ('#tl').height }; };
window.gBox=(p,w,h)=>({ left:p.x-w/2, top:p.y-h/2, width:w, height:h });
window.gReset=async()=>{ gClear(); const gd=[...document.querySelectorAll('#gphDlg button')].find(b=>b.textContent.trim()==='Annuler'); if(gd) gd.click(); if(window.GRAPH&&GRAPH.dockFerme) GRAPH.dockFerme(); document.querySelectorAll('#mxBox,#verModal').forEach(e=>e.remove()); document.querySelectorAll('button[data-k=""],button[data-r=""]').forEach(b=>b.click()); const m=gQ('#mixMenu'); if(m) m.hidden=true; document.querySelectorAll('.pubmenu.open').forEach(e=>e.classList.remove('open')); dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'})); document.body.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true})); await W8(250); };
window.gClear=()=>document.querySelectorAll('.gHL').forEach(e=>e.remove());
/* encadre les éléments, assombrit le reste (un seul élément), pose un curseur, rend le cadre utile */
window.gShow=els=>{ gClear(); const vis=e=>{ let r=e.getBoundingClientRect(), t=r.top, b=r.bottom; for(let p=e.parentElement;p&&p!==document.body;p=p.parentElement) if(getComputedStyle(p).overflowY!=='visible'){ const q=p.getBoundingClientRect(); t=Math.max(t,q.top); b=Math.min(b,q.bottom); } return { left:r.left, top:t, width:r.width, height:Math.max(12,b-t) }; };
  const L=(Array.isArray(els)?els:[els]).filter(Boolean).map(e=>e.getBoundingClientRect?vis(e):e); if(!L.length) return null; const add=c=>{ const d=document.createElement('div'); d.className='gHL'; d.style.cssText='position:fixed;pointer-events:none;'+c; document.body.appendChild(d); return d; };
  L.forEach(r=>add('z-index:200000;border:3px solid #ffe14a;border-radius:10px;box-shadow:0 0 12px #ffe14a99'+(L.length===1?',0 0 0 3000px #0007':'')+';left:'+(r.left-5)+'px;top:'+(r.top-5)+'px;width:'+(r.width+10)+'px;height:'+(r.height+10)+'px'));
  const r=L[L.length-1]; if(r.width<420) add('z-index:200001;left:'+(r.left+r.width-10)+'px;top:'+(r.top+r.height-8)+'px;filter:drop-shadow(0 2px 3px #000)').innerHTML='<svg width="26" height="32" viewBox="0 0 13 16"><path d="M1 1v12l3.2-2.8L6.4 15l2.2-1L6.5 9.5H11z" fill="#fff" stroke="#000"/></svg>';
  const a=Math.min(...L.map(r=>r.left)), b=Math.min(...L.map(r=>r.top)); return { x:a, y:b, w:Math.max(...L.map(r=>r.left+r.width))-a, h:Math.max(...L.map(r=>r.top+r.height))-b }; };
aiPoll=async()=>true; aiOn=true; aiApply(); au.muted=true; au.pause(); au.currentTime=560; if(gQ('#geoNumBtn').classList.contains('on')) gQ('#geoNumBtn').click();
"""
AMBI = "gB('AMBISONIE').click(); await W8(2500); "
MENU = "gQ('#bMix').click(); "
def item(n): return MENU + f"gB('{n}').click(); await W8(700); "
# EVENT BANK : les vignettes, puis la fiche d'un effet (un clic sur sa vignette)
EB = "gB('EVENT BANK').click(); await W8(600); if(!gQ('.evc.act')){ ([...document.querySelectorAll('.evc')].find(e=>e.textContent.trim()==='PulseSlow')||gQ('.evc')).click(); await W8(600); } "
# onglet GRAPH ouvert sur une animation de démonstration (un modèle, gardé en mémoire : rien n'est enregistré)
GR = "if(gQ('#gViz')&&gQ('#gViz').classList.contains('on')) gQ('#gViz').click(); if(!GRAPH.etat.graphs['Ma couronne']){ GRAPH.ecris('Ma couronne',JSON.parse(JSON.stringify(GRAPH.MODELES['Couronnes au kick'])),{ brouillon:true }); await W8(300); } if(!document.body.classList.contains('gphOn')){ gB('GRAPH').click(); await W8(800); } const gs=gQ('#gSel'); if(gs.value!=='Ma couronne'){ gs.value='Ma couronne'; gs.dispatchEvent(new Event('change')); await W8(700); } "
NOEUD = "(()=>{ const n=[...document.querySelectorAll('#gMid .gN')].find(x=>/^Rythme/.test(x.textContent.trim())), r=n.querySelector('.gNh').getBoundingClientRect(); return { x:r.left+30, y:r.top+r.height/2 }; })()"

GUIDES = [
 ('son', 'Partir du son', [
  ('Récupère ton morceau', 'Colle une adresse : vidéo ou playlist, l’audio arrive dans la meilleure qualité.', "gB('DL YOUTUBE').click(); await W8(400); const i=[...document.querySelectorAll('input')].find(e=>e.offsetParent&&/URL/.test(e.placeholder)); i.value='https://www.youtube.com/watch?v=…'; return i;"),
  ('Crée ton mix', 'Un mix, c’est un audio et toutes les animations posées dessus.', "gB('DESCRIPTIF').click(); " + MENU + "return gQ('#mixNew');"),
  ('Choisis ses fichiers', 'A : ce que tu écoutes. B : les pistes séparées, si tu les as, pour une analyse plus fine.', MENU + "gQ('#mixNew').click(); await W8(500); gQ('#newName').value='MON MIX'; return [gQ('#newName'),gQ('#aBtn'),gQ('#bBtn')];", {'large': 760}),
  ('L’analyse écoute pour toi', 'Kicks, basses, voix, montées : les animations viendront se caler dessus.', "return gQ('#tl');"),
 ]),
 ('ambi', 'Le son dans le dôme', [
  ('Ton mix y est déjà', 'L’ambisonie se crée toute seule à la fin de l’analyse : le mix entier, réparti dans le dôme.', AMBI + "return gB('placer').closest('.am-t');", {'large': 760}),
  ('Ajoute tes propres sons', 'Un bruitage, une voix, un instrument : ils se posent par-dessus le mix, à l’instant choisi.', AMBI + "return [gB('+ Ajouter un son'),gQ('[data-start]')];", {'large': 760}),
  ('Donne-leur une place', 'Glisse la croix : le centre est au-dessus de toi, le bord à l’horizon. Plusieurs clefs font un trajet.', AMBI + "return gQ('.domewrap');", {'large': 1280}),
  ('Écoute au casque', 'Coche cette case : chaque son placé s’entend là où est sa croix.', AMBI + "const e=gQ('[data-a=retour]').closest('.am-r'); e.scrollIntoView({block:'center'}); await W8(300); return e;", {'large': 760}),
  ('Mets à jour, puis exporte', 'Rien n’entre dans le fichier avant ce bouton. « Exporter… » le copie où tu veux.', AMBI + "const i=gQ('[data-start]'); i.value='6:30.0'; i.dispatchEvent(new Event('change',{bubbles:true})); await W8(900); return gQ('.am-final');", {'large': 760}),
 ], os.environ.get('GUIDE_AMBI', 'sylvasonic')),
 ('style', 'Trouver une direction', [
  ('Écris l’univers en 10 lignes', 'Ce qu’on doit ressentir, les images en tête, et ce que tu ne veux surtout pas voir.', item('Description globale') + "return gQ('#mxTxt');", {'large': 720}),
  ('Choisis peu de couleurs', 'Clique dans la palette. Trois à cinq teintes suffisent pour un look reconnaissable.', item('Nuancier') + "return gQ('#mxBox .grid');", {'large': 720}),
  ('Donne-leur un rôle', 'La dominante prend la moitié de la lumière ; le flash se garde pour les coups forts.', item('Nuancier') + "return [gQ('#mxSel'),gQ('#mxPart')];", {'large': 720}),
  ('Laisse-toi guider par les harmonies', 'Entoure une couleur, puis ajoute ses voisines, sa complémentaire ou un trio.', item('Nuancier') + "return gQ('[data-h]').closest('.r');", {'large': 720}),
 ]),
 ('phases', 'Raconter en phases', [
  ('Repère les bascules', 'Une phase, une idée. On en change quand le son change : cassure, montée, drop.', "return gQ('#tl');"),
  ('Coupe au bon instant', 'Place la lecture, clique sur la barre des phases, puis « Insert new phase ».', "return gB('Insert new phase');", {'clic': "gTL(560,24)", 'large': 760}),
  ('Décris ce que tu veux voir', 'Une forme, un mouvement, un lien avec le son : « les braises gonflent à chaque kick ».', "return [gB('Éditer la description'),gQ('#phTechView')];", {'large': 760}),
 ]),
 ('anim', 'Donner vie', [
  ('Lance la création', 'L’IA lit ta description, ton nuancier et l’analyse du son.', "return gQ('#mkBtn');"),
  ('Le décor d’abord', 'Les animations de base installent l’ambiance. Les events viendront la ponctuer.', "gQ('#mkBtn').click(); await W8(500); return gQ('[data-k=base]');"),
  ('Regarde en boucle', '« Loop da Phase » et le son à fond : une phase se juge en mouvement.', "au.currentTime=612; await W8(500); return [gQ('#loopBtn'),gQ('.domewrap')];", {'anim': (14, 611), 'large': 1280}),
  ('Retouche avec tes mots', '« Plus lent », « garde le centre noir », « la vague part du sol » : écris-le au prompteur.', "const p=gQ('#promptIn'); p.value='Plus lent au début, et garde le centre noir'; return p;", {'large': 760}),
  ('Soigne les passages', '« Clean anim » cherche les contradictions et adoucit les transitions entre phases.', "gQ('#promptIn').value=''; return gQ('#cleanBtn');"),
 ]),
 ('events', 'Rythmer et ponctuer', [
  ('Un event, un moment fort', 'Rare et bien placé, il frappe plus fort. Ici, l’éruption à 10:10.', "gB('JOURNAL').click(); return null;", {'anim': (16, 609.6), 'dome': True}),
  ('Pioche dans l’EVENT BANK', 'Les effets sont rangés par thème. Clique une vignette : elle dit ce qu’elle fait.', "gB('EVENT BANK').click(); await W8(600); return gQ('#eventList');", {'large': 760}),
  ('Pose-le là où tu écoutes', 'Règle sa durée et sa couleur, puis « + Ajouter » à l’instant de lecture (ou glisse la vignette).', EB + "return gQ('.evc.act');", {'large': 760}),
  ('Cale-le à l’oreille', 'En « Vue Phase », glisse l’event sur la timeline et étire sa poignée de fin.', EB + "gQ('.evadd').click(); await W8(700); gQ('#phaseBtn').click(); await W8(900); return [gQ('#phaseBtn'),gQ('#tl')];", {'large': 1280}),
  ('Règle-le, clé par clé', 'Clique un effet posé : ses réglages prennent la place des onglets. Le losange pose une clé.', "if(gQ('#phaseBtn').textContent.includes('Phase')) gQ('#phaseBtn').click(); gB('JOURNAL').click(); await W8(300); const e=EV.find(x=>x.name==='Éruption'&&x.on>600); au.currentTime=e.on+1; await W8(300); GRAPH.reglages({ ev:e }); await W8(900); for(let x=gQ('#gphDock');x&&!x.classList.contains('side');x=x.parentElement) if(x.scrollHeight>x.clientHeight+30) x.scrollTop=215; await W8(300); return gQ('#gphDock');", {'large': 760}),
  ('Écoute chaque couche', 'Dans le JOURNAL, coupe ou isole une animation pour savoir à quoi elle sert.', "if(gQ('#phaseBtn').textContent.includes('Phase')) gQ('#phaseBtn').click(); gB('JOURNAL').click(); await W8(500); return gQ('#evChips');", {'large': 760}),
 ]),
 ('graph', 'Fabriquer ses animations', [
  ('Ouvre l’onglet GRAPH', 'Une animation se fabrique en reliant des briques. Le dôme la montre en direct, en boucle.', GR + "return null;"),
  ('Pars d’un modèle', 'Un graphe vide, un modèle simple, ou un effet de la bibliothèque à transformer.', GR + "gQ('#gNew').click(); await W8(600); return gQ('#gphDlg .gD');", {'large': 900}),
  ('Relie les briques', 'Chaque prise a la couleur de son type : un fil ne se branche que là où il a un sens.', GR + "gQ('#gCadre').click(); await W8(500); return gQ('#gMid');", {'large': 900}),
  ('Regarde chaque signal', '« Visualiseurs » : chaque nœud montre ce qu’il sort, en petit dôme ou en courbe.', GR + "gQ('#gViz').click(); await W8(300); gQ('#gRange').click(); await W8(300); gQ('#gCadre').click(); await W8(1500); return gQ('#gMid');", {'large': 900}),
  ('Expose tes réglages', 'Seuls les réglages exposés s’animent ensuite sur la timeline : à toi de les choisir.', GR + "gQ('#gCadre').click(); await W8(400); return gQ('#gIns');", {'clic': NOEUD, 'large': 760}),
  ('Pose-la sur la timeline', 'À l’instant de lecture. Elle est aussi rangée dans l’EVENT BANK, avec les autres.', GR + "return gQ('#gPose');", {'large': 760}),
  ('Ouvre un effet existant', 'Dans l’EVENT BANK, « Graphe » montre les briques d’un effet : fais-en ta version.', "gB('EVENT BANK').click(); await W8(500); " + EB + "return [...document.querySelectorAll('.evc.act button')].find(b=>b.textContent.trim()==='Graphe');", {'large': 760}),
 ]),
 ('recul', 'Prendre du recul', [
  ('Tourne autour en 3D', 'Glisse pour bouger la caméra : une forme lisible à plat peut se perdre sur le dôme.', "gQ('#b3d').click(); await W8(900); au.currentTime=612; await W8(600); return null;", {'anim': (16, 610), 'dome': True, 'orbite': True}),
  ('Compare deux versions', 'À gauche l’actuelle, à droite une publication ou une sauvegarde, sur le même son.', "gQ('#b2d').click(); au.currentTime=612; gQ('#bCmp').click(); await W8(8000); return [gQ('#cmpCur .cmpPick'),gQ('#cmpName .cmpPick')];", {'large': 1280}),
  ('Va droit aux changements', 'En vert, les passages qui diffèrent. Clique dessus pour les revoir.', "for(let k=0;k<40;k++){ await W8(700); } return gQ('#tl');", {'large': 1280}),
 ]),
 ('partage', 'Partager', [
  ('Publie tes phases', 'Description, nuancier et events partent avec elles. L’audio, lui, reste chez toi.', "if(document.body.classList.contains('cmpOn')) gQ('#bCmp').click(); await W8(400); if(!gQ('#pubMenuBtn').offsetParent){ gQ('#calepBtn').click(); await W8(400); } gQ('#pubMenuBtn').click(); await W8(300); return gQ('#pubMenu .pubpanel');"),
  ('Récupère le travail des autres', 'Phase par phase ou tout d’un coup. Une sauvegarde est faite, tu peux annuler.', "if(!gQ('#updMenuBtn').offsetParent){ gQ('#calepBtn').click(); await W8(400); } gQ('#updMenuBtn').click(); await W8(300); return gQ('#updMenu .pubpanel');"),
 ]),
]

class CDP:
    def __init__(self, url):
        self.ws = websocket.create_connection(url, max_size=None, suppress_origin=True); self.n = 0
    def send(self, method, **params):
        self.n += 1; self.ws.send(json.dumps({'id': self.n, 'method': method, 'params': params}))
        while True:
            m = json.loads(self.ws.recv())
            if m.get('id') == self.n:
                if 'error' in m: raise RuntimeError(m['error'])
                return m.get('result', {})
    def js(self, code):
        r = self.send('Runtime.evaluate', expression='(async()=>{' + code + '})()', awaitPromise=True, returnByValue=True)
        if 'exceptionDetails' in r: raise RuntimeError(r['exceptionDetails']['exception'].get('description', code))
        return r['result'].get('value')
    def click(self, p):
        for t in ('mousePressed', 'mouseReleased'): self.send('Input.dispatchMouseEvent', type=t, x=p['x'], y=p['y'], button='left', clickCount=1)
    def shot(self):
        return Image.open(io.BytesIO(base64.b64decode(self.send('Page.captureScreenshot', format='png')['data']))).convert('RGB')

def cadre(box, large):
    """Rectangle de l'écran à montrer : le sujet entouré de contexte, aux proportions de l'image."""
    if not box: box = {'x': 0, 'y': 0, 'w': VW, 'h': VH}
    w = min(VW, max(large, box['w'] + 90, (box['h'] + 80) * W / H)); h = w * H / W
    if h > VH: h = VH; w = h * W / H
    if box['w'] + 40 > w: w = VW; h = VH   # sujet plus large que le cadre : tout l'écran
    x = min(max(0, box['x'] + box['w'] / 2 - w / 2), VW - w); y = min(max(0, box['y'] + box['h'] / 2 - h / 2), VH - h)
    return x, y, w, h

def image(img, c, titre, astuce, i, n):
    x, y, w, h = c; img = img.crop([round(v * DPR) for v in (x, y, x + w, y + h)]); k = min(W / img.width, H / img.height)
    img = img.resize((round(img.width * k), round(img.height * k)), Image.LANCZOS)
    out = Image.new('RGB', (W, TOP + H), (12, 12, 18)); out.paste(img, ((W - img.width) // 2, TOP + (H - img.height) // 2)); d = ImageDraw.Draw(out)
    d.rectangle((0, 0, W, TOP - 1), fill=(24, 24, 34)); d.rectangle((0, TOP - 4, round(W * i / n), TOP - 1), fill=(255, 225, 74))
    d.ellipse((20, 18, 72, 70), fill=(255, 225, 74)); d.text((46, 44), str(i), font=ImageFont.truetype('segoeuib.ttf', 30), fill=(20, 20, 28), anchor='mm')
    d.text((92, 10), titre, font=ImageFont.truetype('segoeuib.ttf', 30), fill=(255, 255, 255))
    s = 20
    while s > 14 and d.textlength(astuce, font=ImageFont.truetype('segoeui.ttf', s)) > W - 110: s -= 1
    d.text((93, 52), astuce, font=ImageFont.truetype('segoeui.ttf', s), fill=(200, 200, 214))
    return out

def manifeste():
    L = []
    for k, (id_, titre, steps, *_) in enumerate(GUIDES, 1):
        f = f'guide-{k}-{id_}.gif'; p = os.path.join(OUT, f)
        L.append({'id': id_, 'titre': titre, 'fichier': f, 'version': int(os.path.getmtime(p)) if os.path.exists(p) else 0, 'pas': PAS, 'images': [(s[3] if len(s) > 3 else {}).get('anim', (1,))[0] for s in steps]})
    with open(os.path.join(OUT, 'guide.json'), 'w', encoding='utf-8', newline='\n') as fh: json.dump({'etapes': L}, fh, ensure_ascii=False, indent=1)

def main():
    os.makedirs(OUT, exist_ok=True); prof = tempfile.mkdtemp(prefix='guide-edge-')
    edge = subprocess.Popen([EDGE, '--headless=new', f'--remote-debugging-port={PORT}', f'--user-data-dir={prof}', f'--window-size={VW},{VH}', '--mute-audio', '--enable-unsafe-swiftshader', 'about:blank'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(60):
            try: tabs = json.load(urllib.request.urlopen(f'http://127.0.0.1:{PORT}/json', timeout=1)); break
            except Exception: time.sleep(.5)
        c = CDP(next(t for t in tabs if t['type'] == 'page')['webSocketDebuggerUrl'])
        c.send('Page.enable'); c.send('Runtime.enable'); c.send('Emulation.setDeviceMetricsOverride', width=VW, height=VH, deviceScaleFactor=DPR, mobile=False); c.send('Page.addScriptToEvaluateOnNewDocument', source=BLOCK)
        for k in [int(a) for a in sys.argv[1:]] or range(1, len(GUIDES) + 1):
            id_, titre, steps, *mix = GUIDES[k - 1]
            c.send('Storage.clearDataForOrigin', origin=URL.split('/show')[0], storageTypes='local_storage'); c.send('Page.navigate', url='about:blank'); c.send('Page.navigate', url=URL + (mix[0] if mix else 'pyrobeats')); time.sleep(8); c.js(HELPERS); time.sleep(.8)
            frames, durees, planche = [], [], []
            for i, (t, a, code, *o) in enumerate(steps, 1):
                o = o[0] if o else {}; box = None
                try:
                    c.js('await gReset();')
                    if 'clic' in o: c.click(c.js('return ' + o['clic'])); time.sleep(.7)
                    box = c.js('const e=await (async()=>{' + code + '})(); await W8(150); return gShow(e||[]);')
                    if o.get('dome'): box = c.js("gClear(); const r=gQ('.domewrap').getBoundingClientRect(); return { x:r.x, y:r.y, w:r.width, h:r.height };")
                except Exception as e: print(f'  étape {k}.{i} : {str(e)[:300]}')
                time.sleep(.6); cad = cadre(box, o.get('large', 660)); n, t0 = o.get('anim', (1, None)); cad = (box['x'], box['y'], box['w'], box['h']) if o.get('dome') else cad
                for q in range(n):
                    if t0 is not None: c.js(f'au.currentTime={t0 + q * PAS / 1000}; await W8(130);')
                    if o.get('orbite'):   # la caméra tourne : un vrai glisser à la souris
                        mx, my = box['x'] + box['w'] / 2, box['y'] + box['h'] / 2
                        for ty, dx in (('mousePressed', 0), ('mouseMoved', 14), ('mouseReleased', 14)): c.send('Input.dispatchMouseEvent', type=ty, x=mx + dx, y=my, button='left', buttons=1, clickCount=1)
                        time.sleep(.12)
                    frames.append(image(c.shot(), cad, t, a, i, len(steps))); durees.append(PAS if n > 1 else 5000)
                planche.append(frames[-1])
            pal = [f.quantize(colors=128, method=Image.MEDIANCUT, dither=Image.NONE) for f in frames]
            path = os.path.join(OUT, f'guide-{k}-{id_}.gif'); pal[0].save(path, save_all=True, append_images=pal[1:], duration=durees, loop=0, optimize=True)
            w, h = W // 2, (TOP + H) // 2; sheet = Image.new('RGB', (w * 2, h * ((len(planche) + 1) // 2)))
            for i, f in enumerate(planche): sheet.paste(f.resize((w, h), Image.LANCZOS), ((i % 2) * w, (i // 2) * h))
            ctl = os.path.join(tempfile.gettempdir(), f'guide-{k}.png'); sheet.save(ctl); print(os.path.basename(path), os.path.getsize(path) // 1024, 'Ko', ctl, len(frames), 'images')
    finally: edge.terminate()
    manifeste()

if __name__ == '__main__': main()
