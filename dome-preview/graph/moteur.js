/* ANIMADÔME, animations nodales : LE MOTEUR (module 3 sur 5 : forme, briques, moteur, page, vue).
   Il lit un graphe (des nœuds reliés), le vérifie, et l'écrit en UNE fonction rapide qui allume les LEDs. Une animation reste une fonction pure du temps (pas de mémoire d'une image à l'autre).

   LE LANGAGE (c'est aussi ce qu'écrit une IA, voir docs/graphes.md) :
     animation = { d:"une phrase", span:secondes, tail:secondes, cat:[thèmes], forme:[formes],
                   ins:[ { id, nom, def, min, max, pas } ]          les paramètres exposés : les seuls qu'on anime sur la timeline
                   nodes:{ idNœud:{ t:"brique", x, y, o:{réglages à choix}, v:{ entrée: nombre | "#couleur" | { in:"idParamètre" } } } },
                   links:[ [nœud, sortie, nœud, entrée] ] }
     combo     = nœud { t:"grp", nom, g:{ ins:[{id,nom,t,def,min,max,pas}], outs:[{id,nom,t}], nodes, links } } : on y entre ; ses sorties sont des nœuds « sortieG ».
     brique    = un type de GRAPH.NODES (unitaire), de GRAPH.LIB (combo de l'outil) ou des briques enregistrées dans le mix (ctx.briques).
   Seuls des NOMBRES du graphe sont écrits dans la fonction ; tout texte passe par un tableau de constantes : un graphe ne peut donc pas faire exécuter de code.
   Ce fichier ne dépend ni de la page ni du dôme : il tourne aussi dans Node (tools/mcp-animadome.js). */
