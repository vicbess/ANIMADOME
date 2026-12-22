/* Vue COMPARER (bouton à côté de Cinematic) : à gauche la version actuelle (dôme principal) ou une publication, à droite une publication précédente (dépôt des mix), sur la même lecture.
   La version publiée est recopiée dans mixes/<mix>/variants/ par serve.ps1 puis affichée par show.html?variant=…&embed=1.
   Les passages qui changent sont trouvés en dessinant les deux versions aux mêmes instants, et montrés sur la timeline. */
(function(){
  if(window.EMBED) return;
  const side=document.querySelector('.side'), tabs=side&&side.querySelector('.tabs'), stage=document.querySelector('.stage'); if(!tabs||!stage) return;
  const css=document.createElement('style'); document.head.appendChild(css);
  const C='body.cmpOn';
  css.textContent='#cmpWin,#cmpView,#cmpCur{display:none} body.cmpOn .stage{position:relative}'
    +'body.cmpOn #cmpCur{display:block;position:absolute;left:0;top:calc(var(--cmpB) + 12px);width:var(--cmpV);height:22px;line-height:18px;box-sizing:border-box;font-size:12px;text-align:center;padding:0 0 4px;white-space:nowrap;z-index:3;pointer-events:none}'
    +'#cmpCur #vsub{position:absolute;left:8px;top:1px;pointer-events:auto;z-index:7;display:flex;gap:2px;align-items:center;font-size:10px} #cmpCur #vsub[hidden]{display:none} #cmpCur #vsub .chip{font-size:9px!important;padding:0 5px!important;line-height:14px;min-height:0;margin:0} #cmpCur #vsub .vlab{display:none}'
    +'body.cmpOn #cmpWin{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;font-size:11px}'
    +'#cmpSel,#cmpSelL{max-width:70%;height:18px;text-overflow:ellipsis;pointer-events:auto;background:#1b1b26;color:#eee;border:1px solid var(--line);border-radius:6px;padding:0 4px;font-size:11px} #cmpWin .lbl{opacity:.7}'
    +'.cmpPick{position:relative;display:inline-block;height:18px;line-height:16px;box-sizing:border-box;padding:0 7px;background:#1b1b26;color:#eee;border:1px solid var(--line);border-radius:6px;font-size:11px;white-space:nowrap;pointer-events:auto} .cmpPick select#cmpSel,.cmpPick select#cmpSelL{position:absolute;left:0;top:0;width:100%!important;max-width:none!important;height:100%;opacity:0;cursor:pointer}'
    +'body.cmpOn #splitV,body.cmpOn #geoViewBtn,body.cmpOn #stemsBtn,body.cmpOn #stemList,body.cmpOn #fxBanner{display:none!important}'
    +'.cmpLf{position:absolute;left:0;top:var(--cmpT);width:var(--cmpW);height:var(--cmpD);border:0;pointer-events:none;z-index:2;background:#000} body.cmpOn:not(.cmp3d) .cmpLf{left:calc(var(--cmpW) * -.07);clip-path:var(--cmpCrop)}'   /* publication choisie à gauche : par-dessus le dôme principal */
    /* 2D : le dessin du dôme laisse du noir autour de lui ; le canvas déborde un peu en haut et en bas */
    +'body.cmpOn:not(.cmp3d) .stage .domewrap > #dome{align-self:flex-start!important;margin:0 0 0 calc(var(--cmpW) * -.07)!important;clip-path:var(--cmpCrop)}'
    +'body.cmpOn:not(.cmp3d) #cmpView iframe{margin:var(--cmpT) 0 0 calc(var(--cmpW) * -.07);clip-path:var(--cmpCrop)}'
    +'body.cmpOn.cmp3d #cmpView iframe{margin-top:var(--cmpT)} body.cmpOn.cmp3d #cmpView{cursor:grab}'
    +C+' .stage{gap:0!important}'
    +C+' .domewrap > .ovL{min-width:calc(var(--cmpV) * 2 / var(--ovz,1))!important;z-index:6}'
    +C+' .stage > .domewrap{flex:none!important;align-self:flex-start!important;height:var(--cmpH)!important;min-height:0!important;width:var(--cmpV)!important;box-shadow:none}'
    /* les deux cadres noirs : même taille, même hauteur, côte à côte */
    +C+' .stage > .domewrap,'+C+' #cmpView{border-radius:8px;background:linear-gradient(#000,#000) no-repeat 0 var(--cmpB) / 100% calc(var(--cmpH) - var(--cmpB))!important}'
    +C+' .stage > .domewrap{border-radius:8px 0 0 8px!important} '+C+' #cmpView{border-radius:0 8px 8px 0!important}'
    +C+' .stage .domewrap > #dome{width:var(--cmpW)!important;height:var(--cmpD)!important;min-height:0!important;max-width:none!important}'
    +C+' .domewrap > #ambiBar,'+C+' .domewrap > #pickTip,'+C+' .domewrap > .f5Hint,'+C+' .domewrap > .geoOv{display:none!important}'
    +C+' #cmpView{display:block;flex:none;width:var(--cmpV);height:var(--cmpH);overflow:hidden;align-self:flex-start;margin:0 10px 0 0;position:relative;z-index:2;cursor:pointer;touch-action:none;user-select:none} #cmpName{position:absolute;left:0;top:calc(var(--cmpB) + 12px);width:100%;height:22px;z-index:3;display:flex;align-items:flex-end;justify-content:center;font-size:12px;padding-bottom:4px;box-sizing:border-box;white-space:nowrap;overflow:hidden} #cmpView iframe{pointer-events:none;display:block;border:0;width:var(--cmpW);height:var(--cmpD);background:#000}'
    +C+' .rightcol{flex:1 1 0!important;width:auto!important;min-width:0!important} '+C+' .tabs{gap:2px} '+C+' .tabs .tab{font-size:10px!important;letter-spacing:0;padding-left:1px;padding-right:1px}'
    +C+' .timerow .bar{flex-wrap:wrap!important;justify-content:center;row-gap:4px}'
    +C+' #phHead #phBtns .chip{white-space:normal;flex:0 1 auto;min-width:0;padding-left:8px;padding-right:8px;font-size:10px;line-height:1.15;border-radius:9px}'   /* colonne étroite : deux lignes lisibles plutôt qu'une ligne minuscule */
    +'@media (max-width:820px){'+C+' .stage{flex-direction:row!important;flex-wrap:wrap} '+C+' #cmpView{margin:0} '+C+' .rightcol{flex:1 0 100%!important;margin-top:8px}}';
  const view=document.createElement('div'); view.id='cmpView'; view.innerHTML='<div id="cmpName"></div>'; document.querySelector('.domewrap').after(view);
  const cur=document.createElement('div'); cur.id='cmpCur'; const vsub=document.getElementById('vsub'), vhome=document.createComment('vsub'); { const d=document.getElementById('dome'); d.parentElement.insertBefore(cur,d); }
  if(window.DOME_SCRUB) DOME_SCRUB(view);
  const win=document.createElement('div'); win.id='cmpWin'; document.querySelector('.domewrap > .ovL').appendChild(win);
  win.innerHTML='<span class="lbl" id="cmpPhLab"></span>';
  const $=s=>win.querySelector(s), name=view.querySelector('#cmpName'), sel=document.createElement('select'); sel.id='cmpSel'; sel.title='Publication ou sauvegarde à comparer'; name.appendChild(sel);
  const selL=document.createElement('select'); selL.id='cmpSelL'; selL.title='Version affichée à gauche'; cur.appendChild(selL);
  for(const el of [sel,selL]) for(const t of ['pointerdown','pointerup','click','wheel']) el.addEventListener(t,e=>e.stopPropagation());   /* choisir ne lance pas la lecture */
  /* fermé : libellé court (« Actuelle » ou date et heure) ; la liste déroulée garde les noms complets (le vrai sélecteur, transparent, est posé par-dessus) */
  const pick=el=>{ const box=document.createElement('span'), txt=document.createElement('span'); box.className='cmpPick'; el.before(box); box.append(txt,el); el.cmpTxt=txt; };
  pick(sel); pick(selL);
  const btn=document.createElement('button'); btn.id='bCmp'; btn.textContent='Comparer'; btn.title='Comparer l’actuelle avec une publication ou une sauvegarde, côte à côte';
  { const c=document.getElementById('bCine')||document.getElementById('b3d'); btn.className=c.className.replace(/\bon\b/,'').trim(); c.before(btn); }
  let on=false, want=sessionStorage.getItem('animadome_cmpOpen'), wantL=sessionStorage.getItem('animadome_cmpLeft'), list=[], frameL=null, frame=null, shown='', spans=null, done=false, pct=null, run=0;
  const isOpen=()=>on;
  const call=async q=>{ try{ const r=await fetch('/api/anim-versions?mix='+encodeURIComponent(MIX.slug)+'&'+q,{ method:'POST', headers:{ 'X-Animadome':'1' } }).then(x=>x.text()); return r[0]==='['?JSON.parse(r):/^KO/.test(r)?r:''; }catch(e){ return 'KO serveur injoignable'; } };
  const say=t=>{ $('#cmpPhLab').textContent=t; };
  /* publications (git-…), sauvegardes nommées et sauvegardes automatiques (sauv-…) ; « publiee » double la dernière publication */
  const pub=n=>n.startsWith('git-'), quand=d=>d.slice(6,8)+'/'+d.slice(4,6)+' à '+d.slice(8,10)+':'+d.slice(10,12);
  const label=n=>{ const v=list.find(x=>x.name===n); if(!v||!v.d) return n; return pub(n)?'Publiée le '+quand(v.d):'Sauvegarde du '+quand(v.d)+' · '+n.replace(/^sauv-/,'').replace(/(-\d{8}(-?\d{4,6})?|-\d{10,})$/,''); };
  const short=n=>{ const v=list.find(x=>x.name===n); return v&&v.d?(pub(n)?'':'Sauv. ')+quand(v.d):n; };
  const options=el=>{ for(const [titre,L] of [['Publications',list.filter(v=>pub(v.name))],['Sauvegardes',list.filter(v=>!pub(v.name))]]){ if(!L.length) continue; const g=document.createElement('optgroup'); g.label=titre; L.forEach(v=>{ const o=document.createElement('option'); o.value=v.name; o.textContent=label(v.name)+(v.msg?' · '+v.msg:''); g.appendChild(o); }); el.appendChild(g); } };
  const faces=()=>{ for(const el of [sel,selL]) el.cmpTxt.textContent=(el.value?short(el.value):el===selL?'Actuelle':'—')+' ▾'; };
  function fill(r){ if(!Array.isArray(r)){ say('⚠ '+(r?String(r).replace(/^KO /,''):'ferme et relance Animadôme (serveur à mettre à jour)')); return; }
    list=r.filter(v=>v.name!=='publiee').sort((a,b)=>pub(b.name)-pub(a.name)||b.d.localeCompare(a.d)); const keep=want||sel.value; want=null; sel.textContent='';
    options(sel);
    if(!list.length){ say('Ni publication ni sauvegarde à comparer.'); return; }
    const keepL=wantL!==null?wantL:selL.value; wantL=null; selL.textContent=''; { const o=document.createElement('option'); o.value=''; o.textContent='Version actuelle'; selL.appendChild(o); } options(selL); if(list.some(v=>v.name===keepL)) selL.value=keepL;
    if(list.some(v=>v.name===keep)) sel.value=keep; show(); }
  /* tailles : les deux dômes identiques et collés, le panneau garde au moins 470 px */
  const dome=()=>document.getElementById('dome');
  function fit(){ if(!isOpen()) return; const w=document.querySelector('.domewrap'), ov=w.querySelector(':scope > .ovL'), B=ov?Math.ceil(ov.getBoundingClientRect().height):26, r=document.body.style;
    r.setProperty('--cmpB',B+'px');
    const k=document.getElementById('keys'), sb=stage.getBoundingClientRect(), below=k?k.getBoundingClientRect().bottom-sb.bottom:120, col=document.querySelector('.rightcol');
    if(innerWidth<=820){ narrow(B,col); return; }
    const H=Math.floor(Math.max(250,innerHeight-(sb.top+scrollY)-below-10)); stage.style.height=H+'px'; if(col){ col.style.height=H+'px'; col.style.minHeight='0'; }   /* hauteur prise sur la fenêtre, pas sur les dômes */
    r.setProperty('--cmpH',H+'px'); const avail=Math.max(200,H-B), hMax=view3d?avail:avail/.93;
    const W=Math.floor(Math.max(220,Math.min(hMax*874/836,(stage.clientWidth-22-360)/(view3d?2:1.72))));
    r.setProperty('--cmpW',W+'px'); const D=Math.round(W*836/874); r.setProperty('--cmpD',D+'px'); r.setProperty('--cmpV',Math.round(view3d?W:W*.86)+'px'); const T=dome().getBoundingClientRect().top-w.getBoundingClientRect().top; r.setProperty('--cmpT',T+'px'); r.setProperty('--cmpCrop','inset(0 '+(W*.07)+'px '+Math.max(0,T+D-H)+'px '+(W*.07)+'px)'); }
  /* fenêtre étroite : les deux dômes côte à côte sur toute la largeur, le panneau dessous */
  function narrow(B,col){ const r=document.body.style, V=Math.floor((stage.clientWidth-4)/2), W=Math.floor(view3d?V:V/.86), D=Math.round(W*836/874), T=dome().getBoundingClientRect().top-dome().closest('.domewrap').getBoundingClientRect().top;
    stage.style.height=''; if(col){ col.style.height=''; col.style.minHeight=''; } r.setProperty('--cmpW',W+'px'); r.setProperty('--cmpD',D+'px'); r.setProperty('--cmpV',V+'px'); r.setProperty('--cmpT',T+'px'); r.setProperty('--cmpH',Math.ceil(T+D)+'px'); r.setProperty('--cmpCrop','inset(0 '+(W*.07)+'px 0 '+(W*.07)+'px)'); }
  setInterval(fit,500); addEventListener('resize',fit);
  /* une copie de la page sur une publication ; « ready » quand elle peut dessiner */
  function mkFrame(v,parent,cls){ const f=document.createElement('iframe'); f.className=cls; f.style.opacity=0; const ready=new Promise(res=>f.addEventListener('load',()=>{ const d=f.contentDocument, st=d.createElement('style');
      st.textContent='html body:not(.cineOn) .domewrap > #dome{width:100vw!important;margin:0!important} html,body{overflow:hidden!important} body *{visibility:hidden!important} #dome,body.v3 #dome3d{visibility:visible!important;display:block!important;position:fixed!important;left:0!important;top:0!important;width:100vw!important;height:100vh!important;min-height:0!important;max-height:none!important;margin:0!important;object-fit:contain;background:#000;z-index:99999} body.v3 #dome{visibility:hidden!important} body.v3 #dome3d{z-index:100000} body.v3 #lbl3d{visibility:visible!important;position:fixed!important;left:0!important;top:0!important;width:100vw!important;height:100vh!important;z-index:100001!important}'; d.head.appendChild(st); f.style.opacity='';
      try{ f.contentWindow.eval('view3d=false; loopOn=false; eventView=false;'); d.getElementById('au').muted=true; }catch(e){}
      const w=f.contentWindow, t0=Date.now(), pret=()=>{ try{ if(w.phaseSigs&&w.phaseSigs().length||Date.now()-t0>30000){ setTimeout(res,1500); return; } }catch(e){} setTimeout(pret,250); }; setTimeout(pret,500); }));   /* scénario lu, puis le temps que l'ambisonie se charge */
    f.src='show.html?mix='+encodeURIComponent(MIX.slug)+'&variant='+encodeURIComponent(v)+'&embed=1'; parent.appendChild(f); return { f, ready }; }
  const drop=()=>{ for(const f of [frameL,frame]) if(f) f.remove(); frameL=frame=null; };
  const about=n=>{ const v=list.find(x=>x.name===n); return v?label(n)+(v.msg?'\n'+v.msg:'')+(v.who?' ('+v.who+')':''):'Version actuelle'; };
  async function show(){ faces(); const n=sel.value, l=selL.value, pair=l+'|'+n; if(!isOpen()||!n||pair===shown) return; shown=pair; const my=++run; spans=null; done=false; pct=null; drop(); say('');
    sel.title=about(n); selL.title=about(l); sessionStorage.setItem('animadome_cmpOpen',n); sessionStorage.setItem('animadome_cmpLeft',l);
    for(const v of l?[n,l]:[n]){ const r=await call('do=open&name='+v); if(my!==run) return; if(!Array.isArray(r)){ say('⚠ '+String(r).replace(/^KO /,'')); return; } }
    const R=mkFrame(n,view,'cmpRf'), L=l?mkFrame(l,document.querySelector('.domewrap'),'cmpLf'):null; frame=R.f; frameL=L&&L.f; fit();
    const k=await cacheKey(l,n), c=cached(k); if(my!==run) return; if(c){ spans=toSpans(c.hit); done=c.t>=DUR; phases(c.t<DUR?Math.round(100*c.t/DUR):null); }
    await Promise.all([R.ready,L&&L.ready]); if(my===run&&!done) scan(frameL,frame,my,k); }
  const STEP=1.5, STORE='animadome_cmpScan:'+MIX.slug+':';
  const toSpans=hit=>hit.reduce((L,x)=>{ const a=x-STEP/2, b=x+STEP/2, l=L[L.length-1]; if(l&&a-l[1]<.1) l[1]=b; else L.push([a,b]); return L; },[]);
  async function cacheKey(l,n){ const files=await Promise.all(['fxmap.js','layers.js','events-timing.json','descriptif.json','ambisonie/reglages.json',...(l?['variants/'+l+'/fxmap.js','variants/'+l+'/layers.js']:[]),'variants/'+n+'/fxmap.js','variants/'+n+'/layers.js'].map(p=>read(p).catch(()=>null)));
    let h=5381; const s=files.join('\u0001')+[...document.scripts].reduce((n,x)=>n+x.textContent.length,0)+STEP; for(let i=0;i<s.length;i++) h=(h*33^s.charCodeAt(i))>>>0; return { n:(l?l+'|':'')+n, sig:h }; }
  const cached=k=>{ try{ const c=JSON.parse(localStorage.getItem(STORE+k.n)); return c&&c.sig===k.sig?c:null; }catch(e){ return null; } };
  /* les deux versions dessinées aux mêmes instants (toutes les 2,5 s), par petits paquets : où l'image diffère, le passage est marqué */
  /* résultats gardés par paire de phases (signatures de chaque côté) : une phase inchangée n'est jamais recalculée, quelle que soit la sauvegarde comparée */
  const POOL='animadome_cmpPool:'+MIX.slug, pool=()=>{ try{ return JSON.parse(localStorage.getItem(POOL))||{}; }catch(e){ return {}; } };
  let codeH=''; const code=()=>{ if(!codeH){ let h=5381; for(const x of document.scripts) for(let i=0,s=x.textContent;i<s.length;i++) h=(h*33^s.charCodeAt(i))>>>0; codeH=h.toString(36); } return codeH; };   /* le moteur a changé : tout est à recalculer */
  function scan(fl,f,my,key){ const LW=fl?fl.contentWindow:window, W=f.contentWindow, hit=[], T=[]; let n=0, P=pool(), neuf={};
    const A=LW.phaseSigs?LW.phaseSigs():[], B=W.phaseSigs?W.phaseSigs():[], at=(L,t)=>{ const p=L.find(p=>t>=p.start&&t<p.end); return p?p.sig:null; };
    const parts=new Map(); let total=0;
    for(let t=STEP/2;t<DUR;t+=STEP){ total++; const a=at(A,t), b=at(B,t), k=a&&b?code()+'/'+a+'/'+b:''; if(k&&P[k]){ if(!neuf[k]){ neuf[k]=P[k]; hit.push(...P[k]); } continue; } T.push([t,k]); if(k){ if(!parts.has(k)) parts.set(k,{ reste:0, hit:[] }); parts.get(k).reste++; } }
    window.CMP_STAT={ total, calcules:T.length };
    const range=()=>{ try{ const q=Object.assign({},P); for(const k in neuf){ delete q[k]; q[k]=neuf[k]; } const K=Object.keys(q); K.slice(0,Math.max(0,K.length-600)).forEach(k=>delete q[k]); P=q; localStorage.setItem(POOL,JSON.stringify(q)); }catch(e){} };
    const lit=(x,i)=>{ const m=Math.max(x[i],x[i+1],x[i+2],1); return [Math.max(0,x[i])/m,Math.max(0,x[i+1])/m,Math.max(0,x[i+2])/m]; };   /* comme à l'écran : ramené à 1 */
    const differs=(a,b)=>{ let n=0; for(let i=0;i<a.length;i+=3){ const x=lit(a,i), y=lit(b,i); if(Math.abs(x[0]-y[0])>.1||Math.abs(x[1]-y[1])>.1||Math.abs(x[2]-y[2])>.1){ if(++n>=a.length/1000) return true; } } return false; };
    let frais=false; const chunk=()=>{ if(my!==run||!isOpen()||!W||!W.domeLeds) return; const end=performance.now()+40;
      for(const x of [LW,W]) if(x!==window&&x.VIEWOPT) x.VIEWOPT.set(VIEWOPT.get());   /* même nombre de LEDs des deux côtés */
      try{ while(n<T.length&&performance.now()<end){ const [t,k]=T[n++], d=differs(LW.domeLeds(t),W.domeLeds(t)), p=k&&parts.get(k); if(d) hit.push(t); if(p){ if(d) p.hit.push(t); if(!--p.reste){ neuf[k]=p.hit; frais=true; } } } }
      catch(e){ say('Recherche des passages modifiés impossible : '+e.message); return; }
      finally{ try{ renderDome(au.currentTime||0); }catch(e){} }
      hit.sort((a,b)=>a-b); spans=toSpans(hit); done=n>=T.length; window.CMP_STAT.fini=done; if(frais||done){ frais=false; range(); } if(done) try{ localStorage.setItem(STORE+key.n,JSON.stringify({ sig:key.sig, t:DUR, hit })); }catch(e){} phases(done?null:Math.round(100*n/T.length));
      if(!done) setTimeout(chunk,10); };
    chunk(); }
  function phases(p){ pct=p; say(''); }
  /* timeline de COMPARER : la barre des phases et les passages qui ont changé (en vert), rien d'autre ; un clic ne fait que déplacer la lecture */
  const snap=document.createElement('canvas'); window.CMP_BAR=x=>{ if(!isOpen()) return; const w=x.canvas.width, h=18+BAR_H(); if(snap.width!==w||snap.height!==h){ snap.width=w; snap.height=h; } const g=snap.getContext('2d'); g.clearRect(0,0,w,h); g.drawImage(x.canvas,0,0,w,h,0,0,w,h); };
  window.CMP_TL=(x,X,w,top,base)=>{ if(!isOpen()) return; x.save(); x.fillStyle='#000'; x.fillRect(0,18+BAR_H(),w,x.canvas.height-18-BAR_H()); x.clearRect(0,0,w,18+BAR_H()); x.fillRect(0,0,w,18+BAR_H()); x.drawImage(snap,0,0); x.fillStyle='#14141c'; x.fillRect(Math.max(0,X(0)),top,Math.min(w,X(DUR))-Math.max(0,X(0)),base-top);
    if(spans){ x.fillStyle='#39ff88'; spans.forEach(s=>{ const a=Math.max(0,X(s[0])), b=Math.min(w,X(s[1])); if(b>a) x.fillRect(a,top+BAR_H()+2,Math.max(2,b-a),base-top-BAR_H()-2); }); }
    /* deux barres de couleurs : l'actuelle (au-dessus) et la publication (dessous) */
    const h=BAR_H(), x0=X(0), x1=X(DUR), cols=f=>f&&f.contentWindow&&f.contentWindow.TIMECOLS&&f.contentWindow.TIMECOLS();
    const band=(T,y)=>{ if(!T) return; const g=x.createLinearGradient(x0,0,Math.max(x0+1,x1),0); T.cols.forEach((c,k)=>g.addColorStop(Math.min(1,(k+.5)/T.n),'rgb('+c[0]+','+c[1]+','+c[2]+')')); x.fillStyle=g; x.fillRect(Math.max(0,x0),y,Math.min(w,x1)-Math.max(0,x0),h-2); };
    band(cols(frameL),19); band(cols(frame),top+2); if(frameL){ x.fillStyle='#000a'; PH.forEach(p=>{ const a=X(p.start); if(a>0&&a<w) x.fillRect(a,18,1,h); }); }
    x.font='10px system-ui'; x.textAlign='left'; [[selL.value?short(selL.value):'actuelle',18],[selL.value||!pub(sel.value)?short(sel.value):'publiée',top+2]].forEach(([s,y])=>{ x.fillStyle='#000c'; x.fillRect(2,y+1,x.measureText(s).width+8,13); x.fillStyle='#fff'; x.fillText(s,6,y+11); });
    x.fillStyle='#000a'; PH.forEach(p=>{ const a=X(p.start); if(a>0&&a<w) x.fillRect(a,top,1,base-top); });
    { const show=(!done||!spans||!spans.length)&&!$('#cmpPhLab').textContent, fini=spans&&done, t=fini?'Aucun passage modifié':'Recherche des passages modifiés…'+(pct!==null?' '+pct+' %':'');   /* sous les deux barres de couleurs, centré */
      if(show){ x.font='bold 12px system-ui'; x.textAlign='center'; x.textBaseline='middle'; const cx=w/2, y0=top+BAR_H()+2, cy=y0+(base-y0)/2, tw=x.measureText(t).width+14; x.fillStyle='#000d'; x.fillRect(cx-tw/2,cy-8,tw,16); x.fillStyle=fini?'#c8c8d4':'#ff3b3b'; x.fillText(t,cx,cy+.5); x.textBaseline='alphabetic'; } } x.restore(); };
  { const tl=document.getElementById('tl'), host=tl.parentElement; let drag=false, menu=false;   /* menu : clic sur la barre « actuelle » (menu de la phase), laissé à la page */
    const seek=e=>{ const r=tl.getBoundingClientRect(); au.currentTime=Math.max(0,Math.min(DUR-.1,VW0+Math.min(1,Math.max(0,(e.clientX-r.left)/r.width))*(VW1-VW0))); };
    for(const type of ['pointerdown','pointermove','pointerup','pointercancel','mousedown','click','dblclick','contextmenu']) host.addEventListener(type,e=>{ if(!isOpen()||e.target!==tl) return;
      if(type==='pointerdown'){ const r=tl.getBoundingClientRect(), y=(e.clientY-r.top)*tl.height/r.height; menu=!selL.value&&e.button===0&&!e.altKey&&!e.shiftKey&&y>=14&&y<=32; }
      if(menu){ if(type==='pointerup'||type==='pointercancel') setTimeout(()=>{ menu=false; },0); return; }
      e.stopPropagation(); e.preventDefault();
      if(type==='pointerdown'&&e.button===0){ drag=true; try{ tl.setPointerCapture(e.pointerId); }catch(x){} seek(e); } else if(type==='pointermove'){ tl.title=''; tl.style.cursor='pointer'; if(drag) seek(e); } else if(type==='pointerup'||type==='pointercancel') drag=false; },true); }
  for(const el of [sel,selL]) el.onchange=()=>{ el.blur(); show(); };
  const read=async p=>{ const r=await fetch(window.mixPath(p)+'?'+Date.now(),{cache:'no-store'}); return r.ok?r.text():null; };
  { const again=sessionStorage.getItem('animadome_cmpOpen'); if(again){   /* onglet rouvert après F5 */ setTimeout(open,2500); } }
  function shut(){ if(!on) return; on=false; vhome.replaceWith(vsub); sessionStorage.removeItem('animadome_cmpOpen'); sessionStorage.removeItem('animadome_cmpLeft'); document.body.classList.remove('cmpOn'); stage.style.height=''; { const c=document.querySelector('.rightcol'); if(c){ c.style.height=''; c.style.minHeight=''; } } btn.classList.remove('on'); run++; spans=null; drop(); shown=''; dispatchEvent(new Event('resize')); }
  async function open(){ if(document.body.classList.contains('ambiTab')){ const d=document.getElementById('tabDesc'); if(d) d.click(); }
    if(cineOn) cineSet(false); if(geoView) document.getElementById('b2d').click();   /* 2D ou 3D seulement */
    on=true; vsub.before(vhome); cur.appendChild(vsub); document.body.classList.add('cmpOn'); document.body.classList.toggle('cmp3d',view3d); btn.classList.add('on'); fit(); dispatchEvent(new Event('resize')); fill(await call('do=list')); }
  btn.onclick=()=>{ btn.blur(); if(on) shut(); else open(); };
  /* GéoLists, Cinematic (bouton ou raccourci) ou Ambisonie : on quitte COMPARER */
  /* titre de phase sur une seule ligne (la colonne est étroite) : la taille diminue jusqu'à ce que numéro, timing et nom tiennent */
  { const st=document.createElement('style'); st.textContent='body.cmpOn #phHead{margin-bottom:.2em} body.cmpOn #phHead #phMixTxt{font-size:var(--phF,17px)!important;display:block;white-space:nowrap!important;overflow:hidden;text-overflow:ellipsis} body.cmpOn #phHead #phMixTxt *{display:inline!important;white-space:nowrap!important} body.cmpOn #phHead #phMixTxt .phNm{margin-left:10px}'; document.head.appendChild(st);
    const t=document.getElementById('phMixTxt'); let vu='';
    /* taille passée par une variable CSS (!important) : l'ajustement automatique de la page réécrit style.fontSize */
    setInterval(()=>{ const n=t.querySelector('.phNm'), k=on?t.textContent+'|'+t.clientWidth:''; if(k===vu||!n||(on&&!t.clientWidth)) return; vu=k; if(!on) return; let f=17; const set=()=>document.body.style.setProperty('--phF',f+'px'); set();
      while(f>9&&n.getBoundingClientRect().right>t.getBoundingClientRect().right-.5){ f-=.5; set(); } },200); }
  setInterval(()=>{ if(on&&(cineOn||geoView||document.body.classList.contains('ambiTab'))) shut(); },200);   /* onglet Ambisonie : on quitte aussi */
  /* la copie suit la lecture de la page : le temps lui est imposé à chaque image */
  (function sync(){ const on=isOpen();
    if(on&&document.body.classList.contains('cmp3d')!==view3d){ document.body.classList.toggle('cmp3d',view3d); fit(); dispatchEvent(new Event('resize')); }
    for(const f of [frameL,frame]){ const W=f&&f.contentWindow; if(!W) continue; W.CINE_T=au.currentTime||0; if(W.VIEWOPT&&W.document.body) W.VIEWOPT.set(VIEWOPT.get()); if(W.VIEW3&&W.document.body){ W.VIEW3.set(VIEW3.get()); W.document.body.classList.toggle('v3',view3d); } } requestAnimationFrame(sync); })();
  /* en 3D : glisser sur l'un ou l'autre dôme tourne la caméra des deux, un clic sans glisser = lecture / pause */
  { const c3=document.getElementById('dome3d'); let p=null;
    const down=e=>{ if(isOpen()&&view3d&&e.button===0) p={ x:e.clientX, y:e.clientY }; };
    const up=e=>{ if(p&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<4){ if(au.paused) au.play().catch(()=>{}); else au.pause(); } p=null; };
    for(const el of [c3,view]){ el.addEventListener('pointerdown',down); el.addEventListener('pointerup',up); }
    const relay=e=>{ if(!isOpen()||!view3d) return; if(e.type==='wheel') e.preventDefault(); if(e.type==='pointerdown') try{ view.setPointerCapture(e.pointerId); }catch(x){} c3.dispatchEvent(new (e.constructor)(e.type,{ clientX:e.clientX, clientY:e.clientY, button:e.button, pointerId:e.pointerId, deltaY:e.deltaY, cancelable:true })); };
    for(const t of ['pointerdown','pointermove','pointerup','pointercancel']) view.addEventListener(t,relay); view.addEventListener('wheel',relay,{ passive:false }); }
})();
