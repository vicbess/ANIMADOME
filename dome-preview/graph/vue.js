/* ANIMADÔME, animations nodales : L'ONGLET GRAPH (module 5 sur 5 : forme, briques, moteur, page, vue).
   L'atelier où l'on fabrique une animation à la souris, sans IA et sans code. C'est un onglet de travail du panneau de droite (à côté de DESCRIPTIF, JOURNAL, EVENT BANK) :
     à gauche  les briques, rangées par famille (cliquer ou glisser pour en poser une) ;
     au centre le graphe : des nœuds qu'on relie en tirant un fil d'une sortie (à droite d'un nœud) vers une entrée (à gauche) ;
     à droite  les réglages de ce qui est sélectionné (ou de l'animation entière).
   Le visualiseur, c'est le dôme de la page, qui reste à sa place : en 2D, en 3D ou en Cinematic, il montre l'animation en cours (seule ou sur le mix) ou la sortie du nœud sélectionné ;
   les briques « À la main » se dessinent directement dessus, en vue 2D.
   Un combo est un nœud qui contient d'autres nœuds : double-clic pour y entrer, fil d'Ariane pour en sortir.
   Tout changement est enregistré aussitôt dans mixes/<mix>/graphs.json ; l'animation en cours d'écriture joue déjà dans le mix.
   Ce fichier ne contient que de l'interface : le calcul est dans moteur.js, le lien avec Animadôme dans page.js. */