(function(G){
'use strict';
const TAU=6.283185307179586, has=(o,k)=>!!o&&Object.prototype.hasOwnProperty.call(o,k), h32=G.h32;
G.GRADS=G.GRADS||{ 'Blanc':['#000000','#ffffff'], 'Lave':['#000000','#6e0a00','#ff3a00','#ffd060'], 'Feu':['#000000','#8a1200','#ff6a00','#fff2a0'], 'Océan':['#00040c','#0a3d91','#4fc3f7','#eaffff'], 'Violet':['#05000c','#4b1a8f','#b86bff','#ffe6ff'], 'Arc-en-ciel':['#000000','#5a00ff','#00a0ff','#00ff80','#ffee00','#ff2000'] };
G.THEMES=G.THEMES||['Basics','Motion','Geometric','Volcano','Water','Sky','Stone','Forest','Animals'];
G.FORMES=G.FORMES||['Full dome','Rings','Rays','Spirals','Bands','Lines','Sectors','Polygons','Stars','Points'];
const hex2rgb=h=>{ const m=/^#([0-9a-f]{6})$/i.exec(String(h||'')); if(!m) return null; const v=parseInt(m[1],16); return [(v>>16&255)/255,(v>>8&255)/255,(v&255)/255]; };
G.hex2rgb=hex2rgb;

/* ---------- Les outils de calcul des briques (H dans la fonction écrite). L'hôte (la page) y ajoute son, ryt et fx. ---------- */
const luts=new Map(), selC=new WeakMap(), trjC=new WeakMap();
const P={
  div:(a,b)=>b===0?0:a/b, mod:(a,b)=>b===0?0:a-b*Math.floor(a/b), fr:x=>x-Math.floor(x), ss:x=>x<=0?0:x>=1?1:x*x*(3-2*x),
  rm:(x,a0,a1,b0,b1)=>{ const u=a1===a0?(x>=a0?1:0):(x-a0)/(a1-a0); return b0+(b1-b0)*(u<=0?0:u>=1?1:u); },
  h:v=>h32(Math.floor(v)|0), ang:(x,y)=>{ const a=Math.atan2(y,x)/TAU; return a<0?a+1:a; },
  gs:(d,w)=>{ const q=d/(w>1e-4?w:1e-4); return Math.exp(-q*q); },
  sst:(x,a,b)=>{ if(b===a) return x>=a?1:0; const u=(x-a)/(b-a); return u<=0?0:u>=1?1:u*u*(3-2*u); },
  vn:(x,y)=>{ const xi=Math.floor(x), yi=Math.floor(y), xf=x-xi, yf=y-yi, a=h32(xi*73856093^yi*19349663), b=h32((xi+1)*73856093^yi*19349663), c=h32(xi*73856093^(yi+1)*19349663), d=h32((xi+1)*73856093^(yi+1)*19349663), u=xf*xf*(3-2*xf), v=yf*yf*(3-2*yf), p=a+(b-a)*u, q=c+(d-c)*u; return p+(q-p)*v; },
  dc:(x,d)=>x<0?0:Math.exp(-x/(d>1e-3?d:1e-3)),
  c0:0, c1:0, c2:0,
  hs(t,s,v){ const h=(t-Math.floor(t))*6, c=v*s, x=c*(1-Math.abs(h%2-1)), m=v-c; let r=0, g=0, b=0; if(h<1){ r=c; g=x; } else if(h<2){ r=x; g=c; } else if(h<3){ g=c; b=x; } else if(h<4){ g=x; b=c; } else if(h<5){ r=x; b=c; } else { r=c; b=x; } this.c0=r+m; this.c1=g+m; this.c2=b+m; },
  /* un dégradé (nom de GRAPH.GRADS, ou "#couleur>#couleur@place>…") en table de 1024 couleurs */
  lut(g){ let L=luts.get(g); if(L) return L; if(luts.size>200) luts.clear();   /* dégradés personnalisés essayés l'un après l'autre : la réserve ne grossit pas sans fin */ const toks=has(G.GRADS,g)?G.GRADS[g]:String(g).split('>'); let st=toks.map((k,i)=>{ const m=String(k).trim().match(/^(#[0-9a-f]{6})(?:@([\d.]+))?$/i); return m?{ p:m[2]!==undefined?Math.min(1,Math.max(0,+m[2])):i/Math.max(1,toks.length-1), c:hex2rgb(m[1]) }:null; }).filter(Boolean);
    if(st.length<2) st=[{ p:0, c:[0,0,0] },{ p:1, c:[1,1,1] }]; st.sort((a,b)=>a.p-b.p); L=new Float32Array(3072);
    for(let i=0;i<1024;i++){ const v=i/1023; let j=1; while(j<st.length-1&&v>st[j].p) j++; const a=st[j-1], b=st[j], u=Math.min(1,Math.max(0,(v-a.p)/Math.max(1e-6,b.p-a.p))); for(let q=0;q<3;q++) L[3*i+q]=a.c[q]+(b.c[q]-a.c[q])*u; } luts.set(g,L); return L; },
  liste:(nom,S)=>S.liste(nom),
  /* --- outils des briques tirées de la bibliothèque --- */
  ea:(a,b)=>{ let d=a-b; d-=Math.floor(d); return d>.5?1-d:d; },
  et:(id,tk,d,tr)=>{ tk=Math.floor(tk); tr=tr<1?1:tr>12?12:Math.floor(tr); for(let k=0;k<tr;k++) if(h32(id*131+(tk-k)*7919)<d) return Math.pow(1-k/tr,1.5); return 0; },
  /* points qui dérivent : o garde le tableau [x, y, éclat] de chaque point, refait une fois par image */
  pts(o,t,N,sd,vit,der,vac,por){ N=N<0?0:N>200?200:Math.floor(N); let a=o.a; if(!a||a.length<3*N) a=o.a=new Float32Array(3*Math.max(N,32)); o.n=N; sd=Math.floor(sd)|0;
    for(let b=0;b<N;b++){ const s=sd+b*13, th=h32(s)*6.2832+der*Math.sin(t*.6+b), q=h32(s+2)+t*(.05+.06*h32(s+1))*vit, r=(q-Math.floor(q))*por; a[3*b]=r*Math.cos(th); a[3*b+1]=r*Math.sin(th); a[3*b+2]=1-vac+vac*Math.sin(t*5+b*3); } return o; },
  ptv(o,x,y,rad){ const a=o.a, q=rad>1e-4?rad*rad:1e-8, m=9*q; let v=0; for(let b=0, e=3*o.n;b<e;b+=3){ const dx=x-a[b], dy=y-a[b+1], d2=dx*dx+dy*dy; if(d2<m) v+=Math.exp(-d2/q)*a[b+2]; } return v; },
  /* bulles : [x, y, rayon au carré, force, éclatée ?] pour chaque bulle en vie */
  bul(o,t,N,sd,dur,rad,por){ N=N<0?0:N>120?120:Math.floor(N); let a=o.a; if(!a||a.length<5*N) a=o.a=new Float32Array(5*Math.max(N,16)); sd=Math.floor(sd)|0; let j=0;
    for(let b=0;b<N;b++){ const s=sd+b*17, q=t-h32(s)*dur*.75, life=2.8+h32(s+1)*1.8; if(q<0||q>life+.35) continue; const th=h32(s+2)*6.2832+.25*Math.sin(q*1.3+b), pr=((.55+.45*h32(s+3))*(1-q/life)+.02*Math.sin(q*3+b))*por, pop=q>life?(q-life)/.35:0, rd=rad*(1+2.4*pop);
      a[j]=pr*Math.cos(th); a[j+1]=pr*Math.sin(th); a[j+2]=rd*rd; a[j+3]=q>life?1-pop:Math.min(1,q/.3)*.8; a[j+4]=pop>0?1:0; j+=5; } o.n=j; return o; },
  buv(o,x,y,quoi){ const a=o.a; let v=0; for(let b=0, e=o.n;b<e;b+=5){ if(a[b+4]!==quoi) continue; const dx=x-a[b], dy=y-a[b+1], d2=dx*dx+dy*dy, q=a[b+2]; if(d2<9*q) v+=Math.exp(-d2/q)*a[b+3]; } return v; },
  /* échos des coups : [âge, force] de chaque onde en vie ; l'hôte donne les coups récents (rec). Comme dans « Onde de choc », un coup n'est plus compté sur les 7 derniers centièmes de sa vie (il ne reste alors que 2 % de sa lumière). */
  ech(o,src,t,tw,t0,sp,vie,minS,dep){ const a=o.a||(o.a=[]); a.length=0; vie=vie>.05?vie:.05; if(dep>0){ const q=tw-t0; if(q>=0&&q<vie) a.push(q,1); } const L=this.rec?this.rec(src,t,vie*.9333,minS>1?minS:1):[], deb=t-(tw-t0);   /* un hôte sans « rec » (ancien, ou réduit) : pas de coups, seulement l'onde de départ */
    for(let i=0;i<L.length;i+=3){ const k=L[i+2]; if(sp>0&&(k<deb+.15||k>deb+sp)) continue; a.push(L[i],Math.min(1,Math.max(.45,L[i+1]/6))); } o.vie=vie; return o; },
  ecv(o,x,vit,lar,vie){ const a=o.a; let v=0; lar=lar>1e-4?lar:1e-4; vie=vie>.05?vie:.05; for(let i=0;i<a.length;i+=2){ const d=(x-a[i]*vit)/lar; if(d>-4&&d<4) v+=Math.exp(-d*d)*a[i+1]*Math.pow(Math.max(0,1-a[i]/vie),1.4); } return v; },
  /* --- outils des briques réglées à la main sur le dôme 2D --- */
  /* sélection : "12,45,7" (numéros de barres, dans l'ordre choisi) ; vide = toutes les barres, dans leur ordre */
  sel(s,S){ let m=selC.get(S); if(!m) selC.set(S,m=new Map()); let o=m.get(s); if(o) return o; if(m.size>40) m.clear(); const NB=S.NB, dans=new Uint8Array(NB), rg=new Float32Array(NB), no=new Float32Array(NB), vus=[];
    for(const x of String(s||'').split(',')){ const b=parseInt(x,10); if(b>=0&&b<NB&&!dans[b]){ dans[b]=1; vus.push(b); } }
    if(!vus.length){ for(let k=0;k<S.n;k++){ const b=S.BI[k]; dans[b]=1; no[b]=S.BN[k]; rg[b]=S.BR[k]; } o={ dans, rg, no, n:S.barres, vide:1 }; }
    else { vus.forEach((b,i)=>{ no[b]=i; rg[b]=vus.length>1?i/(vus.length-1):0; }); o={ dans, rg, no, n:vus.length }; } m.set(s,o); return o; },
  /* trajet : "x,y x,y …" (y vers le haut) ; pour chaque LED, sa place le long du chemin et sa distance au chemin, calculées une fois */
  trj(s,S){ let m=trjC.get(S); if(!m) trjC.set(S,m=new Map()); let o=m.get(s); if(o) return o; if(m.size>12) m.clear(); const Q=[]; for(const q of String(s||'').trim().split(/\s+/)){ const c=q.split(','), x=+c[0], y=+c[1]; if(c.length===2&&q&&isFinite(x)&&isFinite(y)) Q.push(x,-y); }
    const n=S.n, u=new Float32Array(n), d=new Float32Array(n).fill(9), mm=Q.length/2;
    if(mm===1){ for(let k=0;k<n;k++) d[k]=Math.hypot(S.X[k]-Q[0],S.Y[k]-Q[1]); }
    else if(mm>1){ const cum=[0]; for(let i=1;i<mm;i++) cum.push(cum[i-1]+Math.hypot(Q[2*i]-Q[2*i-2],Q[2*i+1]-Q[2*i-1])); const tot=cum[mm-1]||1;
      for(let k=0;k<n;k++){ const x=S.X[k], y=S.Y[k]; let bd=1e9, bu=0; for(let i=0;i<mm-1;i++){ const ax=Q[2*i], ay=Q[2*i+1], dx=Q[2*i+2]-ax, dy=Q[2*i+3]-ay, l2=dx*dx+dy*dy; let q=l2>0?((x-ax)*dx+(y-ay)*dy)/l2:0; q=q<0?0:q>1?1:q; const ex=x-ax-q*dx, ey=y-ay-q*dy, e=ex*ex+ey*ey; if(e<bd){ bd=e; bu=(cum[i]+q*(cum[i+1]-cum[i]))/tot; } } d[k]=Math.sqrt(bd); u[k]=bu; } }
    o={ u, d, n:mm }; m.set(s,o); return o; },
};
const ZERO=new Float32Array(3*65536), GRIS=new Float32Array(3*65536).fill(.5);   /* ce que rend un « effet existant » hors de la page : rien (hôte vide) ou du gris (essai à blanc) */
/* Hôte de secours (sans la page) : aucun son, aucun effet existant. Sert au contrôle d'un graphe dans Node. */
G.hoteVide={ son:()=>0, ryt:()=>[0,0,99,0,0], rec:()=>[], fx:()=>ZERO };
/* Hôte d'essai : un son et des coups réguliers inventés (deux par seconde), pour qu'une animation calée sur le son s'allume pendant l'essai à blanc. */
G.hoteEssai={ son:(k,t)=>.5+.4*Math.sin(t*3), ryt:(k,t,tau)=>{ const a=t-Math.floor(t*2)/2; return [Math.exp(-a/(tau>1e-3?tau:1e-3)),Math.floor(t*2)+1,a,1,a*2]; }, rec:(k,t,win)=>{ const o=[]; for(let q=Math.floor(t*2)/2;q>t-win&&q>=0;q-=.5) o.push(t-q,6,q); return o; }, fx:()=>GRIS };
G.outils=hote=>Object.assign(Object.create(P),hote||G.hoteVide);

/* ---------- Lecture d'un nœud ---------- */
G.genre=function(nd,briques){ if(!nd||typeof nd.t!=='string') return null; if(nd.t==='grp') return nd.g&&typeof nd.g==='object'?{ g:nd.g, local:1 }:null; if(has(G.NODES,nd.t)) return { a:G.NODES[nd.t] };
  const b=has(G.LIB,nd.t)?G.LIB[nd.t]:has(briques,nd.t)?briques[nd.t]:null; return b&&b.g&&typeof b.g==='object'?{ g:b.g, lib:nd.t, outil:has(G.LIB,nd.t) }:null; };
G.entrees=(nd,briques)=>{ const k=G.genre(nd,briques); return !k?[]:k.a?k.a.ins:(Array.isArray(k.g.ins)?k.g.ins:[]); };
G.sorties=(nd,briques)=>{ const k=G.genre(nd,briques); return !k?[]:k.a?k.a.outs:(Array.isArray(k.g.outs)?k.g.outs:[]); };
/* Le type de données d'une prise (GRAPH.TYPES, briques.js). Pour une brique unitaire il est écrit dans la brique ; pour un combo il se lit dedans :
   une sortie prend le type de ce qui est branché sur sa « Sortie du combo », une entrée celui de la première prise qui s'en sert. Rien n'est écrit dans le graphe. */
G.typeSortie=function(nd,o,briques,prof){ const k=G.genre(nd,briques); if(!k||!o) return 'nombre'; if(k.a||(prof|0)>6) return G.typeDe(o); if(o.t==='c') return 'couleur'; const g=k.g;
  for(const id in g.nodes||{}){ const s=g.nodes[id]; if(!s||s.t!=='sortieG'||((s.o&&s.o.id)||'v')!==o.id) continue; const l=(Array.isArray(g.links)?g.links:[]).find(q=>Array.isArray(q)&&q[2]===id&&q[3]==='v'), src=l&&g.nodes[l[0]], so=src&&G.sorties(src,briques).find(q=>q&&q.id===l[1]); return so?G.typeSortie(src,so,briques,(prof|0)+1):'nombre'; } return 'nombre'; };
G.typeEntree=function(nd,d,briques,prof){ const k=G.genre(nd,briques); if(!k||!d) return 'nombre'; if(k.a||(prof|0)>6) return G.typeDe(d); if(d.t==='c') return 'couleur'; const g=k.g;
  for(const id in g.nodes||{}){ const n2=g.nodes[id]; if(!n2||!n2.v||typeof n2.v!=='object') continue; for(const q in n2.v){ const v=n2.v[q]; if(!v||typeof v!=='object'||v.in!==d.id) continue; const dd=G.entrees(n2,briques).find(x=>x&&x.id===q), t=dd?G.typeEntree(n2,dd,briques,(prof|0)+1):'nombre'; if(t!=='nombre'&&t!=='*') return t; } } return 'nombre'; };
/* les fils d'un graphe qui relient deux types qui ne vont pas ensemble : [{ p: chemin du combo, n: nœud d'arrivée, i: rang du fil, a, b: les deux types }] */
G.filsMal=function(def,briques){ const R=[], tour=(g,p,prof)=>{ if(!g||!g.nodes||typeof g.nodes!=='object'||prof>8) return; (Array.isArray(g.links)?g.links:[]).forEach((l,i)=>{ if(!Array.isArray(l)) return; const src=g.nodes[l[0]], dst=g.nodes[l[2]], so=src&&G.sorties(src,briques).find(q=>q&&q.id===l[1]), di=dst&&G.entrees(dst,briques).find(q=>q&&q.id===l[3]); if(!so||!di) return;
      const a=G.typeSortie(src,so,briques), b=G.typeEntree(dst,di,briques); if(!G.branchable(a,b)) R.push({ p, n:l[2], i, a, b }); });
    for(const id in g.nodes){ const nd=g.nodes[id]; if(nd&&nd.t==='grp'&&nd.g) tour(nd.g,p+id+'/',prof+1); } }; tour(def,'',0); return R; };
/* Les sorties d'un combo sont ses nœuds « Sortie du combo » : leur liste (« outs ») et leur type (nombre ou couleur) suivent ce qui y est branché.
   À appeler avant de vérifier ou d'écrire un graphe : l'onglet GRAPH, GRAPH.ecris et le serveur MCP le font, pour qu'un graphe écrit sans « outs » (ou avec une liste fausse) reste juste.
   racine : g est lui-même le graphe d'une brique enregistrée, ses propres sorties sont alors recalculées aussi. */
G.synchro=function(g,briques,racine){ const obj=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
  const sorts=x=>{ const o=[], Lk=Array.isArray(x.links)?x.links:[]; for(const i in x.nodes){ const s=x.nodes[i]; if(!obj(s)||s.t!=='sortieG') continue; if(!obj(s.o)) s.o={}; if(!s.o.id) s.o.id='v';
      const l=Lk.find(q=>Array.isArray(q)&&q[2]===i&&q[3]==='v'), src=l&&x.nodes[l[0]], so=obj(src)&&G.sorties(src,briques).find(q=>q&&q.id===l[1]); if(!o.some(q=>q.id===s.o.id)) o.push({ id:s.o.id, nom:s.nom||s.o.id, t:so&&so.t==='c'?'c':'n' }); } x.outs=o; };
  const tour=(x,prof)=>{ if(!obj(x)||!obj(x.nodes)||prof>8) return; for(const id in x.nodes){ const nd=x.nodes[id]; if(obj(nd)&&nd.t==='grp'&&obj(nd.g)){ tour(nd.g,prof+1); if(obj(nd.g.nodes)) sorts(nd.g); else nd.g.outs=[]; } } };
  tour(g,0); if(racine&&obj(g)&&obj(g.nodes)) sorts(g); return g; };

/* ---------- Le compilateur : un graphe devient une fonction ----------
   Deux étages dans la fonction : ce qui est commun à toutes les LEDs est calculé une fois par image, le reste dans la boucle des LEDs.
   opts.tap = { path:[nœuds combos traversés], node, out } : au lieu de la Sortie, montre la valeur d'un nœud (aperçu « voir ce nœud »).
   opts.taps = [tap, tap…] avec opts.brut : les visualiseurs de l'onglet GRAPH. Chaque valeur est écrite telle quelle (négatifs compris, sans poids) dans buf, la n-ième à partir de la case n × opts.pas ;
   le résultat dit pour chacune si elle change d'une LED à l'autre (taps[n].led). opts.trame : seulement celles qui sont communes à toutes les LEDs (pour tracer leur courbe dans le temps). */
G.compile=function(def,ctx,opts){
  ctx=ctx||{}; opts=opts||{}; const briques=ctx.briques||{}, errs=[], C=[], frame=[], led=[], spd=[]; let uid=0, cxN=0;
  const err=(sc,id,m)=>{ if(errs.length<40) errs.push({ p:sc?sc.path:'', n:id||'', m }); };
  const num=v=>{ v=+v; if(!isFinite(v)) v=0; return v<0?'('+v+')':String(v); };
  const hexc=h=>(hex2rgb(h)||[0,0,0]).map(v=>num(+v.toFixed(4)));
  const K=v=>{ C.push(v); return 'C['+(C.length-1)+']'; };
  const simple=e=>/^[\w.\[\]]+$/.test(e)||/^\(-[\d.e+-]+\)$/.test(e), tmp=(arr,e)=>{ const v='v'+(++uid); arr.push('const '+v+'='+e+';'); return v; };
  const conv=(e,from,to)=>from===to?e:to==='c'?[e,e,e]:'Math.max('+e.join(',')+')';
  const zero=T=>T==='c'?['0','0','0']:'0';
  const genre=nd=>G.genre(nd,briques);
  const pidx={}; (Array.isArray(def.ins)?def.ins:[]).forEach((p,i)=>{ if(p&&typeof p.id==='string') pidx[p.id]=i; });
  const nodeOf=(sc,id)=>has(sc.g.nodes,id)?sc.g.nodes[id]:null;
  const mkScope=(g,parent,pnode,path,depth,stack)=>{ const sc={ g, parent, pnode, path, depth, stack, inl:{}, sub:{} }; if(!g.nodes||typeof g.nodes!=='object') g.nodes={};
    for(const l of Array.isArray(g.links)?g.links:[]){ if(!Array.isArray(l)||l.length<4||l.some(q=>typeof q!=='string')){ err(sc,'','un lien est mal écrit : il faut [nœud, sortie, nœud, entrée]'); continue; }
      if(!nodeOf(sc,l[0])){ err(sc,l[2],'un lien part d\'un nœud absent « '+l[0]+' »'); continue; } if(!nodeOf(sc,l[2])){ err(sc,l[0],'un lien arrive sur un nœud absent « '+l[2]+' »'); continue; }
      const key=l[2]+'.'+l[3]; if(sc.inl[key]) err(sc,l[2],'deux liens arrivent sur la même entrée « '+l[3]+' »'); sc.inl[key]=l; } return sc; };
  const subScope=(sc,id)=>{ if(has(sc.sub,id)) return sc.sub[id]; const kd=genre(nodeOf(sc,id)); let r=null;
    if(sc.depth>=8) err(sc,id,'trop de combos emboîtés (8 niveaux au plus)'); else if(kd.lib&&sc.stack.includes(kd.lib)) err(sc,id,'la brique « '+kd.lib+' » se contient elle-même');
    else r=mkScope(kd.g,sc,id,sc.path+id+'/',sc.depth+1,kd.lib?sc.stack.concat(kd.lib):sc.stack); sc.sub[id]=r; return r; };
  const sortieG=(sc,out)=>{ for(const id in sc.g.nodes){ const nd=sc.g.nodes[id]; if(nd&&nd.t==='sortieG'&&((nd.o&&nd.o.id)||'v')===out) return id; } return null; };

  /* une valeur change-t-elle d'une LED à l'autre ? */
  const lvM=new Map(), lvV=new Set();
  const inLed=(sc,id,inId)=>{ const l=sc.inl[id+'.'+inId]; if(l) return outLed(sc,l[0],l[1]); const nd=nodeOf(sc,id), v=nd&&nd.v&&has(nd.v,inId)?nd.v[inId]:null; return v&&typeof v==='object'&&typeof v.in==='string'&&sc.parent?inLed(sc.parent,sc.pnode,v.in):false; };
  const nodeLed=(sc,id)=>{ const key=sc.path+'|'+id; if(lvM.has(key)) return lvM.get(key); if(lvV.has(key)) return false; lvV.add(key); const kd=genre(nodeOf(sc,id)); let r=false; if(kd&&kd.a){ r=!!kd.a.led; if(!r) for(const d of kd.a.ins) if(inLed(sc,id,d.id)){ r=true; break; } } lvV.delete(key); lvM.set(key,r); return r; };
  const outLed=(sc,id,out)=>{ const kd=genre(nodeOf(sc,id)); if(!kd) return false; if(kd.a) return nodeLed(sc,id); const key=sc.path+'|'+id+'>'+out; if(lvM.has(key)) return lvM.get(key); if(lvV.has(key)) return false; lvV.add(key);
    const inner=subScope(sc,id), sg=inner&&sortieG(inner,out), r=sg?inLed(inner,sg,'v'):false; lvV.delete(key); lvM.set(key,r); return r; };

  const inDef=(sc,id,inId)=>G.entrees(nodeOf(sc,id),briques).find(d=>d&&d.id===inId)||null;
  const bindTop=(sc,id,inId)=>{ if(sc.inl[id+'.'+inId]) return -1; const nd=nodeOf(sc,id), v=nd&&nd.v&&has(nd.v,inId)?nd.v[inId]:null; if(!v||typeof v!=='object'||typeof v.in!=='string') return -1; return sc.parent?bindTop(sc.parent,sc.pnode,v.in):(has(pidx,v.in)?pidx[v.in]:-1); };
  const optsOf=(sc,id,nd,def)=>{ const o={}; for(const q of def.opts||[]){ let v=nd.o&&has(nd.o,q.id)?nd.o[q.id]:q.def;
      if(q.type==='choix'){ if(!q.choix.some(c=>c[0]===v)){ err(sc,id,'réglage « '+q.nom+' » : « '+v+' » n\'existe pas ('+q.choix.map(c=>c[0]).join(', ')+')'); v=q.def; } }
      else if(q.type==='hex'){ if(!hex2rgb(v)){ err(sc,id,'couleur illisible « '+v+' » (attendu : #rrggbb)'); v=q.def; } }
      else if(q.type==='json'){ if(typeof v==='string'&&v.trim()){ try{ v=JSON.parse(v); }catch(e){ err(sc,id,'réglages illisibles (JSON attendu)'); v=null; } } if(!v||typeof v!=='object'||Array.isArray(v)) v=null; }
      else if(q.type==='sel'){ if(typeof v!=='string'||v.length>4000||!/^(\d{1,5}(,\d{1,5})*)?$/.test(v)){ err(sc,id,'réglage « '+q.nom+' » : une liste de numéros de barres est attendue ("12,45,7"), ou rien'); v=''; } }
      else if(q.type==='pts'){ if(typeof v!=='string'||v.length>4000||!/^(-?\d+(\.\d+)?,-?\d+(\.\d+)?( -?\d+(\.\d+)?,-?\d+(\.\d+)?)*)?$/.test(v)){ err(sc,id,'réglage « '+q.nom+' » : une suite de points "x,y x,y …" est attendue'); v=''; } }
      else if(q.type==='long'||q.type==='ia'){ const mx=q.type==='ia'?40:600; if(typeof v!=='string'||v.length>mx){ err(sc,id,'réglage « '+q.nom+' » : un texte de '+mx+' caractères au plus est attendu'); v=''; } }   /* texte libre (peut être vide) : il ne passe jamais dans le code produit, seulement par une constante */
      else if(typeof v!=='string'||!v||v.length>120){ err(sc,id,'réglage « '+q.nom+' » : un texte est attendu'); v=q.def; }
      o[q.id]=v; } return o; };

  const memo=new Map(), enCours=new Set();
  const inExpr=(sc,id,inId,cx,forceT)=>{ const nd=nodeOf(sc,id), kd=genre(nd), d=inDef(sc,id,inId); if(!d){ err(sc,id,'entrée inconnue « '+inId+' »'); return zero(forceT||'n'); }
    const T=forceT||(d.t==='c'?'c':'n'), l=sc.inl[id+'.'+inId], commun=()=>{ err(sc,id,'l\'entrée « '+d.nom+' » doit recevoir une valeur commune à toutes les LEDs'); return zero(T); };
    if(l){ if(d.frame&&outLed(sc,l[0],l[1])) return commun(); const r=outExpr(sc,l[0],l[1],cx); return conv(r.e,r.t,T); }
    const v=nd.v&&has(nd.v,inId)?nd.v[inId]:undefined;
    if(v&&typeof v==='object'){ if(typeof v.in!=='string'){ err(sc,id,'valeur illisible sur « '+d.nom+' »'); return zero(T); }
      if(sc.parent){ const pd=inDef(sc.parent,sc.pnode,v.in); if(!pd){ err(sc,id,'ce combo n\'a pas d\'entrée « '+v.in+' »'); return zero(T); } if(d.frame&&inLed(sc.parent,sc.pnode,v.in)) return commun(); return conv(inExpr(sc.parent,sc.pnode,v.in,cx),pd.t==='c'?'c':'n',T); }
      if(!has(pidx,v.in)){ err(sc,id,'paramètre exposé inconnu « '+v.in+' »'); return zero(T); } return conv('M['+pidx[v.in]+']','n',T); }
    if(typeof v==='number') return conv(num(v),'n',T);
    if(typeof v==='string'&&hex2rgb(v)) return conv(hexc(v),'c',T);
    if(v!==undefined&&v!==null) err(sc,id,'valeur illisible sur « '+d.nom+' » (un nombre, une couleur #rrggbb ou un paramètre exposé)');
    const df=d.def; if(typeof df==='number') return conv(num(df),'n',T); if(typeof df==='string'){ if(hex2rgb(df)) return conv(hexc(df),'c',T); if(kd.a) return conv(df,'n',T); }   /* texte par défaut d'une brique unitaire = une variable du moteur (tw) ; jamais pris dans un graphe */
    return zero(T); };
  const genNode=(sc,id,cx)=>{ const isL=nodeLed(sc,id), key=sc.path+'|'+id+(isL?'@'+cx.id:''); let m=memo.get(key); if(m) return m;
    if(enCours.has(key)){ err(sc,id,'boucle : ce nœud dépend de lui-même'); return { outs:{}, vars:{}, isL }; } enCours.add(key);
    const nd=nodeOf(sc,id), def=genre(nd).a, arr=isL?led:frame;
    const x={ u:++uid, k:cx.k, o:optsOf(sc,id,nd,def), K, hex:hexc, i:q=>inExpr(sc,id,q,cx), st:nm=>'s_'+nm+'['+cx.k+']', em:s=>{ arr.push(s); }, pre:s=>{ frame.push(s); }, bind:q=>bindTop(sc,id,q), spd:b=>{ if(!spd.includes(b)) spd.push(b); },
      at:(q,ix)=>{ if(!inLed(sc,id,q)) return inExpr(sc,id,q,cx); const c2={ k:'k'+(++uid), id:++cxN }; led.push('const '+c2.k+'='+ix+';'); return inExpr(sc,id,q,c2); } };
    let outs={}; try{ outs=def.gen?def.gen(x):{}; }catch(e){ err(sc,id,'brique « '+nd.t+' » : '+e.message); }
    m={ outs, vars:{}, isL }; memo.set(key,m); enCours.delete(key); return m; };
  const outExpr=(sc,id,out,cx)=>{ const nd=nodeOf(sc,id), kd=genre(nd); if(!kd){ err(sc,id,nd?'brique inconnue « '+nd.t+' »':'nœud absent « '+id+' »'); return { e:'0', t:'n' }; }
    if(kd.a){ const od=kd.a.outs.find(o=>o.id===out); if(!od){ err(sc,id,'la brique « '+kd.a.nom+' » n\'a pas de sortie « '+out+' »'); return { e:'0', t:'n' }; } const m=genNode(sc,id,cx);
      if(!has(m.vars,out)){ let e=m.outs[out]; if(e===undefined) e=zero(od.t); const arr=m.isL?led:frame; m.vars[out]=od.t==='c'?e.map(q=>simple(q)?q:tmp(arr,q)):simple(e)?e:tmp(arr,e); } return { e:m.vars[out], t:od.t }; }
    const inner=subScope(sc,id); if(!inner) return { e:'0', t:'n' }; const od=G.sorties(nd,briques).find(o=>o&&o.id===out), sg=sortieG(inner,out); if(!od||!sg){ err(sc,id,'ce combo n\'a pas de sortie « '+out+' »'); return { e:'0', t:'n' }; }
    const T=od.t==='c'?'c':'n', key=sc.path+'|'+id+'>'+out+'@'+cx.id; if(enCours.has(key)){ err(sc,id,'boucle : ce combo dépend de lui-même'); return { e:zero(T), t:T }; } enCours.add(key); const e=inExpr(inner,sg,'v',cx,T); enCours.delete(key); return { e, t:T }; };

  const top=mkScope(def,null,null,'',0,[]), cx0={ k:'k', id:0 }; let nSink=0;
  const pose=(col,amp)=>{ led.push('{const a='+amp+'; if(a>.0005){ const o=3*ID[k], r='+col[0]+', g='+col[1]+', b='+col[2]+'; if(r>0) buf[o]+=r*a; if(g>0) buf[o+1]+=g*a; if(b>0) buf[o+2]+=b*a; }}'); nSink++; };
  const tapInfo=[];
  if(opts.taps){ opts.taps.forEach((tp,i)=>{ let sc=top; for(const g of tp.path||[]){ const kd=nodeOf(sc,g)&&genre(nodeOf(sc,g)); sc=kd&&kd.g?subScope(sc,g):null; if(!sc) break; } tapInfo[i]=null; if(!sc||!nodeOf(sc,tp.node)||!genre(nodeOf(sc,tp.node))) return;
      const L=outLed(sc,tp.node,tp.out); if(opts.trame&&L){ tapInfo[i]={ led:true, saute:true }; return; } const r=outExpr(sc,tp.node,tp.out,cx0), c=conv(r.e,r.t,'c'); tapInfo[i]={ led:L, t:r.t };
      led.push('{const o=3*ID[k]+'+(i*(opts.pas|0))+'; buf[o]='+c[0]+'; buf[o+1]='+c[1]+'; buf[o+2]='+c[2]+';}'); nSink++; }); }
  else if(opts.tap){ let sc=top; for(const g of opts.tap.path||[]){ const kd=nodeOf(sc,g)&&genre(nodeOf(sc,g)); sc=kd&&kd.g?subScope(sc,g):null; if(!sc) break; }
    if(sc&&nodeOf(sc,opts.tap.node)){ const r=outExpr(sc,opts.tap.node,opts.tap.out,cx0); pose(conv(r.e,r.t,'c'),'w'); } }
  else for(const id in top.g.nodes){ const nd=top.g.nodes[id]; if(!nd||nd.t!=='sortie') continue; const col=inExpr(top,id,'couleur',cx0), nv=inExpr(top,id,'niveau',cx0), fe=inExpr(top,id,'entree',cx0), ff=inExpr(top,id,'fin',cx0), a='a'+(++uid);
    frame.push('const '+a+'='+(nd.o&&nd.o.poids==='non'?'1':'w')+'*(sp>0?('+fe+'>0?H.ss((tw-t0)/'+fe+'):1)*('+ff+'>0?H.ss((t0+sp-tw)/'+ff+'):1):1);'); pose(col,a+'*'+nv); }
  /* contrôles de structure : nœuds inconnus, sorties mal placées (même non branchés, pour que l'erreur se voie) */
  const tour=(sc)=>{ for(const id in sc.g.nodes){ const nd=sc.g.nodes[id], kd=genre(nd); if(!kd){ err(sc,id,nd&&typeof nd.t==='string'?'brique inconnue « '+nd.t+' »':'nœud mal écrit'); continue; }
      if(nd.t==='sortie'&&sc.parent) err(sc,id,'la Sortie se place au premier niveau de l\'animation ; dans un combo, utiliser « Sortie du combo »'); if(nd.t==='sortieG'&&!sc.parent) err(sc,id,'« Sortie du combo » ne sert que dans un combo');
      if(nd.v&&typeof nd.v==='object') for(const q in nd.v) if(!inDef(sc,id,q)) err(sc,id,'entrée inconnue « '+q+' »');
      if(kd.g&&!kd.lib){ const s2=subScope(sc,id); if(s2) tour(s2); } }
    for(const key in sc.inl){ const l=sc.inl[key]; if(!inDef(sc,l[2],l[3])) err(sc,l[2],'un lien arrive sur une entrée inconnue « '+l[3]+' »'); if(!G.sorties(nodeOf(sc,l[0]),briques).some(o=>o&&o.id===l[1])) err(sc,l[0],'un lien part d\'une sortie inconnue « '+l[1]+' »'); } };
  tour(top);
  if(!opts.tap&&!opts.taps&&!nSink) err(top,'','il manque la brique « Sortie » : sans elle, rien n\'arrive aux LEDs');
  const src='"use strict"; if(!(w>0)) return; const n=S.n, ID=S.ID, s_X=S.X, s_Y=S.Y, s_R=S.R, s_A=S.A, s_H=S.H, s_LA=S.LA, s_BR=S.BR, s_BU=S.BU, s_BA=S.BA, s_BO=S.BO, s_BI=S.BI, s_MB=S.MB, s_BN=S.BN, s_UX=S.UX, s_UY=S.UY;\n'+frame.join('\n')+'\nfor(let k=0;k<n;k++){\n'+led.join('\n')+'\n}';
  let fn=null; if(!errs.length){ try{ fn=new Function('t','tw','t0','sp','w','f','M','S','C','H','buf',src); }catch(e){ err(top,'','erreur interne du moteur de graphes : '+e.message); } }
  return { ok:!errs.length&&!!fn, errs, fn, C, spd, src, taps:tapInfo, ins:Array.isArray(def.ins)?def.ins:[], vide:!opts.tap&&!opts.taps&&nSink>0&&![...Object.keys(top.g.nodes)].some(id=>top.g.nodes[id]&&top.g.nodes[id].t==='sortie'&&top.inl[id+'.couleur']) };
};

/* ---------- Contrôle complet d'une animation : écriture, compilation, puis essai à blanc sur la petite structure d'essai ---------- */
const ID_OK=/^[A-Za-z][A-Za-z0-9_]{0,23}$/, RESERVE=['n','span','t0','fond','slow','son','src','eff','grad','k','lean','mods','layer'];
G.RESERVE=RESERVE; G.ID_OK=ID_OK;
G.nomOk=function(nom){ if(typeof nom!=='string'||!nom.trim()) return 'le nom est vide'; if(nom!==nom.trim()) return 'le nom commence ou finit par un espace'; if(nom.length>18) return 'le nom dépasse 18 caractères'; if(/[#|+@"<>:*\/\\\n]/.test(nom)) return 'le nom contient un signe interdit (# | + @ " < > : * / \\)';
  if(nom==='grp'||has(G.NODES,nom)||has(G.LIB,nom)) return 'ce nom est déjà celui d\'une brique de l\'outil'; return ''; };
function insOk(L,E,quoi,avecType){ if(L===undefined) return; if(!Array.isArray(L)){ E.push(quoi+' : une liste est attendue'); return; } if(L.length>24) E.push(quoi+' : 24 au plus'); const vus=new Set();
  L.forEach((p,i)=>{ if(!p||typeof p!=='object'){ E.push(quoi+' n° '+(i+1)+' mal écrit'); return; } if(!ID_OK.test(p.id||'')){ E.push(quoi+' n° '+(i+1)+' : identifiant « '+p.id+' » refusé (lettres, chiffres, _ ; commence par une lettre)'); return; }
    if(vus.has(p.id)) E.push(quoi+' « '+p.id+' » en double'); vus.add(p.id); if(!avecType&&RESERVE.includes(p.id)) E.push(quoi+' « '+p.id+' » : ce mot est réservé au moteur, en choisir un autre');
    if(avecType&&p.t!==undefined&&p.t!=='n'&&p.t!=='c') E.push(quoi+' « '+p.id+' » : type « '+p.t+' » inconnu (n = nombre, c = couleur)');
    if(p.t!=='c'&&avecType!=='outs'){ for(const q of ['def','min','max','pas']) if(p[q]!==undefined&&(typeof p[q]!=='number'||!isFinite(p[q]))) E.push(quoi+' « '+p.id+' » : « '+q+' » doit être un nombre');
      if(typeof p.min==='number'&&typeof p.max==='number'&&p.min>=p.max) E.push(quoi+' « '+p.id+' » : min doit être plus petit que max'); if(!avecType&&(typeof p.def!=='number'||typeof p.min!=='number'||typeof p.max!=='number')) E.push(quoi+' « '+p.id+' » : def, min et max sont obligatoires'); } }); }
function nodesOk(g,E,ou,briques,prof){ if(!g.nodes||typeof g.nodes!=='object'||Array.isArray(g.nodes)){ E.push(ou+'« nodes » doit être un objet { id : nœud }'); return; } const ids=Object.keys(g.nodes); if(ids.length>300) E.push(ou+'trop de nœuds (300 au plus)');
  for(const id of ids){ const nd=g.nodes[id]; if(!ID_OK.test(id)) E.push(ou+'identifiant de nœud « '+id+' » refusé'); if(!nd||typeof nd!=='object') continue;
    if(nd.t==='grp'&&nd.g&&typeof nd.g==='object'&&prof<8){ insOk(nd.g.ins,E,ou+id+' : entrée du combo','ins'); insOk(nd.g.outs,E,ou+id+' : sortie du combo','outs'); nodesOk(nd.g,E,ou+id+' / ',briques,prof+1); } }
  if(g.links!==undefined&&!Array.isArray(g.links)) E.push(ou+'« links » doit être une liste'); }
G.check=function(def,ctx){ ctx=ctx||{}; const E=[], W=[];
  if(!def||typeof def!=='object'||Array.isArray(def)) return { ok:false, errs:['une animation est un objet { d, span, ins, nodes, links }'], warns:[], det:[] };
  if(typeof def.d!=='string'||!def.d.trim()) E.push('il manque la description « d » (une phrase qui dit ce que fait l\'animation)'); else if(def.d.length>240) E.push('la description « d » est trop longue (240 caractères au plus)');
  if(def.span!==undefined&&(typeof def.span!=='number'||!(def.span>=.1&&def.span<=600))) E.push('« span » (durée en secondes) doit être un nombre entre 0,1 et 600');
  if(def.tail!==undefined&&(typeof def.tail!=='number'||!(def.tail>=0&&def.tail<=20))) E.push('« tail » (traîne en secondes) doit être un nombre entre 0 et 20');
  for(const [k,L,nom] of [['cat',G.THEMES,'thème'],['forme',G.FORMES,'forme']]){ const v=def[k]; if(v===undefined) continue; if(!Array.isArray(v)) E.push('« '+k+' » doit être une liste'); else for(const q of v) if(!L.includes(q)) E.push(nom+' inconnu « '+q+' » ('+L.join(', ')+')'); }
  if(!Array.isArray(def.cat)||!def.cat.length||!Array.isArray(def.forme)||!def.forme.length) W.push('animation non classée : elle sera rangée dans « ? » (donner un thème dans « cat » et une forme dans « forme »)');
  const n0=E.length; insOk(def.ins,E,'paramètre exposé',false); nodesOk(def,E,'',ctx.briques||{},0);
  if(E.length>n0) return { ok:false, errs:E, warns:W, det:[] };   /* structure illisible : inutile d'aller plus loin ; sinon on continue, pour donner toutes les erreurs d'un coup */
  const c=G.compile(def,ctx); for(const e of c.errs) E.push((e.p||e.n?'nœud '+e.p+e.n+' : ':'')+e.m);
  { const N={}; for(const m of G.filsMal(def,ctx.briques||{})){ const k=m.a+' > '+m.b; N[k]=(N[k]||0)+1; } for(const k in N){ const q=k.split(' > '); W.push(N[k]+(N[k]>1?' fils relient':' fil relie')+' une sortie « '+(G.TYPES[q[0]]||{ nom:q[0] }).nom+' » à une entrée « '+(G.TYPES[q[1]]||{ nom:q[1] }).nom+' » : ces deux types ne vont pas ensemble (passer par une brique de calcul ou de couleur)'); } }
  if(c.ok){ if(c.vide) W.push('rien n\'est branché sur la couleur de la Sortie : l\'animation reste noire');
    try{ const S=G.formeTest(), H=G.outils(G.hoteEssai), buf=new Float32Array(3*S.n), M=c.ins.map(p=>p.def), sp=def.span||4; let lum=0; for(const t of [0,.37,sp*.31,sp*.5,sp*.77,sp-.01]){ buf.fill(0); c.fn(t,t,0,sp,1,{},M,S,c.C,H,buf); for(let i=0;i<buf.length;i++){ if(!isFinite(buf[i])){ E.push('le calcul donne une valeur impossible (division, racine ou puissance d\'un nombre hors limites ?)'); i=buf.length; } else lum+=buf[i]; } if(E.length) break; }
      if(!E.length&&!c.vide&&!(lum>0)) W.push('l\'animation est restée noire pendant l\'essai'); }catch(e){ E.push('l\'essai à blanc a échoué : '+e.message); } }
  return { ok:!E.length, errs:E, warns:W, det:c.errs };
};

/* Valeurs des paramètres exposés pour une image : la courbe de la timeline si elle existe (courbe(i,p) rend un nombre ou undefined), sinon le réglage posé (p[id]), sinon la valeur par défaut. */
G.valeurs=function(prog,p,courbe){ const M=new Array(prog.ins.length); for(let i=0;i<M.length;i++){ const d=prog.ins[i]; let v=courbe?courbe(i,d):undefined; if(typeof v!=='number'||!isFinite(v)){ v=p&&typeof p[d.id]==='number'&&isFinite(p[d.id])?p[d.id]:d.def; } M[i]=v<d.min?d.min:v>d.max?d.max:v; } return M; };

/* ---------- La documentation des briques, écrite à partir du registre (pour l'IA et pour l'aide) ---------- */
G.doc=function(briques){ const L=[], ty=(t,i)=>i?G.typeDe(i):(t==='c'?'couleur':'nombre');
  L.push('', '### Types de données', '', 'Chaque entrée et chaque sortie a un type : '+Object.keys(G.TYPES).map(k=>'`'+k+'` ('+G.TYPES[k].nom+')').join(', ')+'.', 'Un lien ne relie que deux prises du même type. `nombre` est le type passe-partout des nombres : il se branche sur tout sauf une couleur.', 'Pour passer d\'un type précis à un autre (un `temps` dans un `angle`, un `entier` dans un `signal`…), passer par une brique de calcul (`math`, `fonction`, `remap`…), qui sort un `nombre`. Une couleur ne devient un nombre que par `lum` ; un nombre ne devient une couleur que par `tsv`, `degrade`, `rvb` ou `gain`.', 'Un lien qui ne respecte pas cette règle est signalé en remarque par le contrôle.');
  for(const cat in G.CATS){ L.push('', '### '+G.CATS[cat][0], '');
    for(const k in G.NODES){ const d=G.NODES[k]; if(d.cat!==cat) continue; L.push('- **`'+k+'`** ('+d.nom+') : '+d.d);
      for(const q of d.opts||[]) L.push('  - réglage `o.'+q.id+'` ('+q.nom+')'+(q.type==='choix'?' : '+q.choix.map(c=>'`'+c[0]+'` '+c[1]).join(', '):q.type==='son'?' : '+G.SONS.map(c=>'`'+c[0]+'`').join(', ')+', ou `sn:<son reconnu du mix>`':q.type==='coups'?' : '+G.COUPS.map(c=>'`'+c[0]+'`').join(', ')+', ou `sn:<son reconnu du mix>`':q.type==='grad'?' : '+Object.keys(G.GRADS).map(c=>'`'+c+'`').join(', ')+', ou `"#rrggbb>#rrggbb>…"`':q.type==='liste'?' : le nom d\'une liste géométrique (`Anneaux`, `TRIs`, `Rayons`, `BARRES`…)':q.type==='fx'?' : le nom d\'un effet existant':q.type==='hex'?' : `#rrggbb`':q.type==='sel'?' : les numéros des barres choisies, dans l\'ordre voulu (`"12,45,7"`) ; vide = toutes les barres':q.type==='pts'?' : les points du chemin, `"x,y x,y …"` (x de -1 à gauche à 1 à droite, y de -1 en bas à 1 en haut)':'')+' ; par défaut `'+(q.def===''?'(vide)':q.def)+'`');
      if(d.ins.length) L.push('  - entrées : '+d.ins.map(i=>'`'+i.id+'` '+i.nom+' ('+ty(i.t,i)+', '+(typeof i.def==='number'?i.def:i.t==='c'?i.def:'temps de l\'animation')+')').join(' ; '));
      if(d.outs.length) L.push('  - sorties : '+d.outs.map(i=>'`'+i.id+'` '+i.nom+' ('+ty(i.t,i)+')').join(' ; ')); } }
  L.push('', '### Combos de l\'outil (des briques faites de briques ; on peut y entrer)', '');
  const combo=(k,b)=>{ L.push('- **`'+k+'`** : '+(b.d||'')); const g=b.g||{}; if((g.ins||[]).length) L.push('  - entrées : '+g.ins.map(i=>'`'+i.id+'` '+(i.nom||i.id)+' ('+ty(i.t)+(typeof i.def==='number'?', '+i.def:'')+')').join(' ; ')); if((g.outs||[]).length) L.push('  - sorties : '+g.outs.map(i=>'`'+i.id+'` '+(i.nom||i.id)+' ('+ty(i.t)+')').join(' ; ')); };
  for(const k in G.LIB) combo(k,G.LIB[k]);
  if(briques&&Object.keys(briques).length){ L.push('', '### Briques enregistrées dans ce mix', ''); for(const k in briques) combo(k,briques[k]); }
  return L.join('\n').trim(); };

/* ---------- rangement automatique ----------
   Place les nœuds en colonnes, des sources (à gauche) vers la Sortie (à droite), chaque nœud juste avant celui qu'il alimente.
   Sert aux modèles, au bouton « Ranger » de la vue, et aux graphes écrits sans positions (une IA n'a pas à les donner). */
G.haut=function(nd,briques){ const k=G.genre(nd,briques); return 37+21*(G.entrees(nd,briques).length+G.sorties(nd,briques).length+(k&&k.a?(k.a.opts||[]).length:0))+(G.hautPlus?G.hautPlus(nd):0); };   /* hautPlus : la place du visualiseur d'un nœud, quand l'onglet GRAPH en montre un (vue.js) */
G.range=function(g,briques,dedans){ if(!g||!g.nodes||typeof g.nodes!=='object') return g; const ids=Object.keys(g.nodes).filter(id=>g.nodes[id]&&typeof g.nodes[id]==='object'), suiv={}, niv={}; for(const id of ids) suiv[id]=[];
  for(const l of Array.isArray(g.links)?g.links:[]) if(Array.isArray(l)&&has(suiv,l[0])&&has(suiv,l[2])) suiv[l[0]].push(l[2]);
  const prof=(id,pile)=>{ if(has(niv,id)) return niv[id]; if(pile.has(id)) return 0; pile.add(id); let m=0; for(const s of suiv[id]) m=Math.max(m,1+prof(s,pile)); pile.delete(id); return niv[id]=m; };
  let mx=0; for(const id of ids) mx=Math.max(mx,prof(id,new Set()));
  const cols=[]; for(const id of ids){ const t=g.nodes[id].t, c=!suiv[id].length&&t!=='sortie'&&t!=='sortieG'&&mx>0?0:mx-niv[id]; (cols[c]=cols[c]||[]).push(id); }   /* un nœud pas encore branché reste à gauche */
  const cy={}; for(let c=cols.length-1;c>=0;c--){ const L=cols[c]; if(!L) continue; const vise=id=>{ const S=suiv[id].filter(s=>has(cy,s)); return S.length?S.reduce((a,s)=>a+cy[s],0)/S.length:null; };
    const W=L.map((id,i)=>({ id, v:vise(id), i })).sort((a,b)=>(a.v===null?1e9+a.i:a.v)-(b.v===null?1e9+b.i:b.v)); let bas=40;
    for(const w of W){ const nd=g.nodes[w.id], h=G.haut(nd,briques), y=Math.max(bas,w.v===null?bas:Math.round(w.v-h/2)); nd.x=40+c*235; nd.y=y; cy[w.id]=y+h/2; bas=y+h+22; } }
  if(dedans!==false) for(const id of ids){ const nd=g.nodes[id]; if(nd.t==='grp'&&nd.g) G.range(nd.g,briques); }
  return g; };
G.sansPlace=g=>!!g&&!!g.nodes&&typeof g.nodes==='object'&&Object.values(g.nodes).some(n=>n&&typeof n==='object'&&(typeof n.x!=='number'||typeof n.y!=='number'));
for(const k in G.LIB) G.range(G.LIB[k].g); for(const k in G.MODELES) G.range(G.MODELES[k]);
})(typeof window!=='undefined'?(window.GRAPH=window.GRAPH||{}):(globalThis.GRAPH=globalThis.GRAPH||{}));
