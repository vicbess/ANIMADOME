/* Contrôle d'une phase pour l'IA de la page (« Créer l'anim de la phase », « Clean anim/transitions de phase »).
   Chargé par show.html?mix=…&controle=<jeton>&phase=<début en s>, que serve.ps1 ouvre dans un navigateur invisible : dessine trois planches d'images, mesure la phase et envoie le tout au serveur (/api/controle).
   Planches : histoire (20 instants du début à la fin), gestes (4 moments, 8 images toutes les 0,2 s), transitions (10 images autour du début, 10 autour de la fin). */
(async function(){
  const send=(name,body)=>fetch('/api/controle?id='+window.CTRL_ID+'&name='+name,{method:'POST',headers:{'X-Animadome':'1'},body});
  try{
    await new Promise((ok,ko)=>{ const s=document.createElement('script'); s.src='/tools/planche.js'; s.onload=ok; s.onerror=ko; document.head.appendChild(s); });
    const st=+(new URLSearchParams(location.search).get('phase')||0), P=PH.find(p=>Math.abs(p.start-st)<.6); if(!P) throw new Error('phase introuvable : '+st);
    const D=P.end-P.start, end=PH[PH.length-1].end, sec=t=>Math.floor(t/60)+':'+(t%60).toFixed(1).padStart(4,'0'), K=BT.kick, near=(t,d)=>{ let b=null; for(const x of K) if(Math.abs(x-t)<d&&(b===null||Math.abs(x-t)<Math.abs(b-t))) b=x; return b===null?t:b+AVL+.06; };
    const sheet=async(name,T,cols,W,H)=>{ svSheet(T.map(t=>[Math.max(0,Math.min(end-.05,t)),'+']),cols,W,H); await send(name,document.getElementById('svS').toDataURL('image/png').split(',')[1]); };
    const H20=Array.from({length:20},(_,i)=>{ const t=P.start+(i+.5)/20*D; return i%2?Math.min(P.end-.05,near(t,D/45)):t; });
    await sheet('histoire',H20,5,1250,1000);
    const g=[]; for(const u of [.1,.4,.65,.9]) for(let k=0;k<8;k++) g.push(near(P.start+u*D,1)+k*.2); await sheet('gestes',g,8,1520,760);
    const tr=[-8,-5,-3,-1.5,-.5,.5,1.5,3,5,8]; await sheet('transitions',[...tr.map(d=>P.start+d),...tr.map(d=>P.end+d)],5,1250,1000);
    /* mesures */
    const fam=h=>h<20||h>=345?'rouge':h<42?'orange':h<70?'jaune':h<165?'vert':h<200?'cyan':h<262?'bleu':h<320?'violet':'rose';
    const lire=t=>{ computeBuf(Math.max(0,Math.min(end-.05,t))); let s=0,n=0; const C={}; for(const L of LED){ const r=Math.min(1,buf[3*L.id]),v=Math.min(1,buf[3*L.id+1]),b=Math.min(1,buf[3*L.id+2]),mx=Math.max(r,v,b),d=mx-Math.min(r,v,b); s+=mx; if(mx<.02) n++; if(mx<.08) continue; let k='blanc / gris'; if(d>=.12*mx){ let h=mx===r?((v-b)/d+(v<b?6:0)):mx===v?((b-r)/d+2):((r-v)/d+4); k=fam(h*60); } C[k]=(C[k]||0)+mx; } return { l:s/LED.length, n:n/LED.length, C }; };
    const moy=T=>{ let l=0,n=0; const C={}; for(const t of T){ const x=lire(t); l+=x.l; n+=x.n; for(const k in x.C) C[k]=(C[k]||0)+x.C[k]; } const tot=Object.values(C).reduce((a,b)=>a+b,0)||1; return 'lumière '+(l/T.length).toFixed(3)+', noir '+Math.round(100*n/T.length)+' %, couleurs : '+(Object.entries(C).sort((a,b)=>b[1]-a[1]).filter(([,v])=>v/tot>.03).map(([k,v])=>k+' '+Math.round(100*v/tot)+' %').join(', ')||'aucune'); };
    const suite=(a,b,n)=>Array.from({length:n},(_,i)=>a+(i+.5)/n*(b-a)), L=['PHASE '+phLab(PH.indexOf(P))+' « '+P.title+' » '+sec(P.start)+' → '+sec(P.end)];
    L.push('Phase entière : '+moy(suite(P.start,P.end,60))); for(let q=0;q<4;q++) L.push('  quart '+(q+1)+' ('+sec(P.start+q*D/4)+') : '+moy(suite(P.start+q*D/4,P.start+(q+1)*D/4,24)));
    const bord=(nom,T)=>{ if(T<=.1||T>=end-.1){ L.push(nom+' : bord du mix.'); return; } L.push(nom+' ('+sec(T)+') : 4 s avant : '+moy(suite(T-4,T,16))); L.push('    4 s après : '+moy(suite(T,T+4,16)));
      const X=[]; for(let t=T-6;t<T+6;t+=.25) X.push([t,lire(t).l]); const lis=X.map((x,i)=>{ let s=0,c=0; for(let k=Math.max(0,i-2);k<=Math.min(X.length-1,i+2);k++){ s+=X[k][1]; c++; } return s/c; }); let best=0,at=T; for(let i=3;i<lis.length;i++){ const d=Math.abs(lis[i]-lis[i-3])/Math.max(.05,Math.max(lis[i],lis[i-3])); if(d>best){ best=d; at=X[i][0]-.4; } }
      const coup=BT.kick.some((x,i)=>Math.abs(x-at)<.5&&(BT.kickS?BT.kickS[i]:1)>=.9); L.push('    plus grand saut de lumière (lissé sur 1 s) : '+Math.round(100*best)+' % vers '+sec(at)+(coup?' (un kick fort tombe là)':' (aucun coup fort là)')); };
    bord('Transition d\'entrée',P.start); bord('Transition de sortie',P.end);
    L.push('Contrôle du moteur : '+JSON.stringify(aniCheckPhase(phLab(PH.indexOf(P)))));
    if(window.GRAPH&&GRAPH.soucis){ const gs=GRAPH.soucis(); if(gs.length) L.push('Animations nodales à corriger : '+gs.join(' ; ')); }
    /* empreinte de chaque phase (instants loin des bords) : le serveur compare avant / après pour repérer une autre phase modifiée par erreur */
    PH.forEach((p,i)=>{ const d=p.end-p.start; let h=0; for(const u of [.3,.45,.6,.7]){ computeBuf(p.start+u*d); for(let k=0;k<buf.length;k+=7) h=(Math.imul(h,31)+Math.round(buf[k]*200))|0; } L.push('SIG '+phLab(i)+' '+h); });
    await send('mesures',L.join('\n')); await send('fin','ok');
  }catch(e){ await send('erreur',String(e&&e.stack||e).slice(0,1500)); }
})();