(function(G){
'use strict';
const side=document.querySelector('.side'), tabs=side&&side.querySelector('.tabs'); if(!G||!side||!tabs||window.CTRL_ID||window.REC_ID) return;
const has=(o,k)=>!!o&&Object.prototype.hasOwnProperty.call(o,k), clone=o=>JSON.parse(JSON.stringify(o));
const $=(t,c,txt)=>{ const e=document.createElement(t); if(c) e.className=c; if(txt!==undefined) e.textContent=txt; return e; };
const esc=s=>String(s).replace(/[&<>"]/g,c=>({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]));
const B=()=>G.etat.briques;

/* ---------- état de la vue ---------- */
let on=false, cur=null, def=null, path=[], sel=new Set(), selL=null, hist=[], hi=-1, vue={ x:40, y:30, z:1 }, prog=null, soucis={ errs:[], warns:[], det:[] }, voirNoeud=false, mode='seule', actif=false, tDeb=performance.now(), raf=0, bankSale=false;

/* ---------- habillage ---------- */
const css=$('style'); css.textContent=`
#gph{display:none;position:relative;flex:1 1 auto;min-height:0;margin:-2px -12px -8px;background:#0b0b10;color:#dcdce6;font:12px system-ui,sans-serif;line-height:1.3;flex-direction:column;border-top:1px solid #26263a;border-radius:0 0 8px 8px;overflow:hidden;user-select:none}
.side.gphmode > #gph{display:flex} .side.gphmode > :not(.tabs):not(#gph){display:none !important} .side.gphmode .tabs .tab.on:not(#tabGph){color:var(--mut);border-bottom-color:transparent}
#gphVis{display:none} body.gphOn #gphVis{display:flex;flex-wrap:wrap} #gphVisT{font:11px system-ui,sans-serif;color:#c9c9d6;background:#000b;border-radius:6px;padding:1px 7px;line-height:1.5;margin-left:4px} #gphVisT:empty{display:none}
#gphPad{position:absolute;z-index:1;background:none;border-radius:8px;cursor:crosshair;touch-action:none}
#gph .gTop{display:flex;align-items:center;gap:7px;padding:7px 10px;border-bottom:1px solid #26263a;background:#101018;flex-wrap:wrap}
#gph .gTop select,#gph input[type=text],#gph input[type=number],#gph textarea,#gph .gN select{background:#0f0f16;color:#eee;border:1px solid #3a3a48;border-radius:5px;padding:2px 5px;font:inherit}
#gph .gTop select{max-width:210px;font-weight:600;padding:3px 6px} #gph .gTop .chip{padding:2px 9px} #gph .gSp{flex:1}
#gph .gEtat{font-size:11.5px;padding:2px 9px;border-radius:999px;border:1px solid #2f5f3f;color:#7fd69a;cursor:default;white-space:nowrap} #gph .gEtat.ko{border-color:#a05a1a;color:#ffb347;cursor:pointer} #gph .gEtat.att{border-color:#3a3a48;color:#9a9ab0} #gph .gEtat.avis{border-color:#8a7a2a;color:#e6d27a;cursor:help}
#gph .gBody{flex:1;display:flex;min-height:0;position:relative}
#gph .gPal{width:158px;flex:none;border-right:1px solid #26263a;overflow-y:auto;padding:6px 6px 20px;background:#0e0e15}
#gph .gPal input{width:100%;box-sizing:border-box;margin-bottom:6px} #gph .gPalT{font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;color:#8a8aa2;margin:9px 2px 3px;display:flex;align-items:center;gap:6px} #gph .gPalT i{width:9px;height:9px;border-radius:3px;display:inline-block}
#gph .gPi{padding:3px 7px;border-radius:6px;cursor:grab;display:flex;justify-content:space-between;gap:6px;border:1px solid transparent} #gph .gPi:hover{background:#1c1c2a;border-color:#34344a} #gph .gPi b{font-weight:500} #gph .gPi u{text-decoration:none;opacity:.5;cursor:pointer} #gph .gPi u:hover{opacity:1;color:#ff6a5a}
#gph .gMid{flex:1;position:relative;min-width:0;overflow:hidden;background:#0b0b10 radial-gradient(#1b1b28 1px,transparent 1px) 0 0/22px 22px;cursor:default}
#gph .gFil{position:absolute;left:8px;top:6px;z-index:5;display:flex;gap:4px;align-items:center;background:#101018e6;border:1px solid #26263a;border-radius:7px;padding:3px 8px} #gph .gFil span{cursor:pointer;color:#9fb6ff} #gph .gFil span:last-child{color:#fff;font-weight:600;cursor:default} #gph .gFil em{font-style:normal;opacity:.4}
#gph .gOut{position:absolute;right:8px;top:6px;z-index:5;display:flex;gap:5px} #gph .gOut .chip{padding:2px 8px;background:#101018e6}
#gph .gLect{position:absolute;left:0;right:0;top:36px;z-index:5;text-align:center;pointer-events:none} #gph .gLect span{pointer-events:auto;display:inline-block;background:#2a1f08;border:1px solid #a05a1a;color:#ffcf8a;border-radius:7px;padding:3px 10px}
#gph .gVide{position:absolute;left:0;right:0;bottom:36px;text-align:center;color:#8a8aa2;pointer-events:none;line-height:1.5}
#gph .gW{position:absolute;left:0;top:0;transform-origin:0 0} #gph .gW svg{position:absolute;left:0;top:0;overflow:visible;pointer-events:none}
#gph .gW path{fill:none;stroke:var(--c,#8f8fa8);stroke-width:2;pointer-events:stroke;cursor:pointer} #gph .gW path.sel{stroke:#fff;stroke-width:3} #gph .gW path.tmp{stroke-dasharray:5 4;pointer-events:none} #gph .gW path:hover{stroke:#fff}
#gph .gN{position:absolute;width:190px;background:#161621;border:1px solid #34344a;border-radius:8px;box-shadow:0 3px 12px #0008;cursor:default}
#gph .gN.sel{border-color:#fff;box-shadow:0 0 0 1px #fff,0 3px 12px #0008} #gph .gN.err{border-color:#ff5a4a;box-shadow:0 0 0 1px #ff5a4a}
#gph .gNh{padding:3px 8px;border-radius:7px 7px 0 0;font-weight:600;color:#fff;display:flex;justify-content:space-between;gap:8px;align-items:center;cursor:grab;white-space:nowrap} #gph .gNh u{text-decoration:none;font-weight:400;font-size:11px;opacity:.85;cursor:pointer;border:1px solid #fff6;border-radius:5px;padding:0 5px} #gph .gNh u:hover{background:#fff3}
#gph .gNb{padding:4px 0 5px}
#gph .gR{position:relative;display:flex;align-items:center;gap:5px;padding:1.5px 10px;min-height:19px;white-space:nowrap} #gph .gR.o{justify-content:flex-end} #gph .gR.p{padding:2px 8px} #gph .gR.p label{opacity:.65;font-size:11px} #gph .gR.p select,#gph .gR.p input[type=text]{flex:1;min-width:0;max-width:150px} #gph .gR.i span,#gph .gR.o span{overflow:hidden;text-overflow:ellipsis}
#gph .gR.i span{flex:1;opacity:.9} #gph .gR.i.cible,#gph .gR.o.cible{background:#ffffff18}
#gph .gS{position:absolute;top:50%;width:11px;height:11px;margin-top:-5.5px;border-radius:50%;background:var(--c,#8f8fa8);border:2px solid #161621;box-sizing:border-box;cursor:crosshair} #gph .gS.c{border-radius:3px} #gph .gS.in{left:-6px} #gph .gS.out{right:-6px} #gph .gS:hover{background:#fff} #gph .gS::after{content:'';position:absolute;inset:-7px}
#gph .gR input[type=number]{width:54px;padding:1px 3px} #gph .gR input[type=color]{width:26px;height:17px;padding:0;border:1px solid #3a3a48;border-radius:4px;background:none}
#gph .gEx{opacity:.3;cursor:pointer;color:#ffcf5a;padding:0 2px;font-style:normal} #gph .gR:hover .gEx{opacity:.8} #gph .gEx:hover{opacity:1}
#gph .gTag{background:#3a2f10;border:1px solid #a8862a;color:#ffd978;border-radius:999px;padding:0 6px;font-size:11px;display:inline-flex;gap:4px;align-items:center;max-width:120px;overflow:hidden;text-overflow:ellipsis} #gph .gTag u{text-decoration:none;cursor:pointer;opacity:.7} #gph .gTag u:hover{opacity:1}
#gph .gLie{opacity:.45;font-size:11px;font-style:italic}
#gph .gCote{width:262px;flex:none;border-left:1px solid #26263a;display:flex;flex-direction:column;background:#0e0e15;min-height:0}
#gph .gIns{flex:1;overflow-y:auto;padding:8px 10px 24px;user-select:text} #gph .gIns h4{margin:0 0 6px;font-size:13px} #gph .gIns h5{margin:13px 0 4px;font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;color:#8a8aa2;font-weight:600}
#gph .gIns p{margin:0 0 8px;opacity:.75;line-height:1.4} #gph .gIns label{display:block;margin:7px 0 2px;color:#b9b9c8} #gph .gIns textarea,#gph .gIns input[type=text]{width:100%;box-sizing:border-box} #gph .gIns textarea{resize:vertical;min-height:38px}
#gph .gIns .gL2{display:flex;gap:8px} #gph .gIns .gL2>div{flex:1} #gph .gIns .gL2 input{width:100%;box-sizing:border-box}
#gph .gCh{display:flex;flex-wrap:wrap;gap:4px} #gph .gCh .chip{padding:1px 8px;font-size:11px} #gph .gCh .chip.on{background:#ffcf5a;color:#111;border-color:#ffcf5a}
#gph .gPar{border:1px solid #2c2c3e;border-radius:7px;padding:5px 7px;margin-bottom:6px;background:#12121b} #gph .gPar .gP1{display:flex;gap:5px;align-items:center} #gph .gPar .gP1 input{flex:1;min-width:0} #gph .gPar .gP2{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin-top:4px} #gph .gPar .gP2 label{margin:0;font-size:10px;opacity:.7} #gph .gPar .gP2 input{width:100%;box-sizing:border-box;padding:1px 3px} #gph .gPar.orph{border-color:#6a4a1a}
#gph .gBt{display:flex;flex-wrap:wrap;gap:5px;margin-top:8px} #gph .gBt .chip{padding:2px 9px} #gph .chip.gDanger:hover{border-color:#ff5a4a;color:#ff8a7a}
#gph .gPad{margin:2px 0 8px;border:1px solid #2c2c3e;border-radius:9px;background:#07070b;padding:7px 8px;user-select:none}
#gph .gPad .gPadT{display:flex;gap:5px;align-items:center;flex-wrap:wrap} #gph .gPad .chip{padding:1px 8px;font-size:11px} #gph .gPad small{display:block;margin-top:6px;opacity:.8;line-height:1.4} #gph .gPad .gPadT:empty+small{margin-top:0}
#gphDlg .gD.large{width:600px} #gphDlg .gChoix{max-height:46vh;overflow-y:auto;padding-right:4px;margin-top:6px} #gphDlg .gCh{display:flex;gap:5px} #gphDlg .gCh .chip{padding:2px 10px} #gphDlg .gCh .chip.on{background:#ffcf5a;color:#111;border-color:#ffcf5a} #gphDlg h6{margin:11px 0 4px;font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;color:#8a8aa2;font-weight:600} #gphDlg .gMod div em{font-style:normal;font-size:10px;color:#7fd69a;float:right;margin-left:6px} #gphDlg .gMod div em.p{color:#e6d27a}
#gph .gAvis{color:#e6d27a;margin:3px 0 8px;line-height:1.35} #gph .gErr{color:#ffb347;margin:3px 0;line-height:1.35;cursor:pointer} #gph .gErr:hover{text-decoration:underline}
#gph .gAcc{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;text-align:center;color:#a9a9bb;line-height:1.5;z-index:8;background:#0b0b10} #gph .gAcc[hidden]{display:none} #gph .gAcc b{color:#fff;font-size:15px} #gph .gAcc .chip{padding:5px 14px;font-size:13px}
#gphDlg{position:fixed;inset:0;z-index:100050;background:#000a;display:flex;align-items:center;justify-content:center;font:13px system-ui,sans-serif;color:#dcdce6} #gphDlg .gD{background:#14141c;border:1px solid #3a3a48;border-radius:11px;padding:16px 18px;width:400px;max-height:84vh;overflow:auto;box-shadow:0 12px 40px #000c}
#gphDlg h3{margin:0 0 10px;font-size:15px} #gphDlg label{display:block;margin:9px 0 3px;color:#b9b9c8} #gphDlg input[type=text]{width:100%;box-sizing:border-box;background:#0f0f16;color:#eee;border:1px solid #3a3a48;border-radius:6px;padding:5px 7px;font:inherit} #gphDlg .gDm{color:#ffb347;min-height:17px;margin-top:5px;font-size:12px} #gphDlg .gDb{display:flex;justify-content:flex-end;gap:8px;margin-top:12px} #gphDlg .gDb .chip{padding:4px 13px}
#gphDlg .gMod{display:grid;grid-template-columns:1fr 1fr;gap:6px} #gphDlg .gMod div{border:1px solid #34344a;border-radius:8px;padding:6px 8px;cursor:pointer} #gphDlg .gMod div:hover{border-color:#8a8aa2} #gphDlg .gMod div.on{border-color:#ffcf5a;background:#2a2410} #gphDlg .gMod b{display:block} #gphDlg .gMod small{opacity:.65;line-height:1.3;display:block}
#gph .gW path.mal{stroke-dasharray:2 5} #gph .gW path.ins{stroke:#fff;stroke-width:4.5} #gph .gW path.coupe{stroke:#ff5a4a;stroke-dasharray:4 4} #gph .gW path.cis{stroke:#ff5a4a;stroke-width:1.5;stroke-dasharray:3 3;pointer-events:none}
#gph.gTire .gN.non{opacity:.3} #gph.gTire .gR.non{opacity:.28} #gph.gTire .gN.non .gR.non{opacity:1} #gph.gTire .gR.oui .gS{box-shadow:0 0 0 3px #ffffff40}
#gph.gCis .gMid,#gph.gCis .gMid *{cursor:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='26' height='26'><text x='1' y='20' font-size='20' fill='white' stroke='black' stroke-width='.6'>✂</text></svg>") 4 14,crosshair !important}
#gph .gOut .chip.on{background:#ffcf5a;color:#111;border-color:#ffcf5a}
#gph .gLeg{position:absolute;left:8px;bottom:6px;max-width:calc(100% - 16px);box-sizing:border-box;flex-wrap:wrap;z-index:5;display:flex;gap:1px 9px;align-items:center;background:#101018e6;border:1px solid #26263a;border-radius:7px;padding:2px 8px;font-size:10.5px;color:#b9b9c8;cursor:help;white-space:nowrap} #gph .gLeg i,#gph .gTy,#gph .gMenuT i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:4px}
#gph .gNh i.gOe{font-style:normal;font-size:11px;opacity:.4;cursor:pointer;margin-left:auto;padding-left:4px} #gph .gNh i.gOe:hover{opacity:1} #gph .gNh i.gOe.on{opacity:1;color:#ffe08a}
#gph .gV{margin:3px 8px 2px;border:1px solid #2c2c3e;border-radius:6px;background:#07070b;overflow:hidden} #gph .gV canvas{display:block} #gph .gV.gVi{margin:2px 0 9px}
#gph .gVc{font-size:10.5px;padding:1px 6px 2px;color:#b9b9c8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;border-top:1px solid #1d1d2a;cursor:pointer} #gph .gVc:hover{color:#fff}
#gph .gMenu{position:absolute;z-index:9;width:204px;background:#14141c;border:1px solid #4a4a60;border-radius:8px;box-shadow:0 8px 24px #000c;padding:6px} #gph .gMenu input{width:100%;box-sizing:border-box;margin:5px 0} #gph .gMenuL{max-height:210px;overflow-y:auto} #gph .gMenuT{font-size:11px;color:#b9b9c8;line-height:1.3}
#gph .gBulle{position:absolute;left:50%;transform:translateX(-50%);bottom:36px;z-index:9;background:#1c1c2a;border:1px solid #4a4a60;border-radius:7px;padding:3px 10px;color:#fff;pointer-events:none;white-space:nowrap}
`; document.head.appendChild(css);

/* ---------- squelette ---------- */
const root=$('div'); root.id='gph';
root.innerHTML=`<div class="gTop"><select id="gSel" title="L'animation nodale affichée"></select><button class="chip" id="gNew" title="Créer une animation nodale : vide, ou à partir d'un modèle">+ Nouvelle</button><button class="chip" id="gDup" title="Copier cette animation sous un autre nom">Dupliquer</button><button class="chip" id="gRen" title="Changer le nom de cette animation">Renommer</button><button class="chip gDanger" id="gDel" title="Supprimer cette animation du mix">Supprimer</button>
<span class="gSp"></span><span class="gEtat" id="gEtat"></span><button class="chip" id="gUndo" title="Annuler (Ctrl+Z)">↶</button><button class="chip" id="gRedo" title="Rétablir (Ctrl+Y)">↷</button><button class="chip" id="gPose" title="Poser cette animation sur la timeline, à l'instant de lecture.&#10;&#10;Et ensuite : l'animation est aussi rangée dans EVENT BANK, d'où on la glisse sur la timeline. Une fois posée, un clic sur elle (dans la timeline ou dans le journal) ouvre ses paramètres à la place des onglets, pour les régler et les animer.">+ Poser sur la timeline</button><button class="chip" id="gIA" title="Demander à l'IA de créer ou de modifier cette animation : elle écrit le même graphe, que tu peux reprendre à la main">Demander à l'IA <span class="aiWarn" title="Nécessite IA branchée à Animadôme" style="margin-left:2px"></span></button>
<button class="chip" id="gAide" title="Poser une brique : clic ou glisser depuis la liste de gauche.&#10;Relier : tirer un fil d'une sortie (pastille à droite d'un nœud) vers une entrée (pastille à gauche). Tirer un fil déjà branché le débranche.&#10;Déplacer la vue : glisser le fond. Zoom : molette. Sélection multiple : Maj+clic, ou Maj+glisser un cadre.&#10;Supprimer : touche Suppr. Dupliquer : Ctrl+D. Annuler : Ctrl+Z.&#10;Combo : sélectionner des nœuds puis Ctrl+G ; double-clic sur un combo pour y entrer.&#10;Exposer un réglage (◇ à droite d'une entrée) : il devient un paramètre de l'animation, animable sur la timeline.&#10;Le dôme, à gauche, montre l'animation en direct, en 2D, en 3D ou en Cinematic : « Seule » ou « Sur le mix », et « Nœud sélectionné » pour voir ce que sort une brique.&#10;Briques « À la main » (Direction, Point, Sélection, Trajet) : sélectionner le nœud, puis dessiner directement sur le dôme, en vue 2D.&#10;Les raccourcis du graphe agissent après un clic dans le graphe ; après un clic ailleurs (timeline, dôme), ce sont ceux de la page.&#10;&#10;Types : chaque prise a la couleur de son type (légende en bas à gauche) ; un fil ne relie que deux prises du même type, « Nombre » (gris) va avec tous les nombres. Pendant qu'on tire un fil, ce qui ne peut pas le recevoir est grisé ; lâché dans le vide, il propose les briques compatibles.&#10;Ciseaux : maintenir Y et glisser en travers des fils pour les couper.&#10;Secouer un nœud : il se détache, et ses voisins restent reliés entre eux.&#10;Glisser un nœud libre (ou une brique de la liste) sur un fil : il s'y insère, par les prises du bon type.&#10;Visualiseurs : ◉ sur le titre d'un nœud épingle le sien, « ◉ Visualiseurs » les ouvre tous.">?</button></div>
<div class="gBody"><div class="gPal" id="gPal"></div>
<div class="gMid" id="gMid"><div class="gFil" id="gFil"></div><div class="gOut"><button class="chip" id="gGrp" title="Combo : réunir les nœuds sélectionnés en un seul nœud, dans lequel on peut entrer (Ctrl+G)">Grouper en combo</button><button class="chip" id="gRange" title="Ranger : remettre les nœuds en colonnes propres, de gauche (les sources) à droite (la Sortie)">Ranger</button><button class="chip" id="gViz" title="Visualiseurs : chaque nœud montre dans le graphe ce qu'il sort, en direct (le dôme en petit pour une valeur par LED, une courbe dans le temps pour un son, des coups, un temps…).&#10;Éteint : seuls les nœuds épinglés (◉ sur leur titre) en ont un ; le nœud sélectionné a toujours le sien dans le panneau de droite.">◉ Visualiseurs</button><button class="chip" id="gCadre" title="Recadrer la vue sur tous les nœuds">Tout voir</button></div><div class="gLeg" id="gLeg"></div><div class="gLect" id="gLect"></div><div class="gW" id="gW"><svg id="gSvg"></svg></div><div class="gVide" id="gVide"></div></div>
<div class="gCote"><div class="gIns" id="gIns"></div></div><div class="gAcc" id="gAcc" hidden></div></div>`;
side.appendChild(root);
const q=id=>root.querySelector('#'+id), mid=q('gMid'), world=q('gW'), svg=q('gSvg');
/* les commandes du visualiseur, sur le dôme, avec celles des vues (2D, 3D…) */
const vis=$('div','vsel'); vis.id='gphVis'; vis.innerHTML='<span class="vlab">Graph</span><button class="chip on" data-m="seule" title="Le dôme montre l\'animation seule, en boucle, sur fond noir">Seule</button><button class="chip" data-m="mix" title="Le dôme montre le mix à l\'instant de lecture, avec l\'animation ajoutée par-dessus (si elle est déjà posée à cet instant, c\'est elle qu\'on voit)">Sur le mix</button><button class="chip" id="gphTap" title="Le dôme montre ce que sort le nœud sélectionné (en gris pour un nombre) : pour comprendre ce que fait chaque brique">Nœud sélectionné</button><span id="gphVisT"></span>';
{ const ov=document.getElementById('ovL'); if(ov) ov.appendChild(vis); }
vis.addEventListener('click',e=>{ const b=e.target.closest('.chip'); if(!b) return; b.blur(); if(b.id==='gphTap'){ voirNoeud=!voirNoeud; b.classList.toggle('on',voirNoeud); compile(); } else { mode=b.dataset.m; vis.querySelectorAll('[data-m]').forEach(x=>x.classList.toggle('on',x===b)); } });

/* l'onglet, à côté de DESCRIPTIF / JOURNAL / EVENT BANK : le graphe est un atelier, le dôme reste le visualiseur */
const btn=$('button','tab','GRAPH'); btn.id='tabGph'; btn.title='Fabriquer une animation en reliant des briques (nœuds), à la main. Le dôme, à gauche, la montre en direct : en 2D, en 3D ou en Cinematic.';
{ const te=document.getElementById('tabEvent'); if(te&&te.parentElement===tabs) te.after(btn); else tabs.appendChild(btn); }
btn.addEventListener('click',()=>{ btn.blur(); if(!on) ouvre(); });
tabs.addEventListener('click',e=>{ const t=e.target.closest&&e.target.closest('.tab'); if(on&&t&&t!==btn) ferme(); },true);   /* choisir un autre onglet referme l'atelier */
new MutationObserver(()=>{ if(on&&['eventmode','geomode','ambimode','ytmode','logmode'].some(c=>side.classList.contains(c))) ferme(); }).observe(side,{ attributes:true, attributeFilter:['class'] });
addEventListener('pointerdown',e=>{ actif=!!(e.target.closest&&e.target.closest('#gph,#gphDlg,#gphPad,#gphVis')); },true);   /* les raccourcis du graphe ne valent qu'après un clic dans le graphe : la timeline garde les siens */
/* la place : à l'ouverture, le dôme se réduit si le graphe manquerait de largeur (la poignée entre les deux reste réglable) ; à la fermeture il reprend sa taille */
const lit=k=>{ try{ return +sessionStorage.getItem(k)||0; }catch(e){ return 0; } }, garde=(k,v)=>{ try{ if(v) sessionStorage.setItem(k,v); else sessionStorage.removeItem(k); }catch(e){} };
let domeAvant=null;
const aLaMain=()=>lit('animadome_domeH')!==domeAvant.k;   /* la poignée a été déplacée pendant que l'onglet était ouvert */
function domeRegle(){ const st=document.querySelector('.stage'), d=document.getElementById('dome'); if(!domeAvant||!st||!d) return; let h=lit('animadome_gphD');
  if(!h){ domeSetH(domeAvant.h); const ws=st.getBoundingClientRect().width, w=d.getBoundingClientRect().width; h=ws-w-16<ws*.6?Math.round(Math.max(335,ws*.36)*836/874):domeAvant.h; }   /* pas de taille choisie : on part de celle d'avant, réduite seulement si le graphe manquerait de largeur */
  domeSetH(h); }
function domeEntre(){ if(typeof domeSetH!=='function'||innerWidth<=820) return; domeAvant={ h:domeGetH(), k:lit('animadome_domeH') }; domeRegle(); }
function domeRange(){ if(aLaMain()) garde('animadome_gphD',domeGetH()); garde('animadome_domeH',domeAvant.k); }   /* la taille choisie à la poignée vaut pour l'onglet GRAPH, pas pour le dôme hors graphe */
function domeSort(){ if(!domeAvant||typeof domeSetH!=='function') return; domeRange(); domeSetH(domeAvant.h); domeAvant=null; }
addEventListener('pagehide',()=>{ if(on&&domeAvant) domeRange(); });   /* F5 avec l'onglet ouvert : la taille choisie pour le graphe ne devient pas celle du dôme hors graphe */
addEventListener('resize',()=>{ if(on&&domeAvant&&!aLaMain()) domeRegle(); });   /* la fenêtre change : le partage se refait, sauf si on a posé la poignée soi-même */
{ const sv=document.getElementById('splitV'); if(sv) sv.addEventListener('dblclick',()=>{ if(on&&domeAvant){ garde('animadome_gphD',0); garde('animadome_domeH',domeAvant.k); domeRegle(); } }); }   /* double-clic sur la poignée, onglet ouvert : retour au partage automatique entre le dôme et le graphe */

/* ---------- lecture du graphe affiché ---------- */
function scope(){ let g=def, ro=false; const noms=[cur]; for(let i=0;i<path.length;i++){ const nd=g&&g.nodes&&g.nodes[path[i]], k=nd&&G.genre(nd,B()); if(!k||!k.g){ path.length=i; break; } if(k.lib) ro=true; g=k.g; noms.push(nd.nom||k.lib||'Combo'); } return { g, ro, noms, top:!path.length }; }
const titre=nd=>{ const k=G.genre(nd,B()); return !k?'« '+nd.t+' » (inconnue)':k.a?k.a.nom:(nd.nom||k.lib||'Combo'); };
const famille=nd=>{ const k=G.genre(nd,B()); return k&&k.a?k.a.cat:'effet'; };
const outs=nd=>G.sorties(nd,B());
/* les entrées d'un nœud ; celles d'une brique Prompt portent les noms que l'IA (ou l'auteur) a donnés à ses réglages libres */
const ins=nd=>{ const L=G.entrees(nd,B()); if(!nd||nd.t!=='prompt'||!nd.o||!nd.o.noms) return L; const N=String(nd.o.noms).split(',').map(x=>x.trim().slice(0,24)); return L.map(d=>{ const i=['a','b','c','d'].indexOf(d.id); return i>=0&&N[i]?Object.assign({},d,{ nom:N[i] }):d; }); };
const chemin=()=>path.map(p=>p+'/').join('');
function idNeuf(g,nd){ const k=G.genre(nd,B()); let b=(k&&k.a?nd.t:nd.t==='grp'?'combo':'b').toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,10); if(!/^[a-z]/.test(b)) b='n'+b; let i=1; while(has(g.nodes,b+i)) i++; return b+i; }

/* ---------- ouvrir, fermer ---------- */
function ouvre(nom){ if(G.dockFerme) G.dockFerme(true); if(!on){ try{ const d=document.getElementById('tabDesc'); if(d) d.click(); if(side.classList.contains('geomode')&&typeof geoSetView==='function') geoSetView(false); }catch(e){}   /* « DESCRIPTIF » d'abord : referme Journal, Event Bank, Ambisonie, DL YouTube */
    on=true; actif=true; side.classList.add('gphmode'); document.body.classList.add('gphOn'); btn.classList.add('on'); { const d=document.getElementById('tabDesc'); if(d) d.classList.remove('on'); } domeEntre(); tDeb=performance.now(); boucle(); garde('animadome.tab','tabGph'); }   /* la page retient l'onglet ouvert pour le rouvrir après un F5 : aussi quand on arrive ici par le bouton « Graphe » d'EVENT BANK */
  const noms=Object.keys(G.etat.graphs); if(nom&&has(G.etat.graphs,nom)) charge(nom); else if(cur&&has(G.etat.graphs,cur)) charge(cur,true); else if(noms.length) charge(noms[0]); else { cur=null; def=null; tout(); } }
function ferme(){ if(!on) return; on=false; padFerme(); dit(''); side.classList.remove('gphmode'); document.body.classList.remove('gphOn'); btn.classList.remove('on'); cancelAnimationFrame(raf); fermeDlg(); domeSort(); try{ if(typeof syncTabs==='function') syncTabs(); if(window.fitText) window.fitText(); }catch(e){} if(bankSale){ bankSale=false; try{ if(typeof eventBankRefresh==='function') eventBankRefresh(); }catch(e){} } }
G.ouvre=ouvre; G.ferme=ferme;
/* EVENT BANK : chaque effet ouvert a son bouton « Graphe », qui mène à ses nœuds (règle : toute animation a son graphe ; page.js, grapheDe) */
G.carte=function(card,nom){ const add=card.querySelector('.evadd'); if(!add) return; const v=G.versionDe(nom), b=$('button','chip','Graphe'); b.style.cssText='padding:2px 8px;font-size:11.5px;flex:none;white-space:nowrap';
  b.title=v.genre==='nodal'?'Ouvrir les nœuds de cette animation dans l\'onglet GRAPH':v.nom?'Ouvrir « '+v.nom+' », la version en nœuds de cet effet, dans l\'onglet GRAPH'
    :v.genre==='converti'?'Ouvrir cet effet en nœuds dans l\'onglet GRAPH : une version modifiable et animable est créée dans ce mix, avec le même rendu (l\'effet d\'origine ne change pas)'
    :'Animation « full IA » : ce bouton ouvre son graphe, où elle tient dans une brique « Prompt » (son texte, son code), avec son niveau exposé ; à recolorer, découper, mélanger, animer ou re-prompter (l\'effet d\'origine ne change pas)';
  b.onpointerdown=e=>e.stopPropagation(); b.onclick=e=>{ e.stopPropagation(); const n=G.grapheDe(nom); if(n) ouvre(n); else alert('Le graphe de « '+nom+' » n\'a pas pu être créé.'); }; add.before(b); };
function norme(d){ if(!d.nodes||typeof d.nodes!=='object') d.nodes={}; if(!Array.isArray(d.links)) d.links=[]; if(!Array.isArray(d.ins)) d.ins=[]; return d; }
function charge(nom,garde){ if(!(garde&&cur===nom&&def)){ cur=nom; def=norme(clone(G.etat.graphs[nom])); path=[]; sel.clear(); selL=null; hist=[JSON.stringify(def)]; hi=0; } compile(); tout(); cadre(); vizPlace(); }
G.surChange=function(){ if(!on) return; if(cur?!has(G.etat.graphs,cur):Object.keys(G.etat.graphs).length>0){ cur=null; def=null; ouvre(); return; }   /* l'animation ouverte n'existe plus, ou l'onglet (rouvert par un F5) attendait la lecture des graphes du mix */
  if(cur&&!G.enAttente()&&JSON.stringify(G.etat.graphs[cur])!==JSON.stringify(def)){ def=norme(clone(G.etat.graphs[cur])); hist.length=hi+1; hist.push(JSON.stringify(def)); hi++; sel.clear(); selL=null; compile(); tout(); }   /* le fichier a changé (une IA) : on montre sa version */ else { listeAnims(); etat(); } };
G.surSauve=()=>{ if(on) etat(); };

/* ---------- vérifier, enregistrer, annuler ---------- */
function compile(){ vizSale=true; if(!def){ prog=null; return; } soucis=G.verifie(def); let tap=null; if(voirNoeud&&sel.size===1){ const id=[...sel][0], nd=scope().g.nodes[id], o=nd&&outs(nd)[0]; if(o) tap={ path:path.slice(), node:id, out:o.id }; }
  prog=G.compile(def,{ briques:B() },tap?{ tap }:{}); if(!prog.ok&&tap) prog=G.compile(def,{ briques:B() }); }
function synchro(){ G.synchro(def,B()); }   /* les sorties d'un combo sont ses nœuds « Sortie du combo » : leur liste et leur type suivent ce qui est branché (moteur.js) */
function valide(pousse){ synchro(); compile(); if(pousse!==false){ const s=JSON.stringify(def); if(s!==hist[hi]){ hist.length=hi+1; hist.push(s); hi++; if(hist.length>120){ hist.shift(); hi--; } } } G.ecris(cur,def,{ brouillon:true }); bankSale=true; etat(); }
function annule(d){ const j=hi+d; if(j<0||j>=hist.length) return; hi=j; def=JSON.parse(hist[hi]); sel.clear(); selL=null; scope(); compile(); G.ecris(cur,def,{ brouillon:true }); tout(); }
function etat(){ const e=q('gEtat'); if(!def){ e.textContent=''; e.className='gEtat att'; return; } const n=soucis.errs.length; const nw=soucis.warns.length; e.className='gEtat'+(n||G.errSauve?' ko':G.enAttente()?' att':nw?' avis':'');
  e.textContent=G.errSauve?'⚠ non enregistré':n?'⚠ '+n+(n>1?' problèmes':' problème')+' : pas encore jouée dans le mix':G.enAttente()?'enregistrement…':nw?'✓ enregistrée · '+nw+(nw>1?' remarques':' remarque'):'✓ enregistrée, jouable dans le mix';
  e.title=G.errSauve?'L\'enregistrement a échoué : '+G.errSauve:n?soucis.errs.join('\n')+'\n\nClique pour voir le premier nœud en cause.':soucis.warns.length?'À savoir : '+soucis.warns.join(' ; '):'Chaque changement est enregistré aussitôt dans graphs.json.';
  q('gUndo').disabled=hi<=0; q('gRedo').disabled=hi>=hist.length-1; }
q('gEtat').addEventListener('click',()=>{ const d=(soucis.det||[])[0]; if(d) vaVers(d); });
function vaVers(d){ const p=d.p?d.p.split('/').filter(Boolean):[]; let g=def; const ok=[]; for(const id of p){ const nd=g.nodes[id], k=nd&&G.genre(nd,B()); if(!k||!k.g) break; ok.push(id); g=k.g; } path=ok; sel.clear(); selL=null; if(d.n&&has(g.nodes,d.n)) sel.add(d.n); tout(); const nd=g.nodes[d.n]; if(nd){ const r=mid.getBoundingClientRect(); vue.x=r.width/2-(nd.x||0)*vue.z-80; vue.y=r.height/2-(nd.y||0)*vue.z-40; place(); liens(); } }

/* ---------- tout redessiner ---------- */
function tout(){ const vide=!def; q('gAcc').hidden=!vide; listeAnims(); if(vide){ accueil(); etat(); return; } palette(); fil(); noeuds(); inspecteur(); etat(); }
function listeAnims(){ const s=q('gSel'); s.textContent=''; for(const nom of Object.keys(G.etat.graphs)){ const o=$('option','',(G.errs[nom]?'⚠ ':'')+nom); o.value=nom; if(nom===cur) o.selected=true; s.appendChild(o); } s.disabled=!def; for(const id of ['gDup','gRen','gDel','gPose']) q(id).disabled=!def; }
function accueil(){ const a=q('gAcc'); a.textContent=''; a.append($('b','','Aucune animation nodale dans ce mix')); const t=$('div'); t.innerHTML='Une animation nodale se fabrique en reliant des briques : des motifs, des couleurs, le son du morceau.<br>Le dôme, à gauche, la montre en direct pendant qu\'on la construit.<br>Elle se pose ensuite sur la timeline comme n\'importe quel effet, et ses paramètres exposés s\'y animent.'; const b=$('button','chip','+ Créer une animation'); b.onclick=nouvelle; a.append(t,b); }
function fil(){ const s=scope(), f=q('gFil'); f.textContent=''; s.noms.forEach((n,i)=>{ if(i) f.append($('em','','▸')); const sp=$('span','',n); if(i<s.noms.length-1){ sp.title='Remonter à ce niveau'; sp.onclick=()=>{ path.length=i; sel.clear(); selL=null; compile(); tout(); cadre(); }; } f.append(sp); });
  const l=q('gLect'); l.textContent=''; if(s.ro){ const sp=$('span','','Brique enregistrée : lecture seule. '); const b=$('button','chip','Rendre modifiable ici'); b.title='Remplace ce nœud par une copie libre de la brique, modifiable dans cette animation (la brique d\'origine ne change pas)'; b.onclick=liberer; sp.append(b); l.append(sp); }
  q('gGrp').style.display=q('gRange').style.display=s.ro?'none':''; }
function liberer(){ let g=def; for(let i=0;i<path.length;i++){ const nd=g.nodes[path[i]], k=G.genre(nd,B()); if(k.lib){ nd.g=clone(k.g); nd.nom=nd.t; nd.t='grp'; break; } g=k.g; } valide(); tout(); }

/* ---------- la palette des briques ---------- */
let filtre='';
function palette(){ const p=q('gPal'), s=scope(); if(!p._ok){ p._ok=1; const i=$('input'); i.type='text'; i.placeholder='Chercher une brique…'; i.oninput=()=>{ filtre=i.value.trim().toLowerCase(); palette(); }; p.append(i,$('div')); } const box=p.lastChild; box.textContent='';
  const pose=(nom,d,t,suppr)=>{ if(filtre&&!(nom+' '+d).toLowerCase().includes(filtre)) return null; const it=$('div','gPi'); it.append($('b','',nom)); it.title=d+'\n\nClic : poser au milieu de la vue. Glisser : poser où on veut.'; it.dataset.t=t;
    if(suppr){ const u=$('u','','×'); u.title='Supprimer cette brique du mix'; u.onclick=e=>{ e.stopPropagation(); const n=Object.keys(G.etat.graphs).filter(a=>JSON.stringify(G.etat.graphs[a]).includes('"t":'+JSON.stringify(t))); if(confirm('Supprimer la brique « '+t+' » du mix ?'+(n.length?'\n\nAttention : elle est employée par '+n.join(', ')+', qui ne marchera plus.':''))){ G.supprimeBrique(t); compile(); tout(); } }; it.append(u); }
    it.addEventListener('pointerdown',e=>prendBrique(e,t,nom)); return it; };
  if(s.ro){ box.append($('div','gPalT','Lecture seule')); return; }
  for(const cat in G.CATS){ const L=[]; for(const k in G.NODES){ const d=G.NODES[k]; if(d.cat!==cat) continue; if(k==='sortie'&&!s.top) continue; if(k==='sortieG'&&s.top) continue; const it=pose(d.nom,d.d,k); if(it) L.push(it); }
    if(cat==='motif') for(const k in G.LIB){ const it=pose(k,G.LIB[k].d,k); if(it) L.push(it); }
    if(cat==='effet'){ const it=pose('Combo vide','Un combo vide : un nœud qui contient d\'autres nœuds. Double-clic pour y entrer et le construire.','grp'); if(it) L.push(it); }
    if(L.length){ const t=$('div','gPalT'); const i=$('i'); i.style.background=G.CATS[cat][1]; t.append(i,G.CATS[cat][0]); box.append(t,...L); } }
  const mes=Object.keys(B()).map(k=>pose(k,B()[k].d||'Brique enregistrée dans ce mix.',k,true)).filter(Boolean); if(mes.length){ const t=$('div','gPalT'); const i=$('i'); i.style.background='#b08a2f'; t.append(i,'Mes briques'); box.append(t,...mes); } }
function prendBrique(e,t,nom){ if(e.button!==0||e.target.tagName==='U') return; e.preventDefault(); const x0=e.clientX, y0=e.clientY; let fant=null;
  const mv=ev=>{ if(!fant&&Math.hypot(ev.clientX-x0,ev.clientY-y0)>6){ fant=$('div','',nom); fant.style.cssText='position:fixed;z-index:100060;background:#1c1c2a;border:1px solid #fff;border-radius:6px;padding:3px 8px;pointer-events:none;color:#fff;font:12px system-ui'; document.body.append(fant); } if(fant){ fant.style.left=ev.clientX+8+'px'; fant.style.top=ev.clientY+8+'px'; } };
  const up=ev=>{ removeEventListener('pointermove',mv); removeEventListener('pointerup',up); const r=mid.getBoundingClientRect(); if(fant){ fant.remove(); if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom) return; const pt=monde(ev), fi=filPres(polyFils(),pt); ajoute(t,pt[0]-60,pt[1]-12,false,fi>=0?(id2,nd2)=>{ if(insere(scope().g,id2,nd2,fi)) bulle('Brique insérée sur le fil'); }:null); }   /* lâchée sur un fil : elle s'y insère, par ses prises du bon type */ else ajoute(t,(r.width/2-vue.x)/vue.z-95,(r.height/2-vue.y)/vue.z-60,true); };
  addEventListener('pointermove',mv); addEventListener('pointerup',up); }
function ajoute(t,x,y,libre,apres){ const s=scope(); if(s.ro) return; const nd={ t, x:Math.round(x), y:Math.round(y) }; if(t==='grp'){ nd.nom='Combo'; nd.g={ ins:[], outs:[{ id:'v', nom:'v', t:'n' }], nodes:{ s:{ t:'sortieG', o:{ id:'v' }, x:420, y:80 } }, links:[] }; }
  if(t==='sortieG'){ let i=1, id='v'; const pris=new Set(Object.values(s.g.nodes).filter(n=>n.t==='sortieG').map(n=>(n.o&&n.o.id)||'v')); while(pris.has(id)) id='v'+(++i); nd.o={ id }; }
  if(libre){ const h=G.haut(nd,B()), gene=()=>Object.values(s.g.nodes).some(n=>Math.abs((n.x||0)-nd.x)<200&&nd.y<(n.y||0)+G.haut(n,B())+12&&nd.y+h+12>(n.y||0)); for(let i=0;i<60&&gene();i++) nd.y+=24; }   /* posée d'un clic : on la glisse sous les nœuds déjà là, sans les recouvrir */
  const id=idNeuf(s.g,nd); s.g.nodes[id]=nd; if(apres) apres(id,nd); sel=new Set([id]); selL=null; valide(); noeuds(); inspecteur(); return id; }   /* apres : ce qu'il faut brancher sur le nouveau nœud avant d'enregistrer (fil lâché dans le vide, brique posée sur un fil) */

/* ---------- les nœuds ---------- */
function place(){ world.style.transform='translate('+vue.x+'px,'+vue.y+'px) scale('+vue.z+')'; mid.style.backgroundPosition=vue.x+'px '+vue.y+'px'; mid.style.backgroundSize=22*vue.z+'px '+22*vue.z+'px'; }
function cadre(){ if(!def) return; const N=Object.values(scope().g.nodes), r=mid.getBoundingClientRect(); if(!N.length||!r.width){ vue={ x:40, y:50, z:1 }; place(); cadreVu=cleVue(); return; } let x0=1e9, y0=1e9, x1=-1e9, y1=-1e9; for(const n of N){ x0=Math.min(x0,n.x||0); y0=Math.min(y0,n.y||0); x1=Math.max(x1,(n.x||0)+200); y1=Math.max(y1,(n.y||0)+G.haut(n,B())); }
  const z=Math.min(1,Math.max(.15,Math.min((r.width-60)/(x1-x0),(r.height-90)/(y1-y0))));   /* jusqu'à 15 % : « Tout voir » doit tout montrer, même dans un panneau étroit */ vue={ z, x:(r.width-(x1-x0)*z)/2-x0*z, y:Math.max(44,(r.height-(y1-y0)*z)/2)-y0*z }; place(); liens(); cadreVu=cleVue(); }
/* la zone du graphe change de taille (poignée du dôme, fenêtre, ouverture de l'onglet) : tant qu'on n'a pas déplacé la vue soi-même, le graphe reste cadré en entier */
let cadreVu=''; const cleVue=()=>vue.x+','+vue.y+','+vue.z;
if(window.ResizeObserver) new ResizeObserver(()=>{ if(!on||!def) return; if(cadreVu===cleVue()) cadre(); else liens(); }).observe(mid);
function noeuds(){ const s=scope(), g=s.g, ch=chemin(); for(const e of [...world.children]) if(e!==svg) e.remove(); const errN=new Set(); for(const d of prog?prog.errs:[]){ if(d.p===ch&&d.n) errN.add(d.n); else if(d.p.startsWith(ch)&&d.p.length>ch.length) errN.add(d.p.slice(ch.length).split('/')[0]); }
  for(const id in g.nodes){ const nd=g.nodes[id]; if(!nd||typeof nd!=='object') continue; world.append(unNoeud(s,id,nd,errN.has(id))); }
  const n=Object.keys(g.nodes).length, v=q('gVide'); v.textContent=s.ro?'':n<=1?(s.top?'Pose une brique depuis la liste de gauche (clic ou glisser), puis tire un fil de sa sortie jusqu\'à l\'entrée « Couleur » de la Sortie.':'Ce combo est vide : pose des briques, puis relie le résultat à « Sortie du combo ».'):''; place(); liens(); vizSync(); }
function unNoeud(s,id,nd,enErreur){ const k=G.genre(nd,B()), e=$('div','gN'+(sel.has(id)?' sel':'')+(enErreur||!k?' err':'')); e.dataset.id=id; e.style.left=(nd.x||0)+'px'; e.style.top=(nd.y||0)+'px';
  const h=$('div','gNh',titre(nd)); h.style.background=k?G.CATS[famille(nd)][1]:'#7a2a2a'; h.title=k&&k.a?k.a.d:k&&k.lib?((G.LIB[k.lib]||B()[k.lib]||{}).d||'')+'\n\nDouble-clic : entrer dans cette brique pour voir ce qui la compose.':k?'Combo : double-clic pour y entrer.':'Cette brique n\'existe pas (ou plus) : supprime ce nœud ou remets la brique.';
  if(k&&k.g){ const u=$('u','','entrer ▸'); u.title='Entrer dans ce combo (double-clic)'; u.onclick=ev=>{ ev.stopPropagation(); entre(id); }; h.append(u); } if(k){ const oe=$('i','gOe'+(vizPin.has(vizCle(id))?' on':''),'◉'); oe.title='Épingler le visualiseur de ce nœud : il montre ici ce que sort le nœud, en direct, même quand il n\'est pas sélectionné'; oe.onclick=ev=>{ ev.stopPropagation(); const c=vizCle(id); if(vizPin.has(c)) vizPin.delete(c); else vizPin.add(c); oe.classList.toggle('on',vizPin.has(c)); vizSync(); }; h.append(oe); } e.append(h); const b=$('div','gNb'); e.append(b); if(!k) return e;
  for(const o of outs(nd)){ const ty=tyO(nd,o), r=$('div','gR o'); r.dataset.out=o.id; r.dataset.ty=ty; r.append($('span','',o.nom||o.id)); const p=$('i','gS out'+(o.t==='c'?' c':'')); p.style.setProperty('--c',TC(ty)); p.title='Sortie · '+TN(ty)+' : tirer un fil vers une entrée du même type'+(ty==='couleur'?'':' (ou « Nombre », en gris)'); r.append(p); b.append(r); }
  if(k.a) for(const o of k.a.opts||[]){ const r=$('div','gR p'); r.append(reglage(s,id,nd,o)); b.append(r); }
  for(const d of ins(nd)){ const ty=tyI(nd,d), r=$('div','gR i'); r.dataset.in=d.id; r.dataset.ty=ty; const p=$('i','gS in'+(d.t==='c'?' c':'')); p.style.setProperty('--c',TC(ty)); p.title='Entrée · '+TN(ty)+' : y amener le fil d\'une sortie du même type'+(ty==='couleur'||ty==='*'?'':' (ou « Nombre », en gris)'); r.append(p,$('span','',d.nom||d.id)); valeur(s,id,nd,d,r); b.append(r); }
  return e; }
/* la valeur d'une entrée : reliée (rien à régler), exposée (étiquette), ou réglable sur place */
function valeur(s,id,nd,d,r){ const lie=(s.g.links||[]).some(l=>l[2]===id&&l[3]===d.id), v=nd.v&&has(nd.v,d.id)?nd.v[d.id]:undefined;
  if(lie){ r.append($('i','gLie','relié')); return; }
  if(v&&typeof v==='object'){ const t=$('span','gTag'), p=(s.top?def.ins:s.g.ins||[]).find(x=>x.id===v.in); t.append('◆ '+(p?p.nom||p.id:v.in+' ?')); t.title=s.top?'Paramètre exposé de l\'animation : sa valeur se règle et s\'anime sur la timeline':'Entrée du combo : sa valeur vient du niveau du dessus';
    if(!s.ro){ const u=$('u','','×'); u.title='Ne plus exposer ce réglage (il reprend une valeur fixe)'; u.onclick=()=>{ nd.v[d.id]=p&&p.def!==undefined?p.def:(typeof d.def==='number'?d.def:0); valide(); noeuds(); inspecteur(); }; t.append(u); } r.append(t); return; }
  const pose=x=>{ nd.v=nd.v||{}; if(x===undefined) delete nd.v[d.id]; else nd.v[d.id]=x; };
  if(d.t==='c'){ const i=$('input'); i.type='color'; i.value=typeof v==='string'&&G.hex2rgb(v)?v:(typeof d.def==='string'&&G.hex2rgb(d.def)?d.def:'#000000'); i.disabled=s.ro; i.oninput=()=>{ pose(i.value); compile(); }; i.onchange=()=>{ pose(i.value); valide(); }; r.append(i); }
  else { const i=$('input'); i.type='number'; i.step=d.pas||.01; const fixe=typeof d.def==='number'; if(typeof v==='number') i.value=v; else if(fixe) i.value=d.def; else i.placeholder='auto'; if(!fixe) i.title='Vide : le temps de l\'animation. Un nombre : un instant fixe.'; i.disabled=s.ro;
    i.oninput=()=>{ if(i.value===''||!isFinite(+i.value)){ if(!fixe){ pose(undefined); compile(); } return; } pose(+i.value); compile(); }; i.onchange=()=>{ if(i.value===''||!isFinite(+i.value)){ pose(undefined); if(fixe) i.value=d.def; } else pose(+i.value); valide(); }; r.append(i); }
  if(!s.ro&&(!d.frame||typeof d.def==='number')&&(d.t!=='c'||!s.top)){ const x=$('i','gEx','◇'); x.title=s.top?'Exposer : ce réglage devient un paramètre de l\'animation, à régler et à animer sur la timeline':'Exposer : ce réglage devient une entrée du combo, visible au niveau du dessus'; x.onclick=()=>{ expose(s,id,nd,d); }; r.append(x); } }
function expose(s,id,nd,d){ const L=s.top?def.ins:(s.g.ins=s.g.ins||[]), v=nd.v&&typeof nd.v[d.id]==='number'?nd.v[d.id]:(typeof d.def==='number'?d.def:0); let pid=d.id.replace(/[^A-Za-z0-9_]/g,'')||'p'; if(!/^[A-Za-z]/.test(pid)) pid='p'+pid; const b=pid; let i=1; while(L.some(x=>x.id===pid)||(s.top&&G.RESERVE.includes(pid))) pid=b+(++i);
  const nom=(String(d.nom||'').length<3||L.some(x=>x.nom===d.nom))?titre(nd)+' : '+d.nom:d.nom;   /* « B » seul ne dit rien sur la timeline : on le précède du nom de la brique */ if(d.t==='c'){ L.push({ id:pid, nom, t:'c', def:nd.v&&typeof nd.v[d.id]==='string'?nd.v[d.id]:(typeof d.def==='string'?d.def:'#ffffff') }); }
  else { let mn=typeof d.min==='number'?d.min:Math.min(0,v*2), mx=typeof d.max==='number'?d.max:Math.max(1,v*2); if(mn>=mx) mx=mn+1; const p={ id:pid, nom, def:Math.min(mx,Math.max(mn,v)), min:mn, max:mx, pas:d.pas||.01 }; if(!s.top) p.t='n'; L.push(p); }
  nd.v=nd.v||{}; nd.v[d.id]={ in:pid }; sel.clear(); selL=null; valide(); noeuds(); inspecteur();
  if(s.top){ const b=document.querySelectorAll('#gIns .gPar input[type=text]'), e=b[b.length-1]; if(e){ e.scrollIntoView({ block:'nearest' }); e.focus(); e.select(); } } }   /* le nom du nouveau paramètre est prêt à être retapé */
/* un réglage à choix d'une brique (menu) */
function reglage(s,id,nd,o){ const f=document.createDocumentFragment(), v=nd.o&&has(nd.o,o.id)?nd.o[o.id]:o.def, pose=x=>{ nd.o=nd.o||{}; nd.o[o.id]=x; valide(); noeuds(); inspecteur(); };
  const menu=(L,val)=>{ const m=$('select'); m.disabled=s.ro; let vu=false; for(const c of L){ const op=$('option','',c[1]); op.value=c[0]; if(c[0]===val){ op.selected=true; vu=true; } m.append(op); } if(!vu&&val!==undefined&&val!==''){ const op=$('option','',val+' (absent)'); op.value=val; op.selected=true; m.append(op); } return m; };
  f.append($('label','',o.nom));
  if(o.type==='choix'){ const m=menu(o.choix,v); m.onchange=()=>pose(m.value); f.append(m); }
  else if(o.type==='son'||o.type==='coups'){ const S=G.sources(), m=menu(o.type==='son'?S.sons:S.coups,v); m.onchange=()=>pose(m.value); m.title=o.type==='son'?'La source dont on lit le niveau : un stem (batterie, basse, voix, synthés), un son reconnu du mix, ou une bande du mix entier':'La source des coups : kicks, frappes, temps, mesures, ou les attaques d\'un stem précis'; f.append(m); }
  else if(o.type==='liste'){ const m=menu(G.listes().map(x=>[x,x]),v); m.onchange=()=>pose(m.value); f.append(m); }
  else if(o.type==='fx'){ const m=menu(G.effets(cur).map(x=>[x,x]),v); m.onchange=()=>pose(m.value); f.append(m); }
  else if(o.type==='grad'){ const pre=has(G.GRADS,v), m=menu(Object.keys(G.GRADS).map(x=>[x,x]).concat([['*','Personnalisé']]),pre?v:'*'); m.onchange=()=>pose(m.value==='*'?(G.GRADS[v]||['#000000','#ffffff']).join('>'):m.value); f.append(m);
    if(!pre){ const cols=String(v).split('>').map(x=>x.trim().slice(0,7)).filter(x=>G.hex2rgb(x)); if(cols.length<2) cols.splice(0,cols.length,'#000000','#ffffff'); const maj=()=>pose(cols.join('>')); cols.forEach((c,j)=>{ const i=$('input'); i.type='color'; i.value=c; i.disabled=s.ro; i.title='Couleur n° '+(j+1)+' du dégradé (du plus sombre au plus clair)'; i.onchange=()=>{ cols[j]=i.value; maj(); }; f.append(i); });
      if(!s.ro){ const pl=$('i','gEx','+'); pl.style.opacity=.8; pl.title='Ajouter une couleur au dégradé'; pl.onclick=()=>{ if(cols.length<6){ cols.push(cols[cols.length-1]); maj(); } }; const mo=$('i','gEx','−'); mo.style.opacity=.8; mo.title='Enlever la dernière couleur'; mo.onclick=()=>{ if(cols.length>2){ cols.pop(); maj(); } }; f.append(pl,mo); } } }
  else if(o.type==='hex'){ const i=$('input'); i.type='color'; i.value=G.hex2rgb(v)?v:'#ffffff'; i.disabled=s.ro; i.oninput=()=>{ nd.o=nd.o||{}; nd.o[o.id]=i.value; compile(); }; i.onchange=()=>pose(i.value); f.append(i); }
  else if(o.type==='sel'||o.type==='pts'){ const nb=String(v||'').trim().split(o.type==='sel'?',':/\s+/).filter(Boolean).length, t=$('span','gLie',o.type==='sel'?(nb?nb+' barre'+(nb>1?'s':''):'toutes'):nb+' points'); t.style.opacity=.8; t.title='Se règle en dessinant sur le dôme, en vue 2D : sélectionne ce nœud, puis trace directement sur le dôme.'; f.append(t); }
  else if(o.type==='texte'){ const i=$('input'); i.type='text'; i.value=v; i.disabled=s.ro; i.title='Identifiant de cette sortie (lettres et chiffres)'; i.onchange=()=>{ const x=i.value.trim().replace(/[^A-Za-z0-9_]/g,''); pose(/^[A-Za-z]/.test(x)?x.slice(0,20):'v'); }; f.append(i); }
  else if(o.type==='long'||o.type==='ia'){ const tx=String(v||'').trim(), t=$('span','gLie',o.type==='ia'?(tx||'à générer'):(tx?tx.slice(0,24)+(tx.length>24?'…':''):'vide')); t.style.opacity=.8; t.title=o.type==='ia'?'Le code de ce nœud, écrit par l\'IA d\'après le texte. Sans code, le nœud sort du noir.':'Se règle dans le panneau de droite, nœud sélectionné.'; f.append(t); }
  else { const i=$('input'); i.type='text'; i.value=typeof v==='string'?v:v?JSON.stringify(v):''; i.placeholder='{"speed":2}'; i.disabled=s.ro; i.title='Réglages propres à cet effet, écrits en JSON (facultatif)'; i.onchange=()=>pose(i.value.trim()); f.append(i); }
  return f; }
function entre(id){ const nd=scope().g.nodes[id], k=nd&&G.genre(nd,B()); if(!k||!k.g) return; path.push(id); sel.clear(); selL=null; compile(); tout(); cadre(); }

/* ---------- les fils ---------- */
function prise(id,io,dir){ const n=world.querySelector('.gN[data-id="'+CSS.escape(id)+'"]'), r=n&&n.querySelector('.gR[data-'+dir+'="'+CSS.escape(io)+'"] .gS'); if(!r) return null; const a=r.getBoundingClientRect(), w=world.getBoundingClientRect(); return [(a.left+a.width/2-w.left)/vue.z,(a.top+a.height/2-w.top)/vue.z]; }
const courbe=(a,b)=>{ const d=Math.max(40,Math.abs(b[0]-a[0])*.5); return 'M'+a[0]+' '+a[1]+'C'+(a[0]+d)+' '+a[1]+' '+(b[0]-d)+' '+b[1]+' '+b[0]+' '+b[1]; };
function liens(){ svg.textContent=''; if(!def) return; const s=scope(); (s.g.links||[]).forEach((l,i)=>{ const a=prise(l[0],l[1],'out'), b=prise(l[2],l[3],'in'); if(!a||!b) return; const p=document.createElementNS('http://www.w3.org/2000/svg','path'); p.setAttribute('d',courbe(a,b)); const ta=typePrise(s.g,l[0],l[1],'out'), tb=typePrise(s.g,l[2],l[3],'in'); p.style.setProperty('--c',TC(ta)); p.setAttribute('class',(G.branchable(ta,tb)?'':'mal')+(selL===i?' sel':'')); p.dataset.i=i; svg.append(p); }); }   /* le fil a la couleur du type de sa sortie ; en pointillés si les deux types ne vont pas ensemble (graphe écrit avant les types) */

/* ---------- la souris dans le graphe ---------- */
const monde=e=>{ const r=mid.getBoundingClientRect(); return [(e.clientX-r.left-vue.x)/vue.z,(e.clientY-r.top-vue.y)/vue.z]; };
mid.addEventListener('pointerdown',e=>{ if(!def||e.target.closest('.gFil,.gOut,.gLect,.gPad,.gLeg,.gMenu')) return; fermeMenu(); const tg=e.target, s=scope(); if(cis&&e.button===0){ e.preventDefault(); if(!s.ro) coupe(e); return; }   /* touche Y maintenue : les ciseaux */ if(e.button===1||(e.button===0&&!tg.closest('.gN')&&tg.tagName!=='path')){ e.preventDefault(); if(document.activeElement&&document.activeElement.blur) document.activeElement.blur(); if(e.shiftKey&&e.button===0) return cadreSel(e); return glisseVue(e); } if(e.button!==0) return;
  if(tg.tagName==='path'){ selL=+tg.dataset.i; sel.clear(); noeuds(); inspecteur(); return; }
  const n=tg.closest('.gN'); if(!n) return; const id=n.dataset.id;
  if(tg.classList.contains('gS')){ e.preventDefault(); if(!s.ro) tireFil(e,id,tg); return; }
  if(/^(INPUT|SELECT|TEXTAREA|BUTTON|U|OPTION)$/.test(tg.tagName)||tg.classList.contains('gEx')||tg.classList.contains('gOe')||tg.classList.contains('gVc')||tg.closest('.gTag')) return;
  e.preventDefault(); if(document.activeElement&&document.activeElement.blur) document.activeElement.blur(); selL=null; if(e.shiftKey){ sel.has(id)?sel.delete(id):sel.add(id); } else if(!sel.has(id)) sel=new Set([id]);
  world.querySelectorAll('.gN').forEach(x=>x.classList.toggle('sel',sel.has(x.dataset.id))); liens(); inspecteur(); if(voirNoeud) compile(); if(!s.ro) bouge(e); });
mid.addEventListener('dblclick',e=>{ const n=e.target.closest('.gN'); if(n&&!/^(INPUT|SELECT|TEXTAREA|U)$/.test(e.target.tagName)&&!e.target.classList.contains('gS')) entre(n.dataset.id); });
mid.addEventListener('wheel',e=>{ if(!def) return; e.preventDefault(); const r=mid.getBoundingClientRect(), mx=e.clientX-r.left, my=e.clientY-r.top, z=Math.min(1.6,Math.max(.15,vue.z*(e.deltaY<0?1.12:1/1.12))); vue.x=mx-(mx-vue.x)*z/vue.z; vue.y=my-(my-vue.y)*z/vue.z; vue.z=z; place(); },{ passive:false });
function suit(mv,up){ const m=ev=>mv(ev), u=ev=>{ removeEventListener('pointermove',m); removeEventListener('pointerup',u); removeEventListener('pointercancel',u); up(ev); }; addEventListener('pointermove',m); addEventListener('pointerup',u); addEventListener('pointercancel',u); }
function glisseVue(e){ const x0=e.clientX-vue.x, y0=e.clientY-vue.y; let mu=false; mid.style.cursor='grabbing'; suit(ev=>{ if(Math.hypot(ev.clientX-e.clientX,ev.clientY-e.clientY)>3) mu=true; vue.x=ev.clientX-x0; vue.y=ev.clientY-y0; place(); },()=>{ mid.style.cursor=''; if(!mu&&(sel.size||selL!==null)){ sel.clear(); selL=null; noeuds(); inspecteur(); if(voirNoeud) compile(); } }); }
function cadreSel(e){ const a=monde(e), bx=$('div'); bx.style.cssText='position:absolute;border:1px dashed #fff;background:#ffffff14;pointer-events:none'; world.append(bx); const g=scope().g;
  suit(ev=>{ const b=monde(ev), x=Math.min(a[0],b[0]), y=Math.min(a[1],b[1]), w=Math.abs(b[0]-a[0]), h=Math.abs(b[1]-a[1]); bx.style.left=x+'px'; bx.style.top=y+'px'; bx.style.width=w+'px'; bx.style.height=h+'px'; sel.clear(); world.querySelectorAll('.gN').forEach(n=>{ const nd=g.nodes[n.dataset.id]; if(nd&&nd.x<x+w&&nd.x+n.offsetWidth>x&&nd.y<y+h&&nd.y+n.offsetHeight>y) sel.add(n.dataset.id); n.classList.toggle('sel',sel.has(n.dataset.id)); }); },()=>{ bx.remove(); selL=null; inspecteur(); }); }
function bouge(e){ const g=scope().g, a=monde(e), dep=[...sel].map(id=>[id,g.nodes[id].x||0,g.nodes[id].y||0]), seul=dep.length===1?dep[0][0]:null, lie=()=>(g.links||[]).some(l=>l[0]===seul||l[2]===seul); let mu=false, polys=null, surFil=-1, sx=e.clientX, sens=0, secoue=false; const rev=[];
  suit(ev=>{ const b=monde(ev); if(!mu&&Math.hypot(b[0]-a[0],b[1]-a[1])<3) return; mu=true; for(const [id,x,y] of dep){ const nd=g.nodes[id]; nd.x=Math.round(x+b[0]-a[0]); nd.y=Math.round(y+b[1]-a[1]); const el=world.querySelector('.gN[data-id="'+CSS.escape(id)+'"]'); if(el){ el.style.left=nd.x+'px'; el.style.top=nd.y+'px'; } } liens(); if(!seul) return;
    /* secoué (trois allers-retours rapides) : le nœud se détache, ses voisins restent reliés entre eux */
    { const dx=ev.clientX-sx; if(Math.abs(dx)>=14){ const d=dx>0?1:-1, n=performance.now(); if(sens&&d!==sens){ rev.push(n); while(n-rev[0]>700) rev.shift(); if(rev.length>=3&&!secoue&&lie()){ secoue=true; detache(g,seul); noeuds(); bulle('Nœud détaché : ses voisins restent reliés entre eux'); } } sens=d; sx=ev.clientX; } }
    /* libre et tenu sur un fil : il s'y insérera au lâcher (le fil passe en blanc) */
    surFil=-1; if(!secoue&&!lie()){ if(!polys) polys=polyFils(); const i=filPres(polys,b); if(i>=0&&peutInserer(g,seul,g.nodes[seul],i)){ surFil=i; const p=svg.querySelector('path[data-i="'+i+'"]'); if(p) p.classList.add('ins'); } } },
    ()=>{ if(seul&&surFil>=0&&insere(g,seul,g.nodes[seul],surFil)){ valide(); noeuds(); inspecteur(); bulle('Nœud inséré sur le fil'); } else if(mu){ valide(); if(secoue){ noeuds(); inspecteur(); } } }); }
/* tirer un fil : d'une sortie vers une entrée, ou l'inverse ; depuis une entrée déjà branchée, on reprend le fil existant (pour le débrancher ou le rebrancher ailleurs) */
function tireFil(e,id,pas){ const s=scope(), g=s.g, row=pas.closest('.gR'); let dep; if(row.dataset.out!==undefined) dep={ n:id, io:row.dataset.out, dir:'out' }; else { const i=(g.links||[]).findIndex(l=>l[2]===id&&l[3]===row.dataset.in); if(i>=0){ const l=g.links.splice(i,1)[0]; dep={ n:l[0], io:l[1], dir:'out', repris:true }; liens(); } else dep={ n:id, io:row.dataset.in, dir:'in' }; }
  const a=prise(dep.n,dep.io,dep.dir), tmp=document.createElementNS(NS,'path'); tmp.setAttribute('class','tmp'); svg.append(tmp); let cible=null; if(!a){ tmp.remove(); return; }
  /* ce qui peut recevoir ce fil : une prise de l'autre sens, d'un type qui va avec le sien, sur un nœud qui ne ferait pas de boucle ; le reste est grisé */
  const tdep=typePrise(g,dep.n,dep.io,dep.dir), vers=dep.dir==='out'?'i':'o', autre=dep.dir==='out'?'in':'out', interdit=amont(g,dep.n,dep.dir!=='out'); tmp.style.setProperty('--c',TC(tdep)); root.classList.add('gTire');
  world.querySelectorAll('.gN').forEach(n=>{ if(n.dataset.id===dep.n) return; const ko=interdit.has(n.dataset.id); let un=false; n.querySelectorAll('.gR.i,.gR.o').forEach(r=>{ const bon=!ko&&r.classList.contains(vers)&&(dep.dir==='out'?G.branchable(tdep,r.dataset.ty):G.branchable(r.dataset.ty,tdep)); r.classList.add(bon?'oui':'non'); if(bon) un=true; }); if(!un) n.classList.add('non'); });
  const range=()=>{ root.classList.remove('gTire'); world.querySelectorAll('.oui,.non').forEach(x=>x.classList.remove('oui','non')); };
  const vise=ev=>{ const el=document.elementFromPoint(ev.clientX,ev.clientY), n=el&&el.closest&&el.closest('.gN'); if(!n||n.dataset.id===dep.n||n.classList.contains('non')) return null; let r=el.closest('.gR.oui');
    if(!r){ const nd=g.nodes[n.dataset.id], io=nd&&meilleure(g,n.dataset.id,nd,autre,tdep); r=io?n.querySelector('.gR.oui[data-'+autre+'="'+CSS.escape(io)+'"]'):null; }   /* lâcher sur le nœud lui-même : sa meilleure prise pour ce type */ return r?{ n:n.dataset.id, io:dep.dir==='out'?r.dataset.in:r.dataset.out, r }:null; };
  suit(ev=>{ const b=monde(ev); tmp.setAttribute('d',dep.dir==='out'?courbe(a,b):courbe(b,a)); const c=vise(ev); if(cible&&(!c||c.r!==cible.r)) cible.r.classList.remove('cible'); cible=c; if(c) c.r.classList.add('cible'); },
    ev=>{ tmp.remove(); const c=vise(ev); if(cible) cible.r.classList.remove('cible'); range(); let fait=!!dep.repris; if(c){ const l=dep.dir==='out'?[dep.n,dep.io,c.n,c.io]:[c.n,c.io,dep.n,dep.io]; g.links=(g.links||[]).filter(x=>!(x[2]===l[2]&&x[3]===l[3])); g.links.push(l); fait=true; }
      else if(!dep.repris&&Math.hypot(ev.clientX-e.clientX,ev.clientY-e.clientY)>30){ const el=document.elementFromPoint(ev.clientX,ev.clientY); if(el&&mid.contains(el)&&!el.closest('.gN,.gFil,.gOut,.gLect,.gLeg,.gMenu')){ liens(); menuBriques(ev,dep,tdep); return; } }
      if(fait){ valide(); noeuds(); inspecteur(); } else liens(); }); }

/* ---------- LES TYPES DE DONNÉES dans la vue (demande de l'auteur, 1er janv. 2027 ; les bonnes idées viennent de ComfyUI et de son moteur litegraph) ----------
   Chaque prise et chaque fil prend la couleur de son type (GRAPH.TYPES, briques.js). Pendant qu'on tire un fil, ce qui ne peut pas le recevoir est grisé (dans litegraph : les prises non valides à 40 %),
   un fil lâché sur un nœud va sur sa meilleure prise (connectByType : libre et du même type d'abord), et un fil lâché dans le vide propose les briques compatibles (la recherche de ComfyUI).
   Un nœud qui ferait une boucle est grisé aussi. */
const NS='http://www.w3.org/2000/svg';
const tyO=(nd,o)=>G.typeSortie(nd,o,B()), tyI=(nd,d)=>G.typeEntree(nd,d,B()), TC=t=>(G.TYPES[t]||G.TYPES.nombre).col, TN=t=>t==='*'?'tout type':(G.TYPES[t]||G.TYPES.nombre).nom;
const typePrise=(g,n,io,dir)=>{ const nd=g.nodes[n]; if(!nd) return 'nombre'; if(dir==='out'){ const o=outs(nd).find(x=>x.id===io); return o?tyO(nd,o):'nombre'; } const d=ins(nd).find(x=>x.id===io); return d?tyI(nd,d):'nombre'; };
/* les nœuds dont « id » dépend (aval = false) ou qui dépendent de lui (aval = true) */
function amont(g,id,aval){ const vu=new Set(), pile=[id]; while(pile.length){ const x=pile.pop(); for(const l of g.links||[]){ const a=aval?l[0]:l[2], b=aval?l[2]:l[0]; if(a===x&&!vu.has(b)){ vu.add(b); pile.push(b); } } } return vu; }
/* la meilleure prise d'un nœud pour un type : libre et du même type, sinon libre et compatible, sinon déjà prise. dir 'in' : ty est le type de la sortie à y amener ; dir 'out' : celui de l'entrée à nourrir */
function meilleure(g,id,nd,dir,ty,libreSeul){ let best=null, sc=-1; for(const d of dir==='in'?ins(nd):outs(nd)){ const t=dir==='in'?tyI(nd,d):tyO(nd,d); if(!(dir==='in'?G.branchable(ty,t):G.branchable(t,ty))) continue;
    const pris=dir==='in'&&(g.links||[]).some(l=>l[2]===id&&l[3]===d.id); if(pris&&libreSeul) continue; const q=(pris?0:4)+(t===ty?2:0); if(q>sc){ sc=q; best=d.id; } } return best; }
function bulle(t){ mid.querySelectorAll('.gBulle').forEach(b=>b.remove()); const b=$('div','gBulle',t); mid.append(b); setTimeout(()=>b.remove(),2200); }
{ const lg=q('gLeg'); for(const k in G.TYPES){ const sp=$('span'), i=$('i'); i.style.background=G.TYPES[k].col; if(k==='couleur') i.style.borderRadius='2px'; sp.append(i,G.TYPES[k].nom.split(' (')[0]); sp.title=G.TYPES[k].nom; lg.append(sp); }
  lg.title='Les types de données : la couleur d\'une prise et de son fil.\nUn fil ne relie que deux prises du même type. « Nombre » (gris) va avec tous les nombres, jamais avec une couleur.\nPendant qu\'on tire un fil, ce qui ne peut pas le recevoir est grisé.\nPour passer d\'un type à un autre : une brique de calcul (elle sort un « Nombre »), Luminosité (couleur vers signal), Teinte, Dégradé ou Intensité (nombre vers couleur).'; }
/* un fil lâché dans le vide : la liste des briques qui ont une prise de ce type ; en choisir une la pose là et la relie */
let menuO=null; function fermeMenu(){ if(menuO){ menuO.remove(); menuO=null; } }
function menuBriques(ev,dep,tdep){ fermeMenu(); const s=scope(), g=s.g, r=mid.getBoundingClientRect(), pt=monde(ev), m=$('div','gMenu'), autre=dep.dir==='out'?'in':'out'; m.style.left=Math.min(r.width-214,Math.max(4,ev.clientX-r.left-8))+'px'; m.style.top=Math.min(r.height-280,Math.max(4,ev.clientY-r.top-8))+'px';
  const tete=$('div','gMenuT'), i=$('input'), box=$('div','gMenuL'); tete.innerHTML='<i style="background:'+TC(tdep)+'"></i>'+esc(dep.dir==='out'?'Brancher cette sortie « '+TN(tdep)+' » sur une nouvelle brique :':'Amener dans cette entrée « '+TN(tdep)+' » une nouvelle brique :'); i.type='text'; i.placeholder='Chercher…'; m.append(tete,i,box);
  const cand=[], voit=(t,nom,d)=>{ if(meilleure({ links:[] },'',{ t },autre,tdep)) cand.push({ t, nom, d:d||'' }); };
  for(const k in G.NODES){ if((k==='sortie'&&!s.top)||(k==='sortieG'&&s.top)) continue; voit(k,G.NODES[k].nom,G.NODES[k].d); } for(const k in G.LIB) voit(k,k,G.LIB[k].d); for(const k in B()) voit(k,k,B()[k].d);
  const pose=c=>{ fermeMenu(); ajoute(c.t,pt[0]-(dep.dir==='out'?6:184),pt[1]-46,false,(id2,nd2)=>{ const io=meilleure(g,id2,nd2,autre,tdep); if(!io) return; const l=dep.dir==='out'?[dep.n,dep.io,id2,io]:[id2,io,dep.n,dep.io]; g.links=(g.links||[]).filter(x=>!(x[2]===l[2]&&x[3]===l[3])); g.links.push(l); }); };
  const liste=()=>{ box.textContent=''; const f=i.value.trim().toLowerCase(); for(const c of cand){ if(f&&!(c.nom+' '+c.d).toLowerCase().includes(f)) continue; const it=$('div','gPi'); it.append($('b','',c.nom)); it.title=c.d; it._c=c; it.onclick=()=>pose(c); box.append(it); } if(!box.children.length) box.append($('div','gLie','aucune brique ne prend ce type')); };
  i.oninput=liste; i.onkeydown=e2=>{ if(e2.key==='Escape'){ e2.stopPropagation(); fermeMenu(); } else if(e2.key==='Enter'&&box.firstChild&&box.firstChild._c){ e2.stopPropagation(); pose(box.firstChild._c); } }; liste(); mid.append(m); menuO=m; setTimeout(()=>i.focus(),0); }

/* ---------- LES GESTES, comme dans Houdini (demande de l'auteur, 1er janv. 2027) ----------
   Ciseaux : touche Y maintenue, glisser en travers des fils les coupe. Secouer un nœud le détache, et relie entre eux ses voisins quand leurs types vont ensemble.
   Glisser un nœud libre (ou une brique de la liste) sur un fil l'y insère, par ses prises du type le plus proche. */
let cis=false; const cisOn=v=>{ if(cis===v) return; cis=v; root.classList.toggle('gCis',v); };
addEventListener('keyup',e=>{ if(e.key&&e.key.toLowerCase()==='y') cisOn(false); }); addEventListener('blur',()=>cisOn(false));
const croise=(a,b,c,d)=>{ const o=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]), d1=o(a,b,c), d2=o(a,b,d), d3=o(c,d,a), d4=o(c,d,b); return ((d1>0&&d2<0)||(d1<0&&d2>0))&&((d3>0&&d4<0)||(d3<0&&d4>0)); };
const dSeg=(p,a,b)=>{ const dx=b[0]-a[0], dy=b[1]-a[1], l=dx*dx+dy*dy, u=l?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/l)):0; return Math.hypot(p[0]-a[0]-u*dx,p[1]-a[1]-u*dy); };
function polyFils(){ const P=[]; svg.querySelectorAll('path[data-i]').forEach(p=>{ const L=p.getTotalLength(), n=Math.max(8,Math.min(60,Math.round(L/14))), pts=[]; for(let j=0;j<=n;j++){ const c=p.getPointAtLength(L*j/n); pts.push([c.x,c.y]); } P.push({ i:+p.dataset.i, pts }); }); return P; }
function filPres(polys,pt){ let best=-1, bd=12/vue.z; for(const c of polys) for(let j=1;j<c.pts.length;j++){ const d=dSeg(pt,c.pts[j-1],c.pts[j]); if(d<bd){ bd=d; best=c.i; } } return best; }
function coupe(e){ const g=scope().g, polys=polyFils(), tr=document.createElementNS(NS,'path'), pris=new Set(); tr.setAttribute('class','cis'); svg.append(tr); let p0=monde(e), d='M'+p0[0]+' '+p0[1];
  suit(ev=>{ const p1=monde(ev); d+='L'+p1[0]+' '+p1[1]; tr.setAttribute('d',d); for(const c of polys){ if(pris.has(c.i)) continue; for(let j=1;j<c.pts.length;j++) if(croise(p0,p1,c.pts[j-1],c.pts[j])){ pris.add(c.i); const el=svg.querySelector('path[data-i="'+c.i+'"]'); if(el) el.classList.add('coupe'); break; } } p0=p1; },
    ()=>{ tr.remove(); if(!pris.size) return; g.links=(g.links||[]).filter((l,i)=>!pris.has(i)); selL=null; valide(); noeuds(); inspecteur(); bulle(pris.size+(pris.size>1?' fils coupés':' fil coupé')); }); }
