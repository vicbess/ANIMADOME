/* ANIMADÔME, animations nodales : LA PAGE (module 4 sur 5 : forme, briques, moteur, page, vue).
   Ce module relie le moteur de graphes à Animadôme. Tout ce qui dépend de la page est ici, et seulement ici :
     1. la forme : le dôme décrit comme une donnée (LEDs, barres, listes géométriques) pour GRAPH.forme ;
     2. l'hôte : le son (stems, sons reconnus, bandes du mix), les coups (kicks, frappes, temps, attaques d'un stem) et les effets existants ;
     3. le rangement : mixes/<mix>/graphs.json, relu toutes les 12 s avec le descriptif (une IA peut l'écrire) ;
     4. l'inscription : chaque animation devient un effet d'Animadôme (journal, ⏻, banque d'events, étirement, HSL, position, lien à un son : rien à refaire) ;
     5. la timeline : chaque paramètre exposé a sa courbe, rangée dans curves.json sous « clé de l'effet # paramètre », en parts de sa plage (0 = min, 1 = max) ;
     6. l'accès pour une IA ou un script : GRAPH.liste / lis / ecris / supprime / verifie / pose (le même langage que l'onglet GRAPH).
   Les variables de la page (FX, LED, CURVES, EV…) ne sont lues qu'au moment où une fonction est appelée : ce fichier se charge avant le script principal. */
