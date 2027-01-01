/* ANIMADÔME, animations nodales : LA BIBLIOTHÈQUE CONVERTIE (se charge après briques.js et moteur.js).
   Des effets déjà écrits en JavaScript dans l'outil (les 16 de la banque, puis des effets et des events), réécrits en graphes : mêmes formules, même rendu, mais ouverts, modifiables, et animables.
   Ce sont des MODÈLES (on en fait une copie dans son mix : onglet GRAPH, « Nouvelle animation », ou l'outil MCP lire_modele) et, pour les entrées qui portent `rem` (fin du fichier),
   LE RENDU MÊME de l'effet dans la page : l'ancien code JavaScript a été supprimé le 1er janv. 2027 (accord de l'auteur : correspondance de plus de 85 % avec l'original, mesurée ; originaux dans Git, v3.2.0).
   Modifier un graphe qui porte `rem` change donc le rendu des mix qui emploient cet effet.
   Chaque entrée dit d'où elle vient (src), si elle est fidèle à l'original (fid) et donne le graphe (def). RÈGLE : chaque graphe expose des paramètres (niveau, vitesse ou direction, réglages propres).
   Les graphes sont écrits avec quelques raccourcis (N = un nœud, mul, add… = un calcul) pour rester lisibles ; GRAPH.BIBLIO contient ensuite des graphes ordinaires, rangés automatiquement.
   RM : sur le dôme d'Animadôme, les effets d'origine comptent la distance au centre de 0 à 0,803 (le bord), les briques de 0 à 1 ; « r × RM » retrouve donc la distance d'origine.
   Ce fichier ne dépend ni de la page ni du dôme : il tourne aussi dans Node (tools/mcp-animadome.js). */
