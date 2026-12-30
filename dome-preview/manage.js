/* « Gérer ce Mix » : bouton à côté du sélecteur de mix. Fichiers audio, purge, description globale et nuancier.
   Description et nuancier vivent dans mixes/<mix>/CONTEXT.md (bloc STYLE-MIX) : lu par toute IA avant d'agir, publié avec les phases. */
(function(){
  const sel=document.getElementById('mixSel'); if(!sel) return;
  const DEB='<!-- STYLE-MIX:DEBUT (géré par « Gérer ce Mix ») -->', FIN='<!-- STYLE-MIX:FIN -->', MAXC=8, MAXL=10;
  const REGLE='Règle : toute animation de ce mix respecte la description globale et s\'inspire de ces couleurs et de leurs nuances (teinte à ±15°, variations de clarté, fondus doux entre couleurs voisines). Parts de lumière à viser : dominante ≈ 50 %, importante ≈ 25 %, tertiaire ≈ 15 %, accent ≈ 8 % (touches sur les détails), flash ≈ 2 % (uniquement éclats brefs et coups forts). Le descriptif d\'une phase prévaut : une couleur qu\'il nomme peut être utilisée même si elle n\'est pas dans le nuancier.';
  const ROLES=['dominante','importante','tertiaire','accent','flash'], PART={ dominante:50, importante:25, tertiaire:15, accent:8, flash:2 };
  const roleDef=i=>ROLES[Math.min(i,3)];   /* sans choix : par ordre d'ajout ; « flash » seulement si on le choisit */
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const css=document.createElement('style');
  css.textContent='#bMix{padding:0;display:inline-flex;align-items:center;justify-content:center;border-radius:8px;font-size:18px;line-height:1;flex:none}'
    +'#mixMenu{position:fixed;z-index:100010;background:#14141c;border:1px solid #3a3a48;border-radius:10px;padding:8px;display:grid;grid-template-columns:160px 160px;gap:6px;box-shadow:0 10px 30px #000b}#mixMenu[hidden]{display:none}'
    +'#mixMenu .chip{display:flex!important;justify-content:flex-start;align-items:center;text-align:left;white-space:normal!important;width:160px!important;height:52px!important;margin:0!important;padding:6px 10px!important;font-size:12px!important;line-height:1.3;gap:9px;border-radius:8px!important;align-self:stretch!important}'
    +'#mixMenu .chip::before{content:"";flex:0 0 18px;height:18px;background:currentColor;-webkit-mask:var(--ic) center/contain no-repeat;mask:var(--ic) center/contain no-repeat}'
    +'#mixMenu #btnPurge{grid-column:1/-1;order:9;justify-content:center;width:auto!important;height:34px!important}'
    +'#mixNew{--ic:url("data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%27%20viewBox%3D%270%200%2024%2024%27%20fill%3D%27none%27%20stroke%3D%27black%27%20stroke-width%3D%272%27%20stroke-linecap%3D%27round%27%20stroke-linejoin%3D%27round%27%3E%3Cpath%20d%3D%27M12%205v14M5%2012h14%27%2F%3E%3C%2Fsvg%3E")}'
    +'#btnAudio{--ic:url("data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%27%20viewBox%3D%270%200%2024%2024%27%20fill%3D%27none%27%20stroke%3D%27black%27%20stroke-width%3D%272%27%20stroke-linecap%3D%27round%27%20stroke-linejoin%3D%27round%27%3E%3Cpath%20d%3D%27M9%2018V5l11-2v13%27%2F%3E%3Ccircle%20cx%3D%276%27%20cy%3D%2718%27%20r%3D%273%27%2F%3E%3Ccircle%20cx%3D%2717%27%20cy%3D%2716%27%20r%3D%273%27%2F%3E%3C%2Fsvg%3E")}'
    +'#mixDesc{--ic:url("data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%27%20viewBox%3D%270%200%2024%2024%27%20fill%3D%27none%27%20stroke%3D%27black%27%20stroke-width%3D%272%27%20stroke-linecap%3D%27round%27%20stroke-linejoin%3D%27round%27%3E%3Cpath%20d%3D%27M5%203h10l4%204v14H5zM9%2011h6M9%2015h6%27%2F%3E%3C%2Fsvg%3E")}'
    +'#mixPal{--ic:url("data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%27%20viewBox%3D%270%200%2024%2024%27%20fill%3D%27none%27%20stroke%3D%27black%27%20stroke-width%3D%272%27%20stroke-linecap%3D%27round%27%20stroke-linejoin%3D%27round%27%3E%3Cpath%20d%3D%27M12%203a9%209%200%201%200%200%2018c1.5%200%202-1%201.5-2.5c-.5-1.5.5-2.5%202-2.5H18a3%203%200%200%200%203-3c0-5.5-4-10-9-10z%27%2F%3E%3Ccircle%20cx%3D%277.5%27%20cy%3D%2711%27%20r%3D%271%27%2F%3E%3Ccircle%20cx%3D%2711%27%20cy%3D%277.5%27%20r%3D%271%27%2F%3E%3Ccircle%20cx%3D%2715.5%27%20cy%3D%278.5%27%20r%3D%271%27%2F%3E%3C%2Fsvg%3E")}'
    +'#btnPurge{--ic:url("data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%27%20viewBox%3D%270%200%2024%2024%27%20fill%3D%27none%27%20stroke%3D%27black%27%20stroke-width%3D%272%27%20stroke-linecap%3D%27round%27%20stroke-linejoin%3D%27round%27%3E%3Cpath%20d%3D%27M4%207h16M9%207V4h6v3M6%207l1%2014h10l1-14M10%2011v6M14%2011v6%27%2F%3E%3C%2Fsvg%3E")}'
    +'#mxBox{position:fixed;inset:0;z-index:100020;background:#0009;display:flex;align-items:center;justify-content:center;font:13px system-ui,sans-serif}'
    +'#mxBox .mx{background:#14141c;color:#dcdce6;border:1px solid #3a3a48;border-radius:10px;padding:16px 20px;width:min(600px,94vw);max-height:90vh;overflow:auto;display:flex;flex-direction:column;gap:10px}'
    +'#mxBox .mx > *{flex-shrink:0}#mxBox textarea{width:100%;box-sizing:border-box;background:#0c0c12;color:#dcdce6;border:1px solid #3a3a48;border-radius:8px;padding:8px;font:13px/1.5 system-ui;resize:none}'
    +'#mxBox .r{display:flex;gap:6px;flex-wrap:wrap;align-items:center}#mxBox .sub{position:fixed;inset:0;background:#0009;display:flex;align-items:center;justify-content:center}#mxBox .sub .mx{width:min(360px,92vw)}#mxBox .sub .chip{align-self:stretch;padding:8px 12px}#mxBox .src{display:flex;align-items:center;gap:9px;padding:9px 12px;border:1px solid #3a3a48;border-radius:8px;cursor:pointer}#mxBox .src:has(:checked){border-color:#ff9a3c;background:#ff9a3c14}#mxBox .src input{margin:0;width:15px;height:15px;accent-color:#ff9a3c}#mxBox .src i{margin-left:auto;font-size:12px}#mxBox .src.off{opacity:.45;cursor:default}#mxMix{display:flex;flex-direction:column;gap:6px}#mxFrom{padding:7px}#mxGo:disabled{opacity:.4;cursor:default}#mxBox .sw{width:22px;height:22px;border-radius:5px;border:2px solid transparent;cursor:pointer;padding:0}#mxBox .sw.on{border-color:#fff}'
    +'#mxBox .grid{display:grid;grid-template-columns:repeat(13,22px);gap:3px}#mxBox .pick{display:flex;flex-direction:column;align-items:center;gap:2px}#mxBox .pick b{width:46px;height:34px;border-radius:6px;cursor:pointer;display:block}#mxBox .pick i{display:flex}#mxBox .pick i span{width:9px;height:8px}#mxBox .pick{position:relative}#mxBox .pick b.base{outline:2px solid #fff;outline-offset:1px}#mxBox .pick u{position:absolute;top:-6px;right:-5px;width:15px;height:15px;border-radius:50%;background:#000c;color:#fff;font:11px/14px system-ui;text-align:center;text-decoration:none;cursor:pointer}#mxBox .pick select{font-size:10px;margin-top:2px}#mxBox .part{display:flex;height:10px;border-radius:5px;overflow:hidden}'
    +'#mxBox .grad{height:34px;border-radius:8px;border:1px solid #3a3a48}#mxBox select,#mxBox input[type=color]{background:#0c0c12;color:#dcdce6;border:1px solid #3a3a48;border-radius:6px}#mxBox .mut{color:#8a8a9a;font-size:12px}';
  document.head.appendChild(css);

  /* ---------- couleurs : OKLab (nuances et dégradé réguliers à l'œil) ---------- */
  const lin=c=>c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4), gam=c=>c<=.0031308?12.92*c:1.055*Math.pow(c,1/2.4)-.055;
  const toLch=h=>{ const [r,g,b]=[1,3,5].map(i=>lin(parseInt(h.substr(i,2),16)/255)), l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b), m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b), s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
    const L=.2104542553*l+.793617785*m-.0040720468*s, A=1.9779984951*l-2.428592205*m+.4505937099*s, B=.0259040371*l+.7827717662*m-.808675766*s; return [L,Math.hypot(A,B),(Math.atan2(B,A)*180/Math.PI+360)%360]; };
  const hex=(L,C,H)=>{ const a=C*Math.cos(H*Math.PI/180), b=C*Math.sin(H*Math.PI/180), l=Math.pow(L+.3963377774*a+.2158037573*b,3), m=Math.pow(L-.1055613458*a-.0638541728*b,3), s=Math.pow(L-.0894841775*a-1.291485548*b,3);
    return '#'+[4.0767416621*l-3.3077115913*m+.2309699292*s,-1.2684380046*l+2.6097574011*m-.3413193965*s,-.0041960863*l-.7034186147*m+1.707614701*s].map(v=>Math.round(255*Math.max(0,Math.min(1,gam(Math.max(0,v))))).toString(16).padStart(2,'0')).join(''); };
  /* cinq nuances d'une couleur : plus sombre et un peu décalée d'un côté, plus claire de l'autre */
  const nuances=h=>{ const [L,C,H]=toLch(h); return [[-.2,.85,-14],[-.1,.95,-7],[0,1,0],[.08,.9,7],[.15,.7,14]].map(([dl,kc,dh])=>dl?hex(Math.max(.15,Math.min(.96,L+dl)),C*kc,(H+dh+360)%360):h); };
  const ordre=cols=>{ const L=cols.map(c=>[toLch(c)[2],c]).sort((a,b)=>a[0]-b[0]); let k=0, gap=-1; L.forEach((x,i)=>{ const d=(x[0]-L[(i+L.length-1)%L.length][0]+360)%360; if(d>gap){ gap=d; k=i; } }); return L.slice(k).concat(L.slice(0,k)).map(x=>x[1]); };   /* dégradé : teintes voisines côte à côte, le plus grand écart de teinte rejeté aux extrémités */
  const gradient=cols=>{ const L=ordre(cols).flatMap(c=>nuances(c).slice(1,4)); return L.length?'linear-gradient(90deg in oklab,'+L.join(',')+')':'#0c0c12'; };

  /* ---------- CONTEXT.md ---------- */
  const readMd=async dir=>{ const r=await fetch(dir+'/CONTEXT.md?'+Date.now(),{cache:'no-store'}); if(r.status===404) return ''; if(!r.ok) throw new Error('lecture de CONTEXT.md impossible'); return r.text(); };
  const hexes=s=>(String(s||'').match(/#[0-9a-fA-F]{6}\b/g)||[]).map(x=>x.toLowerCase()).slice(0,MAXC);
  function parse(md){ const a=md.indexOf(DEB), b=md.indexOf(FIN), bl=a>=0&&b>a?md.slice(a,b).replace(/^Règle :.*$/mg,''):'', d=/## Description globale du mix\r?\n([\s\S]*?)(?=\r?\n## |$)/.exec(bl), c=/Couleurs choisies :(.*)/.exec(bl), p=/NUANCIER-PROPOSE\s*:(.*)/.exec(md);
    const cols=hexes(c&&c[1]), roles={}, rl=/Rôles :(.*)/.exec(bl);
    cols.forEach((x,i)=>{ roles[x]=roleDef(i); }); if(rl) rl[1].split(';').forEach(part=>{ const r=ROLES.find(n=>part.trim().replace(/^secondaire/,'importante').startsWith(n)); if(r) hexes(part).forEach(x=>{ roles[x]=r; }); });
    return { desc:d?d[1].trim():'', cols, roles, prop:hexes(p&&p[1]) }; }
  function build(md,o){ md=md.replace(/^.*NUANCIER-PROPOSE\s*:.*\r?\n?/mg,''); const a=md.indexOf(DEB), b=md.indexOf(FIN), L=[DEB,REGLE,''];
    if(o.desc) L.push('## Description globale du mix',o.desc,'');
    if(o.cols.length) L.push('## Nuancier du mix','Couleurs choisies : '+o.cols.join(', '),'Rôles : '+ROLES.map(r=>[r,o.cols.filter((c,i)=>((o.roles||{})[c]||roleDef(i))===r)]).filter(x=>x[1].length).map(([r,L])=>r+' (≈ '+PART[r]+' %) '+L.join(', ')).join(' ; '),'Nuances conseillées : '+o.cols.map(c=>nuances(c).join(' ')).join(' | '),'');
    L.push(FIN); const bloc=o.desc||o.cols.length?L.join('\n'):'';
    if(a>=0&&b>a) return md.slice(0,a)+bloc+md.slice(b+FIN.length);
    return bloc?(md||'# '+(MIX.title||MIX.slug)+' : contexte du mix\n').replace(/\s*$/,'')+'\n\n'+bloc+'\n':md; }
  let style={ desc:'', cols:[], roles:{}, prop:[] };
  const load=async()=>{ style=parse(await readMd(MIX.dir)); return style; };
  async function save(change){ const md=await readMd(MIX.dir), o=Object.assign(parse(md),change), out=build(md,o);
    const r=await fetch('/api/save-mixfile?mix='+encodeURIComponent(MIX.slug)+'&name=CONTEXT.md&backup=context-'+Date.now(),{ method:'POST', headers:{ 'X-Animadome':'1' }, body:out }).then(x=>x.text());
    if(!r.startsWith('OK')) throw new Error(/refusé/.test(r)?'ferme et relance Animadôme (serveur à mettre à jour)':r.replace(/^KO /,'')); style=o; }
  load().catch(()=>{});
  /* publication et mise à jour de phases : le bloc voyage avec la publication ; à la mise à jour, il n'est remplacé que si on le demande */
  const bloc=md=>{ const a=md.indexOf(DEB), b=md.indexOf(FIN); return a>=0&&b>a?md.slice(a,b+FIN.length).replace(/\r/g,''):''; };
  const fond=b=>{ const o=parse(b||''); return JSON.stringify([o.desc,o.cols,o.cols.map(c=>o.roles[c])]); };
  const write=async(md,bid)=>{ const r=await fetch('/api/save-mixfile?mix='+encodeURIComponent(MIX.slug)+'&name=CONTEXT.md&backup='+bid,{ method:'POST', headers:{ 'X-Animadome':'1' }, body:md }).then(x=>x.text()); if(!r.startsWith('OK')) throw new Error(r.replace(/^KO /,'')); };
  window.mixStyle={
    /* ce qui manque avant une création d'animation par IA */
    missing:async ph=>{ let o; try{ o=parse(await readMd(MIX.dir)); }catch(e){ return []; } return [!o.cols.length&&'le nuancier du mix',!o.desc&&'la description globale du mix',!String((ph&&(ph.tech||ph.text))||'').trim()&&'le descriptif de la phase'].filter(Boolean); },
    get:async()=>{ try{ return bloc(await readMd(MIX.dir)); }catch(e){ return ''; } },
    differs:(a,b)=>!!a&&fond(a)!==fond(b),
    snapshot:async bid=>{ const md=await readMd(MIX.dir); if(md) await write(md,bid); return bloc(md); },   /* état d'avant la fusion, dans la sauvegarde de la mise à jour */
    offer:async(remote,user,before,bid,ask)=>{ if(before===null) return '';   /* sauvegarde impossible : on ne touche à rien ; publication ancienne sans style : le bloc d'avant la fusion est remis */
      const yes=window.mixStyle.differs(remote,before)&&await ask('Mettre à jour le descriptif et le nuancier du mix avec ceux de '+user+' ?\nTa description globale et tes couleurs seront remplacées.'), cible=yes?remote:before;
      let md=await readMd(MIX.dir); if(bloc(md)!==cible){ const a=md.indexOf(DEB), b=md.indexOf(FIN); md=a>=0&&b>a?md.slice(0,a)+cible+md.slice(b+FIN.length):md.replace(/\s*$/,'')+'\n\n'+cible+'\n'; await write(md,bid); }
      await load(); return yes?'\nDescription et nuancier du mix mis à jour.':''; } };
  /* les demandes de création d'animation envoyées à l'IA rappellent le bloc */
  if(window.cleanPost){ const post=window.cleanPost; window.cleanPost=(kind,text,extra)=>post(kind,kind==='create'&&(style.desc||style.cols.length)?text+' Respecte la description globale et le nuancier du mix (CONTEXT.md, bloc STYLE-MIX) ; le descriptif de la phase prévaut.':text,extra); }

  /* ---------- bouton et menu ---------- */
  const btn=document.createElement('button'); btn.id='bMix'; btn.className='chip'; btn.textContent='⚙'; btn.title='Gérer ce Mix'; sel.closest('label').after(btn);
  const size=()=>{ const h=sel.offsetHeight; if(h){ btn.style.width=btn.style.height=h+'px'; btn.style.fontSize=Math.round(h*.55)+'px'; } }; size(); addEventListener('resize',size); setTimeout(size,600);
  const menu=document.createElement('div'); menu.id='mixMenu'; menu.hidden=true; document.body.appendChild(menu);
  const item=(t,title,fn)=>{ const b=document.createElement('button'); b.className='chip'; b.textContent=t; b.title=title; b.onclick=fn; return b; };
  const withId=(id,b)=>{ b.id=id; return b; };
  for(const id of ['btnAudio','btnPurge']){ const b=document.getElementById(id); if(b) menu.appendChild(b); }
  menu.prepend(withId('mixNew',item('Créer nouveau mix','Nouveau mix : choisis son titre ; son audio se choisit ensuite dans « Select Audio files »',()=>nouveauMix())));
  menu.append(withId('mixDesc',item('Description globale du mix','Texte général du mix (10 lignes max), pris en compte par toute création d’animation',()=>openDesc())), withId('mixPal',item('Nuancier du mix','Couleurs du mix, dont s’inspire toute création d’animation',()=>openNuancier())));
  const close=()=>{ menu.hidden=true; };
  btn.onclick=()=>{ btn.blur(); if(!menu.hidden){ close(); return; } const r=btn.getBoundingClientRect(); menu.style.left=r.left+'px'; menu.style.top=(r.bottom+6)+'px'; menu.hidden=false; };
  menu.addEventListener('click',e=>{ if(e.target.closest('button')) setTimeout(close,0); });
  document.addEventListener('pointerdown',e=>{ if(!menu.hidden&&!menu.contains(e.target)&&e.target!==btn) close(); },true);

  /* fenêtre : les raccourcis clavier de la page sont coupés tant qu'elle est ouverte */
  function modal(title){ close(); const m=document.createElement('div'); m.id='mxBox'; m.innerHTML='<div class="mx"><div class="r"><b style="font-size:15px">'+esc(title)+'</b><span style="flex:1"></span><button class="chip" data-x>✕</button></div></div>'; document.body.appendChild(m);
    const key=e=>{ e.stopImmediatePropagation(); if(e.key==='Escape'){ const sub=m.querySelector('.sub'); if(sub) sub.remove(); else out(); } }, out=()=>w.leave?w.leave():end(), end=()=>{ removeEventListener('keydown',key,true); m.remove(); }; addEventListener('keydown',key,true); m.querySelector('[data-x]').onclick=out;
    const w={ m, out, box:m.firstChild, end, add:html=>{ const d=document.createElement('div'); d.innerHTML=html; m.firstChild.append(...d.children); } }; return w; }
  const foot='<div class="r"><span class="mut" id="mxMsg" style="flex:1"></span><button class="chip" id="mxOk">Valider</button></div>';   /* pas d'« Annuler » : la croix suffit */
  /* fermer (✕, Échap) avec un contenu non enregistré : on demande */
  function garder(w,change,titre,apercu){ w.leave=()=>{ if(!change()){ w.end(); return; } w.m.querySelectorAll('.sub').forEach(x=>x.remove()); const pop=document.createElement('div'); pop.className='sub';
      pop.innerHTML='<div class="mx"><b style="font-size:14px">'+titre+'</b>'+(apercu?apercu():'')+'<div class="r" style="justify-content:flex-end"><button class="chip" data-v="0">Ne pas valider</button><button class="chip" data-v="1">Valider</button></div></div>';
      w.m.appendChild(pop); pop.onclick=e=>{ const b=e.target.closest('button'); if(e.target===pop){ pop.remove(); return; } if(!b) return; pop.remove(); if(b.dataset.v==='1') w.m.querySelector('#mxOk').click(); else w.end(); }; }; }
  function wire(w,change){ const q=s=>w.m.querySelector(s); q('#mxOk').onclick=async()=>{ q('#mxOk').disabled=true; try{ await save(change()); w.end(); }catch(e){ q('#mxMsg').textContent='⚠ '+e.message; q('#mxOk').disabled=false; } }; }

  /* ---------- « Description auto » : texte écrit sur place (sans IA) à partir de l'analyse du son et / ou du nuancier ---------- */
  const mmss=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0'), liste=L=>L.length<2?L.join(''):L.slice(0,-1).join(', ')+' et '+L[L.length-1], maj1=s=>s.charAt(0).toUpperCase()+s.slice(1);
  /* un mix tout juste créé a une analyse vide (silence) : elle ne compte pas comme faite */
  const analyseFaite=()=>{ const F=window.FEATURES; return !!(F&&F.rms&&F.rms.some(v=>v>-50)&&window.STEMS&&(STEMS.drums||STEMS.bass)); };
  /* tempo : période la plus régulière entre les frappes (kicks et hits) ; 0 si rien de net */
  function tempo(on){ if(on.length<60) return 0; const N=1200, H=new Float32Array(N); for(let i=0;i<on.length;i++) for(let j=i+1;j<on.length;j++){ const d=Math.round((on[j]-on[i])*100); if(d>=N) break; H[d]++; }
    const at=x=>{ const i=Math.round(x); return (H[i-1]||0)+(H[i]||0)+(H[i+1]||0); }, sc=[]; for(let b=60;b<=180;b+=.5){ const p=6000/b; let s=0, n=0; for(let k=1;k*p<N-2;k++){ s+=at(k*p)-(at((k-.5)*p)*.5); n++; } sc.push([s/n,b]); }
    const m=sc.reduce((a,x)=>a+x[0],0)/sc.length, sd=Math.sqrt(sc.reduce((a,x)=>a+(x[0]-m)*(x[0]-m),0)/sc.length); sc.sort((a,b)=>b[0]-a[0]); return sc[0][0]>m+3*sd?Math.round(sc[0][1]):0; }
  function lireSon(){ const F=window.FEATURES, S=window.STEMS||{}, h=F.hop||.1, n=Math.floor(F.rms.length*h), per=Math.round(1/h);
    const sec=a=>{ const o=new Float32Array(n).fill(-60); if(a) for(let i=0;i<n;i++){ let p=0, c=0; for(let k=i*per;k<(i+1)*per&&k<a.length;k++){ p+=Math.pow(10,Math.max(-60,a[k])/10); c++; } if(c) o[i]=10*Math.log10(p/c); } return o; };
    const st=k=>S[k]&&S[k].v?sec(S[k].v):null, vol=sec(F.rms), D={ vol, drums:st('drums'), bass:st('bass'), voix:st('vocals') };
    const kick=S.kick||[], hit=S.hit||[], dens=a=>{ const o=new Float32Array(n); a.forEach(t=>{ if(t<n) o[Math.floor(t)]++; }); return o; }; D.kick=dens(kick);
    const lisse=(a,r)=>a.map((_,i)=>{ let s=0, c=0; for(let k=Math.max(0,i-r);k<=Math.min(n-1,i+r);k++){ s+=a[k]; c++; } return s/c; });
    const lisse2=(a,r)=>a.map((_,i)=>{ let s=0, c=0; for(let k=Math.max(0,i-r);k<=Math.min(a.length-1,i+r);k++){ s+=Math.max(-60,a[k]); c++; } return s/c; });
    /* découpage en 6 passages au plus : programmation dynamique, coupures là où volume, batterie, basse et kicks changent vraiment */
    const X=['vol','drums','bass','kick'].filter(k=>D[k]).map(k=>{ const a=lisse(D[k],Math.max(2,Math.round(n/250))), m=a.reduce((x,y)=>x+y,0)/n, s=Math.sqrt(a.reduce((x,y)=>x+(y-m)*(y-m),0)/n)||1; return a.map(v=>(v-m)/s); });
    const pas=Math.max(1,Math.round(n/400)), B=Math.floor(n/pas), min=Math.max(2,Math.round(Math.max(7,n/22)/pas)), cum=X.map(a=>{ const c=new Float64Array(B+1), q=new Float64Array(B+1); for(let i=0;i<B;i++){ let v=0; for(let k=0;k<pas;k++) v+=a[i*pas+k]/pas; c[i+1]=c[i]+v; q[i+1]=q[i]+v*v; } return [c,q]; });
    const cout=(i,j)=>cum.reduce((s,[c,q])=>{ const d=c[j]-c[i]; return s+q[j]-q[i]-d*d/(j-i); },0), tot=cout(0,B)||1; let P=[Array.from({ length:B+1 },(_,j)=>j>=min?cout(0,j):Infinity)], R=[[]], K=1;
    for(let k=1;k<6;k++){ const p=new Array(B+1).fill(Infinity), r=[]; for(let j=(k+1)*min;j<=B;j++) for(let i=k*min;i<=j-min;i++){ const c=P[k-1][i]+cout(i,j); if(c<p[j]){ p[j]=c; r[j]=i; } } P.push(p); R.push(r); if(P[k-1][B]-p[B]>.008*tot) K=k+1; }
    const cut=[B]; for(let k=K-1,j=B;k>0;k--){ j=R[k][j]; cut.unshift(j); } cut.unshift(0);
    const moy=(a,i,j)=>{ let s=0; for(let k=i;k<j;k++) s+=a[k]; return s/Math.max(1,j-i); }, tri=a=>Float32Array.from(a).sort(), q=(a,p)=>a[Math.min(n-1,Math.floor(p*n))], tv=tri(vol);
    const haut=a=>q(tri(a),.9), hd=D.drums&&haut(D.drums), hb=D.bass&&haut(D.bass), part=(a,s,i,j)=>{ let c=0; for(let k=i;k<j;k++) if(a[k]>s) c++; return c/Math.max(1,j-i); };
    const seg=[]; for(let k=0;k<cut.length-1;k++){ const i=cut[k]*pas, j=k===cut.length-2?n:cut[k+1]*pas, L=j-i, t=Math.max(2,Math.floor(L/4));
      seg.push({ i, j, vol:moy(vol,i,j), dr:D.drums?part(D.drums,Math.max(hd-14,-45),i,j):0, ba:D.bass?part(D.bass,Math.max(hb-14,-45),i,j):0, vx:D.voix?part(D.voix,-28,i,j):0, kd:moy(D.kick,i,j), pente:moy(vol,j-t,j)-moy(vol,i,i+t) }); }
    /* énergie d'un passage : volume et densité de kicks, comparés aux autres passages du même mix */
    const kM=Math.max(...seg.map(s=>s.kd),.01), v0=q(tv,.1), v1=q(tv,.95); seg.forEach(s=>{ s.en=.55*Math.max(0,Math.min(1,(s.vol-v0)/(v1-v0||1)))+.25*s.kd/kM+.2*s.dr; });
    /* coupures nettes : le volume tombe de 14 dB au moins puis revient (hors début et fin) */
    const coup=[], fin=lisse2(F.rms,Math.round(.2/h)), lim=q(tv,.4), u=Math.round(1/h); for(let i=4*u;i<fin.length-5*u;i++){ const v=fin[i]; let av=-99, ap=-99; for(let k=1;k<=2*u;k++){ av=Math.max(av,fin[i-k]); ap=Math.max(ap,fin[i+k]); } const f=Math.min(av,ap)-v; if(f<14||av<lim) continue; const l=coup[coup.length-1]; if(l&&i*h-l.t<8){ if(f>l.f) l.t=i*h, l.f=f; } else coup.push({ t:i*h, f }); }
    /* départs : le volume monte d'un coup et tient */
    const dep=[]; for(let i=6;i<n-8;i++){ const g=moy(vol,i,i+6)-moy(vol,i-5,i); if(g>5&&moy(vol,i,i+6)>q(tv,.6)) dep.push({ t:i, f:g }); } const top=[]; dep.sort((a,b)=>b.f-a.f).forEach(d=>{ if(top.length<4&&top.every(o=>Math.abs(o.t-d.t)>Math.max(8,n/40))) top.push(d); });
    /* tempo : sur un mix long (plusieurs morceaux) il n'est écrit que si l'analyse trouve le même, au double près */
    const b=tempo([...new Set([...kick,...hit])].sort((a,b)=>a-b)), pareil=[.5,1,2].some(x=>Math.abs(b*x-(S.bpm||0))<3);
    return { n, seg, ecart:q(tv,.9)-q(tv,.1), coup:coup.sort((a,b)=>b.f-a.f).slice(0,4).map(c=>c.t).sort((a,b)=>a-b), dep:top.map(d=>d.t).sort((a,b)=>a-b), bpm:n<600||pareil?b:0 }; }
  /* sons reconnus nets (un son douteux n'est pas écrit) : le plus présent d'abord */
  function lireReconnus(){ const G={}; ((window.SONS&&SONS.ev)||[]).forEach(e=>{ if(e.s<.35) return; const g=G[e.k.replace(/ rythme$/,'')]=G[e.k.replace(/ rythme$/,'')]||{ d:0, t:e.t }; g.d+=(e.e-e.t)*e.s; g.t=Math.min(g.t,e.t); }); return Object.entries(G).filter(x=>x[1].d>1).sort((a,b)=>b[1].d-a[1].d).slice(0,5).map(([k,g])=>k+' (dès '+mmss(g.t)+')'); }
  const TEINTE=[[12,'rose'],[34,'rouge'],[62,'orange'],[84,'ambre'],[112,'jaune'],[132,'vert anis'],[168,'vert'],[188,'turquoise'],[222,'cyan'],[250,'bleu ciel'],[280,'bleu'],[312,'violet'],[342,'magenta'],[361,'rose']];
  const nomCol=c=>{ const [L,C,H]=toLch(c); if(C<.035) return L>.85?'blanc':L<.35?'noir':'gris'; const t=TEINTE.find(x=>H<x[0])[1]; if(L>.88) return 'blanc '+({ rose:'rosé', rouge:'rosé', orange:'crème', ambre:'crème', jaune:'crème' }[t]||'glacé'); return t+(L<.48?' sombre':L>.8&&!/jaune|anis/.test(t)?' clair':''); };
  function lireCouleurs(){ const vu=new Set(), par={}; style.cols.forEach((c,i)=>{ const m=nomCol(c), r=style.roles[c]||roleDef(i); if(!vu.has(m)){ vu.add(m); (par[r]=par[r]||[]).push(m); } }); let ch=0, fr=0;
    style.cols.forEach((c,i)=>{ const [,C,H]=toLch(c), p=PART[style.roles[c]||roleDef(i)]; if(C<.035) return; if(H<115||H>330) ch+=p; else if(H>155&&H<300) fr+=p; }); const t=ch+fr||1; return { par, ton:ch/t>.8?'chaude':fr/t>.8?'froide':ch>fr?'chaude, avec des contrepoints froids':'froide, avec des contrepoints chauds' }; }
  function descAuto(o){ const L=[], S=o.son?lireSon():null, C=o.cols?lireCouleurs():null, P=C?C.par:{}, dom=P.dominante||P.importante||Object.values(P)[0], autres=[...(P.importante||[]),...(P.tertiaire||[])].filter(x=>!dom||!dom.includes(x));
    if(S){ const E=S.seg.map(s=>s.en), eM=Math.max(...E), em=Math.min(...E), niv=s=>eM-em<.12?'régulier':s.en>em+.72*(eM-em)?'intense':s.en>em+.4*(eM-em)?'soutenu':s.en>em+.15*(eM-em)?'posé':'calme';
      const moyE=S.seg.reduce((a,s)=>a+s.en*(s.j-s.i),0)/S.n; const vxT=S.seg.every(s=>s.vx>.4); L.push('Mix de '+mmss(S.n)+(S.bpm?', environ '+S.bpm+' bpm':'')+', '+(S.ecart>16?'très contrasté':S.ecart>7?'avec des moments calmes et des moments forts':'à l’énergie régulière')+(moyE>.62?', dense dans l’ensemble':moyE<.4?', plutôt calme dans l’ensemble':'')+(vxT?', avec des voix ou des synthés chantants tout du long':'')+'.');
      S.seg.forEach((s,k)=>{ const av=S.seg[k-1], a=[]; const dr=s.dr>.5, ba=s.ba>.5, dA=av&&av.dr>.5, bA=av&&av.ba>.5;
        a.push(dr?(av&&!dA?'la batterie entre':s.kd<.5?'batterie légère, peu de kicks':'batterie'):(dA?'la batterie s’arrête':s.dr>.15?'batterie par moments':'sans batterie')); a.push(ba?(av&&!bA?'la basse arrive':'basse'):(bA?'la basse se retire':'peu de basse')); if(s.vx>.4&&!vxT) a.push('voix ou synthé chantant');
        const bout=k===0&&s.pente>8?'montée progressive':k===S.seg.length-1&&s.pente<-8?'le son s’éteint':s.pente>5?'ça monte':s.pente<-5?'ça redescend':''; if(bout) a.push(bout);
        L.push(mmss(s.i)+' à '+mmss(s.j)+' : '+niv(s)+', '+a.join(', ')+'.'); });
      const f=[]; if(S.dep.length) f.push((S.dep.length>1?'départs à ':'départ à ')+liste(S.dep.map(mmss))); if(S.coup.length) f.push((S.coup.length>1?'coupures à ':'coupure à ')+liste(S.coup.map(mmss))+' (le dôme se vide, puis repart)'); if(f.length) L.push('Moments à marquer : '+f.join(' ; ')+'.');
      const R=lireReconnus(); if(R.length) L.push('Sons reconnus : '+R.join(', ')+'.'); }
    if(C&&S){ const seg=S.seg.slice().sort((a,b)=>a.en-b.en), bas=seg[0], ht=seg[seg.length-1]; L.push('Couleurs : '+(dom?dom[0]+' partout en base':'')+(autres.length?', '+liste(autres)+' quand l’énergie monte (surtout à '+mmss(ht.i)+')':'')+(P.accent?', '+liste(P.accent)+' par touches':'')+(P.flash?', '+liste(P.flash)+' pour les coups forts':'')+'. Passages calmes plus sombres, comme à '+mmss(bas.i)+'.'); }
    else if(C){ L.push('Univers de couleurs : ambiance '+C.ton+'.');
      if(dom) L.push(maj1(liste(dom))+' : la lumière de base, présente dans tout le mix.'); if(autres.length) L.push(maj1(liste(autres))+' : en réponse, pour faire évoluer les phases et porter les montées.');
      if(P.accent) L.push(maj1(liste(P.accent))+' : par petites touches, sur les détails.'); if(P.flash) L.push(maj1(liste(P.flash))+' : éclats brefs, sur les coups forts seulement.');
      L.push('Garder du noir autour pour que les couleurs ressortent ; fondus doux entre teintes voisines.'); }
    return L.slice(0,MAXL).join('\n').slice(0,1500); }
  /* « Description auto » : sources à cocher, combinables ; une source pas encore faite ne se coche pas. Le texte est proposé dans la fenêtre, rien n'est enregistré avant « Valider » */
  function descPop(w,mettre){ const pop=document.createElement('div'); pop.className='sub'; const son=analyseFaite(), nu=style.cols.length>0;
    const ligne=(id,t,ok,vide)=>'<label class="src'+(ok?'':' off')+'"><input type="checkbox" id="'+id+'"'+(ok?'':' disabled')+'><span>'+t+'</span>'+(ok?'':'<i>'+vide+'</i>')+'</label>';
    pop.innerHTML='<div class="mx"><div class="r"><b style="font-size:14px">Description auto</b><span style="flex:1"></span><button class="chip" data-x style="align-self:auto">✕</button></div>'
      +ligne('mxSon','À partir de l’analyse audio',son,'pas encore faite')+ligne('mxNu','À partir du nuancier',nu,'pas encore fait')+'<button class="chip" id="mxGo" disabled>Créer la description</button></div>';
    w.m.appendChild(pop); const p=x=>pop.querySelector(x); pop.addEventListener('change',()=>{ p('#mxGo').disabled=!(p('#mxSon').checked||p('#mxNu').checked); });
    pop.addEventListener('click',e=>{ const b=e.target.closest('button'); if(e.target===pop||(b&&b.dataset.x!==undefined)){ pop.remove(); return; } if(!b||b.id!=='mxGo') return; const o={ son:p('#mxSon').checked, cols:p('#mxNu').checked }; pop.remove(); let t=''; try{ t=descAuto(o); }catch(x){ console.error(x); } mettre(t); }); }

  async function openDesc(){ const w=modal('Description globale du mix'), q=s=>w.m.querySelector(s);
    try{ await load(); }catch(e){ w.add('<div>⚠ '+esc(e.message)+'</div>'); return; }
    w.add('<div class="mut">Ambiance, univers, ce qu’il faut éviter… Toute création d’animation de ce mix en tiendra compte ('+MAXL+' lignes max).</div><div class="r"><span style="flex:1"></span><button class="chip" id="mxPrec" hidden>Remettre mon texte</button><button class="chip" id="mxDAuto">Description auto</button></div><textarea id="mxTxt" rows="'+MAXL+'" maxlength="1500" spellcheck="false"></textarea>'+foot);
    const t=q('#mxTxt'), count=()=>{ const L=t.value.split('\n'); if(L.length>MAXL) t.value=L.slice(0,MAXL).join('\n'); q('#mxMsg').textContent=t.value.split('\n').length+' / '+MAXL+' lignes'; };
    t.value=style.desc; t.oninput=count; count(); t.focus(); let avant='';
    q('#mxDAuto').onclick=()=>descPop(w,txt=>{ if(!txt){ q('#mxMsg').textContent='⚠ description impossible à créer'; return; } if(q('#mxPrec').hidden) avant=t.value; t.value=txt; count(); q('#mxPrec').hidden=!avant.trim(); q('#mxMsg').textContent='Proposition : ajuste puis valide.'; });
    q('#mxPrec').onclick=()=>{ t.value=avant; q('#mxPrec').hidden=true; count(); };
    const texte=()=>t.value.split('\n').map(l=>l.replace(/^\s*#+\s*|<!--|-->/g,'')).join('\n').trim(), garde=texte();
    wire(w,()=>({ desc:texte() })); garder(w,()=>texte()!==garde,'Valider cette description ?'); }

  /* couleurs déjà présentes dans la timeline : les teintes les plus présentes, pondérées par leur éclat */
  function fromTimeline(){ const T=window.TIMECOLS&&window.TIMECOLS(); if(!T) return []; const bins=Array.from({ length:36 },()=>({ w:0, r:0, g:0, b:0 }));
    for(const [r,g,b] of T.cols){ const mx=Math.max(r,g,b), mn=Math.min(r,g,b); if(mx<30) continue; const k=255/mx, c='#'+[r,g,b].map(v=>Math.round(v*k).toString(16).padStart(2,'0')).join(''), [,C,H]=toLch(c), x=bins[Math.floor(H/10)%36], p=(mx/255)*(.15+C*4); x.w+=p; x.r+=r*k*p; x.g+=g*k*p; x.b+=b*k*p; }
    const top=Math.max(...bins.map(x=>x.w)), out=[];
    bins.map((x,i)=>({ x, i })).sort((a,b)=>b.x.w-a.x.w).forEach(({ x, i })=>{ if(out.length<6&&x.w>top*.08&&out.every(o=>Math.min(Math.abs(o.i-i),36-Math.abs(o.i-i))>=3)) out.push({ i, c:'#'+[x.r,x.g,x.b].map(v=>Math.round(v/x.w).toString(16).padStart(2,'0')).join('') }); });
    return out.map(o=>o.c); }

  const BASE=(()=>{ const L=[]; for(const light of [.82,.7,.58,.44]) for(let k=0;k<12;k++) L.push(hex(light,light>.75?.11:light<.5?.14:.19,(k*30+25)%360)); L.splice(12,0,'#ffffff'); L.splice(25,0,'#ffd9a0'); L.splice(38,0,'#cfe4ff'); L.splice(51,0,'#8c8ca0'); return L; })();
  async function openNuancier(){ const w=modal('Nuancier du mix'), q=s=>w.m.querySelector(s);
    try{ await load(); }catch(e){ w.add('<div>⚠ '+esc(e.message)+'</div>'); return; }
    let cols=style.cols.slice(), poll=0, roles=Object.assign({},style.roles), base='';
    const role=c=>roles[c]||roleDef(cols.indexOf(c));
    w.add('<div class="mut">Toute animation créée pour ce mix s’inspire de ces couleurs et de leurs nuances. Le descriptif d’une phase reste prioritaire.</div>'
      +'<div class="r" style="align-items:flex-start;gap:10px"><div class="grid">'+BASE.map(c=>'<button class="sw" data-c="'+c+'" style="background:'+c+'"></button>').join('')+'</div><button class="chip" id="mxAuto" style="margin-left:auto;align-self:flex-start">Nuancier auto</button></div>'
      +'<div class="r"><span>Autre couleur</span><input type="color" id="mxCol" value="#ff5a1f"><button class="chip" id="mxAdd">+ ajouter</button></div>'
      +'<div class="r" id="mxSel" style="min-height:44px"></div><div class="part" id="mxPart" title="Part de lumière visée pour chaque couleur"></div><div class="grad" id="mxGrad"></div>'
      +'<div class="r"><span>Harmonie autour de la couleur entourée :</span><button class="chip" data-h="30,-30">+ Voisines</button><button class="chip" data-h="180">+ Complémentaire</button><button class="chip" data-h="120,-120">+ Trio</button></div>'
      +foot);
    const msg=t=>{ q('#mxMsg').textContent=t; };
    const draw=()=>{ if(!cols.includes(base)) base=cols.find(c=>role(c)==='dominante')||cols[0]||'';
      q('#mxSel').innerHTML=cols.length?cols.map((c,i)=>'<span class="pick"><b data-i="'+i+'"'+(c===base?' class="base"':'')+' title="'+c+' : clic pour en faire la base des harmonies" style="background:'+c+'"></b><u data-i="'+i+'" title="Retirer">×</u><i>'+nuances(c).map(n=>'<span style="background:'+n+'"></span>').join('')+'</i><select data-i="'+i+'">'+ROLES.map(r=>'<option'+(r===role(c)?' selected':'')+'>'+r+'</option>').join('')+'</select></span>').join(''):'<span class="mut">Aucune couleur choisie : clique dans la palette.</span>';
      const nb={}; cols.forEach(c=>{ nb[role(c)]=(nb[role(c)]||0)+1; });
      q('#mxPart').innerHTML=ordre(cols).sort((a,b)=>ROLES.indexOf(role(a))-ROLES.indexOf(role(b))).map(c=>'<span style="background:'+c+';flex:'+(PART[role(c)]/nb[role(c)])+'"></span>').join('');
      q('#mxGrad').style.background=gradient(cols); w.m.querySelectorAll('.sw').forEach(s=>s.classList.toggle('on',cols.includes(s.dataset.c))); };
    /* harmonies : même clarté et même intensité que la base, teinte tournée ; voisines et trio en secondaire, complémentaire et 3e teinte en accent */
    const harmony=angles=>{ if(!base){ msg('Choisis d’abord une couleur.'); return; } const [L,C,H]=toLch(base); let n=0;
      angles.forEach((d,k)=>{ const c=hex(L,C,(H+d+360)%360); if(cols.length<MAXC&&!cols.includes(c)){ cols.forEach(x=>{ roles[x]=role(x); }); cols.push(c); roles[c]=d===180||(d===-120&&k)?'accent':k?'tertiaire':'importante'; n++; } });
      draw(); msg(n?'':cols.length>=MAXC?MAXC+' couleurs au maximum.':'Ces couleurs y sont déjà.'); };
    const toggle=c=>{ const i=cols.indexOf(c); if(i>=0) cols.splice(i,1); else if(cols.length<MAXC) cols.push(c); else msg(MAXC+' couleurs au maximum.'); draw(); };
    const take=(L,t,r)=>{ cols=L.slice(0,MAXC); roles=Object.assign({},r); base=''; draw(); msg(t); };
    w.m.addEventListener('click',e=>{ const s=e.target.closest('.sw'), p=e.target.closest('.pick b'), x=e.target.closest('.pick u'), h=e.target.closest('[data-h]'); if(s) toggle(s.dataset.c); else if(x){ cols.forEach(c=>{ roles[c]=role(c); }); cols.splice(+x.dataset.i,1); draw(); } else if(p){ base=cols[+p.dataset.i]; draw(); } else if(h) harmony(h.dataset.h.split(',').map(Number)); });
    q('#mxSel').addEventListener('change',e=>{ const i=e.target.dataset.i; if(i!==undefined){ roles[cols[+i]]=e.target.value; draw(); } });
    q('#mxAdd').onclick=()=>{ const c=q('#mxCol').value.toLowerCase(); if(!cols.includes(c)) toggle(c); };
    const fromAi=async(done,suite)=>{ if(window.aiPoll&&!(await aiPoll())){ msg('Aucune IA connectée.'); if(window.aiDialog) aiDialog(); return; }
      const before=(await load()).prop.join();
      const txt='[NUANCIER] Lis le descriptif du mix ('+MIX.descriptif+') et son CONTEXT.md, puis propose de 3 à '+MAXC+' couleurs harmonieuses pour ce mix. Ajoute à la fin de CONTEXT.md une seule ligne « NUANCIER-PROPOSE: #rrggbb, #rrggbb, … » (remplace-la si elle existe). Ne touche ni au bloc STYLE-MIX ni à aucune animation.';
      const r=await fetch('/api/prompt?dir='+encodeURIComponent(MIX.dir),{ method:'POST', body:JSON.stringify({ mix:MIX.slug, id:Date.now(), ts:new Date().toISOString(), kind:'style', text:txt }) }).then(x=>x.text()).catch(()=>'KO');
      if(/^KO/.test(r)){ msg('⚠ demande non envoyée'); return; } msg('L’IA lit le descriptif… '+suite);
      clearInterval(poll); poll=setInterval(async()=>{ if(!w.m.isConnected){ clearInterval(poll); return; } try{ const p=parse(await readMd(MIX.dir)).prop; if(p.length&&p.join()!==before){ clearInterval(poll); done(p); } }catch(e){} },3000); };
    const autres=Promise.all((window.MIXES||[]).filter(m=>m.slug!==MIX.slug).map(async m=>{ try{ const st=parse(await readMd(m.dir)), prop=!st.cols.length, c=prop?st.prop:st.cols; return c.length?{ cols:c, roles:prop?{}:st.roles, nom:m.title+' ('+c.length+' couleurs'+(prop?', proposition de l’IA non validée':'')+')' }:null; }catch(e){ return null; } })).then(L=>L.filter(Boolean));
    /* mélange : une couleur de chaque source à tour de rôle, la plus importante d'abord, sans les quasi-doublons ; une seule source reste telle quelle */
    const lab=c=>{ const [L,C,H]=toLch(c), a=H*Math.PI/180; return [L,C*Math.cos(a),C*Math.sin(a)]; }, ecart=(a,b)=>{ const x=lab(a), y=lab(b); return Math.hypot(x[0]-y[0],x[1]-y[1],x[2]-y[2]); };
    const melange=S=>{ S=S.filter(x=>x.cols.length); if(!S.length){ msg('Aucune couleur trouvée.'); return; } if(S.length===1){ take(S[0].cols,'Proposition : ajuste puis valide.',S[0].roles); return; }
      const L=S.map(x=>x.cols.map((c,i)=>[ROLES.indexOf((x.roles||{})[c]||roleDef(i)),c]).sort((a,b)=>a[0]-b[0]).map(y=>y[1])), out=[];
      for(let k=0;k<MAXC;k++) for(const l of L) if(l[k]&&out.length<MAXC&&out.every(c=>ecart(c,l[k])>.07)) out.push(l[k]);
      take(out,'Mélange de '+S.length+' sources : ajuste puis valide.'); };
    /* « Nuancier auto » : trois sources à cocher, combinables ; une source vide ne se coche pas */
    q('#mxAuto').onclick=()=>{ const pop=document.createElement('div'); pop.className='sub'; const tl=fromTimeline(), txt=!!style.desc||(typeof PH!=='undefined'&&PH.some(p=>!p.blank&&String(p.tech||p.text||'').trim()));
      const ligne=(id,t,ok,vide,attr)=>'<label class="src'+(ok?'':' off')+'"'+(ok?attr||'':'')+'><input type="checkbox" id="'+id+'"'+(ok?'':' disabled')+'><span>'+t+'</span>'+(ok?'':'<i>'+vide+'</i>')+'</label>';
      pop.innerHTML='<div class="mx"><div class="r"><b style="font-size:14px">Nuancier auto</b><span style="flex:1"></span><button class="chip" data-x style="align-self:auto">✕</button></div><div class="mut">Coche une ou plusieurs sources : leurs couleurs sont mélangées.</div>'
        +ligne('mxTl','Couleurs présentes dans la timeline',tl.length,'aucune')+ligne('mxAi','À partir du descriptif <span class="aiWarn" title="Nécessite IA branchée à Animadôme"></span>',txt,'aucun',' data-ai="1"')
        +'<div id="mxMix">'+ligne('mxAutre','Depuis un autre mix',false,'…')+'</div><button class="chip" id="mxGo" disabled>Créer le nuancier</button></div>';
      w.m.appendChild(pop); if(window.aiPoll) aiPoll(); const p=x=>pop.querySelector(x), on=x=>!!p(x)&&p(x).checked, maj=()=>{ p('#mxGo').disabled=!(on('#mxTl')||on('#mxAi')||on('#mxAutre')); };
      let F=[]; autres.then(found=>{ F=found; p('#mxMix').innerHTML=ligne('mxAutre','Depuis un autre mix',F.length,'aucun nuancier')+(F.length?'<select id="mxFrom">'+F.map((f,i)=>'<option value="'+i+'">'+esc(f.nom)+'</option>').join('')+'</select>':''); });
      pop.addEventListener('change',e=>{ if(e.target.id==='mxFrom') p('#mxAutre').checked=true; maj(); });
      pop.addEventListener('click',e=>{ const b=e.target.closest('button'); if(e.target===pop||(b&&b.dataset.x!==undefined)){ pop.remove(); return; } if(!b||b.id!=='mxGo') return;
        const S=[]; if(on('#mxTl')) S.push({ cols:tl }); if(on('#mxAutre')) S.push(F[+p('#mxFrom').value]); const ia=on('#mxAi'); pop.remove();
        if(ia) fromAi(c=>melange([{ cols:c },...S]),S.length?'le mélange s’affichera à sa réponse : laisse cette fenêtre ouverte.':'(tu peux fermer : la proposition sera reprise à la prochaine ouverture)'); else melange(S); }); };
    const etat=()=>JSON.stringify(cols.map(c=>[c,role(c)])), garde=etat();   /* ce qui est enregistré */
    draw(); if(style.prop.length) take(style.prop,'');
    wire(w,()=>({ cols, roles:Object.fromEntries(cols.map(c=>[c,role(c)])) }));
    garder(w,()=>etat()!==garde,'Valider ce nuancier ?',()=>'<div class="grad" style="background:'+gradient(cols)+'"></div>'); }
})();
