/* IA « sur demande » dans le prompteur : bouton « Connecter l'IA », puis tout se passe ici (prompt, progression, réponse).
   Le serveur local lance Claude Code sans fenêtre (/api/ai) ; il peut lire et modifier les fichiers du projet, sans lancer de commande. */
(function(){
  if(window.REC_ID) return;
  const box=document.querySelector('.promptbox'), input=document.getElementById('promptIn'); if(!box||!input) return;
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const call=act=>fetch('/api/ai?do='+act,{ method:'POST', headers:{ 'X-Animadome':'1' } }).then(r=>r.text());
  const css=document.createElement('style');
  css.textContent='#aiBar{display:flex;gap:8px;align-items:center;justify-content:center;margin:0 28px 6px;font-size:12px} #aiBar .chip{font-size:12px;padding:3px 10px} #aiState:not(:empty){color:#4ade80;font-weight:600} #aiState{flex:0 1 auto;min-width:0} #aiState:empty{display:none}'
    +'#aiLog{display:none;max-height:22vh;overflow:auto;font-size:12px;line-height:1.45;background:#0b0b10;border:1px solid var(--line);border-radius:6px;padding:7px 9px;margin-bottom:6px;white-space:pre-wrap;word-break:break-word} #aiLog .me{color:#ffb86b} #aiLog .st{opacity:.6} #aiLog .er{color:#ff8a80} #aiBar.flash{outline:2px solid #ffd84d;outline-offset:3px;border-radius:6px}';
  document.head.appendChild(css);
  const bar=document.createElement('div'); bar.id='aiBar';
  bar.innerHTML='<button class="chip" id="aiConnect" title="Lance Claude Code en arrière-plan pour traiter tes prompts (dépense des tokens à chaque prompt)">Accéder au prompteur (connecter IA)<span class="aiWarn" title="Nécessite IA branchée à Animadôme"></span></button><button class="chip" id="aiStop" hidden title="Interrompre le prompt en cours">Arrêter</button><span id="aiState"></span>';
  const log=document.createElement('div'); log.id='aiLog';
  box.insertBefore(log,input); box.insertBefore(bar,log);
  const $=id=>document.getElementById(id);
  let st={ connected:false }, timer=0, wasBusy=false, error='';
  const TOOL={ Read:'lit', Edit:'modifie', Write:'écrit', Glob:'cherche', Grep:'cherche' };
  function entries(lines){
    const out=[]; let result='';
    for(const l of lines){
      if(l.startsWith('RESULT')){ result=l.slice(6); continue; }
      try{ for(const c of JSON.parse(l).message.content){ if(c.type==='text'&&c.text.trim()) out.push({ k:'tx', t:c.text.trim() }); else if(c.type==='tool_use'){ const i=c.input||{}; out.push({ k:'st', t:'· '+(TOOL[c.name]||c.name)+' '+String(i.file_path||i.pattern||'').split(/[\\/]/).pop() }); } } }catch(e){}
    }
    if(result){ for(let i=out.length-1;i>=0;i--) if(out[i].k==='tx'){ out.splice(i,1); break; } out.push({ k:'tx', t:result }); }
    return { out, done:!!result };
  }
  function show(){
    const on=st.connected;
    { const h=on?'Déconnecter l’IA':'Accéder au prompteur (connecter IA)<span class="aiWarn" title="Nécessite IA branchée à Animadôme"></span>', b=$('aiConnect'); if(b._h!==h){ b._h=h; b.innerHTML=h; } }
    $('aiConnect').hidden=!on&&st.external;
    $('aiStop').hidden=!st.busy;
    $('aiState').textContent=on?(st.busy?'Claude travaille…':'IA connectée'):(st.external?'IA connectée (session externe)':'');
    const e=entries(st.lines||[]), err=error||st.error;
    let h=st.prompt?'<div class="me">› '+esc(st.prompt)+'</div>':'';
    h+=e.out.map(x=>'<div class="'+x.k+'">'+esc(x.t)+'</div>').join('');
    if(err) h+='<div class="er">'+esc(err)+'</div>';
    if(e.done) h+='<div><button class="chip" id="aiReload">Recharger la page pour voir le résultat</button></div>';
    if(log._h!==h){ log._h=h; log.innerHTML=h; log.scrollTop=log.scrollHeight; const r=$('aiReload'); if(r) r.onclick=()=>location.reload(); }
    log.style.display=h?'block':'none';
  }
  async function poll(){
    clearTimeout(timer);
    let t=''; try{ t=await call('status'); st=JSON.parse(t); }catch(e){ st={ connected:false }; }
    show(); if(window.aiPoll) aiPoll();
    if(st.connected) timer=setTimeout(poll,st.busy?1000:2500);
  }
  $('aiConnect').onclick=async()=>{
    error=''; $('aiConnect').blur();
    if(!st.connected) $('aiState').textContent='Connexion…';
    const r=await call(st.connected?'disconnect':'connect').catch(e=>'KO '+e.message);
    if(r!=='OK') error=r==='KO LOGIN'?'Animadôme ne peut pas utiliser la connexion de Claude Desktop (elle reste interne à l’application). Deux solutions : (1) dans PowerShell, lance une fois : claude auth login   puis reclique « Accéder au prompteur » ; (2) dans une session Claude Desktop ouverte sur ce dossier, demande « lance le veilleur de prompts » (la connexion passe alors par cette session, sans login).':(/^KO/.test(r)?r.slice(3):'Le serveur local est une ancienne version : ferme sa fenêtre et relance RUN_ANIMADOME.');
    await poll();
  };
  $('aiStop').onclick=()=>call('stop').then(poll);
  /* clic sur le prompteur grisé : on montre le bouton au lieu de la fenêtre d'explications */
  window.aiDialog=()=>{ bar.scrollIntoView({ block:'nearest' }); bar.classList.add('flash'); setTimeout(()=>bar.classList.remove('flash'),2200); if(!st.connected&&!st.external) $('aiState').textContent='Clique ici pour connecter l’IA.'; };
  bar.addEventListener('keydown',e=>e.stopPropagation());
  poll();
})();