function detache(g,id){ const nd=g.nodes[id], L=g.links||[], ordre=ins(nd).map(d=>d.id), ent=L.filter(l=>l[2]===id).sort((a,b)=>ordre.indexOf(a[3])-ordre.indexOf(b[3])), reste=L.filter(l=>l[0]!==id&&l[2]!==id);
  for(const s of L.filter(l=>l[0]===id)){ const tb=typePrise(g,s[2],s[3],'in'); let best=null, sc=0; for(const en of ent){ const ta=typePrise(g,en[0],en[1],'out'); if(!G.branchable(ta,tb)||amont(g,en[0],false).has(s[2])) continue; const c=ta===tb?2:1; if(c>sc){ sc=c; best=en; } } if(best&&!reste.some(l=>l[2]===s[2]&&l[3]===s[3])) reste.push([best[0],best[1],s[2],s[3]]); }
  g.links=reste; }
function peutInserer(g,id,nd,i){ const l=(g.links||[])[i]; if(!l||!nd||l[0]===id||l[2]===id) return null; const nin=meilleure(g,id,nd,'in',typePrise(g,l[0],l[1],'out'),true), nout=meilleure(g,id,nd,'out',typePrise(g,l[2],l[3],'in')); return nin&&nout?{ nin, nout }:null; }
function insere(g,id,nd,i){ const c=peutInserer(g,id,nd,i); if(!c) return false; const l=g.links[i]; g.links.splice(i,1,[l[0],l[1],id,c.nin],[id,c.nout,l[2],l[3]]); return true; }

