#!/usr/bin/env node
/* ANIMADÔME : accès MCP local aux animations nodales (facultatif : tout se fait aussi à la souris dans l'onglet GRAPH).
   Un serveur MCP sur l'entrée / sortie standard, sans dépendance (Node 18 ou plus) : une IA locale y trouve des outils pour lire le
   langage de graphe, lister, vérifier, écrire et supprimer les animations et les briques d'un mix.
   Il écrit mixes/<mix>/graphs.json, le fichier de l'onglet GRAPH, avec la même vérification que la page (graph/moteur.js) :
   une animation invalide n'est jamais écrite. La page ouverte relit ce fichier toutes les 12 secondes.

   Brancher une IA :  node dome-preview/tools/mcp-animadome.js            (serveur MCP, transport stdio)
   Écrire la doc   :  node dome-preview/tools/mcp-animadome.js --doc      (imprime docs/graphes.md)
   Essai rapide    :  node dome-preview/tools/mcp-animadome.js --essai    (vérifie les modèles, n'écrit rien) */
'use strict';
const fs=require('fs'), path=require('path');
const ROOT=path.resolve(__dirname,'..'), MIXES=path.join(ROOT,'mixes');
for(const f of ['forme','briques','moteur','biblio']) require(path.join(ROOT,'graph',f+'.js'));
const G=globalThis.GRAPH, has=(o,k)=>!!o&&Object.prototype.hasOwnProperty.call(o,k), clone=o=>JSON.parse(JSON.stringify(o));

/* ---------- fichiers ---------- */
function dossier(mix){ if(typeof mix!=='string'||!/^[a-z0-9][a-z0-9_-]{0,39}$/.test(mix)) throw new Error('nom de mix invalide : donne le « slug » d\'un mix (voir lister_mixes)'); const d=path.join(MIXES,mix); if(!fs.existsSync(path.join(d,'mix.json'))) throw new Error('mix inconnu : '+mix+' (voir lister_mixes)'); return d; }
function lis(mix){ const f=path.join(dossier(mix),'graphs.json'); if(!fs.existsSync(f)) return { v:1, graphs:{}, briques:{} }; let o; try{ o=JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,'')); }catch(e){ throw new Error('graphs.json de ce mix est illisible ('+e.message+') : rien n\'est modifié, à réparer à la main'); }
  if(!o||typeof o!=='object'||Array.isArray(o)) o={}; if(!o.graphs||typeof o.graphs!=='object') o.graphs={}; if(!o.briques||typeof o.briques!=='object') o.briques={}; o.v=1; return o; }
function ecris(mix,etat){ const d=dossier(mix), f=path.join(d,'graphs.json');
  if(fs.existsSync(f)){ const b=path.join(d,'clean','backups','graphs-mcp'); fs.mkdirSync(b,{ recursive:true }); const n=new Date().toISOString().replace(/[-:T]/g,'').slice(0,14); fs.copyFileSync(f,path.join(b,'graphs-'+n+'.json'));   /* copie de l'état d'avant, 20 gardées */
    const L=fs.readdirSync(b).filter(x=>/^graphs-\d{14}\.json$/.test(x)).sort(); for(const x of L.slice(0,Math.max(0,L.length-20))) fs.unlinkSync(path.join(b,x)); }
  const tmp=f+'.tmp'; fs.writeFileSync(tmp,JSON.stringify(etat,null,1),'utf8'); fs.renameSync(tmp,f); }
