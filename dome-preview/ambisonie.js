/* Onglet « Ambisonie » (panneau de droite) : réglages de spatialisation, lancement de l'encodage (tools/ambi.ps1 via /api/rec-ambi)
   et guide visuel « d'où vient le son » sur la vue 2D. Encodeur stéréo -> ambisonie de Benoît Maillet (BimBim134/ambisonic).
   Convention ambiX : azimut 0 = avant (haut de la vue 2D), +90 = gauche ; élévation 0 = horizon (bord), 90 = zénith (centre). */
(function(){
  if(window.REC_ID || !window.MIX) return;
  const slug=MIX.slug, qm=encodeURIComponent(slug), D2R=Math.PI/180;
  const dome=document.getElementById('dome'), player=document.getElementById('au'), wrap=dome&&dome.parentElement;
  const GKEY='animadome.ambiGuide';
  const DEF={ order:2, mode:'around', spread:1.5, height:60, front:0, gain:0.45, format:'wv' };
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const api=(act,body)=>fetch('/api/rec-ambi?do='+act+'&mix='+qm,{ method:'POST', headers:{ 'X-Animadome':'1' }, body:body||'' }).then(r=>r.text());
  let info=null, S=null, win=null /* contenu de l'onglet */, conv=null /* fenêtre de conversion */, solo='' /* piste vue seule sur le guide */, polling=false, guide=null, guideStamp='', loadErr='';

  /* ---------- réglages ---------- */
  const base=p=>String(p).split(/[\\/]/).pop().replace(/\.[^.]+$/,'');
  const parentOfStem=p=>{ const a=String(p).split('/'); return a.length>2 ? a[a.length-2] : ''; };
  function merge(){
    const sv=info.saved||(S?S:{}), old=(S&&S.tracks)||(sv.tracks)||[], byPath={}; [].concat(old||[]).forEach(t=>{ byPath[t.path]=t; });
    const src=[].concat(info.sources||[]), hasSep=src.some(s=>s.group==='pistes'||s.group==='stems');
    const fresh=new Set(src.filter(s=>s.group==='stems'&&!byPath[s.path]).map(s=>parentOfStem(s.path)));
    const tracks=src.map(s=>{
      let t=byPath[s.path];
      if(!t) t={ path:s.path, on: s.group==='mix' ? !hasSep : true, mode:'stereo', az:0, el:30, width:60, gain:1 };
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

  /* ---------- notice (onglet et fenêtre « Select Audio files ») ---------- */
  const NOTICE='<details class="am-notice" style="margin-top:8px;font-size:12px;line-height:1.5"><summary style="cursor:default;font-weight:600">Notice ambisonie : quoi convertir, quand séparer en stems</summary>'
    +'<p>La conversion écrit un seul fichier qui décrit <b>d’où vient chaque son</b> autour du public ; le décodage vers les enceintes se fait ensuite. <b>Nord = haut de l’écran</b> (vue 2D).</p>'
    +'<p>Répartition « tout autour » (par défaut) : pas d’avant ni d’arrière, un son au milieu de la stéréo vient de partout à égalité ; la gauche reste à l’ouest et la droite à l’est.</p>'
    +'<p>Elle est utile quand un son peut avoir sa propre place ou son propre mouvement.</p><ul style="padding-left:18px;margin:4px 0">'
    +'<li><b>Bruitages</b> (explosions, cristaux, lave) : <b>ne pas séparer en stems</b>, les placer tels quels. C’est le plus gros gain.</li>'
    +'<li><b>Échos, ambiances, nappes</b> : pas de stems, larges tout autour.</li>'
    +'<li><b>Musique</b> : stems seulement pour placer la voix ou des instruments à part.</li>'
    +'<li><b>Basses et kick</b> : centrés, l’oreille situe mal le grave.</li></ul>'
    +'<p>Les stems (Demucs) sont faits pour la musique : sur des bruitages ils répartissent le son au hasard et l’abîment. Ne pas cocher à la fois un fichier et ses stems, ni les pistes séparées et le mix complet : le son compterait deux fois.</p></details>';
  const warn=(tool,txt)=>' <span class="toolWarn" data-tool="'+tool+'" title="'+txt+'" style="margin:0 0 0 4px"></span>';
  new MutationObserver(()=>{ const m=document.getElementById('verModal'), h=m&&m.querySelector('.vm-h b'), b=m&&m.querySelector('.vm-b');
    if(!b||!h||h.textContent!=='Select Audio files'||b.querySelector('.am-sel')) return;
    const go=[...b.querySelectorAll('button')].find(x=>x.textContent.trim()==='Valider'), at=go&&go.parentElement!==b?go.parentElement:null;   /* la section D se place avant « Valider » */
    (at||b).insertAdjacentHTML(at?'beforebegin':'beforeend','<div class="am-sel" style="border-top:1px solid var(--line);margin-top:10px;padding-top:8px;font-size:13px">'
      +'<div><b>D · Conversion ambisonique</b> (facultatif)'+warn('ffmpeg','La conversion nécessite ffmpeg')+'</div>'
      +'<label style="margin:6px 0"><input type="checkbox" class="am-conv"> Convertir à la fin de l’analyse (les pistes de B sont alors conservées)</label>'
      +'<label style="margin:6px 0"><input type="checkbox" class="am-stems"> Garder les stems de la musique, pour les placer à part (fichiers volumineux ; inutile pour des bruitages)</label>'
      +'<button class="chip am-open">Convertir maintenant ou régler…</button>'+NOTICE+'</div>');
    const c=b.querySelector('.am-conv'), st=b.querySelector('.am-stems');
    const send=()=>{ st.disabled=!c.checked; api('plan',JSON.stringify({ convert:c.checked, stems:c.checked&&st.checked })).catch(()=>{}); };
    c.onchange=send; st.onchange=send; st.disabled=true;
    b.querySelector('.am-open').onclick=()=>{ m.remove(); openConv(); };
    api('list').then(t=>{ const p=JSON.parse(t).plan; if(p){ c.checked=!!p.convert; st.checked=!!p.stems; st.disabled=!c.checked; } }).catch(()=>{});
    if(window.toolApply) toolApply();
  }).observe(document.body,{ childList:true });

  /* ---------- fenêtre ---------- */
  const css=document.createElement('style');
  css.textContent='#ambiConv{position:fixed;inset:0;background:#000a;z-index:9000;display:flex;align-items:flex-start;justify-content:center;padding-top:6vh} #ambiConv .am-box{width:min(640px,94vw);max-height:86vh;overflow:auto;background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:12px 16px;font-size:12px;color:var(--fg)} #ambiWin{display:none;font-size:12px;color:var(--fg)} .side.ambimode > #ambiWin{display:block;flex:1;min-height:0;overflow:auto} .side.ambimode > :not(.tabs):not(#ambiWin):not(.promptbox){display:none !important} .side.ambimode .promptbox{order:9}'
    +':is(#ambiWin,#ambiConv) button{font-size:12px;padding:4px 10px} :is(#ambiWin,#ambiConv) input[type=number]{width:54px;background:#262638;color:var(--fg);border:1px solid var(--line);border-radius:4px;padding:2px 4px;font:inherit}'
    +':is(#ambiWin,#ambiConv) select{font-size:12px;padding:2px 4px} .am-t{border-top:1px solid var(--line);padding:6px 0} .am-r{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:3px 0} .am-n{font-weight:600;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
    +'.am-m{color:var(--mut)} .am-bar{height:6px;background:#262638;border-radius:3px;overflow:hidden} .am-bar i{display:block;height:100%;background:#ff9f45} :is(#ambiWin,#ambiConv) pre{white-space:pre-wrap;word-break:break-word;color:var(--mut);font-size:11px;margin:4px 0;max-height:110px;overflow:auto}'
    +'.am-go{background:#2a1a10!important;border-color:#6a3a1a!important} #ambiCv{position:absolute;pointer-events:none;z-index:2}';
  document.head.appendChild(css);

  const num=(k,v,step,min,max,extra)=>'<input type="number" data-k="'+k+'" value="'+v+'" step="'+step+'" min="'+min+'" max="'+max+'" '+(extra||'')+'>';

  const meta=()=>{ const m={}; [].concat(info.sources||[]).forEach(s=>{ m[s.path]=s; }); return m; };
  const srcOf=(m,t)=>m[t.path]||{ label:base(t.path), group:'ajoutés', mb:0 };
  const credit='<div class="am-m" style="margin-top:6px">Encodeur stéréo → ambisonie : Benoît Maillet (<a href="https://github.com/BimBim134/ambisonic" target="_blank" rel="noopener" style="color:inherit">BimBim134/ambisonic</a>).</div>';
  const notice=box=>NOTICE.replace('<details ',box.querySelector('.am-notice[open]')?'<details open ':'<details ');
  function paint(box,h){ const sc=box.scrollTop; box.innerHTML=h; box.scrollTop=sc; }

  function renderTab(){
    if(!win) return;
    let h='';
    if(loadErr) h+='<div style="color:#ff6b6b">'+esc(loadErr)+'</div>';
    else if(!info) h+='<div class="am-m">chargement…</div>';
    else {
      const m=meta();
      h+='<div class="am-r"><button class="chip am-go" data-a="conv" title="Choisir les fichiers à convertir, les réglages, et lancer la conversion">Convertir…'+warn('ffmpeg','La conversion nécessite ffmpeg')+'</button>'
        +'<label style="margin-left:auto" title="Montre sur la vue 2D d’où vient le son : rouge = grave, vert = médium, bleu = aigu, cercle blanc = centre du son. Nord = haut de l’écran."><input type="checkbox" data-a="showguide" '+(showGuide()?'checked':'')+'> guide sur la vue 2D</label></div>'
        +'<div class="am-m">'+guideNote()+'</div><div id="ambiJob"></div>';
      h+='<div class="am-t"><div class="am-r"><label title="Le guide montre toutes les pistes ensemble"><input type="radio" name="amsolo" data-a="solo" data-p="" '+(solo?'':'checked')+'> <b>Toutes les pistes</b></label></div></div>';
      S.tracks.forEach((t,i)=>{
        if(!t.on) return; const s=srcOf(m,t);
        h+='<div class="am-t" data-i="'+i+'"><div class="am-r"><label title="Voir seulement cette piste sur le guide" style="min-width:0"><input type="radio" name="amsolo" data-a="solo" data-p="'+esc(t.path)+'" '+(solo===t.path?'checked':'')+'> <span class="am-n" title="'+esc(t.path)+'">'+esc(s.label)+'</span></label><span class="am-m" style="margin-left:auto">'+esc(s.group)+'</span></div>'
          +'<div class="am-r am-m"><select data-k="mode" title="Où placer cette piste"><option value="stereo"'+(t.mode==='stereo'?' selected':'')+'>répartie (stéréo)</option><option value="fixed"'+(t.mode==='fixed'?' selected':'')+'>position fixe</option>'+(t.traj?'<option value="path"'+(t.mode==='path'?' selected':'')+'>trajectoire</option>':'')+'</select>';
        if(t.mode==='fixed') h+='<label title="Direction : 0 = nord (haut de l’écran), 90 = ouest (gauche), -90 = est, 180 = sud">direction° '+num('az',t.az,5,-360,360)+'</label><label title="Élévation : 0 = horizon, 90 = sommet">hauteur° '+num('el',t.el,5,0,90)+'</label>';
        if(t.mode!=='stereo') h+='<label title="Écart en degrés entre la gauche et la droite de la piste">largeur° '+num('width',t.width,5,0,360)+'</label>';
        h+='<label title="Gain de la piste (1 = inchangé)">gain '+num('gain',t.gain,0.05,0,4)+'</label></div></div>';
      });
      h+='<div class="am-m">Après un changement de placement, « Convertir… » puis « Convertir » réécrit le fichier.</div>';
    }
    h+=notice(win)+credit;
    paint(win,h);
  }

  function renderConv(){
    if(!conv) return;
    const box=conv.querySelector('.am-box');
    let h='<div class="am-r"><b style="font-size:14px">Conversion ambisonique · '+esc(slug)+'</b><button class="chip" data-a="closeconv" style="margin-left:auto" title="Fermer (une conversion en cours continue)">✕</button></div>';
    if(loadErr) h+='<div style="color:#ff6b6b">'+esc(loadErr)+'</div>';
    else if(!info) h+='<div class="am-m">chargement…</div>';
    else {
      const m=meta();
      h+='<div class="am-m">Fichiers à réunir dans le fichier ambisonique :</div>';
      S.tracks.forEach((t,i)=>{
        const s=srcOf(m,t);
        h+='<div class="am-r" data-i="'+i+'"><label style="min-width:0;flex:1"><input type="checkbox" data-k="on" '+(t.on?'checked':'')+'> <span class="am-n" title="'+esc(t.path)+'">'+esc(s.label)+'</span></label><span class="am-m">'+esc(s.group)+(s.missing?' · introuvable':' · '+s.mb+' Mo')+'</span>'
          +(s.group!=='stems'&&!s.missing?'<button class="chip" data-a="stems" title="Séparer cette musique en 4 stems (batterie, basse, voix, reste). Long. Inutile pour des bruitages.">→ stems'+warn('analysis','Nécessite les outils d’analyse (Python, demucs) et ffmpeg')+'</button>':'')+'</div>';
      });
      h+='<div class="am-r"><button class="chip" data-a="add" title="Ajouter un fichier son (WAV, FLAC, MP3) ; il reste à sa place, rien n’est copié">+ Ajouter un fichier</button></div>';
      h+='<div class="am-t"><div class="am-r"><label title="Comment une piste non placée est répartie">répartition <select data-g="mode"><option value="around"'+(S.mode!=='front'?' selected':'')+'>tout autour (sans avant ni arrière)</option><option value="front"'+(S.mode==='front'?' selected':'')+'>face au nord (Benoît Maillet)</option></select></label>';
      if(S.mode==='front') h+='<label title="Arc couvert autour du nord. 270° = réglage de Benoît Maillet. Au-delà, un son au milieu de la stéréo ne s’entend presque plus au sud.">ouverture° '+num('spread',Math.round(S.spread*180),15,0,360,'data-g="spread"')+'</label>';
      h+='<label title="Hauteur atteinte : 0 = horizon seul, 90 = jusqu’au sommet. 60 par défaut ; 90 reste à comparer à l’écoute.">hauteur° '+num('height',S.height,5,0,90,'data-g="height"')+'</label></div>'
        +'<div class="am-r"><label title="Finesse des directions : (ordre + 1)² canaux. Ordre 2 conseillé.">ordre <select data-g="order">'+[1,2,3].map(o=>'<option value="'+o+'"'+(+S.order===o?' selected':'')+'>'+o+' ('+((o+1)*(o+1))+' canaux)</option>').join('')+'</select></label>'
        +'<label title="Fait tourner tout le champ sonore (degrés, + = vers l’ouest). 0 = nord en haut de l’écran.">rotation° '+num('front',S.front,5,-180,180,'data-g="front"')+'</label><label title="Gain de sortie (0,45 ≈ niveau de l’encodeur d’origine)">gain '+num('gain',S.gain,0.05,0,2,'data-g="gain"')+'</label>'
        +'<label>format <select data-g="format"><option value="wv"'+(S.format==='wv'?' selected':'')+'>WavPack sans perte (.wv)</option><option value="wav"'+(S.format==='wav'?' selected':'')+'>WAV 24 bits</option></select></label></div></div>';
      h+='<div class="am-t"><div class="am-r"><button class="chip am-go" data-a="encode" title="Écrit le fichier ambisonique (ambiX) et le guide dans mixes/'+esc(slug)+'/ambisonie/">Convertir'+warn('ffmpeg','La compression WavPack nécessite ffmpeg')+'</button><button class="chip" data-a="guide" title="Calcule seulement le guide visuel, sans écrire le fichier ambisonique">Guide seul</button><button class="chip" data-a="open" title="Ouvrir le dossier des résultats">Dossier</button></div><div id="ambiJob"></div>';
      const out=[].concat(info.outputs||[]); if(out.length) h+='<div class="am-m">'+out.map(o=>esc(o.name)+' · '+o.mb+' Mo · '+esc(o.date)).join('<br>')+'</div>';
      if(!info.encoder) h+='<div style="color:#ff6b6b">Encodeur absent : lance Ambisonie\\ambisonic\\build-cli.ps1 une fois.</div>';
      h+='</div>';
    }
    h+=notice(box)+credit;
    paint(box,h);
  }
  function render(){ renderTab(); renderConv(); renderJob(); if(window.toolApply) toolApply(); }
  function renderJob(){
    document.querySelectorAll('#ambiWin #ambiJob, #ambiConv #ambiJob').forEach(jobInto);
  }
  function jobInto(box){
    const j=info&&info.job;
    if(!j||!j.type){ box.innerHTML=''; return; }
    const what=j.type==='stems'?'Séparation en stems':'Encodage';
    if(j.running) box.innerHTML='<div class="am-r"><span>'+what+' : '+esc(j.label||'démarrage')+' · '+Math.round(j.progress*100)+' %</span><button class="chip" data-a="cancel" style="margin-left:auto">Annuler</button></div><div class="am-bar"><i style="width:'+(j.progress*100)+'%"></i></div>';
    else if(j.ok) box.innerHTML='<div style="color:#6fe28a">'+what+' terminé.</div>'+(/clipped/.test(j.log)?'<pre style="color:#ffb04a">Le son sature : baisse le gain.\n'+esc(j.log)+'</pre>':'');
    else box.innerHTML='<div style="color:#ff6b6b">'+what+' : échec.</div><pre>'+esc(j.log)+'</pre>';
  }

  async function launch(act,body){
    const r=await api(act,body).catch(e=>'KO '+e.message);
    if(!r.startsWith('OK')){ info.job={ type:act==='stems'?'stems':'encode', running:false, ok:false, log:r.replace(/^KO\s*/,'') }; renderJob(); return; }
    info.job={ type:act==='stems'?'stems':'encode', running:true, progress:0, label:'démarrage' }; renderJob(); poll();
  }
  function onClick(e){
    const el=e.target.closest('[data-a]'); if(!el) return; const a=el.dataset.a, row=el.closest('[data-i]');
    if(a==='conv'){ openConv(); return; }
    if(a==='closeconv'){ conv.remove(); conv=null; return; }
    if(a==='solo'){ solo=el.dataset.p; shown.fill(0); return; }
    if(a==='showguide'){ try{ localStorage.setItem(GKEY,el.checked?'1':'0'); }catch(x){} guideOn=el.checked; return; }
    if(a==='add'){ api('pick').then(r=>{ if(!r||/^KO/.test(r)) return; r.split('|').forEach(p=>{ if(S.tracks.some(t=>t.path===p)) return; info.sources=[].concat(info.sources||[],{ path:p, label:base(p), group:'ajoutés', mb:'?' }); S.tracks.push({ path:p, on:true, mode:'stereo', az:0, el:30, width:60, gain:1 }); }); render(); save(); }); return; }
    if(a==='stems'){ const t=S.tracks[+row.dataset.i]; if(confirm('Séparer « '+base(t.path)+' » en 4 stems ?\nC’est long (plusieurs dizaines de minutes sur un mix d’une heure) et les fichiers sont gros.')) launch('stems',JSON.stringify({ path:t.path })); return; }
    if(a==='encode'||a==='guide') launch('start',JSON.stringify(Object.assign({ guideOnly:a==='guide' },S)));
    if(a==='cancel') api('cancel');
    if(a==='open') fetch('/api/rec-open?mix='+qm+'&dir='+encodeURIComponent(info.dir||''),{ method:'POST', headers:{ 'X-Animadome':'1' } });
  }
  function onChange(e){
    const el=e.target, g=el.dataset.g, k=el.dataset.k, row=el.closest('[data-i]');
    if(g){ S[g]=(g==='format'||g==='mode')?el.value:g==='spread'?+el.value/180:+el.value; save(); if(g==='mode') render(); return; }
    if(k&&row){ const t=S.tracks[+row.dataset.i]; t[k]=k==='on'?el.checked:k==='mode'?el.value:+el.value; save(); if(k==='on'||k==='mode'){ if(!t.on&&solo===t.path) solo=''; render(); } }
  }
  /* ---------- onglet du panneau de droite ---------- */
  const side=document.querySelector('.side'), tabs=side&&side.querySelector('.tabs');
  let tab=null;
  function shut(){ if(!side.classList.contains('ambimode')) return; side.classList.remove('ambimode'); tab.classList.remove('on'); if(window.syncTabs) syncTabs(); }
  function open(){
    if(window.geoSetView && side.classList.contains('geomode')) geoSetView(false);
    if(window.eventSetView) eventSetView(false);
    side.classList.add('ambimode'); tab.classList.add('on'); const d=document.getElementById('tabDesc'); if(d) d.classList.remove('on');
    render(); refresh();
  }
  function wire(box){
    box.addEventListener('click',onClick); box.addEventListener('change',onChange); box.addEventListener('input',e=>{ if(e.target.type==='number') onChange(e); });
    box.addEventListener('keydown',e=>e.stopPropagation());
  }
  function openConv(){
    if(conv) return;
    conv=document.createElement('div'); conv.id='ambiConv'; conv.innerHTML='<div class="am-box"></div>'; document.body.appendChild(conv); wire(conv);
    render(); refresh();
  }
  if(tabs){
    tab=document.createElement('button'); tab.className='tab'; tab.id='tabAmbi'; tab.textContent='AMBISONIE'; tab.title='Spatialiser le son du mix dans le dôme (fichier ambisonique) et voir d’où il vient';
    tab.onclick=()=>{ tab.blur(); open(); }; tabs.appendChild(tab);
    win=document.createElement('div'); win.id='ambiWin'; side.appendChild(win);
    wire(win);
    for(const id of ['tabDesc','tabEvent']){ const t=document.getElementById(id); if(t) t.addEventListener('click',shut); }
    new MutationObserver(()=>{ if(side.classList.contains('eventmode')||side.classList.contains('geomode')) shut(); }).observe(side,{ attributes:true, attributeFilter:['class'] });
  }

  /* ---------- guide sur la vue 2D ---------- */
  const NAZ=48, NEL=10, BANDS=['255,90,42','75,224,122','74,163,255'];
  const showGuide=()=>{ try{ return localStorage.getItem(GKEY)==='1'; }catch(e){ return false; } };
  let guideOn=showGuide(), over=null, ox=null;
  const sprites=BANDS.map(c=>{ const s=document.createElement('canvas'); s.width=s.height=128; const g=s.getContext('2d'), gr=g.createRadialGradient(64,64,0,64,64,64); gr.addColorStop(0,'rgba('+c+',1)'); gr.addColorStop(.5,'rgba('+c+',.35)'); gr.addColorStop(1,'rgba('+c+',0)'); g.fillStyle=gr; g.fillRect(0,0,128,128); return s; });
  const shown=new Float32Array(NAZ*NEL*3), now=new Float32Array(NAZ*NEL*3);
  let peak=3e-5;

  /* chaque piste du guide est reliée à son réglage actuel : le guide suit les réglages avant même de réencoder */
  function trackList(){
    const sc=[].concat((info&&info.scene&&info.scene.tracks)||[]), norm=p=>String(p).replace(/\\/g,'/').toLowerCase();
    return guide.tracks.map((g,i)=>{
      const f=sc[i]?norm(sc[i].file):'', t=S.tracks.find(t=>f&&(f===norm(t.path)||f.endsWith('/'+norm(t.path))));
      return { v:g.v, t };
    });
  }
  function guideNote(){
    if(!guide) return 'Pas encore de guide : il est écrit avec « Encoder » ou « Guide seul ».';
    const have=trackList().filter(x=>x.t).map(x=>x.t), miss=S.tracks.filter(t=>t.on&&!have.includes(t)).length;
    return miss?miss+' piste(s) cochée(s) absente(s) du guide : relance « Guide seul ».':'Guide prêt ('+guide.tracks.length+' piste(s)) ; il suit les réglages en direct.';
  }
  function add(az,el,band,e){
    const a=((Math.round(az/(360/NAZ))%NAZ)+NAZ)%NAZ, r=Math.max(0,Math.min(NEL-1,Math.round(el/90*(NEL-1))));
    now[(r*NAZ+a)*3+band]+=e;
  }
  function accumulate(time){
    now.fill(0);
    const fr=Math.floor(time*guide.rate), P=25, w=new Float64Array(P);
    for(const x of trackList()){
      const t=x.t; if(!t||!t.on||(solo&&t.path!==solo)) continue; const o=fr*9; if(o<0||o+8>=x.v.length) continue;
      for(let b=0;b<3;b++){
        const lvl=x.v[o+b*3]; if(!lvl) continue;
        const d=x.v[o+b*3+1]/50, c=x.v[o+b*3+2]/100, T=Math.pow(10,(lvl*60/99-60)/10)*t.gain*t.gain;
        if(t.mode==='stereo' && S.mode!=='front'){   /* tout autour : gain = mid + sin(a) × side, 24 directions */
          const N=24, rings=+S.height>0?7:1; let sum=0; for(let i=0;i<N;i++){ const sa=Math.sin(2*Math.PI*i/N); w[i]=Math.max(0,(1-d)/2+(1+d)/2*sa*sa+2*c*sa); sum+=w[i]; }
          if(!sum) continue; for(let i=0;i<N;i++){ const az=360*i/N+(+S.front); for(let k=0;k<rings;k++) add(az, rings>1?S.height*k/(rings-1):0, b, T*w[i]/sum/rings); }
        } else if(t.mode==='stereo'){
          let sum=0; for(let i=0;i<P;i++){ const a=-Math.PI/2+Math.PI*i/(P-1), ca=Math.cos(a), sa=Math.sin(a); w[i]=Math.max(0,(1-d)/2*ca*ca+(1+d)/2*sa*sa+2*c*ca*sa); sum+=w[i]; }
          if(!sum) continue; const rings=+S.height>0?7:1;   /* comme l’encodeur : 25 azimuts × 7 hauteurs */
          for(let i=0;i<P;i++){ const az=(-90+180*i/(P-1))*S.spread+(+S.front); for(let k=0;k<rings;k++) add(az, rings>1?S.height*k/(rings-1):0, b, T*w[i]/sum/rings); }
        } else {
          let az=+t.az, el=+t.el;
          if(t.mode==='path'&&t.traj&&t.traj.length){ const p=t.traj; let i=0; while(i<p.length-1&&p[i+1][0]<=time) i++; const A=p[i], B=p[Math.min(i+1,p.length-1)], u=B[0]>A[0]?Math.max(0,Math.min(1,(time-A[0])/(B[0]-A[0]))):0; az=A[1]+(B[1]-A[1])*u; el=A[2]+(B[2]-A[2])*u; }
          add(az+(+S.front)+t.width/2, el, b, T*Math.max(0,1+2*c)/2); add(az+(+S.front)-t.width/2, el, b, T*Math.max(0,1-2*c)/2);
        }
      }
    }
  }
  /* direction -> point de la vue 2D, d'après la vraie géométrie (modèle de la vue 3D), vue depuis des oreilles à 1,4 m du sol
     (hauteur de la 1re rangée de LEDs : c'est l'horizon). Table élévation -> rayon à l'écran, tirée des sommets du dôme. */
  const EAR=1.4; let elMap=null;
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
  function pos(az,el){ const rad=elRadius(el); return [CENTER.x-Math.sin(az*D2R)*rad, CENTER.y-Math.cos(az*D2R)*rad]; }
  function draw(){
    requestAnimationFrame(draw);
    const b2=document.getElementById('b2d'), gv=document.getElementById('geoViewBtn');
    const vis=guideOn && guide && S && dome && dome.offsetParent && getComputedStyle(dome).visibility!=='hidden' && getComputedStyle(dome).display!=='none' && !(gv&&gv.classList.contains('on')) && (!b2||b2.classList.contains('on'));
    if(!vis){ if(over) over.style.display='none'; return; }
    if(!over){ over=document.createElement('canvas'); over.id='ambiCv'; over.width=874; over.height=836; wrap.appendChild(over); ox=over.getContext('2d'); }
    over.style.display='block'; over.style.left=dome.offsetLeft+'px'; over.style.top=dome.offsetTop+'px'; over.style.width=dome.offsetWidth+'px'; over.style.height=dome.offsetHeight+'px';
    accumulate(player.currentTime);
    ox.clearRect(0,0,over.width,over.height); ox.globalCompositeOperation='lighter';
    let mx=0; for(let i=0;i<now.length;i++) if(now[i]>mx) mx=now[i];
    peak=Math.max(mx,peak*0.995,3e-5);   /* échelle relative aux dernières secondes (plancher : le quasi-silence reste invisible) */
    let sx=0, sy=0, tot=0;
    for(let r=0;r<NEL;r++){ const el=r/(NEL-1)*90;
      for(let a=0;a<NAZ;a++){ const az=a*360/NAZ, [x,y]=pos(az,el);
        for(let b=0;b<3;b++){ const i=(r*NAZ+a)*3+b, e=now[i], v=e>0?Math.max(0,Math.min(1,1+10*Math.log10(e/peak)/24)):0;
          shown[i]=Math.max(v,shown[i]*0.84); if(e>0){ sx+=e*x; sy+=e*y; tot+=e; }
          if(shown[i]<0.04) continue; const sz=40+60*shown[i]; ox.globalAlpha=0.65*shown[i]*shown[i]; ox.drawImage(sprites[b],x-sz/2,y-sz/2,sz,sz);
        }
      }
    }
    ox.globalAlpha=1; ox.globalCompositeOperation='source-over';
    if(tot>1e-6){ ox.beginPath(); ox.arc(sx/tot,sy/tot,13,0,2*Math.PI); ox.strokeStyle='#fff'; ox.lineWidth=2.5; ox.stroke(); }
    ox.textAlign='center'; ox.font='700 18px sans-serif'; ox.fillStyle='#000c'; ox.fillRect(CENTER.x-48,8,96,26); ox.fillStyle='#fff'; ox.fillText('▲ NORD',CENTER.x,27);
    ox.font='600 13px sans-serif'; ox.fillStyle='#aab0c4'; ox.fillText('O',18,CENTER.y+4); ox.fillText('E',over.width-18,CENTER.y+4);
    ox.textAlign='left'; ox.fillText('horizon = 1re rangée de LEDs', 10, over.height-10);
  }
  requestAnimationFrame(draw);
  if(guideOn) refresh();
})();