/* ---------- LES VISUALISEURS par type de données, comme dans TouchDesigner (demande de l'auteur, 1er janv. 2027) ----------
   Chaque nœud peut montrer ce qu'il sort, en direct : le nœud sélectionné dans le panneau de droite, les nœuds épinglés (◉) et, avec « ◉ Visualiseurs », tous les nœuds, dans le graphe.
   Une valeur par LED : le dôme en petit (une couleur telle quelle ; un signal ou un nombre en gris, bleu sous zéro ; un angle en teinte ; un entier en couleurs franches).
   Une valeur commune à toutes les LEDs (un son, des coups, un temps…) : sa courbe sur toute la durée de l'animation, la tête de lecture, et sa valeur à l'instant joué.
   Un seul programme calcule tous les visualiseurs ouverts (moteur.js, opts.taps), un second trace les courbes ; rien ne touche au rendu du dôme. */
let vizTous=false; try{ vizTous=localStorage.getItem('animadome_gviz')==='1'; }catch(e){}
const vizPin=new Set(), vizOut=new Map(), vizCle=id=>cur+'|'+chemin()+id, VHAUT=98; let vizNd=new WeakSet(), vizSale=true, vizA=null, vizB=null, vizBuf=null, vizBufB=null, vizL=[], vizVu=0, vizTr=null, vizTrCle='', vizPas=3, vizS1c=null;
G.hautPlus=nd=>on&&vizNd.has(nd)?VHAUT:0;
function vizTap(g,id,nd){ const O=outs(nd); if(O.length){ const o=O.find(x=>x.id===vizOut.get(vizCle(id)))||O[0]; return { node:id, out:o.id, ty:tyO(nd,o), nom:o.nom||o.id, nb:O.length }; }
  const l=(g.links||[]).find(x=>x[2]===id&&(x[3]==='couleur'||x[3]==='v')), src=l&&g.nodes[l[0]], o=src&&outs(src).find(x=>x.id===l[1]); return o?{ node:l[0], out:l[1], ty:tyO(src,o), nom:'ce qui arrive ici', nb:1 }:null; }
