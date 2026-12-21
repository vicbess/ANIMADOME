/* Ambisonie : tout ce qui concerne le son dans le dôme.
   - Onglet « Ambisonie » (panneau de droite) : choix des sons convertis à écouter / afficher (coché = entendu + carte + croix),
     réglages d'affichage, bouton « Créer Ambisonie… » qui ouvre la fenêtre de création (sons, placement, conversion).
   - Bouton « Visualiser ambisonie » dans la barre des vues : carte d'influence sous les LEDs de la vue 2D, croix des sons placés, points cardinaux.
   - Dans l'onglet, chaque son converti est lu à part (copie d'écoute MP3) à la place de l'audio du mix, pour pouvoir le couper ;
     la timeline y est en lecture seule (window.AMBI_LOCK, lu par show.template.html).
   Conversion : tools/ambi.ps1 via /api/rec-ambi. Encodeur stéréo -> ambisonie de Benoît Maillet (BimBim134/ambisonic).
   Convention ambiX : azimut 0 = nord (haut de la vue 2D), +90 = ouest ; élévation 0 = horizon, 90 = sommet. */
(function(){
  if(window.REC_ID || !window.MIX) return;
  const slug=MIX.slug, qm=encodeURIComponent(slug), D2R=Math.PI/180;
  const dome=document.getElementById('dome'), player=document.getElementById('au'), wrap=dome&&dome.parentElement;
  const BANDS=['200,70,40','60,170,95','60,120,200'];   /* couleurs grave / médium / aigu, atténuées : lisibles sans éblouir */
  const GKEY='animadome.ambiGuide', VKEY='animadome.ambiView', MKEY='animadome.ambiMute.'+slug;
  const DEF={ order:2, mode:'around', spread:1.5, height:60, front:0, gain:1, format:'wv', outAudio:true, outGuide:true, outStems:true };
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const api=(act,body)=>fetch('/api/rec-ambi?do='+act+'&mix='+qm,{ method:'POST', headers:{ 'X-Animadome':'1' }, body:body||'' }).then(r=>r.text());
  const norm=p=>String(p).replace(/\\/g,'/').toLowerCase();
  const base=p=>String(p).split(/[\\/]/).pop().replace(/\.[^.]+$/,'');
  const parentOfStem=p=>{ const a=String(p).split('/'); return a.length>2 ? a[a.length-2] : ''; };
  let info=null, S=null, win=null /* onglet */, conv=null /* fenêtre « Créer Ambisonie » */, polling=false, guide=null, guideStamp='', loadErr='', note='';
  const VIEWDEF=()=>({ bands:[true,true,true], focus:40, contrast:false, mean:true });
  let view=VIEWDEF();   /* affichage seulement : ne change pas le fichier ; remis par défaut quand on quitte l'onglet */
  try{ Object.assign(view,JSON.parse(localStorage.getItem(VKEY)||'{}')); delete view.attacks; }catch(e){}
  const saveView=()=>{ try{ localStorage.setItem(VKEY,JSON.stringify(view)); }catch(e){} };
  let muted=new Set(); try{ muted=new Set(JSON.parse(localStorage.getItem(MKEY)||'[]')); }catch(e){}   /* sons décochés (par défaut tout est coché) */
  const saveMuted=()=>{ try{ localStorage.setItem(MKEY,JSON.stringify([...muted])); }catch(e){} };

  /* ---------- réglages de création ---------- */
  const newTrack=(path,on)=>({ path, on, mode:'stereo', az:0, el:90, width:60, gain:1 });   /* placement manuel : au centre (sommet) par défaut */
  const isIn=(list,p)=>{ const f=norm(p); return [].concat(list||[]).some(r=>{ const n=norm(r); return f===n||f.endsWith('/'+n)||n.endsWith('/'+f); }); };
  function merge(){
    const sv=info.saved||(S?S:{}), old=(S&&S.tracks)||(sv.tracks)||[], byPath={}; [].concat(old||[]).forEach(t=>{ if(!t.dup) byPath[t.path]=t; });
    const removed=(S&&S.removed)||sv.removed||[];
    info.sources=[].concat(info.sources||[]).filter(x=>!isIn(removed,x.path));
    const src=info.sources, others=src.some(s=>s.group!=='mix');
    /* nouveaux jeux de stems : chacun redonne toute sa piste (<piste>, <piste>-vents, <piste>-reverb) ; un seul est coché, il remplace la piste */
    const rootOf=f=>f.replace(/-(vents|reverb)$/,''), keep=new Map();
    [...new Set(src.filter(s=>s.group==='stems'&&!byPath[s.path]).map(s=>parentOfStem(s.path)))].sort().forEach(f=>{ const r=rootOf(f); if(!keep.has(r)||f===r) keep.set(r,f); });
    const tracks=src.map(s=>{
      const t=byPath[s.path]||newTrack(s.path, s.group!=='mix'||!others);
      if(!byPath[s.path]&&s.group==='stems'){ const f=parentOfStem(s.path); t.on=keep.get(rootOf(f))===f; }
      if(s.group!=='stems' && keep.has(base(s.path))) t.on=false;   /* les stems remplacent le fichier dont ils sortent (sinon le son compte deux fois) */
      if(t.mode==='stereo'&&t.az===0&&t.el===30) t.el=90;   /* jamais placé : ancien défaut (nord, 30°) remplacé par le centre */
      if(t.mode==='stems'&&src.some(x=>x.group==='stems'&&parentOfStem(x.path)===base(t.path))) t.mode='stereo';   /* séparation faite : ses stems sont dans la liste */
      return t;
    });
    [].concat(old||[]).filter(t=>t.dup).forEach(c=>{ let i=-1; tracks.forEach((t,k)=>{ if(t.path===c.path) i=k; }); if(i>=0) tracks.splice(i+1,0,c); });   /* copies d'un son placé : après leur original */
    const g={}; for(const k in DEF) g[k]=(S&&S[k]!=null)?S[k]:(sv[k]!=null?sv[k]:DEF[k]);
    g.height=[30,60,90].reduce((a,v)=>Math.abs(v-g.height)<Math.abs(a-g.height)?v:a);
    g.gain=1;
    S=Object.assign(g,{ tracks, removed:[].concat(removed) });
  }
  let saveTimer=0;
  function save(){ clearTimeout(saveTimer); saveTimer=setTimeout(()=>{ if(window.AMBI_PLACE) AMBI_PLACE(S);   /* les animations qui suivent le son se replacent tout de suite */ api('start',JSON.stringify(Object.assign({ saveOnly:true },S))).catch(()=>{}); },600); }

  async function refresh(){
    let txt; try{ txt=await api('list'); info=JSON.parse(txt); loadErr=''; }
    catch(e){ loadErr=/^KO route|^$/.test(txt||'')?'Le serveur local est une ancienne version : ferme sa fenêtre et relance RUN_ANIMADOME.':('Serveur : '+(txt||e.message)); render(); return; }
    merge(); if(window.AMBI_PLACE&&info.saved) AMBI_PLACE(S); loadGuide(); render();
    if(info.job && info.job.running) poll();
  }
  function loadGuide(){
    const st=info.guide; if(!st||st==='0'||st===guideStamp) return; guideStamp=st;
    const sc=document.createElement('script'); sc.src=mixPath('ambisonie/ambi-guide.js')+'?v='+st;
    sc.onload=()=>{ guide=window.AMBI_GUIDE; if(guide&&guide.shared&&!(info&&info.saved)&&window.AMBI_PLACE) AMBI_PLACE(Object.assign({},guide.shared,{ tracks:guide.shared.tracks.map(t=>Object.assign({ on:true, path:t.name },t)) })); sc.remove(); render(); }; document.body.appendChild(sc);
  }
  /* travail en arrière-plan : même barre (sous la timeline) que l'analyse de « Select Audio files », puis une fenêtre à la fin */
  let bar=null;
  function barPlace(){ const t=document.getElementById('tl'); if(!bar||!t) return; const r=t.getBoundingClientRect(), a=document.getElementById('anaBar'); Object.assign(bar.style,{ left:(scrollX+r.left)+'px', top:(scrollY+r.top+(a?33:17))+'px', width:r.width+'px' }); }
  function barUI(j){
    if(!j||!j.running){ if(bar){ bar.remove(); bar=null; } return; }
    if(!bar){ bar=document.createElement('div'); bar.id='ambiJobBar'; bar.style.cssText='position:absolute;height:14px;z-index:35;background:#1a1a28;border:1px solid #3a3a52;border-radius:4px;overflow:hidden;box-sizing:border-box';
      bar.innerHTML='<div class="anaF" style="position:absolute;left:0;top:0;bottom:0;width:0;background:linear-gradient(90deg,#ff9f43,#ff5fa2);transition:width .6s"></div><div class="anaT" style="position:absolute;left:0;right:0;top:0;text-align:center;font:600 10px/12px system-ui;color:#fff;text-shadow:0 1px 2px #000;white-space:nowrap"></div><button title="Annuler la création" style="position:absolute;right:2px;top:-1px;background:none;border:0;color:#fff;font:700 11px/12px system-ui;padding:0 4px">✕</button>';
      bar.querySelector('button').onclick=()=>{ if(confirm('Annuler la création de l’ambisonie ?')) api('cancel'); }; document.body.appendChild(bar); }
    bar.querySelector('.anaF').style.width=Math.round(100*j.progress)+'%'; bar.querySelector('.anaT').textContent='Ambisonie · '+(j.label||'démarrage')+' · '+Math.round(100*j.progress)+' %'; barPlace();
  }
  function donePop(j){
    if(!j||/annulé/.test(j.log||'')) return;
    const m=document.createElement('div'); m.id='verModal';
    m.innerHTML='<div class="vm-box" style="width:min(440px,94vw)"><div class="vm-h"><b>'+(j.ok?'Ton ambisonie est prête !':'La création de l’ambisonie a échoué')+'</b><button class="chip vm-x">×</button></div><div class="vm-b"><div class="vm-t">'
      +(j.ok?(j.lowered?'La somme des sons saturait : le volume a été baissé automatiquement.':/clipped/.test(j.log||'')?'Le son sature : baisse le volume d’un des sons.':'Écoute-la dans l’onglet Ambisonie.'):'Les fichiers déjà créés avant n’ont pas été remplacés.<pre style="white-space:pre-wrap;font-size:11px;max-height:160px;overflow:auto">'+esc(j.log||'')+'</pre>')
      +'</div><div class="vm-r" style="justify-content:flex-end"><button class="chip" data-x>Fermer</button></div></div></div>';
    const old=document.getElementById('verModal'); if(old) old.remove(); document.body.appendChild(m);
    m.addEventListener('click',e=>{ if(e.target===m||e.target.closest('.vm-x,[data-x]')) m.remove(); });
  }
  async function poll(){
    if(polling) return; polling=true;
    for(;;){
      await new Promise(r=>setTimeout(r,1500));
      let j; try{ j=JSON.parse(await api('status')); }catch(e){ continue; }
      info.job=j; renderJob(); barUI(j); if(!j.running) break;
    }
    polling=false; const last=info.job; barUI(null); donePop(last); stopPlayers(); await refresh(); if(info){ info.job=last; renderJob(); }
  }

  /* ---------- fenêtre « Stems à séparer » (avant une analyse) : stems en plus, gardés pour l'ambisonie ---------- */
  window.askStems=()=>new Promise(res=>{
    const opt=[['6s','Guitare et piano','Demucs 6 stems. Le piano attrape une partie des claviers et synthés. Environ +50 % sur la séparation.'],
      ['wind','Instruments à vent (bois)','Modèle UVR « Wind Inst ». Environ +10 min pour un mix d’une heure.'],
      ['reverb','Réverb / son sec','Sépare la réverb du son sec (modèle entraîné sur des voix : peu fiable sur une musique complète). Environ +15 min pour un mix d’une heure.']];
    const m=document.createElement('div'); m.style.cssText='position:fixed;inset:0;background:#000a;z-index:10001;display:flex;align-items:flex-start;justify-content:center;padding-top:14vh';
    m.innerHTML='<div style="width:min(520px,92vw);background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:12px 16px;font-size:13px;color:var(--fg);line-height:1.5">'
      +'<div style="font-weight:700;font-size:14px;margin-bottom:6px">Stems à séparer</div>'
      +'<div style="color:var(--mut)">La piste <b>Musique</b> (ou l’audio A s’il n’y en a pas) est toujours séparée en <b>batterie, basse, voix, reste</b> (et la batterie en éléments) : l’analyse en a besoin pour caler les animations.</div>'
      +'<div style="margin:8px 0 2px;font-weight:600">En plus, pour l’ambisonie (n’agit pas sur les animations) :</div>'
      +opt.map(o=>'<label style="display:flex;gap:6px;align-items:flex-start;margin:4px 0;color:var(--fg)"><input type="checkbox" value="'+o[0]+'" style="margin-top:4px"><span><b>'+o[1]+'</b><br><span style="color:var(--mut);font-size:12px">'+o[2]+'</span></span></label>').join('')
      +'<div style="color:var(--mut);font-size:12px">Utile seulement si la musique contient ces instruments. Les fichiers vont dans l’onglet Ambisonie, « Créer Ambisonie… ».</div>'
      +'<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px"><button class="chip" data-r="0">Annuler</button><button class="chip am-go" data-r="1">Lancer l’analyse</button></div></div>';
    document.body.appendChild(m);
    m.addEventListener('click',e=>{ const b=e.target.closest('[data-r]'); if(!b&&e.target!==m) return; const ok=b&&b.dataset.r==='1'; const v=[...m.querySelectorAll('input:checked')].map(x=>x.value); m.remove(); res(ok?v:null); });
  });

  /* ---------- styles ---------- */
  const css=document.createElement('style');
  css.textContent='#ambiWin{display:none;font-size:12px;color:var(--fg)} .side.ambimode > #ambiWin{display:flex;flex-direction:column;flex:1;min-height:0;overflow:auto} #ambiWin > *{flex:none} #ambiWin .am-final{margin-top:auto;position:sticky;bottom:-8px;margin-bottom:-8px;display:flex;justify-content:flex-end;padding:8px 0 4px;background:var(--panel);box-shadow:0 -6px 8px #0006} #ambiWin .am-final button{background:linear-gradient(90deg,#ff9f43,#ff5fa2);border:0;color:#16161f;font-weight:700;font-size:13px;padding:8px 16px} .side.ambimode > :not(.tabs):not(#ambiWin):not(.promptbox){display:none !important} .side.ambimode .promptbox{order:9}'
    +'#ambiConv{position:fixed;inset:0;background:#000a;z-index:9000;display:flex;align-items:flex-start;justify-content:center;padding-top:5vh} #ambiConv .am-box{width:min(680px,94vw);max-height:88vh;overflow:auto;background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:12px 16px;font-size:12px;color:var(--fg)}'
    +':is(#ambiWin,#ambiConv) button{font-size:12px;padding:4px 10px} :is(#ambiWin,#ambiConv) input[type=number]{width:54px;background:#262638;color:var(--fg);border:1px solid var(--line);border-radius:4px;padding:2px 4px;font:inherit}'
    +':is(#ambiWin,#ambiConv) select{font-size:12px;padding:2px 4px} .am-t{border-top:1px solid var(--line);padding:6px 0} .am-r{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:3px 0} .am-n{font-weight:600;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
    +'.am-m{color:var(--mut)} .am-h{font-weight:700;font-size:13px;margin:2px 0 4px} .am-bar{height:6px;background:#262638;border-radius:3px;overflow:hidden} .am-bar i{display:block;height:100%;background:#ff9f45} :is(#ambiWin,#ambiConv) pre{white-space:pre-wrap;word-break:break-word;color:var(--mut);font-size:11px;margin:4px 0;max-height:110px;overflow:auto}'
    +'.am-go{background:#2a1a10!important;border-color:#6a3a1a!important} #ambiCv{position:absolute;pointer-events:none;z-index:2;mix-blend-mode:screen} .am-box-intro{border:1px solid var(--line);border-radius:8px;padding:8px 12px;line-height:1.5;color:var(--mut)}';
  css.textContent+='#ambiConv .am-box{padding:20px 26px!important;line-height:1.6} #ambiConv .am-t{padding:14px 0} #ambiConv .am-t .am-t{padding:10px 0} #ambiConv .am-r{gap:14px;margin:9px 0} #ambiConv .am-h{margin:0 0 10px;display:flex;gap:8px;align-items:center} #ambiConv .am-sub{font-size:11px;margin-bottom:10px} #ambiConv .am-job{margin-top:8px}';
  css.textContent+='#ambiWin{line-height:1.6;padding:4px 6px} #ambiWin .am-box-intro{padding:12px 14px} #ambiWin .am-t{padding:16px 0} #ambiWin .am-r{gap:12px;margin:11px 0} #ambiWin .am-h{margin:0 0 12px;overflow-wrap:anywhere} #ambiWin{overflow-x:hidden!important} #ambiWin{line-height:1.8;padding:0 10px 8px} #ambiWin .am-box-intro{padding:16px 18px} #ambiWin .am-t{padding:24px 0} #ambiWin .am-r{gap:14px;margin:18px 0} #ambiWin .am-h{margin:0 0 18px} #ambiWin .am-selrow{background:#ff9f4526;outline:1px solid #ff9f45;border-radius:6px;padding:6px 8px}';
  document.head.appendChild(css);

  const warn=(tool,txt)=>' <span class="toolWarn" data-tool="'+tool+'" title="'+txt+'" style="margin:0 0 0 4px"></span>';
  const num=(k,v,step,min,max,extra)=>'<input type="number" data-k="'+k+'" value="'+v+'" step="'+step+'" min="'+min+'" max="'+max+'" '+(extra||'')+'>';
  const credit='<div class="am-m" style="margin-top:8px">Encodeur stéréo → ambisonie : Benoît Maillet (<a href="https://github.com/BimBim134/ambisonic" target="_blank" rel="noopener" style="color:inherit">BimBim134/ambisonic</a>).</div>';

  /* ---------- fenêtre « Créer Ambisonie » ---------- */
  function soundsHtml(){
    const m={}; [].concat(info.sources||[]).forEach(s=>{ m[s.path]=s; });
    const kind={ mix:'audio du mix', pistes:'piste', stems:'stem', 'ajoutés':'ajouté' };
    let h='<div class="am-t"><div class="am-h">1 · <button class="chip" data-a="add" title="Ajouter des fichiers son (WAV, FLAC, MP3) ; ils restent à leur place sur ton ordinateur, rien n’est copié">+ Ajouter audios</button><span class="am-m" style="font-weight:400;font-size:11px">(en bonne qualité)</span></div>'
      +'<div class="am-m am-sub">Somme d’audios formant le mix + nouveaux audios à rajouter. N’ajoute PAS deux fois le même son !</div>';
    S.tracks.forEach((t,i)=>{
      const s=m[t.path]||{ label:base(t.path), group:'ajoutés', mb:'?' };
      h+='<div class="am-t" data-i="'+i+'"><div class="am-r"><input type="checkbox" data-k="on" title="Mettre ce son dans le fichier ambisonique" '+(t.on?'checked':'')+'><span class="am-n" title="'+esc(t.path)+'">'+esc(s.label)+(t.dup?' (copie '+t.dup+')':'')+'</span>'
        +'<span class="am-m">'+(kind[s.group]||esc(s.group))+(s.missing?' · introuvable':' · '+s.mb+' Mo')+'</span><span style="margin-left:auto;display:flex;gap:6px;align-items:center">'
        +(s.group==='ajoutés'||t.dup?'<button class="chip" data-a="remove" title="Retirer de la liste (le fichier n’est pas effacé)">✕</button>':'')+'</span></div>';
      if(t.on){
        const done=[].concat(info.sources||[]).some(x=>x.group==='stems'&&parentOfStem(x.path)===base(t.path)), canStems=s.group!=='stems'&&!s.missing&&!done;
        const opt=(v,txt)=>'<option value="'+v+'"'+((t.mode==='path'?'fixed':t.mode)===v?' selected':'')+'>'+txt+'</option>';   /* un son animé (clefs de l'onglet) reste en « placement manuel » */
        h+='<div class="am-r am-m"><select data-k="mode" title="Passage de la stéréo vers une répartition autour du dôme. Stems (pour une MUSIQUE, long) : la séparer d’abord en batterie, basse, voix et reste, à placer ensuite un par un. Les stems extraits partent en répartition auto : tu pourras ensuite les placer dans l’onglet « AMBISONIE ».">'+opt('stereo','répartition auto')+opt('fixed','placement manuel')+(canStems?opt('stems','stems'):'')+'</select>';
        if(t.mode==='stems') h+=warn('analysis','Nécessite les outils d’analyse (Python, demucs) et ffmpeg')+(S.outStems===false?'<span style="color:#ffb04a">coche « Stems » dans les outputs</span>':'');
        if(done) h+='<span title="Les stems de ce son sont dans la liste : ils le remplacent.">stems déjà faits</span>';
        h+='<label title="Gain de ce son (1 = inchangé)">gain '+num('gain',t.gain,0.05,0,4)+'</label></div>';
      }
      h+='</div>';
    });
    if(note) h+='<div style="color:#ffb04a">'+esc(note)+'</div>';
    return h+'</div>';
  }
  const out3=(k,txt,tip,extra)=>'<label title="'+tip+'"><input type="checkbox" data-g="'+k+'" '+(S[k]!==false?'checked':'')+'> '+txt+extra+'</label>';
  function convertHtml(){
    const spreads=S.tracks.some(t=>t.on&&(t.mode==='stereo'||t.mode==='stems'));   /* les stems partent en répartition auto tant qu'on ne les a pas placés */
    let h='';
    if(spreads){
    h+='<div class="am-t"><div class="am-h">2 · Réglages</div><div class="am-r"><label title="Comment un son en « répartition auto » est étalé">Répartition périmètre <select data-g="mode"><option value="around"'+(S.mode!=='front'?' selected':'')+'>tout autour (sans avant ni arrière)</option><option value="front"'+(S.mode==='front'?' selected':'')+'>face au nord (Benoît Maillet)</option></select></label>';
    if(S.mode==='front') h+='<label title="Arc couvert autour du nord. 270° = réglage de Benoît Maillet. Au-delà, un son au milieu de la stéréo ne s’entend presque plus au sud.">ouverture° '+num('spread',Math.round(S.spread*180),15,0,360,'data-g="spread"')+'</label>';
    h+='<label title="Hauteur atteinte par les sons en répartition auto : 90° = jusqu’au sommet du dôme. 60° par défaut ; à comparer à l’écoute avec 90°.">Répartition hauteur <select data-g="height">'+[30,60,90].map(v=>'<option value="'+v+'"'+(+S.height===v?' selected':'')+'>'+v+'°</option>').join('')+'</select></label></div>'
      +'<div class="am-r"><label title="Finesse des directions : (ordre + 1)² canaux. Ordre 2 conseillé ; ses 4 premiers canaux forment l’ordre 1.">ordre <select data-g="order">'+[1,2,3].map(o=>'<option value="'+o+'"'+(+S.order===o?' selected':'')+'>'+o+' ('+((o+1)*(o+1))+' canaux)</option>').join('')+'</select></label>'
      +'<label title="Fait tourner tout le champ sonore (degrés, + = vers l’ouest). 0 = nord en haut de l’écran.">rotation° '+num('front',S.front,5,-180,180,'data-g="front"')+'</label>'
      +'<label>format <select data-g="format"><option value="wv"'+(S.format==='wv'?' selected':'')+'>WavPack sans perte (.wv)</option><option value="wav"'+(S.format==='wav'?' selected':'')+'>WAV 24 bits</option></select></label></div>'
      +'</div>';
    }
    h+='<div class="am-t"><div class="am-h">'+(spreads?3:2)+' · Outputs</div>'
      +'<div class="am-r">'+out3('outAudio','Écrire l’audio','Écrit le fichier ambisonique (ambiX) dans mixes/'+esc(slug)+'/ambisonie/',warn('ffmpeg','La compression WavPack nécessite ffmpeg'))
      +out3('outGuide','Guide visuel','Calcule le guide visuel et les copies d’écoute de chaque son','')
      +out3('outStems','Stems','Sépare d’abord en stems les musiques réglées sur « stems »','')
      +'<button class="chip am-go" data-a="encode" style="margin-left:auto" title="Lancer les outputs cochés">Créer</button></div><div class="am-job"></div>';
    const out=[].concat(info.outputs||[]); if(out.length) h+='<div class="am-m">'+out.map(o=>esc(o.name)+' · '+o.mb+' Mo · '+esc(o.date)).join('<br>')+'</div>';
    if(!info.encoder) h+='<div style="color:#ff6b6b">Encodeur absent : lance Ambisonie\\ambisonic\\build-cli.ps1 une fois.</div>';
    return h+'</div>';
  }
  function renderConv(){
    if(!conv) return; const box=conv.querySelector('.am-box');
    let h='<div class="am-r"><b style="font-size:14px">Créer Ambisonie · '+esc(slug.charAt(0).toUpperCase()+slug.slice(1))+'</b><button class="chip" data-a="closeconv" style="margin-left:auto" title="Fermer (une conversion en cours continue)">✕</button></div>';
    if(loadErr) h+='<div style="color:#ff6b6b;margin-top:6px">'+esc(loadErr)+'</div>';
    else if(!info||!S) h+='<div class="am-m">chargement…</div>';
    else h+=soundsHtml()+convertHtml();
    const sc=box.scrollTop; box.innerHTML=h+credit; box.scrollTop=sc;
  }

  /* ---------- onglet ---------- */
  function tabHtml(){
    let h='';
    h+='<div class="am-r" style="justify-content:center"><button class="chip am-go" data-a="conv" title="Choisir les sons, les placer et convertir">Créer Ambisonie…'+warn('ffmpeg','La conversion nécessite ffmpeg')+'</button>'+'</div><div class="am-job"></div>';
    if(loadErr) return h+'<div style="color:#ff6b6b">'+esc(loadErr)+'</div>';
    if(!info||!S) return h+'<div class="am-m">chargement…</div>';
    if(!guide) return h+'<div class="am-m">Pas encore d’ambisonie pour ce mix : clique sur « Créer Ambisonie… ».</div>';
    const list=trackList(), ready=listenReady();
    h+='<div class="am-t"><div class="am-h">Audios de l’ambisonie</div>';
    if(guide.shared) h+='<div class="am-m">Carte publiée par '+esc(guide.shared.from)+' avec les phases (sans écoute son par son). Créer un « Guide visuel » la remplace par la tienne.</div>';
    list.forEach(x=>{
      if(x.removed) return;
      const t=x.t||{}, where=t.mode==='fixed'?'placement manuel · '+Math.round(t.az)+'° / '+Math.round(t.el)+'°':t.mode==='path'?'placement manuel · animé':'répartition auto';
      h+='<div class="am-r'+(x.key===selKey?' am-selrow':'')+'"><label style="min-width:0;flex:1 1 100%;display:flex;gap:8px;align-items:center"><input type="checkbox" data-a="act" data-key="'+esc(x.key)+'" '+(muted.has(x.key)?'':'checked')+'> <span class="am-n" title="'+esc(x.file)+'">'+esc(x.label)+'</span></label><span class="am-m">'+where+'</span>'
        +(!guide.shared&&S.tracks.includes(x.t)&&t.mode!=='path'?'<button class="chip" data-a="place" data-key="'+esc(x.key)+'" title="'+(t.mode==='fixed'?'Revenir à la répartition auto':'Placer ce son : une croix apparaît au centre de la vue 2D, à glisser où tu veux')+'">'+(t.mode==='fixed'?'auto':'placer')+'</button>':'')
        +(!guide.shared&&S.tracks.includes(x.t)&&(t.mode==='fixed'||t.mode==='path')?'<button class="chip" data-a="dup" data-key="'+esc(x.key)+'" title="Le même son à un autre endroit : une seconde croix apparaît, à glisser où tu veux">dupliquer</button>':'')
        +(!guide.shared?'<button class="chip" data-a="del" data-key="'+esc(x.key)+'" title="Supprimer cette piste">✕</button>':'')+'</div>';
    });
    h+=selHtml();
    if(ready) h+='<div class="am-r" style="margin-top:4px"><label title="Rendu au casque des sons placés là où sont leurs croix (binaural du navigateur, approché) ; les sons en répartition auto restent en stéréo. Se coupe en quittant l’onglet."><input type="checkbox" data-a="retour" '+(retour?'checked':'')+'> Retour live stéréo (casque)</label></div>';
    if(!ready) h+='<div class="am-m">'+(guide.shared?'Tu entends l’audio du mix.':'Copies d’écoute absentes : relance « Créer Ambisonie… » avec « Guide visuel » coché pour entendre les sons un par un. En attendant, tu entends l’audio du mix.')+'</div>';
    h+='</div>';
    h+='<div class="am-t am-m">Affichage (bandes, détail, attaques) et « Écouter la zone » : dans la barre des vues, à côté de « Visualiser ambisonie ». Horizon = oreilles à 1 m du sol. La stéréo ne contient pas d’information de hauteur : un son en « répartition auto » occupe toutes les hauteurs jusqu’au réglage « Répartition hauteur » ; seul un son placé a une hauteur précise.</div>';
    if(!guide.shared) h+='<div class="am-final"><button class="chip" data-a="final" title="Écrit l’ambisonie finale avec les réglages et placements actuels, à l’endroit que tu choisis">Écrire l’ambisonie finale…</button></div>';
    return h;
  }
  function render(){
    if(win){ const sc=win.scrollTop; win.innerHTML=tabHtml(); win.scrollTop=sc; }
    renderConv(); renderJob(); if(window.toolApply) toolApply();
  }
  function renderJob(){ document.querySelectorAll('#ambiWin .am-job, #ambiConv .am-job').forEach(jobInto); }
  function jobInto(box){
    const j=info&&info.job;
    if(!j||!j.type||(!j.running&&/annulé/.test(j.log||''))){ box.innerHTML=''; return; }
    const what='Création';
    if(j.running) box.innerHTML='<div class="am-r"><span>'+what+' : '+esc(j.label||'démarrage')+' · '+Math.round(j.progress*100)+' %</span><button class="chip" data-a="cancel" style="margin-left:auto">Annuler</button></div><div class="am-bar"><i style="width:'+(j.progress*100)+'%"></i></div>';
    else if(j.ok) box.innerHTML='';   /* la réussite (et le volume baissé) s'annonce dans la fenêtre de fin */
    else box.innerHTML='<div style="color:#ff6b6b">'+what+' : échec.</div><pre>'+esc(j.log)+'</pre>';
  }

  async function launch(act,body){
    const type='encode';
    const r=await api(act,body).catch(e=>'KO '+e.message);
    if(r==='ANNULE') return;
    if(!r.startsWith('OK')){ info.job={ type, running:false, ok:false, log:r.replace(/^KO\s*/,'') }; renderJob(); return; }
    info.job={ type, running:true, progress:0, label:'démarrage' }; if(conv){ conv.remove(); conv=null; } renderJob(); barUI(info.job); poll();
  }
  /* appelé par « Select Audio files » (case « Créer l'ambisonie une fois l'analyse terminée ») : relit les sources puis lance la conversion avec les réglages enregistrés */
  window.AMBI_AUTO=async function(){ try{ await refresh(); if(!S||(info.job&&info.job.running)) return false; await launch('start',JSON.stringify(S)); return true; }catch(e){ return false; } };
  function addFiles(r){
    if(!r||/^KO/.test(r)) return;
    let added=0;
    r.split('|').forEach(p=>{ S.removed=[].concat(S.removed||[]).filter(x=>!isIn([x],p)); if(S.tracks.some(t=>t.path===p)) return; info.sources=[].concat(info.sources||[],{ path:p, label:base(p), group:'ajoutés', mb:'?' }); S.tracks.push(newTrack(p,true)); added++; });
    const mix=[].concat(info.sources||[]).filter(s=>s.group==='mix').map(s=>s.path);
    S.tracks.forEach(t=>{ if(added&&t.on&&mix.includes(t.path)){ t.on=false; note='L’audio du mix a été décoché pour ne pas compter le son deux fois : recoche-le si tes fichiers viennent en plus.'; } });
    render(); save();
  }
  function onClick(e){
    const el=e.target.closest('[data-a]'); if(!el) return; const a=el.dataset.a, row=el.closest('[data-i]');
    if(a==='conv'){ openConv(); return; }
    if(a==='closeconv'){ conv.remove(); conv=null; return; }
    if(a==='act'){ const k=el.dataset.key; if(el.checked) muted.delete(k); else muted.add(k); saveMuted(); shown.fill(0); return; }
    if(a==='place'){ const x=trackList().find(x=>x.key===el.dataset.key); if(x){ remember(x.t); x.t.mode=x.t.mode==='fixed'?'stereo':'fixed'; if(x.t.mode==='fixed') selKey=x.key; shown.fill(0); save(); render(); } return; }
    if(a==='retour'){ retour=el.checked; audioSync(); return; }
    if(a==='clear'){ const t=selKey&&trackOf(selKey); if(t) clearKeys(t); return; }
    if(a==='dup'){ const x=trackList().find(x=>x.key===el.dataset.key); if(x) duplicate(x); return; }
    if(a==='del'){ const x=trackList().find(x=>x.key===el.dataset.key); if(!x) return; if(x.t&&x.t.dup){ S.tracks=S.tracks.filter(t=>t!==x.t); shown.fill(0); save(); render(); } else askDelete(x); return; }
    if(a==='add'){ api('pick').then(addFiles); return; }
    if(a==='remove'){ const t=S.tracks[+row.dataset.i]; if(t.dup) S.tracks.splice(+row.dataset.i,1); else { S.tracks=S.tracks.filter(q=>q.path!==t.path); info.sources=[].concat(info.sources||[]).filter(s=>s.path!==t.path); } render(); save(); return; }
    if(a==='encode'&&confirmOverwrite()) launch('start',JSON.stringify(S));
    if(a==='final') launch('final',JSON.stringify(S));
    if(a==='cancel') api('cancel');
  }
  function confirmOverwrite(){
    const lost=[], name=slug+'-ambix-o'+S.order+'.'+S.format;
    if(S.outAudio!==false&&[].concat(info.outputs||[]).some(o=>o.name.toLowerCase()===name.toLowerCase())) lost.push('• le fichier ambisonique '+name);
    if(S.outGuide!==false&&info.guide&&info.guide!=='0') lost.push('• le guide visuel et les copies d’écoute actuels');
    return !lost.length||confirm('Des fichiers existent déjà et seront remplacés :\n'+lost.join('\n')+'\n\nContinuer ?');
  }
  function duplicate(x){
    const n=1+Math.max(0,...S.tracks.filter(t=>t.path===x.t.path).map(t=>t.dup||0)), p=posAt(x.t,player.currentTime)||[0,90];
    const copy=Object.assign({},x.t,{ dup:n, on:true, mode:'fixed', az:(((p[0]+60)%360)+540)%360-180, el:p[1]>75?45:p[1] }); delete copy.traj;
    S.tracks.splice(S.tracks.indexOf(x.t)+1,0,copy); selKey=norm(x.file)+'#'+n; shown.fill(0); save(); render();
  }
  function askDelete(x){
    const src=[].concat(info.sources||[]).find(q=>isIn([q.path],x.file)), isMix=src&&src.group==='mix';
    const m=document.createElement('div'); m.style.cssText='position:fixed;inset:0;background:#000a;z-index:10001;display:flex;align-items:flex-start;justify-content:center;padding-top:18vh';
    m.innerHTML='<div style="width:min(480px,92vw);background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:18px 22px;font-size:13px;color:var(--fg);line-height:1.6">'
      +'<div style="font-weight:700;font-size:14px;margin-bottom:8px">Supprimer « '+esc(x.label)+' »</div>'
      +'<div>Voulez-vous supprimer le fichier audio du disque ou juste dans Animadôme ?</div>'
      +'<div style="color:var(--mut);font-size:12px;margin-top:6px">Du disque : il part dans la corbeille de Windows.'+(isMix?' Impossible ici : c’est l’audio du mix.':'')+' Le fichier ambisonique déjà écrit contient encore ce son : recrée-le pour l’enlever.</div>'
      +'<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px;flex-wrap:wrap"><button class="chip" data-r="no">Annuler</button><button class="chip" data-r="here">Juste dans Animadôme</button>'+(src&&!isMix&&!src.missing?'<button class="chip am-go" data-r="disk">Du disque</button>':'')+'</div></div>';
    document.body.appendChild(m);
    m.addEventListener('click',async e=>{
      const b=e.target.closest('[data-r]'); if(!b&&e.target!==m) return; const r=b?b.dataset.r:'no'; m.remove(); if(r==='no') return;
      const path=src?src.path:x.file;
      if(r==='disk'){ const a=await api('delete',JSON.stringify({ path })).catch(er=>'KO '+er.message); if(a!=='OK'){ alert('Suppression impossible : '+a.replace(/^KO\s*/,'')); return; } }
      S.removed=[].concat(S.removed||[],path); S.tracks=S.tracks.filter(t=>!isIn([path],t.path)); info.sources=[].concat(info.sources||[]).filter(q=>q.path!==path);
      shown.fill(0); save(); render();
    });
  }
  function onChange(e){
    const el=e.target, g=el.dataset.g, k=el.dataset.k, v=el.dataset.v, row=el.closest('[data-i]');
    if(el.dataset.s){ const j=+el.dataset.s, lvl=+el.dataset.lvl, val=j===4?(el.checked?lvl:lvl-1):j===5?el.value/100:+el.value; setSel(j,val,e.type==='change'); if(j===3){ const w=el.parentElement.querySelector('[data-sel=w]'); if(w) w.textContent=val+'°'; } if(j===5){ const w=el.parentElement.querySelector('[data-sel=v]'); if(w) w.textContent=el.value+' %'; } if(e.type==='change') render(); return; }
    if(v){ if(v==='band') view.bands[+el.dataset.b]=el.checked; else view[v]=(v==='contrast'||v==='mean')?el.checked:+el.value; shown.fill(0); saveView(); return; }
    if(g){ S[g]=el.type==='checkbox'?el.checked:(g==='format'||g==='mode')?el.value:g==='spread'?+el.value/180:+el.value; save(); if(g==='mode'||g==='outStems') render(); return; }
    if(k&&row){ const t=S.tracks[+row.dataset.i]; t[k]=k==='on'?el.checked:k==='mode'?el.value:+el.value; if(k==='mode'&&t.mode==='fixed'&&t.traj&&t.traj.length) t.mode='path';   /* ses clefs sont gardées */ save(); if(k==='on'||k==='mode'){ note=''; render(); } }
  }
  function wire(box){
    box.addEventListener('click',onClick); box.addEventListener('change',onChange);
    box.addEventListener('input',e=>{ if(e.target.type==='number'||e.target.type==='range') onChange(e); });
    box.addEventListener('keydown',e=>e.stopPropagation());
  }
  function openConv(){
    if(conv) return;
    conv=document.createElement('div'); conv.id='ambiConv'; conv.innerHTML='<div class="am-box"></div>'; document.body.appendChild(conv); wire(conv);
    conv.addEventListener('pointerdown',ev=>{ if(ev.target===conv){ conv.remove(); conv=null; } });
    render(); refresh();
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
    tab=document.createElement('button'); tab.className='tab'; tab.id='tabAmbi'; tab.textContent='AMBISONIE'; tab.title='Écouter et voir le son dans le dôme, son par son ; créer le fichier ambisonique';
    tab.onclick=()=>{ tab.blur(); open(); }; tabs.appendChild(tab);
    win=document.createElement('div'); win.id='ambiWin'; side.appendChild(win); { const it=document.createElement('div'); it.id='ambiIntro'; it.className='tab-intro'; it.textContent='Coche un son pour l’entendre et voir son placement.'; side.insertBefore(it,win); } wire(win);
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
    visBtn.onclick=()=>{ visBtn.blur(); if(isOpen()) return;   /* toujours actif dans l’onglet Ambisonie */ guideOn=!guideOn; visBtn.classList.toggle('on',guideOn); try{ localStorage.setItem(GKEY,guideOn?'1':'0'); }catch(e){} if(guideOn&&!info) refresh(); if(!guideOn) resetView(); syncCtl(); };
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
    document.getElementById('ambiZoneLab').addEventListener('click',e=>{ e.preventDefault(); if(!zoneOn&&!barSel.size) return; if(!zoneOn&&!listenReady()){ alert('Il faut d’abord convertir avec des copies d’écoute (onglet Ambisonie, « Créer Ambisonie… »).'); return; } setZone(!zoneOn); });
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
  function trackList(){
    if(!guide) return [];
    if(guide.shared) return guide.tracks.map((g,i)=>{ const t=Object.assign({ on:true, mode:'stereo', gain:1 }, guide.shared.tracks[i]); return { v:g.v, t, key:'shared'+i, file:t.name||'', label:base(t.name||('son '+(i+1))) }; });
    const sc=[].concat((info&&info.scene&&info.scene.tracks)||[]);
    const used=new Set(), same=(t,f)=>f&&(f===norm(t.path)||f.endsWith('/'+norm(t.path)));
    const out=guide.tracks.map((g,i)=>{
      const file=sc[i]?String(sc[i].file):(g.file||''), f=norm(file), copy=(sc[i]&&sc[i].copy)||0;
      let t=S&&S.tracks.find(t=>(t.dup||0)===copy&&same(t,f));
      if(t) used.add(t);
      const gone=!!S&&copy>0&&!t;
      if(!t&&sc[i]){ const s=sc[i]; t={ on:true, gain:s.gain||1, mode:s.path?'path':(s.az!=null?'fixed':'stereo'), az:s.az, el:s.el, width:s.width||0, traj:s.path }; }
      const parent=file.split(/[\\/]/).slice(-2,-1)[0]||'';
      const name=(/^(stems|MUSIC|ECHO|BRUIT)/i.test(parent)&&!/^(tracks|audio|pistes)$/i.test(parent)?parent+' / ':'')+base(file||g.file||('son '+(i+1)));
      return { v:g.v, t, key:(f||('son'+i))+(copy?'#'+copy:''), file, name, removed:gone||(!guide.shared&&isIn(S&&S.removed,file)), label:name+(copy?' (copie '+copy+')':'') };
    });
    if(S&&!guide.shared) S.tracks.forEach(t=>{   /* copie pas encore dans le fichier écrit : mêmes niveaux que l'original */
      if(!t.dup||!t.on||used.has(t)) return;
      const o=out.find(x=>same(t,norm(x.file))); if(o) out.push(Object.assign({},o,{ t, key:norm(o.file)+'#'+t.dup, removed:false, label:o.name+' (copie '+t.dup+')' }));
    });
    return out;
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
    const fr=Math.floor(time*guide.rate), P=25, w=new Float64Array(P);
    for(const x of list){
      const t=x.t; if(!t||x.removed||muted.has(x.key)) continue; const o=fr*9; if(o<0||o+8>=x.v.length) continue;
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
      for(const x of list){ if(x.removed||muted.has(x.key)) continue; const p=posAt(x.t,player.currentTime); if(!p) continue;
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
    for(const x of list){ if(muted.has(x.key)||n>=P3.n) continue; const p=posAt(x.t,player.currentTime); if(!p) continue; const q=shellPoint(p[0]+(+G.front),p[1],0.93);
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
  function listenReady(){ const L=info&&info.listen; return !!(guide&&!guide.shared&&L&&L.length&&L.length===guide.tracks.length&&L.every(x=>x.ok)); }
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
    const want=(isOpen()||zoneOn)&&listenReady();
    if(want!==audioOn){ audioOn=want; if(want){ mixMuted=player.muted; player.muted=true; } else { player.muted=mixMuted; players.forEach(p=>p.el.pause()); } }
    if(!want) return;
    const list=trackList(), now2=player.currentTime, spatial=retour&&isOpen(); if(zoneOn) zoneUpdate();
    info.listen.forEach(L=>{
      let p=players.get(L.url); if(!p){ p=makePlayer(L.url); players.set(L.url,p); }
      const f=norm(L.file); let gl=0, gr=0; const seen=new Set();
      list.forEach(x=>{ if(norm(x.file)!==f||x.removed||muted.has(x.key)) return;
        const pos=spatial&&posAt(x.t,now2); if(pos){ voiceSet(p,x.key,pos); seen.add(x.key); return; }   /* retour live stéréo : son placé rendu vers sa croix */
        const q=posAt(x.t,now2), vol=q?q[4]:(x.t&&x.t.gain!=null?+x.t.gain:1);
        if(zoneOn){ const z=zoneGains(x.t,now2); gl=Math.max(gl,vol*Math.sqrt(z[0])); gr=Math.max(gr,vol*Math.sqrt(z[1])); } else { gl=Math.max(gl,vol); gr=Math.max(gr,vol); } });
      if(p.voices) p.voices.forEach((v,k)=>{ if(!seen.has(k)) voiceMute(v); });
      p.gL.gain.setTargetAtTime(gl,actx.currentTime,0.05); p.gR.gain.setTargetAtTime(gr,actx.currentTime,0.05);
      const el=p.el; if(el.playbackRate!==player.playbackRate) el.playbackRate=player.playbackRate;
      if(el.readyState<1) return;
      const dt=Math.abs(el.currentTime-now2);
      if(player.paused){ if(!el.paused) el.pause(); if(dt>0.04) el.currentTime=now2; }
      else { if(actx.state==='suspended') actx.resume(); if(dt>0.12) el.currentTime=now2; if(el.paused) el.play().catch(()=>{}); }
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
  /* annuler / rétablir (Ctrl+Z / Ctrl+Y dans l'onglet) : instantané de la piste avant chaque modification de ses clefs */
  const undoS=[], redoS=[];
  const snap=t=>JSON.stringify({ mode:t.mode, traj:t.traj||null, az:t.az, el:t.el, width:t.width, gain:t.gain });
  function remember(t){ undoS.push({ t, s:snap(t) }); if(undoS.length>200) undoS.shift(); redoS.length=0; }
  function restore(from,to){
    const h=from.pop(); if(!h) return; to.push({ t:h.t, s:snap(h.t) }); const o=JSON.parse(h.s);
    Object.assign(h.t,{ mode:o.mode, az:o.az, el:o.el, width:o.width, gain:o.gain }); if(o.traj) h.t.traj=o.traj; else delete h.t.traj;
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
    if(drag2){ const [x,y]=canvasXY(ev), p=dirFromXY(x,y), t=trackOf(drag2.key); if(t&&t.traj){ const i=t.traj.indexOf(drag2.k); drag2.k[1]=i>0?near(t.traj[i-1][1],p[0]):near(drag2.k[1],p[0]); drag2.k[2]=p[1]; unwrap(t.traj); } tip.textContent=drag2.label+' · '+fmtPos(p); tip.style.left=(ev.clientX+14)+'px'; tip.style.top=(ev.clientY+10)+'px'; return; }
    if(!crossesOn()){ tip.style.display='none'; return; }
    const [x,y]=canvasXY(ev), h=crossHit.find(c=>Math.hypot(c.x-x,c.y-y)<16);
    if(h){ tip.textContent=h.label+' · '+fmtPos(h.p); tip.style.left=(ev.clientX+14)+'px'; tip.style.top=(ev.clientY+10)+'px'; tip.style.display='block'; dome.style.cursor='grab'; }
    else { tip.style.display='none'; if(dome.style.cursor==='grab') dome.style.cursor=''; }
  },true);
  wrap&&wrap.addEventListener('pointerdown',ev=>{
    if(!crossesOn()||ev.button!==0) return; const [x,y]=canvasXY(ev), h=crossHit.find(c=>Math.hypot(c.x-x,c.y-y)<16); if(!h) return;
    ev.preventDefault(); ev.stopImmediatePropagation(); const was=selKey; selKey=h.key; const t=trackOf(h.key); if(!t) return; setTimeout(()=>{ const row=win&&win.querySelector('.am-selrow'); if(row) row.scrollIntoView({ block:'nearest' }); },0);
    remember(t); const k=setKey(t,player.currentTime,h.p[0],h.p[1]); if(was!==selKey) render(); drag2={ key:h.key, k, label:h.label }; try{ wrap.setPointerCapture(ev.pointerId); }catch(e){} dome.style.cursor='grabbing'; tip.style.display='block';
  },true);
  addEventListener('pointerup',()=>{ if(drag2){ drag2=null; dome.style.cursor=''; tip.style.display='none'; save(); render(); } if(keyDrag){ const kd=keyDrag; keyDrag=null; if(!kd.moved) showKey(kd); save(); } },true);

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
