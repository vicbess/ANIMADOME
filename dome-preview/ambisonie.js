/* Ambisonie : tout ce qui concerne le son dans le dôme.
   - Le mix entier est mis dans le dôme tout seul, à la fin de l'analyse (tools/run-analysis.ps1 → tools/ambi.ps1 -Do auto).
   - Onglet « Ambisonie » (panneau de droite) : ajouter des sons, les placer, les animer, puis « Ajouter à l'ambisonie » ; réglages du fichier.
     RÈGLE : le son de départ (S.base) est le mix entier OU les pistes de l'auteur OU un jeu de stems, jamais deux à la fois (la musique compterait double).
     Des sons non déplacés, additionnés, donnent exactement le mix encodé d'un bloc : séparer ne sert qu'à déplacer.
   - Bouton « Visualiser ambisonie » dans la barre des vues : carte d'influence sous les LEDs de la vue 2D, croix des sons placés, points cardinaux.
   - Dans l'onglet, dès qu'il y a autre chose que le mix, chaque son est lu à part (copie d'écoute MP3) à la place de l'audio du mix, pour pouvoir le couper ;
     la timeline y est en lecture seule (window.AMBI_LOCK, lu par show.template.html).
   - Textes d'explication sur l'ambisonie : classe .ambiTxt (bleu clair, liseré), partout dans l'outil, pour ne pas les confondre avec le reste.
   Conversion : tools/ambi.ps1 via /api/rec-ambi. Encodeur stéréo -> ambisonie de Benoît Maillet (BimBim134/ambisonic).
   Convention ambiX : azimut 0 = nord (haut de la vue 2D), +90 = ouest ; élévation 0 = horizon, 90 = sommet. */
