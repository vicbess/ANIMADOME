/* Tutoriels : un seul « ? », au bout des onglets. Il ouvre l'étape qui correspond à l'onglet ; toutes les étapes sont dans la colonne de gauche.
   Images : docs/img/guide-*.gif et guide.json, produits par tools/guide-gifs.py (les mêmes GIF que dans le README). Rien ne défile tout seul (demande de l'auteur, 30 déc. 2026) : « Suivant », « Précédent », les flèches ou un clic sur l'image ; une étape animée devient 4 images fixes. */
(function(){
  if(window.EMBED) return;
  const css=document.createElement('style');
  css.textContent='.helpQ{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;flex:none;align-self:center;margin-left:4px;padding:0;border-radius:50%;border:1px solid #6a6a80;background:#14141c;color:#dcdce6;font:700 12px/1 system-ui;cursor:pointer}.helpQ:hover{border-color:#ffe14a;color:#ffe14a}'
    +'#gifHelp{position:fixed;inset:0;z-index:100050;background:#000d;display:flex;align-items:center;justify-content:center;gap:16px;padding:14px;font:14px/1.35 system-ui;color:#dcdce6}'
    +'#gifHelp .chap{display:flex;flex-direction:column;gap:4px;flex:none;width:190px}#gifHelp .chap b{font-size:16px;margin:0 0 6px 10px}#gifHelp .chap button{display:flex;gap:9px;text-align:left;background:none;border:1px solid transparent;border-radius:8px;color:#b8b8c8;font:inherit;padding:8px 10px;cursor:pointer}#gifHelp .chap button:hover{background:#1c1c28}#gifHelp .chap button.on{background:#1c1c28;border-color:#ffe14a;color:#fff}#gifHelp .chap i{font-style:normal;color:#ffe14a;font-weight:700}'
    +'#gifHelp .vue{display:flex;flex-direction:column;align-items:center;gap:10px;min-width:0}#gifHelp canvas{display:block;width:auto;height:auto;max-width:min(1100px,calc(100vw - 240px));max-height:calc(100vh - 80px);border:1px solid #3a3a48;border-radius:10px;cursor:pointer}'
    +'#gifHelp .nav{display:flex;gap:10px;align-items:center}#gifHelp .nav .chip{font-size:13px;padding:6px 14px}#gifHelp .nav .chip:disabled{opacity:.35}'
    +'@media (max-width:820px){#gifHelp{flex-direction:column;justify-content:flex-start}#gifHelp .chap{flex-direction:row;flex-wrap:wrap;justify-content:center;width:100%}#gifHelp .chap b{display:none}#gifHelp .chap button{white-space:nowrap;padding:5px 9px;font-size:13px}#gifHelp canvas{max-width:calc(100vw - 28px);max-height:calc(100vh - 170px)}}';
  document.head.appendChild(css);
  const side=document.querySelector('.side'), tabs=side&&side.querySelector('.tabs'); if(!tabs) return;
  const mode=c=>side.classList.contains(c), here=()=>document.body.classList.contains('gphOn')?'graph':mode('ytmode')?'son':mode('ambimode')?'ambi':document.body.classList.contains('cmpOn')?'recul':mode('logmode')||mode('eventmode')?'events':'phases';
  async function show(id){ if(document.getElementById('gifHelp')) return; const m=document.createElement('div'); m.id='gifHelp'; document.body.appendChild(m);
    let L=[], c=0, i=0, dec=null, tour=0;
    const end=()=>{ tour++; removeEventListener('keydown',key,true); m.remove(); };
    const key=e=>{ e.stopImmediatePropagation(); if(e.key==='F5') return; e.preventDefault(); if(e.key==='Escape') end(); else if(e.key==='ArrowRight'||e.key===' ') go(1); else if(e.key==='ArrowLeft') go(-1); };
    addEventListener('keydown',key,true); m.onclick=e=>{ if(e.target===m) end(); };
    try{ L=(await fetch('docs/img/guide.json?'+Date.now(),{cache:'no-store'}).then(r=>r.json())).etapes; if(!window.ImageDecoder) throw 0; }catch(e){ m.textContent='Tutoriels introuvables.'; return; }
    if(!m.isConnected) return;
    m.innerHTML='<div class="chap"><b>Tutoriels</b>'+L.map((x,k)=>'<button data-c="'+k+'"><i>'+(k+1)+'</i><span></span></button>').join('')+'</div><div class="vue"><canvas></canvas><div class="nav"><button class="chip" data-s="-1">◀ Précédent</button><span></span><button class="chip" data-s="1">Suivant ▶</button><button class="chip" data-s="0">Fermer</button></div></div>';
    m.querySelectorAll('.chap span').forEach((s,k)=>{ s.textContent=L[k].titre; });
    const cv=m.querySelector('canvas'), nav=m.querySelector('.nav'), paint=async f=>{ const im=(await dec.decode({ frameIndex:f })).image; if(cv.width!==im.displayWidth||cv.height!==im.displayHeight){ cv.width=im.displayWidth; cv.height=im.displayHeight; } cv.getContext('2d').drawImage(im,0,0); im.close(); };
    /* images à montrer ; l'enregistrement du GIF fusionne les images identiques de suite : l'écart avec guide.json est retiré à l'étape animée */
    const vues=(x,total)=>{ const N=x.images.slice(), g=N.indexOf(Math.max(...N)); N[g]=Math.max(1,N[g]+total-N.reduce((s,n)=>s+n,0)); let a=0; x.vues=N.flatMap(n=>{ const d=a; a+=n; return n<5?Array.from({length:n},(_,k)=>d+k):[0,1,2,3].map(k=>d+Math.floor((k+.5)*n/4)); }); };
    async function draw(){ const n=L[c].vues; ++tour;
      nav.children[1].textContent=(i+1)+' / '+n.length; nav.children[0].disabled=!c&&!i; nav.children[2].disabled=c===L.length-1&&i===n.length-1; nav.children[2].textContent=i===n.length-1&&c<L.length-1?'Étape suivante ▶':'Suivant ▶';
      m.querySelectorAll('.chap button').forEach((b,k)=>b.classList.toggle('on',k===c));
      await paint(n[i]); }
    async function open(k,j){ c=k; const my=++tour; const r=await fetch('docs/img/'+L[k].fichier+'?'+L[k].version); if(!r.ok){ nav.children[1].textContent='image introuvable'; return; }
      const d=new ImageDecoder({ data:await r.arrayBuffer(), type:'image/gif' }); await d.tracks.ready; await d.completed; if(my!==tour||!m.isConnected) return; dec=d; vues(L[k],d.tracks.selectedTrack.frameCount); i=j<0?L[k].vues.length-1:j; await draw(); }
    const go=s=>{ if(!dec) return; const j=i+s; if(j>=0&&j<L[c].vues.length){ i=j; draw(); } else if(L[c+s]) open(c+s,s<0?-1:0); };
    m.addEventListener('click',e=>{ const b=e.target.closest('button'); if(e.target===cv){ go(1); return; } if(!b) return; b.blur(); if(b.dataset.c!==undefined) open(+b.dataset.c,0); else if(b.dataset.s==='0') end(); else go(+b.dataset.s); });
    open(Math.max(0,L.findIndex(x=>x.id===id)),0); }
  const b=document.createElement('button'); b.type='button'; b.className='helpQ'; b.textContent='?'; b.title='Tutoriels : créer un spectacle étape par étape'; b.onclick=e=>{ e.stopPropagation(); b.blur(); show(here()); }; tabs.appendChild(b);
})();
