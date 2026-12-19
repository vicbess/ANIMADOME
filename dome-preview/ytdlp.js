/* Onglet « DL YOUTUBE » : vérifier la qualité audio disponible d'une vidéo ou d'une playlist, puis la télécharger au mieux
   (par défaut dans un dossier « <nom> » sur le bureau). Tout le travail est fait par le serveur local (/api/yt). */
(function(){
  if(window.REC_ID) return;
  const side=document.querySelector('.side'), tabs=side&&side.querySelector('.tabs'); if(!tabs) return;
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const call=(act,body)=>fetch('/api/yt?do='+act,{ method:'POST', headers:{ 'X-Animadome':'1' }, body:body||'' }).then(r=>r.text());
  const css=document.createElement('style');
  css.textContent='#ytWin{display:none;font-size:12px;color:var(--fg)} .side.ytmode > #ytWin{display:block;flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;padding:4px 10px 12px 2px;line-height:1.45} .side.ytmode > :not(.tabs):not(#ytWin):not(.promptbox){display:none !important} .side.ytmode .promptbox{order:9}'
    +'#ytWin .yt-r{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:10px 0} #ytWin .yt-s{border-top:1px solid var(--line);margin-top:18px;padding-top:6px} #ytWin .yt-h{font-weight:700;margin:8px 0 0} #ytWin .yt-intro{opacity:.75;margin:2px 0 14px} #ytWin input[type=text],#ytWin input[type=url],#ytWin select{background:#262638;color:inherit;border:1px solid #3a3a52;border-radius:6px;padding:7px 9px;font:inherit;min-width:0} #ytWin .yt-w{flex:1}'
    +'#ytWin .yt-m{opacity:.7} #ytWin .yt-i{padding:8px 0;border-top:1px solid var(--line)} #ytWin .yt-bar{height:8px;background:#262638;border-radius:4px;overflow:hidden;margin:4px 0} #ytWin .yt-bar>div{height:100%;background:linear-gradient(90deg,#ff9f43,#ff5fa2)} #ytWin .yt-e{color:#ffb36b;white-space:pre-wrap;word-break:break-word;margin:6px 0} #ytWin .chip{position:relative} #ytWin button:disabled{opacity:.4}';
  document.head.appendChild(css);
  const tab=document.createElement('button'); tab.className='tab'; tab.id='tabYt'; tab.textContent='DL YOUTUBE'; tab.title='Télécharger l’audio d’une vidéo ou d’une playlist (YouTube et autres) dans sa meilleure qualité'; tabs.appendChild(tab);
  const win=document.createElement('div'); win.id='ytWin'; side.appendChild(win);
  const wrench='<span class="toolWarn" data-tool="ytdlp" title="Nécessite yt-dlp (et ffmpeg). Clic : proposition d’installation." style="position:absolute;right:-6px;top:-6px;margin:0"></span>';
  win.innerHTML='<div class="tab-intro">Télécharge le <b>son</b> d’une vidéo ou d’une playlist YouTube dans sa meilleure qualité. Colle son adresse : une adresse de playlist télécharge toute la playlist, une adresse de vidéo seulement cette vidéo.</div>'
    +'<div class="yt-h">1 · Adresse</div>'
    +'<div class="yt-r"><input type="url" id="ytUrl" class="yt-w" placeholder="https://…" spellcheck="false"></div>'
    +'<div class="yt-r"><button class="chip" id="ytCheck" data-tool="ytdlp" data-grey="1">Vérifier la qualité'+wrench+'</button></div>'
    +'<div id="ytRes"></div>'
    +'<div class="yt-s"><div class="yt-h">2 · Enregistrement</div>'
    +'<div class="yt-r"><span>Dossier</span><input type="text" id="ytName" class="yt-w" placeholder="Nom du mix" spellcheck="false"></div>'
    +'<div class="yt-r"><span class="yt-m yt-w" id="ytWhere"></span><button class="chip" id="ytPick" title="Choisir un autre emplacement que le bureau">Changer d’emplacement</button></div>'
    +'<div class="yt-r"><span>Format</span><select id="ytFmt" class="yt-w" title="« Qualité d’origine » garde le son tel qu’il est servi, sans le ré-encoder. WAV ou FLAC n’ajoutent aucune qualité : ils servent aux logiciels qui ne lisent pas Opus ou M4A."><option value="best">Qualité d’origine (conseillé)</option><option value="wav">WAV (gros fichier)</option><option value="flac">FLAC</option><option value="mp3">MP3 320 kb/s</option></select></div></div>'
    +'<div class="yt-s"><div class="yt-h">3 · Téléchargement</div>'
    +'<div class="yt-r"><button class="chip" id="ytGo" data-tool="ytdlp" data-grey="1">Télécharger'+wrench+'</button><button class="chip" id="ytStop" hidden>Arrêter</button><button class="chip" id="ytOpen" hidden>Ouvrir le dossier</button></div>'
    +'<div id="ytProg"></div><div class="yt-e" id="ytErr"></div></div>'
    +'<div class="yt-s"><div class="yt-r"><button class="chip" id="ytUp" data-tool="ytdlp" data-grey="1" title="YouTube change souvent : en cas d’échec ou de qualité anormalement basse, mettre yt-dlp à jour (winget)">Mettre à jour yt-dlp'+wrench+'</button></div>'
    +'<div class="yt-m">Ne télécharge que des contenus que tu as le droit d’utiliser.</div></div>';
  const $=s=>win.querySelector(s);
  let parent='', desktop='', checked='', nameTyped=false, timer=0;
  const key=()=>$('#ytUrl').value.trim();
  const where=()=>{ const n=$('#ytName').value.trim()||'Nom du mix'; $('#ytWhere').textContent='→ '+(parent||desktop||'Bureau')+'\\'+n; };
  const size=b=>b>0?(b/1048576).toFixed(1)+' Mo':'';
  const mmss=s=>{ s=Math.round(s); const h=Math.floor(s/3600), m=Math.floor(s%3600/60); return (h?h+':'+String(m).padStart(2,'0'):m)+':'+String(s%60).padStart(2,'0'); };
  function showItems(s){
    const it=s.items.map(l=>{ const f=l.split('\t'); return { i:f[0], n:f[1], title:f[2], list:f[3], codec:f[4], abr:+f[5]||0, asr:+f[6]||0, ext:f[7], size:+f[8]||0, dur:+f[9]||0, id:f[10] }; });
    if(!it.length){ $('#ytRes').innerHTML=s.running?'<div class="yt-m">Lecture des formats disponibles…</div>':''; return; }
    if(!nameTyped){ $('#ytName').value=(it[0].list&&it[0].list!=='NA'?it[0].list:it[0].title).replace(/[\\/:*?"<>|]+/g,' ').replace(/\s+/g,' ').trim().slice(0,80); where(); }
    const total=it.reduce((a,x)=>a+x.size,0);
    $('#ytRes').innerHTML='<div><b>'+it.length+(s.running?' / '+esc(it[0].n):'')+' piste'+(it.length>1?'s':'')+'</b> · meilleure piste audio de chacune'+(total?' · environ '+size(total):'')+'</div>'
      +it.map(x=>'<div class="yt-i">'+(it.length>1?esc(x.i)+'. ':'')+esc(x.title)+'<div class="yt-m">'+esc(String(x.codec).split('.')[0])+(x.abr?' · '+Math.round(x.abr)+' kb/s':'')+(x.asr?' · '+(x.asr/1000)+' kHz':'')+' · '+esc(x.ext)+(x.dur?' · '+mmss(x.dur):'')+(x.size?' · '+size(x.size):'')+(x.abr&&x.abr<100?' · <b style="color:#ffb36b">qualité basse</b>':'')+'</div></div>').join('');
  }
  function show(s){
    desktop=s.desktop; where();
    const busy=s.running;
    $('#ytCheck').disabled=busy; $('#ytGo').disabled=busy; $('#ytUp').disabled=busy; $('#ytStop').hidden=!busy;
    if(s.mode==='check') showItems(s);
    $('#ytOpen').hidden=!(s.mode==='download'&&s.dir);
    let p='';
    if(s.mode==='download'){
      const f=s.prog?s.prog.split('\t'):null, pct=f?parseFloat(f[0])||0:0;
      if(busy) p='<div class="yt-bar"><div style="width:'+pct+'%"></div></div><div class="yt-m">'+(f?(f[2]>1?'piste '+esc(f[1])+' / '+esc(f[2])+' · ':'')+Math.round(pct)+' % · '+esc(f[3]||''):'préparation…')+'</div>';
      else p='<div><b>'+(s.cancelled?'Arrêté':s.files.length?'Terminé':'Échec')+'</b> · '+s.files.length+' fichier'+(s.files.length>1?'s':'')+' dans '+esc(s.dir)+'</div>';
      p+=s.files.map(n=>'<div class="yt-i">✓ '+esc(n)+'</div>').join('');
    }
    if(s.mode==='update') p='<div class="yt-m">'+(busy?'Mise à jour en cours…':'Mise à jour terminée.')+'</div><div class="yt-m" style="white-space:pre-wrap">'+esc(s.messages.slice(-3).join('\n'))+'</div>';
    $('#ytProg').innerHTML=p;
    const err=s.mode==='update'?[]:s.messages.slice(-4);
    if(!s.deno) err.unshift('Deno n’est pas installé : sans lui, YouTube peut masquer les meilleures qualités (winget install DenoLand.Deno).');
    $('#ytErr').textContent=!s.installed?'yt-dlp n’est pas installé : clique sur la clé à molette.':err.join('\n');
  }
  async function poll(){
    clearTimeout(timer); let s, t='';
    try{ t=await call('status'); s=JSON.parse(t); }catch(e){ $('#ytErr').textContent=/^KO/.test(t)||!t?'Le serveur local est une ancienne version : ferme sa fenêtre et relance RUN_ANIMADOME.':'Serveur injoignable.'; return; }
    show(s); if(s.running) timer=setTimeout(poll,800);
  }
  async function start(act,body){ $('#ytErr').textContent=''; const r=await call(act,body).catch(e=>'KO '+e.message); if(r!=='OK'){ $('#ytErr').textContent=/^KO/.test(r)?r.slice(3):'Le serveur local est une ancienne version : ferme sa fenêtre et relance RUN_ANIMADOME.'; return; } poll(); }
  const check=()=>{ const u=$('#ytUrl').value.trim(); if(!u){ $('#ytErr').textContent='Colle d’abord une adresse.'; return; } checked=key(); $('#ytRes').innerHTML=''; start('check',u+'\n0'); };
  $('#ytCheck').onclick=check;
  $('#ytGo').onclick=()=>{ const u=$('#ytUrl').value.trim(); if(!u){ $('#ytErr').textContent='Colle d’abord une adresse.'; return; }
    if(checked!==key()){ $('#ytErr').textContent='Vérifie d’abord la qualité (« Vérifier la qualité »).'; return; }
    if(!$('#ytName').value.trim()){ $('#ytErr').textContent='Donne un nom au dossier.'; return; }
    start('download',u+'\n0\n'+$('#ytFmt').value+'\n'+$('#ytName').value.trim()+'\n'+parent); };
  $('#ytStop').onclick=()=>call('cancel').then(poll);
  $('#ytOpen').onclick=()=>call('open');
  $('#ytUp').onclick=()=>start('update');
  $('#ytPick').onclick=async()=>{ const r=await fetch('/api/rec-pick',{ method:'POST', headers:{ 'X-Animadome':'1' } }).then(x=>x.text()).catch(()=>''); if(r&&!/^KO/.test(r)){ parent=r; where(); } };
  $('#ytName').oninput=()=>{ nameTyped=!!$('#ytName').value.trim(); where(); };
  $('#ytUrl').oninput=()=>{ nameTyped=false; $('#ytName').value=''; where(); };
  $('#ytUrl').onkeydown=e=>{ if(e.key==='Enter') check(); };
  win.addEventListener('keydown',e=>e.stopPropagation());

  /* ---------- onglet : un seul panneau à la fois ---------- */
  const isOpen=()=>side.classList.contains('ytmode');
  function shut(){ if(!isOpen()) return; side.classList.remove('ytmode'); tab.classList.remove('on'); if(window.syncTabs&&!side.classList.contains('ambimode')) syncTabs(); }
  function open(){
    const d=document.getElementById('tabDesc'); if(d) d.click();   /* referme Ambisonie, Event Bank */
    if(window.geoSetView&&side.classList.contains('geomode')) geoSetView(false);
    side.classList.add('ytmode'); tab.classList.add('on'); if(d) d.classList.remove('on'); where(); poll(); if(window.toolApply) toolApply();
  }
  tab.onclick=()=>{ tab.blur(); open(); };
  for(const id of ['tabDesc','tabEvent','tabAmbi']){ const t=document.getElementById(id); if(t) t.addEventListener('click',shut); }
  new MutationObserver(()=>{ if(['eventmode','geomode','ambimode'].some(c=>side.classList.contains(c))) shut(); }).observe(side,{ attributes:true, attributeFilter:['class'] });
  if(window.toolApply) toolApply();
})();