/* noms déjà pris par un effet d'Animadôme : toute clé entre guillemets du moteur, des events et du fxmap du mix (large exprès : un refus de trop ne coûte qu'un autre nom) */
const pris={}; function nomsPris(mix){ if(pris[mix]) return pris[mix]; const S=new Set(), lit=f=>{ try{ const t=fs.readFileSync(f,'utf8'), re=/(['"])([^'"\n\\]{1,18})\1\s*:/g; let m; while((m=re.exec(t))) S.add(m[2]); }catch(e){} };
  lit(path.join(ROOT,'show.template.html')); try{ for(const x of fs.readdirSync(path.join(ROOT,'assets','events'))) if(x.endsWith('.js')) lit(path.join(ROOT,'assets','events',x)); }catch(e){} lit(path.join(MIXES,mix,'fxmap.js')); return pris[mix]=S; }
function nomLibre(mix,etat,nom,genre){ const e=G.nomOk(nom); if(e) return e; if(genre==='graphs'&&has(etat.briques,nom)) return 'une brique de ce mix porte déjà ce nom'; if(genre==='briques'&&has(etat.graphs,nom)) return 'une animation de ce mix porte déjà ce nom';
  if(has(G.NODES,nom)||has(G.LIB,nom)) return 'ce nom est celui d\'une brique de l\'outil'; if(!has(etat[genre],nom)&&nomsPris(mix).has(nom)) return 'ce nom est déjà celui d\'un effet d\'Animadôme : en choisir un autre'; return ''; }

/* ---------- ce que les outils répondent ---------- */
const params=def=>(Array.isArray(def.ins)?def.ins:[]).map(p=>({ id:p.id, nom:p.nom||p.id, defaut:p.def, mini:p.min, maxi:p.max }));
const typesDe=g=>{ const S=new Set(), tour=(x,n)=>{ if(!x||!x.nodes||n>8) return; for(const id in x.nodes){ const nd=x.nodes[id]; if(nd&&typeof nd.t==='string'){ S.add(nd.t); if(nd.g) tour(nd.g,n+1); } } }; tour(g,0); return [...S]; };
function bilan(def,briques){ G.synchro(def,briques);   /* les sorties des combos (« outs ») sont recalculées : une IA n'a pas à les écrire */ const r=G.check(def,{ briques }), t=typesDe(def); return { valide:r.ok, erreurs:r.errs, remarques:r.warns, parametres:params(def), suit_le_son:t.includes('son')||t.includes('rythme'), full_ia:t.includes('prompt'), briques_employees:t.filter(x=>x!=='sortie') }; }
function sources(mix){ const d=dossier(mix), o={ stems:[], sons_reconnus:[], toujours:G.SONS.filter(c=>!c[0].startsWith('stem:')).map(c=>c[0]), coups:G.COUPS.filter(c=>!c[0].startsWith('stem:')).map(c=>c[0]) };
  try{ const t=fs.readFileSync(path.join(d,'stems.js'),'utf8'); for(const k of ['drums','bass','vocals','other']) if(new RegExp('"'+k+'"\\s*:\\s*\\{').test(t)) o.stems.push('stem:'+k); }catch(e){}
  try{ const t=fs.readFileSync(path.join(d,'sons.js'),'utf8'), i=t.indexOf('{'), j=t.lastIndexOf('}'); const s=JSON.parse(t.slice(i,j+1)); o.sons_reconnus=Object.keys(s.niv||{}).map(k=>'sn:'+k); }catch(e){}
  o.note=o.stems.length?'Les stems existent : « Son » lit leur niveau, « Rythme » leurs attaques.':'Ce mix n\'a pas de stems : employer kick, hit, beat, mesure et les bandes du mix (bass, mid, high, rms, flux).'; return o; }

const OUTILS={
  guide:{ d:'À lire en premier. Le langage de graphe des animations nodales d\'Animadôme : format JSON, règles, exemples et la liste de toutes les briques (avec celles du mix si « mix » est donné).', p:{ mix:{ type:'string', description:'Facultatif : slug du mix, pour voir aussi ses briques enregistrées.' } }, r:[],
    f:a=>guide(a.mix?lis(a.mix).briques:null) },
  lister_mixes:{ d:'Les mix présents (slug et titre). Le slug sert aux autres outils.', p:{}, r:[],
    f:()=>fs.readdirSync(MIXES).filter(x=>fs.existsSync(path.join(MIXES,x,'mix.json'))).map(x=>{ let t=x; try{ t=JSON.parse(fs.readFileSync(path.join(MIXES,x,'mix.json'),'utf8').replace(/^\uFEFF/,'')).title||x; }catch(e){} return { mix:x, titre:t, animations_nodales:fs.existsSync(path.join(MIXES,x,'graphs.json'))?Object.keys(lis(x).graphs).length:0 }; }) },
  sources_son:{ d:'Les sources de son utilisables dans les briques « Son » et « Rythme » pour ce mix : stems présents, sons reconnus, bandes du mix, coups.', p:{ mix:{ type:'string' } }, r:['mix'], f:a=>sources(a.mix) },
  lister_animations:{ d:'Les animations nodales et les briques enregistrées d\'un mix, avec leur description, leurs paramètres exposés et leur validité.', p:{ mix:{ type:'string' } }, r:['mix'],
    f:a=>{ const e=lis(a.mix); return { animations:Object.keys(e.graphs).map(n=>{ const d=e.graphs[n], b=bilan(d,e.briques); return { nom:n, description:d.d||'', duree:d.span, themes:d.cat||[], formes:d.forme||[], valide:b.valide, erreurs:b.erreurs, parametres:b.parametres, suit_le_son:b.suit_le_son }; }), briques:Object.keys(e.briques).map(n=>({ nom:n, description:e.briques[n].d||'' })) }; } },
  lister_modeles:{ d:'Les graphes tout faits dont on peut partir : les modèles simples, et la bibliothèque convertie (les effets écrits dans l\'outil, réécrits en nœuds, avec leurs paramètres exposés). À lire avant d\'écrire un graphe de zéro.', p:{}, r:[],
    f:()=>({ modeles:Object.keys(G.MODELES).filter(k=>k!=='Vide').map(k=>({ nom:k, description:G.MODELES[k].d||'', parametres:(G.MODELES[k].ins||[]).map(x=>x.nom) })), bibliotheque_convertie:Object.keys(G.BIBLIO).map(k=>{ const e=G.BIBLIO[k]; return { nom:k, description:e.def.d||'', themes:e.def.cat||[], fidelite:e.fid+(e.note?' ('+e.note+')':''), parametres:e.def.ins.map(x=>x.nom) }; }) }) },
  lire_modele:{ d:'Le graphe complet (JSON) d\'un modèle ou d\'un effet de la bibliothèque convertie (noms donnés par lister_modeles) : à adapter, puis à écrire sous un NOUVEAU nom avec ecrire_animation. L\'effet d\'origine de l\'outil n\'est pas modifié.', p:{ nom:{ type:'string' } }, r:['nom'],
    f:a=>{ const d=has(G.BIBLIO,a.nom)?G.BIBLIO[a.nom].def:has(G.MODELES,a.nom)?G.MODELES[a.nom]:null; if(!d) throw new Error('modèle inconnu : '+a.nom+' (voir lister_modeles)'); return { nom:a.nom, definition:sansPlace(d) }; } },
  lire_animation:{ d:'Le graphe complet (JSON) d\'une animation nodale du mix, tel qu\'il est enregistré : à modifier puis à renvoyer avec ecrire_animation.', p:{ mix:{ type:'string' }, nom:{ type:'string' } }, r:['mix','nom'],
    f:a=>{ const e=lis(a.mix); if(!has(e.graphs,a.nom)) throw new Error('animation inconnue : '+a.nom+' (voir lister_animations)'); return { nom:a.nom, definition:e.graphs[a.nom] }; } },
  lire_brique:{ d:'Le graphe complet (JSON) d\'une brique enregistrée dans le mix ou d\'une brique-outil (Anneau, Rayons, Spirale, Balayage, Scintille, Respire).', p:{ mix:{ type:'string' }, nom:{ type:'string' } }, r:['mix','nom'],
    f:a=>{ const e=lis(a.mix), b=has(e.briques,a.nom)?e.briques[a.nom]:has(G.LIB,a.nom)?G.LIB[a.nom]:null; if(!b) throw new Error('brique inconnue : '+a.nom); return { nom:a.nom, description:b.d||'', graphe:b.g }; } },
  verifier_animation:{ d:'Vérifie un graphe SANS l\'écrire : structure, liens, essai à blanc. Rend les erreurs (à corriger) et les remarques. À appeler avant ecrire_animation tant qu\'il reste une erreur.', p:{ mix:{ type:'string' }, definition:{ type:'object', description:'Le graphe de l\'animation (voir guide).' } }, r:['mix','definition'],
    f:a=>bilan(a.definition,lis(a.mix).briques) },
  ecrire_animation:{ d:'Crée ou remplace une animation nodale du mix. Refusée si elle est invalide (rien n\'est alors écrit). Les positions des nœuds sont facultatives : sans elles le graphe est rangé automatiquement. Elle apparaît dans EVENT BANK et dans l\'onglet GRAPH, où l\'auteur peut la reprendre à la main.', p:{ mix:{ type:'string' }, nom:{ type:'string', description:'18 caractères au plus, unique.' }, definition:{ type:'object' }, remplacer:{ type:'boolean', description:'Obligatoire (true) pour remplacer une animation qui existe déjà.' } }, r:['mix','nom','definition'],
    f:a=>{ const e=lis(a.mix), n=nomLibre(a.mix,e,a.nom,'graphs'); if(n) throw new Error(n); if(has(e.graphs,a.nom)&&a.remplacer!==true) throw new Error('« '+a.nom+' » existe déjà : la lire d\'abord (lire_animation), puis renvoyer avec remplacer:true, ou choisir un autre nom');
      const def=clone(a.definition), b=bilan(def,e.briques); if(!b.valide) return Object.assign({ ecrite:false },b); if(G.sansPlace(def)) G.range(def,e.briques); const neuf=!has(e.graphs,a.nom); e.graphs[a.nom]=def; ecris(a.mix,e);
      return Object.assign({ ecrite:true, nouvelle:neuf, suite:'Elle est rangée dans EVENT BANK ('+((def.cat||[]).join(', ')||'liste « ? »')+'). C\'est l\'auteur qui la pose sur la timeline (glisser depuis EVENT BANK, ou « Poser sur la timeline » dans l\'onglet GRAPH).' },b); } },
  supprimer_animation:{ d:'Supprime une animation nodale du mix. Si elle est posée sur la timeline, elle ne s\'allumera plus : ne le faire que si l\'auteur le demande.', p:{ mix:{ type:'string' }, nom:{ type:'string' } }, r:['mix','nom'],
    f:a=>{ const e=lis(a.mix); if(!has(e.graphs,a.nom)) throw new Error('animation inconnue : '+a.nom); delete e.graphs[a.nom]; ecris(a.mix,e); return { supprimee:true }; } },
  ecrire_brique:{ d:'Enregistre une brique réutilisable dans le mix (« Mes briques ») : un combo, c\'est-à-dire un petit graphe avec ses entrées (ins) et ses nœuds « sortieG ». Refusée si une animation qui l\'emploie deviendrait invalide.', p:{ mix:{ type:'string' }, nom:{ type:'string' }, description:{ type:'string', description:'Ce que fait la brique, en une phrase.' }, graphe:{ type:'object', description:'{ ins:[…], nodes:{…}, links:[…] } avec au moins un nœud sortieG.' }, remplacer:{ type:'boolean' } }, r:['mix','nom','description','graphe'],
    f:a=>{ const e=lis(a.mix), n=nomLibre(a.mix,e,a.nom,'briques'); if(n) throw new Error(n); if(has(e.briques,a.nom)&&a.remplacer!==true) throw new Error('la brique « '+a.nom+' » existe déjà : remplacer:true pour l\'écraser');
      const g=clone(a.graphe); if(!g||typeof g!=='object'||!g.nodes) throw new Error('graphe absent ou sans nœuds'); if(!Array.isArray(g.ins)) g.ins=[]; if(!Array.isArray(g.links)) g.links=[];
      G.synchro(g,e.briques,true);   /* ses sorties, avec leur type : nombre ou couleur selon ce qui y est branché */ if(!g.outs||!g.outs.length) throw new Error('une brique doit contenir au moins un nœud sortieG (sa sortie)');
      const br=Object.assign({},e.briques,{ [a.nom]:{ d:String(a.description||'').trim()||'Brique du mix.', g } });
      /* essai : une animation minimale qui emploie la brique, puis toutes celles du mix qui l'emploient déjà */
      const essai={ d:'essai', span:4, nodes:{ b:{ t:a.nom }, s:{ t:'sortie' } }, links:[['b',g.outs[0].id,'s',g.outs[0].t==='c'?'couleur':'niveau']] }, r=G.check(essai,{ briques:br }); if(!r.ok) return { ecrite:false, erreurs:r.errs };
      const casse=Object.keys(e.graphs).filter(k=>G.check(e.graphs[k],{ briques:e.briques }).ok&&!G.check(e.graphs[k],{ briques:br }).ok); if(casse.length) return { ecrite:false, erreurs:['cette version casserait : '+casse.join(', ')] };
      if(G.sansPlace(g)) G.range(g,br); e.briques=br; ecris(a.mix,e); return { ecrite:true, sorties:g.outs.map(o=>o.id), entrees:g.ins.map(i=>i.id) }; } },
  supprimer_brique:{ d:'Supprime une brique enregistrée du mix. Refusée tant qu\'une animation l\'emploie.', p:{ mix:{ type:'string' }, nom:{ type:'string' } }, r:['mix','nom'],
    f:a=>{ const e=lis(a.mix); if(!has(e.briques,a.nom)) throw new Error('brique inconnue : '+a.nom); const u=Object.keys(e.graphs).filter(k=>typesDe(e.graphs[k]).includes(a.nom)); if(u.length) throw new Error('brique employée par : '+u.join(', ')); delete e.briques[a.nom]; ecris(a.mix,e); return { supprimee:true }; } }
};

/* ---------- le guide (aussi docs/graphes.md) ---------- */
function sansPlace(d){ const c=clone(d), tour=g=>{ for(const id in g.nodes){ delete g.nodes[id].x; delete g.nodes[id].y; if(g.nodes[id].g) tour(g.nodes[id].g); } }; tour(c); return c; }
function guide(briques){ const ex=k=>'```json\n'+JSON.stringify(sansPlace(G.MODELES[k]))+'\n```';
  return `# Animations nodales : le langage de graphe d'Animadôme

Fichier généré par \`node dome-preview/tools/mcp-animadome.js --doc\` (la liste des briques vient du code : ne pas la retoucher à la main).

Une animation nodale est un petit graphe : des **briques** (nœuds) reliées par des **fils**, qui finit dans une brique **Sortie**.
Elle se fabrique à la souris dans l'onglet **GRAPH** de la page, ou s'écrit en JSON par une IA à travers les outils MCP ci-dessous.
C'est le même objet dans les deux cas : ce qu'une IA écrit, l'auteur le reprend à la main, et l'inverse.
Elle est enregistrée dans \`mixes/<mix>/graphs.json\`, apparaît dans EVENT BANK, se pose sur la timeline comme tout effet,
et **seuls ses paramètres exposés** (\`ins\`) s'animent sur la timeline (en plus de la teinte, de la position, de la vitesse et du lien à un son, communs à tous les effets).

## Les niveaux : LED, barre, forme, structure

Le plus petit élément est la LED ; une barre est une suite de LEDs ; une forme (triangle, anneau, rayon…) est un groupe de barres, pris dans une GéoList ; la structure entière est le dôme (ou toute autre forme décrite dans \`graph/forme.js\`).
Chaque brique calcule soit une valeur **commune à toute l'image** (le temps, le niveau d'un son), soit une valeur **par LED** (la position, un motif).
Les briques « LED », « Barre », « Forme », « Par barre » et « Par forme » donnent le niveau auquel on travaille : par exemple « Par barre » rend une valeur identique pour toutes les LEDs d'une même barre.
Un **combo** est une brique faite d'autres briques (\`t:"grp"\`) ; enregistré dans le mix, il devient une brique réutilisable (« Mes briques »).

## Format d'une animation

\`\`\`json
{ "d": "Une phrase qui dit ce que fait l'animation.",
  "span": 4, "tail": 0.3,
  "cat": ["Motion"], "forme": ["Rings"],
  "ins": [ { "id": "vitesse", "nom": "Vitesse", "def": 1, "min": 0, "max": 4, "pas": 0.05 } ],
  "nodes": { "idDuNoeud": { "t": "typeDeBrique", "o": { "option": "valeur" }, "v": { "entree": 0.5 } } },
  "links": [ ["noeudSource", "sortie", "noeudCible", "entree"] ] }
\`\`\`

- \`d\` : obligatoire, une phrase (affichée au survol dans le journal et dans EVENT BANK).
- \`span\` : durée en secondes quand on la pose ; \`tail\` : temps laissé ensuite pour finir de s'éteindre.
- \`cat\` (thèmes) parmi : ${G.THEMES.join(', ')}. \`forme\` parmi : ${G.FORMES.join(', ')}. Sans classement, l'animation va dans la liste « ? » : toujours classer.
- \`ins\` : les paramètres exposés. Identifiant en lettres et chiffres, différent de : ${G.RESERVE.join(', ')}.
- \`nodes\` : chaque nœud a un type \`t\` (une brique de la liste plus bas), des options \`o\`, et des valeurs \`v\` pour ses entrées non reliées.
  Une valeur d'entrée est un nombre, une couleur \`"#rrggbb"\`, ou \`{"in":"idDuParametre"}\` pour la brancher sur un paramètre exposé.
- \`links\` : un fil va d'une sortie vers une entrée. Une entrée ne reçoit qu'un fil ; pas de boucle.
- Les positions \`x\`, \`y\` des nœuds sont **facultatives** : sans elles, le graphe est rangé automatiquement.
- Combo local : \`{ "t":"grp", "nom":"…", "g": { "ins":[{ "id":"e1","nom":"…","t":"n","def":0 }], "nodes":{…}, "links":[…] } }\` ; ses sorties sont ses nœuds \`sortieG\` (option \`id\`, entrée \`v\` à relier : un nombre ou une couleur), ses entrées se lisent dedans par \`{"in":"e1"}\`. La liste \`outs\` d'un combo n'est pas à écrire : elle est recalculée.

## Règles

1. Une seule brique **Sortie** au premier niveau ; son entrée « Couleur » doit être reliée (sinon rien ne s'allume).
2. Une animation est une **fonction pure du temps** : pas de hasard qui change d'une image à l'autre (la brique Hasard est fixe par LED ou par barre), aucun passage abrupt : la Sortie fait le fondu d'entrée et de sortie.
3. **Par défaut une animation ne suit pas le son.** N'employer « Son » ou « Rythme » que si la demande le dit ; choisir alors la source avec l'outil \`sources_son\` (les stems sont le meilleur lien au rythme : batterie pour les coups, basse pour les nappes).
4. Exposer peu de paramètres (2 à 5), ceux qu'un auteur voudra animer : vitesse, largeur, teinte, densité, force du lien au son.
5. Nom : 18 caractères au plus, sans # | + @ " < > : * / \\, différent de tout effet existant.
6. Le noir est une couleur : laisser respirer. Un niveau de 0 à 1 qui découpe une couleur passe par « Intensité » (\`gain\`).
7. Toujours vérifier (\`verifier_animation\`) avant d'écrire, et corriger chaque erreur : elles nomment le nœud en cause.

## Démarche pour une IA (outils MCP \`animadome\`)

1. \`guide\` (ce texte), \`lister_mixes\`, puis \`lister_animations\` du mix pour ne pas refaire ce qui existe.
2. Partir si possible d'un graphe tout fait : \`lister_modeles\` (modèles et bibliothèque convertie, c'est-à-dire les effets de l'outil réécrits en nœuds), \`lire_modele\`, puis adapter. Sinon écrire le graphe ; \`verifier_animation\` jusqu'à ce qu'il soit valide ; \`ecrire_animation\`.
3. Pour retoucher : \`lire_animation\`, modifier, \`ecrire_animation\` avec \`remplacer:true\`.
4. Dire à l'auteur le nom de l'animation et ses paramètres. C'est lui qui la pose sur la timeline : ne jamais modifier \`events-timing.json\` ni \`graphs.json\` à la main.

Autres outils : \`sources_son\`, \`lire_brique\`, \`ecrire_brique\`, \`supprimer_brique\`, \`supprimer_animation\`.

## La brique Prompt (animations « full IA »)

Pour ce qui ne se fabrique pas en briques (morph de transition, effet trop long ou trop varié), le nœud \`prompt\` porte un texte (\`o.texte\` : ce que le nœud doit faire) et le nom d'un code (\`o.fx\`) : un effet écrit en JavaScript selon \`dome-preview/docs/moteur-effets.md\`, comme tout effet de l'outil. Le graphe ne contient jamais de code.
Ce code lit \`p.pr1\` à \`p.pr4\` (0 à 1) : les quatre réglages libres du nœud (entrées \`a\` à \`d\`, à nommer dans \`o.noms\`, par exemple \`"Densité, Largeur"\`), exposables comme toute entrée.
Le nœud sort sa couleur (\`c\`) et un masque de 0 à 1 (\`m\`). Pour un morph, brancher \`m\` sur le \`k\` (Dose) d'un « Mélange de couleurs » en mode \`fondu\`, entre les deux images. Tant que \`o.fx\` est vide, le nœud sort du noir.
Demande « brique Prompt » : écrire le code, puis inscrire son nom dans \`o.fx\` (et \`o.noms\`) avec \`ecrire_animation\`. Préférer de vraies briques chaque fois que c'est possible.

## Exemples

Un anneau qui part du centre (paramètres Vitesse et Largeur) :

${ex('Onde')}

Une animation liée au rythme (chaque kick allume la couronne suivante) :

${ex('Couronnes au kick')}

Chaque triangle prend une teinte d'un bloc (travail au niveau « forme ») :

${ex('Mosaïque')}

## Les briques

${G.doc(briques||null)}
`; }

/* ---------- protocole MCP (JSON-RPC, une ligne par message) ---------- */
const liste=()=>Object.keys(OUTILS).map(n=>({ name:n, description:OUTILS[n].d, inputSchema:{ type:'object', properties:OUTILS[n].p, required:OUTILS[n].r } }));
function appelle(nom,args){ if(!has(OUTILS,nom)) return { content:[{ type:'text', text:'Outil inconnu : '+nom }], isError:true };
  try{ const o=OUTILS[nom], a=args&&typeof args==='object'?args:{}; for(const k of o.r) if(a[k]===undefined||a[k]===null) throw new Error('argument manquant : '+k); if(typeof a.definition==='string'){ try{ a.definition=JSON.parse(a.definition); }catch(e){ throw new Error('« definition » doit être un objet JSON'); } } if(typeof a.graphe==='string'){ try{ a.graphe=JSON.parse(a.graphe); }catch(e){ throw new Error('« graphe » doit être un objet JSON'); } }
    const r=o.f(a); return { content:[{ type:'text', text:typeof r==='string'?r:JSON.stringify(r,null,1) }] }; }
  catch(e){ return { content:[{ type:'text', text:'Erreur : '+(e&&e.message||e) }], isError:true }; } }
function repond(m){ if(!m||typeof m!=='object'||m.id===undefined||m.id===null) return null;   /* une notification n'attend pas de réponse */
  const ok=r=>({ jsonrpc:'2.0', id:m.id, result:r });
  if(m.method==='initialize') return ok({ protocolVersion:(m.params&&m.params.protocolVersion)||'2024-11-05', capabilities:{ tools:{} }, serverInfo:{ name:'animadome', version:'1.0.0' }, instructions:'Animations nodales d\'Animadôme. Appelle d\'abord l\'outil « guide ». Vérifie toujours un graphe avant de l\'écrire. N\'écris jamais graphs.json à la main.' });
  if(m.method==='ping') return ok({}); if(m.method==='tools/list') return ok({ tools:liste() }); if(m.method==='tools/call') return ok(appelle(m.params&&m.params.name,m.params&&m.params.arguments));
  if(m.method==='resources/list') return ok({ resources:[] }); if(m.method==='prompts/list') return ok({ prompts:[] });
  return { jsonrpc:'2.0', id:m.id, error:{ code:-32601, message:'méthode inconnue : '+m.method } }; }

if(process.argv.includes('--doc')){ process.stdout.write(guide(null)); }
else if(process.argv.includes('--essai')){ let ko=0; for(const k in G.MODELES){ const r=G.check(clone(G.MODELES[k]),{}); if(!r.ok){ ko++; console.log('ÉCHEC',k,r.errs.join(' ; ')); } } for(const k in G.BIBLIO){ const r=G.check(clone(G.BIBLIO[k].def),{}); if(!r.ok||!G.BIBLIO[k].def.ins.length){ ko++; console.log('ÉCHEC bibliothèque',k,r.errs.join(' ; ')); } } console.log(ko?ko+' modèle(s) en échec':Object.keys(G.MODELES).length+' modèles valides, '+Object.keys(G.BIBLIO).length+' effets convertis valides, '+Object.keys(OUTILS).length+' outils, '+Object.keys(G.NODES).length+' briques'); process.exit(ko?1:0); }
else if(require.main===module){ let reste=''; process.stdin.setEncoding('utf8');
  process.stdin.on('data',c=>{ reste+=c; let i; while((i=reste.indexOf('\n'))>=0){ const l=reste.slice(0,i).trim(); reste=reste.slice(i+1); if(!l) continue; let m, r; try{ m=JSON.parse(l); }catch(e){ process.stdout.write(JSON.stringify({ jsonrpc:'2.0', id:null, error:{ code:-32700, message:'JSON illisible' } })+'\n'); continue; }
    try{ r=repond(m); }catch(e){ r={ jsonrpc:'2.0', id:m.id, error:{ code:-32603, message:String(e&&e.message||e) } }; } if(r) process.stdout.write(JSON.stringify(r)+'\n'); } });
  process.stdin.on('end',()=>process.exit(0)); }
module.exports={ OUTILS, appelle, repond, guide };
