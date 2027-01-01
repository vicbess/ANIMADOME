/* ANIMADÔME, animations nodales : LA FORME (module 1 sur 5 : forme, briques, moteur, page, vue).
   La structure lumineuse est décrite comme une DONNÉE : des LEDs (position, hauteur), rangées en barres, et des listes de formes (chaque forme = des barres).
   Rien ici ne suppose un dôme : pour une autre structure (mur, tunnel, sphère…), il suffit de fournir la même description.
   Hiérarchie : LED → barre (n LEDs) → forme (des barres : anneau, triangle, rayon…) → structure entière.

   Description attendue par GRAPH.forme(d) :
     d.n      nombre de LEDs
     d.X d.Y  position de chaque LED, ramenée entre -1 et 1 (X vers la droite, Y vers le BAS comme à l'écran)
     d.H      hauteur de chaque LED de 0 à 1 (facultatif : calculée comme sur une coupole)
     d.BAR    numéro de la barre de chaque LED
     d.U      place de la LED le long de sa barre, de 0 à 1 (facultatif)
     d.ID     case de chaque LED dans le tampon de couleurs (facultatif : son rang)
     d.lists  { nom de liste : [ forme, forme… ] }, une forme = [numéros de barres] ou { bars:[…] }
   Ce fichier tourne aussi dans Node (tools/mcp-animadome.js). */
(function(G){
'use strict';
const TAU=6.283185307179586;
const h32=n=>{ n=Math.imul(n^(n>>>16),0x85ebca6b); n=Math.imul(n^(n>>>13),0xc2b2ae35); return ((n^(n>>>16))>>>0)/4294967296; };
G.h32=h32;

G.forme=function(d){
  const n=d.n|0, X=Float32Array.from(d.X), Y=Float32Array.from(d.Y), R=new Float32Array(n), A=new Float32Array(n), H=new Float32Array(n), LA=new Float32Array(n), ID=new Int32Array(n),
    BI=new Int32Array(n), BR=new Float32Array(n), BU=new Float32Array(n), BA=new Float32Array(n), BO=new Float32Array(n), MB=new Int32Array(n), BN=new Int32Array(n), UX=new Float32Array(n), UY=new Float32Array(n), parBarre=new Map();
  for(let k=0;k<n;k++){ const r=Math.hypot(X[k],Y[k]); R[k]=r; let a=Math.atan2(-Y[k],X[k])/TAU; if(a<0) a+=1; A[k]=a; H[k]=d.H?d.H[k]:Math.sqrt(Math.max(0,1-Math.min(1,r)*Math.min(1,r)));
    LA[k]=h32(k*2654435761|0); ID[k]=d.ID?d.ID[k]:k; const b=d.BAR?d.BAR[k]|0:0; BI[k]=b; if(!parBarre.has(b)) parBarre.set(b,[]); parBarre.get(b).push(k); }
  const nums=[...parBarre.keys()].sort((a,b)=>a-b), NB=(nums.length?nums[nums.length-1]:0)+1;
  nums.forEach((b,i)=>{ const L=parBarre.get(b), m=L[L.length>>1], k0=L[0], k1=L[L.length-1]; let o=Math.atan2(-(Y[k1]-Y[k0]),X[k1]-X[k0])/TAU; o=((o%.5)+.5)%.5;
    L.forEach((k,j)=>{ BR[k]=nums.length>1?i/(nums.length-1):0; BU[k]=d.U?d.U[k]:(j+.5)/L.length; BA[k]=h32(b*40503+17|0); BO[k]=o; MB[k]=m; BN[k]=i; }); });
  /* UX, UY : la place de la LED dans l'emprise de la structure, de 0 à 1 (de gauche à droite, de haut en bas) ; BN : la place de sa barre parmi les barres (0, 1, 2…) */
  { let x0=1e9, x1=-1e9, y0=1e9, y1=-1e9; for(let k=0;k<n;k++){ if(X[k]<x0) x0=X[k]; if(X[k]>x1) x1=X[k]; if(Y[k]<y0) y0=Y[k]; if(Y[k]>y1) y1=Y[k]; }
    for(let k=0;k<n;k++){ UX[k]=x1>x0?(X[k]-x0)/(x1-x0):.5; UY[k]=y1>y0?(Y[k]-y0)/(y1-y0):.5; } }
  const cache=new Map(), vide={ n:0, NB, mat:new Uint8Array(0), fi:new Int32Array(NB).fill(-1), any:new Uint8Array(NB), rg:new Float32Array(0), rd:new Float32Array(0), cx:new Float32Array(0), cy:new Float32Array(0), led:new Int32Array(0) };
  /* une liste de formes, préparée une fois : mat = la barre b est-elle dans la forme e ; fi = première forme qui contient la barre ; rg = rang de la forme (0 à 1) ; rd = hasard par forme ;
     cx, cy = centre de la forme ; led = la LED de la forme la plus proche de son centre (elle sert de valeur commune à « Par forme ») */
  const liste=nom=>{ if(cache.has(nom)) return cache.get(nom); const src=d.lists&&Object.prototype.hasOwnProperty.call(d.lists,nom)?d.lists[nom]:null; if(!Array.isArray(src)||!src.length){ cache.set(nom,vide); return vide; }
    const m=src.length, L={ n:m, NB, mat:new Uint8Array(m*NB), fi:new Int32Array(NB).fill(-1), any:new Uint8Array(NB), rg:new Float32Array(m), rd:new Float32Array(m), cx:new Float32Array(m), cy:new Float32Array(m), led:new Int32Array(m) };
    src.forEach((el,e)=>{ const bs=Array.isArray(el)?el:(el&&el.bars)||[]; let sx=0, sy=0, c=0; const leds=[];
      for(const b0 of bs){ const b=b0|0; if(b<0||b>=NB||!parBarre.has(b)) continue; L.mat[e*NB+b]=1; L.any[b]=1; if(L.fi[b]<0) L.fi[b]=e; for(const k of parBarre.get(b)){ sx+=X[k]; sy+=Y[k]; c++; leds.push(k); } }
      L.rg[e]=m>1?e/(m-1):0; L.rd[e]=h32(e*7919+101|0); L.cx[e]=c?sx/c:0; L.cy[e]=c?sy/c:0; let best=0, bd=1e9; for(const k of leds){ const q=(X[k]-L.cx[e])**2+(Y[k]-L.cy[e])**2; if(q<bd){ bd=q; best=k; } } L.led[e]=best; });
    cache.set(nom,L); return L; };
  return { n, NB, X, Y, R, A, H, LA, ID, BI, BR, BU, BA, BO, MB, BN, UX, UY, liste, listes:Object.keys(d.lists||{}), barres:nums.length };
};

/* Petite structure d'essai (6 barres en étoile, 5 LEDs chacune) : elle sert à vérifier un graphe sans la page, donc sans le dôme. */
G.formeTest=function(){ const X=[], Y=[], BAR=[]; for(let b=0;b<6;b++) for(let j=0;j<5;j++){ const a=b/6*TAU, r=.15+.8*(j+.5)/5; X.push(r*Math.cos(a)); Y.push(r*Math.sin(a)); BAR.push(b); }
  return G.forme({ n:30, X, Y, BAR, lists:{ Anneaux:[[0,1,2],[3,4,5]], TRIs:[[0,1],[2,3],[4,5]], BARRES:[[0],[1],[2],[3],[4],[5]] } }); };
})(typeof window!=='undefined'?(window.GRAPH=window.GRAPH||{}):(globalThis.GRAPH=globalThis.GRAPH||{}));