(function(G){
'use strict';
const RM=0.80298, TAU=6.283185307179586;
const P=(id,nom,def,min,max,pas)=>({ id, nom, def, min, max, pas }), pin=id=>({ in:id });
let nodes, links, nb;
/* N(brique, entrées, réglages) pose un nœud et rend son identifiant. Une entrée vaut : un nombre, { in:paramètre exposé }, [nœud, sortie] (un fil), ou un nœud seul (un fil depuis sa première sortie). */
const sortie1=id=>{ const t=nodes[id].t, k=G.NODES[t]||null; return k?k.outs[0].id:G.LIB[t].g.outs[0].id; };
const N=(t,v,o)=>{ const id=(t.replace(/[^A-Za-z]/g,'').slice(0,5).toLowerCase()||'n')+(++nb), nd={ t }; if(o) nd.o=o; nodes[id]=nd;
  for(const k in v||{}){ const x=v[k]; if(Array.isArray(x)) links.push([x[0],x[1],id,k]); else if(typeof x==='string'&&x[0]!=='#') links.push([x,sortie1(x),id,k]); else { nd.v=nd.v||{}; nd.v[k]=x; } } return id; };
const op=q=>(a,b)=>N('math',{ a, b },{ op:q }), mul=op('*'), add=op('+'), sub=op('-'), div=op('/'), mod=op('mod'), mx=op('max'), mn=op('min'), pw=op('pow');
const f=(q,x)=>N('fonction',{ x },{ f:q });
const si=(a,b,alors,sinon)=>N('si',{ a, b, alors, sinon });   /* a > b ? alors : sinon */
const tsv=(t,s,v)=>N('tsv',{ t, s, v });
const B={};
function entree(nom,src,fid,d,span,tail,cat,forme,ins,fab){ nodes={}; links=[]; nb=0; fab(); B[nom]={ src, fid, def:G.range({ d, span, tail, cat, forme, ins, nodes, links }) }; }

/* ---------- Les 16 effets de la banque (« Bank ») : une valeur de 0 à 1 par LED, passée dans un dégradé (blanc par défaut), avec les mêmes fondus d'entrée et de sortie ---------- */
const VN=[P('vitesse','Vitesse',1,0,4,.05), P('niveau','Niveau',1,0,2,.01)];
function banque(nom,d,cat,forme,ins,fab){ entree(nom,'banque','fidèle',d,4,.3,cat,forme,VN.concat(ins),()=>{ const tm=N('temps',{ vitesse:pin('vitesse') }), age=mul([tm,'u'],[tm,'duree']), env=si([tm,'duree'],0,mul(f('smooth',div(age,.25)),f('smooth',div(sub([tm,'duree'],age),.35))),1);
  /* comme dans l'effet d'origine, le niveau, le poids et les fondus (0,25 s à l'entrée, 0,35 s à la sortie) descendent LE LONG du dégradé : une lave qui s'éteint repasse par le rouge sombre */
  const v=mul(mul(mul(f('clamp',fab(tm)),pin('niveau')),env),[tm,'poids']), dg=N('degrade',{ v },{ grad:'Blanc' }); N('sortie',{ couleur:[dg,'c'], niveau:si(v,.004,1,0), entree:0, fin:0 },{ poids:'non' }); }); }   /* sous 0,004 : rien (même un dégradé qui ne part pas du noir reste éteint) */
const rayon=()=>mul([N('pos'),'r'],RM);   /* la distance au centre, comptée comme dans les effets d'origine */

banque('PulseSlow',"Respiration de tout le dôme, lente et régulière.",['Basics'],['Full dome'],[P('cadence','Cadence (par s)',.35014,.02,8,.01)],tm=>N('onde',{ x:mul(tm,pin('cadence')) },{ forme:'sin' }));
banque('Flash pulsé',"Éclat bref qui retombe, répété (comme un battement de cœur).",['Basics'],['Full dome'],[P('cadence','Cadence (par s)',1.4,.05,12,.05), P('retombee','Retombée',.2,.02,2,.01)],tm=>N('decroit',{ x:f('fract',mul(tm,pin('cadence'))), duree:pin('retombee') }));
banque('Stroboscope',"Clignotement net de tout le dôme (allumé, éteint).",['Basics'],['Full dome'],[P('cadence','Cadence (par s)',6,.2,30,.1), P('rapport','Part allumée',.4,.02,.98,.01)],tm=>N('onde',{ x:mul(tm,pin('cadence')), rapport:pin('rapport') },{ forme:'carre' }));
banque('Montée',"Bandes de lumière qui montent du bord vers le centre (la lave remonte).",['Basics'],['Rings'],[P('bandes','Bandes',2.4,.3,12,.1), P('finesse','Finesse',1.6,.2,20,.1)],tm=>N('bande',{ x:add(mul(rayon(),pin('bandes')),mul(tm,.7)), finesse:pin('finesse') }));
banque('Descente',"Bandes de lumière qui descendent du centre vers le bord (la lave s'écoule).",['Basics'],['Rings'],[P('bandes','Bandes',2.4,.3,12,.1), P('finesse','Finesse',1.6,.2,20,.1)],tm=>N('bande',{ x:sub(mul(rayon(),pin('bandes')),mul(tm,.7)), finesse:pin('finesse') }));
banque('Onde sortante',"Un anneau part du centre et s'élargit jusqu'au bord.",['Motion'],['Rings'],[P('largeur','Largeur',.09,.02,.6,.01)],tm=>{ const R=mod(mul(tm,.3),1.15); return mul(N('cloche',{ x:rayon(), centre:R, largeur:pin('largeur') }),sub(1,mul(R,.45))); });
banque('Onde entrante',"Un anneau part du bord et se resserre vers le centre.",['Motion'],['Rings'],[P('largeur','Largeur',.09,.02,.6,.01)],tm=>{ const R=sub(1.1,mod(mul(tm,.3),1.15)); return mul(N('cloche',{ x:rayon(), centre:R, largeur:pin('largeur') }),add(.55,mul(R,.45))); });
banque('Rotation',"Un bras de lumière tourne autour du dôme.",['Motion'],['Rays','Sectors'],[P('finesse','Finesse',8,.5,40,.5)],tm=>N('bande',{ x:add(add([N('pos'),'a'],mul(tm,.22282)),.25), finesse:pin('finesse') }));
banque('Hélice',"Trois bras de lumière tournent ensemble.",['Motion'],['Rays','Spirals'],[P('bras','Bras',3,1,12,1), P('finesse','Finesse',3,.5,40,.5)],tm=>N('bande',{ x:add(mul(pin('bras'),add([N('pos'),'a'],mul(tm,.12732))),.25), finesse:pin('finesse') }));
banque('Spirale',"Deux bras qui s'enroulent du centre vers le bord en tournant.",['Motion'],['Spirals'],[P('bras','Bras',2,1,8,1), P('enroulement','Enroulement',1.2,-6,6,.05), P('finesse','Finesse',2,.5,40,.5)],tm=>{ const p=N('pos'); return N('bande',{ x:add(sub(mul(mul([p,'r'],RM),pin('enroulement')),mul([p,'a'],pin('bras'))),mul(tm,.5)), finesse:pin('finesse') }); });
banque('Balayage',"Une barre de lumière traverse le dôme de gauche à droite.",['Motion'],['Bands'],[P('largeur','Largeur',.1,.02,.8,.01)],tm=>N('cloche',{ x:[N('pos'),'u'], centre:sub(mod(mul(tm,.3),1.3),.15), largeur:pin('largeur') }));
banque('Vague continue',"Vagues larges qui traversent le dôme en diagonale.",['Motion'],['Bands'],[P('pente','Pente',.8,-3,3,.05), P('finesse','Finesse',2,.5,40,.5)],tm=>{ const p=N('pos'); return N('bande',{ x:sub(add([p,'u'],mul([p,'v'],pin('pente'))),mul(tm,.5)), finesse:pin('finesse') }); });
banque('Étincelles',"Points qui s'allument au hasard et s'éteignent en traînée courte.",['Basics'],['Full dome','Points'],[P('densite','Densité',.05,0,.6,.005), P('cadence','Cadence (par s)',12,.5,60,.5), P('traine','Traîne (images)',4,1,12,1)],tm=>N('etincelle',{ t:tm, densite:pin('densite'), cadence:pin('cadence'), traine:pin('traine') }));
banque('Noise A',"Nappes irrégulières qui coulent lentement, comme de la lave.",['Basics','Volcano'],['Full dome'],[P('contraste','Contraste',1.4,.5,4,.05)],tm=>{ const p=N('pos'), as=si([p,'a'],.5,sub([p,'a'],1),[p,'a']);   /* l'angle d'origine va de -π à π : il faut « déplier » le tour */
  return f('clamp',sub(mul(N('bruit',{ x:add(mul(as,-16.33628),3), y:sub(mul(sub(1,mul([p,'r'],RM)),3.5),mul(tm,.8)) }),pin('contraste')),.2)); });
banque('Course de barres',"Une barre après l'autre s'allume en laissant une traînée.",['Motion'],['Lines'],[P('cadence','Barres par seconde',10,.5,60,.5), P('traine','Traîne (barres)',6,1,40,1)],tm=>{ const b=N('barre'); return pw(sub(1,div(mod(sub([b,'ordre'],mod(mul(tm,pin('cadence')),[b,'n'])),[b,'n']),pin('traine'))),2); });
banque('Damier de barres',"Une barre sur deux, en alternance.",['Geometric'],['Full dome','Lines'],[P('cadence','Cadence (par s)',2.5,.1,20,.1)],tm=>mod(add([N('barre'),'no'],f('floor',mul(tm,pin('cadence')))),2));

/* ---------- Des effets et des events de l'outil ---------- */
const NV=(def,max)=>P('niveau','Niveau',def===undefined?1:def,0,max||2,.01);
const fin=c=>N('sortie',{ couleur:[c,'c'], entree:0, fin:0 });   /* ces effets font leurs propres fondus : ceux de la Sortie sont coupés */
const graine=(tm,k)=>add(f('floor',mul([tm,'depart'],10)),k);   /* le tirage d'origine : un nombre tiré de l'instant où l'animation est posée */
const apres=(tm,d)=>N('remap',{ x:tm, a0:[tm,'duree'], a1:add([tm,'duree'],d), b0:1, b1:0 });   /* s'efface en d secondes après la fin de la durée posée */
const coupe=(v,s)=>si(v,s,v,0);   /* sous le seuil : rien */

entree('Flash','effet','fidèle',"Un éclair de couleur sur tout le dôme, qui retombe aussitôt.",1.5,.5,['Basics'],['Full dome'],[NV(.3,1), P('teinte','Teinte (tours)',.7778,0,1,.005), P('saturation','Saturation',.9,0,1,.01), P('retombee','Retombée (s)',.3,.03,3,.01)],()=>{
  const tm=N('temps'), e=mul(N('remap',{ x:tm, a0:0, a1:.04 }),N('decroit',{ x:mx(sub(tm,.04),0), duree:pin('retombee') })); fin(tsv(pin('teinte'),pin('saturation'),f('clamp',mul(e,pin('niveau'))))); });
entree('Eau de nuit','effet','fidèle',"Fond uniforme et sombre sur tout le dôme, sans vague.",10,.3,['Water'],['Full dome'],[NV(.16,1), P('teinte','Teinte (tours)',.6278,0,1,.005), P('saturation','Saturation',.88,0,1,.01)],()=>{ fin(tsv(pin('teinte'),pin('saturation'),pin('niveau'))); });
entree('Terre violette','effet','fidèle',"Un sol violet sombre, parcouru de lentes ondulations.",12,.5,['Basics','Stone'],['Full dome'],[NV(1,3), P('vitesse','Vitesse',1,0,4,.05), P('teinte','Teinte (tours)',.74444,0,1,.005)],()=>{
  const p=N('pos'), tm=N('temps',{ vitesse:pin('vitesse') }), n=add(.5,mul(.5,mul(f('sin',add(add(mul([p,'x'],6.94735),9.198),mul(tm,.35))),f('cos',sub(sub(7.004,mul([p,'y'],5.62404)),mul(tm,.28))))));
  fin(tsv(add(pin('teinte'),mul(n,.066667)),.9,mul(mul(add(.07,mul(.12,n)),sub(1,mul(.3,mul([p,'r'],RM)))),pin('niveau')))); });
entree('Onde de choc','event','fidèle',"Un anneau de lumière part du sommet vers le bord à l'impact de départ, puis à chaque kick marqué.",4,.3,['Geometric'],['Rings'],[NV(), P('vitesse','Vitesse des ondes',.85,.1,4,.05), P('largeur','Largeur',.07,.01,.6,.01), P('force','Force minimale du kick',4,1,9,1)],()=>{
  const tm=N('temps'), r=rayon(), v=N('echos',{ x:r, vitesse:pin('vitesse'), largeur:pin('largeur'), vie:1.5, force:pin('force'), depart:1 },{ src:'kick' }), pal=N('palette',{ r },{ pal:'fire' });
  fin(tsv([pal,'t'],mx(.25,sub([pal,'s'],mul(.5,v))),si(v,.012,f('clamp',mul(mul(v,pin('niveau')),apres(tm,.3))),0))); });
entree('Spirale (event)','event','fidèle',"Une tête lumineuse tourne en spirale du bord vers le sommet (deux bras) en laissant une longue traîne qui s'éteint.",5,1.25,['Motion'],['Spirals'],[NV(), P('tours','Tours',2.2,-6,6,.1), P('largeur','Largeur',.04456,.01,.3,.005)],()=>{
  const p=N('pos'), tm=N('temps'), r=mul([p,'r'],RM), u=sub(1,r), e=f('smooth',[tm,'u']), na=sub(0,[p,'a']), tu=mul(u,pin('tours')), best=mn(N('ecart',{ a:na, b:tu }),N('ecart',{ a:na, b:add(tu,.5) }));
  const v0=mul(mul(mul(mul(N('cloche',{ x:best, largeur:pin('largeur') }),f('exp',div(sub(u,e),.22))),si(u,sub(e,.03),1.4,1)),apres(tm,1.2)),pin('niveau')), v=si(u,add(e,.02),0,coupe(v0,.04)), pal=N('palette',{ r },{ pal:'fire' });
  fin(tsv([pal,'t'],mx(.2,sub([pal,'s'],mul(.6,mx(0,sub(v,.8))))),f('clamp',v))); });
entree('Balayage (event)','event','fidèle',"Une bande de lumière traverse le dôme d'un côté à l'autre en laissant une brève rémanence ; le sens est tiré au hasard à chaque pose.",3,.85,['Motion'],['Bands'],[NV(), P('direction','Direction (décalage, tours)',0,-1,1,.01), P('largeur','Largeur',.07,.01,.6,.01), P('traine','Traîne',.35,.02,2,.01)],()=>{
  const p=N('pos'), tm=N('temps'), rot=N('tourne',{ x:[p,'x'], y:[p,'y'], angle:add(N('hasard',{ n:graine(tm,3) }),pin('direction')) }), d=sub(mul([rot,'x'],RM),N('remap',{ x:f('smooth',[tm,'u']), b0:-1.15, b1:1.15 }));
  const core=N('cloche',{ x:d, largeur:pin('largeur') }), v=coupe(mul(mul(add(core,si(0,d,mul(f('exp',div(d,pin('traine'))),.35),0)),apres(tm,.8)),pin('niveau')),.04), pal=N('palette',{ r:mul([p,'r'],RM) },{ pal:'lava' });
  fin(tsv([pal,'t'],mx(.1,sub([pal,'s'],mul(.7,core))),f('clamp',v))); });
entree('Marée','event','fidèle',"Un large front d'eau traverse le dôme et laisse derrière lui une lueur liquide qui ondule, avec de l'écume sur les aigus, puis se retire doucement.",9,2.05,['Water'],['Bands'],[NV(), P('direction','Direction (décalage, tours)',0,-1,1,.01), P('teinte','Teinte (tours)',.54444,0,1,.005)],()=>{
  const p=N('pos'), tm=N('temps'), mt=[tm,'mix'], r=mul([p,'r'],RM), rot=N('tourne',{ x:[p,'x'], y:[p,'y'], angle:add(N('hasard',{ n:graine(tm,9) }),pin('direction')) });
  const d=sub(mul([rot,'x'],RM),N('remap',{ x:f('smooth',div(tm,mul([tm,'duree'],.6))), b0:-1.3, b1:1.3 })), out=f('inv',f('smooth',div(sub(tm,mul([tm,'duree'],.7)),add(mul([tm,'duree'],.3),1.5))));
  const crest=N('cloche',{ x:d, centre:-.05, largeur:.1 }), ond=N('onde',{ x:sub(sub(mul(r,1.7),mul(mt,.12)),mul([p,'a'],2)) },{ forme:'sin' }), body=si(0,d,mul(mul(.32,add(.2,mul(.8,ond))),mn(1,add(mul(d,-3),.2))),0);
  const v=si(d,.4,0,coupe(mul(mul(add(body,mul(crest,.9)),out),pin('niveau')),.04)), eau=tsv(add(pin('teinte'),mul(N('onde',{ x:add(mul([p,'a'],-2),mul(mt,.031831)) },{ forme:'sin' }),.083333)),sub(.85,mul(.5,crest)),f('clamp',v));
  const tir=N('hasard',{ n:add(mul([N('led'),'no'],5),f('floor',mul(mt,14))) }), ecume=si(v,0,si(crest,.3,si(add(mul(N('son',{},{ src:'high' }),.25),.05),tir,mul(mul(crest,out),.8),0),0),0);
  fin(N('melangeC',{ a:[eau,'c'], b:[tsv(.52778,.12,ecume),'c'], k:1 },{ mode:'plus' })); });
entree('Bulles','event','fidèle',"Des bulles montent lentement du bord vers le sommet, avec une légère dérive, et éclatent en petits éclairs.",9,4.55,['Water'],['Points'],[NV(), P('nombre','Nombre',14,1,80,1), P('taille','Taille',.06227,.01,.4,.005), P('graine','Tirage',0,0,999,1)],()=>{
  const tm=N('temps'), b=N('bulles',{ t:tm, duree:[tm,'duree'], nombre:pin('nombre'), graine:add(mul(graine(tm,0),31),pin('graine')), taille:pin('taille'), portee:1.24537 });
  fin(N('melangeC',{ a:[tsv(.55556,.55,mul([b,'v'],pin('niveau'))),'c'], b:[tsv(.54167,.1,mul([b,'eclat'],pin('niveau'))),'c'], k:1 },{ mode:'plus' })); });
entree('Cendres','event','fidèle',"Des cendres tièdes dérivent du sommet vers le bord, par petits points qui vacillent, très discrètes.",12,1.55,['Volcano'],['Points'],[NV(), P('vitesse','Vitesse de dérive',1,-4,4,.05), P('nombre','Nombre',26,1,150,1), P('taille','Taille',.03736,.005,.3,.005), P('graine','Tirage',0,0,999,1)],()=>{
  const tm=N('temps'), pt=N('points',{ t:tm, nombre:pin('nombre'), graine:add(mul(graine(tm,0),57),pin('graine')), vitesse:pin('vitesse'), taille:pin('taille'), derive:.35, vacille:.4, portee:1.24537 });
  fin(tsv(.07778,.2,mul(mul(mul(pt,mul(f('smooth',div(tm,2)),f('inv',f('smooth',div(sub(tm,[tm,'duree']),1.5))))),pin('niveau')),.55))); });
entree('Vapeur','event','fidèle',"Un nuage de vapeur naît au bord du dôme, s'élève vers l'intérieur en s'élargissant, puis se dissipe.",2.5,1.5,['Water'],['Stars'],[NV(), P('taille','Taille',1,.3,3,.05), P('direction','Direction (décalage, tours)',0,-1,1,.01)],()=>{
  const p=N('pos'), tm=N('temps'), sd=graine(tm,0), up=f('inv',f('exp',div(tm,-1.1))), rc=sub(1,mul(mul(.3,up),pin('taille'))), env=mul(mul(N('remap',{ x:tm, a0:0, a1:.1 }),f('exp',div(tm,-1.5))),add(.9,mul(.1,up)));
  const da=div(mul(N('ecart',{ a:sub(0,[p,'a']), b:add(N('hasard',{ n:add(mul(sd,17),3) }),pin('direction')) }),TAU),add(.22,mul(.3,up))), dr=sub([p,'r'],rc), as=si([p,'a'],.5,sub([p,'a'],1),[p,'a']);
  const q=mul(mul(mul(mul(N('cloche',{ x:da, largeur:.6742 }),N('cloche',{ x:dr, largeur:f('sqrt',add(.006,mul(.02,up))) })),add(.55,mul(.45,N('bruit',{ x:add(mul(as,-43.9823),sd), y:sub(mul([p,'r'],8),mul([tm,'mix'],1.3)) })))),env),mul(pin('niveau'),pin('taille')));
  fin(tsv(.56111,.28,f('clamp',mul(mul(coupe(q,.012),si(4,tm,1,0)),si([p,'r'],sub(rc,.3),1,0))))); });
entree('Panache','event','fidèle',"Un panache de fumée s'élève du sommet et s'étire lentement vers un côté du dôme, éclairé par en dessous, avec de minuscules éclats dans sa masse sur les aigus.",18,3.1,['Volcano'],['Sectors'],[NV(), P('direction','Direction (décalage, tours)',0,-1,1,.01), P('portee','Portée',1.05,.3,1.6,.01)],()=>{
  const p=N('pos'), tm=N('temps'), mt=[tm,'mix'], rot=N('tourne',{ x:[p,'x'], y:[p,'y'], angle:add(N('hasard',{ n:graine(tm,5) }),pin('direction')) }), al=mul([rot,'x'],RM), ac=mul([rot,'y'],-RM), cal=f('clamp',al);
  const lv=mul(mul(f('smooth',div(tm,4)),f('inv',f('smooth',div(sub(tm,[tm,'duree']),3)))),pin('niveau')), reach=N('remap',{ x:f('smooth',div(tm,mul([tm,'duree'],.8))), b0:.25, b1:pin('portee') });
  const d=div(add(ac,mul(.08,f('sin',sub(mul(al,7),mul(tm,.5))))),add(.1,mul(.34,cal))), n=N('bruit',{ x:add(sub(mul(al,4.2),mul(tm,.22)),7), y:add(add(mul(ac,4.2),mul(tm,.05)),3) });
  const body=mul(mul(mul(N('cloche',{ x:d, largeur:1 }),f('clamp',mul(sub(n,.28),2.2))),f('clamp',mul(sub(reach,al),5))),f('clamp',mul(add(al,.12),6))), v=mul(si(mul(d,d),4,0,coupe(mul(mul(body,.36),lv),.012)),si(al,-.12,1,0));
  const fumee=tsv(sub(.03889,mul(cal,.06111)),sub(.9,mul(.4,cal)),v), tir=N('hasard',{ n:add(mul([N('led'),'no'],7),f('floor',mul(mt,11))) }), eclat=si(v,0,si(n,.72,si(add(.04,mul(.3,N('son',{},{ src:'high' }))),tir,mul(mul(body,.5),lv),0),0),0);
  fin(N('melangeC',{ a:[fumee,'c'], b:[tsv(.60556,.3,eclat),'c'], k:1 },{ mode:'plus' })); });

/* Écarts connus avec l'effet d'origine, mesurés dans la page (60 instants par effet) : partout ailleurs l'écart reste sous 0,04 sur une échelle de 0 à 1 */
const proche=(k,note)=>{ B[k].fid='très proche'; B[k].note=note; };
proche('Marée',"L'écume est tirée au hasard sur les aigus : les mêmes zones scintillent, pas exactement les mêmes LEDs.");
proche('Panache',"Les éclats dans la fumée sont tirés au hasard sur les aigus : pas exactement les mêmes LEDs.");
proche('Bulles',"L'original coupe les lueurs très faibles : écart inférieur à 0,07, sur moins d'une valeur sur mille.");
proche('Cendres',"L'original coupe les lueurs très faibles : écart inférieur à 0,07, sur moins d'une valeur sur mille.");
proche('Vapeur',"L'original lit le bord du dôme dans une valeur que la page garde en mémoire, parfois décalée de 0,8 % : le nuage peut l'être d'autant.");


/* ---------- REMPLACEMENT des effets d'origine (version 4.0 ; accord de l'auteur, 1er janv. 2027 : « plus de 85 % de correspondance ») ----------
   « rem » dit quel effet de l'outil ce graphe remplace (fx = son nom d'effet, ou banque = son nom dans la banque), et comment lire les réglages déjà écrits dans les mix :
   de(p, t) rend les paramètres du graphe à partir des réglages d'origine (rien = valeur par défaut du graphe) ; var = réglages à choix (palette, dégradé) qui changent une option d'un nœud ;
   abs = l'effet compte le temps du mix, pas le temps depuis sa pose. La page (GRAPH.installe) fait le remplacement ; la correspondance de chaque effet a été mesurée dans la page avant de retirer son code. */
const h32=G.h32, tours=h=>typeof h==='number'?(((h%360)+360)%360)/360:undefined, cale=x=>x-Math.round(x), PALV=[['pal','palette','pal']];
const sens=(p,k)=>typeof p.ang==='number'&&typeof p.t0==='number'?cale(p.ang/TAU-h32((Math.floor(p.t0*10)+k)|0)):undefined;   /* un angle imposé par le mix : le décalage à ajouter au tirage du graphe */
/* ---------- Lot du 1er janv. 2027 : effets « formule » (un calcul par LED), réécrits puis mesurés contre l'original avant de le remplacer ---------- */
entree('Lever de soleil','effet','fidèle',"Un soleil se lève sur le bord du dôme et monte jusqu'au centre : cœur chaud, halo doré, et une lumière bleutée qui gagne tout le dôme.",20,.3,['Sky'],['Full dome'],[NV(), P('delai','Délai avant le lever (s)',5,.1,30,.1), P('est','Côté du lever (tours)',0,-1,1,.01)],()=>{
  const p=N('pos'), tm=N('temps'), w=[tm,'poids'], dl=pin('delai'), ap=f('smooth',div(tm,dl)), e=f('smooth',div(sub(tm,dl),mx(1,sub([tm,'duree'],dl)))), an=mul(pin('est'),TAU), dist=mul(f('inv',e),RM*1.02);
  const d=f('sqrt',add(f('sq',sub(mul([p,'x'],RM),mul(f('cos',an),dist))),f('sq',sub(mul([p,'y'],-RM),mul(f('sin',an),dist)))));
  const core=N('cloche',{ x:d, centre:0, largeur:.075 }), halo=N('cloche',{ x:d, centre:0, largeur:add(.22,mul(.12,e)) }), lit=mul(add(.4,mul(.6,e)),N('cloche',{ x:d, centre:0, largeur:N('melange',{ a:.5, b:1.1, k:e }) }));
  const k=mul(w,pin('niveau')), warm=mul(f('clamp',mul(add(mul(core,1.1),mul(halo,.55)),ap)),k), q=mul(pw(f('clamp',mul(mul(lit,ap),1.15)),.85),k);
  const chaud=tsv(N('melange',{ a:.061111, b:.127778, k:e }),N('melange',{ a:.95, b:.3, k:mn(1,add(mul(core,1.3),mul(e,.4))) }),coupe(warm,.01)), froid=tsv(N('melange',{ a:.633333, b:.538889, k:q }),N('melange',{ a:.92, b:.28, k:f('sq',q) }),mul(.9,coupe(q,.01)));
  N('sortie',{ couleur:[N('melangeC',{ a:[chaud,'c'], b:[froid,'c'], k:1 },{ mode:'plus' }),'c'], entree:0, fin:0 },{ poids:'non' }); });
entree('Aurore','event','fidèle',"Des voiles de lumière ondulent autour du dôme en tournant lentement, plus vifs quand la voix chante ; trois teintes s'y mêlent.",12,2.5,['Sky'],['Rays'],[NV(), P('teinte1','Teinte 1 (tours)',.791667,0,1,.005), P('teinte2','Teinte 2 (tours)',.911111,0,1,.005), P('teinte3','Teinte 3 (tours)',.594444,0,1,.005)],()=>{
  const p=N('pos'), tm=N('temps'), r=mul([p,'r'],RM), a=add(mul([p,'a'],-1),add(mul(tm,.05/TAU),N('hasard',{ n:graine(tm,11) })));   /* l'angle d'origine tourne dans l'autre sens que celui de la brique Position */
  const amp=mul(mul(mul(f('smooth',div(tm,3)),f('inv',f('smooth',div(sub(tm,[tm,'duree']),2.5)))),pin('niveau')),mul(add(.45,mul(.55,N('son',{},{ src:'vocals' }))),.46));
  const c1=N('onde',{ x:add(mul(3,a),div(add(mul(1.2,f('sin',mul(tm,.21))),mul(r,2.2)),TAU)) },{ forme:'sin' }), c2=N('onde',{ x:add(mul(7,a),div(sub(mul(4,r),mul(tm,.33)),TAU)) },{ forme:'sin' });
  const ray=add(.6,mul(.4,f('sin',add(sub(mul(r,16),mul(tm,1.1)),mul(5,f('sin',mul(a,2*TAU))))))), v=mul(mul(mul(mul(pw(c1,2.2),add(.55,mul(.45,c2))),ray),f('clamp',mul(sub(r,.3),3.2))),amp);
  const hx=mn(1.999,mul(N('onde',{ x:add(mul(2,a),mul(tm,.11/TAU)) },{ forme:'sin' }),2)), teinte=si(hx,1,N('melange',{ a:pin('teinte2'), b:pin('teinte3'), k:f('smooth',sub(hx,1)) }),N('melange',{ a:pin('teinte1'), b:pin('teinte2'), k:f('smooth',hx) }));
  fin(tsv(teinte,.82,f('clamp',coupe(v,.012)))); });
entree('GrandeFaille','event','fidèle',"Une grande fissure incandescente traverse le dôme d'un bord à l'autre en zigzag, éclate en blanc-jaune puis rougeoie en s'éteignant.",3.5,1,['Volcano'],['Lines'],[NV(), P('direction','Direction (décalage, tours)',0,-1,1,.01), P('taille','Épaisseur',1,.2,4,.05)],()=>{
  const p=N('pos'), tm=N('temps'), S=[tm,'duree'], an=mul(add(N('hasard',{ n:graine(tm,0) }),pin('direction')),TAU), ca=f('cos',an), sa=f('sin',an), x=mul([p,'x'],RM), y=mul([p,'y'],-RM);
  const s=div(add(mul(x,ca),mul(y,sa)),RM*.98), q=sub(mul(y,ca),mul(x,sa)), sz=pin('taille'), wid=mul(.022,sz), head=f('clamp',div(tm,.35)), fl=N('decroit',{ x:tm, duree:.35 }), glow=N('decroit',{ x:mx(0,sub(tm,.2)), duree:mul(S,.45) });
  const seed=mul(N('hasard',{ n:f('floor',mul([tm,'depart'],7)) }),6.28), zig=add(mul(mul(.035,sz),f('sin',add(mul(s,9.4),seed))),mul(.015,f('sin',add(mul(s,23),mul(seed,2))))), d=f('abs',sub(q,zig));
  const core=N('cloche',{ x:d, centre:0, largeur:mul(wid,1.414214) }), halo=mul(.35,N('cloche',{ x:d, centre:0, largeur:mul(wid,5.656854) })), fini=f('inv',f('smooth',sub(tm,S)));
  const v0=mul(mul(fini,add(mul(core,add(mul(.9,fl),mul(.75,glow))),mul(halo,glow))),add(.8,mul(.2,N('son',{},{ src:'bass' })))), v=si(s,-1,si(s,sub(mul(2,head),1),0,si(d,mul(wid,5),0,v0)),0);
  fin(tsv(N('melange',{ a:.008333, b:.144444, k:f('clamp',add(mul(fl,1.1),mul(glow,.25))) }),N('melange',{ a:1, b:.3, k:mul(f('clamp',sub(fl,.4)),1.6) }),mul(v,pin('niveau')))); });

/* ---------- Second lot du 1er janv. 2027 : sept events de lave et d'eau (un centre ou un axe tiré au hasard, des couches qui s'ajoutent), mesurés contre l'original avant de le remplacer ---------- */
const ex=(x,d)=>f('exp',div(x,-d));   /* exp(-x / d) */
const deplie=a=>si(a,.5,sub(a,1),a);   /* l'angle d'origine va de -π à π : il faut « déplier » le tour (en tours, de -0,5 à 0,5) */
const lave=(x,v)=>tsv(add(.011111,mul(.127778,f('clamp',mul(x,1.05)))),sub(1,mul(3.3,f('clamp',sub(x,.85)))),v);   /* la couleur de lave d'origine : du rouge (x = 0) au jaune pâle (x = 1) */
const ne=tm=>si(0,tm,0,1);   /* rien avant l'instant de pose (l'effet d'origine ne dessinait rien tant que son heure n'était pas venue) */
const plus=(a,b)=>N('melangeC',{ a:[a,'c'], b:[b,'c'], k:1 },{ mode:'plus' });
const autour=(p,rs,an)=>N('polaire',{ x:sub([p,'x'],mul(rs,f('cos',an))), y:add([p,'y'],mul(rs,f('sin',an))) });   /* distance de chaque LED à un point posé au rayon rs, dans la direction an (radians, sens d'origine) */
const crepite=(tm,k,c)=>N('hasard',{ n:add(mul([N('led'),'no'],k),c===1?f('floor',mul([tm,'mix'],18)):mul(f('floor',mul([tm,'mix'],14)),7919)) });   /* un tirage par LED, renouvelé 14 (ou 18) fois par seconde */
const DIR=P('direction','Direction (décalage, tours)',0,-1,1,.01), TAILLE=(d,mx2)=>P('taille','Taille',d===undefined?1:d,.2,mx2||4,.05);
entree('Rougeoie','event','fidèle',"Le cratère rougeoie de l'intérieur et enfle, puis libère un anneau de chaleur qui descend lentement sur les flancs et s'éteint.",2.5,2,['Volcano'],['Rings'],[NV(), TAILLE(), P('chaleur','Chaleur',0,0,1,.01), P('portee','Portée',.6,.1,1.2,.01), P('pic','Instant du pic (s)',.5,.05,5,.01)],()=>{
  const p=N('pos'), tm=N('temps'), r=[p,'r'], sz=pin('taille'), hot=pin('chaleur'), cr=mul(.13,sz), ia=sub(tm,pin('pic')), lv=mul(mul(pin('niveau'),ne(tm)),f('inv',f('smooth',div(sub(tm,[tm,'duree']),2))));
  const cv=si(0,ia,add(.12,mul(.38,f('sq',div(tm,pin('pic'))))),mul(.5,ex(ia,1.2))), u=f('clamp',div(ia,1.8)), rr=add(cr,mul(sub(pin('portee'),cr),f('inv',pw(f('inv',u),2.5)))), rvv=mul(mul(.5,f('clamp',div(ia,.05))),pw(f('inv',u),1.2)), ww=mul(add(.05,mul(.06,u)),sz);
  const v1=si(mul(cr,2.2),r,mul(cv,N('cloche',{ x:r, centre:0, largeur:mul(cr,1.195229) })),0), h1=add(add(.2,mul(.35,hot)),mul(.2,mn(1,mul(cv,2)))), d=sub(r,rr);
  const q=si(rvv,.012,si(mul(3,ww),f('abs',d),mul(mul(rvv,N('cloche',{ x:d, centre:0, largeur:ww })),add(.75,mul(.25,N('bruit',{ x:add(mul(deplie([p,'a']),-31.415927),[tm,'depart']), y:mul([tm,'mix'],.8) })))),0),0);
  fin(lave(si(q,v1,add(add(.12,mul(.25,hot)),mul(.25,f('inv',u))),h1),f('clamp',coupe(mul(si(q,v1,q,v1),lv),.012)))); });
entree('Déflagration','event','fidèle',"Une explosion éclate près du sommet : éclair au point d'impact, puis un anneau déchiré s'ouvre vers le bord en ralentissant et refroidit.",1.8,.8,['Volcano'],['Rings'],[NV(), TAILLE(.6,1.5), DIR, P('ecart','Écart au sommet',.1,0,1,.01)],()=>{
  const p=N('pos'), tm=N('temps'), S=[tm,'duree'], an=mul(add(N('hasard',{ n:graine(tm,0) }),pin('direction')),TAU), pl=autour(p,pin('ecart'),an), d=[pl,'r'];
  const fr=mul(pin('taille'),f('inv',pw(f('inv',f('clamp',div(tm,mul(S,.75)))),3))), heat=f('clamp',div(tm,S)), wd=add(.045,mul(.07,heat)), fade=pw(f('inv',f('clamp',div(tm,add(S,.8)))),1.6), core=ex(tm,.2), g=sub(d,fr);
  const ring=mul(mul(N('cloche',{ x:g, centre:0, largeur:wd }),fade),add(.55,mul(.45,N('bruit',{ x:add(mul(deplie([pl,'a']),-10.053096),[tm,'depart']), y:add(mul(tm,1.5),mul([p,'r'],3)) }))));
  const dedans=si(0,g,mul(mul(mul(.18,fade),f('smooth',div(g,-.15))),f('inv',f('smooth',div(mul(g,-1),add(fr,.01))))),0), coeur=si(core,.02,si(.25,d,mul(core,f('inv',f('smooth',div(d,.25)))),0),0);
  const v=mul(mul(si(d,add(fr,.25),0,add(add(ring,dedans),coeur)),.9),mul(pin('niveau'),ne(tm))), sat=N('melange',{ a:.35, b:1, k:f('clamp',div(tm,.45)) });
  fin(tsv(N('melange',{ a:.138889, b:.033333, k:heat }),si(.2,d,si(core,.3,.3,sat),sat),f('clamp',coupe(v,.012)))); });
entree('ArbreTombe','event','fidèle',"Un tronc de lumière dressé sur le bord du dôme frémit, bascule de plus en plus vite et s'abat ; à l'impact, un bourgeonnement d'étincelles s'élargit autour de lui puis retombe.",1.2,1.2,['Volcano'],['Lines'],[NV(), TAILLE(), DIR, P('sens','Sens de la chute (1 ou -1)',1,-1,1,2)],()=>{
  const p=N('pos'), tm=N('temps'), sd=graine(tm,0), sz=pin('taille'), th0=mul(add(N('hasard',{ n:add(mul(sd,17),3) }),pin('direction')),TAU), dr=mul(si(.5,N('hasard',{ n:add(mul(sd,29),1) }),-1,1),pin('sens'));
  const u=si(tm,.25,pw(f('clamp',div(sub(tm,.25),.55)),2.2),0), an=add(add(th0,Math.PI),mul(mul(dr,u),1.45)), dx=f('cos',an), dy=f('sin',an), len=mul(.58,sz), ia=sub(tm,.8);
  const px=sub([p,'x'],f('cos',th0)), py=sub(mul([p,'y'],-1),f('sin',th0)), s=mul(f('clamp',div(add(mul(px,dx),mul(py,dy)),len)),len), d=N('polaire',{ x:sub(px,mul(s,dx)), y:sub(py,mul(s,dy)) });
  const tv=si(0,ia,si(.25,tm,mul(add(.45,mul(2.2,tm)),add(.8,mul(.2,f('sin',mul(tm,90))))),1),add(mul(ex(ia,.5),.7),mul(ex(ia,.07),.6))), gr=mul(add(.04,mul(.24,f('inv',ex(ia,.18)))),sz), lv=mul(pin('niveau'),si(2.3,tm,ne(tm),0));
  const tronc=tsv(si(0,ia,.094444,add(.011111,mul(.127778,f('clamp',mul(f('clamp',mul(.25,tv)),1.05))))),si(0,ia,.75,1),f('clamp',coupe(si(.035,d,mul(mul(f('inv',div(d,.035)),tv),lv),0),.012)));
  const k2=si(.035,d,0,si(ia,0,si(gr,d,si(.3,crepite(tm,131),mul(mul(ex(ia,.45),sub(1,mul(.6,div(d,gr)))),lv),0),0),0));
  fin(plus(tronc,tsv(.127778,.35,f('clamp',coupe(k2,.012))))); });
entree('Langue','event','fidèle',"Une langue de lave enfle sur le flanc du dôme, glisse vers le bord en accélérant, puis s'étale le long du bord et refroidit.",1.2,2.4,['Volcano'],['Sectors'],[NV(), TAILLE(), DIR, P('depart','Rayon de départ',.4,0,.9,.01), P('graine','Tirage',0,-100000,100000,1)],()=>{
  const p=N('pos'), tm=N('temps'), r=[p,'r'], sz=pin('taille'), r0=pin('depart'), sd=add(graine(tm,0),pin('graine')), thT=add(N('hasard',{ n:add(mul(sd,17),3) }),pin('direction')), ia=sub(tm,.85), u=f('clamp',div(sub(tm,.25),.6));
  const head=si(.25,tm,add(r0,mul(.12,tm)),add(add(r0,.03),mul(sub(.99,r0),pw(u,1.9)))), pre=si(.25,tm,add(.3,mul(2.8,tm)),1), fade=si(ia,0,add(mul(.25,ex(ia,1.1)),mul(.75,ex(ia,.35))),1);
  const wa=mul(.2,sz), ws=add(wa,mul(mul(.7,si(ia,0,f('inv',ex(ia,.4)),0)),sz)), lim=mx(mul(3.1,wa),si(ia,0,mul(1.7,ws),0)), rimv=si(ia,0,mul(f('clamp',div(ia,.06)),ex(ia,.9)),0), da=mul(N('ecart',{ a:mul([p,'a'],-1), b:thT }),TAU);
  const wl=mul(mul(wa,add(.55,mul(.6,f('clamp',div(sub(r,r0),sub(1,r0)))))),add(.8,mul(.4,N('bruit',{ x:add(mul(r,7),sd), y:mul(thT,18.849556) })))), xa=div(da,wl), hd=sub(head,r);
  const corps=mul(mul(mul(mul(N('cloche',{ x:xa, centre:0, largeur:1 }),si(0,hd,add(1,div(hd,.03)),add(.3,mul(.7,ex(hd,.2))))),f('clamp',div(add(sub(r,r0),.06),.08))),fade),pre), v1=si(add(head,.03),r,si(2.2,xa,corps,0),0);
  const h1=add(si(ia,0,mul(.25,fade),.3),mul(mul(.6,ex(mx(0,hd),.1)),fade)), xs=div(da,ws);
  const q=si(ia,0,si(r,.86,mul(mul(mul(rimv,f('exp',mul(f('sq',xs),-1.5))),f('clamp',div(sub(r,.86),.08))),add(.7,mul(.3,N('bruit',{ x:add(mul(deplie([p,'a']),-56.548668),sd), y:mul([tm,'mix'],1.5) })))),0),0);
  const v=mul(mul(si(q,v1,q,v1),pin('niveau')),mul(mul(si(r,sub(r0,.06),1,0),si(lim,da,1,0)),si(3.5,tm,ne(tm),0)));
  fin(lave(si(q,v1,add(.12,mul(.5,ex(ia,.5))),h1),f('clamp',coupe(v,.012)))); });
entree('Coussin','event','fidèle',"Au contact de l'eau, un lobe de lave enfle, crève d'un coup en lâchant un anneau de bulles, puis sa peau se fige et refroidit avant de s'effacer.",1.4,1.9,['Volcano','Water'],['Points'],[NV(), TAILLE(), DIR, P('rayon','Distance au sommet',.8,0,1,.01), P('cle','Instant où il crève (s)',.6,.05,5,.01)],()=>{
  const p=N('pos'), tm=N('temps'), sz=pin('taille'), K=pin('cle'), rs=pin('rayon'), an=mul(add(N('hasard',{ n:add(mul(graine(tm,0),17),3) }),pin('direction')),TAU), ia=sub(tm,K), uk=f('clamp',div(tm,K)), d=autour(p,rs,an);
  const rad=mul(si(0,ia,add(.025,mul(.035,pw(uk,1.6))),add(.06,mul(.015,f('inv',ex(ia,.3))))),sz), pre=si(0,ia,add(.35,mul(.65,f('sq',uk))),1), q=si(0,ia,0,f('smooth',div(ia,1.4)));
  const hot=si(0,ia,add(.35,mul(.5,uk)),add(mul(.9,ex(ia,.12)),mul(.2,f('inv',q)))), ring=add(rad,mul(mul(.16,sz),f('inv',ex(ia,.35)))), rv=si(0,ia,0,ex(ia,.5)), fade=si(0,ia,1,f('inv',f('smooth',div(sub(ia,1.2),1.4))));
  const m=si(mul(rad,1.4),d,coupe(mul(mul(mul(N('cloche',{ x:d, centre:0, largeur:mul(rad,.912871) }),pre),fade),pin('niveau')),.012),0);
  const lobe=tsv(si(0,ia,add(.011111,mul(.127778,f('clamp',mul(hot,1.05)))),f('fract',add(1.055556,mul(q,-.461111)))),si(0,ia,1,sub(1,mul(.6,q))),f('clamp',mul(m,si(0,ia,add(.5,mul(.6,hot)),sub(.9,mul(.65,q))))));
  const eclat=tsv(.131861,.835,f('clamp',si(0,ia,0,si(.3,ia,mul(m,ex(ia,.08)),0)))), x=div(sub(d,ring),.025);
  const bul=si(0,ia,0,si(rv,.02,si([p,'r'],sub(rs,.02),si(4,f('sq',x),si(.55,crepite(tm,131),coupe(mul(mul(mul(N('cloche',{ x, centre:0, largeur:1 }),rv),.8),pin('niveau')),.012),0),0),0),0));
  fin(N('gain',{ c:[plus(plus(lobe,eclat),tsv(.55,.2,f('clamp',bul))),'c'], k:si(add(K,2.6),tm,ne(tm),0) })); });
entree('Engouffre','event','fidèle',"Au contact de l'eau, une poche de lave gonfle pendant que l'eau se referme sur elle ; quand elle se referme, une bouffée de vapeur jaillit, la poche se fige et une houle repart vers le large.",1.2,1.8,['Volcano','Water'],['Rings'],[NV(), TAILLE(), DIR, P('rayon','Distance au sommet',.5,0,1,.01), P('cle','Instant où l\'eau se referme (s)',.5,.05,5,.01)],()=>{
  const p=N('pos'), tm=N('temps'), sz=pin('taille'), K=pin('cle'), an=mul(add(N('hasard',{ n:add(mul(graine(tm,0),17),3) }),pin('direction')),TAU), ia=sub(tm,K), pre=si(0,ia,f('sq',f('clamp',div(tm,K))),1), d=autour(p,pin('rayon'),an);
  const rad=mul(mul(.05,sz),add(1,mul(.4,pre))), q=si(0,ia,0,f('smooth',ia)), cool=si(0,ia,1,f('inv',f('smooth',div(sub(ia,.5),1.4)))), rv=si(0,ia,0,mul(.45,ex(ia,.7)));
  const m=coupe(mul(mul(N('cloche',{ x:d, centre:0, largeur:rad }),si(0,ia,add(.35,mul(.65,pre)),cool)),pin('niveau')),.012);
  const poche=tsv(si(0,ia,add(.011111,mul(.127778,f('clamp',mul(add(.3,mul(.5,pre)),1.05)))),sub(.783333,mul(q,.188889))),si(0,ia,1,sub(.7,mul(.3,q))),f('clamp',mul(m,si(0,ia,.75,sub(.65,mul(.45,q))))));
  const cr=add(.012,mul(mul(.2,sz),f('inv',pre))), ring=add(.05,mul(mul(.45,sz),f('inv',ex(ia,.6)))), x=si(0,ia,div(sub(d,cr),.025),div(sub(d,ring),mul(.035,sz)));
  const eau=si(4,f('sq',x),coupe(mul(mul(N('cloche',{ x, centre:0, largeur:1 }),si(0,ia,mul(.55,pre),si(rv,.02,rv,0))),pin('niveau')),.012),0);
  const vap=si(0,ia,0,si(.6,ia,coupe(mul(mul(mul(ex(ia,.12),N('cloche',{ x:d, centre:0, largeur:mul(mul(.09,sz),add(1,mul(2,ia))) })),.9),pin('niveau')),.012),0));
  const lim=si(0,ia,mul(.26,sz),mx(mul(.12,sz),add(ring,.08))), porte=mul(si(lim,f('abs',sub([p,'r'],pin('rayon'))),1,0),si(add(K,2.4),tm,ne(tm),0));
  fin(N('gain',{ c:[plus(plus(poche,tsv(si(0,ia,.577778,.583333),si(0,ia,.7,.75),f('clamp',eau))),tsv(.555556,.15,f('clamp',vap))),'c'], k:porte })); });
entree('Rouleau','event','fidèle',"Une vague monte du bord vers le centre sur un côté du dôme, se creuse puis se brise en gerbe d'écume ; sous la brisure, une lueur de lave fonce et se fond dans l'eau.",2.2,1,['Volcano','Water'],['Sectors'],[NV(), TAILLE(), DIR, P('rayon','Rayon où elle se brise',.55,.1,1,.01), P('cle','Instant où elle se brise (s)',.9,.05,5,.01)],()=>{
  const p=N('pos'), tm=N('temps'), r=[p,'r'], sz=pin('taille'), K=pin('cle'), rb=pin('rayon'), thT=add(N('hasard',{ n:add(mul(graine(tm,0),31),3) }),pin('direction')), an=mul(thT,TAU), ia=sub(tm,K);
  const u=si(0,ia,f('clamp',div(tm,K)),1), cr=si(0,ia,N('melange',{ a:1.02, b:rb, k:f('inv',f('sq',f('inv',u))) }),sub(rb,mul(.08,f('inv',ex(ia,.5))))), cv=si(0,ia,add(.12,mul(.45,f('sq',u))),mul(.57,ex(ia,.35))), aw=div(mul(.5,sz),mx(.3,cr));
  const fo=si(0,ia,0,ex(ia,.7)), fr=add(.05,mul(mul(.14,sz),f('inv',ex(mx(0,ia),.3)))), lq=si(0,ia,0,f('smooth',div(ia,1.4))), la=si(0,ia,0,ex(ia,1.1)), da=mul(N('ecart',{ a:mul([p,'a'],-1), b:thT }),TAU);
  const porte=mul(mul(si(r,sub(sub(rb,mul(.3,sz)),.05),1,0),si(mul(aw,1.6),da,1,0)),si(add(K,2.2),tm,ne(tm),0)), x=div(sub(r,cr),mul(.05,sz));
  const vague=mul(si(6,f('sq',x),coupe(mul(mul(mul(N('cloche',{ x, centre:0, largeur:1 }),cv),N('cloche',{ x:da, centre:0, largeur:aw })),pin('niveau')),.012),0),porte);
  const d=autour(p,rb,an), dessous=mul(mul(si(0,ia,0,si(fo,.02,1,0)),si(mul(fr,1.8),d,1,0)),porte);
  const ecume=mul(coupe(mul(mul(mul(mul(N('cloche',{ x:d, centre:0, largeur:fr }),fo),.7),pin('niveau')),si(.55,crepite(tm,17,1),1,.35)),.012),dessous), lueur=mul(coupe(mul(mul(mul(N('cloche',{ x:d, centre:0, largeur:mul(fr,.7) }),la),.65),pin('niveau')),.012),dessous);
  fin(plus(plus(tsv(N('melange',{ a:.577778, b:.533333, k:u }),N('melange',{ a:.75, b:.3, k:u }),f('clamp',vague)),tsv(.541667,.15,f('clamp',ecume))),tsv(f('fract',add(1.011111,mul(lq,-.4))),sub(1,mul(.3,lq)),f('clamp',lueur)))); });
entree('Fumerolle','event','fidèle',"Sous l'eau, une poche de lave chauffe puis crache une colonne de bulles claires qui remonte vers le sommet ; la poche se trempe et s'éteint.",1,2,['Volcano','Water'],['Points'],[NV(), TAILLE(), DIR, P('rayon','Distance au sommet',.6,0,1,.01), P('cle','Instant où elle crache (s)',.4,.05,5,.01)],()=>{
  const p=N('pos'), tm=N('temps'), r=[p,'r'], sz=pin('taille'), K=pin('cle'), rs=pin('rayon'), lv=pin('niveau'), an=mul(add(N('hasard',{ n:add(mul(graine(tm,0),23),5) }),pin('direction')),TAU), ia=sub(tm,K);
  const pre=si(0,ia,f('sq',f('clamp',div(tm,K))),1), q=si(0,ia,0,f('smooth',div(ia,1.2))), cool=si(0,ia,1,f('inv',f('smooth',div(sub(ia,.4),1.6)))), rad=mul(mul(.05,sz),add(1,mul(.3,pre)));
  const pc=si(0,ia,rs,mul(rs,sub(1,mul(.75,f('inv',ex(ia,.9)))))), bv=si(0,ia,0,mul(.45,ex(ia,1.3))), lim=mx(mul(.15,sz),add(sub(rs,pc),.1)), d=autour(p,rs,an);
  const porte=mul(mul(si(r,add(rs,mul(.12,sz)),0,1),si(sub(pc,.08),r,0,1)),si(add(K,2.6),tm,ne(tm),0));
  const mg=si(lim,d,coupe(mul(mul(mul(N('cloche',{ x:d, centre:0, largeur:rad }),cool),add(.3,mul(.7,pre))),lv),.012),0);
  const poche=tsv(si(0,ia,add(.011111,mul(.127778,f('clamp',mul(add(.25,mul(.55,pre)),1.05)))),sub(.783333,mul(q,.188889))),si(0,ia,1,sub(.7,mul(.3,q))),f('clamp',mul(mg,si(0,ia,.8,sub(.7,mul(.5,q))))));
  const ecl=si(0,ia,0,si(.5,ia,si(lim,d,coupe(mul(mul(mul(ex(ia,.12),N('cloche',{ x:d, centre:0, largeur:mul(.08,sz) })),.8),lv),.012),0),0));
  let bs=0; for(let k=0;k<5;k++){ const u=(k+.5)/5, rb=N('melange',{ a:rs, b:pc, k:u }), ta=add(an,div(mul(.07,f('sin',add(mul(ia,5),k*1.7))),mx(.2,rb))), d2=f('sq',autour(p,rb,ta));   /* cinq bulles, l'une derrière l'autre entre la poche et sa pointe */
    const vk=si(.04,f('abs',sub(r,rb)),si(.002,d2,f('clamp',coupe(mul(mul(mul(f('exp',mul(d2,-1428.5714)),bv),.5+.5*u),lv),.012)),0),0); bs=bs===0?vk:add(bs,vk); }
  fin(N('gain',{ c:[plus(plus(poche,tsv(.083333,.35,f('clamp',ecl))),N('gain',{ c:[tsv(.55,.22,1),'c'], k:bs })),'c'], k:porte })); });
entree('TropPlein','event','fidèle',"Un bourrelet de lave gonfle par à-coups autour du sommet, de plus en plus chaud ; quand il cède, une vague large et lisse descend jusqu'au bord et s'y pose.",4,1.9,['Volcano'],['Rings'],[NV(), TAILLE(), P('rayon','Rayon du bourrelet',.12,.02,.8,.01)],()=>{
  const p=N('pos'), tm=N('temps'), r=[p,'r'], S=[tm,'duree'], sz=pin('taille'), ia=sub(tm,S), th=mul([p,'a'],-TAU), ry=N('rythme',{ chute:.1, force:1 },{ src:'kick' }), kb=mul([ry,'env'],mn(1,add(.45,mul(.56,[ry,'force']))));
  const fill=si(0,ia,pw(f('clamp',div(tm,S)),1.4),1), hold=si(0,ia,mul(mul(f('clamp',div(tm,.4)),add(.25,mul(.75,fill))),add(1,mul(.5,kb))),ex(ia,.25)), rr=mul(pin('rayon'),add(add(1,mul(.12,fill)),mul(mul(.05,kb),fill))), tk=add(.015,mul(mul(.045,fill),sz));
  const wu=si(ia,0,f('smooth',div(ia,1.3)),0), rw=add(rr,mul(sub(1,rr),wu)), wv=si(ia,0,mul(mul(f('clamp',div(ia,.08)),sub(1,mul(.75,wu))),f('inv',f('clamp',div(sub(ia,1.3),.6)))),0), ww=add(.06,mul(.1,wu));
  const re=mul(rr,add(1,mul(fill,add(mul(.06,f('sin',add(mul(th,5),[tm,'depart']))),mul(.04,f('sin',sub(mul(th,3),mul([tm,'mix'],2.2)))))))), d=sub(r,re), d2=sub(r,rw);
  const v1=si(hold,.012,si(.12,d,mul(hold,si(d,0,f('exp',mul(f('sq',div(d,tk)),-1)),add(.22,mul(.78,f('exp',div(mn(d,0),mul(tk,1.6))))))),0),0), h1=add(.15,mul(mul(mul(.6,fill),si(d,0,1,f('exp',div(mn(d,0),tk)))),si(0,ia,1,ex(ia,.25))));
  const q=si(wv,.012,mul(mul(wv,si(d2,0,f('exp',mul(f('sq',d2),-833.33333)),f('exp',div(mn(d2,0),ww)))),add(.8,mul(.2,f('sin',add(mul(th,4),mul([tm,'depart'],3)))))),0), h2=add(.25,mul(mul(.45,f('inv',wu)),si(d2,0,1,f('exp',div(mn(d2,0),.05)))));
  fin(lave(si(q,v1,h2,h1),f('clamp',coupe(mul(mul(si(q,v1,q,v1),mul(pin('niveau'),mn(1,add(.6,mul(.4,sz))))),si(1.9,ia,ne(tm),0)),.012)))); });
proche('Langue',"Quand le mix impose la direction, le bruit du bord la lit à un tour près : 99,5 % de correspondance sur Pyrobeats.");

const rem=(k,fx,de,vr,abs)=>{ B[k].rem={ fx, de:de||(p=>({ niveau:p.level })), var:vr||null, abs:!!abs }; };
for(const k of ['PulseSlow','Flash pulsé','Stroboscope','Montée','Descente','Onde sortante','Onde entrante','Rotation','Hélice','Spirale','Balayage','Vague continue','Étincelles','Noise A','Course de barres','Damier de barres'])
  B[k].rem={ banque:k, de:p=>({ vitesse:p.speed, niveau:p.level }), var:[['grad','degrade','grad']], abs:false };
rem('Flash','Flash',p=>({ niveau:p.level, teinte:tours(p.hue), saturation:p.sat, retombee:p.tau }));
rem('Eau de nuit','Eau de nuit',p=>({ niveau:p.level, teinte:tours(p.hue) }),null,true);
rem('Terre violette','Terre violette',(p,t)=>{ let fo=1; if(p.fadeEnd){ const u=Math.min(1,Math.max(0,(t-p.fadeStart)/(p.fadeEnd-p.fadeStart))); fo=1-u*u*(3-2*u); } return { niveau:(p.level??1)*fo }; },null,true);
rem('Onde de choc','Onde de choc',p=>({ niveau:p.level, vitesse:p.speed, force:p.minS }),PALV);
rem('Spirale (event)','Spirale',p=>({ niveau:p.level, tours:typeof p.turns==='number'||p.dir==='out'?(p.turns??2.2)*(p.dir==='out'?-1:1):undefined }),PALV);
rem('Balayage (event)','Balayage',p=>({ niveau:p.level, direction:sens(p,3) }),PALV);
rem('Marée','Marée',p=>({ niveau:p.level, direction:sens(p,9), teinte:tours(p.hue) }));
rem('Bulles','Bulles',p=>({ niveau:p.level, nombre:p.count }));
rem('Cendres','Cendres',p=>({ niveau:p.level, nombre:p.count }));
rem('Vapeur','Vapeur',p=>({ niveau:p.level, taille:p.size, direction:(typeof p.th==='number'||typeof p.seed==='number')&&typeof p.t0==='number'?cale((p.th??h32(((p.seed|0)*17+3)|0)*TAU)/TAU-h32((Math.floor(p.t0*10)*17+3)|0)):undefined }));
rem('Panache','Panache',p=>({ niveau:p.level, direction:sens(p,5) }));
rem('Lever de soleil','Lever de soleil',p=>({ niveau:p.level, delai:p.delay, est:tours(p.eastDeg) })); B['Lever de soleil'].rem.sp=p=>(p.t1??((p.t0||0)+(p.span??20)))-(p.t0||0);   /* sp : la durée que l'effet d'origine se donnait (ici t1, ou 20 s) */
rem('Aurore','Aurore',p=>({ niveau:p.level, teinte1:tours(p.hues&&p.hues[0]), teinte2:tours(p.hues&&p.hues[1]), teinte3:tours(p.hues&&p.hues[2]) })); B['Aurore'].rem.sp=p=>p.span??12;
rem('GrandeFaille','GrandeFaille',p=>({ direction:sens(p,0), taille:p.size })); B['GrandeFaille'].rem.sp=p=>p.span??3.5;
for(const k of ['Onde de choc','Spirale (event)','Balayage (event)','Marée','Bulles','Cendres','Panache','Lever de soleil','Aurore','GrandeFaille']) B[k].rem.natif=true;   /* l'effet d'origine gérait lui-même sa durée (p.span) : la page ne retime pas son temps quand on l'étire */

/* second lot : la direction tirée au hasard par l'effet d'origine (selon l'instant de pose, ou p.seed), et celle que le mix impose (p.th) */
const vers=(p,m,c)=>typeof p.th==='number'&&typeof p.t0==='number'?cale(p.th/TAU-h32((Math.floor(p.t0*10)*m+c)|0)):undefined;
const versS=p=>(typeof p.th==='number'||typeof p.seed==='number')&&typeof p.t0==='number'?cale((p.th??h32(((p.seed|0)*17+3)|0)*TAU)/TAU-h32((Math.floor(p.t0*10)*17+3)|0)):undefined;
rem('Rougeoie','Rougeoie',p=>({ niveau:p.level, taille:p.size, chaleur:p.hot, portee:p.reach, pic:p.pk })); B['Rougeoie'].rem.sp=p=>p.span??2.5;
rem('Déflagration','Déflagration',p=>({ niveau:typeof p.level==='number'||typeof p.a==='number'?(p.level??1)*(p.a??.9)/.9:undefined, taille:p.size, ecart:p.r0, direction:vers(p,1,0) })); B['Déflagration'].rem.sp=p=>p.span??1.8;
rem('ArbreTombe','ArbreTombe',p=>{ const tire=s=>h32((s*29+1)|0)<.5?-1:1, s0=typeof p.t0==='number'?Math.floor(p.t0*10):0; return { niveau:p.level, taille:p.size, direction:versS(p), sens:typeof p.dir==='number'||typeof p.seed==='number'?(p.dir??tire(p.seed|0))*tire(s0):undefined }; });
rem('Langue','Langue',p=>{ const s0=typeof p.t0==='number'?Math.floor(p.t0*10):0, sd=typeof p.seed==='number'?p.seed|0:s0; return { niveau:p.level, taille:p.size, depart:p.r0, graine:sd-s0||undefined, direction:typeof p.th==='number'?cale(p.th/TAU-h32((sd*17+3)|0)):undefined }; });
rem('Coussin','Coussin',p=>({ niveau:p.level, taille:p.size, rayon:p.rs, cle:p.key, direction:versS(p) }));
rem('Engouffre','Engouffre',p=>({ niveau:p.level, taille:p.size, rayon:p.rs, cle:p.key, direction:vers(p,17,3) }));
rem('Rouleau','Rouleau',p=>({ niveau:p.level, taille:p.size, rayon:p.rb, cle:p.key, direction:vers(p,31,3) }));
rem('Fumerolle','Fumerolle',p=>({ niveau:p.level, taille:p.size, rayon:p.rs, cle:p.key, direction:vers(p,23,5) }));
rem('TropPlein','TropPlein',p=>({ niveau:p.level, taille:p.size, rayon:p.r0 })); B['TropPlein'].rem.sp=p=>p.span??4;
for(const k of ['Rougeoie','Déflagration','ArbreTombe','Langue','Coussin','Engouffre','Rouleau','Fumerolle','TropPlein']){ B[k].rem.natif=true; B[k].rem.bord=true; }   /* bord : ces effets rapportaient la distance au centre au bord gardé en mémoire par la page (voir Sbord, page.js) */

G.BIBLIO=B;
/* une copie prête à ranger dans un mix */
G.biblio=nom=>Object.prototype.hasOwnProperty.call(B,nom)?JSON.parse(JSON.stringify(B[nom].def)):null;
})(typeof window!=='undefined'?(window.GRAPH=window.GRAPH||{}):(globalThis.GRAPH=globalThis.GRAPH||{}));