function vizBloc(id,cls,w,h){ const v=$('div','gV'+(cls?' '+cls:'')), c=$('canvas'), cap=$('div','gVc'); v.dataset.id=id; c.width=w*2; c.height=h*2; c.style.width=w+'px'; c.style.height=h+'px'; cap.title='Ce que sort ce nœud, en direct. Clic : passer à sa sortie suivante.';
  cap.onclick=ev=>{ ev.stopPropagation(); const nd=scope().g.nodes[id], O=nd?outs(nd):[]; if(O.length<2) return; const k=vizCle(id), i=O.findIndex(x=>x.id===vizOut.get(k)); vizOut.set(k,O[(Math.max(0,i)+1)%O.length].id); vizSale=true; }; v.append(c,cap); return v; }
function vizSync(){ if(!def) return; const g=scope().g; vizNd=new WeakSet(); world.querySelectorAll('.gN').forEach(n=>{ const id=n.dataset.id, nd=g.nodes[id], veut=!!nd&&!!G.genre(nd,B())&&(vizTous||vizPin.has(vizCle(id))), a=n.querySelector('.gV'); if(veut&&!a) n.append(vizBloc(id,'',172,74)); else if(!veut&&a) a.remove(); if(veut) vizNd.add(nd); }); vizSale=true; }
function vizPrepare(){ vizSale=false; vizL=[]; vizA=vizB=null; vizTr=null; if(!def) return; const g=scope().g;
  root.querySelectorAll('.gV').forEach(el=>{ const id=el.dataset.id, nd=g.nodes[id], cv=el.querySelector('canvas'), cap=el.querySelector('.gVc'), tp=nd&&vizTap(g,id,nd); if(!tp){ cv.getContext('2d').clearRect(0,0,cv.width,cv.height); cap.textContent='rien à montrer : rien n\'est branché ici'; return; } vizL.push(Object.assign(tp,{ id, cv, cap, info:null })); });
  if(!vizL.length) return; const S=G.S(); let mx=0; for(let k=0;k<S.n;k++) if(S.ID[k]>mx) mx=S.ID[k]; vizPas=3*(mx+1); const taps=vizL.map(v=>({ path:path.slice(), node:v.node, out:v.out }));
  try{ vizA=G.compile(def,{ briques:B() },{ taps, brut:true, pas:vizPas }); if(!vizA.ok) vizA=null; }catch(e){ vizA=null; } if(!vizA){ for(const v of vizL) vizDessine(v,0,S,0,1,1); return; }
  vizL.forEach((v,i)=>{ v.info=vizA.taps[i]||null; }); if(!vizBuf||vizBuf.length<vizPas*vizL.length) vizBuf=new Float32Array(vizPas*vizL.length);
  if(vizL.some(v=>v.info&&!v.info.led)){ try{ vizB=G.compile(def,{ briques:B() },{ taps, brut:true, trame:true, pas:3 }); if(!vizB.ok) vizB=null; }catch(e){ vizB=null; } } }
function vizTic(){ if(!def) return; const n=performance.now(); if(vizSale){ vizPrepare(); vizVu=0; } if(!vizL.length||!vizA||n-vizVu<90) return; vizVu=n;
  const sp=def.span||4, tot=sp+(typeof def.tail==='number'?def.tail:.3), tl=Math.min(tot,Math.max(0,hor.t||0)), tm=(typeof au!=='undefined'&&au&&au.currentTime)||0, base=au.paused?tm:tm-tl, M=vizA.ins.map(p=>p.def), S=G.S(), nb=vizL.length;
  G.evalue(vizA,tl,sp,M,base+tl,vizBuf);
  if(vizB){ const cle=Math.round(base*2)+'|'+tot+'|'+nb; if(!vizTr||vizTrCle!==cle){ vizTrCle=cle; const N=180, T=new Float32Array(N*nb*3), o0=3*S.ID[0]; if(!vizS1c||vizS1c.S!==S){ const p=Object.create(S); p.n=1; vizS1c={ S, p }; } if(!vizBufB||vizBufB.length<o0+3*nb+3) vizBufB=new Float32Array(o0+3*nb+3);
      for(let j=0;j<N;j++){ const x=tot*j/(N-1); G.evalue(vizB,x,sp,M,base+x,vizBufB,vizS1c.p); for(let i=0;i<nb;i++) for(let c=0;c<3;c++) T[(j*nb+i)*3+c]=vizBufB[o0+3*i+c]; } vizTr={ T, N, nb }; } }
  vizL.forEach((v,i)=>vizDessine(v,i,S,tl,sp,tot)); }
const vizHsv=(h,s,v)=>{ h=(h-Math.floor(h))*6; const c=v*s, x=c*(1-Math.abs(h%2-1)), m=v-c; return h<1?[c+m,x+m,m]:h<2?[x+m,c+m,m]:h<3?[m,c+m,x+m]:h<4?[m,x+m,c+m]:h<5?[x+m,m,c+m]:[c+m,m,x+m]; };
function vizTeinte(ty,x,ech){ if(ty==='angle') return vizHsv(x,.85,1); if(ty==='entier') return Math.round(x)===0?[.2,.2,.24]:vizHsv(G.h32(Math.round(x)*40503+7|0),.7,1); if(x<0){ const c=Math.min(1,-x/ech); return [.12*c,.45*c,c]; } const c=Math.min(1,x/ech); return ty==='temps'?[c,.68*c,.24*c]:[c,c,c]; }
function vizDessine(v,i,S,tl,sp,tot){ const cv=v.cv, c=cv.getContext('2d'), W=cv.width, H=cv.height, info=v.info, ty=v.ty, f=x=>!isFinite(x)?'?':Math.abs(x)>=100?x.toFixed(0):Math.abs(x)>=10?x.toFixed(1):x.toFixed(2), dit2=t=>{ if(v.cap._t!==t){ v.cap._t=t; v.cap.textContent=t; } };
  c.clearRect(0,0,W,H); v.cap.style.borderLeft='3px solid '+TC(ty); const tete=(v.nb>1?'▸ ':'')+v.nom+' · '+TN(ty);
  if(!info||info.saute&&!vizA){ dit2(tete+' · aperçu indisponible tant qu\'il reste un problème'); return; } const o0=i*vizPas, ID=S.ID, n=S.n;
  if(info.led){ const D=H; if(!v.img||v.img.width!==D) v.img=c.createImageData(D,D); const px=v.img.data; for(let p=0;p<px.length;p+=4){ px[p]=px[p+1]=px[p+2]=6; px[p+3]=255; }
    let lo=1e9, hi=-1e9; if(ty!=='couleur') for(let k=0;k<n;k++){ const x=vizBuf[o0+3*ID[k]]; if(x<lo) lo=x; if(x>hi) hi=x; } const ech=ty==='signal'?Math.max(1,hi):(Math.max(Math.abs(lo),Math.abs(hi))||1);
    for(let k=0;k<n;k++){ const o=o0+3*ID[k]; let r, g, b; if(ty==='couleur'){ r=vizBuf[o]; g=vizBuf[o+1]; b=vizBuf[o+2]; } else { const t=vizTeinte(ty,vizBuf[o],ech); r=t[0]; g=t[1]; b=t[2]; }
      r=r>1?255:r>0?r*255:0; g=g>1?255:g>0?g*255:0; b=b>1?255:b>0?b*255:0; const X=((S.X[k]*.47+.5)*D)|0, Y=((S.Y[k]*.47+.5)*D)|0;
      for(let dy=0;dy<2;dy++) for(let dx=0;dx<2;dx++){ const p=((Y+dy)*D+X+dx)*4; if(p<0||p+2>=px.length) continue; if(r>px[p]) px[p]=r; if(g>px[p+1]) px[p+1]=g; if(b>px[p+2]) px[p+2]=b; } }
    c.putImageData(v.img,0,0); c.textBaseline='top'; c.fillStyle='#8a8aa2'; c.font='20px system-ui,sans-serif'; c.fillText('une valeur par LED',D+14,10);
    if(ty!=='couleur'){ c.fillStyle='#dcdce6'; c.font='600 24px system-ui,sans-serif'; c.fillText('max '+f(hi),D+14,44); c.fillText('min '+f(lo),D+14,76); if(ty==='angle'||ty==='entier'){ c.fillStyle='#8a8aa2'; c.font='19px system-ui,sans-serif'; c.fillText(ty==='angle'?'teinte = angle':'une couleur par valeur',D+14,110); } }
    dit2(tete); return; }
  /* une valeur commune à toutes les LEDs : sa courbe sur la durée de l'animation, et sa valeur à l'instant joué */
  const o=o0+3*ID[0], cr=vizBuf[o], cg=vizBuf[o+1], cb=vizBuf[o+2], T=vizTr, N=T?T.N:0, nb=T?T.nb:0, at=j=>(j*nb+i)*3, xt=W*Math.min(1,tl/tot), rgb=(r,g,b)=>'rgb('+[r,g,b].map(x=>Math.round(255*Math.min(1,Math.max(0,x)))).join(',')+')';
  if(ty==='couleur'){ if(T) for(let j=0;j<N;j++){ c.fillStyle=rgb(T.T[at(j)],T.T[at(j)+1],T.T[at(j)+2]); c.fillRect(Math.floor(j*W/N),H*.5,Math.ceil(W/N)+1,H*.5); } c.fillStyle=rgb(cr,cg,cb); c.fillRect(0,0,W,H*.44); c.fillStyle='#fff'; c.fillRect(xt-1,H*.5,2,H*.5); dit2(tete); return; }
  c.fillStyle='#ffffff0d'; c.fillRect(0,0,W*sp/tot,H);
  let lo=0, hi=ty==='signal'?1:0; if(T) for(let j=0;j<N;j++){ const x=T.T[at(j)]; if(x<lo) lo=x; if(x>hi) hi=x; } if(cr<lo) lo=cr; if(cr>hi) hi=cr; if(hi-lo<1e-6) hi=lo+1;
  const Y=x=>H-8-(x-lo)/(hi-lo)*(H-16), X=j=>j*(W-1)/Math.max(1,N-1), col=TC(ty);
  if(lo<0){ c.fillStyle='#ffffff30'; c.fillRect(0,Math.round(Y(0)),W,1); }
  if(T){ c.beginPath(); for(let j=0;j<N;j++){ const y=Y(T.T[at(j)]); if(!j) c.moveTo(0,y); else if(ty==='entier'){ c.lineTo(X(j),Y(T.T[at(j-1)])); c.lineTo(X(j),y); } else c.lineTo(X(j),y); } c.strokeStyle=col; c.lineWidth=3; c.lineJoin='round'; c.stroke();
    if(ty==='signal'||ty==='nombre'){ const y0=Y(Math.max(lo,0)); c.lineTo(W,y0); c.lineTo(0,y0); c.closePath(); c.globalAlpha=.18; c.fillStyle=col; c.fill(); c.globalAlpha=1; } }
  c.fillStyle='#ffffffaa'; c.fillRect(xt-1,0,2,H); c.beginPath(); c.arc(xt,Y(cr),6,0,6.2832); c.fillStyle='#fff'; c.fill();
  if(ty==='angle'){ const ax=W-34, ay=34, a=cr*6.283185307; c.beginPath(); c.arc(ax,ay,24,0,6.2832); c.fillStyle='#000a'; c.fill(); c.strokeStyle='#ffffff50'; c.lineWidth=2; c.stroke(); c.beginPath(); c.moveTo(ax,ay); c.lineTo(ax+22*Math.cos(a),ay-22*Math.sin(a)); c.strokeStyle=col; c.lineWidth=4; c.stroke(); }
  const txt=(ty==='entier'?String(Math.round(cr)):f(cr))+(ty==='temps'?' s':ty==='angle'?' tr':''); c.font='600 26px system-ui,sans-serif'; c.textBaseline='top'; c.fillStyle='#000a'; c.fillRect(6,6,c.measureText(txt).width+12,32); c.fillStyle='#fff'; c.fillText(txt,12,9); dit2(tete); }
{ const b=q('gViz'); b.classList.toggle('on',vizTous); b.onclick=()=>{ b.blur(); vizTous=!vizTous; b.classList.toggle('on',vizTous); try{ localStorage.setItem('animadome_gviz',vizTous?'1':'0'); }catch(e){} if(!def) return; vizSync();
    vizPlace(); }; }