(function(G){
'use strict';
const has=(o,k)=>!!o&&Object.prototype.hasOwnProperty.call(o,k), ID_OK=/^[A-Za-z][A-Za-z0-9_]{0,23}$/;
G.etat={ v:1, graphs:{}, briques:{} }; G.lib={}; G.prog={}; G.errs={}; G.txt=null; G.pile=0; G.rev=0; G.errFichier='';
const sale=new Set(); let attente=false, tSauve=0, vol=false;   /* vol : un enregistrement est parti et n'est pas encore confirmé */
const norme=o=>({ v:1, graphs:o&&o.graphs&&typeof o.graphs==='object'&&!Array.isArray(o.graphs)?o.graphs:{}, briques:o&&o.briques&&typeof o.briques==='object'&&!Array.isArray(o.briques)?o.briques:{} });

/* ---------- 1. La forme : le dôme comme donnée ---------- */
let _S=null;
/* Le bord est mesuré ici (la LED la plus loin du centre vaut exactement r = 1) et non lu dans rimR() de la page, qui garde parfois une valeur prise avant la fin du chargement (0,797 au lieu de 0,803) :
   la bibliothèque convertie (graph/biblio.js) compte sur « distance d'origine = r × 0,803 ». */
G.S=function(){ const L=(typeof GEO!=='undefined'&&GEO&&GEO.lists)||null, n=LED.length, a=LED[0], sg=n?LED[n-1].r+LED[n>>1].r:0; if(_S&&_S.n===n&&_S.a===a&&_S.sg===sg&&_S.l===L) return _S.s;
  let rm=0; for(let k=0;k<n;k++) if(LED[k].r>rm) rm=LED[k].r; rm=rm||1;
  const X=new Float32Array(n), Y=new Float32Array(n), ID=new Int32Array(n), BAR=new Int32Array(n), U=new Float32Array(n), Hh=new Float32Array(n); for(let k=0;k<n;k++){ const l=LED[k], r=l.r/rm; X[k]=r*Math.cos(l.theta); Y[k]=r*Math.sin(l.theta); ID[k]=l.id; BAR[k]=l.bar.id; U[k]=l.u; Hh[k]=l.h; }
  const lists={}; if(L) for(const k in L) lists[k]=L[k].map(e=>e.bars||[]);
  _S={ n, a, sg, l:L, s:G.forme({ n, X, Y, H:Hh, BAR, U, ID, lists }) }; return _S.s; };

/* ---------- 2. L'hôte : son, coups, effets existants ---------- */
const filtres=new Map();
function coups(k){ let a=null, s=null; if(k==='kick'){ a=BT.kick; s=BT.kickS; } else if(k==='hit'){ a=BT.hit; s=BT.hitS; } else if(k==='beat') a=window.STEMS&&STEMS.beats; else if(k==='mesure') a=window.STEMS&&STEMS.downbeats;
  else if(k.startsWith('stem:')){ const o=svNiv(k.slice(5)); a=o.t; s=o.s; } else if(k.startsWith('sn:')){ const o=svNiv(k); a=o.t; s=o.s; } return { a:Array.isArray(a)?a:[], s:Array.isArray(s)?s:null }; }
const hote={
  /* niveau d'une source à l'instant t : « stem:batterie… » et « sn:son reconnu » sont ramenés sur leur propre niveau (0 = creux, 1 = pic) ; les autres sont les bandes du mix entier */
  son(k,t){ if(k.startsWith('stem:')) return svLv(k.slice(5),t); if(k.startsWith('sn:')) return svLv(k,t); const a=E[k]; if(!a) return 0; const x=Math.min(Math.max(0,NF-1.001),Math.max(0,(t-AVL)*10)), i=Math.floor(x), b=a[i+1]===undefined?a[i]:a[i+1]; return a[i]+(b-a[i])*(x-i); },
  /* coups d'une source : [impulsion, compteur, temps depuis le dernier, force du dernier, avancement vers le suivant] ; minS écarte les coups trop faibles (force 1 à 9) */
  ryt(k,t,tau,minS){ minS=minS>1?Math.round(minS):1; const key=k+'|'+minS; let F=filtres.get(key); if(!F){ const c=coups(k); F=minS>1&&c.s?{ a:c.a.filter((_,i)=>c.s[i]>=minS), s:c.s.filter(v=>v>=minS) }:c; filtres.set(key,F); }
    const tt=t-AVL, i=lastIdx(F.a,tt); if(i<0) return [0,0,99,0,0]; const age=tt-F.a[i], nx=F.a[i+1]; return [Math.exp(-age/(tau>1e-3?tau:1e-3)), i+1, age, F.s?Math.min(1,F.s[i]/8):1, nx>F.a[i]?Math.min(1,age/(nx-F.a[i])):0]; },
  /* les coups récents d'une source (moins de win secondes) : [âge, force, instant] à la suite, du plus récent au plus ancien ; sert à la brique « Échos des coups » */
  rec(k,t,win,minS){ let c=filtres.get(k+'|*'); if(!c){ c=coups(k); filtres.set(k+'|*',c); } const o=hote._rec||(hote._rec=[]); o.length=0; const tt=t-AVL; for(let i=lastIdx(c.a,tt); i>=0&&c.a[i]>tt-win; i--){ const s=c.s?c.s[i]:9; if(s>=minS) o.push(tt-c.a[i],s,c.a[i]); } return o; },
  /* un effet existant rendu à part (dans son propre tampon), pour servir de brique */
  fx(c,t,t0,sp,f,r1,r2,r3,r4){ const n=buf.length;   /* r1 à r4 : les réglages libres d'une brique Prompt, lus par son code dans p.pr1 à p.pr4 */ let b=c._b; if(!b||b.length!==n) b=c._b=new Float32Array(n); else b.fill(0); if(G.pile>5) return b;
    const nm=LIBALIAS[c.fx]||c.fx; let p=null; if(has(BANK,nm)) p={ n:'Bank', eff:nm, grad:'Blanc', speed:1, level:1 }; else { const d=libDef(nm); if(d&&d.fx) p=Object.assign({},d.fx); else if(typeof FX[nm]==='function') p={ n:nm }; }
    if(!p||typeof FX[p.n]!=='function') return b; if(c.reglages) Object.assign(p,c.reglages,{ n:p.n }); if(r1!==undefined){ p.pr1=r1; p.pr2=r2; p.pr3=r3; p.pr4=r4; } if(sp>0){ p.span=sp; p.t0=t0; } else if(p.t0===undefined) p.t0=t0;
    const mb=buf, a=FXA, g0=GAIN, g1=GNOIR; buf=b; FXA=null; G.pile++; try{ FX[p.n](t,1,p,f); }catch(e){} finally{ buf=mb; FXA=a; GAIN=g0; GNOIR=g1; G.pile--; } return b; },
};
G.hote=hote; let _H=null; const outils=()=>_H||(_H=G.outils(hote));
/* les sources que CE mix contient, pour les menus de l'onglet GRAPH : les 4 stems habituels y sont toujours (un graphe reste lisible d'un mix à l'autre), marqués quand le mix ne les a pas */
G.sources=function(){ const S=window.STEMS||{}, N=window.SONS, st=['drums','bass','vocals','other'], sn=[], la=k=>!!(S[k]&&S[k].v), nom=k=>(typeof SON_NOM!=='undefined'&&SON_NOM[k])||k;
  for(const k in S) if(la(k)&&!st.includes(k)&&!['gut','gutty','high'].includes(k)) st.push(k); if(N&&N.niv) for(const k in N.niv) sn.push(k); const abs=k=>la(k)?'':' : absent de ce mix';
  return { stems:st.some(la), sons:st.map(k=>['stem:'+k,nom(k)+' (stem)'+abs(k)]).concat(sn.map(k=>['sn:'+k,k+' (son reconnu)']),G.SONS.filter(c=>!c[0].startsWith('stem:'))),
    coups:G.COUPS.filter(c=>!c[0].startsWith('stem:')).concat(st.map(k=>['stem:'+k,'attaques : '+nom(k)+' (stem)'+abs(k)]),sn.map(k=>['sn:'+k,'attaques : '+k+' (son reconnu)'])) }; };
G.effets=function(sauf){ const L=new Set(Object.keys(BANK).concat(Object.keys(TOOL_LIB),Object.keys((window.FXMAP&&FXMAP.eventLib)||{}),Object.keys(G.lib))); L.delete(sauf); return [...L].sort((a,b)=>a.localeCompare(b,'fr')); };
G.listes=()=>(typeof GEO!=='undefined'&&GEO&&GEO.lists?Object.keys(GEO.lists):['Anneaux','TRIs','Rayons','BARRES']);

/* ---------- 3. Le rangement : graphs.json ---------- */
function lit(txt){ return txt&&txt.trim()?JSON.parse(txt.replace(/^\uFEFF/,'')):null; }
G.charge=function(){ if(typeof mixPath!=='function') return Promise.resolve();
  return fetch(mixPath('graphs.json')+'?'+Date.now(),{ cache:'no-store' }).then(r=>r.ok?r.text():'').catch(()=>null).then(txt=>{ if(txt===null||txt===G.txt||attente||vol) return;   /* pendant un enregistrement, le fichier lu peut être celui d'avant : on ne le reprend pas */ G.txt=txt;
    let o=null; try{ o=lit(txt); }catch(e){ G.errFichier='graphs.json est illisible ('+e.message+') : les animations nodales de ce mix ne sont pas chargées.'; return; } G.errFichier=''; G.etat=norme(o); inscrit(); }); };
function envoi(){ if(vol){ clearTimeout(tSauve); tSauve=setTimeout(envoi,150); return; }   /* un enregistrement à la fois : le suivant attend que le précédent soit confirmé */
  attente=false; if(window.CTRL_ID||window.REC_ID) return; vol=true;
  fetch(mixPath('graphs.json')+'?'+Date.now(),{ cache:'no-store' }).then(r=>r.ok?r.text():'').catch(()=>null).then(txt=>{
    if(txt!==null&&txt!==G.txt){ try{ const o=norme(lit(txt)); let neuf=false; for(const sec of ['graphs','briques']) for(const k in o[sec]) if(!sale.has(sec+':'+k)){ G.etat[sec][k]=o[sec][k]; neuf=true; } if(neuf) inscrit(); }catch(e){} }   /* le fichier a changé entre-temps (une IA) : ce qui n'a pas été touché ici est repris du fichier */
    sale.clear(); const body=JSON.stringify(G.etat,null,1); G.txt=body;
    return fetch('/api/save-mixfile?mix='+encodeURIComponent(MIX.slug)+'&name=graphs.json&backup=graphs-session',{ method:'POST', headers:{ 'X-Animadome':'1' }, body }).then(r=>r.text()).then(r=>{ vol=false; if(!/^OK/.test(r)){ G.errSauve=r; saveKo(); } else G.errSauve=''; if(G.surSauve) G.surSauve(); }); }).catch(()=>{ vol=false; G.errSauve='serveur injoignable'; try{ saveKo(); }catch(e){} if(G.surSauve) G.surSauve(); }).finally(()=>{ vol=false; }); }
G.sauve=function(){ attente=true; clearTimeout(tSauve); tSauve=setTimeout(envoi,400); };
G.enAttente=()=>attente;

/* ---------- 4. L'inscription : une animation nodale = un effet d'Animadôme ---------- */
function oublie(nom){ try{ evMesMem.delete(nom); evPoseMem.delete(nom); for(const k of [...evVigMem.keys()]) if(String(k).startsWith(nom+'|')||k===nom) evVigMem.delete(k); if(evLive.c) delete evLive.c[nom]; }catch(e){} }
function retire(nom){ delete G.prog[nom]; delete G.lib[nom]; if(typeof FX[nom]==='function'&&FX[nom].graphe) delete FX[nom]; oublie(nom); }
function nomPris(nom){ return (typeof FX[nom]==='function'&&!FX[nom].graphe)||has(BANK,nom)||has(TOOL_LIB,nom)||!!(window.FXMAP&&FXMAP.eventLib&&has(FXMAP.eventLib,nom))||has(LIBALIAS,nom); }
G.nomLibre=function(nom,sauf){ const e=G.nomOk(nom); if(e) return e; if(nomPris(nom)) return 'ce nom est déjà celui d\'un effet d\'Animadôme'; if(nom!==sauf&&has(G.etat.graphs,nom)) return 'une animation porte déjà ce nom'; return ''; };
function inscrit(){ for(const k in G.etat.briques){ const b=G.etat.briques[k]; if(b&&typeof b==='object') G.synchro(b.g,G.etat.briques,true); }   /* un fichier écrit sans la liste des sorties des combos reste juste */
  const vus={}, ctx={ briques:G.etat.briques }, bs=JSON.stringify(G.etat.briques); G.errs={};
  for(const nom in G.etat.graphs){ const def=G.synchro(G.etat.graphs[nom],G.etat.briques); let e=G.nomOk(nom); if(!e&&nomPris(nom)) e='ce nom est déjà celui d\'un effet d\'Animadôme : en choisir un autre';
    const r=e?{ ok:false, errs:[e] }:G.check(def,ctx); if(!r.ok){ G.errs[nom]=r.errs; retire(nom); continue; }
    const sig=JSON.stringify(def)+bs; if(!G.prog[nom]||G.prog[nom].sig!==sig){ const c=G.compile(def,ctx); c.sig=sig; G.prog[nom]=c; oublie(nom); }
    G.lib[nom]={ cat:Array.isArray(def.cat)?def.cat.slice():[], forme:Array.isArray(def.forme)?def.forme.slice():[], span:def.span||4, tail:typeof def.tail==='number'?def.tail:.3, d:def.d, fx:{ n:nom }, graph:1 };
    if(typeof FX[nom]!=='function'){ const f=(t,w,p,f2)=>G.joue(nom,t,w,p,f2); f.graphe=true; FX[nom]=f; } vus[nom]=1; }
  for(const nom in G.prog) if(!vus[nom]) retire(nom);
  G.rev++; _meta.clear(); try{ if(typeof _cmeta!=='undefined') _cmeta.clear(); const b=document.getElementById('evChips'); if(b) b._k=''; const cs=JSON.stringify(G.lib); if(cs!==G._cat){ G._cat=cs; if(typeof eventBankRefresh==='function'&&document.getElementById('eventList')) eventBankRefresh(); } }catch(e){}   /* EVENT BANK n'est redessinée que si la liste, le rangement ou la description changent */ if(G.surChange) G.surChange(); }
G.inscrit=inscrit;

/* aire sous une courbe entre a et b (les courbes sont des segments droits) : sert à la vitesse animée, dont le temps est la somme */
function moyenne(P,a,b){ if(b-a<1e-4) return curveVal(P,a); let s=0, x0=a, v0=curveVal(P,a); for(const q of P){ if(q[0]<=a) continue; if(q[0]>=b) break; s+=(v0+q[1])*.5*(q[0]-x0); x0=q[0]; v0=q[1]; } s+=(v0+curveVal(P,b))*.5*(b-x0); return s/(b-a); }
/* l'effet lui-même : appelé par le moteur d'Animadôme comme n'importe quel FX. t = temps de l'animation (ralenti si l'event est étiré), FXT = temps réel du mix, FXA = l'effet en cours (pour retrouver ses courbes). */
G.joue=function(nom,t,w,p,f){ const pr=G.prog[nom]; if(!pr||!pr.fn||G.pile>6) return; const a0=FXA, tr=a0?FXT:t, t0=typeof p.t0==='number'?p.t0:(a0&&!a0.ev&&typeof a0.ph==='number'?a0.ph:0), key=a0?curveKeyOf(a0):null;
  const M=G.valeurs(pr,p,key?(i,d)=>{ const P=CURVES[key+'#'+d.id]; if(!P||!P.length) return undefined; return d.min+(pr.spd.includes(i)?moyenne(P,t0,tr):curveVal(P,tr))*(d.max-d.min); }:null);
  G.pile++; try{ pr.fn(tr,t,t0,p.span>0?p.span:0,w,f,M,G.S(),pr.C,outils(),buf); }catch(e){ if(!pr.casse){ pr.casse=1; console.warn('Animation nodale « '+nom+' » : '+e.message); } } finally{ G.pile--; } };
/* aperçu (onglet GRAPH, sur le dôme de la page) : rend un programme déjà compilé à l'instant t d'une boucle de durée sp, avec des valeurs de paramètres données */
/* les visualiseurs de l'onglet GRAPH : le même calcul, mais dans un tampon à part (out) et, pour tracer une courbe, sur une structure réduite à une LED (S) */
G.evalue=function(pr,t,sp,M,tmix,out,S){ if(!pr||!pr.fn) return; const a=FXA; FXA=null; G.pile++; try{ pr.fn(tmix,t,0,sp,1,feat(tmix),M,S||G.S(),pr.C,outils(),out); }catch(e){} finally{ G.pile--; FXA=a; } };
G.apercu=function(pr,t,sp,M,tmix){ if(!pr||!pr.fn) return; const a=FXA; FXA=null; G.pile++; try{ pr.fn(tmix,t,0,sp,1,feat(tmix),M,G.S(),pr.C,outils(),buf); }catch(e){} finally{ G.pile--; FXA=a; } };


/* ---------- 4 bis. Les effets de l'outil réécrits en graphes (graph/biblio.js, champ « rem ») ----------
   Un effet de l'outil dont le graphe rend la même chose (mesuré dans la page) n'a plus de code à lui : GRAPH.installe() met son graphe à sa place, sous le même nom d'effet.
   Les mix déjà faits ne changent pas d'écriture : leurs réglages (level, speed, hue, pal, grad…) sont traduits vers les paramètres du graphe par « rem.de » ;
   une palette ou un dégradé choisis dans le mix donnent une variante du graphe (« rem.var »), écrite une fois. Ses paramètres exposés s'animent comme ceux de toute animation nodale. */
G.outil={}; const banq={};
function variante(o,p){ const V=o.rem.var; if(!V) return o.prog; let k='', rien=true; for(const v of V){ const x=p[v[0]]; if(typeof x==='string'&&x){ k+='|'+x; rien=false; } else k+='|'; } if(rien) return o.prog;
  let c=o.vars.get(k); if(c!==undefined) return c||o.prog; if(o.vars.size>24) o.vars.clear();
  const def=JSON.parse(JSON.stringify(o.def)); for(const v of V){ const x=p[v[0]]; if(typeof x!=='string'||!x) continue; for(const id in def.nodes){ const nd=def.nodes[id]; if(nd&&nd.t===v[1]) (nd.o=nd.o||{})[v[2]]=x; } }
  try{ c=G.compile(def,{ briques:{} }); }catch(e){ c=null; } o.vars.set(k,c&&c.ok?c:null); return c&&c.ok?c:o.prog; }
/* Les effets d'origine qui comptaient la distance au centre de 0 à 1 la rapportaient au bord que la page garde en mémoire (rimR), mesuré une seule fois et parfois plus court de 0,8 % que le bord réel
   (selon le nombre de LEDs par barre au moment de la mesure). Les graphes qui les remplacent (rem.bord) reçoivent donc la structure rapportée à ce bord-là : le rendu reste celui d'avant, dans tous les cas. */
let _Sb=null; function Sbord(){ const S=G.S(), rm=typeof rimR==='function'?rimR():0; if(!(rm>0)) return S; if(!_Sb||_Sb.S!==S){ let vr=0; for(let k=0;k<LED.length;k++) if(LED[k].r>vr) vr=LED[k].r; _Sb={ S, vr, q:1, s:S }; }
  const q=_Sb.vr/rm; if(Math.abs(q-1)<1e-5) return S; if(_Sb.q!==q){ const s=Object.create(S); s.X=S.X.map(x=>x*q); s.Y=S.Y.map(y=>y*q); if(S.R) s.R=S.R.map(r=>r*q); _Sb.q=q; _Sb.s=s; } return _Sb.s; }
G.joueOutil=function(nom,t,w,p,f){ const o=G.outil[nom]; if(!o||G.pile>6) return; const pr=variante(o,p), a0=FXA, tr=a0?FXT:t, t0=!o.rem.abs&&typeof p.t0==='number'?p.t0:0, key=a0?curveKeyOf(a0):null, q=o.rem.de(p,tr)||{};
  const M=G.valeurs(o.prog,q,key?(i,d)=>{ const P=CURVES[key+'#'+d.id]; if(!P||!P.length) return undefined; return d.min+(o.prog.spd.includes(i)?moyenne(P,t0,tr):curveVal(P,tr))*(d.max-d.min); }:null);
  G.pile++; try{ pr.fn(tr,t,t0,o.rem.sp?o.rem.sp(p):(!o.rem.abs&&p.span>0?p.span:0),w,f,M,o.rem.bord?Sbord():G.S(),pr.C,outils(),buf); }catch(e){ if(!o.casse){ o.casse=1; console.warn('Effet « '+nom+' » (graphe de l\'outil) : '+e.message); } } finally{ G.pile--; } };
/* appelé une fois par la page, quand ses effets sont définis. « anc » garde l'effet d'origine s'il existe encore (pour mesurer la correspondance avant de le retirer). */
G.installe=function(){ if(G._inst) return; G._inst=1; const B=G.BIBLIO||{};
  for(const nom in B){ const e=B[nom]; if(!e.rem) continue; let c=null; try{ c=G.compile(JSON.parse(JSON.stringify(e.def)),{ briques:{} }); }catch(x){} if(!c||!c.ok){ console.warn('Effet converti « '+nom+' » : graphe refusé.'); continue; }
    const o=G.outil[nom]={ nom, prog:c, rem:e.rem, def:e.def, vars:new Map(), anc:null };
    if(e.rem.banque) banq[e.rem.banque]=nom; else { o.anc=typeof FX[e.rem.fx]==='function'?FX[e.rem.fx]:null; const f=(t,w,p,f2)=>G.joueOutil(nom,t,w,p,f2); f.outil=nom; f.span=!!e.rem.natif; FX[e.rem.fx]=f; } }
  if(Object.keys(banq).length){ const anc=typeof FX.Bank==='function'?FX.Bank:null, f=(t,w,p,f2)=>{ const nom=banq[has(banq,p.eff)?p.eff:LIBALIAS[p.eff]]; if(nom&&has(G.outil,nom)) G.joueOutil(nom,t,w,p,f2); else if(anc) anc(t,w,p,f2); }; G._bankAnc=anc; f.span=true; FX.Bank=f; } };   /* .span : ces effets géraient eux-mêmes leur durée (evNative, show.template.html) */
/* le graphe qui rend un effet posé : celui du mix (animation nodale) ou celui de l'outil (effet converti) ; rend { nom, pr, outil, fx } ou null */
G.deFx=function(fx){ if(!fx||typeof fx.n!=='string') return null; if(G.prog[fx.n]) return { nom:fx.n, pr:G.prog[fx.n], outil:null, fx };
  const nom=fx.n==='Bank'?banq[has(banq,fx.eff)?fx.eff:LIBALIAS[fx.eff]]:(typeof FX[fx.n]==='function'&&FX[fx.n].outil), o=nom&&has(G.outil,nom)?G.outil[nom]:null; return o?{ nom, pr:o.prog, outil:o, fx }:null; };
G.deEv=function(ev,fx){ if(ev){ for(const f of ev.fx||[]){ const g=G.deFx(f); if(g) return g; } return null; } return G.deFx(fx); };
/* les réglages posés d'un effet, dits avec les noms des paramètres de son graphe */
G.regl=function(g,t){ return !g?null:g.outil?(g.outil.rem.de(g.fx,t)||{}):g.fx; };

/* ---------- 5. La timeline : les paramètres exposés ---------- */
const _meta=new Map();
G.cleParam=k=>{ const i=k.lastIndexOf('#'); return i>0&&ID_OK.test(k.slice(i+1))?[k.slice(0,i),k.slice(i+1)]:null; };
/* à quel graphe appartient un effet du journal ou de la timeline (ev = event, sinon fx de base) */
G.nomDe=function(ev,fx){ if(ev){ const f=(ev.fx||[]).find(q=>G.prog[q.n]); return f?f.n:null; } return fx&&G.prog[fx.n]?fx.n:null; };
/* ce que la timeline doit savoir d'une courbe de paramètre : son nom, sa plage de temps (celle de l'effet), et sa valeur par défaut en part de plage */
G.metaPar=function(k){ const c=G.cleParam(k); if(!c) return null; const m=curveMeta(c[0]); if(!m) return null; const sig=G.rev+'|'+m.range[0]+'|'+m.range[1], hit=_meta.get(k); if(hit&&hit.sig===sig&&hit.b===m) return hit.m;
  let g=null; if(m.ev) g=G.deEv(m.ev,null); else { const P=PH[m.pi]; g=G.deFx(P&&(P.fx.concat(BASEADD.get(P.start)||[])).find(f=>f.n===m.name||(f.n==='Bank'&&f.eff===m.name))); }
  const nom=g&&g.nom, p=G.regl(g,m.range[0]), d=g&&g.pr.ins.find(q=>q.id===c[1]); let r=null;
  if(d){ const v0=p&&typeof p[d.id]==='number'?p[d.id]:d.def; r={ name:m.name+' · '+d.nom, range:m.range, offKey:m.offKey, pi:m.pi, ev:m.ev||null, par:Object.assign({},d,{ u0:Math.min(1,Math.max(0,(v0-d.min)/(d.max-d.min))), graphe:nom }) }; }
  _meta.set(k,{ sig, b:m, m:r }); return r; };
const dit=(d,v)=>{ const pas=d.pas||.01, n=pas>=1?0:pas>=.1?1:pas>=.01?2:3; return (+v.toFixed(n)).toLocaleString('fr-FR'); };
G.dit=dit;
/* valeur d'un paramètre à l'instant t pour un effet donné (clé de courbe de l'effet) */
G.valeurA=function(key,d,t,p){ const P=CURVES[key+'#'+d.id]; if(P&&P.length) return d.min+Math.min(1,Math.max(0,curveVal(P,t)))*(d.max-d.min); return p&&typeof p[d.id]==='number'?p[d.id]:d.def; };
/* régler un paramètre : autokey coché = une clé est posée à l'instant de lecture (la valeur va d'une clé à l'autre) ; décoché = toute la courbe se décale, sans nouvelle clé */
G.regle=function(key,d,val,t){ const K=key+'#'+d.id, u=Math.min(1,Math.max(0,(val-d.min)/(d.max-d.min))), tt=Math.round((t??G.tDock())*20)/20; let P=CURVES[K];
  if(!P||!P.length) CURVES[K]=[[tt,+u.toFixed(4)]];
  else if(AUTOKEY){ const q=P.find(x=>Math.abs(x[0]-tt)<.06); if(q) q[1]=+u.toFixed(4); else { P.push([tt,+u.toFixed(4)]); P.sort((a,b)=>a[0]-b[0]); } }
  else { const dv=u-curveVal(P,tt); P.forEach(q=>{ q[1]=+Math.min(1,Math.max(0,q[1]+dv)).toFixed(4); }); }
  CURVE_N=Object.keys(CURVES).length; clearTimeout(G._tc); G._tc=setTimeout(curveSave,350); };
G.defaut=function(key,d){ delete CURVES[key+'#'+d.id]; CURVE_SHOW.delete(key+'#'+d.id); curveSave(); curveSync(); };
/* afficher (ou masquer) la courbe d'un paramètre sur la timeline */
G.courbe=function(key,id){ const K=key+'#'+id; if(CURVE_SHOW.has(K)){ CURVE_SHOW.delete(K); curveSync(); return false; } const m=G.metaPar(K); if(!m) return false; CURVE_SHOW.clear(); CURVE_SHOW.set(K,m); curveSync(); return true; };
/* les courbes de paramètres suivent leur event (copie, déplacement, étirement) : appelé par curveCopy / curveShift / curveScale */
G.suit=function(k,fn){ const pre=k+'#'; for(const q of Object.keys(CURVES)) if(q.startsWith(pre)&&G.cleParam(q)) fn(q,q.slice(k.length)); };

/* clic sur une clé d'une courbe de paramètre : sa valeur exacte, au clavier */
G.clePanel=function(d,ev){ fermePanneaux(); const P=d.m.par, pt=d.pt, p=document.createElement('div'); p.id='gphCle'; p.className='gphPop'; p.style.left=Math.max(8,Math.min(ev.clientX-110,innerWidth-250))+'px'; p.style.top=Math.max(8,ev.clientY-120)+'px';
  p.innerHTML='<div class="gphPopT"><b></b><button class="chip" data-x>×</button></div><label>Valeur à cet instant</label><div class="gphLig"><input type="range"><input type="number"></div><div class="gphAide">De '+dit(P,P.min)+' à '+dit(P,P.max)+'. Alt+clic sur une clé la supprime.</div>';
  p.querySelector('b').textContent=d.m.name+' · '+mmss(pt[0]); const R=p.querySelector('input[type=range]'), N=p.querySelector('input[type=number]'); for(const x of [R,N]){ x.min=P.min; x.max=P.max; x.step=P.pas||.01; }
  const val=()=>P.min+Math.min(1,Math.max(0,pt[1]))*(P.max-P.min), montre=sauf=>{ if(sauf!==R) R.value=val(); if(sauf!==N) N.value=+val().toFixed(4); }, pose=(v,src)=>{ if(!isFinite(v)) return; pt[1]=+Math.min(1,Math.max(0,(v-P.min)/(P.max-P.min))).toFixed(4); montre(src); clearTimeout(G._tc); G._tc=setTimeout(curveSave,350); };
  R.oninput=()=>pose(+R.value,R); N.oninput=()=>pose(+N.value,N); N.onchange=()=>montre(); p.querySelector('[data-x]').onclick=()=>p.remove(); montre(); document.body.appendChild(p); N.focus(); N.select(); };
function fermePanneaux(){ for(const id of ['gphCle','gphPar','cvPanel']){ const o=document.getElementById(id); if(o) o.remove(); } clearInterval(G._tp); }

/* icônes ajoutées à l'encart du journal d'une animation nodale : « graphe » (ouvre ses nœuds) et « paramètres » (les régler, les animer) */
G.puce=function(c,x){ const gr=G.deEv(x.ev,x.fx); if(!gr) return; const pr=gr.pr, nom=gr.nom;
  const g=document.createElement('b'); g.className='chipP chipG'; g.innerHTML='<svg width="14" height="11" viewBox="0 0 14 11" style="vertical-align:-1px"><rect x=".8" y="1" width="4" height="3.4" rx="1" fill="currentColor"/><rect x=".8" y="6.6" width="4" height="3.4" rx="1" fill="currentColor"/><rect x="9.2" y="3.8" width="4" height="3.4" rx="1" fill="currentColor"/><path d="M4.8 2.7C7.5 2.7 6.5 5.5 9.2 5.5M4.8 8.3C7.5 8.3 6.5 5.5 9.2 5.5" fill="none" stroke="currentColor" stroke-width="1.1"/></svg>';
  g.title=gr.outil?'Graphe : ouvrir une copie de cet effet de l\'outil dans l\'onglet GRAPH, pour voir ses nœuds ou en faire ta version':'Graphe : ouvrir les nœuds de cette animation dans l\'onglet GRAPH'; g.addEventListener('click',ev=>{ ev.stopPropagation(); const n=gr.outil?G.grapheDe(x.ev?x.ev.name:x.name):nom; if(n&&G.ouvre) G.ouvre(n); }); c.appendChild(g);
  if(pr.ins.length&&x.ckey){ const anime=pr.ins.some(d=>{ const P=CURVES[x.ckey+'#'+d.id]; return P&&P.length; }), r=document.createElement('b'); r.className='chipP chipR'+(anime?' on':'');
    r.innerHTML='<svg width="13" height="11" viewBox="0 0 13 11" style="vertical-align:-1px"><path d="M1 2.5h11M1 8.5h11" stroke="currentColor" stroke-width="1.3"/><circle cx="4.2" cy="2.5" r="2" fill="currentColor"/><circle cx="8.8" cy="8.5" r="2" fill="currentColor"/></svg>';
    r.title='Paramètres de l\'animation ('+pr.ins.map(d=>d.nom).join(', ')+') : les régler et les animer sur la timeline'; r.addEventListener('click',ev=>{ ev.stopPropagation(); G.reglages(x,nom,ev); }); c.appendChild(r); } };
/* ---------- paramètres d'un effet posé : ils prennent la place des onglets (demandes de l'auteur, 31 déc. 2026 et 1er janv. 2027) ----------
   Sélectionner un effet (clic sur la timeline ou sur son encart du journal) ouvre ce panneau à la place des onglets, avec TOUS ses paramètres animables :
   luminosité, couleur, position sur le dôme (le cadre X / Y de la page s'y range, avec le lien à un son), puis les paramètres exposés de son graphe.
   La case de chaque paramètre choisit ceux qu'on keye (leur courbe s'affiche sur la timeline). Retour aux onglets : désélectionner l'effet (clic sur la timeline en dehors de sa durée ; dans sa durée, le clic déplace seulement la lecture), « ← Onglets » ou Échap. */
let dock=null;
G.dockOuvert=()=>!!dock;
/* garde = true : on rouvre aussitôt (autre effet) ; sinon l'effet est désélectionné et ses courbes quittent la timeline */
G.dockFerme=function(garde){ if(!dock) return; const k0=dock._k, e0=dock._ev; clearInterval(dock._t); clearInterval(dock._tv); const pb=document.getElementById('posBox'), w=document.querySelector('.domewrap'); if(pb&&w&&pb.parentElement!==w) w.appendChild(pb); dock.remove(); dock=null;
  const s=document.querySelector('.side'); if(s) s.classList.remove('gphSel'); if(garde===true) return;
  let vu=false; for(const k of [...CURVE_SHOW.keys()]) if(k===k0||k.startsWith(k0+'#')){ CURVE_SHOW.delete(k); vu=true; } if(vu) curveSync();
  if(e0&&selEv===e0) selEv=null; if(selFx&&selFx.ckey===k0) selFx=null; };
/* poser une clé à l'instant de lecture, avec la valeur du moment (autokey coché ou non) */
G.cle=function(key,d,fxp){ const K=key+'#'+d.id, tt=Math.round(G.tDock()*20)/20, v=G.valeurA(key,d,tt,fxp), u=+Math.min(1,Math.max(0,(v-d.min)/(d.max-d.min))).toFixed(4), P=CURVES[K]||(CURVES[K]=[]), q=P.find(x=>Math.abs(x[0]-tt)<.06);
  if(q) q[1]=u; else { P.push([tt,u]); P.sort((a,b)=>a[0]-b[0]); } CURVE_N=Object.keys(CURVES).length; clearTimeout(G._tc); G._tc=setTimeout(curveSave,350); };
/* afficher ou masquer la courbe d'un paramètre, sans toucher aux autres (plusieurs paramètres peuvent se keyer ensemble) */
G.courbeVue=function(key,id,vu){ const K=id?key+'#'+id:key; if(!vu){ CURVE_SHOW.delete(K); curveSync(); return; } const m=id?G.metaPar(K):curveMeta(K); if(m){ CURVE_SHOW.set(K,m); curveSync(); } };
/* luminosité de l'effet posé (0 à 1,5) à l'instant de lecture. Autokey coché (ou cle) : une clé y est posée, qui garde la couleur et la position du moment ; décoché : toute la courbe se décale. Rend la clé. */
G.lum=function(key,v,cle){ const c=posDe(key); if(!c) return null; const P=CURVES[key]||(CURVES[key]=[]), tt=Math.round(Math.min(c.r[1],Math.max(c.r[0],G.tDock()))*20)/20; v=Math.round(Math.min(1.5,Math.max(0,v))*100)/100; let q=null;
  if(cle||AUTOKEY||!P.length){ q=P.find(z=>Math.abs(z[0]-tt)<.06); if(!q){ const hs=P.length?curveHsl(P,tt):null, ps=curvePos(P,tt); q=[tt,v]; if(hs||ps){ q[2]=hs?Math.round(hs[0]):0; q[3]=hs?Math.round((hs[2]>0?4+hs[2]:hs[1])*100)/100:1; } if(ps){ q[4]=ps[0]; q[5]=ps[1]; }
      P.push(q); P.sort((a,b)=>a[0]-b[0]); const li=P.find(z=>z[6]); if(li&&li!==P[0]){ const l=li[6]; li.length=6; posCles({ k:key }); P[0][6]=l; } } q[1]=v; }   /* le lien à un son reste porté par la première clé */
  else { const dv=v-curveVal(P,tt); P.forEach(z=>{ z[1]=Math.round(Math.min(1.5,Math.max(0,z[1]+dv))*100)/100; }); }
  CURVE_N=Object.keys(CURVES).length; clearTimeout(G._tc); G._tc=setTimeout(curveSave,350); return q; };
/* l'instant du panneau : celui du viewer de l'effet (sa propre lecture, calée sur la durée de l'effet) ; sans panneau, l'instant de lecture du mix */
G.tDock=()=>dock&&dock._ve?dock._ve.t():(au.currentTime||0);
const teinteRvb=h=>{ const q=n=>{ const k=(n+h/60)%6; return 1-Math.max(0,Math.min(k,4-k,1)); }; return [q(5),q(3),q(1)]; };
/* o : { key (clé de courbe de l'effet posé), nom (son graphe, ou null), pr (son programme), outil (effet de l'outil réécrit en graphe), fxp (ses réglages posés), ev, banque (son nom dans EVENT BANK), titre, desc }
   DEUX VIEWERS (demande de l'auteur, 1er janv. 2027) : le dôme et la timeline de la page restent ceux du mix ; le panneau a le sien, le « viewer de l'effet » : l'effet seul, sur une timeline calée en permanence
   sur sa durée, avec ses propres clés (on les pose, on les déplace et on les supprime là). Les réglages du panneau se lisent et se posent à l'instant de ce viewer. */
G.dock=function(o){ fermePanneaux(); G.dockFerme(true); const side=document.querySelector('.side'); if(!side||document.body.classList.contains('cineOn')||document.body.classList.contains('gphOn')) return;
  const pr=o.pr||(o.nom?G.prog[o.nom]:null), key=o.key, fxp=o.fxp, maj=[], T=()=>G.tDock(), c0=key?posDe(key):null, lim=(v,a,b)=>v<a?a:v>b?b:v;
  const p=document.createElement('div'); p.id='gphDock'; p.className='gphPop gphDock'; p._k=key; p._ev=o.ev||null; dock=p;
  p.innerHTML='<div class="gphPopT"><button class="chip" data-x title="Revenir aux onglets (aussi : touche Échap, ou un clic sur la timeline du mix en dehors de la durée de l\'effet, qui le désélectionne)">← Onglets</button><b></b><button class="chip" data-g>Graphe</button></div><div class="gphDockD"></div>';
  p.querySelector('b').textContent=o.titre; p.querySelector('.gphDockD').textContent=o.desc||''; p.querySelector('[data-x]').onclick=()=>G.dockFerme();
  const gb=p.querySelector('[data-g]'); gb.title=pr&&!o.outil?'Ouvrir les nœuds de cette animation dans l\'onglet GRAPH':o.outil?'Ouvrir une copie de cet effet de l\'outil dans l\'onglet GRAPH, pour voir ses nœuds ou en faire ta version (l\'effet posé, lui, ne change pas)':'Ouvrir la version en graphe de cet effet dans l\'onglet GRAPH (l\'effet posé, lui, ne change pas)';
  gb.onclick=()=>{ const n=pr&&!o.outil?o.nom:(o.banque?G.grapheDe(o.banque):null); if(n&&G.ouvre) G.ouvre(n); else alert('Cet effet n\'a pas de graphe à ouvrir.'); };
  /* --- l'horloge du viewer de l'effet : en pause à l'instant où l'effet a été choisi, ou en boucle sur sa durée --- */
  const plage=()=>{ const c=key?posDe(key):null; return c?c.r:(c0?c0.r:[0,1]); };
  const ve={ base:0, deb:0, joue:false, t(){ const r=plage(), d=Math.max(.05,r[1]-r[0]); return r[0]+(this.joue?(this.base+(performance.now()-this.deb)/1000)%d:lim(this.base,0,d)); },
    va(t){ const r=plage(); this.base=lim(t-r[0],0,r[1]-r[0]); this.deb=performance.now(); }, lit(on){ const t=this.t(); this.joue=on; this.va(t); } };
  p._ve=ve; { const r=plage(), t=au.currentTime||0; ve.va(t>=r[0]&&t<=r[1]?t:r[0]); ve.joue=!!c0; }   /* le viewer de l'effet lit en boucle dès l'ouverture (demande de l'auteur) */
  const vus=new Set(); if(key){ if(CURVES[key]&&CURVES[key].length) vus.add(key); if(pr) for(const d of pr.ins){ const P=CURVES[key+'#'+d.id]; if(P&&P.length) vus.add(key+'#'+d.id); } }   /* les courbes montrées dans le viewer de l'effet : celles qui ont déjà des clés, puis celles qu'on coche */
  if(key){ const avait=new Set(vus), tous=()=>[key].concat(pr?pr.ins.map(d=>key+'#'+d.id):[]); maj.push(()=>{ for(const K of tous()){ const a=!!(CURVES[K]&&CURVES[K].length); if(a&&!avait.has(K)){ avait.add(K); vus.add(K); } else if(!a) avait.delete(K); } }); }   /* une courbe qui reçoit sa première clé s'affiche d'elle-même dans le viewer de l'effet */
  let fige=()=>{}, dessineTL=()=>{};
  if(c0){ const bx=document.createElement('div'); bx.className='gphVE';
    bx.innerHTML='<canvas class="gphVEd" width="300" height="300" title="Viewer de l\'effet : l\'effet seul, lu en boucle sur sa propre durée. Clic : pause ou lecture. Le dôme de gauche reste celui du mix."></canvas><div class="gphVEr"><div class="gphVEh"><button class="chip" data-j></button><b>Viewer de l\'effet</b><span data-t></span></div><canvas class="gphVEt" title="La timeline de l\'effet, calée sur sa durée, avec ses clés. Clic ou glisser dans le vide : se placer. Clic sur une courbe : nouvelle clé. Glisser une clé : la déplacer. Alt+clic sur une clé : la supprimer. Le petit triangle orange est la lecture du mix."></canvas></div>'; p.appendChild(bx);
    const cd=bx.querySelector('.gphVEd'), xd=cd.getContext('2d'), ct=bx.querySelector('.gphVEt'), xt=ct.getContext('2d'), bj=bx.querySelector('[data-j]'), st=bx.querySelector('[data-t]'); let sv=null, px=null;
    const etat=()=>{ bj.textContent=ve.joue?'❚❚':'▶'; bj.title=ve.joue?'Mettre en pause le viewer de l\'effet':'Lire l\'effet seul, en boucle sur sa durée'; }; bj.onclick=cd.onclick=()=>{ ve.lit(!ve.joue); etat(); }; etat(); fige=()=>{ if(ve.joue){ ve.lit(false); etat(); } };
    const COL=['#ff4a3d','#34e08a','#4fc3f7','#ffd060','#b86bff','#ff8ad0','#9ad9d2','#ffa040'], lst=()=>[...vus].filter(K=>K===key||K.startsWith(key+'#')), nrm=K=>K===key?CURVE_MAX:1, parK=K=>pr&&pr.ins.find(q=>key+'#'+q.id===K);
    const nomK=K=>{ if(K===key) return 'Luminosité'; const d=parK(K); return d?d.nom:K; }, defK=K=>{ if(K===key) return 1/CURVE_MAX; const d=parK(K); return d?lim(((fxp&&typeof fxp[d.id]==='number'?fxp[d.id]:d.def)-d.min)/(d.max-d.min),0,1):0; };
    const valK=(K,t)=>{ const P=CURVES[K]; return P&&P.length?lim(curveVal(P,t)/nrm(K),0,1):defK(K); };
    const geo=()=>{ const w=ct.clientWidth||300, h=ct.clientHeight||112; if(ct.width!==w*2||ct.height!==h*2){ ct.width=w*2; ct.height=h*2; } const r=plage(), d=Math.max(.05,r[1]-r[0]); return { w, h, r, d, x:t=>8+(t-r[0])/d*(w-16), tt:x=>r[0]+lim((x-8)/(w-16),0,1)*d, y:u=>h-18-lim(u,0,1)*(h-30), u:y=>lim((h-18-y)/(h-30),0,1) }; };
    dessineTL=()=>{ const g=geo(), L=lst(); xt.setTransform(2,0,0,2,0,0); xt.clearRect(0,0,g.w,g.h); xt.font='10px system-ui,sans-serif'; const pas=g.d>40?10:g.d>16?5:g.d>6?2:g.d>2.5?1:.5; xt.strokeStyle='#22222c'; xt.fillStyle='#777788'; xt.lineWidth=1;
      for(let q=0;q<=g.d+1e-6;q+=pas){ const x=Math.round(g.x(g.r[0]+q))+.5; xt.beginPath(); xt.moveTo(x,6); xt.lineTo(x,g.h-16); xt.stroke(); xt.fillText(q+' s',Math.min(x+2,g.w-24),g.h-4); }
      L.forEach((K,i)=>{ const P=CURVES[K]||[], c=COL[i%COL.length]; xt.strokeStyle=c; xt.lineWidth=1.5; xt.beginPath(); xt.moveTo(g.x(g.r[0]),g.y(valK(K,g.r[0]))); for(const q of P) if(q[0]>g.r[0]&&q[0]<g.r[1]) xt.lineTo(g.x(q[0]),g.y(q[1]/nrm(K))); xt.lineTo(g.x(g.r[1]),g.y(valK(K,g.r[1]))); xt.stroke();
        xt.fillStyle=c; for(const q of P){ const x=g.x(q[0]), y=g.y(q[1]/nrm(K)); xt.beginPath(); xt.moveTo(x,y-5); xt.lineTo(x+5,y); xt.lineTo(x,y+5); xt.lineTo(x-5,y); xt.closePath(); xt.fill(); } xt.fillText(nomK(K),11,14+i*11); });
      if(!L.length){ xt.fillStyle='#777788'; xt.fillText('Coche « keyer » sur un paramètre : ses clés s\'affichent ici.',11,16); }
      const tm=au.currentTime||0; if(tm>=g.r[0]&&tm<=g.r[1]){ const x=g.x(tm); xt.fillStyle='#ff9d2e'; xt.beginPath(); xt.moveTo(x-4,0); xt.lineTo(x+4,0); xt.lineTo(x,6); xt.closePath(); xt.fill(); }
      const x=Math.round(g.x(ve.t()))+.5; xt.strokeStyle='#fff'; xt.lineWidth=1; xt.beginPath(); xt.moveTo(x,0); xt.lineTo(x,g.h-14); xt.stroke(); };
    const rend=()=>{ const t=ve.t(), n=buf.length; if(!sv||sv.length!==n){ sv=new Float32Array(n); px=new Float32Array(n); } sv.set(buf);
      try{ let sel=[]; if(o.ev) sel=o.ev.fx.map(fx=>({ fx, w:o.ev.rt?evFin(o.ev,fx,t):1, ev:o.ev, layer:'evt', tw:evWarp(o.ev,fx,t), off:false })); else { const m=curveMeta(key); sel=m?activeFx(t,m.pi).filter(q=>!q.ev&&curveKeyOf(q)===key):[]; } buf.fill(0); runFx(t,sel,feat(t)); px.set(buf); }catch(e){} buf.set(sv);   /* l'effet seul est rendu à part : le tampon du mix est remis tel quel */
      const S=G.S(), W=cd.width, R=W/2-6; xd.fillStyle='#000'; xd.fillRect(0,0,W,W); xd.strokeStyle='#2a2a36'; xd.lineWidth=2; xd.beginPath(); xd.arc(W/2,W/2,R+3,0,6.2832); xd.stroke(); const c8=v=>v>=1?255:Math.round(255*Math.sqrt(v));
      for(let k=0;k<S.n;k++){ const q=3*S.ID[k], r=px[q], g=px[q+1], b=px[q+2]; if(r<.01&&g<.01&&b<.01) continue; xd.fillStyle='rgb('+c8(r)+','+c8(g)+','+c8(b)+')'; xd.fillRect(W/2+S.X[k]*R-1.5,W/2+S.Y[k]*R-1.5,3,3); }
      const r=plage(); st.textContent=(t-r[0]).toFixed(1)+' / '+(r[1]-r[0]).toFixed(1)+' s'; dessineTL(); };
    let dr=null; const ou=e=>{ const q=ct.getBoundingClientRect(); return [e.clientX-q.left,e.clientY-q.top]; };
    ct.onpointerdown=e=>{ if(e.button!==0) return; e.preventDefault(); const g=geo(), [x,y]=ou(e), L=lst().reverse(); try{ ct.setPointerCapture(e.pointerId); }catch(z){} fige();
      for(const K of L){ const P=CURVES[K]||[]; for(let i=0;i<P.length;i++) if(Math.hypot(g.x(P[i][0])-x,g.y(P[i][1]/nrm(K))-y)<=8){
        if(e.altKey){ const l=P[i][6]; P.splice(i,1); if(l&&P.length){ posCles({ k:K }); P[0][6]=l; } if(!P.length) delete CURVES[K]; CURVE_N=Object.keys(CURVES).length; curveSave(); return; } ve.va(P[i][0]); dr={ K, q:P[i] }; return; } }
      const t=g.tt(x); for(const K of L){ if(Math.abs(g.y(valK(K,t))-y)>7) continue; ve.va(t); let q=null; if(K===key) q=G.lum(key,valK(K,t)*CURVE_MAX,true); else { const P=CURVES[K]||(CURVES[K]=[]); q=[Math.round(t*20)/20,+valK(K,t).toFixed(4)]; P.push(q); P.sort((m,n)=>m[0]-n[0]); CURVE_N=Object.keys(CURVES).length; } if(q) dr={ K, q }; return; }
      ve.va(t); dr={ seul:1 }; };
    ct.onpointermove=e=>{ if(!dr) return; const g=geo(), [x,y]=ou(e); if(dr.seul){ ve.va(g.tt(x)); return; } const P=CURVES[dr.K]; if(!P) return; const i=P.indexOf(dr.q), lo=i>0?P[i-1][0]+.05:g.r[0], hi=i<P.length-1?P[i+1][0]-.05:g.r[1];
      dr.q[0]=Math.round(lim(g.tt(x),lo,hi)*20)/20; let u=g.u(y); if(dr.K===key){ let v=Math.round(u*CURVE_MAX*100)/100; if(Math.abs(v-1)<.04) v=1; dr.q[1]=v; } else dr.q[1]=+u.toFixed(4); ve.va(dr.q[0]); };
    const fin=()=>{ if(dr&&!dr.seul) curveSave(); dr=null; }; ct.onpointerup=fin; ct.onpointercancel=fin; p._tv=setInterval(rend,66); setTimeout(rend,0); }
  p.addEventListener('pointerdown',e=>{ if(AUTOKEY&&e.target&&e.target.closest&&e.target.closest('.gphParL')&&!e.target.closest('.gphLect')) fige(); },true);   /* avec l'autokey, un réglage pose une clé à un instant précis : y toucher met le viewer de l'effet en pause (clic sur la vignette pour relancer) ; sans autokey, toute la courbe se décale et la boucle continue */
  const ligne=(nom,corps)=>{ const l=document.createElement('div'); l.className='gphParL'; l.innerHTML='<label>'+corps[0]+'<span></span><small></small></label>'+corps[1]; l.querySelector('span').textContent=nom; p.appendChild(l); return l; };
  const CASE='<input type="checkbox" class="gphKy" title="Keyer ce paramètre : sa courbe et ses clés s\'affichent dans le viewer de l\'effet (clic sur la courbe = nouvelle clé, glisser une clé = la déplacer, Alt+clic = la supprimer)"> ', CLE='<button class="chip gphCl" title="Poser une clé à l\'instant du viewer de l\'effet, avec la valeur actuelle">◆ Clé</button>';
  /* --- ce que tout effet posé sait animer : couleur et luminosité (un sélecteur à voir, pas des tirettes), position --- */
  if(c0){ const dans=()=>{ const r=plage(); return lim(T(),r[0],r[1]); }, val=()=>{ const P=CURVES[key]; return P&&P.length?curveVal(P,dans()):1; };
    const m0=curveMeta(key), B=m0?curveBaseColor(key,m0):{ h:30, s:1 }, gris=B.s<=.05;   /* un effet blanc n'a pas de couleur propre : on lui en donne une (teinte choisie, saturation ajoutée) */
    const abs=()=>{ const P=CURVES[key], hs=P&&P.length?curveHsl(P,dans()):null; if(!hs) return { h:B.h, s:gris?0:B.s, n:0 }; return hs[2]>0?{ h:((hs[0]%360)+360)%360, s:Math.min(1,hs[2]), n:1 }:{ h:((B.h+hs[0])%360+360)%360, s:Math.min(1,B.s*hs[1]), n:1 }; };
    const ecrit=(q,dh,sm)=>{ if(Math.abs(dh)<1&&Math.abs(sm-1)<.03||sm===4){ if(q.length>5){ q[2]=0; q[3]=1; } else q.length=2; } else { q[2]=Math.round(dh); q[3]=Math.round(sm*100)/100; } };
    const pose=(h,s)=>{ let dh, sm; if(gris){ if(s<.02){ dh=0; sm=1; } else { dh=Math.round(h)%360; sm=4+Math.min(1,s); } } else { dh=((h-B.h+540)%360)-180; sm=lim(s/B.s,0,3.99); }
      const P=CURVES[key]; if(AUTOKEY||!P||!P.length){ const q=G.lum(key,val(),true); if(q) ecrit(q,dh,sm); } else P.forEach(q=>ecrit(q,dh,sm));   /* autokey décoché : la couleur change sur tout l'effet */ clearTimeout(G._tc); G._tc=setTimeout(curveSave,350); };
    const l=document.createElement('div'); l.className='gphParL'; const Z=150, RR=Z/2-6;
    l.innerHTML='<label>'+CASE+'<span>Couleur et luminosité</span><small></small></label><div></div><div class="gphCoulC"><canvas class="gphCoulV" width="300" height="300" style="width:150px;height:150px" title="La couleur de l\'effet à cet instant : clique ou glisse pour la choisir. Le rond vide est la couleur d\'origine de l\'effet."></canvas><canvas class="gphCoulL" width="52" height="300" style="width:26px;height:150px" title="Luminosité, de 0 à 150 % (le trait fin marque 100 %, celle de l\'effet)"></canvas>'
      +'<div class="gphCoulN"><select title="Représentation des couleurs (ton choix est gardé dans ce navigateur)"><option value="roue">Roue chromatique</option><option value="carre">Carré teinte × saturation</option><option value="triangle">Anneau de teinte + triangle</option></select><span>Teinte (°)</span><input type="number" min="0" max="360" step="1" data-h><span>Saturation (%)</span><input type="number" min="0" max="100" step="1" data-s><span>Luminosité (%)</span><input type="number" min="0" max="150" step="1" data-l><div class="gphLig">'+CLE+'<button class="chip gphDf" title="Revenir à la couleur et à la luminosité de l\'effet (efface leur animation)">⟲</button></div></div></div>'; p.appendChild(l);
    const cv=l.querySelector('.gphCoulV'), cx=cv.getContext('2d'), cl=l.querySelector('.gphCoulL'), xl=cl.getContext('2d'), sm0=l.querySelector('select'), nh=l.querySelector('[data-h]'), ns=l.querySelector('[data-s]'), nl=l.querySelector('[data-l]'), ky=l.querySelector('.gphKy'), et=l.querySelector('small');
    let mode='roue', fond=null, fondK='', zone=''; try{ const m=localStorage.getItem('animadome_coul'); if(['roue','carre','triangle'].includes(m)) mode=m; }catch(e){} sm0.value=mode;
    const hsl=(h,s,li)=>'hsl('+Math.round(h)+','+Math.round(s*100)+'%,'+Math.round(li)+'%)', sommets=()=>[0,1,2].map(k=>[Z/2+(RR-14)*Math.cos(-Math.PI/2+k*2.0944),Z/2+(RR-14)*Math.sin(-Math.PI/2+k*2.0944)]);   /* triangle : couleur pure en haut, blanc en bas à droite, noir en bas à gauche */
    const poids=(x,y)=>{ const [A,Bb,C]=sommets(), den=(Bb[1]-C[1])*(A[0]-C[0])+(C[0]-Bb[0])*(A[1]-C[1]); return [((Bb[1]-C[1])*(x-C[0])+(C[0]-Bb[0])*(y-C[1]))/den,((C[1]-A[1])*(x-C[0])+(A[0]-C[0])*(y-C[1]))/den]; };
    const peint=h=>{ const k=mode+(mode==='triangle'?'|'+Math.round(h):''); if(fond&&fondK===k) return; fondK=k; if(!fond){ fond=document.createElement('canvas'); fond.width=fond.height=Z*2; } const f=fond.getContext('2d'); f.setTransform(2,0,0,2,0,0); f.clearRect(0,0,Z,Z);
      if(mode==='carre'){ const gh=f.createLinearGradient(0,0,Z,0); for(let q=0;q<=360;q+=30) gh.addColorStop(q/360,'hsl('+q+',100%,50%)'); f.fillStyle=gh; f.fillRect(0,0,Z,Z); const gs=f.createLinearGradient(0,0,0,Z); gs.addColorStop(0,'rgba(153,153,153,0)'); gs.addColorStop(1,'rgba(153,153,153,1)'); f.fillStyle=gs; f.fillRect(0,0,Z,Z); return; }
      for(let q=0;q<360;q+=3){ const a0=(q-90-1.6)*Math.PI/180, a1=(q-90+1.6)*Math.PI/180; f.beginPath(); if(mode==='triangle'){ f.arc(Z/2,Z/2,RR,a0,a1); f.arc(Z/2,Z/2,RR-10,a1,a0,true); f.fillStyle='hsl('+q+',100%,50%)'; } else { const g=f.createRadialGradient(Z/2,Z/2,0,Z/2,Z/2,RR); g.addColorStop(0,'hsl('+q+',0%,60%)'); g.addColorStop(1,'hsl('+q+',100%,50%)'); f.moveTo(Z/2,Z/2); f.arc(Z/2,Z/2,RR,a0,a1); f.fillStyle=g; } f.closePath(); f.fill(); }
      if(mode==='triangle'){ const c=teinteRvb(h), S3=sommets(), x0=Math.floor(Math.min(...S3.map(q=>q[0]))), x1=Math.ceil(Math.max(...S3.map(q=>q[0]))), y0=Math.floor(Math.min(...S3.map(q=>q[1]))), y1=Math.ceil(Math.max(...S3.map(q=>q[1]))), im=f.getImageData(x0*2,y0*2,(x1-x0)*2,(y1-y0)*2), D=im.data;
        for(let j=0;j<im.height;j++) for(let i=0;i<im.width;i++){ const [wa,wb]=poids(x0+i/2,y0+j/2); if(wa<0||wb<0||wa+wb>1) continue; const q=4*(j*im.width+i); D[q]=255*(wa*c[0]+wb); D[q+1]=255*(wa*c[1]+wb); D[q+2]=255*(wa*c[2]+wb); D[q+3]=255; } f.putImageData(im,x0*2,y0*2); } };
    const montre=()=>{ const a=abs(), v=val(); peint(a.h); cx.setTransform(2,0,0,2,0,0); cx.clearRect(0,0,Z,Z); cx.drawImage(fond,0,0,Z,Z);
      const pt=(h,s,li)=>{ if(mode==='carre') return [h/360*Z,(1-s)*Z]; if(mode==='triangle'){ const S3=sommets(), L1=Math.min(1,li), w=[s*L1,(1-s)*L1,1-L1]; return [w[0]*S3[0][0]+w[1]*S3[1][0]+w[2]*S3[2][0],w[0]*S3[0][1]+w[1]*S3[1][1]+w[2]*S3[2][1]]; } const an=(h-90)*Math.PI/180; return [Z/2+Math.cos(an)*s*RR,Z/2+Math.sin(an)*s*RR]; };
      const marque=(q,plein)=>{ cx.beginPath(); cx.arc(q[0],q[1],plein?6:5,0,6.2832); if(plein){ cx.fillStyle=plein; cx.fill(); } cx.strokeStyle=plein?'#fff':'#ffffffaa'; cx.lineWidth=plein?2.5:1.5; cx.stroke(); };
      if(mode==='triangle'){ const an=(a.h-90)*Math.PI/180; marque([Z/2+Math.cos(an)*(RR-5),Z/2+Math.sin(an)*(RR-5)],hsl(a.h,1,50)); } else marque(pt(B.h,gris?0:B.s,1),null);
      marque(pt(a.h,a.s,v),hsl(a.h,a.s,50+30*(1-a.s)));
      xl.setTransform(2,0,0,2,0,0); xl.clearRect(0,0,26,Z); const g=xl.createLinearGradient(0,Z,0,0); g.addColorStop(0,'#000'); g.addColorStop(2/3,hsl(a.h,a.s,50+40*(1-a.s))); g.addColorStop(1,hsl(a.h,a.s,78+17*(1-a.s))); xl.fillStyle=g; xl.fillRect(4,0,18,Z); xl.fillStyle='#ffffff99'; xl.fillRect(0,Z/3-.5,26,1);
      const y=Z*(1-Math.min(CURVE_MAX,v)/CURVE_MAX); xl.fillStyle='#fff'; xl.fillRect(0,y-1.5,26,3); xl.strokeStyle='#000'; xl.lineWidth=.5; xl.strokeRect(0,y-1.5,26,3);
      if(document.activeElement!==nh) nh.value=Math.round(a.h); if(document.activeElement!==ns) ns.value=Math.round(a.s*100); if(document.activeElement!==nl) nl.value=Math.round(v*100);
      ky.checked=vus.has(key); const P=CURVES[key], n=P?P.length:0, tx=n>1?n+' clés':n===1?'réglées, sans animation':'celles de l\'effet'; if(et.textContent!==tx){ et.textContent=tx; et.style.color=n>1?'#ff4a3d':''; } };
    const prend=(cvs,fn)=>{ let bas=false; const va=(e,d)=>{ const q=cvs.getBoundingClientRect(); fn(e.clientX-q.left,e.clientY-q.top,d); montre(); }; cvs.onpointerdown=e=>{ if(e.button!==0) return; e.preventDefault(); bas=true; try{ cvs.setPointerCapture(e.pointerId); }catch(z){} va(e,true); }; cvs.onpointermove=e=>{ if(bas) va(e,false); }; cvs.onpointerup=cvs.onpointercancel=()=>{ bas=false; }; };
    const angle=(dx,dy)=>{ let h=Math.atan2(dx,-dy)*180/Math.PI; if(h<0) h+=360; return h; }, satDe=a=>gris&&a.s<.02?1:a.s;
    prend(cv,(x,y,debut)=>{ const a=abs(), dx=x-Z/2, dy=y-Z/2; if(mode==='carre'){ pose(lim(x/Z*360,0,359.9),lim(1-y/Z,0,1)); return; } if(mode==='roue'){ pose(angle(dx,dy),Math.min(1,Math.hypot(dx,dy)/RR)); return; }
      if(debut) zone=Math.hypot(dx,dy)>RR-14?'anneau':'tri'; if(zone==='anneau'){ pose(angle(dx,dy),satDe(a)); return; } let [wa,wb]=poids(x,y); wa=Math.max(0,wa); wb=Math.max(0,wb); const so=wa+wb; if(so>1){ wa/=so; wb/=so; } const li=wa+wb; if(li>.02) pose(a.h,wa/li); G.lum(key,li); });
    prend(cl,(x,y)=>{ let v=CURVE_MAX*lim(1-y/Z,0,1); if(Math.abs(v-1)<.03) v=1; G.lum(key,v); });
    sm0.onchange=()=>{ mode=sm0.value; try{ localStorage.setItem('animadome_coul',mode); }catch(e){} fond=null; montre(); };
    nh.oninput=()=>{ if(nh.value!==''&&isFinite(+nh.value)){ pose(lim(+nh.value,0,359.9),satDe(abs())); montre(); } }; ns.oninput=()=>{ if(ns.value!==''&&isFinite(+ns.value)){ pose(abs().h,lim(+ns.value,0,100)/100); montre(); } }; nl.oninput=()=>{ if(nl.value!==''&&isFinite(+nl.value)){ G.lum(key,+nl.value/100); montre(); } };
    ky.onchange=()=>{ if(ky.checked) vus.add(key); else vus.delete(key); }; l.querySelector('.gphCl').onclick=()=>{ const a=abs(); G.lum(key,val(),true); if(a.n) pose(a.h,a.s); vus.add(key); montre(); };
    l.querySelector('.gphDf').onclick=()=>{ const P=CURVES[key]; if(P){ P.forEach(z=>{ z[1]=1; if(z.length>5){ z[2]=0; z[3]=1; } else if(z.length>2) z.length=2; }); if(P.every(z=>z.length===2)){ delete CURVES[key]; vus.delete(key); } CURVE_N=Object.keys(CURVES).length; curveSave(); } montre(); }; maj.push(montre);
    { const l2=ligne('Position sur le dôme',['','<div class="gphDockP"></div>']), z=l2.querySelector('.gphDockP'); maj.push(()=>{ const pb=document.getElementById('posBox'); if(!pb) return; if(pb.parentElement!==z) z.appendChild(pb); if(l2.hidden!==pb.hidden) l2.hidden=pb.hidden; }); } }
  /* --- boucle ou bounce : étirer l'effet le rejoue au lieu de le ralentir (demande de l'auteur, 1er janv. 2027) --- */
  if(o.ev&&o.ev.span&&!o.ev.fx.every(f=>evLive(f))){ const e=o.ev;
    { const l0=ligne('Sens de lecture',['','<div class="gphLig"><label style="display:flex;gap:6px;align-items:center;cursor:pointer" title="Reverse : l\'animation de cet effet posé est jouée à l\'envers, dans le mix comme dans son viewer. Se combine avec boucle et bounce."><input type="checkbox"> à l\'envers (reverse)</label></div>']), ck=l0.querySelector('input'); l0.classList.add('gphLect');
      ck.onchange=()=>{ try{ evOwn(e); if(ck.checked){ evRt(e); e.inv=1; } else delete e.inv; saveEvt(); }catch(x){} }; maj.push(()=>{ if(ck.checked!==!!e.inv) ck.checked=!!e.inv; }); }
    const l=ligne('Quand on l\'étire',['','<div class="gphLig"><select title="Ce que fait la poignée de fin de l\'effet sur la timeline du mix quand on l\'allonge"><option value="">l\'animation ralentit (habituel)</option><option value="loop">boucle : l\'animation se rejoue</option><option value="bounce">bounce : aller, puis retour</option></select></div>']), z=l.querySelector('select'), sm=l.querySelector('small'); l.classList.add('gphLect');
    z.style.cssText='flex:1;min-width:0;background:#0f0f16;color:#eee;border:1px solid #3a3a48;border-radius:5px;padding:2px 4px;font:inherit';
    z.onchange=()=>{ try{ evOwn(e); if(z.value){ evRt(e); e.bcl=z.value; } else delete e.bcl; saveEvt(); }catch(x){} z.blur(); };
    maj.push(()=>{ if(document.activeElement!==z) z.value=e.bcl||''; const tx=e.bcl?'même vitesse, durée plus longue':''; if(sm.textContent!==tx) sm.textContent=tx; }); }
  /* --- layer : fusion avec ce qui est dessous, fondus d'entrée et de sortie (demande de l'auteur, 1er janv. 2027) --- */
  if(o.ev){ const e=o.ev, l=ligne('Fusion avec le dessous',['','<div class="gphLig"><select title="Comment ce layer se mêle à ce qui est dessous. L\'ordre est celui des rangées de la timeline : glisse le layer vers le haut pour le passer par-dessus."><option value="">Ajouter (habituel)</option><option value="dessus">Recouvrir : il cache ce qu\'il éclaire</option><option value="ecran">Écran : ajoute sans saturer</option><option value="clair">Éclaircir : la plus claire des deux</option><option value="fois">Multiplier : masque le dessous</option></select></div>']), z=l.querySelector('select'); l.classList.add('gphLect');
    z.style.cssText='flex:1;min-width:0;background:#0f0f16;color:#eee;border:1px solid #3a3a48;border-radius:5px;padding:2px 4px;font:inherit';
    z.onchange=()=>{ try{ evOwn(e); if(z.value) e.mode=z.value; else delete e.mode; saveEvt(); }catch(x){} z.blur(); }; maj.push(()=>{ if(document.activeElement!==z) z.value=e.mode||''; });
    if(e.span){ const l2=ligne('Fondus (s)',['','<div class="gphLig"><span>entrée</span><input type="number" min="0" step="0.05" data-fi><span>sortie</span><input type="number" min="0" step="0.05" data-fo></div>']), a=l2.querySelector('[data-fi]'), b=l2.querySelector('[data-fo]'); l2.classList.add('gphLect');
      l2.title='Aussi sur la timeline : Ctrl + glisser sur le bord gauche (entrée) ou droit (sortie) du layer.';
      const pose=(q,k,autre)=>{ const L=evEnd(e)-e.on, v=Math.round(lim(+q.value||0,0,Math.max(0,L-(e[autre]||0)))*20)/20; try{ evOwn(e); if(v>=.05) e[k]=v; else delete e[k]; clearTimeout(G._tf); G._tf=setTimeout(saveEvt,400); }catch(x){} };
      a.oninput=()=>pose(a,'fi','fo'); b.oninput=()=>pose(b,'fo','fi'); maj.push(()=>{ if(document.activeElement!==a) a.value=e.fi||0; if(document.activeElement!==b) b.value=e.fo||0; }); } }
  /* --- les paramètres exposés de son graphe --- */
  if(!pr||!pr.ins.length){ const m=document.createElement('div'); m.className='gphAide'; m.textContent=pr?'Cette animation n\'expose aucun paramètre de plus. Ouvre son graphe (bouton « Graphe ») et expose une entrée d\'un nœud : elle apparaîtra ici.':'Cet effet n\'a pas encore de vrais nœuds : il n\'a pas d\'autre paramètre à animer. Sa version en graphe (bouton « Graphe ») en a, et se pose depuis EVENT BANK.'; p.appendChild(m); }
  else { const t=document.createElement('div'); t.className='gphAide gphDockS'; t.textContent='Paramètres de l\'animation'; p.appendChild(t);
    for(const d of pr.ins){ const K=key+'#'+d.id, l=ligne(d.nom,[CASE,'<div class="gphLig"><input type="range"><input type="number">'+CLE+'<button class="chip gphDf" title="Revenir à la valeur du graphe (efface les clés de ce paramètre)">⟲</button></div>']);
      const ky=l.querySelector('.gphKy'), R=l.querySelector('input[type=range]'), N=l.querySelector('input[type=number]'), et=l.querySelector('small'); for(const q of [R,N]){ q.min=d.min; q.max=d.max; q.step=d.pas||.01; }
      const montre=sauf=>{ const v=G.valeurA(key,d,T(),fxp), P=CURVES[K], n=P?P.length:0, tx=n>1?n+' clés':n===1?'réglé, sans animation':'valeur du graphe'; if(sauf!==R&&document.activeElement!==R) R.value=v; if(sauf!==N&&document.activeElement!==N) N.value=+v.toFixed(4); ky.checked=vus.has(K); if(et.textContent!==tx){ et.textContent=tx; et.style.color=n>1?'#ff4a3d':''; } };
      R.oninput=()=>{ G.regle(key,d,+R.value); montre(R); }; N.oninput=()=>{ if(N.value!==''&&isFinite(+N.value)){ G.regle(key,d,lim(+N.value,d.min,d.max)); montre(N); } }; N.onchange=()=>montre();
      ky.onchange=()=>{ if(ky.checked) vus.add(K); else vus.delete(K); }; l.querySelector('.gphCl').onclick=()=>{ G.cle(key,d,fxp); vus.add(K); montre(); }; l.querySelector('.gphDf').onclick=()=>{ G.defaut(key,d); vus.delete(K); montre(); }; maj.push(montre); } }
  /* autokey : la case du cadre de position quand il est là, sinon celle-ci */
  { const a=document.createElement('label'); a.className='gphAide'; a.innerHTML='<input type="checkbox"> Autokey (touche K) : changer une valeur pose une clé à l\'instant du viewer de l\'effet. Décoché : toute la courbe se décale.'; const ak=a.querySelector('input'); ak.onchange=()=>autokeySet(ak.checked); maj.push(()=>{ ak.checked=AUTOKEY; const h=!!p.querySelector('#posBox:not([hidden]) .pAuto'); if(a.hidden!==h) a.hidden=h; }); p.appendChild(a); }
  side.insertBefore(p,side.firstChild); side.classList.add('gphSel'); maj.forEach(q=>q()); p._t=setInterval(()=>maj.forEach(q=>q()),200); };
/* le panneau d'un event de la timeline */
G.dockEv=function(e){ if(dock&&dock._ev===e) return; const g=G.deEv(e,null), lab=(window.FXMAP&&FXMAP.eventLabels&&FXMAP.eventLabels[e.name])||e.name, tx=e.text||'', i=tx.indexOf(':');
  G.dock({ key:evCKey(e), nom:g&&g.nom, pr:g&&g.pr, outil:g&&g.outil, fxp:G.regl(g,e.on), ev:e, banque:e.name, titre:lab+' · '+mmss(e.on), desc:i>0?tx.slice(i+1).trim():tx }); };
/* un encart du journal vient d'être cliqué (goToFx a déjà fait la sélection) : event, ou animation de base d'une phase */
G.dockSel=function(x){ if(document.body.classList.contains('gphOn')||window.AMBI_LOCK) return; if(x.ev){ G.dockEv(x.ev); return; } if(!x.ckey||(dock&&!dock._ev&&dock._k===x.ckey)) return; const gr=G.deFx(x.fx), g=gr&&(gr.outil?gr.outil.def:G.etat.graphs[gr.nom]);
  G.dock({ key:x.ckey, nom:gr&&gr.nom, pr:gr&&gr.pr, outil:gr&&gr.outil, fxp:G.regl(gr,au.currentTime||0), ev:null, banque:x.name, titre:x.name, desc:(g&&g.d)||'' }); };
/* icône « paramètres » d'un encart du journal : sélectionne l'effet et ouvre le même panneau (un second clic le referme) */
G.reglages=function(x){ if(dock&&dock._k===x.ckey){ G.dockFerme(); return; } if(x.ev){ selEv=x.ev; selFx=null; G.dockEv(x.ev); return; } const m=x.ckey&&curveMeta(x.ckey); if(!m) return; selEv=null; selFx={ ckey:x.ckey, name:x.name, range:m.range, color:x.color, layer:x.layer }; G.dockSel(x); };
/* clic (sans glisser) sur un effet de la timeline : son panneau s'ouvre. Dès que l'effet n'est plus sélectionné (clic dans le vide, suppression, onglet Ambisonie), il se referme. */
{ let x0=null; addEventListener('pointerdown',e=>{ x0=e.target&&e.target.id==='tl'&&e.button===0&&!e.altKey?e.clientX:null; },true);
  addEventListener('pointerup',e=>{ const x=x0; x0=null; if(x===null||Math.abs(e.clientX-x)>=4) return; setTimeout(()=>{ if(selEv&&EV.includes(selEv)&&!window.AMBI_LOCK&&!document.body.classList.contains('gphOn')) G.dockEv(selEv); },0); });
  setInterval(()=>{ if(!dock) return; const ok=dock._ev?(selEv===dock._ev&&EV.includes(dock._ev)):!!(selFx&&selFx.ckey===dock._k); if(!ok||window.AMBI_LOCK) G.dockFerme(); },200); }
addEventListener('keydown',ev=>{ if(ev.key==='Escape'){ for(const id of ['gphCle','gphPar']){ const o=document.getElementById(id); if(o) o.remove(); } G.dockFerme(); } });
addEventListener('pointerdown',ev=>{ for(const id of ['gphCle','gphPar']){ const o=document.getElementById(id); if(o&&!o.contains(ev.target)&&!(ev.target.closest&&ev.target.closest('.chipR,#tl'))) o.remove(); } },true);

/* ce qui ne va pas dans les animations nodales du mix, en phrases (fenêtre « Points à vérifier » et contrôle des phases) */
G.soucis=function(){ const L=[]; if(G.errFichier) L.push(G.errFichier); for(const nom in G.errs) L.push('Animation nodale « '+nom+' » non chargée : '+G.errs[nom].slice(0,3).join(' ; ')+(G.errs[nom].length>3?' ; …':'')+' (à corriger dans l\'onglet GRAPH).'); return L; };

/* publication d'une phase : les animations nodales qu'elle emploie (et les briques du mix dont elles ont besoin) partent avec elle ; à la récupération, elles remplacent celles du même nom */
function utilises(noms){ const g={}, b={}, vu=new Set();
  const brq=(gr,prof)=>{ if(!gr||!gr.nodes||prof>8) return; for(const id in gr.nodes){ const nd=gr.nodes[id]; if(!nd) continue; if(nd.t==='grp') brq(nd.g,prof+1); else if(has(G.etat.briques,nd.t)){ if(!has(b,nd.t)){ b[nd.t]=G.etat.briques[nd.t]; brq(b[nd.t].g,prof+1); } } else if(nd.t==='effet'&&nd.o&&typeof nd.o.fx==='string') ajoute(nd.o.fx); } };
  const ajoute=nom=>{ if(vu.has(nom)||!has(G.etat.graphs,nom)) return; vu.add(nom); g[nom]=G.etat.graphs[nom]; brq(g[nom],0); }; noms.forEach(ajoute); return Object.keys(g).length?{ graphs:g, briques:b }:null; }
G.pourPhase=function(p){ const noms=new Set(); for(const f of (p.fx||[]).concat(BASEADD.get(p.start)||[])) noms.add(f.n); for(const e of EV) if(!e.auto&&e.on>=p.start-1e-6&&e.on<p.end-1e-6) for(const f of e.fx||[]) noms.add(f.n); const u=utilises([...noms]); return u?{ graphs:u }:null; };
G.recoit=function(o){ o=norme(o); let n=0; for(const sec of ['graphs','briques']) for(const k in o[sec]){ G.etat[sec][k]=o[sec][k]; n++; } if(!n) return null; inscrit(); const body=JSON.stringify(G.etat,null,1); G.txt=body; return body; };

/* ---------- 6. L'accès pour une IA ou un script (le même langage que l'onglet GRAPH) ---------- */
G.liste=()=>Object.keys(G.etat.graphs).map(nom=>({ nom, d:G.etat.graphs[nom].d||'', ok:!G.errs[nom], erreurs:G.errs[nom]||[], parametres:(G.etat.graphs[nom].ins||[]).map(p=>p.id) }));
G.lis=nom=>has(G.etat.graphs,nom)?JSON.parse(JSON.stringify(G.etat.graphs[nom])):null;
G.verifie=def=>G.check(def,{ briques:G.etat.briques });
/* écrit (crée ou remplace) une animation : refusée si elle ne passe pas le contrôle, pour qu'un graphe faux n'arrive jamais dans le mix */
G.ecris=function(nom,def,opts){ const e=G.nomLibre(nom,nom); if(e) return { ok:false, errs:[e], warns:[] }; def=G.synchro(JSON.parse(JSON.stringify(def)),G.etat.briques); const r=G.verifie(def); if(!r.ok&&!(opts&&opts.brouillon)) return r; G.etat.graphs[nom]=def; if(G.sansPlace(G.etat.graphs[nom])) G.range(G.etat.graphs[nom],G.etat.briques);   /* graphe écrit sans positions : on le range */ sale.add('graphs:'+nom); inscrit(); G.sauve(); return r; };
G.supprime=function(nom){ if(!has(G.etat.graphs,nom)) return false; delete G.etat.graphs[nom]; sale.add('graphs:'+nom); inscrit(); G.sauve(); return true; };
G.renomme=function(a,b){ const e=G.nomLibre(b,a); if(e) return e; if(!has(G.etat.graphs,a)||a===b) return ''; const o={}; for(const k in G.etat.graphs) o[k===a?b:k]=G.etat.graphs[k]; G.etat.graphs=o; sale.add('graphs:'+a); sale.add('graphs:'+b); inscrit(); G.sauve(); return ''; };
/* enregistrer un combo comme brique réutilisable du mix (elle apparaît dans la palette) */
G.ecrisBrique=function(nom,b){ const e=G.nomOk(nom); if(e) return e; if(has(G.etat.graphs,nom)||nomPris(nom)) return 'ce nom est déjà pris'; G.etat.briques[nom]=JSON.parse(JSON.stringify(b)); if(G.etat.briques[nom]&&typeof G.etat.briques[nom]==='object') G.synchro(G.etat.briques[nom].g,G.etat.briques,true); sale.add('briques:'+nom); inscrit(); G.sauve(); return ''; };
G.supprimeBrique=function(nom){ if(!has(G.etat.briques,nom)) return false; delete G.etat.briques[nom]; sale.add('briques:'+nom); inscrit(); G.sauve(); return true; };
/* ---------- RÈGLE (version 4.0) : toute animation a son graphe ----------
   versionDe(nom) dit où est le graphe d'un effet : lui-même s'il est nodal ; sinon sa version en nœuds dans ce mix, si elle a déjà été faite (champ « de » du graphe = l'effet d'origine).
   grapheDe(nom) la crée au besoin : depuis la bibliothèque convertie quand l'effet y est (de vrais nœuds, même rendu) ; sinon l'effet d'origine devient le code d'une brique « Prompt » (son texte = sa description),
   avec son niveau exposé : même rendu, et re-promptable. L'effet d'origine n'est jamais modifié. */
G.nomAuto=function(k){ const b=k.replace(/ \(event\)$/,''); for(let i=1;i<30;i++){ const sf=' G'+(i>1?i:''), nom=b.slice(0,18-sf.length).trim()+sf; if(!G.nomLibre(nom)) return nom; } return ''; };
G.versionDe=function(nom){ if(has(G.etat.graphs,nom)) return { nom, genre:'nodal', cle:null }; const dj=Object.keys(G.etat.graphs).find(k=>G.etat.graphs[k]&&G.etat.graphs[k].de===nom)||null, B=G.BIBLIO||{}, fxn=has(TOOL_LIB,nom)&&TOOL_LIB[nom].fx&&TOOL_LIB[nom].fx.n, cle=has(TOOL_LIB,nom)&&has(B,nom+' (event)')?nom+' (event)':has(B,nom)?nom:(fxn&&Object.keys(B).find(k=>B[k].rem&&B[k].rem.fx===fxn))||null; return { nom:dj, genre:cle?'converti':'enveloppe', cle }; };
G.grapheDe=function(nom){ const v=G.versionDe(nom); if(v.nom) return v.nom; const neuf=G.nomAuto(nom); if(!neuf) return null; let def=null;
  if(v.cle) def=G.biblio(v.cle);
  else { const src=evLibEvent(nom,0); if(!src) return null; const rang=(cle,L)=>{ try{ const k=Object.keys(EVCLAS).find(q=>EVCLAS[q].cle===cle); return k?evListes(nom,k).filter(c=>L.includes(c)):[]; }catch(e){ return []; } };
    const d=String(src.text||'').replace(nom+' : ','').trim().slice(0,150);
    def={ d:(d||'Effet « '+nom+' ».').replace(/\.?$/,'.')+' Animation « full IA » : elle tient dans une brique Prompt.', span:Math.min(600,Math.max(.1,+(src.span||4).toFixed(2))), tail:Math.min(20,Math.max(0,+((src.dur||0)-(src.span||0)).toFixed(2))), cat:rang('__cats',G.THEMES), forme:rang('__forms',G.FORMES),
      ins:[{ id:'niveau', nom:'Niveau', def:1, min:0, max:2, pas:.01 }], nodes:{ prompt1:{ t:'prompt', o:{ texte:(d||nom).slice(0,600), fx:nom }, v:{ niveau:{ in:'niveau' } } }, sortie1:{ t:'sortie', v:{ entree:0, fin:0 } } }, links:[['prompt1','c','sortie1','couleur']] }; }
  if(!def) return null; def.de=nom; const r=G.ecris(neuf,def); return r.ok?neuf:null; };
/* pose une animation sur la timeline, à l'instant t (par défaut l'instant de lecture), comme un glisser depuis la banque d'events */
G.pose=function(nom,t,duree){ if(!G.prog[nom]) return null; const src=evLibEvent(nom,0); if(!src) return null; const e=evAjoute(src,Math.max(0,+(t??au.currentTime??0).toFixed(2))); if(e&&duree>0){ try{ evRt(e); evSetSpan(e,duree*e.span0/(e.dur0||e.span0)); saveEvt(); }catch(x){} } return e; };
})(window.GRAPH=window.GRAPH||{});
