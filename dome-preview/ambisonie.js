/* Onglet « Ambisonie » (panneau de droite) : tout ce qui concerne l'ambisonie se fait ici. Ajouter des sons, les placer,
   convertir (tools/ambi.ps1 via /api/rec-ambi) et voir « d'où vient le son » : dessus (sur la vue 2D), face et côté.
   Encodeur stéréo -> ambisonie de Benoît Maillet (BimBim134/ambisonic).
   Convention ambiX : azimut 0 = nord (haut de la vue 2D), +90 = ouest ; élévation 0 = horizon, 90 = sommet. */
(function(){
  if(window.REC_ID || !window.MIX) return;
  const slug=MIX.slug, qm=encodeURIComponent(slug), D2R=Math.PI/180;
  const dome=document.getElementById('dome'), player=document.getElementById('au'), wrap=dome&&dome.parentElement;
  const GKEY='animadome.ambiGuide', VKEY='animadome.ambiView';
  const DEF={ order:2, mode:'around', spread:1.5, height:60, front:0, gain:0.45, format:'wv' };
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const api=(act,body)=>fetch('/api/rec-ambi?do='+act+'&mix='+qm,{ method:'POST', headers:{ 'X-Animadome':'1' }, body:body||'' }).then(r=>r.text());
  let info=null, S=null, win=null /* contenu de l'onglet */, solo='' /* piste vue seule sur le guide */, polling=false, guide=null, guideStamp='', loadErr='', note='';
  let view={ bands:[true,true,true], focus:40, attacks:false };   /* affichage du guide seulement : ne change pas le fichier */
  try{ Object.assign(view,JSON.parse(localStorage.getItem(VKEY)||'{}')); }catch(e){}
  const saveView=()=>{ try{ localStorage.setItem(VKEY,JSON.stringify(view)); }catch(e){} };

  /* ---------- réglages ---------- */
  const base=p=>String(p).split(/[\\/]/).pop().replace(/\.[^.]+$/,'');
  const parentOfStem=p=>{ const a=String(p).split('/'); return a.length>2 ? a[a.length-2] : ''; };
  const newTrack=(path,on)=>({ path, on, mode:'stereo', az:0, el:30, width:60, gain:1 });
  function merge(){
    const sv=info.saved||(S?S:{}), old=(S&&S.tracks)||(sv.tracks)||[], byPath={}; [].concat(old||[]).forEach(t=>{ byPath[t.path]=t; });
    const src=[].concat(info.sources||[]), others=src.some(s=>s.group!=='mix');
    const fresh=new Set(src.filter(s=>s.group==='stems'&&!byPath[s.path]).map(s=>parentOfStem(s.path)));
    const tracks=src.map(s=>{
      const t=byPath[s.path]||newTrack(s.path, s.group!=='mix'||!others);
      if(s.group!=='stems' && fresh.has(base(s.path))) t.on=false;   /* les stems remplacent le fichier dont ils sortent (sinon le son compte deux fois) */
      return t;
    });
    const g={}; for(const k in DEF) g[k]=(S&&S[k]!=null)?S[k]:(sv[k]!=null?sv[k]:DEF[k]);
    S=Object.assign(g,{ tracks });
  }
  let saveTimer=0;
  function save(){ clearTimeout(saveTimer); saveTimer=setTimeout(()=>api('start',JSON.stringify(Object.assign({ saveOnly:true },S))).catch(()=>{}),600); }

  async function refresh(){
    let txt; try{ txt=await api('list'); info=JSON.parse(txt); loadErr=''; }
    catch(e){ loadErr=/^KO route|^$/.test(txt||'')?'Le serveur local est une ancienne version : ferme sa fenêtre et relance RUN_ANIMADOME.':('Serveur : '+(txt||e.message)); render(); return; }
    merge(); loadGuide(); render();
    if(info.job && info.job.running) poll();
  }
  function loadGuide(){
    const st=info.guide; if(!st||st==='0'||st===guideStamp) return; guideStamp=st;
    const sc=document.createElement('script'); sc.src=mixPath('ambisonie/ambi-guide.js')+'?v='+st;
    sc.onload=()=>{ guide=window.AMBI_GUIDE; sc.remove(); render(); }; document.body.appendChild(sc);
  }
  async function poll(){
    if(polling) return; polling=true;
    for(;;){
      await new Promise(r=>setTimeout(r,1500));
      let j; try{ j=JSON.parse(await api('status')); }catch(e){ continue; }
      info.job=j; renderJob(); if(!j.running) break;
    }
    polling=false; const last=info.job; await refresh(); if(info){ info.job=last; renderJob(); }
  }

  /* ---------- contenu de l'onglet ---------- */
  const css=document.createElement('style');
  css.textContent='#ambiWin{display:none;font-size:12px;color:var(--fg)} .side.ambimode > #ambiWin{display:block;flex:1;min-height:0;overflow:auto} .side.ambimode > :not(.tabs):not(#ambiWin):not(.promptbox){display:none !important} .side.ambimode .promptbox{order:9}'
    +'#ambiWin button{font-size:12px;padding:4px 10px} #ambiWin input[type=number]{width:54px;background:#262638;color:var(--fg);border:1px solid var(--line);border-radius:4px;padding:2px 4px;font:inherit}'
    +'#ambiWin select{font-size:12px;padding:2px 4px} .am-t{border-top:1px solid var(--line);padding:6px 0} .am-r{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:3px 0} .am-n{font-weight:600;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
    +'.am-m{color:var(--mut)} .am-h{font-weight:700;font-size:13px;margin:2px 0 4px} .am-bar{height:6px;background:#262638;border-radius:3px;overflow:hidden} .am-bar i{display:block;height:100%;background:#ff9f45} #ambiWin pre{white-space:pre-wrap;word-break:break-word;color:var(--mut);font-size:11px;margin:4px 0;max-height:110px;overflow:auto}'
    +'#ambiViews{display:none;font-size:12px;color:var(--fg);flex:none;width:clamp(230px,21vw,430px);min-height:0;max-height:max(var(--domeH0),var(--domeH));overflow-y:auto;overflow-x:hidden;background:#000;border-radius:0 8px 8px 0;margin-left:-16px;padding:12px 12px 8px;box-sizing:border-box;flex-direction:column} .am-lab{font:700 13px system-ui;letter-spacing:1px;margin-top:10px} .am-foot{margin-top:auto;padding-top:10px;line-height:1.45} #amTop{display:none;position:absolute;left:0;right:0;bottom:8px;text-align:center;font:700 13px system-ui;letter-spacing:1px;line-height:1.2;color:#fff;pointer-events:none;z-index:3} #ambiViews .am-view{max-width:none} #ambiViews input[type=range]{accent-color:#ff9f45}'
    +'body.ambiView:not(.cineOn) #ambiViews{display:flex} body.ambiView:not(.cineOn) #amTop{display:block} body.ambiView:not(.cineOn) #dome{height:auto!important;min-height:0!important;width:min(calc(var(--domeH) * 874 / 836),44vw)!important} body.ambiView:not(.cineOn) .domewrap{background:#000;border-radius:8px 0 0 8px} body.ambiView:not(.cineOn) #dome{border-radius:8px 0 0 8px}'
    +'body.ambiView:not(.cineOn) #pickTip,body.ambiView:not(.cineOn) #gtClear{display:none!important} @media (max-width:820px){#ambiViews{width:100%;height:auto}}'
    +'.am-go{background:#2a1a10!important;border-color:#6a3a1a!important} #ambiCv{position:absolute;pointer-events:none;z-index:2} .am-view{width:100%;display:block;flex:none;background:#000;border:0;margin:2px 0}';
  document.head.appendChild(css);

  const warn=(tool,txt)=>' <span class="toolWarn" data-tool="'+tool+'" title="'+txt+'" style="margin:0 0 0 4px"></span>';
  const num=(k,v,step,min,max,extra)=>'<input type="number" data-k="'+k+'" value="'+v+'" step="'+step+'" min="'+min+'" max="'+max+'" '+(extra||'')+'>';
  const showGuide=()=>{ try{ return localStorage.getItem(GKEY)==='1'; }catch(e){ return false; } };

  const INTRO='<div style="border:1px solid var(--line);border-radius:8px;padding:8px 12px;line-height:1.5;color:var(--mut)">'
    +'<div class="am-h" style="color:var(--fg)">Que fait-on ici ?</div>'
    +'On fabrique <b>un fichier ambisonique</b> : il dit d’où vient chaque son dans le dôme. ANIMADÔME ne le joue pas (tu entends toujours l’audio du mix) ; il servira aux enceintes du dôme.'
    +'<ol style="padding-left:18px;margin:4px 0"><li><b>Les sons</b> : coche ceux à mettre dans le fichier, ajoute les tiens.</li>'
    +'<li><b>Place-les</b> : « répartie » étale le son tout autour (musique, ambiances) ; « position fixe » le pose à un endroit (bruitages).</li>'
    +'<li><b>Convertis</b>, puis regarde, à gauche, d’où vient le son pendant la lecture.</li></ol>'
    +'La somme des sons cochés doit redonner le mix : ne coche pas à la fois le mix complet et ses pistes. <b>Nord = haut de la vue 2D.</b></div>';
  const credit='<div class="am-m" style="margin-top:8px">Encodeur stéréo → ambisonie : Benoît Maillet (<a href="https://github.com/BimBim134/ambisonic" target="_blank" rel="noopener" style="color:inherit">BimBim134/ambisonic</a>).</div>';

  function soundsHtml(){
    const m={}; [].concat(info.sources||[]).forEach(s=>{ m[s.path]=s; });
    const kind={ mix:'audio du mix', pistes:'piste', stems:'stem', 'ajoutés':'ajouté' };
    let h='<div class="am-t"><div class="am-h">1 · Les sons et leur place</div>';
    S.tracks.forEach((t,i)=>{
      const s=m[t.path]||{ label:base(t.path), group:'ajoutés', mb:'?' };
      h+='<div class="am-t" data-i="'+i+'"><div class="am-r"><input type="checkbox" data-k="on" title="Mettre ce son dans le fichier ambisonique" '+(t.on?'checked':'')+'><span class="am-n" title="'+esc(t.path)+'">'+esc(s.label)+'</span>'
        +'<span class="am-m">'+(kind[s.group]||esc(s.group))+(s.missing?' · introuvable':' · '+s.mb+' Mo')+'</span><span style="margin-left:auto;display:flex;gap:6px;align-items:center">'
        +(guide&&t.on?'<label title="Voir seulement ce son sur le guide"><input type="checkbox" data-a="solo" data-p="'+esc(t.path)+'" '+(solo===t.path?'checked':'')+'> voir seul</label>':'')
        +(s.group!=='stems'&&!s.missing?'<button class="chip" data-a="stems" title="Séparer une MUSIQUE en 4 stems (batterie, basse, voix, reste) pour les placer à part. Long. À éviter sur des bruitages.">→ stems'+warn('analysis','Nécessite les outils d’analyse (Python, demucs) et ffmpeg')+'</button>':'')
        +(s.group==='ajoutés'?'<button class="chip" data-a="remove" title="Retirer de la liste (le fichier n’est pas effacé)">✕</button>':'')+'</span></div>';
      if(t.on){
        h+='<div class="am-r am-m"><select data-k="mode" title="Où placer ce son"><option value="stereo"'+(t.mode==='stereo'?' selected':'')+'>répartie (stéréo)</option><option value="fixed"'+(t.mode==='fixed'?' selected':'')+'>position fixe</option>'+(t.traj?'<option value="path"'+(t.mode==='path'?' selected':'')+'>trajectoire</option>':'')+'</select>';
        if(t.mode==='fixed') h+='<label title="Direction : 0 = nord (haut de l’écran), 90 = ouest (gauche), -90 = est, 180 = sud">direction° '+num('az',t.az,5,-360,360)+'</label><label title="Élévation : 0 = horizon (oreilles), 90 = sommet du dôme">hauteur° '+num('el',t.el,5,0,90)+'</label>';
        if(t.mode!=='stereo') h+='<label title="Écart en degrés entre la gauche et la droite du fichier">largeur° '+num('width',t.width,5,0,360)+'</label>';
        h+='<label title="Gain de ce son (1 = inchangé)">gain '+num('gain',t.gain,0.05,0,4)+'</label></div>';
      }
      h+='</div>';
    });
    h+='<div class="am-r"><button class="chip" data-a="add" title="Ajouter des fichiers son (WAV, FLAC, MP3) ; ils restent à leur place sur ton ordinateur, rien n’est copié">+ Ajouter des fichiers audio</button></div>';
    if(note) h+='<div style="color:#ffb04a">'+esc(note)+'</div>';
    return h+'</div>';
  }
  function convertHtml(){
    let h='<div class="am-t"><div class="am-h">2 · Convertir</div><div class="am-r"><label title="Comment un son « répartie » est étalé">répartition <select data-g="mode"><option value="around"'+(S.mode!=='front'?' selected':'')+'>tout autour (sans avant ni arrière)</option><option value="front"'+(S.mode==='front'?' selected':'')+'>face au nord (Benoît Maillet)</option></select></label>';
    if(S.mode==='front') h+='<label title="Arc couvert autour du nord. 270° = réglage de Benoît Maillet. Au-delà, un son au milieu de la stéréo ne s’entend presque plus au sud.">ouverture° '+num('spread',Math.round(S.spread*180),15,0,360,'data-g="spread"')+'</label>';
    h+='<label title="Hauteur atteinte par les sons répartis : 0 = horizon seul, 90 = jusqu’au sommet. 60 par défaut ; 90 reste à comparer à l’écoute.">hauteur° '+num('height',S.height,5,0,90,'data-g="height"')+'</label></div>'
      +'<div class="am-r"><label title="Finesse des directions : (ordre + 1)² canaux. Ordre 2 conseillé ; ses 4 premiers canaux forment l’ordre 1.">ordre <select data-g="order">'+[1,2,3].map(o=>'<option value="'+o+'"'+(+S.order===o?' selected':'')+'>'+o+' ('+((o+1)*(o+1))+' canaux)</option>').join('')+'</select></label>'
      +'<label title="Fait tourner tout le champ sonore (degrés, + = vers l’ouest). 0 = nord en haut de l’écran.">rotation° '+num('front',S.front,5,-180,180,'data-g="front"')+'</label><label title="Gain de sortie (0,45 ≈ niveau de l’encodeur d’origine)">gain '+num('gain',S.gain,0.05,0,2,'data-g="gain"')+'</label>'
      +'<label>format <select data-g="format"><option value="wv"'+(S.format==='wv'?' selected':'')+'>WavPack sans perte (.wv)</option><option value="wav"'+(S.format==='wav'?' selected':'')+'>WAV 24 bits</option></select></label></div>'
      +'<div class="am-r"><button class="chip am-go" data-a="encode" title="Écrit le fichier ambisonique (ambiX) et le guide dans mixes/'+esc(slug)+'/ambisonie/">Convertir'+warn('ffmpeg','La compression WavPack nécessite ffmpeg')+'</button><button class="chip" data-a="guide" title="Calcule seulement le guide visuel, sans écrire le fichier ambisonique (rapide)">Guide seul</button><button class="chip" data-a="open" title="Ouvrir le dossier des résultats">Dossier</button></div><div id="ambiJob"></div>';
    const out=[].concat(info.outputs||[]); if(out.length) h+='<div class="am-m">'+out.map(o=>esc(o.name)+' · '+o.mb+' Mo · '+esc(o.date)).join('<br>')+'</div>';
    if(!info.encoder) h+='<div style="color:#ff6b6b">Encodeur absent : lance Ambisonie\\ambisonic\\build-cli.ps1 une fois.</div>';
    return h+'</div>';
  }
  function viewHtml(){
    let h='<div class="am-m">'+guideNote()+'</div>';
    if(!guide) return h;
    const band=(i,txt,col)=>'<label title="Afficher cette bande de fréquences"><input type="checkbox" data-v="band" data-b="'+i+'" '+(view.bands[i]?'checked':'')+'><span style="color:rgb('+col+')">'+txt+'</span></label>';
    h+='<div class="am-r"><label title="Dessus : par-dessus la vue 2D. Rouge = grave, vert = médium, bleu = aigu, cercle blanc = centre du son."><input type="checkbox" data-a="showguide" '+(showGuide()?'checked':'')+'> afficher la vue TOP</label></div>'
      +'<div class="am-r">'+band(0,'grave (&lt; 200 Hz)',BANDS[0])+band(1,'médium',BANDS[1])+band(2,'aigu (&gt; 2 kHz)',BANDS[2])+'</div>'
      +'<div class="am-r"><label title="À gauche : tous les détails. À droite : seulement les sons les plus forts.">détail <input type="range" data-v="focus" min="0" max="100" value="'+view.focus+'" style="width:120px"> sons forts</label>'
      +'<label title="Ne montrer que les débuts de sons (frappes, impacts), utile pour caler des events"><input type="checkbox" data-v="attacks" '+(view.attacks?'checked':'')+'> attaques seules</label></div>'
      +'<div class="am-lab">FRONT</div><canvas class="am-view" id="amFace" width="440" height="200"></canvas>'
      +'<div class="am-lab">SIDE</div><canvas class="am-view" id="amSide" width="440" height="200"></canvas>'
      +'<div class="am-m am-foot">Horizon = oreilles à 1 m du sol. La stéréo ne contient pas d’infos de hauteur : l’ambisonie occupe toutes les hauteurs en fonction du réglage « hauteur° ». Seul un son placé à la main montre une hauteur précise.</div>';
    return h;
  }
  function render(){
    if(!win) return;
    let h=INTRO;
    if(loadErr) h+='<div style="color:#ff6b6b;margin-top:6px">'+esc(loadErr)+'</div>';
    else if(!info) h+='<div class="am-m">chargement…</div>';
    else h+=soundsHtml()+convertHtml();
    const sc=win.scrollTop; win.innerHTML=h+credit; win.scrollTop=sc; if(views) views.innerHTML=(info&&!loadErr)?viewHtml():''; renderJob(); if(window.toolApply) toolApply();
  }
  function renderJob(){
    const box=win&&win.querySelector('#ambiJob'); if(!box) return; const j=info&&info.job;
    if(!j||!j.type){ box.innerHTML=''; return; }
    const what=j.type==='stems'?'Séparation en stems':'Conversion';
    if(j.running) box.innerHTML='<div class="am-r"><span>'+what+' : '+esc(j.label||'démarrage')+' · '+Math.round(j.progress*100)+' %</span><button class="chip" data-a="cancel" style="margin-left:auto">Annuler</button></div><div class="am-bar"><i style="width:'+(j.progress*100)+'%"></i></div>';
    else if(j.ok) box.innerHTML='<div style="color:#6fe28a">'+what+' : terminé.</div>'+(/clipped/.test(j.log)?'<pre style="color:#ffb04a">Le son sature : baisse le gain.\n'+esc(j.log)+'</pre>':'');
    else box.innerHTML='<div style="color:#ff6b6b">'+what+' : échec.</div><pre>'+esc(j.log)+'</pre>';
  }

  async function launch(act,body){
    const type=act==='stems'?'stems':'encode';
    const r=await api(act,body).catch(e=>'KO '+e.message);
    if(!r.startsWith('OK')){ info.job={ type, running:false, ok:false, log:r.replace(/^KO\s*/,'') }; renderJob(); return; }
    info.job={ type, running:true, progress:0, label:'démarrage' }; renderJob(); poll();
  }
  function addFiles(r){
    if(!r||/^KO/.test(r)) return;
    let added=0;
    r.split('|').forEach(p=>{ if(S.tracks.some(t=>t.path===p)) return; info.sources=[].concat(info.sources||[],{ path:p, label:base(p), group:'ajoutés', mb:'?' }); S.tracks.push(newTrack(p,true)); added++; });
    const mix=[].concat(info.sources||[]).filter(s=>s.group==='mix').map(s=>s.path);
    S.tracks.forEach(t=>{ if(added&&t.on&&mix.includes(t.path)){ t.on=false; note='L’audio du mix a été décoché pour ne pas compter le son deux fois : recoche-le si tes fichiers viennent en plus.'; } });
    render(); save();
  }
  function onClick(e){
    const el=e.target.closest('[data-a]'); if(!el) return; const a=el.dataset.a, row=el.closest('[data-i]');
    if(a==='solo'){ solo=el.checked?el.dataset.p:''; win.querySelectorAll('input[data-a=solo]').forEach(x=>{ x.checked=x.dataset.p===solo; }); shown.fill(0); return; }
    if(a==='showguide'){ try{ localStorage.setItem(GKEY,el.checked?'1':'0'); }catch(x){} guideOn=el.checked; return; }
    if(a==='add'){ api('pick').then(addFiles); return; }
    if(a==='remove'){ const t=S.tracks[+row.dataset.i]; S.tracks.splice(+row.dataset.i,1); info.sources=[].concat(info.sources||[]).filter(s=>s.path!==t.path); if(solo===t.path) solo=''; render(); save(); return; }
    if(a==='stems'){ const t=S.tracks[+row.dataset.i]; if(confirm('Séparer « '+base(t.path)+' » en 4 stems ?\nC’est long (plusieurs dizaines de minutes sur un mix d’une heure) et les fichiers sont gros.')) launch('stems',JSON.stringify({ path:t.path })); return; }
    if(a==='encode'||a==='guide') launch('start',JSON.stringify(Object.assign({ guideOnly:a==='guide' },S)));
    if(a==='cancel') api('cancel');
    if(a==='open') fetch('/api/rec-open?mix='+qm+'&dir='+encodeURIComponent(info.dir||''),{ method:'POST', headers:{ 'X-Animadome':'1' } });
  }
  function onChange(e){
    const el=e.target, g=el.dataset.g, k=el.dataset.k, v=el.dataset.v, row=el.closest('[data-i]');
    if(v){ if(v==='band') view.bands[+el.dataset.b]=el.checked; else view[v]=v==='attacks'?el.checked:+el.value; shown.fill(0); saveView(); return; }
    if(g){ S[g]=(g==='format'||g==='mode')?el.value:g==='spread'?+el.value/180:+el.value; save(); if(g==='mode') render(); return; }
    if(k&&row){ const t=S.tracks[+row.dataset.i]; t[k]=k==='on'?el.checked:k==='mode'?el.value:+el.value; save(); if(k==='on'||k==='mode'){ if(!t.on&&solo===t.path) solo=''; note=''; render(); } }
  }

  /* ---------- onglet du panneau de droite ---------- */
  const side=document.querySelector('.side'), tabs=side&&side.querySelector('.tabs');
  let tab=null, views=null;
  const stage=document.querySelector('.stage'), rightcol=side&&side.closest('.rightcol');
  const layout=on=>{ document.body.classList.toggle('ambiView',on); dispatchEvent(new Event('resize')); };
  const isOpen=()=>!!side&&side.classList.contains('ambimode');
  function shut(){ if(!isOpen()) return; layout(false); side.classList.remove('ambimode'); tab.classList.remove('on'); if(window.syncTabs) syncTabs(); }
  function open(){
    if(window.geoSetView && side.classList.contains('geomode')) geoSetView(false);
    if(window.eventSetView) eventSetView(false);
    side.classList.add('ambimode'); tab.classList.add('on'); const d=document.getElementById('tabDesc'); if(d) d.classList.remove('on');
    layout(true); render(); refresh();
  }
  if(tabs){
    tab=document.createElement('button'); tab.className='tab'; tab.id='tabAmbi'; tab.textContent='AMBISONIE'; tab.title='Spatialiser le son du mix dans le dôme (fichier ambisonique) et voir d’où il vient';
    tab.onclick=()=>{ tab.blur(); open(); }; tabs.appendChild(tab);
    win=document.createElement('div'); win.id='ambiWin'; side.appendChild(win);
    win.addEventListener('click',onClick); win.addEventListener('change',onChange);
    win.addEventListener('input',e=>{ if(e.target.type==='number'||e.target.type==='range') onChange(e); });
    win.addEventListener('keydown',e=>e.stopPropagation());
    if(stage&&rightcol){ views=document.createElement('div'); views.id='ambiViews'; stage.insertBefore(views,rightcol); const top=document.createElement('div'); top.id='amTop'; top.textContent='TOP'; if(wrap) wrap.appendChild(top); views.addEventListener('click',onClick); views.addEventListener('change',onChange); views.addEventListener('input',e=>{ if(e.target.type==='range') onChange(e); }); }
    for(const id of ['tabDesc','tabEvent']){ const t=document.getElementById(id); if(t) t.addEventListener('click',shut); }
    new MutationObserver(()=>{ if(side.classList.contains('eventmode')||side.classList.contains('geomode')) shut(); }).observe(side,{ attributes:true, attributeFilter:['class'] });
  }

  /* ---------- guide : énergie par direction ---------- */
  const NAZ=48, NEL=10, BANDS=['200,70,40','60,170,95','60,120,200'];   /* teintes atténuées : lisibles sans éblouir */
  let guideOn=showGuide(), over=null, ox=null;
  const sprites=BANDS.map(c=>{ const s=document.createElement('canvas'); s.width=s.height=128; const g=s.getContext('2d'), gr=g.createRadialGradient(64,64,0,64,64,64); gr.addColorStop(0,'rgba('+c+',1)'); gr.addColorStop(.5,'rgba('+c+',.35)'); gr.addColorStop(1,'rgba('+c+',0)'); g.fillStyle=gr; g.fillRect(0,0,128,128); return s; });
  const shown=new Float32Array(NAZ*NEL*3), now=new Float32Array(NAZ*NEL*3);
  let peak=3e-5;

  /* chaque piste du guide est reliée à son réglage actuel : le guide suit les réglages avant même de reconvertir */
  function trackList(){
    if(guide.shared) return guide.tracks.map((g,i)=>({ v:g.v, t:Object.assign({ on:true, path:'shared'+i, mode:'stereo', gain:1 }, guide.shared.tracks[i]) }));   /* carte reçue : ses propres réglages */
    const sc=[].concat((info&&info.scene&&info.scene.tracks)||[]), norm=p=>String(p).replace(/\\/g,'/').toLowerCase();
    return guide.tracks.map((g,i)=>{
      const f=sc[i]?norm(sc[i].file):'', t=S.tracks.find(t=>f&&(f===norm(t.path)||f.endsWith('/'+norm(t.path))));
      return { v:g.v, t };
    });
  }
  function guideNote(){
    if(!guide) return 'Pas encore de guide : il est écrit avec « Convertir » ou « Guide seul ».';
    if(guide.shared) return 'Carte publiée par '+esc(guide.shared.from)+' avec les phases. « Guide seul » la remplace par la tienne.';
    const have=trackList().filter(x=>x.t).map(x=>x.t), miss=S.tracks.filter(t=>t.on&&!have.includes(t)).length;
    return miss?miss+' son(s) coché(s) absent(s) du guide : relance « Guide seul ».':'Guide prêt ('+guide.tracks.length+' son(s)) ; il suit les réglages en direct. Lance la lecture.';
  }
  /* poids d'une rangée d'élévation : proportionnel à sa taille (cos de l'élévation), comme l'encodeur, pour ne pas entasser le son au sommet */
  function rw(rings,k,h){ if(rings<2) return 1; let sum=0; for(let j=0;j<rings;j++) sum+=Math.cos(h*j/(rings-1)*D2R); return Math.cos(h*k/(rings-1)*D2R)/sum; }
  function add(az,el,band,e){
    const a=((Math.round(az/(360/NAZ))%NAZ)+NAZ)%NAZ, r=Math.max(0,Math.min(NEL-1,Math.round(el/90*(NEL-1))));
    now[(r*NAZ+a)*3+band]+=e;
  }
  function accumulate(time){
    now.fill(0); const G=guide.shared||S;
    const fr=Math.floor(time*guide.rate), P=25, w=new Float64Array(P);
    for(const x of trackList()){
      const t=x.t; if(!t||!t.on||(solo&&t.path!==solo)) continue; const o=fr*9; if(o<0||o+8>=x.v.length) continue;
      for(let b=0;b<3;b++){
        const lvl=x.v[o+b*3]; if(!lvl||!view.bands[b]) continue;
        if(view.attacks){   /* attaque : montée d'au moins 4 dB par rapport au creux des 150 ms d'avant, au premier instant de la montée */
          const rise=f=>{ const q=f*9+b*3; return x.v[q]-Math.min(x.v[q-9],x.v[q-18],x.v[q-27]); };
          if(fr<4||rise(fr)<7||rise(fr-1)>=7) continue;
        }
        const d=x.v[o+b*3+1]/50, c=x.v[o+b*3+2]/100, T=Math.pow(10,(lvl*60/99-60)/10)*t.gain*t.gain;
        if(t.mode==='stereo' && G.mode!=='front'){   /* tout autour : gain = mid + sin(a) × side, 24 directions */
          const N=24, rings=+G.height>0?7:1; let sum=0; for(let i=0;i<N;i++){ const sa=Math.sin(2*Math.PI*i/N); w[i]=Math.max(0,(1-d)/2+(1+d)/2*sa*sa+2*c*sa); sum+=w[i]; }
          if(!sum) continue; for(let i=0;i<N;i++){ const az=360*i/N+(+G.front); for(let k=0;k<rings;k++) add(az, rings>1?G.height*k/(rings-1):0, b, T*w[i]/sum*rw(rings,k,G.height)); }
        } else if(t.mode==='stereo'){   /* face au nord, comme l'encodeur : 25 azimuts × 7 hauteurs */
          let sum=0; for(let i=0;i<P;i++){ const a=-Math.PI/2+Math.PI*i/(P-1), ca=Math.cos(a), sa=Math.sin(a); w[i]=Math.max(0,(1-d)/2*ca*ca+(1+d)/2*sa*sa+2*c*ca*sa); sum+=w[i]; }
          if(!sum) continue; const rings=+G.height>0?7:1;
          for(let i=0;i<P;i++){ const az=(-90+180*i/(P-1))*G.spread+(+G.front); for(let k=0;k<rings;k++) add(az, rings>1?G.height*k/(rings-1):0, b, T*w[i]/sum*rw(rings,k,G.height)); }
        } else {
          let az=+t.az, el=+t.el;
          if(t.mode==='path'&&t.traj&&t.traj.length){ const p=t.traj; let i=0; while(i<p.length-1&&p[i+1][0]<=time) i++; const A=p[i], B=p[Math.min(i+1,p.length-1)], u=B[0]>A[0]?Math.max(0,Math.min(1,(time-A[0])/(B[0]-A[0]))):0; az=A[1]+(B[1]-A[1])*u; el=A[2]+(B[2]-A[2])*u; }
          add(az+(+G.front)+t.width/2, el, b, T*Math.max(0,1+2*c)/2); add(az+(+G.front)-t.width/2, el, b, T*Math.max(0,1-2*c)/2);
        }
      }
    }
  }
  /* met à jour l'intensité affichée (0..1) de chaque direction ; échelle relative aux dernières secondes (le quasi-silence reste invisible) */
  function update(){
    accumulate(player.currentTime);
    let mx=0; for(let i=0;i<now.length;i++) if(now[i]>mx) mx=now[i];
    peak=Math.max(mx,peak*0.995,3e-5);
    const range=36-0.26*view.focus, decay=view.attacks?0.92:0.84;   /* « sons forts » : moins de dB affichés sous le plus fort */
    for(let i=0;i<now.length;i++){ const e=now[i], v=e>0?Math.max(0,Math.min(1,1+10*Math.log10(e/peak)/range)):0; shown[i]=Math.max(v,shown[i]*decay); }
  }
  /* dessine les directions avec la projection donnée (az, el) -> [x, y] ; renvoie le centre du son */
  function blobs(g,project,size){
    let sx=0, sy=0, tot=0;   /* couleurs posées les unes sur les autres (pas additionnées) : jamais plus clair que la couleur de la bande, rien d'éblouissant */
    for(let r=0;r<NEL;r++) for(let a=0;a<NAZ;a++){
      const [x,y]=project(a*360/NAZ, r/(NEL-1)*90);
      for(let b=0;b<3;b++){ const i=(r*NAZ+a)*3+b, e=now[i]; if(e>0){ sx+=e*x; sy+=e*y; tot+=e; }
        if(shown[i]<0.04) continue; const sz=size*(0.4+0.6*shown[i]); g.globalAlpha=0.35*shown[i]*shown[i]; g.drawImage(sprites[b],x-sz/2,y-sz/2,sz,sz); }
    }
    g.globalAlpha=1; g.globalCompositeOperation='source-over';
    return tot>1e-6?[sx/tot,sy/tot]:null;
  }
  function ring(g,c,r){ if(!c) return; g.beginPath(); g.arc(c[0],c[1],r,0,2*Math.PI); g.strokeStyle='#fff'; g.lineWidth=2; g.stroke(); }

  /* ---------- vue de dessus, par-dessus la vue 2D ---------- */
  /* direction -> point de la vue 2D, d'après la vraie géométrie (modèle de la vue 3D), vue depuis des oreilles à 1 m du sol
     (moyenne d'un public debout, assis ou allongé). Table élévation -> rayon à l'écran, tirée des sommets du dôme. */
  const EAR=1.0; let elMap=null;
  function elRadius(el){
    if(!elMap){
      const V3=dome3D().V3, earY=-(D3.H-D3.R)/D3.R+EAR/D3.R;
      const pts=V.map((v,i)=>[Math.atan2(V3[i][1]-earY,Math.hypot(V3[i][0],V3[i][2]))/D2R, Math.hypot(v[0]-CENTER.x,v[1]-CENTER.y)]).sort((a,b)=>a[0]-b[0]);
      elMap=[]; for(const p of pts){ const last=elMap[elMap.length-1]; if(last&&p[0]-last[0]<2){ last[1]=(last[1]+p[1])/2; } else elMap.push(p.slice()); }
      for(let i=1;i<elMap.length;i++) elMap[i][1]=Math.min(elMap[i][1],elMap[i-1][1]);
      elMap.push([90,0]);
    }
    let i=0; while(i<elMap.length-2&&elMap[i+1][0]<el) i++; const A=elMap[i], B=elMap[i+1], u=Math.max(0,Math.min(1,(el-A[0])/((B[0]-A[0])||1)));
    return A[1]+(B[1]-A[1])*u;
  }
  function topPos(az,el){ const rad=elRadius(el); return [CENTER.x-Math.sin(az*D2R)*rad, CENTER.y-Math.cos(az*D2R)*rad]; }
  function topVisible(){
    const b2=document.getElementById('b2d'), gv=document.getElementById('geoViewBtn');
    return guideOn && dome && dome.offsetParent && getComputedStyle(dome).visibility!=='hidden' && getComputedStyle(dome).display!=='none' && !(gv&&gv.classList.contains('on')) && (!b2||b2.classList.contains('on'));
  }
  function drawTop(){
    if(!over){ over=document.createElement('canvas'); over.id='ambiCv'; over.width=874; over.height=836; wrap.appendChild(over); ox=over.getContext('2d'); }
    over.style.display='block'; over.style.left=dome.offsetLeft+'px'; over.style.top=dome.offsetTop+'px'; over.style.width=dome.offsetWidth+'px'; over.style.height=dome.offsetHeight+'px';
    ox.clearRect(0,0,over.width,over.height);
    ring(ox,blobs(ox,topPos,100),13);
    ox.textAlign='center'; ox.font='700 18px sans-serif'; ox.fillStyle='#000c'; ox.fillRect(CENTER.x-48,8,96,26); ox.fillStyle='#fff'; ox.fillText('▲ NORD',CENTER.x,27);
    ox.font='600 13px sans-serif'; ox.fillStyle='#aab0c4'; ox.fillText('O',18,CENTER.y+4); ox.fillText('E',over.width-18,CENTER.y+4);
  }

  /* ---------- vues de face et de côté (coupe du dôme : sphère de rayon D3.R, hauteur D3.H) ---------- */
  function drawElevation(cv,axis,left,right){
    const g=cv.getContext('2d'), W2=cv.width, H2=cv.height, R=D3.R, h0=D3.H-D3.R, ez=EAR-h0;
    const s=Math.min((W2-30)/(2*R),(H2-30)/D3.H), cx=W2/2, floor=H2-14;
    /* point du dôme atteint depuis les oreilles dans la direction (az, el) */
    const project=(az,el)=>{ const n=Math.cos(el*D2R)*Math.cos(az*D2R), w=Math.cos(el*D2R)*Math.sin(az*D2R), u=Math.sin(el*D2R), t=-ez*u+Math.sqrt(ez*ez*u*u-ez*ez+R*R);
      return [axis==='face'?cx-w*t*s:cx+n*t*s, floor-(EAR+u*t)*s]; };
    g.clearRect(0,0,W2,H2);
    const a0=Math.asin(h0/R); g.strokeStyle='#5a5a78'; g.lineWidth=1.5; g.beginPath(); g.arc(cx,floor-h0*s,R*s,Math.PI-a0,2*Math.PI+a0); g.stroke(); g.beginPath(); g.moveTo(8,floor); g.lineTo(W2-8,floor); g.stroke();
    g.fillStyle='#aab0c4'; g.beginPath(); g.arc(cx,floor-EAR*s,3,0,2*Math.PI); g.fill();
    ring(g,blobs(g,project,34),7);
    g.fillStyle='#aab0c4'; g.font='600 12px sans-serif'; g.textAlign='left'; g.fillText(left,8,floor-4); g.textAlign='right'; g.fillText(right,W2-8,floor-4);
  }

  function frame(){
    requestAnimationFrame(frame);
    const top=guide&&S&&topVisible(), face=guide&&S&&isOpen()&&document.getElementById('amFace');
    if(!top&&over) over.style.display='none';
    if(!top&&!face) return;
    update();
    if(top) drawTop();
    if(face&&face.offsetParent){ drawElevation(face,'face','Ouest','Est'); drawElevation(document.getElementById('amSide'),'side','Sud','Nord'); }
  }
  requestAnimationFrame(frame);
  if(guideOn) refresh();
})();