/* les visualiseurs agrandissent les nœuds : s'ils se recouvrent, on le dit, sans déplacer soi-même les nœuds de l'auteur (« Ranger » compte la place des visualiseurs) */
function vizPlace(){ if(!vizTous||!def) return; const N=Object.values(scope().g.nodes), Bq=B(); if(N.some((a,i)=>N.some((c,j)=>j>i&&Math.abs((a.x||0)-(c.x||0))<195&&(a.y||0)<(c.y||0)+G.haut(c,Bq)+4&&(c.y||0)<(a.y||0)+G.haut(a,Bq)+4))) bulle('Des nœuds se recouvrent : « Ranger » leur fait de la place'); }

/* ---------- actions sur la sélection ---------- */
function supprime(){ const s=scope(), g=s.g; if(s.ro) return; if(selL!==null&&g.links[selL]){ g.links.splice(selL,1); selL=null; } else if(sel.size){ for(const id of sel){ if(s.top&&g.nodes[id]&&g.nodes[id].t==='sortie'&&Object.values(g.nodes).filter(n=>n.t==='sortie').length<2) continue;   /* la dernière Sortie ne se supprime pas */ delete g.nodes[id]; } g.links=(g.links||[]).filter(l=>has(g.nodes,l[0])&&has(g.nodes,l[2])); sel.clear(); } else return; valide(); noeuds(); inspecteur(); }
function duplique(){ const s=scope(), g=s.g; if(s.ro||!sel.size) return; const map={}; for(const id of sel){ const nd=clone(g.nodes[id]); if(nd.t==='sortie') continue; nd.x=(nd.x||0)+30; nd.y=(nd.y||0)+30; if(nd.t==='sortieG'){ let i=1, o='v'; const pris=new Set(Object.values(g.nodes).filter(n=>n.t==='sortieG').map(n=>(n.o&&n.o.id)||'v')); while(pris.has(o)) o='v'+(++i); nd.o={ id:o }; } const n2=idNeuf(g,nd); g.nodes[n2]=nd; map[id]=n2; }
  for(const l of (g.links||[]).slice()) if(map[l[2]]) g.links.push([map[l[0]]||l[0],l[1],map[l[2]],l[3]]); sel=new Set(Object.values(map)); valide(); noeuds(); inspecteur(); }
/* réunir la sélection en un combo : les fils qui traversent la frontière deviennent ses entrées et ses sorties */
function groupe(){ const s=scope(), g=s.g; if(s.ro||!def) return; const S=[...sel].filter(id=>g.nodes[id]&&g.nodes[id].t!=='sortie'&&g.nodes[id].t!=='sortieG'); if(!S.length){ alert('Sélectionne d\'abord les nœuds à réunir (Maj+clic pour en prendre plusieurs).\nLa Sortie ne se met pas dans un combo.'); return; }
  const dans=new Set(S), inner={ ins:[], outs:[], nodes:{}, links:[] }, gn={ t:'grp', nom:'Combo', v:{}, g:inner }; let x0=1e9, y0=1e9, x1=-1e9, sx=0, sy=0; for(const id of S){ const nd=g.nodes[id]; x0=Math.min(x0,nd.x||0); y0=Math.min(y0,nd.y||0); x1=Math.max(x1,nd.x||0); sx+=nd.x||0; sy+=nd.y||0; }
  for(const id of S){ const nd=g.nodes[id]; inner.nodes[id]=nd; nd.x=(nd.x||0)-x0+60; nd.y=(nd.y||0)-y0+60; delete g.nodes[id]; } gn.x=Math.round(sx/S.length); gn.y=Math.round(sy/S.length); const gid=idNeuf(g,gn), ext=[], vus={}; let ne=0, ns=0;
  const entree=(nom,t,defv)=>{ const id='e'+(++ne), p={ id, nom, t }; if(t==='n') p.def=typeof defv==='number'?defv:0; else p.def=typeof defv==='string'?defv:'#ffffff'; inner.ins.push(p); return id; };
  for(const l of g.links||[]){ const a=dans.has(l[0]), b=dans.has(l[2]);
    if(a&&b) inner.links.push(l);
    else if(!a&&b){ const key=l[0]+'>'+l[1]; if(!vus[key]){ const src=g.nodes[l[0]], o=src&&outs(src).find(x=>x.id===l[1]), d=ins(inner.nodes[l[2]]).find(x=>x.id===l[3]); vus[key]=entree(d?d.nom:l[3],o&&o.t==='c'?'c':'n',d&&d.def); ext.push([l[0],l[1],gid,vus[key]]); } inner.nodes[l[2]].v=inner.nodes[l[2]].v||{}; inner.nodes[l[2]].v[l[3]]={ in:vus[key] }; }
    else if(a&&!b){ const key='s:'+l[0]+'>'+l[1]; if(!vus[key]){ const sid=ns?'v'+(ns+1):'v', nid='sortie'+(++ns); inner.nodes[nid]={ t:'sortieG', o:{ id:sid }, x:x1-x0+320, y:60+70*(ns-1) }; inner.links.push([l[0],l[1],nid,'v']); vus[key]=sid; } ext.push([gid,vus[key],l[2],l[3]]); }
    else ext.push(l); }
  for(const id of S){ const nd=inner.nodes[id]; for(const k in nd.v||{}){ const v=nd.v[k]; if(v&&typeof v==='object'&&typeof v.in==='string'&&!inner.ins.some(p=>p.id===v.in)){ const key='p:'+v.in; if(!vus[key]){ const d=ins(nd).find(x=>x.id===k), pp=(s.top?def.ins:g.ins||[]).find(x=>x.id===v.in); vus[key]=entree(pp?pp.nom:(d?d.nom:k),d&&d.t==='c'?'c':'n',pp?pp.def:d&&d.def); gn.v[vus[key]]={ in:v.in }; } nd.v[k]={ in:vus[key] }; } } }
  if(!ns) inner.nodes.sortie1={ t:'sortieG', o:{ id:'v' }, x:x1-x0+320, y:60 };
  g.links=ext; g.nodes[gid]=gn; sel=new Set([gid]); selL=null; valide(); noeuds(); inspecteur(); }
/* défaire un combo : ses nœuds reviennent au niveau courant, rebranchés comme ils l'étaient */
function degroupe(gid){ const s=scope(), g=s.g, gn=g.nodes[gid]; if(s.ro||!gn||gn.t!=='grp') return; const inner=gn.g, map={}, vient={}; for(const l of g.links||[]) if(l[2]===gid) vient[l[3]]=[l[0],l[1]];
  for(const id in inner.nodes){ const nd=inner.nodes[id]; if(nd.t==='sortieG') continue; const c=clone(nd); c.x=(c.x||0)+(gn.x||0)-60; c.y=(c.y||0)+(gn.y||0)-60; const n2=has(g.nodes,id)?idNeuf(g,c):id; map[id]=n2; g.nodes[n2]=c; }
  const liens2=[]; for(const id in map){ const c=g.nodes[map[id]]; for(const k in c.v||{}){ const v=c.v[k]; if(!v||typeof v!=='object') continue; if(vient[v.in]){ liens2.push([vient[v.in][0],vient[v.in][1],map[id],k]); delete c.v[k]; } else if(gn.v&&has(gn.v,v.in)) c.v[k]=gn.v[v.in]; else { const p=(inner.ins||[]).find(x=>x.id===v.in); if(p&&p.def!==undefined) c.v[k]=p.def; else delete c.v[k]; } } }
  for(const l of inner.links||[]) if(map[l[0]]&&map[l[2]]) liens2.push([map[l[0]],l[1],map[l[2]],l[3]]);
  const sort={}; for(const id in inner.nodes){ const nd=inner.nodes[id]; if(nd.t!=='sortieG') continue; const l=(inner.links||[]).find(x=>x[2]===id&&x[3]==='v'); sort[(nd.o&&nd.o.id)||'v']=l&&map[l[0]]?[map[l[0]],l[1]]:null; }
  g.links=(g.links||[]).filter(l=>l[2]!==gid).map(l=>l[0]===gid?(sort[l[1]]?[sort[l[1]][0],sort[l[1]][1],l[2],l[3]]:null):l).filter(Boolean).concat(liens2); delete g.nodes[gid];
  /* les nœuds sortis du combo ne doivent pas recouvrir leurs voisins : si c'est le cas, le graphe est rangé (Ctrl+Z le défait) */
  const neufs=new Set(Object.values(map)), Bq=B(), touche=(a,b)=>Math.abs((a.x||0)-(b.x||0))<205&&(a.y||0)<(b.y||0)+G.haut(b,Bq)+10&&(b.y||0)<(a.y||0)+G.haut(a,Bq)+10; let gene=false;
  for(const i of neufs){ for(const j in g.nodes) if(!neufs.has(j)&&touche(g.nodes[i],g.nodes[j])){ gene=true; break; } if(gene) break; } if(gene) G.range(g,Bq,false);
  sel=new Set(Object.values(map)); selL=null; valide(); noeuds(); inspecteur(); }

/* ---------- le panneau de droite : réglages ---------- */
const champ=(lab,el,tip)=>{ const l=$('label','',lab); if(tip) l.title=tip; return [l,el]; };
function inspecteur(){ const p=q('gIns'); p.textContent=''; padFerme(); vizSale=true; if(!def) return; const s=scope(), g=s.g;
  if(soucis.errs.length){ p.append($('h5','','À corriger')); const D=soucis.det&&soucis.det.length?soucis.det:soucis.errs.map(m=>({ m })); D.slice(0,6).forEach(d=>{ const e=$('div','gErr','⚠ '+(d.n?'« '+d.n+' » : ':'')+d.m); if(d.p!==undefined){ e.title='Aller au nœud en cause'; e.onclick=()=>vaVers(d); } p.append(e); }); }
  else if(soucis.warns.length){ p.append($('h5','','À savoir')); for(const w of soucis.warns){ const e=$('div','gAvis','ⓘ '+w[0].toUpperCase()+w.slice(1)+'.'); p.append(e); } }
  if(sel.size===1){ const id=[...sel][0], nd=g.nodes[id]; if(nd) return fiche(p,s,id,nd); }
  if(sel.size>1){ p.append($('h4','',sel.size+' nœuds sélectionnés')); const b=$('div','gBt'), a=$('button','chip','Grouper en combo'), d=$('button','chip','Dupliquer'), x=$('button','chip gDanger','Supprimer'); a.title='Réunir ces nœuds en un seul, dans lequel on peut entrer (Ctrl+G)'; a.onclick=groupe; d.title='Ctrl+D'; d.onclick=duplique; x.title='Touche Suppr'; x.onclick=supprime; if(!s.ro) b.append(a,d,x); p.append(b); return; }
  if(selL!==null){ const l=g.links[selL], ta=l?typePrise(g,l[0],l[1],'out'):'nombre', tb=l?typePrise(g,l[2],l[3],'in'):'nombre', t=$('p'); p.append($('h4','','Fil sélectionné')); t.innerHTML='<i class="gTy" style="background:'+TC(ta)+'"></i>'+esc(TN(ta))+' &rarr; <i class="gTy" style="background:'+TC(tb)+'"></i>'+esc(TN(tb)); p.append(t);
    if(!G.branchable(ta,tb)) p.append($('div','gAvis','Ces deux types ne vont pas ensemble (fil en pointillés). Le calcul marche encore, par conversion, mais ce fil ne pourrait plus être tiré : passe par une brique de calcul ou de couleur.'));
    p.append($('p','','Touche Suppr pour l\'enlever, ou Y maintenu et glisser en travers pour le couper. On peut aussi tirer son extrémité, côté entrée, pour le rebrancher ailleurs.')); return; }
  if(s.top) proprietes(p); else combo(p,s); }
function fiche(p,s,id,nd){ const k=G.genre(nd,B()); p.append($('h4','',titre(nd))); if(!k){ p.append($('p','','Cette brique n\'existe pas ou plus dans ce mix. Supprime ce nœud (touche Suppr) ou remets la brique.')); return; }
  p.append($('p','',k.a?k.a.d:k.lib?((G.LIB[k.lib]||B()[k.lib]||{}).d||'Brique enregistrée.'):'Un combo : un nœud fait d\'autres nœuds.')); p.append(vizBloc(id,'gVi',240,100));   /* son visualiseur : ce qu'il sort, en direct */
  if(k.a&&has(PAD,nd.t)) pad(p,s,id,nd);
  if(nd.t==='prompt') promptUI(p,s,id,nd);
  if(nd.t==='grp'&&!s.ro){ const i=$('input'); i.type='text'; i.value=nd.nom||''; i.maxLength=24; i.onchange=()=>{ nd.nom=i.value.trim()||'Combo'; valide(); noeuds(); }; p.append(...champ('Nom du combo',i)); }
  if(nd.t==='sortieG'&&!s.ro){ const i=$('input'); i.type='text'; i.value=nd.nom||''; i.maxLength=24; i.placeholder=(nd.o&&nd.o.id)||'v'; i.onchange=()=>{ nd.nom=i.value.trim(); if(!nd.nom) delete nd.nom; valide(); }; p.append(...champ('Nom affiché de cette sortie',i,'Le nom lu sur le nœud du combo, au niveau du dessus')); }
  const b=$('div','gBt'); if(k.g){ const e=$('button','chip','Entrer ▸'); e.title='Voir ce qui compose ce nœud (double-clic)'; e.onclick=()=>entre(id); b.append(e); }
  if(nd.t==='grp'&&!s.ro){ const d=$('button','chip','Dégrouper'), m=$('button','chip','Enregistrer comme brique'); d.title='Défaire ce combo : ses nœuds reviennent ici, rebranchés (Ctrl+Maj+G)'; d.onclick=()=>degroupe(id); m.title='Ranger ce combo dans « Mes briques » : il devient réutilisable dans toutes les animations de ce mix'; m.onclick=()=>enBrique(id,nd); b.append(d,m); }
  if(k.lib&&!s.ro){ const m=$('button','chip','Rendre modifiable'); m.title='Remplace ce nœud par une copie libre de la brique, modifiable ici (la brique d\'origine ne change pas)'; m.onclick=()=>{ nd.g=clone(k.g); nd.nom=nd.t; nd.t='grp'; valide(); noeuds(); inspecteur(); }; b.append(m); }
  if(!s.ro){ const d=$('button','chip','Dupliquer'), x=$('button','chip gDanger','Supprimer'); d.title='Ctrl+D'; d.onclick=duplique; x.title='Touche Suppr'; x.onclick=supprime; if(nd.t!=='sortie') b.append(d); b.append(x); } p.append(b);
  const pt=t=>'<i class="gTy" style="background:'+TC(t)+'"></i>', L=ins(nd); if(L.length){ p.append($('h5','','Entrées')); const u=$('p'); u.innerHTML=L.map(d=>{ const t=tyI(nd,d); return pt(t)+'<b>'+esc(d.nom||d.id)+'</b> · '+esc(TN(t))+(d.t!=='c'&&typeof d.min==='number'&&typeof d.max==='number'?', de '+d.min+' à '+d.max:''); }).join('<br>'); p.append(u); }
  { const O=outs(nd); if(O.length){ p.append($('h5','','Sorties')); const u=$('p'); u.innerHTML=O.map(o=>{ const t=tyO(nd,o); return pt(t)+'<b>'+esc(o.nom||o.id)+'</b> · '+esc(TN(t)); }).join('<br>'); p.append(u); } }
  if(k.a&&k.a.led) p.append($('p','','Cette brique donne une valeur différente selon la LED.')); }
/* ---------- la brique Prompt : son texte, son code, les noms de ses réglages, et le bouton qui envoie le texte à l'IA ---------- */
function promptUI(p,s,id,nd){ const o=nd.o=nd.o||{}, ta=$('textarea'); ta.value=o.texte||''; ta.maxLength=600; ta.rows=4; ta.disabled=s.ro; ta.placeholder='Ce que ce nœud doit faire, avec tes mots. Exemple : un rideau de lumière qui se déchire du sommet vers le bord.'; ta.onchange=()=>{ o.texte=ta.value.trim(); valide(); noeuds(); };
  p.append(...champ('Texte du prompt',ta,'Ce que l\'IA lit pour écrire le code de ce nœud'));
  const m=$('select'); m.disabled=s.ro; m.style.maxWidth='100%'; const L=[['','(à générer par l\'IA)']].concat(G.effets(cur).map(x=>[x,x])); if(o.fx&&!L.some(c=>c[0]===o.fx)) L.push([o.fx,o.fx+' (absent)']); for(const c of L){ const op=$('option','',c[1]); op.value=c[0]; if(c[0]===(o.fx||'')) op.selected=true; m.append(op); }
  m.onchange=()=>{ o.fx=m.value; valide(); noeuds(); inspecteur(); }; p.append(...champ('Code du nœud',m,'L\'effet écrit par l\'IA pour ce nœud. On peut aussi y mettre à la main un effet qui existe déjà.'));
  const nn=$('input'); nn.type='text'; nn.value=o.noms||''; nn.maxLength=120; nn.disabled=s.ro; nn.placeholder='Densité, Largeur'; nn.onchange=()=>{ o.noms=nn.value.trim(); valide(); noeuds(); inspecteur(); }; p.append(...champ('Noms des réglages 1 à 4',nn,'Séparés par des virgules : ils remplacent « Réglage 1 », « Réglage 2 »… sur le nœud et sur la timeline. Le code les lit dans p.pr1 à p.pr4.'));
  p.append($('p','','Sorties : la couleur que dessine le code, et un masque de 0 à 1. Pour un morph, branche le masque sur la « Dose » d\'un Mélange de couleurs réglé sur « fondu », entre deux images.'));
  if(s.ro) return; const b=$('div','gBt'), g=$('button','chip',o.fx?'Re-prompter l\'IA':'Générer avec l\'IA'); g.title='Envoie ce texte au prompteur : l\'IA écrit le code du nœud et l\'inscrit ici. L\'onglet GRAPH se ferme le temps de la demande.';
  g.onclick=()=>{ if(!(o.texte||'').trim()){ alert('Écris d\'abord le texte du prompt.'); return; } const pIn=document.getElementById('promptIn'); if(!pIn){ alert('Le prompteur n\'est pas disponible sur cette page.'); return; } const nom=cur, tx=o.texte.trim(), re=o.fx; ferme();
    pIn.value='[GRAPH · brique Prompt « '+id+' » de l\'animation « '+nom+' »] '+(re?'Réécris le code « '+re+' »':'Écris le code')+' de cette brique d\'après son texte : « '+tx+' »'; pIn.dispatchEvent(new Event('input',{ bubbles:true })); pIn.focus(); pIn.setSelectionRange(pIn.value.length,pIn.value.length); }; b.append(g); p.append(b); }
/* ---------- dessiner à la main sur le vrai dôme 2D : briques Direction, Point, Sélection et Trajet ----------
   Tant qu'un de ces nœuds est sélectionné, un calque transparent est posé sur le dôme de la page (vue 2D) : on y trace une flèche, on y pose un point,
   on y choisit des barres, on y dessine un chemin, et le dôme en dessous montre le résultat en direct.
   Direction et Point écrivent dans les entrées du nœud (ou dans le paramètre exposé qui les règle) ; Sélection et Trajet dans leur réglage. */