(function(){
  if(window.REC_ID || !window.MIX) return;
  const slug=MIX.slug, qm=encodeURIComponent(slug), D2R=Math.PI/180;
  const dome=document.getElementById('dome'), player=document.getElementById('au'), wrap=dome&&dome.parentElement;
  const BANDS=['200,70,40','60,170,95','60,120,200'];   /* couleurs grave / médium / aigu, atténuées : lisibles sans éblouir */
  const GKEY='animadome.ambiGuide', VKEY='animadome.ambiView', MKEY='animadome.ambiMute.'+slug;
  const DEF={ base:'mix', order:2, mode:'around' /* « tout autour » : conseillé */, spread:1.5, height:60, front:0, format:'wv', follow:true };
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const api=(act,body)=>fetch('/api/rec-ambi?do='+act+'&mix='+qm,{ method:'POST', headers:{ 'X-Animadome':'1' }, body:body||'' }).then(r=>r.text());
  const norm=p=>String(p).replace(/\\/g,'/').toLowerCase();
  const base=p=>String(p).split(/[\\/]/).pop().replace(/\.[^.]+$/,'');
  let info=null, S=null, win=null /* onglet */, polling=false, guide=null, guideStamp='', loadErr='', TL=null /* liste des sons, refaite quand quelque chose change */, avant=null /* place des events avant la création */;
  const VIEWDEF=()=>({ bands:[true,true,true], focus:40, contrast:false, mean:true });
  let view=VIEWDEF();   /* affichage seulement : ne change pas le fichier ; remis par défaut quand on quitte l'onglet */
  try{ Object.assign(view,JSON.parse(localStorage.getItem(VKEY)||'{}')); delete view.attacks; }catch(e){}
  const saveView=()=>{ try{ localStorage.setItem(VKEY,JSON.stringify(view)); }catch(e){} };
  let muted=new Set(); try{ muted=new Set(JSON.parse(localStorage.getItem(MKEY)||'[]')); }catch(e){}   /* sons décochés (par défaut tout est coché) */
  const saveMuted=()=>{ try{ localStorage.setItem(MKEY,JSON.stringify([...muted])); }catch(e){} };

  /* ---------- réglages de création ---------- */
  const newTrack=(path,on)=>({ path, on, mode:'stereo', az:0, el:90, width:60, gain:1 });   /* placement manuel : au centre (sommet) par défaut */
  const srcOf=t=>[].concat((info&&info.sources)||[]).find(s=>s.path===t.path)||{ path:t.path, label:base(t.path), group:t.add?'ajoutés':'', missing:false };
  const isMix=t=>srcOf(t).group==='mix', isAdd=t=>srcOf(t).group==='ajoutés';
  const inBase=s=>S.base==='pistes'?s.group==='pistes':S.base.startsWith('stems')?s.group==='stems'&&S.base==='stems:'+s.set:s.group==='mix';
  function merge(){   /* réglages enregistrés + fichiers présents ; une seule base active à la fois, les sons ajoutés toujours actifs */
    const sv=S||info.saved||{}, old=[].concat(sv.tracks||[]), byPath={}; old.forEach(t=>{ if(!t.dup) byPath[t.path]=t; });
    const src=info.sources=[].concat(info.sources||[]), g={}; for(const k in DEF) g[k]=sv[k]!=null?sv[k]:DEF[k];
    if(!sv.base){ const placed=s=>{ const t=byPath[s.path]; return t&&t.on&&(t.mode==='fixed'||t.mode==='path'); }, p=src.find(s=>(s.group==='pistes'||s.group==='stems')&&placed(s)); if(p) g.base=p.group==='stems'?'stems:'+p.set:'pistes'; }   /* réglages d'avant la 3.0 */
    if((g.base==='pistes'&&!src.some(s=>s.group==='pistes'))||(g.base.startsWith('stems')&&!src.some(s=>g.base==='stems:'+s.set))) g.base='mix';   /* fichiers disparus : retour au mix entier */
    g.height=[30,60,90].reduce((a,v)=>Math.abs(v-g.height)<Math.abs(a-g.height)?v:a);
    S=Object.assign(g,{ fixes:[].concat(sv.fixes||[]) });
    const tracks=src.map(s=>{ const t=byPath[s.path]||newTrack(s.path,true); if(t.mode==='stems') t.mode='stereo'; if(s.group==='ajoutés') t.add=true; t.on=s.group==='ajoutés'||inBase(s); return t; });
    old.filter(t=>t.dup).forEach(c=>{ let i=-1; tracks.forEach((t,k)=>{ if(t.path===c.path) i=k; }); if(i>=0){ c.on=tracks[i].on; tracks.splice(i+1,0,c); } });   /* copies d'un son placé : après leur original */
    const rang=t=>isMix(t)?0:isAdd(t)?2:1; S.tracks=tracks.map((t,i)=>[rang(t),i,t]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]).map(x=>x[2]); TL=null;
  }
  const active=()=>S?S.tracks.filter(t=>t.on):[];
  const placed=t=>t.mode==='fixed'||t.mode==='path';
  let saveTimer=0;
  const saveNow=()=>{ clearTimeout(saveTimer); saveTimer=0; return api('start',JSON.stringify(Object.assign({ saveOnly:true },S))).catch(()=>{}); };
  function save(){ TL=null; clearTimeout(saveTimer); saveTimer=setTimeout(()=>{ if(window.AMBI_PLACE) AMBI_PLACE(S);   /* les animations qui suivent le son se replacent tout de suite */ saveNow(); },600); }

  async function refresh(){
    let txt; try{ txt=await api('list'); info=JSON.parse(txt); loadErr=''; }
    catch(e){ loadErr=/^KO route|^$/.test(txt||'')?'Le serveur local est une ancienne version : ferme sa fenêtre et relance RUN_ANIMADOME.':('Serveur : '+(txt||e.message)); render(); return; }
    merge(); window.AMBI_CHANGED=!!info.audioChanged; if(window.AMBI_PLACE&&info.saved) AMBI_PLACE(S); loadGuide(); render();
    if(info.job && info.job.running) poll(); else prep();
  }
  function loadGuide(){
    const st=info.guide; if(!st||st==='0'||st===guideStamp) return; guideStamp=st;
    const sc=document.createElement('script'); sc.src=mixPath('ambisonie/ambi-guide.js')+'?v='+st;
    sc.onload=()=>{ guide=window.AMBI_GUIDE; TL=null; if(window.AMBI_PLACE&&S&&info.saved) AMBI_PLACE(S); if(guide&&guide.shared&&!(info&&info.saved)&&window.AMBI_PLACE) AMBI_PLACE(Object.assign({},guide.shared,{ tracks:guide.shared.tracks.map(t=>Object.assign({ on:true, path:t.name },t)) })); sc.remove(); render(); }; document.body.appendChild(sc);
  }
  /* son pas encore dans le fichier ambisonique : le serveur prépare une copie d'écoute et sa carte (job « prep »), pour l'entendre et le placer tout de suite */
  const prepG={}, tried=new Set();
  function prep(){
    if(!guide||guide.shared||!info.scene) return; const todo=[];
    active().forEach(t=>{ if(t.dup||isMix(t)) return; const s=srcOf(t); if(s.missing) return; const known=scIdx(t,true).length>0;
      if(!known&&s.guideOk&&!prepG[t.path]){ prepG[t.path]={}; fetch(mixPath(s.guide)+'?'+Date.now()).then(r=>r.text()).then(x=>{ const g=JSON.parse(x.slice(x.indexOf('{'),x.lastIndexOf('}')+1)); prepG[t.path]={ rate:g.rate, v:g.tracks[0].v }; TL=null; render(); }).catch(()=>{ delete prepG[t.path]; }); }
      if((!s.listenOk||(!known&&!s.guideOk))&&!tried.has(t.path)) todo.push(t.path); });
    if(!todo.length) return; todo.forEach(p=>tried.add(p)); saveNow().then(()=>api('prep',JSON.stringify({ paths:todo }))).then(r=>{ if(String(r).startsWith('OK')){ info.job={ type:'prep', running:true, progress:0, label:'préparation' }; renderJob(); poll(); } else todo.forEach(p=>tried.delete(p)); });
  }
  /* travail en arrière-plan : même barre (sous la timeline) que l'analyse de « Select Audio files », puis une fenêtre à la fin */
  let bar=null;
  function barPlace(){ const t=document.getElementById('tl'); if(!bar||!t) return; const r=t.getBoundingClientRect(), a=document.getElementById('anaBar'); Object.assign(bar.style,{ left:(scrollX+r.left)+'px', top:(scrollY+r.top+(a?33:17))+'px', width:r.width+'px' }); }
  function barUI(j){
    if(!j||!j.running){ if(bar){ bar.remove(); bar=null; } return; }
    if(!bar){ bar=document.createElement('div'); bar.id='ambiJobBar'; bar.style.cssText='position:absolute;height:14px;z-index:35;background:#1a1a28;border:1px solid #3a3a52;border-radius:4px;overflow:hidden;box-sizing:border-box';
      bar.innerHTML='<div class="anaF" style="position:absolute;left:0;top:0;bottom:0;width:0;background:linear-gradient(90deg,#ff9f43,#ff5fa2);transition:width .6s"></div><div class="anaT" style="position:absolute;left:0;right:0;top:0;text-align:center;font:600 10px/12px system-ui;color:#fff;text-shadow:0 1px 2px #000;white-space:nowrap"></div><button title="Annuler la création" style="position:absolute;right:2px;top:-1px;background:none;border:0;color:#fff;font:700 11px/12px system-ui;padding:0 4px">✕</button>';
      bar.querySelector('button').onclick=()=>{ if(confirm('Annuler ce travail ?')) api('cancel'); }; document.body.appendChild(bar); }
    bar.querySelector('.anaF').style.width=Math.round(100*j.progress)+'%'; bar.querySelector('.anaT').textContent='Ambisonie · '+(j.label||'démarrage')+' · '+Math.round(100*j.progress)+' %'; barPlace();
  }
  function donePop(j){
    if(!j||j.type==='prep'&&j.ok||/annulé/.test(j.log||'')) return; const exp=j.type==='export', create=j.type==='encode'&&j.ok;
    const L=create&&window.sonMap&&S&&S.follow!==false?sonMap().filter(x=>{ const a=avant&&avant.get(x.key); return x.src.startsWith('aj:')?!(a&&a.src===x.src):avant&&(a?a.src+a.cote:'')!==x.src+x.cote; }):[]; avant=null;
    const m=document.createElement('div'); m.id='verModal';
    m.innerHTML='<div class="vm-box" style="width:min(520px,94vw);max-height:84vh;overflow:auto"><div class="vm-h"><b>'+(j.ok?(exp?'Copie terminée':'Ton ambisonie est prête !'):j.type==='prep'?'La préparation du son a échoué':exp?'La copie a échoué':'La création de l’ambisonie a échoué')+'</b><button class="chip vm-x">×</button></div><div class="vm-b">'
      +(j.ok?(exp?'':'<div class="vm-t">'+(j.lowered?'La somme des sons saturait : le volume a été baissé automatiquement. ':'')+'Écoute-la dans l’onglet AMBISONIE.</div>'):'<div class="vm-t">Les fichiers déjà créés avant n’ont pas été remplacés.<pre style="white-space:pre-wrap;font-size:11px;max-height:160px;overflow:auto">'+esc(j.log||'')+'</pre></div>')
      +(L.length?'<div class="ambiTxt">'+L.length+(L.length>1?' events changent de place pour suivre leur son':' event change de place pour suivre son son')+'. Leur moment, leur couleur et leur effet ne changent pas. Décoche ceux qui doivent rester où ils étaient.</div><div style="max-height:34vh;overflow:auto">'+L.map(x=>'<label class="vm-t" style="display:flex;gap:8px;align-items:center;cursor:pointer"><input type="checkbox" checked data-fix="'+esc(x.key)+'"><span>'+fmtT(x.on)+' · <b>'+esc(x.name)+'</b> suit '+esc(x.quoi)+'</span></label>').join('')+'</div>':'')
      +'<div class="vm-r" style="justify-content:flex-end">'+(L.length>1?'<button class="chip" data-none>Tout décocher</button>':'')+'<button class="chip" data-x>'+(L.length?'Valider':'Fermer')+'</button></div></div></div>';
    const old=document.getElementById('verModal'); if(old) old.remove(); document.body.appendChild(m);
    m.addEventListener('change',e=>{ const k=e.target.dataset.fix; if(!k||!S) return; S.fixes=S.fixes.filter(x=>x!==k); if(!e.target.checked) S.fixes.push(k); save(); });
    m.addEventListener('click',e=>{ if(e.target.closest('[data-none]')){ m.querySelectorAll('[data-fix]').forEach(c=>{ c.checked=false; }); S.fixes=[...new Set(S.fixes.concat(L.map(x=>x.key)))]; save(); return; } if(e.target===m||e.target.closest('.vm-x,[data-x]')) m.remove(); });
  }
  async function poll(){
    if(polling) return; polling=true;
    for(;;){
      await new Promise(r=>setTimeout(r,1500));
      let j; try{ j=JSON.parse(await api('status')); }catch(e){ continue; }
      info.job=j; renderJob(); barUI(j); if(!j.running) break;
    }
    polling=false; const last=info.job; barUI(null); stopPlayers(); if(last.type==='encode'){ if(saveTimer) await saveNow(); S=null; undoS.length=redoS.length=0; tried.clear(); for(const k in prepG) delete prepG[k]; } await refresh(); if(info&&!(info.job&&info.job.running)){ info.job=last; renderJob(); }
    if(last.type==='encode'&&last.ok) for(let i=0;i<40&&guideStamp&&!guide;i++) await new Promise(r=>setTimeout(r,250)); if(last.type==='encode') await new Promise(r=>setTimeout(r,1200)); donePop(last);
  }

  /* ---------- fenêtre « Stems à séparer » (avant une analyse) : stems en plus ---------- */
  window.askStems=()=>new Promise(res=>{
    const opt=[['6s','Guitare et piano','Demucs 6 stems. Le piano attrape une partie des claviers et synthés. Environ +50 % sur la séparation.'],
      ['wind','Instruments à vent (bois)','Modèle UVR « Wind Inst ». Environ +10 min pour un mix d’une heure.'],
      ['reverb','Réverb / son sec','Sépare la réverb du son sec (modèle entraîné sur des voix : peu fiable sur une musique complète). Environ +15 min pour un mix d’une heure.']];
    const m=document.createElement('div'); m.style.cssText='position:fixed;inset:0;background:#000a;z-index:10001;display:flex;align-items:flex-start;justify-content:center;padding-top:14vh';
    m.innerHTML='<div style="width:min(520px,92vw);background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:12px 16px;font-size:13px;color:var(--fg);line-height:1.5">'
      +'<div style="font-weight:700;font-size:14px;margin-bottom:6px">Stems à séparer</div>'
      +'<div style="color:var(--mut)">La piste <b>Musique</b> (ou l’audio A s’il n’y en a pas) est toujours séparée en <b>batterie, basse, voix, reste</b> (et la batterie en éléments) : l’analyse en a besoin pour caler les animations.</div>'
      +'<div style="margin:8px 0 2px;font-weight:600">En plus (facultatif) : chaque stem donne une courbe et une direction que les animations peuvent suivre</div>'
      +opt.map(o=>'<label style="display:flex;gap:6px;align-items:flex-start;margin:4px 0;color:var(--fg)"><input type="checkbox" value="'+o[0]+'" style="margin-top:4px"><span><b>'+o[1]+'</b><br><span style="color:var(--mut);font-size:12px">'+o[2]+'</span></span></label>').join('')
      +'<div style="color:var(--mut);font-size:12px">Utile seulement si la musique contient ces instruments.</div>'
      +'<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px"><button class="chip" data-r="0">Annuler</button><button class="chip am-go" data-r="1">Lancer l’analyse</button></div></div>';
    document.body.appendChild(m);
    m.addEventListener('click',e=>{ const b=e.target.closest('[data-r]'); if(!b&&e.target!==m) return; const ok=b&&b.dataset.r==='1'; const v=[...m.querySelectorAll('input:checked')].map(x=>x.value); m.remove(); res(ok?v:null); });
  });

  /* ---------- styles ---------- */
  const css=document.createElement('style');
  css.textContent='#ambiWin{display:none;font-size:12px;color:var(--fg)} .side.ambimode > #ambiWin{display:flex;flex-direction:column;flex:1;min-height:0;overflow:auto} #ambiWin > *{flex:none} #ambiWin .am-final{margin-top:auto;position:sticky;bottom:-8px;margin-bottom:-8px;display:flex;justify-content:flex-end;padding:8px 0 4px;background:var(--panel);box-shadow:0 -6px 8px #0006} #ambiWin .am-final{gap:8px} #ambiWin .am-final [data-a=encode]:not(:disabled){background:linear-gradient(90deg,#ff9f43,#ff5fa2);border:0;color:#16161f;font-weight:700;font-size:13px;padding:8px 16px} .side.ambimode > :not(.tabs):not(#ambiWin):not(.promptbox){display:none !important} .side.ambimode .promptbox{order:9}'
    +'#ambiWin button{font-size:12px;padding:4px 10px} #ambiWin input[type=number]{width:54px;background:#262638;color:var(--fg);border:1px solid var(--line);border-radius:4px;padding:2px 4px;font:inherit}'
    +'.am-seg{display:inline-flex;flex-wrap:wrap;gap:4px} #ambiWin .am-seg .on{border-color:#ff9f45;color:#ffcf8a;background:#ff9f4526} .am-lab{min-width:104px} .am-t{border-top:1px solid var(--line);padding:6px 0} .am-r{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:3px 0} .am-n{font-weight:600;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
    +'.am-m{color:var(--mut)} .am-h{font-weight:700;font-size:13px;margin:2px 0 4px} .am-bar{height:6px;background:#262638;border-radius:3px;overflow:hidden} .am-bar i{display:block;height:100%;background:#ff9f45} #ambiWin pre{white-space:pre-wrap;word-break:break-word;color:var(--mut);font-size:11px;margin:4px 0;max-height:110px;overflow:auto}'
    +'.am-go{background:#2a1a10!important;border-color:#6a3a1a!important} #ambiCv{position:absolute;pointer-events:none;z-index:2;mix-blend-mode:screen}';
  css.textContent+='#ambiWin{line-height:1.55;padding:0 10px 8px;overflow-x:hidden!important} #ambiWin .am-t{padding:12px 0} #ambiWin .am-r{gap:8px 12px;margin:8px 0} #ambiWin .am-h{margin:0 0 6px;overflow-wrap:anywhere} #ambiWin .am-selrow{background:#ff9f4526;outline:1px solid #ff9f45;border-radius:6px;padding:4px 8px} #ambiWin summary{cursor:pointer;font-weight:700;font-size:13px} #ambiWin details>.am-r:first-of-type{margin-top:10px} #ambiWin .am-tag{font-size:11px;border-radius:4px;padding:0 6px;background:#4a3410;color:#ffc56b} #ambiWin input.am-time{width:58px;background:#262638;color:var(--fg);border:1px solid var(--line);border-radius:4px;padding:2px 4px;font:inherit}';
  css.textContent+='.ambiTxt{color:#9fdcf0;background:#2f9fc01c;border-left:3px solid #3fb6dc;border-radius:0 6px 6px 0;padding:6px 10px;margin:8px 0;font-size:12px;line-height:1.5;text-align:left} .ambiTxt b{color:#d3f1fb} .ambiTxt.warn{color:#ffcf8a;background:#ff9f4518;border-left-color:#ff9f45}';
  document.head.appendChild(css);

  const warn=(tool,txt)=>' <span class="toolWarn" data-tool="'+tool+'" title="'+txt+'" style="margin:0 0 0 4px"></span>';
  const num=(k,v,step,min,max,extra)=>'<input type="number" data-k="'+k+'" value="'+v+'" step="'+step+'" min="'+min+'" max="'+max+'" '+(extra||'')+'>';
  const credit='<div class="am-m" style="margin-top:8px">Encodeur stéréo → ambisonie : Benoît Maillet (<a href="https://github.com/BimBim134/ambisonic" target="_blank" rel="noopener" style="color:inherit">BimBim134/ambisonic</a>).</div>';

  /* ---------- ce qui est déjà dans le fichier ambisonique, ce qui attend ---------- */
  const scTracks=()=>[].concat((info&&info.scene&&info.scene.tracks)||[]);
  const same=(t,f)=>{ const p=norm(t.path); return f===p||f.endsWith('/'+p); };
  function scIdx(t,any){   /* indices d'un son dans la scène écrite ; any = aussi comme morceau du mix (pistes additionnées), pour sa carte */
    const mix=isMix(t), d=t.dup||0, out=[]; scTracks().forEach((s,i)=>{ if((s.copy||0)===d&&(mix?s.part==='mix':(any||!s.part)&&same(t,norm(s.file)))) out.push(i); }); return out; }
  const r1=x=>Math.round((+x||0)*100)/100;
  function stateOf(t){   /* '' = à jour, sinon 'nouveau' ou 'modifié' */
    const i=scIdx(t); if(!i.length) return 'nouveau'; const s=scTracks()[i[0]], mode=s.path?'path':s.az!=null?'fixed':'stereo';
    if(mode!==(t.mode==='path'&&!(t.traj&&t.traj.length)?'stereo':t.mode)||r1(s.part?s.vol:s.gain)!==r1(t.gain==null?1:t.gain)||r1(s.start)!==r1(t.start)) return 'modifié';
    if(mode==='fixed'&&(r1(s.az)!==r1(t.az)||r1(s.el)!==r1(t.el)||r1(s.width)!==r1(t.width))) return 'modifié';
    if(mode==='path'&&(r1(s.width)!==r1(t.width)||JSON.stringify([].concat(s.path).map(k=>[].concat(k).map(r1)))!==JSON.stringify(t.traj.map(k=>k.map(r1))))) return 'modifié';
    return ''; }
  function pending(){   /* { neuf, change } : sons ajoutés pas encore dans le fichier ; toute autre différence */
    const sc=info&&info.scene; if(!sc||!guide||guide.shared||![].concat(info.outputs||[]).length) return { rien:true };
    let neuf=0, change=info.audioNewer?1:0; active().forEach(t=>{ const e=stateOf(t); if(e==='nouveau'&&isAdd(t)) neuf++; else if(e) change++; });
    scTracks().forEach((s,i)=>{ if(!active().some(t=>scIdx(t).includes(i))) change++; });
    if(+sc.order!==+S.order||sc.mode!==S.mode||+sc.height!==+S.height||r1(sc.front)!==r1(S.front)||(S.mode==='front'&&r1(sc.spread)!==r1(S.spread))||(sc.format&&sc.format!==S.format)) change++;
    return { neuf, change }; }

  /* ---------- onglet ---------- */
  const T=(t,w)=>'<div class="ambiTxt'+(w?' warn':'')+'">'+t+'</div>';
  const open_={};   /* volets ouverts */
  const fold=(id,titre,corps)=>'<details class="am-t" data-d="'+id+'"'+(open_[id]?' open':'')+'><summary>'+titre+'</summary>'+corps+'</details>';
  const parse=x=>{ const a=String(x).trim().replace(',','.').split(':').map(Number); return a.some(isNaN)?NaN:a.reduce((s,v)=>s*60+v,0); };
  const stemSets=()=>[...new Set([].concat(info.sources||[]).filter(s=>s.group==='stems').map(s=>s.set))].sort();
  function baseHtml(){
    const src=[].concat(info.sources||[]), np=src.filter(s=>s.group==='pistes').length, c=info.pistes, sets=stemSets();
    const o=(v,t,tip)=>'<div class="am-r"><label title="'+tip+'"><input type="radio" name="amBase" data-base="'+esc(v)+'"'+(S.base===v?' checked':'')+'> '+t+'</label></div>';
    let h=T('Un seul son de départ à la fois : l’un remplace l’autre, sinon la musique compterait double. Séparer ne change rien à l’écoute <b>tant que tu ne déplaces rien</b> : choisis des pistes ou des stems seulement pour en placer un ailleurs.');
    h+=o('mix','Mix entier <span class="am-m">(conseillé)</span>','Toute la musique, répartie dans le dôme');
    const lu=src.find(s=>s.group==='mix'), perdu=lu&&/\.(mp3|m4a|ogg)$/i.test(lu.path)&&!info.complet;
    h+=info.complet?T('Il part de la version complète sans perte gardée dans le dossier du mix (mix-complet.flac).'):perdu?T('Aucune version sans perte du mix : l’ambisonie part de l’audio de lecture compressé. Donne le WAV ou le FLAC du mix en B dans « Select Audio files ».',true):'';
    if(np) h+=o('pistes','Mes pistes séparées ('+np+')','Les pistes que tu as données à l’analyse (B)');
    sets.forEach(s=>{ h+=o('stems:'+s,'Stems : '+src.filter(x=>x.set===s).map(x=>esc(x.label)).join(', '),'Stems séparés de « '+esc(s)+' »'); });
    if(np&&c) h+=c.ok?'':T('Tes pistes additionnées ne redonnent pas exactement le mix (écart '+c.ecart+' %) : avec elles, l’ambisonie ne sonnera pas comme ce que tu écoutes.',true);
    if(!sets.length) h+='<div class="am-r"><button class="chip" data-a="separer" title="Batterie, basse, voix et reste, à placer ensuite un par un">Séparer la musique en stems…</button>'+warn('analysis','Nécessite les outils d’analyse (Python, demucs) et ffmpeg')+'</div>';
    return '<div class="am-h">Son de départ</div>'+h;
  }
  /* choix d'une valeur : boutons côte à côte (pas de menu déroulant dans l'onglet : demande de l'auteur) */
  const seg=(k,tip,L)=>'<span class="am-seg" title="'+tip+'">'+L.map(o=>'<button class="chip'+(String(S[k])===String(o[0])?' on':'')+'" data-a="set" data-k="'+k+'" data-val="'+o[0]+'">'+o[1]+'</button>').join('')+'</span>';
  function setHtml(){   /* le seul volet de l'onglet : tout ce qu'on règle rarement */
    const L=(t,x)=>'<div class="am-r"><span class="am-m am-lab">'+t+'</span>'+x+'</div>';
    let h=baseHtml()+'<div class="am-h" style="margin-top:14px">Fichier</div>'
      +L('Répartition',seg('mode','Comment un son qui n’est pas placé est étalé. Tout autour : sans avant ni arrière. Face au nord : réglage de Benoît Maillet, pour un public tourné du même côté.',[['around','tout autour (conseillé)'],['front','face au nord']]));
    if(S.mode==='front') h+=L('Ouverture°','<label title="Arc couvert autour du nord. 270° = réglage de Benoît Maillet. Au-delà, un son au milieu de la stéréo ne s’entend presque plus au sud.">'+num('spread',Math.round(S.spread*180),15,0,360,'data-g="spread"')+'</label>');
    h+=L('Hauteur du son',seg('height','Hauteur atteinte par les sons répartis : 90° = jusqu’au sommet du dôme. Ne concerne que le son : les animations gardent leur hauteur habituelle.',[[30,'30°'],[60,'60°'],[90,'90°']]))
      +L('Finesse',seg('order','Finesse des directions : (ordre + 1)² canaux. Ordre 2 conseillé ; ses 4 premiers canaux forment l’ordre 1.',[1,2,3].map(o=>[o,'ordre '+o+' · '+((o+1)*(o+1))+' canaux'])))
      +L('Rotation°','<label title="Fait tourner tout le champ sonore (degrés, + = vers l’ouest). 0 = nord en haut de l’écran.">'+num('front',S.front,5,-180,180,'data-g="front"')+'</label>')
      +L('Format',seg('format','WavPack : même qualité, environ 40 % plus léger.',[['wv','WavPack sans perte'],['wav','WAV 24 bits']]));
    [].concat(info.outputs||[]).forEach(o=>{ h+='<div class="am-m">'+esc(o.name)+' · '+(o.mb>999?(o.mb/1024).toFixed(1)+' Go':o.mb+' Mo')+' · '+esc(o.date)+'</div>'; });
    return fold('set','Réglages de l’ambisonie',h+credit);
  }
  function rowHtml(x){
    const t=x.t||{}, sh=guide.shared, add=!sh&&isAdd(t), mix=x.mix, st=sh?'':stateOf(t), s=sh?{}:srcOf(t), wait=!sh&&!x.v&&!s.missing;
    let h='<div class="am-t'+(x.key===selKey?' am-selrow':'')+'" style="padding:6px 8px"><div class="am-r" style="margin:0"><label style="min-width:0;flex:1;display:flex;gap:8px;align-items:center" title="Coché = entendu et montré ici (n’enlève rien du fichier)"><input type="checkbox" data-a="act" data-key="'+esc(x.key)+'" '+(muted.has(x.key)?'':'checked')+'> <span class="am-n" title="'+esc(x.file)+'">'+esc(x.label)+'</span></label>'
      +(s.missing?'<span style="color:#ff6b6b">introuvable</span>':wait?'<span class="am-m">préparation…</span>':st&&!pend.rien?'<span class="am-tag" title="Pas encore dans le fichier ambisonique : bouton du bas">'+st+'</span>':'')+'</div>'
      +'<div class="am-r" style="margin:4px 0 0"><span class="am-m">'+(t.mode==='fixed'?'placé · '+Math.round(t.az)+'° / '+Math.round(t.el)+'°':t.mode==='path'?'placé · animé':'réparti dans tout le dôme')+'</span>';
    if(!sh){
      if(add) h+='<label class="am-m" title="Moment du mix où ce son commence (min:s)">commence à <input class="am-time" data-start="'+esc(x.key)+'" value="'+fmtT(+t.start||0)+'"></label><button class="chip" data-a="ici" data-key="'+esc(x.key)+'" title="Commence à l’instant de la tête de lecture">ici</button>';
      if(t.mode!=='path') h+='<button class="chip" data-a="place" data-key="'+esc(x.key)+'" title="'+(t.mode==='fixed'?'Revenir à la répartition dans tout le dôme':'Une croix apparaît au centre de la vue 2D : glisse-la où tu veux')+'">'+(t.mode==='fixed'?'répartir':'placer')+'</button>';
      if(placed(t)) h+='<button class="chip" data-a="dup" data-key="'+esc(x.key)+'" title="Le même son à un autre endroit : une seconde croix apparaît, à glisser où tu veux">dupliquer</button>';
      if(add||t.dup) h+='<button class="chip" data-a="del" data-key="'+esc(x.key)+'" title="Retirer ce son">✕</button>';
    }
    return h+'</div>'+(mix&&placed(t)?T('Tout le mix se déplace d’un bloc. Les animations n’en tiennent pas compte : un seul point ne dit pas d’où vient chaque son.'):'')+'</div>';
  }
  let pend={ rien:true };
  function tabHtml(){
    let h='<div class="am-job"></div>';
    if(loadErr) return h+'<div style="color:#ff6b6b">'+esc(loadErr)+'</div>';
    if(!info||!S) return h+'<div class="am-m">chargement…</div>';
    if(!info.encoder) h+='<div style="color:#ff6b6b">Encodeur absent : lance Ambisonie\\ambisonic\\build-cli.ps1 une fois.</div>';
    if(info.audioChanged) h+=T('L’audio du mix a changé depuis l’analyse : relance l’analyse (« Select Audio Files »), sinon les animations et l’ambisonie ne tomberont plus juste.',true);
    pend=pending(); const busy=info.job&&info.job.running&&info.job.type!=='prep', go=(txt,on,tip)=>'<button class="chip" data-a="encode"'+(on&&!busy?'':' disabled')+' title="'+tip+'">'+txt+(on?warn('ffmpeg','La création nécessite ffmpeg'):'')+'</button>';
    if(!guide||(pend.rien&&!guide.shared)){
      h+=T('Ce mix n’a pas encore d’ambisonie. Elle se crée toute seule à la fin de l’analyse (« Select Audio Files »). Si l’analyse est déjà faite, crée-la ici : le mix entier est réparti dans le dôme, puis tu pourras y ajouter des sons.');
      return h+setHtml()+'<div class="am-final">'+go('Créer l’ambisonie du mix',true,'Écrit le fichier ambisonique du mix')+'</div>';
    }
    const list=trackList().filter((x,i,L)=>L.findIndex(y=>y.key===x.key)===i);
    if(guide.shared) h+=T('Carte publiée par '+esc(guide.shared.from)+' avec les phases, sans écoute son par son. « Créer l’ambisonie du mix » la remplace par la tienne.');
    else h+=T('Le mix entier est déjà dans le dôme. Ici, tu <b>ajoutes</b> d’autres sons (bruitages, voix, instruments), tu leur donnes une place ou un trajet, puis « Ajouter à l’ambisonie ».');
    h+=list.map(rowHtml).join('');
    if(guide.shared) return h+'<div class="am-final">'+go('Créer l’ambisonie du mix',true,'Écrit ton propre fichier ambisonique')+'</div>';
    h+='<div class="am-r" style="justify-content:center"><button class="chip" data-a="add" title="WAV, FLAC ou MP3, en bonne qualité ; les fichiers restent à leur place sur ton ordinateur">+ Ajouter un son</button></div>';
    if(!list.some(x=>isAdd(x.t))) h+=T('N’ajoute pas un son déjà présent dans le mix : il s’entendrait deux fois. Pour déplacer un instrument du mix : « Réglages de l’ambisonie », « Son de départ ».');
    h+=selHtml();
    if(list.some(x=>placed(x.t))) h+='<div class="am-r"><label title="Rendu au casque des sons placés là où sont leurs croix (binaural du navigateur, approché) ; les sons répartis restent en stéréo. Se coupe en quittant l’onglet."><input type="checkbox" data-a="retour" '+(retour?'checked':'')+'> Écouter les places au casque</label></div>';
    const suit=window.sonMap&&S.follow!==false?sonMap():[], aj=suit.filter(x=>x.src.startsWith('aj:')).length;
    h+='<div class="am-t"><div class="am-r" style="margin:0"><label title="Chaque event va du côté du son qu’il accompagne, tout seul, sans IA. Seule sa place change, jamais son moment, sa couleur ni son effet. Un son au milieu ne déplace rien. Les animations de base ne bougent que si elles ont été créées pour suivre un son."><input type="checkbox" data-g="follow" '+(S.follow!==false?'checked':'')+'> Les events suivent les sons</label>'
      +(suit.length?'<span class="am-m">'+suit.length+' dans ce mix'+(aj?', dont '+aj+' avec un son ajouté':'')+'</span>':'')
      +(S.fixes.length?'<span class="am-m">· '+S.fixes.length+' gardé'+(S.fixes.length>1?'s':'')+' à sa place</span><button class="chip" data-a="libre">tout laisser suivre</button>':'')+'</div></div>';
    h+=setHtml();
    return h+'<div class="am-final"><button class="chip" data-a="export" title="Copie le fichier ambisonique où tu veux">Exporter…</button>'
      +(pend.neuf?go('Ajouter à l’ambisonie ('+pend.neuf+')',true,'Refait le fichier : le son de départ d’origine + tes sons. Tu pourras toujours les déplacer ou les retirer.'):pend.change?go('Mettre à jour l’ambisonie',true,'Refait le fichier avec les réglages et les places actuels'):go('Ambisonie à jour ✓',false,'Tout ce que tu vois est dans le fichier'))+'</div>';
  }
  function render(){
    if(win){ const sc=win.scrollTop; win.innerHTML=tabHtml(); win.scrollTop=sc; }
    renderJob(); if(window.toolApply) toolApply();
  }
  function renderJob(){ document.querySelectorAll('#ambiWin .am-job').forEach(jobInto); }
  function jobInto(box){
    const j=info&&info.job;
    if(!j||!j.type||(!j.running&&/annulé/.test(j.log||''))){ box.innerHTML=''; return; }
    const what=j.type==='prep'?'Préparation':j.type==='export'?'Copie':'Création';
    if(j.running) box.innerHTML='<div class="am-r"><span>'+what+' : '+esc(j.label||'démarrage')+' · '+Math.round(j.progress*100)+' %</span><button class="chip" data-a="cancel" style="margin-left:auto">Annuler</button></div><div class="am-bar"><i style="width:'+(j.progress*100)+'%"></i></div>';
    else if(j.ok) box.innerHTML='';   /* la réussite (et le volume baissé) s'annonce dans la fenêtre de fin */
    else box.innerHTML='<div style="color:#ff6b6b">'+what+' : échec.</div><pre>'+esc(j.log)+'</pre>';
  }

  async function launch(act,body){
    while(info.job&&info.job.running&&info.job.type==='prep') await new Promise(r=>setTimeout(r,400));   /* la préparation d'un son est courte : on l'attend */
    const type=act==='export'?'export':'encode'; if(type==='encode'){ clearTimeout(saveTimer); saveTimer=0; avant=window.sonMap?new Map(sonMap().map(x=>[x.key,x])):null; body=JSON.stringify(body); }
    const r=await api(act,body).catch(e=>'KO '+e.message);
    if(r==='ANNULE') return;
    if(!r.startsWith('OK')){ info.job={ type, running:false, ok:false, log:r.replace(/^KO\s*/,'') }; render(); return; }
    info.job={ type, running:true, progress:0, label:'démarrage' }; render(); barUI(info.job); poll();
  }
  window.AMBI_WATCH=()=>{ if(!polling){ S=null; undoS.length=redoS.length=0; refresh(); } };   /* fin d'analyse (« Select Audio files ») : l'ambisonie du mix se crée côté serveur, la page suit son avancement */
  async function addFiles(r){
    if(!r||/^KO/.test(r)) return; const old=new Set(S.tracks.map(t=>t.path)), base0=new Set([].concat(info.sources||[]).filter(s=>s.group!=='ajoutés').map(s=>norm(s.path).split('/').pop())), dbl=[];
    r.split('|').forEach(p=>{ if(!p||old.has(p)) return; if(base0.has(norm(p).split('/').pop())&&!confirm('« '+base(p)+' » fait déjà partie de ce mix : il s’entendrait deux fois.\n\nL’ajouter quand même ?')) return;
      S.tracks.push(Object.assign(newTrack(p,true),{ add:true, start:0 })); dbl.push(p); });
    if(!dbl.length) return; await saveNow(); await refresh(); const x=trackList().find(x=>x.t.path===dbl[0]); if(x){ selKey=x.key; render(); }
  }
  function onClick(e){
    const el=e.target.closest('[data-a]'); if(!el) return; const a=el.dataset.a;
    if(a==='act'){ const k=el.dataset.key; if(el.checked) muted.delete(k); else muted.add(k); saveMuted(); shown.fill(0); return; }
    if(a==='place'){ const x=trackList().find(x=>x.key===el.dataset.key); if(x){ remember(x.t); x.t.mode=x.t.mode==='fixed'?'stereo':'fixed'; if(x.t.mode==='fixed') selKey=x.key; shown.fill(0); save(); render(); } return; }
    if(a==='retour'){ retour=el.checked; audioSync(); return; }
    if(a==='clear'){ const t=selKey&&trackOf(selKey); if(t) clearKeys(t); return; }
    if(a==='dup'){ const x=trackList().find(x=>x.key===el.dataset.key); if(x) duplicate(x); return; }
    if(a==='del'){ const x=trackList().find(x=>x.key===el.dataset.key); if(x&&(x.t.dup||confirm('Retirer « '+x.label+' » de l’ambisonie ?\n\nLe fichier son n’est pas effacé de ton ordinateur.'))){ S.tracks=S.tracks.filter(t=>t!==x.t&&(x.t.dup||t.path!==x.t.path)); info.sources=[].concat(info.sources||[]).filter(s=>x.t.dup||s.path!==x.t.path); if(selKey===x.key) selKey=''; shown.fill(0); save(); render(); } return; }
    if(a==='ici'){ const t=trackOf(el.dataset.key); if(t){ setStart(t,player.currentTime); } return; }
    if(a==='add'){ api('pick').then(addFiles); return; }
    if(a==='set'){ const k=el.dataset.k, v=el.dataset.val; S[k]=k==='mode'||k==='format'?v:+v; save(); render(); return; }
    if(a==='libre'){ S.fixes=[]; save(); render(); return; }
    if(a==='separer'){ if(confirm('Séparer la musique en batterie, basse, voix et reste ?\n\nC’est long (à peu près la durée du mix sans carte graphique récente) et lourd (plusieurs centaines de Mo). Utile seulement si tu veux placer un de ces instruments ailleurs.\n\nL’ambisonie sera refaite avec ces stems à la place du mix entier : à l’écoute, rien ne change tant que tu n’en déplaces pas un.')) launch('start',Object.assign({},S,{ base:'stems', tracks:S.tracks.map(t=>Object.assign({},t,{ on:isMix(t)||isAdd(t) })) })); return; }
    if(a==='encode'){ launch('start',S); return; }
    if(a==='export'){ launch('export',''); return; }
    if(a==='cancel') api('cancel');
  }
  function setStart(t,v){ const d=v-(+t.start||0); if(!isFinite(v)||v<0||!d||(typeof DUR==='number'&&v>=DUR)) { render(); return; } remember(t); v=Math.round(v*20)/20; S.tracks.forEach(c=>{ if(c.path!==t.path) return; c.start=v; if(c.traj) c.traj.forEach(k=>{ k[0]=Math.max(0,Math.round((k[0]+d)*20)/20); }); }); save(); render(); }   /* le trajet suit le son, celui de ses copies aussi */
  function duplicate(x){
    const n=1+Math.max(0,...S.tracks.filter(t=>t.path===x.t.path).map(t=>t.dup||0)), p=posAt(x.t,player.currentTime)||[0,90];
    const copy=Object.assign({},x.t,{ dup:n, on:true, mode:'fixed', az:(((p[0]+60)%360)+540)%360-180, el:p[1]>75?45:p[1] }); delete copy.traj;
    S.tracks.splice(S.tracks.indexOf(x.t)+1,0,copy); selKey=(x.mix?'mix':norm(x.file))+'#'+n; shown.fill(0); save(); render();
  }
  function onChange(e){
    const el=e.target, g=el.dataset.g, v=el.dataset.v;
    if(el.dataset.s){ const j=+el.dataset.s, lvl=+el.dataset.lvl, val=j===4?(el.checked?lvl:lvl-1):j===5?el.value/100:+el.value; setSel(j,val,e.type==='change'); if(j===3){ const w=el.parentElement.querySelector('[data-sel=w]'); if(w) w.textContent=val+'°'; } if(j===5){ const w=el.parentElement.querySelector('[data-sel=v]'); if(w) w.textContent=el.value+' %'; } if(e.type==='change') render(); return; }
    if(v){ if(v==='band') view.bands[+el.dataset.b]=el.checked; else view[v]=(v==='contrast'||v==='mean')?el.checked:+el.value; shown.fill(0); saveView(); return; }
    if(el.dataset.start){ const t=trackOf(el.dataset.start); if(t&&e.type==='change') setStart(t,parse(el.value)); return; }
    if(el.dataset.base){ S.base=el.dataset.base; selKey=''; merge(); shown.fill(0); save(); render(); if(S.base==='pistes'&&!info.pistes) api('compare').then(r=>{ info.pistes=JSON.parse(r); render(); }).catch(()=>{}); prep(); return; }
    if(g){ S[g]=el.type==='checkbox'?el.checked:g==='spread'?+el.value/180:+el.value; save(); if(e.type==='change') render(); return; }
  }
  function wire(box){
    box.addEventListener('click',onClick); box.addEventListener('change',onChange);
    box.addEventListener('input',e=>{ if(e.target.type==='number'||e.target.type==='range') onChange(e); });
    box.addEventListener('keydown',e=>{ e.stopPropagation(); if(e.key==='Enter'&&e.target.dataset.start) e.target.blur(); }); box.addEventListener('toggle',e=>{ if(e.target.dataset.d) open_[e.target.dataset.d]=e.target.open; },true);
  }

  /* ---------- onglet du panneau de droite ---------- */
  const side=document.querySelector('.side'), tabs=side&&side.querySelector('.tabs');
  let tab=null;
  const isOpen=()=>!!side&&side.classList.contains('ambimode');
  function shut(){ if(!isOpen()) return; side.classList.remove('ambimode'); document.body.classList.remove('ambiTab'); tab.classList.remove('on'); window.AMBI_LOCK=false; selKey=''; retour=false; setGuide(showGuide()); resetView(); if(window.syncTabs) syncTabs(); audioSync(); }
  function open(){
    if(window.geoSetView && side.classList.contains('geomode')) geoSetView(false);
    if(window.eventSetView) eventSetView(false);
    side.classList.add('ambimode'); document.body.classList.add('ambiTab'); tab.classList.add('on'); const d=document.getElementById('tabDesc'); if(d) d.classList.remove('on');
    window.AMBI_LOCK=true; setGuide(true); try{ if(typeof curveExit==='function') curveExit(); }catch(e){}
    render(); refresh();
  }
  if(tabs){
    tab=document.createElement('button'); tab.className='tab'; tab.id='tabAmbi'; tab.textContent='AMBISONIE'; tab.title='Le son dans le dôme : l’écouter, le voir, y ajouter des sons et les placer';
    tab.onclick=()=>{ tab.blur(); open(); }; tabs.appendChild(tab);
    win=document.createElement('div'); win.id='ambiWin'; side.appendChild(win); { const it=document.createElement('div'); it.id='ambiIntro'; it.className='tab-intro'; it.textContent='Le son dans le dôme : ajoute des sons et donne-leur une place.'; side.insertBefore(it,win); } wire(win);
    for(const id of ['tabDesc','tabEvent']){ const t=document.getElementById(id); if(t) t.addEventListener('click',shut); }
    new MutationObserver(()=>{ if(side.classList.contains('eventmode')||side.classList.contains('geomode')) shut(); }).observe(side,{ attributes:true, attributeFilter:['class'] });
  }

  /* ---------- bouton « Visualiser ambisonie » dans la barre des vues ---------- */
  const showGuide=()=>{ try{ return localStorage.getItem(GKEY)==='1'; }catch(e){ return false; } };
  let guideOn=showGuide(), visBtn=null, ctl=null, zoneOn=false, zoneBtn=null;
  /* barre de l'ambisonie : en bas de la vue (2D / 3D) */
  css.textContent+='#ambiBar{position:absolute;left:50%;bottom:8px;transform:translateX(-50%);z-index:3;display:flex;gap:6px;align-items:center;flex-wrap:nowrap;justify-content:center;white-space:nowrap;line-height:normal}'
    +'#ambiBar .chip{font-size:11px;padding:3px 10px} #ambiCtl{display:flex;gap:6px;align-items:center;flex-wrap:nowrap;font-size:11px;color:var(--mut);background:#000a;border-radius:8px;padding:3px 8px}'
    +'#ambiCtl label{display:inline-flex;gap:3px;align-items:center;white-space:nowrap} body.cineOn #ambiBar{display:none}'
    +'.am-sw{position:relative;width:28px;height:15px;border-radius:8px;background:#3a3a50;transition:background .2s;flex:none} .am-sw::after{content:"";position:absolute;left:2px;top:2px;width:11px;height:11px;border-radius:50%;background:#ccd;transition:left .2s}'
    +'#ambiZone:checked+.am-sw{background:#ff9f45} #ambiZone:checked+.am-sw::after{left:15px} #ambiZoneLab.off{opacity:.4;cursor:not-allowed}';
  css.textContent+='#ambiBar{gap:4px!important} #ambiBar .chip{font-size:10px!important;padding:3px 7px!important} #ambiCtl,#ambiZoneLab{font-size:10px!important;gap:4px!important;padding:3px 6px!important} #ambiCtl label{gap:2px!important} #ambiCtl input{margin:0} #ambiCtl input[type=range]{width:40px!important}';
  if(wrap){
    const bar=document.createElement('div'); bar.id='ambiBar'; wrap.appendChild(bar);
    visBtn=document.createElement('button'); visBtn.className='chip'+(guideOn?' on':''); visBtn.id='ambiVisBtn'; visBtn.textContent='Visualiser ambisonie';
    visBtn.title='(Sans ambisonie : « Visualiser stéréo » = côté gauche/droite de chaque son, mesuré à l’analyse ; gauche à l’ouest, droite à l’est.) Affiche sous les LEDs d’où vient le son : carte en 2D, nuage de points en 3D. Rouge = grave, vert = médium, bleu = aigu ; croix = son en placement manuel. Nord = haut. Les sons se choisissent dans l’onglet Ambisonie.';
    visBtn.onclick=()=>{ visBtn.blur(); guideOn=!guideOn; visBtn.classList.toggle('on',guideOn); if(!isOpen()) try{ localStorage.setItem(GKEY,guideOn?'1':'0'); }catch(e){}   /* onglet Ambisonie : coché à chaque ouverture, décochable ; ce choix-là n’est pas mémorisé */ if(guideOn&&!info) refresh(); if(!guideOn) resetView(); syncCtl(); };
    const row1=document.createElement('div'); row1.style.cssText='display:flex;gap:6px;align-items:center'; bar.appendChild(row1); row1.appendChild(visBtn);
    /* réglages d'affichage : visibles seulement quand la visualisation est cochée */
    ctl=document.createElement('div'); ctl.id='ambiCtl';
    const band=(i,txt)=>'<label title="Afficher cette bande de fréquences"><input type="checkbox" data-v="band" data-b="'+i+'" '+(view.bands[i]?'checked':'')+'><span style="color:rgb('+BANDS[i]+')">'+txt+'</span></label>';
    ctl.innerHTML=band(0,'grave')+band(1,'médium')+band(2,'aigu')
      +'<label title="À gauche : tous les détails. À droite : seulement les sons les plus forts.">détail <input type="range" data-v="focus" min="0" max="100" value="'+view.focus+'" style="width:50px"> forts</label>'
      +'<label title="Contraste : retire ce qui est commun à toutes les directions (à chaque hauteur) ; seul ce qui penche d’un côté s’allume. Un son bien réparti tout autour n’affiche presque rien."><input type="checkbox" data-v="contrast" '+(view.contrast?'checked':'')+'> contraste</label>'
      +'<label title="Cercle blanc : la direction moyenne du son (centre de son énergie)"><input type="checkbox" data-v="mean" '+(view.mean?'checked':'')+'> visualiser moyenne</label>'
      +'<label id="ambiZoneLab" title="N’entendre et ne voir que le son qui vient de la zone sélectionnée dans GéoLists (barres sélectionnées). Grisé tant qu’aucune zone n’est sélectionnée."><input type="checkbox" id="ambiZone" hidden><span class="am-sw"></span> écouter la zone</label>';
    bar.appendChild(ctl); { const zl=document.getElementById('ambiZoneLab'); zl.style.cssText='background:#000a;border-radius:8px;padding:3px 8px;font-size:11px;color:var(--mut)'; row1.appendChild(zl); } ctl.addEventListener('change',onChange); ctl.addEventListener('input',e=>{ if(e.target.type==='range') onChange(e); });
    zoneBtn=document.getElementById('ambiZone');
    document.getElementById('ambiZoneLab').addEventListener('click',e=>{ e.preventDefault(); if(!zoneOn&&!barSel.size) return; if(!zoneOn&&!listenReady()){ alert('Il faut d’abord créer l’ambisonie du mix (onglet AMBISONIE).'); return; } setZone(!zoneOn); });
    setInterval(()=>{ const lab=document.getElementById('ambiZoneLab'); lab.classList.toggle('off',!barSel.size); if(zoneOn&&!barSel.size) setZone(false); },400);
  }
  function setGuide(on){ guideOn=on; if(visBtn) visBtn.classList.toggle('on',on); syncCtl(); }   /* sans changer le choix mémorisé */
  function setZone(on){ zoneOn=on; if(zoneBtn) zoneBtn.checked=on; zoneKey=''; shown.fill(0); audioSync(); }
  function resetView(){   /* boutons du bas : valeurs par défaut (pour ne pas oublier une case décochée) */
    view=VIEWDEF(); saveView(); if(zoneOn) setZone(false); shown.fill(0);
    if(ctl){ ctl.querySelectorAll('[data-v=band]').forEach(x=>{ x.checked=true; }); ctl.querySelector('[data-v=focus]').value=view.focus; ctl.querySelector('[data-v=contrast]').checked=false; ctl.querySelector('[data-v=mean]').checked=true; }
  }
  /* « Visualiser ambisonie » n'existe que si la carte d'ambisonie a été calculée (sinon : rien à montrer) */
  const stereoOK=()=>!guide&&!!(window.POS&&window.POS.src);   /* pas d'ambisonie mais une direction gauche/droite mesurée à l'analyse (positions.js) */
  function syncVis(){ const ok=!!guide||stereoOK(); if(visBtn){ visBtn.style.display=ok?'':'none'; const t=guide?'Visualiser ambisonie':'Visualiser stéréo'; if(visBtn.textContent!==t) visBtn.textContent=t; } if(!ok&&guideOn&&!isOpen()) setGuide(false); syncCtl(); }
  setInterval(syncVis,400);
  function syncCtl(){ const gg=guideOn&&!!guide; if(ctl){ ctl.style.display=gg?'flex':'none'; const zl=document.getElementById('ambiZoneLab'); if(zl) zl.style.display=gg?'inline-flex':'none'; } if(!guideOn&&zoneOn) setZone(false); }

  /* ---------- guide : énergie par direction ---------- */
  const NAZ=48, NEL=10;
  let over=null, ox=null;
  const sprites=BANDS.map(c=>{ const s=document.createElement('canvas'); s.width=s.height=128; const g=s.getContext('2d'), gr=g.createRadialGradient(64,64,0,64,64,64); gr.addColorStop(0,'rgba('+c+',1)'); gr.addColorStop(.5,'rgba('+c+',.35)'); gr.addColorStop(1,'rgba('+c+',0)'); g.fillStyle=gr; g.fillRect(0,0,128,128); return s; });
  const shown=new Float32Array(NAZ*NEL*3), now=new Float32Array(NAZ*NEL*3);
  let peak=3e-5;

  /* sons du guide (même ordre que la scène convertie) ; chacun suit son réglage actuel quand il existe */
  function trackList(){   /* une entrée par source de niveaux ; plusieurs entrées de même clé = les morceaux d'un même son (le mix additionné depuis ses pistes) */
    if(TL) return TL;
    if(guide&&guide.shared) return TL=guide.tracks.map((g,i)=>{ const t=Object.assign({ on:true, mode:'stereo', gain:1 }, guide.shared.tracks[i]), mix=t.part==='mix'; return { v:g.v, rate:guide.rate, off:0, t, mix, key:mix?'mix':'shared'+i, file:t.name||'', label:mix?'Mix entier':base(t.name||('son '+(i+1))) }; });
    if(!S||!guide) return [];
    const out=[], sc=scTracks();
    active().forEach(t=>{
      const mix=isMix(t), s=srcOf(t), key=(mix?'mix':norm(t.path))+(t.dup?'#'+t.dup:''), x={ t, mix, key, file:t.path, label:(mix?'Mix entier':s.label)+(t.dup?' (copie '+t.dup+')':'') };
      let ix=scIdx(t,true); if(!ix.length&&t.dup) ix=scIdx(Object.assign({},t,{ dup:0 }),true);
      if(!ix.length&&mix) ix=sc.map((q,i)=>i).filter(i=>!sc[i].add&&/\/tracks\//.test(norm(sc[i].file)));   /* fichier fait avec les pistes : ensemble, elles sont le mix */
      ix=ix.filter(i=>guide.tracks[i]);
      if(ix.length) ix.forEach(i=>out.push(Object.assign({},x,{ v:guide.tracks[i].v, rate:guide.rate, off:(+t.start||0)-(+sc[i].start||0) })));
      else { const p=prepG[t.path]||{}; out.push(Object.assign({},x,{ v:p.v||null, rate:p.rate||20, off:+t.start||0 })); }
    });
    return TL=out;
  }
  function rw(rings,k,h){ if(rings<2) return 1; let sum=0; for(let j=0;j<rings;j++) sum+=Math.cos(h*j/(rings-1)*D2R); return Math.cos(h*k/(rings-1)*D2R)/sum; }   /* poids d'une rangée : sa taille, comme l'encodeur */
  function add(az,el,band,e){
    const a=((Math.round(az/(360/NAZ))%NAZ)+NAZ)%NAZ, r=Math.max(0,Math.min(NEL-1,Math.round(el/90*(NEL-1))));
    now[(r*NAZ+a)*3+band]+=e;
  }
  /* son placé à l'instant donné : [azimut, élévation, étendue°, symétrie 0..2, volume], ou null.
     Clef = [t, az, el, étendue, symétrie, volume] (étendue / volume absents = ceux de la piste ; symétrie 1 = aussi au point opposé par le centre du dôme, 2 = double : quatre points à 90°, même hauteur) ; l'encodeur lit le même format. */
  function posAt(t,time){
    if(!t||(t.mode!=='fixed'&&t.mode!=='path')) return null;
    const W=+t.width||0, V=t.gain==null?1:+t.gain;
    if(t.mode==='path'&&t.traj&&t.traj.length){
      const p=t.traj; let i=0; while(i<p.length-1&&p[i+1][0]<=time) i++; const A=p[i], B=p[Math.min(i+1,p.length-1)], u=B[0]>A[0]?Math.max(0,Math.min(1,(time-A[0])/(B[0]-A[0]))):0;
      const v=(k,j)=>k[j]!=null&&!((j===3||j===5)&&k[j]<0)?+k[j]:(j===3?W:j===5?V:0), m=j=>v(A,j)+(v(B,j)-v(A,j))*u;
      return [m(1),m(2),m(3),Math.max(0,Math.min(2,m(4))),Math.max(0,m(5))];
    }
    return [+t.az||0,+t.el||0,W,0,V];
  }
  function symPts(s){ const a=Math.min(1,s), b=Math.max(0,s-1), main=s>1?.5-.25*b:1-.5*a, opp=s>1?.5-.25*b:.5*a; return [[0,main],[180,opp],[90,.25*b],[270,.25*b]].filter(x=>x[1]>.001); }   /* [décalage d'azimut, part] : comme l'encodeur */
  const near=(ref,a)=>a+360*Math.round((ref-a)/360);   /* même direction, au plus près de ref : un son passe par le plus court chemin */
  function unwrap(P){ for(let i=1;i<P.length;i++) P[i][1]=near(P[i-1][1],P[i][1]); }
  function accumulate(time,list){
    now.fill(0); const G=guide.shared||S||DEF;
    const P=25, w=new Float64Array(P);
    for(const x of list){
      const t=x.t; if(!t||!x.v||muted.has(x.key)) continue; const o=Math.floor((time-x.off)*x.rate)*9; if(o<0||o+8>=x.v.length) continue;
      for(let b=0;b<3;b++){
        const lvl=x.v[o+b*3]; if(!lvl||!view.bands[b]) continue;
        const p=posAt(t,time), vol=p?p[4]:(t.gain==null?1:+t.gain);
        const d=x.v[o+b*3+1]/50, c=x.v[o+b*3+2]/100, T=Math.pow(10,(lvl*60/99-60)/10)*vol*vol;
        if(p){ const az0=p[0]+(+G.front), h=p[2]/2, put=(az,k)=>{ add(az+h, p[1], b, k*T*Math.max(0,1+2*c)/2); add(az-h, p[1], b, k*T*Math.max(0,1-2*c)/2); };
          for(const [off,w] of symPts(p[3])) put(az0+off,w*w); }
        else if(G.mode!=='front'){   /* tout autour : gain = mid + sin(a) × side, 24 directions */
          const N=24, rings=+G.height>0?7:1; let sum=0; for(let i=0;i<N;i++){ const sa=Math.sin(2*Math.PI*i/N); w[i]=Math.max(0,(1-d)/2+(1+d)/2*sa*sa+2*c*sa); sum+=w[i]; }
          if(!sum) continue; for(let i=0;i<N;i++){ const az=360*i/N+(+G.front); for(let k=0;k<rings;k++) add(az, rings>1?G.height*k/(rings-1):0, b, T*w[i]/sum*rw(rings,k,G.height)); }
        } else {   /* face au nord, comme l'encodeur : 25 azimuts × 7 hauteurs */
          let sum=0; for(let i=0;i<P;i++){ const a=-Math.PI/2+Math.PI*i/(P-1), ca=Math.cos(a), sa=Math.sin(a); w[i]=Math.max(0,(1-d)/2*ca*ca+(1+d)/2*sa*sa+2*c*ca*sa); sum+=w[i]; }
          if(!sum) continue; const rings=+G.height>0?7:1;
          for(let i=0;i<P;i++){ const az=(-90+180*i/(P-1))*G.spread+(+G.front); for(let k=0;k<rings;k++) add(az, rings>1?G.height*k/(rings-1):0, b, T*w[i]/sum*rw(rings,k,G.height)); }
        }
      }
    }
  }
  function update(list){
    accumulate(player.currentTime,list);
    if(view.contrast) for(let r=0;r<NEL;r++) for(let b=0;b<3;b++){   /* contraste : à chaque hauteur, on retire la part commune à tous les azimuts (la moyenne) */
      let m=0; for(let a=0;a<NAZ;a++) m+=now[(r*NAZ+a)*3+b]; m/=NAZ; if(m>0) for(let a=0;a<NAZ;a++){ const i=(r*NAZ+a)*3+b; now[i]=Math.max(0,now[i]-m); }
    }
    let mx=0; for(let i=0;i<now.length;i++) if(now[i]>mx) mx=now[i];
    peak=Math.max(mx,peak*0.995,3e-5);   /* échelle relative aux dernières secondes (le quasi-silence reste invisible) */
    const range=36-0.26*view.focus, decay=0.84;
    if(zoneOn){ zoneUpdate(); const G=S||DEF, sh=Math.round((+G.front||0)/(360/NAZ)); for(let i=0;i<now.length;i++){ const d=(i/3)|0, r=(d/NAZ)|0, a=d%NAZ; const z=zoneMap[r*NAZ+a]; now[i]*=z*z; } }   /* « écouter la zone » : la carte ne montre que ce qui est entendu */
    for(let i=0;i<now.length;i++){ const e=now[i], v=e>0?Math.max(0,Math.min(1,1+10*Math.log10(e/peak)/range)):0; shown[i]=Math.max(v,shown[i]*decay); }
  }

  /* ---------- carte sur la vue 2D ---------- */
  /* direction -> point de la vue 2D, d'après la vraie géométrie (modèle de la vue 3D), vue depuis des oreilles à 1 m du sol
     (moyenne d'un public debout, assis ou allongé). Table élévation -> rayon à l'écran, tirée des sommets du dôme. */
  const EAR=1.0;
  function elRadius(el){
    return domeElR(el);   /* dans show.template.html : le placement des animations utilise la même table */
  }
  function topPos(az,el){ const rad=elRadius(el); return [CENTER.x-Math.sin(az*D2R)*rad, CENTER.y-Math.cos(az*D2R)*rad]; }
  function topVisible(){ if(document.body.classList.contains("cmpOn")) return false;   /* COMPARER : les deux dômes à l’identique, sans la visualisation du son */
    const b2=document.getElementById('b2d'), gv=document.getElementById('geoViewBtn');
    return guideOn && !document.body.classList.contains('cineOn') && dome && dome.offsetParent && getComputedStyle(dome).visibility!=='hidden' && getComputedStyle(dome).display!=='none' && !(gv&&gv.classList.contains('on')) && (!b2||b2.classList.contains('on'));
  }
  function label(g,txt,x,y,size,align){ g.font='700 '+size+'px sans-serif'; g.textAlign=align||'center'; g.lineWidth=4; g.strokeStyle='#000'; g.strokeText(txt,x,y); g.fillStyle='#e8e8f0'; g.fillText(txt,x,y); }
  /* sans ambisonie : où est chaque son entre l'ouest (gauche) et l'est (droite), mesuré à l'analyse (positions.js, 10 valeurs/s) */
  const POSCOL={ low:'230,80,50', lowmid:'240,160,50', mid:'70,190,110', high:'80,140,230', drums:'255,154,74', bass:'184,107,255', vocals:'255,120,200', other:'120,220,200', guitar:'255,216,74', piano:'95,224,220', wind:'255,107,107', reverb:'150,150,200' };
  const POSAL='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_';
  function drawStereo(g){
    const P=window.POS.src, ks=Object.keys(P), i=Math.floor((player.currentTime||0)*10), R=elRadius(0)*.9;
    g.font='600 12px sans-serif'; g.textAlign='left';
    ks.forEach((k,j)=>{ const c=P[k].charAt(i); if(!c||c==='0') return; const p=(POSAL.indexOf(c)-32)/31, y=CENTER.y+(j-(ks.length-1)/2)*26, x=CENTER.x+p*R, col=POSCOL[k]||'200,200,220';
      g.globalAlpha=.9; g.beginPath(); g.arc(x,y,9,0,2*Math.PI); g.fillStyle='rgb('+col+')'; g.fill(); g.lineWidth=2; g.strokeStyle='#000'; g.stroke(); g.globalAlpha=1; label(g,k,x+14,y+4,12,'left'); });
  }
  function drawTop(list){
    if(!over){ over=document.createElement('canvas'); over.id='ambiCv'; over.width=874; over.height=836; wrap.appendChild(over); ox=over.getContext('2d'); }
    over.style.display='block'; over.style.left=dome.offsetLeft+'px'; over.style.top=dome.offsetTop+'px'; over.style.width=dome.offsetWidth+'px'; over.style.height=dome.offsetHeight+'px';
    const g=ox; g.clearRect(0,0,over.width,over.height);
    if(guide){
      for(let r=0;r<NEL;r++) for(let a=0;a<NAZ;a++){
        const [x,y]=topPos(a*360/NAZ, r/(NEL-1)*90);
        for(let b=0;b<3;b++){ const i=(r*NAZ+a)*3+b; if(shown[i]<0.04) continue; const sz=100*(0.4+0.6*shown[i]); g.globalAlpha=0.35*shown[i]*shown[i]; g.drawImage(sprites[b],x-sz/2,y-sz/2,sz,sz); }
      }
      g.globalAlpha=1;
      if(view.mean){ let sx=0, sy=0, tot=0; for(let r=0;r<NEL;r++) for(let a=0;a<NAZ;a++){ const k=(r*NAZ+a)*3, e=now[k]+now[k+1]+now[k+2]; if(e>0){ const [x,y]=topPos(a*360/NAZ, r/(NEL-1)*90); sx+=e*x; sy+=e*y; tot+=e; } }
        if(tot>1e-6){ g.beginPath(); g.arc(sx/tot,sy/tot,13,0,2*Math.PI); g.strokeStyle='#000'; g.lineWidth=5; g.stroke(); g.strokeStyle='#fff'; g.lineWidth=2.5; g.stroke(); } }
      const G=guide.shared||S||DEF;   /* croix des sons placés (cochés) */
      crossHit=[];
      const vus=new Set(); for(const x of list){ if(vus.has(x.key)||muted.has(x.key)) continue; vus.add(x.key); const p=posAt(x.t,player.currentTime); if(!p) continue;
        const az0=p[0]+(+G.front), [cx,cy]=topPos(az0,p[1]), sel=x.key===selKey, L=sel?16:12; crossHit.push({ x:cx, y:cy, key:x.key, label:x.label, p });
        if(p[2]>1) for(const s of [1,-1]){ const [ex,ey]=topPos(az0+s*p[2]/2,p[1]); g.beginPath(); g.arc(ex,ey,4,0,2*Math.PI); g.fillStyle=sel?'#ff9f45':'#fff'; g.strokeStyle='#000'; g.lineWidth=2; g.stroke(); g.fill(); }   /* étendue : canaux gauche et droit */
        for(const [off,w] of symPts(p[3])){ if(!off) continue; const [mx,my]=topPos(az0+off,p[1]); g.save(); g.globalAlpha=Math.max(.25,Math.min(1,w*(off===180?2:4))); g.setLineDash([4,3]); g.strokeStyle=sel?'#ff9f45':'#fff'; g.lineWidth=2; g.beginPath(); g.moveTo(mx-L,my); g.lineTo(mx+L,my); g.moveTo(mx,my-L); g.lineTo(mx,my+L); g.stroke(); g.restore(); }   /* symétrie : point opposé par le centre */
        g.strokeStyle='#000'; g.lineWidth=sel?8:6; g.beginPath(); g.moveTo(cx-L,cy); g.lineTo(cx+L,cy); g.moveTo(cx,cy-L); g.lineTo(cx,cy+L); g.stroke();
        g.strokeStyle=sel?'#ff9f45':'#fff'; g.lineWidth=sel?3.5:2.5; g.stroke(); if(sel){ g.beginPath(); g.arc(cx,cy,L+4,0,2*Math.PI); g.lineWidth=2; g.stroke(); } label(g,x.label.length>26?x.label.slice(0,25)+'…':x.label,cx+16,cy-10,13,'left'); }
    }
    else if(window.POS&&window.POS.src) drawStereo(g);
    label(g,'NORD',CENTER.x,34,14); label(g,'SUD',CENTER.x,over.height-118,15);   /* au-dessus de la barre de l'ambisonie */ label(g,'OUEST',8,CENTER.y+5,14,'left'); label(g,'EST',over.width-8,CENTER.y+5,14,'right');
  }

  /* ---------- nuage de points dans la vue 3D (appelé par draw3D via window.AMBI_3D) ---------- */
  let P3=null, sph=null, lab3=null, l3=null, frameT=0;
  function sphere(){   /* sphère qui passe au mieux par les sommets du dôme (unités de la vue 3D) */
    if(sph) return sph; const V3=dome3D().V3, f=c=>{ const d=V3.map(v=>Math.hypot(v[0],v[1]-c,v[2])), m=d.reduce((a,x)=>a+x,0)/d.length; return [d.reduce((a,x)=>a+(x-m)*(x-m),0),m]; };
    let lo=-2, hi=2; for(let q=0;q<60;q++){ const m1=lo+(hi-lo)/3, m2=hi-(hi-lo)/3; if(f(m1)[0]<f(m2)[0]) hi=m2; else lo=m1; } const c=(lo+hi)/2;
    return sph={ c, r:f(c)[1], earY:-(D3.H-D3.R)/D3.R+EAR/D3.R };
  }
  function dirVec(az,el){ const a=az*D2R, e=el*D2R; return [-Math.cos(e)*Math.sin(a), Math.sin(e), -Math.cos(e)*Math.cos(a)]; }
  function shellPoint(az,el,k){   /* point du dôme vu depuis les oreilles dans cette direction, rentré vers les oreilles (k < 1) */
    const S0=sphere(), d=dirVec(az,el), oy=S0.earY-S0.c, b=d[1]*oy, t=-b+Math.sqrt(Math.max(0,b*b-(oy*oy-S0.r*S0.r)));
    return [d[0]*t*k, S0.earY+d[1]*t*k, d[2]*t*k];
  }
  function init3(gl){
    const sh=(t,src)=>{ const x=gl.createShader(t); gl.shaderSource(x,src); gl.compileShader(x); return x; };
    const pg=gl.createProgram(); gl.attachShader(pg,sh(gl.VERTEX_SHADER,'attribute vec3 p; attribute vec3 c; attribute float s; uniform mat4 M; varying vec3 vc; void main(){ gl_Position=M*vec4(p,1.); vc=c; gl_PointSize=s; }'));
    gl.attachShader(pg,sh(gl.FRAGMENT_SHADER,'precision mediump float; varying vec3 vc; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vc*smoothstep(1.,.2,d),1.); }')); gl.linkProgram(pg);
    const n=NAZ*NEL*3+64, pos=new Float32Array(n*3);
    for(let r=0;r<NEL;r++) for(let a=0;a<NAZ;a++) for(let b=0;b<3;b++){ const q=shellPoint(a*360/NAZ, r/(NEL-1)*90, 0.95-0.015*b), i=((r*NAZ+a)*3+b)*3; pos[i]=q[0]; pos[i+1]=q[1]; pos[i+2]=q[2]; }
    const mk=()=>gl.createBuffer();
    P3={ gl, pg, n, base:pos.slice(), pos, col:new Float32Array(n*3), siz:new Float32Array(n), bp:mk(), bc:mk(), bs:mk() };
  }
  function proj(M,q,W,H){ const x=M[0]*q[0]+M[4]*q[1]+M[8]*q[2]+M[12], y=M[1]*q[0]+M[5]*q[1]+M[9]*q[2]+M[13], w=M[3]*q[0]+M[7]*q[1]+M[11]*q[2]+M[15]; if(w<=0.01) return null; return [(x/w+1)/2*W,(1-y/w)/2*H]; }
  window.AMBI_3D=function(gl,M){
    const c3=document.getElementById('dome3d');
    if(!guideOn||!guide||document.body.classList.contains('cineOn')){ if(lab3) lab3.style.display='none'; return; }
    if(!P3||P3.gl!==gl) init3(gl);
    const list=trackList(); if(performance.now()-frameT>30){ update(list); frameT=performance.now(); }
    const dpr=Math.min(2,window.devicePixelRatio||1), G=guide.shared||S||DEF, cols=BANDS.map(c=>c.split(',').map(x=>x/255)); let n=NAZ*NEL*3;
    P3.pos.set(P3.base);
    for(let i=0;i<n;i++){ const v=shown[i], c=cols[i%3], k=v<0.04?0:0.55*v*v; P3.col[3*i]=c[0]*k; P3.col[3*i+1]=c[1]*k; P3.col[3*i+2]=c[2]*k; P3.siz[i]=(3+13*v)*dpr; }
    const crosses=[];   /* sons placés : gros point blanc + nom */
    const vus=new Set(); for(const x of list){ if(vus.has(x.key)||muted.has(x.key)||n>=P3.n) continue; vus.add(x.key); const p=posAt(x.t,player.currentTime); if(!p) continue; const q=shellPoint(p[0]+(+G.front),p[1],0.93);
      P3.pos.set(q,3*n); P3.col.set([.9,.9,.9],3*n); P3.siz[n]=16*dpr; crosses.push([q,x.label]); n++;
      for(const [off,w] of symPts(p[3])){ if(!off||n>=P3.n) continue; P3.pos.set(shellPoint(p[0]+off+(+G.front),p[1],0.93),3*n); const k=.9*Math.max(.3,Math.min(1,w*(off===180?2:4))); P3.col.set([k,k,k],3*n); P3.siz[n]=11*dpr; n++; } }
    gl.useProgram(P3.pg); gl.uniformMatrix4fv(gl.getUniformLocation(P3.pg,'M'),false,M);
    const bind=(nm,bf,arr,sz)=>{ const a=gl.getAttribLocation(P3.pg,nm); gl.bindBuffer(gl.ARRAY_BUFFER,bf); gl.bufferData(gl.ARRAY_BUFFER,arr,gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a,sz,gl.FLOAT,false,0,0); return a; };
    const a1=bind('p',P3.bp,P3.pos,3), a2=bind('c',P3.bc,P3.col,3), a3=bind('s',P3.bs,P3.siz,1); gl.drawArrays(gl.POINTS,0,n); [a1,a2,a3].forEach(a=>gl.disableVertexAttribArray(a));
    /* étiquettes : points cardinaux à l'horizon, sommet, noms des sons placés */
    if(!lab3){ lab3=document.createElement('canvas'); lab3.style.cssText='position:absolute;pointer-events:none;z-index:2;background:transparent'; c3.parentElement.appendChild(lab3); l3=lab3.getContext('2d'); }
    const W=c3.clientWidth, H=c3.clientHeight; if(lab3.width!==W||lab3.height!==H){ lab3.width=W; lab3.height=H; }
    Object.assign(lab3.style,{ display:'block', left:c3.offsetLeft+'px', top:c3.offsetTop+'px', width:W+'px', height:H+'px' }); l3.clearRect(0,0,W,H);
    for(const [t,az,el,sz] of [['NORD',0,0,13],['SUD',180,0,13],['OUEST',90,0,13],['EST',-90,0,13]]){ const s2=proj(M,shellPoint(az+(+G.front),el,0.9),W,H); if(s2) label(l3,t,s2[0],s2[1],sz); }
    if(view.mean){ let v=[0,0,0], tot=0; for(let r=0;r<NEL;r++) for(let a2=0;a2<NAZ;a2++){ const k=(r*NAZ+a2)*3, e=now[k]+now[k+1]+now[k+2]; if(e>0){ const d=dirVec(a2*360/NAZ, r/(NEL-1)*90); v[0]+=e*d[0]; v[1]+=e*d[1]; v[2]+=e*d[2]; tot+=e; } }
      const n2=Math.hypot(v[0],v[1],v[2]); if(tot>1e-6&&n2>1e-9){ const el=Math.asin(v[1]/n2)/D2R, az=Math.atan2(-v[0],-v[2])/D2R, s2=proj(M,shellPoint(az,el,0.9),W,H); if(s2){ l3.beginPath(); l3.arc(s2[0],s2[1],9,0,2*Math.PI); l3.strokeStyle='#000'; l3.lineWidth=4; l3.stroke(); l3.strokeStyle='#fff'; l3.lineWidth=2; l3.stroke(); } } }
    for(const [q,name] of crosses){ const s2=proj(M,q,W,H); if(s2) label(l3,name,s2[0]+12,s2[1]-8,12,'left'); }
  };
  setInterval(()=>{ const c3=document.getElementById('dome3d'); if(lab3&&(!c3||c3.style.display==='none'||!guideOn)) lab3.style.display='none'; },300);

  /* ---------- écoute son par son (onglet ouvert ou « Écouter la zone ») : chaque copie d'écoute passe par un gain gauche / droite ---------- */
  const players=new Map(); let audioOn=false, mixMuted=false, actx=null, master=null, zoneKey='', zoneDirs=[];
  const units=()=>trackList().filter((x,i,L)=>x.t&&L.findIndex(y=>y.key===x.key)===i);
  function listenReady(){ return !!(guide&&!guide.shared&&S&&info&&units().every(x=>isAdd(x.t)||x.mix||srcOf(x.t).listenOk)); }   /* le son de départ doit pouvoir être joué en entier ; un son ajouté en préparation reste muet */
  const audioNeed=()=>zoneOn||retour||units().some(x=>!x.mix||x.t.dup||muted.has(x.key)||(x.t.gain!=null&&+x.t.gain!==1)||x.t.mode==='path');   /* rien d'autre que le mix : l'audio normal suffit */
  function stopPlayers(){ players.forEach(p=>{ p.el.pause(); p.el.removeAttribute('src'); p.el.load(); }); players.clear(); if(audioOn){ audioOn=false; player.muted=mixMuted; } }
  ['pointerdown','keydown'].forEach(ev=>addEventListener(ev,()=>{ if(actx&&actx.state==='suspended') actx.resume(); },true));
  function makePlayer(url){
    if(!actx){ actx=new (window.AudioContext||window.webkitAudioContext)(); master=actx.createGain(); master.connect(actx.destination); }
    const el=new Audio(mixPath(url)); el.preload='auto';
    const src=actx.createMediaElementSource(el), sp=actx.createChannelSplitter(2), mg=actx.createChannelMerger(2), gL=actx.createGain(), gR=actx.createGain();
    src.connect(sp); sp.connect(gL,0); sp.connect(gR,1); gL.connect(mg,0,0); gR.connect(mg,0,1); mg.connect(master);
    return { el, gL, gR, sp };
  }
  /* zone écoutée = directions (vues des oreilles) des barres sélectionnées dans GéoLists */
  let zoneMap=null;   /* poids de la zone pour chaque direction de la carte */
  function zoneUpdate(){
    const key=[...barSel].sort().join(','); if(key===zoneKey) return; zoneKey=key; const V3=dome3D().V3, S0=sphere();
    zoneDirs=[...barSel].map(id=>{ const b=bars[id], A=V3[b.a], B=V3[b.b], m=[(A[0]+B[0])/2,(A[1]+B[1])/2-S0.earY,(A[2]+B[2])/2], l=Math.hypot(m[0],m[1],m[2])||1; return [m[0]/l,m[1]/l,m[2]/l]; });
    zoneMap=new Float32Array(NAZ*NEL); for(let r=0;r<NEL;r++) for(let a=0;a<NAZ;a++) zoneMap[r*NAZ+a]=inZone(a*360/NAZ, r/(NEL-1)*90);
  }
  function inZone(az,el){ const d=dirVec(az,el); let g=0; for(const z of zoneDirs){ const c=(1+d[0]*z[0]+d[1]*z[1]+d[2]*z[2])/2; g=Math.max(g,Math.pow(c,8)); } return g; }   /* lobe large comme l'ordre 2 (≈ ±50°) */
  function zoneGains(t,time){   /* part de la gauche et de la droite d'un son qui vient de la zone */
    const G=S||DEF, p=posAt(t,time); if(p){ const az=p[0]+(+G.front), h=p[2]/2, z=d=>symPts(p[3]).reduce((s,[off,w])=>s+w*inZone(d+off,p[1]),0); return [z(az+h), z(az-h)]; }
    let nL=0,nR=0,dL=0,dR=0; const rings=+G.height>0?7:1;
    const acc=(az,wl,wr)=>{ for(let k=0;k<rings;k++){ const el=rings>1?G.height*k/(rings-1):0, r=rw(rings,k,G.height), g=inZone(az,el); nL+=wl*r*g; dL+=wl*r; nR+=wr*r*g; dR+=wr*r; } };
    if(G.mode!=='front') for(let i=0;i<24;i++){ const a=2*Math.PI*i/24, s1=Math.sin(a); acc(360*i/24+(+G.front),((1+s1)/2)**2,((1-s1)/2)**2); }
    else for(let i=0;i<25;i++){ const a=-Math.PI/2+Math.PI*i/24, c=Math.cos(a), s1=Math.sin(a); acc((-90+180*i/24)*G.spread+(+G.front),((c+s1)/2)**2,((c-s1)/2)**2); }
    return [dL?nL/dL:0, dR?nR/dR:0];
  }
  function audioSync(){
    const want=(isOpen()||zoneOn)&&listenReady()&&audioNeed();
    if(want!==audioOn){ audioOn=want; if(want){ mixMuted=player.muted; player.muted=true; } else { player.muted=mixMuted; players.forEach(p=>p.el.pause()); } }
    if(!want) return;
    const list=units(), now2=player.currentTime, spatial=retour&&isOpen(); if(zoneOn) zoneUpdate();
    const files=new Map(); list.forEach(x=>{ const s=srcOf(x.t); if(s.listen&&(x.mix||s.listenOk)&&!files.has(s.listen)) files.set(s.listen,+x.t.start||0); });
    players.forEach((p,u)=>{ if(!files.has(u)&&!p.el.paused) p.el.pause(); });
    files.forEach((start,url)=>{
      let p=players.get(url); if(!p){ p=makePlayer(url); players.set(url,p); }
      let gl=0, gr=0; const seen=new Set();
      list.forEach(x=>{ if(srcOf(x.t).listen!==url||muted.has(x.key)) return;
        const pos=spatial&&posAt(x.t,now2); if(pos){ voiceSet(p,x.key,pos); seen.add(x.key); return; }   /* retour live stéréo : son placé rendu vers sa croix */
        const q=posAt(x.t,now2), vol=q?q[4]:(x.t&&x.t.gain!=null?+x.t.gain:1);
        if(zoneOn){ const z=zoneGains(x.t,now2); gl=Math.max(gl,vol*Math.sqrt(z[0])); gr=Math.max(gr,vol*Math.sqrt(z[1])); } else { gl=Math.max(gl,vol); gr=Math.max(gr,vol); } });
      if(p.voices) p.voices.forEach((v,k)=>{ if(!seen.has(k)) voiceMute(v); });
      p.gL.gain.setTargetAtTime(gl,actx.currentTime,0.05); p.gR.gain.setTargetAtTime(gr,actx.currentTime,0.05);
      const el=p.el; if(el.playbackRate!==player.playbackRate) el.playbackRate=player.playbackRate;
      if(el.readyState<1) return;
      const at=now2-start, dt=Math.abs(el.currentTime-at);
      if(at<0||at>=el.duration){ if(!el.paused) el.pause(); return; }   /* pas encore commencé, ou fini */
      if(player.paused){ if(!el.paused) el.pause(); if(dt>0.04) el.currentTime=at; }
      else { if(actx.state==='suspended') actx.resume(); if(dt>0.12) el.currentTime=at; if(el.paused) el.play().catch(()=>{}); }
    });
    master.gain.value=mixMuted?0:player.volume;
  }
  /* retour live stéréo (onglet seulement, coupé en le quittant) : chaque canal d'un son placé passe par un panoramique binaural
     (HRTF du navigateur, léger) dirigé vers sa croix, vue depuis le centre face au nord ; symétrie = autres paires vers les points symétriques */
  let retour=false;
  function panNode(){ const g=actx.createGain(), pn=actx.createPanner(); pn.panningModel='HRTF'; pn.distanceModel='linear'; pn.rolloffFactor=0; g.gain.value=0; g.connect(pn); pn.connect(master); return { g, pn }; }
  function voiceSet(p,key,pos){
    p.voices=p.voices||new Map(); let v=p.voices.get(key);
    if(!v){ v=new Map(); p.voices.set(key,v); }
    const share=new Map(symPts(pos[3]));
    const G=S||DEF, az=pos[0]+(+G.front), h=pos[2]/2, T=actx.currentTime;
    const put=(n,a,k)=>{ if(!n) return; const d=dirVec(a,pos[1]), q=n.pn;
      if(q.positionX){ q.positionX.setTargetAtTime(d[0],T,.05); q.positionY.setTargetAtTime(d[1],T,.05); q.positionZ.setTargetAtTime(d[2],T,.05); } else q.setPosition(d[0],d[1],d[2]);
      n.g.gain.setTargetAtTime(k*pos[4]*(zoneOn?Math.sqrt(inZone(a,pos[1])):1),T,.05); };
    for(const off of [0,180,90,270]){
      const w=share.get(off)||0; let P=v.get(off);
      if(!P){ if(!w) continue; P={ L:panNode(), R:panNode() }; p.sp.connect(P.L.g,0); p.sp.connect(P.R.g,1); v.set(off,P); }
      put(P.L,az+h+off,w); put(P.R,az-h+off,w);
    }
  }
  function voiceMute(v){ const T=actx.currentTime; v.forEach(P=>[P.L,P.R].forEach(n=>n.g.gain.setTargetAtTime(0,T,.05))); }
  setInterval(audioSync,120);
  window.ambiState=()=>({ audioOn, zoneOn, ctx:actx&&actx.state, players:[...players.values()].map(p=>({ t:+p.el.currentTime.toFixed(2), paused:p.el.paused, ready:p.el.readyState, gL:+p.gL.gain.value.toFixed(2), gR:+p.gR.gain.value.toFixed(2) })) });   /* contrôle depuis la console */
  ['play','pause','seeked','ratechange','volumechange'].forEach(ev=>player.addEventListener(ev,audioSync));

  /* ---------- croix des sons à placer : survol, sélection, déplacement (vue 2D, onglet ouvert) et clefs sur la timeline ---------- */
  let selKey='', crossHit=[], drag2=null, keyDrag=null, keyPop=null;
  const tip=document.createElement('div'); tip.style.cssText='position:fixed;z-index:9500;pointer-events:none;background:#111a;border:1px solid #4a4a62;border-radius:6px;padding:3px 8px;font:600 12px system-ui;color:#eee;display:none;white-space:nowrap'; document.body.appendChild(tip);
  css.textContent+='body.ambiTab #pickTip{display:none!important} .kAmbi{display:none} body.ambiTab .kEv{display:none} body.ambiTab .kAmbi{display:inline}';
  const fmtT=t=>Math.floor(t/60)+':'+(t%60).toFixed(1).padStart(4,'0');
  const fmtPos=p=>'direction '+Math.round(((p[0]%360)+540)%360-180)+'° · hauteur '+Math.round(p[1])+'°';
  function trackOf(key){ const x=trackList().find(x=>x.key===key); return x&&x.t; }
  function canvasXY(ev){ const r=dome.getBoundingClientRect(); return [(ev.clientX-r.left)*874/r.width,(ev.clientY-r.top)*836/r.height]; }
  function dirFromXY(x,y){   /* inverse de topPos : direction (azimut, élévation) d'un point de la vue 2D */
    const dx=x-CENTER.x, dy=y-CENTER.y, rad=Math.hypot(dx,dy), G=S||DEF; let az=Math.atan2(-dx,-dy)/D2R-(+G.front||0);
    elRadius(0); let lo=0, hi=90; for(let k=0;k<30;k++){ const m=(lo+hi)/2; if(elRadius(m)>rad) lo=m; else hi=m; }
    return [Math.round(((az%360)+540)%360-180), Math.round((lo+hi)/2)];
  }
  function setKey(t,time,az,el){   /* clef à l'instant donné (remplace une clef à moins de 0,15 s) ; az / el de la piste = position par défaut, jamais touchés ici */
    const p=posAt(t,time)||[+t.az||0,+t.el||0,+t.width||0,0,t.gain==null?1:+t.gain]; if(az==null){ az=p[0]; el=p[1]; }
    t.traj=t.traj||[]; let k=t.traj.find(q=>Math.abs(q[0]-time)<.15);
    if(k){ k[1]=az; k[2]=el; if(k[3]==null||k[3]<0) k[3]=p[2]; if(k[4]==null) k[4]=p[3]; if(k[5]==null) k[5]=p[4]; } else { k=[Math.round(time*20)/20,az,el,Math.round(p[2]),Math.round(p[3]),Math.round(p[4]*100)/100]; t.traj.push(k); t.traj.sort((a,b)=>a[0]-b[0]); }
    const i=t.traj.indexOf(k); if(i>0) k[1]=near(t.traj[i-1][1],k[1]); unwrap(t.traj);
    t.mode='path'; return k;
  }
  /* annuler / rétablir (Ctrl+Z / Ctrl+Y dans l'onglet) : instantané du son et de ses copies avant chaque modification */
  const undoS=[], redoS=[];
  const snap=t=>JSON.stringify({ mode:t.mode, traj:t.traj||null, az:t.az, el:t.el, width:t.width, gain:t.gain, start:t.start });
  const etat=L=>L.map(c=>[c,snap(c)]);
  function remember(t){ undoS.push(etat(S.tracks.filter(c=>c===t||c.path===t.path))); if(undoS.length>200) undoS.shift(); redoS.length=0; }
  function restore(from,to){
    const h=from.pop(); if(!h) return; to.push(etat(h.map(x=>x[0])));
    h.forEach(([t,s])=>{ const o=JSON.parse(s); Object.assign(t,{ mode:o.mode, az:o.az, el:o.el, width:o.width, gain:o.gain }); if(o.start!=null) t.start=o.start; else delete t.start; if(o.traj) t.traj=o.traj; else delete t.traj; });
    if(keyPop){ keyPop.remove(); keyPop=null; } shown.fill(0); save(); render();
  }
  function clearKeys(t){ if(!t.traj) return; remember(t); delete t.traj; t.mode='fixed'; shown.fill(0); save(); render(); }   /* plus aucune clef : le son revient à sa position par défaut */
  addEventListener('keydown',ev=>{
    if(!isOpen()||!(ev.ctrlKey||ev.metaKey)||ev.altKey) return; const k=String(ev.key).toLowerCase(), back=k==='z'&&!ev.shiftKey, fwd=k==='y'||(k==='z'&&ev.shiftKey); if(!back&&!fwd) return;
    const tg=ev.target; if(tg&&((tg.tagName==='INPUT'&&!/^(checkbox|radio|range|button)$/.test(tg.type))||tg.tagName==='TEXTAREA'||tg.isContentEditable)) return;
    ev.preventDefault(); ev.stopImmediatePropagation(); if(!ev.repeat){ if(back) restore(undoS,redoS); else restore(redoS,undoS); }
  },true);
  /* réglage du son sélectionné à l'instant courant : crée ou modifie la clef (étendue ou volume d'un son sans clef : réglage fixe) */
  let selEditing=false;
  function setSel(j,v,end){
    const t=selKey&&trackOf(selKey); if(!t) return;
    if(!selEditing){ remember(t); selEditing=true; } if(end) selEditing=false;
    if(j===3&&t.mode==='fixed') t.width=v; else if(j===5&&t.mode==='fixed') t.gain=v; else { const k=setKey(t,player.currentTime); k[j]=v; }
    shown.fill(0); save();
  }
  const crossesOn=()=>isOpen()&&guideOn&&guide&&!guide.shared&&topVisible();
  wrap&&wrap.addEventListener('pointermove',ev=>{
    if(drag2){ const [x,y]=canvasXY(ev), p=dirFromXY(x,y), t=trackOf(drag2.key); if(!drag2.k){ if(!t||Math.hypot(ev.clientX-drag2.x0,ev.clientY-drag2.y0)<4) return; remember(t); drag2.k=setKey(t,player.currentTime,drag2.p[0],drag2.p[1]); }   /* un simple clic choisit le son, sans créer de clef */ if(t&&t.traj){ const i=t.traj.indexOf(drag2.k); drag2.k[1]=i>0?near(t.traj[i-1][1],p[0]):near(drag2.k[1],p[0]); drag2.k[2]=p[1]; unwrap(t.traj); } tip.textContent=drag2.label+' · '+fmtPos(p); tip.style.left=(ev.clientX+14)+'px'; tip.style.top=(ev.clientY+10)+'px'; return; }
    if(!crossesOn()){ tip.style.display='none'; return; }
    const [x,y]=canvasXY(ev), h=crossHit.find(c=>Math.hypot(c.x-x,c.y-y)<16);
    if(h){ tip.textContent=h.label+' · '+fmtPos(h.p); tip.style.left=(ev.clientX+14)+'px'; tip.style.top=(ev.clientY+10)+'px'; tip.style.display='block'; dome.style.cursor='grab'; }
    else { tip.style.display='none'; if(dome.style.cursor==='grab') dome.style.cursor=''; }
  },true);
  wrap&&wrap.addEventListener('pointerdown',ev=>{
    if(!crossesOn()||ev.button!==0) return; const [x,y]=canvasXY(ev), h=crossHit.find(c=>Math.hypot(c.x-x,c.y-y)<16); if(!h) return;
    ev.preventDefault(); ev.stopImmediatePropagation(); const was=selKey; selKey=h.key; const t=trackOf(h.key); if(!t) return; setTimeout(()=>{ const row=win&&win.querySelector('.am-selrow'); if(row) row.scrollIntoView({ block:'nearest' }); },0);
    if(was!==selKey) render(); drag2={ key:h.key, k:null, p:h.p, x0:ev.clientX, y0:ev.clientY, label:h.label }; try{ wrap.setPointerCapture(ev.pointerId); }catch(e){} dome.style.cursor='grabbing'; tip.style.display='block';
  },true);
  addEventListener('pointerup',()=>{ if(drag2){ const mu=!!drag2.k; drag2=null; dome.style.cursor=''; tip.style.display='none'; if(mu){ save(); render(); } } if(keyDrag){ const kd=keyDrag; keyDrag=null; if(!kd.moved) showKey(kd); save(); } },true);

  /* clefs du son sélectionné, dessinées par-dessus la timeline */
  const tlc=document.getElementById('tl'); let tov=null, tox=null;
  function keyGeo(){ const r=tlc.getBoundingClientRect(); return { r, X:t=>r.left+(t-VW0)/(VW1-VW0)*r.width, T:cx=>VW0+(cx-r.left)/r.width*(VW1-VW0), y:r.bottom-11 }; }
  function keyAt(ev){ const t=selKey&&trackOf(selKey); if(!t||!t.traj||!t.traj.length) return null; const g=keyGeo(); for(let i=0;i<t.traj.length;i++){ if(Math.abs(g.X(t.traj[i][0])-ev.clientX)<=7&&Math.abs(g.y-ev.clientY)<=9) return { t, i }; } return null; }
  window.ambiTlCursor=ev=>keyAt(ev)?'ew-resize':'default';
  window.ambiTlDown=ev=>{ const h=keyAt(ev); if(!h) return false;
    if(ev.altKey){ remember(h.t); h.t.traj.splice(h.i,1); if(!h.t.traj.length){ h.t.mode='fixed'; delete h.t.traj; } else unwrap(h.t.traj); shown.fill(0); save(); render(); return true; }   /* Alt+clic : supprime la clef ; plus de clef = position par défaut */
    remember(h.t); keyDrag={ t:h.t, k:h.t.traj[h.i], x0:ev.clientX, moved:false }; try{ tlc.setPointerCapture(ev.pointerId); }catch(e){} return true; };
  tlc.addEventListener('pointermove',ev=>{ if(!keyDrag) return; ev.stopImmediatePropagation(); if(!keyDrag.moved&&Math.abs(ev.clientX-keyDrag.x0)<4) return; keyDrag.moved=true;
    const P=keyDrag.t.traj, i=P.indexOf(keyDrag.k), g=keyGeo(), lo=i>0?P[i-1][0]+.05:0, hi=i<P.length-1?P[i+1][0]-.05:(typeof DUR==='number'?DUR:1e9);
    keyDrag.k[0]=Math.round(Math.min(hi,Math.max(lo,g.T(ev.clientX)))*20)/20; },true);
  /* panneau du son sélectionné (onglet) : valeurs à l'instant courant, rafraîchies en lecture */
  function selHtml(){
    const t=selKey&&trackOf(selKey), p=t&&posAt(t,player.currentTime); if(!p) return '';
    const x=trackList().find(x=>x.key===selKey), n=(t.traj||[]).length;
    return '<div class="am-t" id="amSel"><div class="am-h" style="text-align:center">Son sélectionné : '+esc(x?x.label:'')+'</div>'
      +'<div class="am-r"><span class="am-m" data-sel="t"></span>'
      +'<label title="Écart entre les canaux gauche et droit du son placé (0 = un seul point, 180 = face à face). Sans clef : réglage fixe ; avec des clefs : crée ou modifie la clef à l’instant courant, donc s’anime.">étendue <input type="range" data-s="3" min="0" max="360" step="5" value="'+Math.round(p[2])+'" style="width:90px"> <span data-sel="w">'+Math.round(p[2])+'°</span></label>'
      +'<label title="Volume de ce son (100 % = inchangé). Sans clef : réglage fixe ; avec des clefs : s’anime.">volume <input type="range" data-s="5" min="0" max="200" step="5" value="'+Math.round(p[4]*100)+'" style="width:90px"> <span data-sel="v">'+Math.round(p[4]*100)+' %</span></label></div>'
      +'<div class="am-r"><label title="Joue aussi le son au point opposé par le centre du dôme (même hauteur). Animable ; entre deux clefs, passage en fondu."><input type="checkbox" data-s="4" data-lvl="1" '+(p[3]>.5?'checked':'')+'> symétrie</label>'
      +'<label title="Quatre points à 90° les uns des autres (même hauteur) : le son et son opposé, plus les deux points perpendiculaires. Animable."><input type="checkbox" data-s="4" data-lvl="2" '+(p[3]>1.5?'checked':'')+'> double symétrie</label></div>'
      +(n?'<div class="am-r"><button class="chip" data-a="clear" title="Efface les '+n+' clefs de ce son : il revient à sa position par défaut">effacer les clefs ('+n+')</button></div>':'')
      +'<div class="am-m">Glisser la croix = clef à l’instant courant (losange sous la timeline). Clic sur un losange : ses valeurs ; glisser : le déplacer dans le temps ; Alt+clic : le supprimer.</div></div>';
  }
  function updSel(){
    const box=document.getElementById('amSel'), t=selKey&&trackOf(selKey); if(!box||!t) return; const p=posAt(t,player.currentTime); if(!p) return;
    box.querySelector('[data-sel=t]').textContent=fmtT(player.currentTime)+' · '+fmtPos(p);
    if(!selEditing&&!box.contains(document.activeElement)){ box.querySelector('[data-s="3"]').value=Math.round(p[2]); box.querySelector('[data-sel=w]').textContent=Math.round(p[2])+'°'; box.querySelector('[data-s="5"]').value=Math.round(p[4]*100); box.querySelector('[data-sel=v]').textContent=Math.round(p[4]*100)+' %'; box.querySelector('[data-lvl="1"]').checked=p[3]>.5; box.querySelector('[data-lvl="2"]').checked=p[3]>1.5; }
  }
  setInterval(updSel,200);   /* une clef ne passe jamais la précédente ou la suivante */
  function showKey(kd){   /* clic sur une clef : sa position en degrés (modifiable) */
    if(keyPop) keyPop.remove(); const g=keyGeo(), k=kd.k;
    keyPop=document.createElement('div'); keyPop.style.cssText='position:fixed;z-index:9600;background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:6px 10px;font:12px system-ui;color:var(--fg);display:flex;gap:8px;align-items:center';
    const kw=k[3]!=null&&k[3]>=0?k[3]:(+kd.t.width||0);
    keyPop.innerHTML='<b>'+fmtT(k[0])+'</b><label>direction° <input type="number" step="5" value="'+Math.round(((k[1]%360)+540)%360-180)+'" style="width:52px"></label><label>hauteur° <input type="number" step="5" min="0" max="90" value="'+Math.round(k[2])+'" style="width:46px"></label>'
      +'<label title="Écart entre les canaux gauche et droit du son (0 = un seul point)">étendue° <input type="number" step="10" min="0" max="360" value="'+Math.round(kw)+'" style="width:46px"></label><label title="Le son est aussi joué au point opposé, par le centre du dôme (même hauteur)"><input type="checkbox" '+(k[4]>.5?'checked':'')+'> symétrie</label><label title="Quatre points à 90°"><input type="checkbox" '+(k[4]>1.5?'checked':'')+'> double</label>'
      +'<label>volume % <input type="number" step="5" min="0" max="200" value="'+Math.round((k[5]!=null&&k[5]>=0?k[5]:(kd.t.gain==null?1:+kd.t.gain))*100)+'" style="width:50px"></label><button class="chip">OK</button>';
    document.body.appendChild(keyPop); keyPop.style.left=Math.max(8,g.X(k[0])-120)+'px'; keyPop.style.top=(g.r.top-44)+'px';
    const [ia,ie,iw,is,id,iv]=keyPop.querySelectorAll('input'); keyPop.addEventListener('keydown',e=>e.stopPropagation()); let first=true;
    const apply=()=>{ if(first){ remember(kd.t); first=false; } const P=kd.t.traj, i=P.indexOf(k); k[1]=i>0?near(P[i-1][1],+ia.value||0):near(k[1],+ia.value||0); k[2]=Math.max(0,Math.min(90,+ie.value||0)); k[3]=Math.max(0,Math.min(360,+iw.value||0)); k[4]=id.checked?2:is.checked?1:0; k[5]=Math.max(0,Math.min(2,(+iv.value||0)/100)); unwrap(P); shown.fill(0); save(); };
    ia.oninput=ie.oninput=iw.oninput=iv.oninput=apply; is.onchange=()=>{ if(!is.checked) id.checked=false; apply(); }; id.onchange=()=>{ if(id.checked) is.checked=true; apply(); }; keyPop.querySelector('button').onclick=()=>{ keyPop.remove(); keyPop=null; render(); };
  }
  function drawKeys(){
    const show=isOpen()&&selKey&&trackOf(selKey);
    if(!show){ if(tov) tov.style.display='none'; return; }
    if(!tov){ tov=document.createElement('canvas'); tov.style.cssText='position:fixed;pointer-events:none;z-index:30;background:transparent'; document.body.appendChild(tov); tox=tov.getContext('2d'); }
    const g=keyGeo(), W=Math.round(g.r.width), H=24; if(tov.width!==W){ tov.width=W; tov.height=H; }
    Object.assign(tov.style,{ display:'block', left:g.r.left+'px', top:(g.y-12)+'px', width:W+'px', height:H+'px', background:'transparent' }); tox.clearRect(0,0,W,H);
    const t=trackOf(selKey), P=(t.traj||[]); tox.strokeStyle='#ff9f4588'; tox.lineWidth=2;
    if(P.length>1){ tox.beginPath(); tox.moveTo(g.X(P[0][0])-g.r.left,12); tox.lineTo(g.X(P[P.length-1][0])-g.r.left,12); tox.stroke(); }
    P.forEach(k=>{ const x=g.X(k[0])-g.r.left; if(x<-8||x>W+8) return; tox.beginPath(); tox.moveTo(x,5); tox.lineTo(x+6,12); tox.lineTo(x,19); tox.lineTo(x-6,12); tox.closePath(); tox.fillStyle=(keyDrag&&keyDrag.k===k)?'#fff':'#ff9f45'; tox.fill(); tox.strokeStyle='#000'; tox.lineWidth=1; tox.stroke(); });
  }

  function frame(){
    requestAnimationFrame(frame); drawKeys();
    const top=topVisible();
    if(!top){ if(over) over.style.display='none'; return; }
    const list=trackList(); if(guide){ update(list); frameT=performance.now(); }
    drawTop(list);
  }
  requestAnimationFrame(frame);
  syncCtl();
  refresh();   /* toujours : la carte conditionne la présence du bouton « Visualiser ambisonie » */
})();