const PAD={ direction:"Sur le dôme : appuie au départ de la flèche, glisse jusqu'à la pointe. Ses deux bouts se déplacent aussi un par un.", point:"Sur le dôme : clique ou glisse pour poser le point.", selection:"Sur le dôme : clique ou glisse sur les barres pour les choisir, dans l'ordre voulu. Sur une barre déjà choisie, le geste enlève.", trajet:"Sur le dôme : dessine le chemin d'un seul geste, du départ à l'arrivée." };
let padO=null;
function padFerme(){ if(padO){ padO.c.remove(); padO=null; } }
const vue2D=()=>!(typeof view3d!=='undefined'&&view3d)&&!(typeof geoView!=='undefined'&&geoView)&&!(typeof cineOn!=='undefined'&&cineOn);
function pad(p,s,id,nd){ const kind=nd.t, S=G.S(), n=S.n, dome=document.getElementById('dome'), box=$('div','gPad'), bar=$('div','gPadT'), info=$('small'); if(!dome||!n) return;
  const c=$('canvas'), g=c.getContext('2d'); c.id='gphPad'; dome.parentElement.appendChild(c);
  /* de la forme (-1 à 1) aux points du dôme : la page dessine la LED k en (LED[k].x, LED[k].y), autour de CENTER et à l'échelle VIEW_SCALE */
  let k0=1, ox=0, oy=0; { let mx=0, my=0, mX=0, mY=0; for(let k=0;k<n;k++){ mx+=LED[k].x; my+=LED[k].y; mX+=S.X[k]; mY+=S.Y[k]; } mx/=n; my/=n; mX/=n; mY/=n; let a=0, b=0; for(let k=0;k<n;k++){ const dX=S.X[k]-mX, dY=S.Y[k]-mY; a+=dX*(LED[k].x-mx)+dY*(LED[k].y-my); b+=dX*dX+dY*dY; } k0=b?a/b:1; ox=mx-k0*mX; oy=my-k0*mY; }
  let lw=0, lh=0, ex=1, ey=1, dpr=1, vu=null; const PX=new Float32Array(n), PY=new Float32Array(n);   /* place de chaque LED sur le calque, en pixels d'écran */
  const ecX=x=>(CENTER.x+VIEW_SCALE*(x-CENTER.x))*ex, ecY=y=>(OFF+CENTER.y+VIEW_SCALE*(y-CENTER.y))*ey, X=x=>ecX(ox+k0*x), Y=y=>ecY(oy-k0*y);
  const taille=()=>{ const r=dome.getBoundingClientRect(), pr=dome.parentElement.getBoundingClientRect(), l=Math.round(r.left-pr.left), t=Math.round(r.top-pr.top); if(r.width===lw&&r.height===lh&&c._l===l&&c._t===t) return false; lw=r.width; lh=r.height; c._l=l; c._t=t; dpr=Math.min(2,window.devicePixelRatio||1);
    c.width=Math.max(1,Math.round(lw*dpr)); c.height=Math.max(1,Math.round(lh*dpr)); c.style.width=lw+'px'; c.style.height=lh+'px'; c.style.left=l+'px'; c.style.top=t+'px'; ex=lw/dome.width; ey=lh/dome.height; for(let k=0;k<n;k++){ PX[k]=ecX(LED[k].x); PY[k]=ecY(LED[k].y); } return true; };
  const parIn=k=>{ const v=nd.v&&nd.v[k]; return v&&typeof v==='object'?(s.top?def.ins:s.g.ins||[]).find(x=>x.id===v.in)||null:null; };
  const lie=k=>(s.g.links||[]).some(l=>l[2]===id&&l[3]===k), lis=(k,d)=>{ const v=nd.v&&nd.v[k]; if(typeof v==='number') return v; const P=parIn(k); return P&&typeof P.def==='number'?P.def:d; };
  const pose=(k,x)=>{ x=Math.round(Math.max(-1.5,Math.min(1.5,x))*1000)/1000; const P=parIn(k); if(P){ P.def=Math.max(typeof P.min==='number'?P.min:-1.5,Math.min(typeof P.max==='number'?P.max:1.5,x)); return; } nd.v=nd.v||{}; nd.v[k]=x; };
  const fige=s.ro||(kind==='direction'&&['x0','y0','x1','y1'].some(lie))||(kind==='point'&&['x','y'].some(lie));
  /* les deux bouts de chaque barre, pour dessiner et choisir les barres */
  const B0=new Int32Array(S.NB).fill(-1), B1=new Int32Array(S.NB).fill(-1); for(let k=0;k<n;k++){ const b=S.BI[k]; if(B0[b]<0) B0[b]=k; B1[b]=k; }
  let bars=kind==='selection'?String((nd.o&&nd.o.sel)||'').split(',').filter(x=>x!=='').map(Number).filter(b=>b>=0&&b<S.NB&&B0[b]>=0):[];
  let pts=kind==='trajet'?String(nd.o&&typeof nd.o.pts==='string'?nd.o.pts:G.NODES.trajet.opts[0].def).trim().split(/\s+/).map(x=>x.split(',').map(Number)).filter(x=>x.length===2&&isFinite(x[0])&&isFinite(x[1])):[];
  const fmt=P=>P.map(q=>(+q[0].toFixed(3))+','+(+q[1].toFixed(3))).join(' ');
  const dit2=()=>{ info.textContent=''; if(!vu){ info.append('Le dessin se fait sur le dôme en vue 2D. '); const b=$('button','chip','Passer en 2D'); b.onclick=()=>{ const x=document.getElementById('b2d'); if(x) x.click(); }; info.append(b); return; }
    info.textContent=fige?(s.ro?'Brique en lecture seule : le dessin ne se modifie pas ici.':'Une de ces entrées est reliée à un fil : c\'est lui qui la règle, elle ne se dessine plus ici. Débrancher le fil pour reprendre la main.'):PAD[kind]+(kind==='selection'?(bars.length?' '+bars.length+' barre'+(bars.length>1?'s':'')+' choisie'+(bars.length>1?'s':'')+'.':' Rien de choisi : toute la structure compte, dans l\'ordre des barres.'):kind==='trajet'?' '+pts.length+' points.':''); };
  const dessine=()=>{ g.setTransform(1,0,0,1,0,0); g.clearRect(0,0,c.width,c.height); g.setTransform(dpr,0,0,dpr,0,0); g.lineCap='round'; g.lineJoin='round'; g.shadowColor='#000'; g.shadowBlur=3;
    if(kind==='selection'){ bars.forEach((bb,i)=>{ const a=B0[bb], z=B1[bb]; g.strokeStyle='hsla('+(52-34*(bars.length>1?i/(bars.length-1):0))+',100%,60%,.9)'; g.lineWidth=3; g.beginPath(); g.moveTo(PX[a],PY[a]); g.lineTo(PX[z],PY[z]); g.stroke();
        if(bars.length<=80){ g.fillStyle='#fff'; g.font='600 10px system-ui,sans-serif'; g.textAlign='center'; g.textBaseline='middle'; g.fillText(String(i+1),(PX[a]+PX[z])/2,(PY[a]+PY[z])/2); } }); }
    else if(kind==='trajet'){ if(pts.length>1){ g.strokeStyle='#ffcf5a'; g.lineWidth=2.5; g.beginPath(); pts.forEach((q,i)=>{ if(i) g.lineTo(X(q[0]),Y(q[1])); else g.moveTo(X(q[0]),Y(q[1])); }); g.stroke(); }
      if(pts.length){ const a=pts[0], z=pts[pts.length-1]; g.fillStyle='#7fd69a'; g.beginPath(); g.arc(X(a[0]),Y(a[1]),5.5,0,7); g.fill(); g.fillStyle='#ffcf5a'; g.beginPath(); g.arc(X(z[0]),Y(z[1]),5.5,0,7); g.fill(); } }
    else if(kind==='point'){ const x=X(lis('x',0)), y=Y(lis('y',0)); g.strokeStyle='#ffcf5a'; g.lineWidth=2.5; g.beginPath(); g.arc(x,y,9,0,7); g.moveTo(x-16,y); g.lineTo(x+16,y); g.moveTo(x,y-16); g.lineTo(x,y+16); g.stroke(); }
    else { const x0=X(lis('x0',-.6)), y0=Y(lis('y0',0)), x1=X(lis('x1',.6)), y1=Y(lis('y1',0)), a=Math.atan2(y1-y0,x1-x0); g.strokeStyle='#ffcf5a'; g.fillStyle='#ffcf5a'; g.lineWidth=3; g.beginPath(); g.moveTo(x0,y0); g.lineTo(x1,y1); g.stroke();
      g.beginPath(); g.moveTo(x1,y1); g.lineTo(x1-17*Math.cos(a-.45),y1-17*Math.sin(a-.45)); g.lineTo(x1-17*Math.cos(a+.45),y1-17*Math.sin(a+.45)); g.closePath(); g.fill(); g.fillStyle='#7fd69a'; g.beginPath(); g.arc(x0,y0,6,0,7); g.fill(); } };
  /* la souris sur le calque : en pixels (u, v), et dans la forme (x à droite, y vers le haut) */
  const ou=e=>{ const r=c.getBoundingClientRect(), u=e.clientX-r.left, v=e.clientY-r.top; return { u, v, x:((u/ex-CENTER.x)/VIEW_SCALE+CENTER.x-ox)/k0, y:-((v/ey-OFF-CENTER.y)/VIEW_SCALE+CENTER.y-oy)/k0 }; };
  const barreA=m=>{ let bd=16*16, bk=-1; for(let k=0;k<n;k++){ const dx=PX[k]-m.u, dy=PY[k]-m.v, d=dx*dx+dy*dy; if(d<bd){ bd=d; bk=k; } } return bk<0?-1:S.BI[bk]; };
  const ecrit=()=>{ nd.o=nd.o||{}; if(kind==='selection') nd.o.sel=bars.join(','); else nd.o.pts=fmt(pts.length>120?pts.filter((_,i)=>i%Math.ceil(pts.length/120)===0):pts); };
  const fin=()=>{ valide(); noeuds(); dit2(); dessine(); };
  c.addEventListener('pointerdown',e=>{ if(e.button!==0||fige) return; e.preventDefault(); e.stopPropagation(); actif=true; const m=ou(e); let geste=null;
    if(kind==='point'){ geste=q=>{ pose('x',q.x); pose('y',q.y); }; }
    else if(kind==='direction'){ const av=['x0','y0','x1','y1'].map((k,i)=>lis(k,[-.6,0,.6,0][i])); let h=Math.hypot(m.u-X(av[2]),m.v-Y(av[3]))<15?1:Math.hypot(m.u-X(av[0]),m.v-Y(av[1]))<15?0:2; if(h===2){ pose('x0',m.x); pose('y0',m.y); h=1; }
      geste=(q,leve)=>{ pose(h?'x1':'x0',q.x); pose(h?'y1':'y0',q.y); if(leve&&Math.hypot(lis('x1',0)-lis('x0',0),lis('y1',0)-lis('y0',0))<.04){ ['x0','y0','x1','y1'].forEach((k,i)=>pose(k,av[i])); } }; }   /* un simple clic ne fait pas une flèche : on garde celle d'avant */
    else if(kind==='selection'){ let enleve=null, der=null; geste=q=>{ const pas=der?Math.ceil(Math.hypot(q.u-der.u,q.v-der.v)/6):1, d0=der||q; der=q;   /* un geste rapide ne saute aucune barre : on suit le trait tous les 6 pixels */
        for(let j=1;j<=pas;j++){ const b=barreA({ u:d0.u+(q.u-d0.u)*j/pas, v:d0.v+(q.v-d0.v)*j/pas }); if(b<0) continue; const i=bars.indexOf(b); if(enleve===null) enleve=i>=0;   /* la première barre touchée décide : on ajoute, ou on enlève */
          if(enleve){ if(i>=0) bars.splice(i,1); } else if(i<0) bars.push(b); } ecrit(); }; }
    else { const av=pts.slice(); let du=null; pts=[]; geste=(q,leve)=>{ if(!du||Math.hypot(q.u-du.u,q.v-du.v)>5){ pts.push([q.x,q.y]); du=q; }
        if(leve){ if(pts.length<2) pts=av; else if(pts.length>48){ const D=[0]; for(let i=1;i<pts.length;i++) D.push(D[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1])); const o=[]; let j=0; for(let i=0;i<48;i++){ const d2=D[D.length-1]*i/47; while(j<pts.length-2&&D[j+1]<d2) j++; const u=D[j+1]>D[j]?(d2-D[j])/(D[j+1]-D[j]):0; o.push([pts[j][0]+(pts[j+1][0]-pts[j][0])*u,pts[j][1]+(pts[j+1][1]-pts[j][1])*u]); } pts=o; } } ecrit(); }; }
    geste(m,false); compile(); dit2(); dessine();
    suit(ev=>{ geste(ou(ev),false); compile(); dit2(); dessine(); },ev=>{ geste(ou(ev),true); fin(); }); });
  const bouton=(txt,tip,fn)=>{ const b=$('button','chip',txt); b.title=tip; b.onclick=fn; bar.append(b); };
  if(!fige){ if(kind==='selection'){ bouton('Vider','Ne plus rien choisir : toute la structure compte alors, dans l\'ordre des barres',()=>{ bars=[]; ecrit(); fin(); }); bouton('Inverser','Choisir les barres qui ne le sont pas',()=>{ const v=new Set(bars), o=[]; for(let b=0;b<S.NB;b++) if(B0[b]>=0&&!v.has(b)) o.push(b); bars=o; ecrit(); fin(); }); bouton('Retirer la dernière','Enlever la dernière barre choisie',()=>{ bars.pop(); ecrit(); fin(); }); }
    if(kind==='trajet') bouton('Inverser le sens','Le départ devient l\'arrivée',()=>{ pts.reverse(); ecrit(); fin(); });
    if(kind==='direction') bouton('Retourner','La flèche pointe dans l\'autre sens',()=>{ const a=[lis('x0',-.6),lis('y0',0),lis('x1',.6),lis('y1',0)]; pose('x0',a[2]); pose('y0',a[3]); pose('x1',a[0]); pose('y1',a[1]); fin(); });
    if(kind==='point') bouton('Au centre','Remettre le point au centre',()=>{ pose('x',0); pose('y',0); fin(); }); }
  /* à chaque image : le calque suit la vue (2D seulement) et la taille du dôme */
  padO={ c, suit(){ const ok=vue2D(); if(ok!==vu){ vu=ok; c.style.display=ok?'block':'none'; dit2(); } if(ok&&taille()) dessine(); } };
  box.append(bar,info); p.append(box); padO.suit(); dessine(); }

/* rien de sélectionné, au premier niveau : la fiche de l'animation */
let rangOuvert=false;
function proprietes(p){ p.append($('h4','',cur)); const d=$('textarea'); d.value=def.d||''; d.maxLength=240; d.rows=2; d.placeholder='Une phrase qui dit ce que fait l\'animation'; d.onchange=()=>{ def.d=d.value.trim(); valide(); inspecteur(); }; p.append(...champ('Description (une phrase, obligatoire)',d,'Elle s\'affiche au survol de l\'animation dans le journal et dans EVENT BANK'));
  const l2=$('div','gL2'), a=$('div'), b=$('div'), sp=$('input'), tl=$('input'); sp.type=tl.type='number'; sp.min=.1; sp.max=600; sp.step=.1; sp.value=def.span||4; tl.min=0; tl.max=20; tl.step=.1; tl.value=typeof def.tail==='number'?def.tail:.3; sp.onchange=()=>{ def.span=Math.min(600,Math.max(.1,+sp.value||4)); valide(); tDeb=performance.now(); }; tl.onchange=()=>{ def.tail=Math.min(20,Math.max(0,+tl.value||0)); valide(); };
  a.append(...champ('Durée (s)',sp,'Durée de l\'animation quand on la pose sur la timeline ; on l\'étire ensuite avec sa poignée')); b.append(...champ('Traîne (s)',tl,'Temps laissé après la durée pour que la lumière finisse de s\'éteindre')); l2.append(a,b); p.append(l2);
  /* le rangement (thèmes et formes) tient dans un menu replié par défaut : son titre dit déjà où l'animation est rangée (demande de l'auteur, 1er janv. 2027) */
  const rg=$('details','gRang'), rs=$('summary'), dit=k=>(def[k]||[]).join(', ')||'?'; rg.open=rangOuvert; rg.ontoggle=()=>{ rangOuvert=rg.open; }; rs.textContent='Rangement dans EVENT BANK : '+dit('cat')+' · '+dit('forme'); rs.title='Thèmes et formes sous lesquels cette animation est rangée dans EVENT BANK. Cliquer pour les choisir.'; rg.append(rs); p.append(rg);
  const puces=(lab,L,cle,tip)=>{ const l=$('label','',lab); l.title=tip; rg.append(l); const c=$('div','gCh'); for(const x of L){ const ch=$('button','chip'+((def[cle]||[]).includes(x)?' on':''),x); ch.onclick=()=>{ const A=new Set(def[cle]||[]); A.has(x)?A.delete(x):A.add(x); def[cle]=L.filter(y=>A.has(y)); valide(); inspecteur(); }; c.append(ch); } rg.append(c); };
  puces('Thèmes',G.THEMES,'cat','Dans quelles listes de thèmes ranger cette animation ; sans thème, elle va dans « ? »'); puces('Formes',G.FORMES,'forme','Quelle forme elle dessine ; sans forme, elle va dans « ? »');
  p.append($('h5','','Paramètres exposés')); if(!def.ins.length) p.append($('p','','Aucun pour l\'instant. Survole une entrée d\'un nœud et clique ◇ : le réglage devient un paramètre de l\'animation. Seuls ces paramètres s\'animent sur la timeline.'));
  const util=JSON.stringify(def.nodes); def.ins.forEach((pa,i)=>{ const orph=!util.includes('"in":'+JSON.stringify(pa.id)), bx=$('div','gPar'+(orph?' orph':'')), l1=$('div','gP1'), nm=$('input'), x=$('button','chip gDanger','×'); nm.type='text'; nm.value=pa.nom||pa.id; nm.maxLength=28; nm.title='Nom du paramètre, tel qu\'il apparaît sur la timeline'+(orph?'\n\nCe paramètre n\'est relié à aucun nœud : il ne fait rien.':''); nm.onchange=()=>{ pa.nom=nm.value.trim()||pa.id; valide(); noeuds(); };
    x.title='Supprimer ce paramètre (les réglages qui lui étaient liés gardent sa valeur par défaut)'; x.onclick=()=>{ for(const id in def.nodes){ const nd=def.nodes[id]; for(const k in nd.v||{}){ const v=nd.v[k]; if(v&&typeof v==='object'&&v.in===pa.id) nd.v[k]=pa.def; } } def.ins.splice(i,1); valide(); noeuds(); inspecteur(); };
    l1.append(nm,x); const l3=$('div','gP2'); for(const [cle,lab,tip] of [['def','défaut','Valeur quand aucune clé n\'est posée sur la timeline'],['min','mini','Plus petite valeur possible'],['max','maxi','Plus grande valeur possible'],['pas','pas','Finesse du réglage']]){ const c=$('div'), inp=$('input'); inp.type='number'; inp.step='any'; inp.value=pa[cle]??(cle==='pas'?.01:0); inp.title=tip;
      inp.onchange=()=>{ let v=+inp.value; if(inp.value===''||!isFinite(v)) v=pa[cle]; pa[cle]=v; if(pa.min>=pa.max){ if(cle==='min') pa.max=pa.min+1; else pa.min=pa.max-1; } pa.def=Math.min(pa.max,Math.max(pa.min,pa.def)); if(!(pa.pas>0)) pa.pas=.01; valide(); inspecteur(); }; c.append($('label','',lab),inp); l3.append(c); } bx.append(l1,l3); p.append(bx); });
  }   /* la suite (« l'animation est rangée dans EVENT BANK… ») se lit au survol du bouton « + Poser sur la timeline » (demande de l'auteur, 1er janv. 2027) */
/* rien de sélectionné, dans un combo : ses entrées */
function combo(p,s){ p.append($('h4','',s.noms[s.noms.length-1]),$('p','',s.ro?'Brique enregistrée, en lecture seule. « Rendre modifiable ici » en fait une copie libre.':'Tu es dans un combo. Ses sorties sont les nœuds « Sortie du combo ». Ses entrées se créent en cliquant ◇ sur une entrée d\'un nœud.'));
  const L=s.g.ins||[]; p.append($('h5','','Entrées du combo')); if(!L.length) p.append($('p','','Aucune.'));
  L.forEach((pa,i)=>{ const bx=$('div','gPar'), l1=$('div','gP1'), nm=$('input'); nm.type='text'; nm.value=pa.nom||pa.id; nm.maxLength=28; nm.disabled=s.ro; nm.onchange=()=>{ pa.nom=nm.value.trim()||pa.id; valide(); }; l1.append(nm,$('span','',pa.t==='c'?'couleur':'nombre'));
    if(!s.ro){ const x=$('button','chip gDanger','×'); x.title='Supprimer cette entrée du combo'; x.onclick=()=>{ for(const id in s.g.nodes){ const nd=s.g.nodes[id]; for(const k in nd.v||{}){ const v=nd.v[k]; if(v&&typeof v==='object'&&v.in===pa.id){ if(pa.def!==undefined) nd.v[k]=pa.def; else delete nd.v[k]; } } } L.splice(i,1); valide(); noeuds(); inspecteur(); }; l1.append(x); } bx.append(l1); p.append(bx); }); }
function enBrique(id,nd){ dialogue('Enregistrer comme brique',[{ id:'nom', lab:'Nom de la brique (18 caractères au plus)', val:nd.nom&&nd.nom!=='Combo'?nd.nom:'', max:18 },{ id:'d', lab:'Ce qu\'elle fait, en une phrase', val:'', max:200 }],v=>{ const nom=v.nom.trim(), dej=has(B(),nom); if(dej&&!confirm('Une brique « '+nom+' » existe déjà dans ce mix : la remplacer ?\nToutes les animations qui l\'emploient changeront.')) return 'Choisis un autre nom.'; if(dej) G.supprimeBrique(nom);
    const e=G.ecrisBrique(nom,{ d:v.d.trim()||'Brique du mix.', g:clone(nd.g) }); if(e) return e[0].toUpperCase()+e.slice(1)+'.'; delete nd.g; delete nd.nom; nd.t=nom; valide(); tout(); return ''; },'Enregistrer'); }

/* ---------- petites fenêtres ---------- */
function fermeDlg(){ const d=document.getElementById('gphDlg'); if(d) d.remove(); }
function dialogue(titre2,champs,ok,bouton,extra){ fermeDlg(); const w=$('div'); w.id='gphDlg'; const d=$('div','gD'); d.append($('h3','',titre2)); const V={};
  for(const c of champs){ const i=$('input'); i.type='text'; i.value=c.val||''; if(c.max) i.maxLength=c.max; V[c.id]=i; d.append($('label','',c.lab),i); } if(extra) extra(d);
  const m=$('div','gDm'), b=$('div','gDb'), an=$('button','chip','Annuler'), go=$('button','chip',bouton||'OK'); go.style.cssText='background:#ffcf5a;color:#111;border-color:#ffcf5a'; an.onclick=fermeDlg;
  const fin=()=>{ const o={}; for(const k in V) o[k]=V[k].value; const e=ok(o); if(e) m.textContent='⚠ '+e; else fermeDlg(); }; go.onclick=fin; w.addEventListener('keydown',e=>{ e.stopPropagation(); if(e.key==='Enter') fin(); if(e.key==='Escape') fermeDlg(); }); b.append(an,go); d.append(m,b); w.append(d); w.addEventListener('pointerdown',e=>{ if(e.target===w) fermeDlg(); }); document.body.append(w); const f=d.querySelector('input'); if(f){ f.focus(); f.select(); } }
const maj=e=>e[0].toUpperCase()+e.slice(1)+'.';
/* un nom libre proposé pour la copie d'un effet de la bibliothèque (18 caractères au plus, « G » pour graphe) */
const nomAuto=k=>G.nomAuto(k);
function nouvelle(){ let choix='Vide', bib=false; dialogue('Nouvelle animation',[{ id:'nom', lab:'Nom (18 caractères au plus)', val:'', max:18 }],v=>{ const nom=v.nom.trim(), e=G.nomLibre(nom); if(e) return maj(e); const dd=bib?G.biblio(choix):clone(G.MODELES[choix]); if(!dd) return 'Modèle introuvable.'; if(!bib&&choix==='Vide') dd.d=''; if(bib) dd.de=choix.replace(/ \(event\)$/,'');   /* « de » : l'effet d'origine, pour que son bouton « Graphe » d'EVENT BANK rouvre cette version */ G.ecris(nom,dd,{ brouillon:true }); if(!has(G.etat.graphs,nom)) return 'Création impossible.'; if(!on) ouvre(nom); else charge(nom); return ''; },'Créer',d=>{ d.classList.add('large'); const champ=d.querySelector('input'), zone=$('div','gChoix'); champ.addEventListener('input',()=>{ champ._auto=0; });
    const carte=(gm,k,titre2,texte,b,fid,tip)=>{ const c=$('div',!b&&k===choix?'on':''), h=$('b','',titre2); if(fid){ const m=$('em',fid==='fidèle'?'':'p',fid); h.append(m); } c.append(h,$('small','',texte)); if(tip) c.title=tip;
      c.onclick=()=>{ choix=k; bib=b; zone.querySelectorAll('.gMod div').forEach(x=>x.classList.toggle('on',x===c)); if(b&&(!champ.value.trim()||champ._auto)){ champ.value=nomAuto(k); champ._auto=1; } }; gm.append(c); };
    const zM=$('div'), zB=$('div'), ong=$('div','gCh'), oM=$('button','chip on','Modèles ('+Object.keys(G.MODELES).length+')'), oB=$('button','chip','Bibliothèque convertie ('+Object.keys(G.BIBLIO||{}).length+')'), montre=b=>{ zM.hidden=b; zB.hidden=!b; oM.classList.toggle('on',!b); oB.classList.toggle('on',b); zone.scrollTop=0; };
    oM.title='Des animations simples pour partir de quelque chose, dont quatre à dessiner à la main sur le dôme'; oB.title='Les effets déjà écrits dans l\'outil, réécrits en nœuds : même rendu, mais ouverts, modifiables et animables. L\'effet d\'origine ne change pas : on en fait ici une copie.'; oM.onclick=()=>montre(false); oB.onclick=()=>montre(true); ong.append(oM,oB); zB.hidden=true; zone.append(zM,zB);
    const gm=$('div','gMod'); for(const k in G.MODELES) carte(gm,k,k==='Vide'?'Rien (graphe vide)':k,k==='Vide'?'Seulement la Sortie : tout est à construire.':G.MODELES[k].d,false); zM.append(gm);
    const par={}; for(const k in G.BIBLIO||{}){ const t=G.BIBLIO[k].def.cat[0]||'?'; (par[t]=par[t]||[]).push(k); }
    for(const t of G.THEMES){ if(!par[t]) continue; zB.append($('h6','',t)); const g2=$('div','gMod');
      for(const k of par[t]){ const e=G.BIBLIO[k]; carte(g2,k,k,e.def.d,true,e.fid,(e.fid==='fidèle'?'Même rendu que l\'effet d\'origine.':'Très proche de l\'effet d\'origine. '+(e.note||''))+'\nParamètres animables sur la timeline : '+e.def.ins.map(x=>x.nom).join(', ')+'.'); } zB.append(g2); }
    d.append($('label','','Partir de'),ong,zone); }); }
const posees=nom=>{ try{ return EV.filter(e=>e.name===nom||(e.fx||[]).some(f=>f.n===nom)).length; }catch(e){ return 0; } };
q('gNew').onclick=nouvelle;
q('gDup').onclick=()=>{ if(!def) return; dialogue('Dupliquer « '+cur+' »',[{ id:'nom', lab:'Nom de la copie (18 caractères au plus)', val:(cur+' 2').slice(0,18), max:18 }],v=>{ const nom=v.nom.trim(), e=G.nomLibre(nom); if(e) return maj(e); G.ecris(nom,clone(def),{ brouillon:true }); charge(nom); return ''; },'Dupliquer'); };
q('gRen').onclick=()=>{ if(!def) return; const n=posees(cur); if(n){ alert('« '+cur+' » est posée '+n+' fois sur la timeline : la renommer casserait ces animations.\n\nPour un autre nom, duplique-la.'); return; } dialogue('Renommer « '+cur+' »',[{ id:'nom', lab:'Nouveau nom (18 caractères au plus)', val:cur, max:18 }],v=>{ const nom=v.nom.trim(), e=G.renomme(cur,nom); if(e) return maj(e); cur=nom; bankSale=true; tout(); return ''; },'Renommer'); };
q('gDel').onclick=()=>{ if(!def) return; const n=posees(cur); if(!confirm('Supprimer l\'animation « '+cur+' » de ce mix ?'+(n?'\n\nAttention : elle est posée '+n+' fois sur la timeline, où elle ne s\'allumera plus.':''))) return; const nom=cur; cur=null; def=null; bankSale=true; G.supprime(nom); ouvre(); };
q('gSel').onchange=e=>charge(e.target.value);
q('gUndo').onclick=()=>annule(-1); q('gRedo').onclick=()=>annule(1); q('gGrp').onclick=groupe; q('gCadre').onclick=cadre; q('gRange').onclick=()=>{ const s=scope(); if(!def||s.ro) return; G.range(s.g,B(),false); valide(); noeuds(); cadre(); };
q('gPose').onclick=()=>{ if(!def) return; if(soucis.errs.length){ alert('Cette animation a encore '+soucis.errs.length+' problème(s) : elle ne peut pas être posée.\n\n'+soucis.errs.slice(0,4).join('\n')); return; } const e=G.pose(cur); if(e){ const b=q('gPose'), t=b.textContent; b.textContent='✓ posée à '+mmss(e.on); setTimeout(()=>{ b.textContent=t; },1800); } };
q('gIA').onclick=()=>{ const pIn=document.getElementById('promptIn'); if(!pIn){ alert('Le prompteur n\'est pas disponible sur cette page.'); return; } const nom=cur; ferme(); pIn.value=nom?'[GRAPH · animation nodale « '+nom+' »] Modifie ce graphe de la manière suivante : ':'[GRAPH] Crée une animation nodale qui '; pIn.dispatchEvent(new Event('input',{ bubbles:true })); pIn.focus(); pIn.setSelectionRange(pIn.value.length,pIn.value.length); };

/* ---------- clavier (seulement quand l'onglet est ouvert, après un clic dans le graphe, et qu'on n'écrit pas dans un champ) ---------- */
addEventListener('keydown',e=>{ if(!on||!actif||!def||document.getElementById('gphDlg')) return; const tg=e.target, enChamp=(tg.tagName==='INPUT'&&!/^(checkbox|range|button|color)$/.test(tg.type))||tg.tagName==='SELECT'||tg.tagName==='TEXTAREA'; if(enChamp){ if(e.key==='Enter'&&tg.tagName==='INPUT') tg.blur(); return; }
  const c=e.ctrlKey||e.metaKey, k=e.key.toLowerCase(); let pris=true;
  if(k==='y'&&!c&&!e.altKey){ if(!scope().ro) cisOn(true); e.preventDefault(); e.stopImmediatePropagation(); return; }   /* Y maintenu : les ciseaux (glisser en travers des fils) */
  if(k==='delete'||k==='backspace') supprime(); else if(c&&k==='z'&&!e.shiftKey) annule(-1); else if(c&&(k==='y'||(k==='z'&&e.shiftKey))) annule(1); else if(c&&k==='d') duplique(); else if(c&&k==='g'&&!e.shiftKey) groupe(); else if(c&&k==='g'&&e.shiftKey){ if(sel.size===1) degroupe([...sel][0]); }
  else if(k==='escape'){ if(sel.size||selL!==null){ sel.clear(); selL=null; noeuds(); inspecteur(); } else if(path.length){ path.pop(); compile(); tout(); cadre(); } else pris=false; } else pris=false;
  if(pris){ e.preventDefault(); e.stopImmediatePropagation(); } },true);

/* ---------- le visualiseur : c'est le vrai dôme de la page (2D, 3D, Cinematic) qui montre l'animation qu'on fabrique ----------
   renderDome (show.template.html) lit G.viseur à chaque image. « Seule » : l'animation en boucle sur fond noir. « Sur le mix » : elle s'ajoute au mix, à l'instant de lecture.
   « Nœud sélectionné » montre ce que sort la brique sélectionnée (en gris pour un nombre), toujours seule : c'est ainsi qu'on comprend ce que fait chaque nœud. */
const visT=vis.querySelector('#gphVisT'), dit=t=>{ if(visT._t!==t){ visT._t=t; visT.textContent=t; } };
const viseur={ get seule(){ return mode==='seule'||(voirNoeud&&sel.size===1); },
  rend(t,f,act){ if(!prog||!prog.fn){ dit('Aperçu indisponible tant qu\'il reste un problème à corriger.'); return; }
    const sp=def.span||4, tot=sp+(typeof def.tail==='number'?def.tail:.3), tl=tLoc(tot), tap=voirNoeud&&sel.size===1, seule=this.seule;
    if(!seule&&act.some(a=>a.fx&&a.fx.n===cur&&a.w>.02)){ dit('« '+cur+' » est posée à cet instant : c\'est elle qu\'on voit, dans le mix.'); return; }
    G.apercu(prog,tl,sp,prog.ins.map(p=>p.def),au.paused?t+tl:t);
    dit((tap?'Sortie du nœud sélectionné':seule?(hor.joue?'Animation seule, en boucle':'Animation seule, en pause'):'Animation ajoutée au mix')+' · '+tl.toFixed(1)+' / '+tot.toFixed(1)+' s'); } };
Object.defineProperty(G,'viseur',{ configurable:true, get:()=>(on&&def?viseur:null) });
/* ---------- la timeline de l'animation (demande de l'auteur, 31 déc. 2026) ----------
   En « Seule » (et « Nœud sélectionné »), la timeline de la page devient celle de l'animation ouverte : sa durée, sa traîne, et la tête de lecture qui boucle.
   Clic ou glisser : se placer dans l'animation ; bouton à gauche : pause ou lecture de la boucle. « Sur le mix » rend la timeline du mix. drawTL (show.template.html) lit G.tlAnim à chaque image. */
const hor={ t:0, joue:true, vu:performance.now(), deb:null, pris:false }, TLG=44;   /* TLG : largeur réservée au bouton pause / lecture */
function tLoc(tot){ const n=performance.now(); if(hor.deb!==tDeb){ hor.deb=tDeb; hor.t=0; } else if(hor.joue&&!hor.pris) hor.t+=(n-hor.vu)/1000; hor.vu=n; if(!(hor.t>=0)) hor.t=0; if(hor.t>=tot) hor.t%=tot; return hor.t; }
const totDe=()=>{ const sp=def.span||4; return [sp,sp+(typeof def.tail==='number'?def.tail:.3)]; };
const tlAnim={
  dessine(c,w,h){ const [sp,tot]=totDe(), t=tLoc(tot), x=v=>TLG+(w-TLG-12)*v/tot, y0=26, y1=h-22, pas=tot>40?10:tot>16?5:tot>8?2:tot>3?1:.5, my=(y0+y1)/2;
    c.save(); c.setTransform(1,0,0,1,0,0); c.clearRect(0,0,w,h); c.fillStyle='#000'; c.fillRect(0,0,w,h);
    c.fillStyle='#14251d'; c.fillRect(x(0),y0,x(sp)-x(0),y1-y0); c.fillStyle='#15151d'; c.fillRect(x(sp),y0,x(tot)-x(sp),y1-y0);
    c.font='600 11px system-ui,sans-serif'; c.textBaseline='alphabetic'; c.textAlign='center';
    for(let s=0;s<=tot+1e-6;s+=pas){ c.fillStyle='#34343f'; c.fillRect(Math.round(x(s)),y0,1,y1-y0); c.fillStyle='#8f8fa2'; c.fillText((pas<1?s.toFixed(1):String(s)).replace('.',',')+' s',x(s),h-7); }
    c.textAlign='left'; c.fillStyle='#34e08a'; c.fillText('« '+cur+' » · timeline de l\'animation'+(hor.joue?', en boucle':', en pause'),x(0),16);
    c.fillStyle='#7fb89a'; c.fillText('durée',x(0)+6,y0+15); if(x(tot)-x(sp)>44){ c.fillStyle='#8f8fa2'; c.fillText('traîne',x(sp)+6,y0+15); }
    c.fillStyle='#fff'; c.fillRect(Math.round(x(t))-1,y0-5,2,y1-y0+10);
    c.fillStyle='#22222c'; c.beginPath(); c.arc(TLG/2-2,my,14,0,6.2832); c.fill(); c.fillStyle='#dcdce6'; if(hor.joue){ c.fillRect(TLG/2-7,my-6,4,12); c.fillRect(TLG/2-1,my-6,4,12); } else { c.beginPath(); c.moveTo(TLG/2-6,my-7); c.lineTo(TLG/2+6,my); c.lineTo(TLG/2-6,my+7); c.closePath(); c.fill(); }
    c.restore(); },
  prend(e,el){ const r=el.getBoundingClientRect(), k=r.width?el.width/r.width:1, tot=totDe()[1], X=ev=>(ev.clientX-r.left)*k; if(X(e)<TLG-6){ hor.joue=!hor.joue; return; }
    const va=ev=>{ hor.t=Math.min(tot-.001,Math.max(0,(X(ev)-TLG)/(el.width-TLG-12)*tot)); }, fin=()=>{ hor.pris=false; removeEventListener('pointermove',va,true); removeEventListener('pointerup',fin,true); removeEventListener('pointercancel',fin,true); };
    hor.pris=true; va(e); addEventListener('pointermove',va,true); addEventListener('pointerup',fin,true); addEventListener('pointercancel',fin,true); } };
Object.defineProperty(G,'tlAnim',{ configurable:true, get:()=>(on&&def&&viseur.seule?tlAnim:null) });
/* tant que la timeline est celle de l'animation, les gestes du mix (events, phases, menu) n'y répondent pas : ils agiraient sur ce qu'on ne voit pas */
for(const ty of ['pointerdown','dblclick','contextmenu']) addEventListener(ty,e=>{ if(!e.target||e.target.id!=='tl'||!G.tlAnim) return; e.stopImmediatePropagation(); e.preventDefault(); if(ty==='pointerdown'&&e.button===0) tlAnim.prend(e,e.target); },true);
/* à chaque image tant que l'onglet est ouvert : le calque de dessin suit le dôme (sa taille, sa vue) */
function boucle(){ if(!on) return; raf=requestAnimationFrame(boucle); if(padO) padO.suit(); if(!def) dit(''); try{ vizTic(); }catch(e){} }
addEventListener('resize',()=>{ if(on) liens(); });
})(window.GRAPH);
