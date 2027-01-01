/* ANIMADÔME, animations nodales : LES BRIQUES (module 2 sur 5 : forme, briques, moteur, page, vue).
   Une brique unitaire = un nœud qui fait une seule chose. Chaque brique dit : ses entrées (ins), ses réglages à choix (opts), ses sorties (outs)
   et le calcul qu'elle écrit (gen). Deux sortes de valeurs circulent entre les briques : 'n' un nombre, 'c' une couleur (rouge, vert, bleu) ;
   chaque prise a en plus un TYPE de données (couleur, nombre, signal, temps, angle, entier : GRAPH.TYPES plus bas), qui décide de ce qui se branche.
   Hiérarchie : une valeur peut changer à chaque LED, être la même sur toute une barre (Par barre), sur toute une forme (Par forme), ou sur toute la structure.
   AJOUTER UNE BRIQUE : une entrée de plus dans NODES ci-dessous, rien d'autre ; elle apparaît d'elle-même dans l'onglet GRAPH, la documentation de l'IA et le contrôle.
   Ce fichier ne dépend ni de la page ni du dôme : il tourne aussi dans Node (tools/mcp-animadome.js). */
(function(G){
'use strict';
const n=(id,nom,def,min,max,pas)=>({ id, nom, t:'n', def, min, max, pas });
const c=(id,nom,def)=>({ id, nom, t:'c', def:def||'#ffffff' });
const o=(id,nom)=>({ id, nom:nom||id, t:'n' }), oc=(id,nom)=>({ id, nom:nom||id, t:'c' });
const TAU='6.283185307179586';
/* F : une entrée commune à toutes les LEDs (calculée une fois par image) ; TA : l'entrée Temps, qui vaut le temps de l'animation quand rien n'y est branché */
const F=(id,nom,def,min,max,pas)=>Object.assign(n(id,nom,def,min,max,pas),{ frame:1 }), TA={ id:'t', nom:'Temps (s)', t:'n', def:'(tw-t0)', frame:1 };

G.CATS={ entree:['Entrées','#3d6f9e'], niveau:['Niveaux : LED, barre, forme','#2f8f8f'], nombre:['Nombres','#5f6b7a'], motif:['Motifs','#3f7f5f'], couleur:['Couleurs','#8a4f7d'], main:['À la main, sur le dôme','#b0623a'], effet:['Effets et combos','#8a6a2f'], sortie:['Sortie','#9e3d3d'] };

/* Les sources de son. « stem: » = une piste séparée du morceau (batterie, basse, voix, reste…), « sn: » = un son reconnu du mix ; la page complète ces listes avec ce que le mix contient vraiment (GRAPH.hote.sources). */
G.SONS=[['stem:drums','batterie (stem)'],['stem:bass','basse (stem)'],['stem:vocals','voix (stem)'],['stem:other','synthés et reste (stem)'],['bass','graves du mix'],['mid','médiums du mix'],['high','aigus du mix'],['rms','énergie du mix'],['flux','attaques du mix'],['vocals','voix (analyse du mix)']];
G.COUPS=[['kick','kicks'],['hit','frappes'],['beat','temps (tempo)'],['mesure','mesures'],['stem:drums','coups de batterie (stem)'],['stem:bass','notes de basse (stem)'],['stem:vocals','attaques de voix (stem)'],['stem:other','attaques des synthés (stem)']];

G.NODES={
  /* ---------- Entrées ---------- */
  temps:{ cat:'entree', nom:'Temps', d:"Le temps de l'animation : t en secondes depuis son début (multiplié par la vitesse), son avancement de 0 à 1, le temps du morceau, l'instant où elle commence dans le morceau et sa durée posée.",
    ins:[n('vitesse','Vitesse',1,0,8,.05), n('decalage','Décalage (s)',0,-60,60,.1)], outs:[o('t','t (s)'),o('u','avancement'),o('mix','temps du mix'),o('depart','instant de départ (s)'),o('duree','durée posée (s)'),o('poids','poids (fondu entre phases)')],
    gen:x=>{ const b=x.bind('vitesse'); if(b>=0) x.spd(b);   /* vitesse animée sur la timeline : le temps est la somme de la vitesse, donc jamais de saut */
      return { t:'((tw-t0)*'+(b>=0?'M['+b+']':x.i('vitesse'))+'+'+x.i('decalage')+')', u:'(sp>0?Math.min(1,Math.max(0,(tw-t0)/sp)):0)', mix:'t', depart:'t0', duree:'sp', poids:'w' }; } },   /* poids : la part que le moteur donne à l'animation (1 en général ; moins pendant un fondu entre deux phases). La Sortie l'applique déjà, sauf si son réglage « Poids » dit non. */
  pos:{ cat:'entree', led:1, nom:'Position', d:"Où se trouve chaque LED : x (gauche -1, droite 1), y (bas -1, haut 1), r (0 au centre, 1 au bord), angle en tours (0 à 1), hauteur (1 au sommet), et sa place dans l'emprise de la structure de 0 à 1 (de gauche à droite, de haut en bas).",
    ins:[], outs:[o('x'),o('y'),o('r','r (centre vers bord)'),o('a','angle (tours)'),o('h','hauteur'),o('u','de gauche à droite (0 à 1)'),o('v','de haut en bas (0 à 1)')],
    gen:x=>({ x:x.st('X'), y:'(-'+x.st('Y')+')', r:x.st('R'), a:x.st('A'), h:x.st('H'), u:x.st('UX'), v:x.st('UY') }) },
  son:{ cat:'entree', nom:'Son', d:"Le niveau d'une source de son à l'instant joué, de 0 à 1 : un stem (batterie, basse, voix, synthés), un son reconnu du mix, ou une bande du mix entier.", opts:[{ id:'src', nom:'Source', type:'son', def:'stem:drums' }], ins:[], outs:[o('niv','niveau')],
    gen:x=>({ niv:'H.son('+x.K(x.o.src)+',t)' }) },
  rythme:{ cat:'entree', nom:'Rythme', d:"Les coups d'une source : kicks, frappes, temps et mesures du morceau, ou les attaques d'un stem précis (batterie, basse, voix, synthés) ou d'un son reconnu. Donne une impulsion qui retombe après chaque coup, le nombre de coups déjà joués, le temps depuis le dernier, sa force, et l'avancement jusqu'au coup suivant.",
    opts:[{ id:'src', nom:'Coups', type:'coups', def:'kick' }], ins:[n('chute','Retombée (s)',.14,.02,3,.01), n('force','Force minimale (1 à 9)',1,1,9,1)], outs:[o('env','impulsion'),o('n','compteur'),o('age','temps depuis (s)'),o('force','force du coup (0 à 1)'),o('phase','avancement vers le suivant')],
    gen:x=>{ const q='q'+x.u; x.em('const '+q+'=H.ryt('+x.K(x.o.src)+',t,'+x.i('chute')+','+x.i('force')+');'); return { env:q+'[0]', n:q+'[1]', age:q+'[2]', force:q+'[3]', phase:q+'[4]' }; } },
  nombre:{ cat:'entree', nom:'Nombre', d:"Un nombre fixe, à brancher partout où il sert (et à exposer pour l'animer sur la timeline).", ins:[n('v','Valeur',1,-1000,1000,.01)], outs:[o('v','valeur')], gen:x=>({ v:x.i('v') }) },

  /* ---------- Niveaux : LED, barre, forme ---------- */
  led:{ cat:'niveau', led:1, nom:'LED', d:"Le niveau le plus bas : chaque LED, avec un hasard fixe, son rang (0 à 1) et son numéro.", ins:[], outs:[o('alea','hasard par LED'),o('rang','rang (0 à 1)'),o('no','numéro')],
    gen:x=>({ alea:x.st('LA'), rang:'('+x.k+'/n)', no:x.k }) },
  barre:{ cat:'niveau', led:1, nom:'Barre', d:"La barre qui porte la LED : son rang (0 à 1), la place de la LED le long de la barre, un hasard fixe par barre, son orientation, son numéro, sa place parmi les barres (0, 1, 2…) et le nombre de barres.", ins:[],
    outs:[o('rang','rang (0 à 1)'),o('u','le long de la barre'),o('alea','hasard par barre'),o('angle','orientation'),o('no','numéro'),o('ordre','place (0, 1, 2…)'),o('n','nombre de barres')],
    gen:x=>({ rang:x.st('BR'), u:x.st('BU'), alea:x.st('BA'), angle:x.st('BO'), no:x.st('BI'), ordre:x.st('BN'), n:'S.barres' }) },
  forme:{ cat:'niveau', led:1, nom:'Forme', d:"Les formes d'une liste géométrique (anneaux, triangles, rayons…) : la LED en fait-elle partie, le rang de sa forme, un hasard par forme, la distance au centre de sa forme.",
    opts:[{ id:'liste', nom:'Liste', type:'liste', def:'Anneaux' }], ins:[n('el','Forme n° (-1 = toutes)',-1,-1,200,1)], outs:[o('dans','dans la forme'),o('rang','rang de la forme'),o('alea','hasard par forme'),o('dist','distance à son centre')],
    gen:x=>{ const L='L'+x.u, e='e'+x.u, bi=x.st('BI'), el=x.i('el'); x.pre('const '+L+'=H.liste('+x.K(x.o.liste)+',S);'); x.em('const '+e+'='+el+'<0?'+L+'.fi['+bi+']:Math.min('+L+'.n-1,'+el+'|0);');
      return { dans:'('+el+'<0?'+L+'.any['+bi+']:('+L+'.mat['+e+'*'+L+'.NB+'+bi+']|0))', rang:'('+e+'<0?0:'+L+'.rg['+e+'])', alea:'('+e+'<0?0:'+L+'.rd['+e+'])', dist:'('+e+'<0?9:Math.hypot('+x.st('X')+'-'+L+'.cx['+e+'],'+x.st('Y')+'-'+L+'.cy['+e+']))' }; } },
  parBarre:{ cat:'niveau', led:1, ix:1, nom:'Par barre', d:"Monte d'un niveau : la valeur d'entrée devient la même sur toute la barre (celle de son milieu). La barre s'allume donc d'un seul bloc.",
    ins:[n('v','Valeur',0)], outs:[o('v','valeur par barre')], gen:x=>({ v:x.at('v',x.st('MB')) }) },
  parForme:{ cat:'niveau', led:1, ix:1, nom:'Par forme', d:"Monte de deux niveaux : la valeur d'entrée devient la même sur toute une forme de la liste (anneau, triangle…) ; 0 hors de la liste.",
    opts:[{ id:'liste', nom:'Liste', type:'liste', def:'TRIs' }], ins:[n('v','Valeur',0)], outs:[o('v','valeur par forme'),o('dans','dans la liste')],
    gen:x=>{ const L='L'+x.u, e='e'+x.u, bi=x.st('BI'); x.pre('const '+L+'=H.liste('+x.K(x.o.liste)+',S);'); x.em('const '+e+'='+L+'.fi['+bi+'];');
      const v=x.at('v','('+e+'<0?0:'+L+'.led['+e+'])'); return { v:'('+e+'<0?0:'+v+')', dans:L+'.any['+bi+']' }; } },

  /* ---------- Nombres ---------- */
  math:{ cat:'nombre', nom:'Calcul', d:"Une opération entre deux nombres.", opts:[{ id:'op', nom:'Opération', type:'choix', choix:[['+','additionner'],['-','soustraire'],['*','multiplier'],['/','diviser'],['min','le plus petit'],['max','le plus grand'],['pow','puissance'],['mod','modulo']], def:'*' }],
    ins:[n('a','A',0), n('b','B',1)], outs:[o('v','résultat')],
    gen:x=>{ const a=x.i('a'), b=x.i('b'), q=x.o.op; return { v:q==='+'?'('+a+'+'+b+')':q==='-'?'('+a+'-'+b+')':q==='*'?'('+a+'*'+b+')':q==='/'?'H.div('+a+','+b+')':q==='min'?'Math.min('+a+','+b+')':q==='max'?'Math.max('+a+','+b+')':q==='pow'?'Math.pow(Math.max(0,'+a+'),'+b+')':'H.mod('+a+','+b+')' }; } },
  fonction:{ cat:'nombre', nom:'Fonction', d:"Transforme un nombre : sinus, valeur absolue, partie décimale, borné entre 0 et 1…", opts:[{ id:'f', nom:'Fonction', type:'choix', choix:[['sin','sinus (radians)'],['cos','cosinus (radians)'],['abs','valeur absolue'],['fract','partie décimale'],['floor','arrondi vers le bas'],['sqrt','racine'],['inv','1 - x'],['clamp','borné 0 à 1'],['smooth','adouci 0 à 1'],['sq','carré'],['exp','exponentielle']], def:'clamp' }],
    ins:[n('x','x',0)], outs:[o('v','résultat')],
    gen:x=>{ const a=x.i('x'), q=x.o.f; return { v:q==='sin'?'Math.sin('+a+')':q==='cos'?'Math.cos('+a+')':q==='abs'?'Math.abs('+a+')':q==='fract'?'H.fr('+a+')':q==='floor'?'Math.floor('+a+')':q==='sqrt'?'Math.sqrt(Math.max(0,'+a+'))':q==='inv'?'(1-'+a+')':q==='smooth'?'H.ss('+a+')':q==='sq'?'('+a+'*'+a+')':q==='exp'?'Math.exp(Math.min(60,'+a+'))':'Math.min(1,Math.max(0,'+a+'))' }; } },
  remap:{ cat:'nombre', nom:'Plage', d:"Ramène un nombre d'une plage à une autre (bornée) : de [de, à] vers [vers, jusqu'à].", ins:[n('x','x',0), n('a0','de',0), n('a1','à',1), n('b0','vers',0), n('b1',"jusqu'à",1)], outs:[o('v','résultat')],
    gen:x=>({ v:'H.rm('+x.i('x')+','+x.i('a0')+','+x.i('a1')+','+x.i('b0')+','+x.i('b1')+')' }) },
  melange:{ cat:'nombre', nom:'Mélange', d:"Passe d'un nombre A à un nombre B selon la dose (0 = A, 1 = B).", ins:[n('a','A',0), n('b','B',1), n('k','Dose',.5,0,1,.01)], outs:[o('v','résultat')],
    gen:x=>{ const a=x.i('a'); return { v:'('+a+'+('+x.i('b')+'-'+a+')*'+x.i('k')+')' }; } },
  si:{ cat:'nombre', nom:'Si', d:"Si A est plus grand que B, rend « alors », sinon rend « sinon ».", ins:[n('a','A',0), n('b','B',.5), n('alors','alors',1), n('sinon','sinon',0)], outs:[o('v','résultat')],
    gen:x=>({ v:'('+x.i('a')+'>'+x.i('b')+'?'+x.i('alors')+':'+x.i('sinon')+')' }) },
  hasard:{ cat:'nombre', nom:'Hasard', d:"Un nombre au hasard entre 0 et 1, toujours le même pour une même graine (nombre entier).", ins:[n('n','Graine',0)], outs:[o('v','hasard')], gen:x=>({ v:'H.h('+x.i('n')+')' }) },
  polaire:{ cat:'nombre', nom:'Polaire', d:"Change x, y en distance au centre et en angle (tours).", ins:[n('x','x',0), n('y','y',0)], outs:[o('r','distance'),o('a','angle (tours)')],
    gen:x=>({ r:'Math.hypot('+x.i('x')+','+x.i('y')+')', a:'H.ang('+x.i('x')+','+x.i('y')+')' }) },
  tourne:{ cat:'nombre', nom:'Tourne', d:"Fait tourner un point x, y autour du centre, d'un angle en tours.", ins:[n('x','x',0), n('y','y',0), n('angle','Angle (tours)',0,-4,4,.01)], outs:[o('x'),o('y')],
    gen:x=>{ const cs='c'+x.u, sn='s'+x.u; x.em('const '+cs+'=Math.cos('+TAU+'*'+x.i('angle')+'),'+sn+'=Math.sin('+TAU+'*'+x.i('angle')+');'); return { x:'('+x.i('x')+'*'+cs+'-'+x.i('y')+'*'+sn+')', y:'('+x.i('x')+'*'+sn+'+'+x.i('y')+'*'+cs+')' }; } },

  ecart:{ cat:'nombre', nom:"Écart d'angle", d:"Le plus court écart entre deux angles comptés en tours (de 0 à 0,5) : sert à dessiner un secteur, un rayon ou une tête qui tourne, sans couture.", ins:[n('a','Angle A (tours)',0), n('b','Angle B (tours)',0)], outs:[o('v','écart (0 à 0,5)')],
    gen:x=>({ v:'H.ea('+x.i('a')+','+x.i('b')+')' }) },

  /* ---------- Motifs ---------- */
  onde:{ cat:'motif', nom:'Onde', d:"Une oscillation régulière de 0 à 1 : sinus, triangle, dent de scie ou créneau ; x compte les tours.", opts:[{ id:'forme', nom:'Forme', type:'choix', choix:[['sin','sinus'],['tri','triangle'],['scie','dent de scie'],['carre','créneau']], def:'sin' }],
    ins:[n('x','x (tours)',0), n('rapport','Part allumée (créneau)',.5,0,1,.01)], outs:[o('v','0 à 1')],
    gen:x=>{ const a=x.i('x'), q=x.o.forme; return { v:q==='tri'?'(1-Math.abs(2*H.fr('+a+')-1))':q==='scie'?'H.fr('+a+')':q==='carre'?'(H.fr('+a+')<'+x.i('rapport')+'?1:0)':'(.5+.5*Math.sin('+TAU+'*'+a+'))' }; } },
  bande:{ cat:'motif', nom:'Bandes', d:"Des bandes de lumière régulières : une bande par tour de x, d'autant plus fine que la finesse est grande.", ins:[n('x','x (tours)',0), n('finesse','Finesse',1.6,.2,20,.1)], outs:[o('v','0 à 1')],
    gen:x=>({ v:'Math.pow(Math.max(0,Math.sin('+TAU+'*'+x.i('x')+')),'+x.i('finesse')+')' }) },
  cloche:{ cat:'motif', nom:'Tache', d:"Une tache douce : 1 quand x vaut le centre, puis s'efface sur la largeur.", ins:[n('x','x',0), n('centre','Centre',0), n('largeur','Largeur',.1,.001,4,.01)], outs:[o('v','0 à 1')],
    gen:x=>({ v:'H.gs('+x.i('x')+'-'+x.i('centre')+','+x.i('largeur')+')' }) },
  seuil:{ cat:'motif', nom:'Seuil', d:"0 sous le bas, 1 au-dessus du haut, passage adouci entre les deux.", ins:[n('x','x',0), n('bas','Bas',0), n('haut','Haut',1)], outs:[o('v','0 à 1')],
    gen:x=>({ v:'H.sst('+x.i('x')+','+x.i('bas')+','+x.i('haut')+')' }) },
  bruit:{ cat:'motif', nom:'Bruit', d:"Des nappes irrégulières et douces, de 0 à 1, selon deux nombres (par exemple la position, décalée par le temps pour les faire couler).", ins:[n('x','x',0), n('y','y',0)], outs:[o('v','0 à 1')],
    gen:x=>({ v:'H.vn('+x.i('x')+','+x.i('y')+')' }) },
  decroit:{ cat:'motif', nom:'Retombée', d:"Vaut 1 au départ puis retombe : x est le temps écoulé en secondes, la durée règle la vitesse de la retombée.", ins:[n('x','Temps écoulé (s)',0), n('duree','Durée (s)',.3,.01,20,.01)], outs:[o('v','0 à 1')],
    gen:x=>({ v:'H.dc('+x.i('x')+','+x.i('duree')+')' }) },

  /* Les quatre briques qui suivent viennent des effets de la bibliothèque (Étincelles, Cendres, Bulles, Onde de choc) : leur boucle sur des points ou des coups ne s'écrit pas avec des fils, elle est donc dans la brique. */
  etincelle:{ cat:'motif', led:1, nom:'Étincelles', d:"Des LEDs s'allument au hasard puis s'éteignent en quelques images : la densité règle combien, la cadence leur renouvellement, la traîne le nombre d'images pendant lesquelles chacune s'efface.",
    ins:[TA, n('densite','Densité',.05,0,1,.005), n('cadence','Cadence (par s)',12,.5,60,.5), n('traine','Traîne (images)',4,1,12,1)], outs:[o('v','0 à 1')],
    gen:x=>({ v:'H.et(ID['+x.k+'],'+x.i('t')+'*'+x.i('cadence')+','+x.i('densite')+','+x.i('traine')+')' }) },
  points:{ cat:'motif', led:1, nom:'Points qui dérivent', d:"Des points lumineux dérivent du centre vers le bord (ou vers le centre avec une vitesse négative) en vacillant, chacun sur son rayon : cendres, pollens, lucioles. La graine change le tirage.",
    ins:[TA, F('nombre','Nombre',26,1,200,1), F('graine','Graine (tirage)',0,0,1e7,1), F('vitesse','Vitesse',1,-8,8,.05), n('taille','Taille',.04,.005,.5,.005), F('derive','Dérive',.35,0,3,.05), F('vacille','Vacillement',.4,0,1,.05), F('portee','Portée (1 = le bord)',1.25,.2,3,.05)], outs:[o('v','lumière')],
    gen:x=>{ const p='p'+x.u; x.pre('const '+p+'=H.pts('+x.K({})+','+['t','nombre','graine','vitesse','derive','vacille','portee'].map(q=>x.i(q)).join(',')+');'); return { v:'H.ptv('+p+','+x.st('X')+','+x.st('Y')+','+x.i('taille')+')' }; } },
  bulles:{ cat:'motif', led:1, nom:'Bulles', d:"Des bulles naissent au bord l'une après l'autre, montent vers le centre en dérivant puis éclatent. Deux sorties : le corps des bulles et leur éclat, à colorer séparément.",
    ins:[TA, F('duree','Durée du lâcher (s)',9,.5,120,.5), F('nombre','Nombre',14,1,120,1), F('graine','Graine (tirage)',0,0,1e7,1), F('taille','Taille',.06,.01,.5,.005), F('portee','Portée (1 = le bord)',1.25,.2,3,.05)], outs:[o('v','corps'),o('eclat','éclat')],
    gen:x=>{ const p='u'+x.u, xy=x.st('X')+','+x.st('Y'); x.pre('const '+p+'=H.bul('+x.K({})+','+['t','nombre','graine','duree','taille','portee'].map(q=>x.i(q)).join(',')+');'); return { v:'H.buv('+p+','+xy+',0)', eclat:'H.buv('+p+','+xy+',1)' }; } },
  echos:{ cat:'motif', nom:'Échos des coups', d:"Chaque coup d'une source lance une onde qui s'éloigne ; plusieurs ondes peuvent se suivre, chacune s'efface en avançant. L'entrée Distance dit de quoi l'onde s'éloigne : le centre (r de Position), un point posé à la main, le départ d'une flèche…",
    opts:[{ id:'src', nom:'Coups', type:'coups', def:'kick' }], ins:[n('x','Distance',0), F('vitesse','Vitesse',.85,0,6,.05), n('largeur','Largeur',.07,.005,1,.005), F('vie','Durée de vie (s)',1.5,.1,8,.05), F('force','Force minimale (1 à 9)',1,1,9,1), F('depart','Onde au départ (0 ou 1)',1,0,1,1)], outs:[o('v','lumière')],
    gen:x=>{ const e='e'+x.u; x.pre('const '+e+'=H.ech('+x.K({})+','+x.K(x.o.src)+',t,tw,t0,sp,'+x.i('vie')+','+x.i('force')+','+x.i('depart')+');'); return { v:'H.ecv('+e+','+x.i('x')+','+x.i('vitesse')+','+x.i('largeur')+','+x.i('vie')+')' }; } },

  /* ---------- Couleurs ---------- */
  couleur:{ cat:'couleur', nom:'Couleur', d:"Une couleur fixe.", opts:[{ id:'hex', nom:'Couleur', type:'hex', def:'#ffffff' }], ins:[], outs:[oc('c','couleur')], gen:x=>({ c:x.hex(x.o.hex) }) },
  degrade:{ cat:'couleur', nom:'Dégradé', d:"Change un nombre de 0 à 1 en couleur, le long d'un dégradé (du plus sombre au plus clair).", opts:[{ id:'grad', nom:'Dégradé', type:'grad', def:'Blanc' }], ins:[n('v','Valeur',0,0,1,.01)], outs:[oc('c','couleur')],
    gen:x=>{ const g='g'+x.u, q='i'+x.u, v=x.i('v'); x.pre('const '+g+'=H.lut('+x.K(x.o.grad)+');'); x.em('const '+q+'=('+v+'<=0?0:'+v+'>=1?1023:('+v+'*1023)|0)*3;'); return { c:[g+'['+q+']',g+'['+q+'+1]',g+'['+q+'+2]'] }; } },
  tsv:{ cat:'couleur', nom:'Teinte', d:"Fabrique une couleur avec une teinte (en tours : 0 rouge, 0,33 vert, 0,66 bleu), une saturation et une luminosité.", ins:[n('t','Teinte (tours)',0,0,1,.01), n('s','Saturation',1,0,1,.01), n('v','Luminosité',1,0,1,.01)], outs:[oc('c','couleur')],
    gen:x=>{ const q='h'+x.u; x.em('H.hs('+x.i('t')+','+x.i('s')+','+x.i('v')+'); const '+q+'r=H.c0,'+q+'g=H.c1,'+q+'b=H.c2;'); return { c:[q+'r',q+'g',q+'b'] }; } },
  rvb:{ cat:'couleur', nom:'Rouge vert bleu', d:"Fabrique une couleur à partir de trois nombres.", ins:[n('r','Rouge',1,0,1,.01), n('g','Vert',1,0,1,.01), n('b','Bleu',1,0,1,.01)], outs:[oc('c','couleur')], gen:x=>({ c:[x.i('r'),x.i('g'),x.i('b')] }) },
  gain:{ cat:'couleur', nom:'Intensité', d:"Multiplie une couleur par un nombre : c'est ainsi qu'un motif (0 à 1) découpe une couleur.", ins:[c('c','Couleur'), n('k','Intensité',1,0,4,.01)], outs:[oc('c','couleur')],
    gen:x=>{ const a=x.i('c'), k=x.i('k'); return { c:a.map(v=>'('+v+'*'+k+')') }; } },
  melangeC:{ cat:'couleur', nom:'Mélange de couleurs', d:"Combine deux couleurs : fondu, addition, multiplication, écran ou la plus claire des deux ; la dose règle la part de B.",
    opts:[{ id:'mode', nom:'Mode', type:'choix', choix:[['fondu','fondu'],['plus','ajouter'],['fois','multiplier'],['ecran','écran'],['clair','la plus claire']], def:'plus' }], ins:[c('a','A'), c('b','B'), n('k','Dose',1,0,1,.01)], outs:[oc('c','couleur')],
    gen:x=>{ const a=x.i('a'), b=x.i('b'), k=x.i('k'), q=x.o.mode; return { c:a.map((v,j)=>q==='fondu'?'('+v+'+('+b[j]+'-'+v+')*'+k+')':q==='fois'?'('+v+'*(1+('+b[j]+'-1)*'+k+'))':q==='ecran'?'('+v+'+(1-'+v+')*'+b[j]+'*'+k+')':q==='clair'?'Math.max('+v+','+b[j]+'*'+k+')':'('+v+'+'+b[j]+'*'+k+')') }; } },
  lum:{ cat:'couleur', nom:'Luminosité', d:"La luminosité d'une couleur, en nombre de 0 à 1.", ins:[c('c','Couleur')], outs:[o('v','luminosité')], gen:x=>{ const a=x.i('c'); return { v:'Math.max('+a.join(',')+')' }; } },

  palette:{ cat:'couleur', led:1, nom:'Palette', d:"Les palettes des effets de l'outil : selon la distance au centre, donne une teinte (en tours) et une saturation, à brancher sur la brique Teinte.",
    opts:[{ id:'pal', nom:'Palette', type:'choix', choix:[['fire','feu (jaune au centre, rouge au bord)'],['ember','braise'],['lava','lave'],['violet','violet'],['ocean','océan (bleus, quelques LEDs orangées)']], def:'fire' }], ins:[n('r','Distance (0 centre, 1 bord)',0,0,1.5,.01)], outs:[o('t','teinte (tours)'),o('s','saturation')],
    gen:x=>{ const r=x.i('r'), c='Math.min(1,Math.max(0,'+r+'))', q=x.o.pal; if(q==='ocean'){ const z='z'+x.u; x.em('const '+z+'=H.h(ID['+x.k+']*13+1)<.28;'); return { t:'(('+z+'?30-16*'+r+':188+34*'+c+')/360)', s:'('+z+'?1:.95)' }; }
      return { t:q==='ember'?'((18-16*'+c+')/360)':q==='lava'?'((34-31*'+c+')/360)':q==='violet'?'((285-23*'+c+')/360)':'((52-48*Math.min(1,Math.max(0,'+r+'*1.1)))/360)', s:q==='violet'?'.9':'1' }; } },

  /* ---------- À la main : ces briques se règlent en dessinant directement sur le dôme de la page, en vue 2D, quand l'onglet GRAPH est ouvert (une flèche, un point, des barres, un chemin) ---------- */
  direction:{ cat:'main', led:1, nom:'Direction', d:"Une flèche tracée à la main sur le dôme 2D. Donne, pour chaque LED, où elle se trouve le long de la flèche (0 au départ, 1 à la pointe, et ça continue au-delà), son écart sur le côté (positif à gauche) et sa distance au départ : de quoi faire avancer un motif dans le sens voulu.",
    ins:[n('x0','Départ x',-.6,-1.5,1.5,.01), n('y0','Départ y',0,-1.5,1.5,.01), n('x1','Pointe x',.6,-1.5,1.5,.01), n('y1','Pointe y',0,-1.5,1.5,.01)], outs:[o('u','le long de la flèche'),o('d','écart sur le côté'),o('dist','distance au départ')],
    gen:x=>{ const a='d'+x.u, x0=x.i('x0'), y0=x.i('y0'); x.em('const '+a+'x='+x.i('x1')+'-'+x0+','+a+'y='+x.i('y1')+'-'+y0+','+a+'l=Math.max(1e-6,'+a+'x*'+a+'x+'+a+'y*'+a+'y),'+a+'p='+x.st('X')+'-'+x0+','+a+'q=(-'+x.st('Y')+')-'+y0+';');
      return { u:'(('+a+'p*'+a+'x+'+a+'q*'+a+'y)/'+a+'l)', d:'(('+a+'q*'+a+'x-'+a+'p*'+a+'y)/Math.sqrt('+a+'l))', dist:'Math.hypot('+a+'p,'+a+'q)' }; } },
  point:{ cat:'main', led:1, nom:'Point', d:"Un point posé à la main sur le dôme 2D. Donne, pour chaque LED, sa distance à ce point et son angle autour de lui : un centre déplacé pour un anneau, des rayons, une onde.",
    ins:[n('x','x',0,-1.5,1.5,.01), n('y','y',0,-1.5,1.5,.01)], outs:[o('dist','distance au point'),o('a','angle autour du point (tours)'),o('dx','écart x'),o('dy','écart y')],
    gen:x=>{ const a='c'+x.u; x.em('const '+a+'x='+x.st('X')+'-'+x.i('x')+','+a+'y=(-'+x.st('Y')+')-'+x.i('y')+';'); return { dist:'Math.hypot('+a+'x,'+a+'y)', a:'H.ang('+a+'x,'+a+'y)', dx:a+'x', dy:a+'y' }; } },
  selection:{ cat:'main', led:1, nom:'Sélection', d:"Des barres choisies à la main sur le dôme 2D (clic ou glissé). Donne : la LED est-elle dans le choix, le rang de sa barre dans l'ordre où elles ont été choisies (de 0 à 1), sa place (0, 1, 2…) et le nombre de barres choisies. Rien de choisi : toute la structure, dans l'ordre des barres.",
    opts:[{ id:'sel', nom:'Barres', type:'sel', def:'' }], ins:[], outs:[o('dans','dans le choix'),o('rang','rang dans le choix (0 à 1)'),o('ordre','place (0, 1, 2…)'),o('n','nombre choisi')],
    gen:x=>{ const L='L'+x.u, b=x.st('BI'); x.pre('const '+L+'=H.sel('+x.K(x.o.sel)+',S);'); return { dans:L+'.dans['+b+']', rang:L+'.rg['+b+']', ordre:L+'.no['+b+']', n:L+'.n' }; } },
  trajet:{ cat:'main', led:1, nom:'Trajet', d:"Un chemin tracé à la main sur le dôme 2D. Donne, pour chaque LED, où elle se trouve le long du chemin (0 au départ, 1 à l'arrivée) et à quelle distance elle en est : de quoi faire courir une lumière sur un dessin libre.",
    opts:[{ id:'pts', nom:'Chemin', type:'pts', def:'-0.7,-0.25 -0.35,0.3 0,-0.05 0.35,0.3 0.7,-0.25' }], ins:[], outs:[o('u','le long du chemin (0 à 1)'),o('d','distance au chemin')],
    gen:x=>{ const T='T'+x.u; x.pre('const '+T+'=H.trj('+x.K(x.o.pts)+',S);'); return { u:T+'.u['+x.k+']', d:T+'.d['+x.k+']' }; } },

  /* ---------- Effets ---------- */
  effet:{ cat:'effet', led:1, nom:'Effet existant', d:"Un effet déjà écrit dans Animadôme (banque ou effet de l'outil), utilisé comme une brique : il rend ses couleurs, à recolorer, découper ou mélanger.",
    opts:[{ id:'fx', nom:'Effet', type:'fx', def:'Étincelles' }, { id:'reglages', nom:'Réglages (JSON)', type:'json', def:'' }], ins:[{ id:'t', nom:'Temps (s)', t:'n', def:'tw', frame:1 }, n('niveau','Niveau',1,0,4,.01)], outs:[oc('c','couleur')],
    gen:x=>{ const B='B'+x.u, q='o'+x.u, nv=x.i('niveau'); x.pre('const '+B+'=H.fx('+x.K({ fx:x.o.fx, reglages:x.o.reglages })+','+x.i('t')+',t0,sp,f);'); x.em('const '+q+'=3*ID['+x.k+'];'); return { c:[0,1,2].map(j=>'('+B+'['+q+'+'+j+']*'+nv+')') }; } },
  /* Brique « Prompt » (idée de l'auteur, 31 déc. 2026) : pour les animations « full IA », celles qui ne se fabriquent pas en briques (morph de transition, effet trop long ou trop varié).
     Le nœud porte un texte (ce qu'il doit faire) et le nom d'un code : un effet écrit par l'IA d'après ce texte, comme tout effet de l'outil (jamais de code dans le graphe).
     Ce code reçoit les quatre réglages libres du nœud dans p.pr1 à p.pr4 (0 à 1). Sorties : sa couleur, et un masque (0 à 1) qui sert de passage entre deux images (morph). Sans code, il sort du noir. */
  prompt:{ cat:'effet', led:1, nom:'Prompt (IA)', d:"Un nœud écrit par l'IA à partir d'un texte, pour ce qui ne se fabrique pas en briques : morph de transition, effet trop long ou trop varié. Il garde des réglages à exposer, une couleur et un masque (0 à 1) en sortie.",
    opts:[{ id:'texte', nom:'Prompt', type:'long', def:'' }, { id:'fx', nom:'Code', type:'ia', def:'' }, { id:'noms', nom:'Noms des réglages', type:'long', def:'' }],
    ins:[{ id:'t', nom:'Temps (s)', t:'n', def:'tw', frame:1 }, n('niveau','Niveau',1,0,4,.01)].concat(['a','b','c','d'].map((q,i)=>({ id:q, nom:'Réglage '+(i+1), t:'n', def:.5, min:0, max:1, pas:.01, frame:1 }))), outs:[oc('c','couleur'), { id:'m', nom:'masque', t:'n' }],
    gen:x=>{ const B='B'+x.u, q='o'+x.u, nv=x.i('niveau'); x.pre('const '+B+'=H.fx('+x.K({ fx:x.o.fx, reglages:null })+','+x.i('t')+',t0,sp,f,'+['a','b','c','d'].map(k=>x.i(k)).join(',')+');'); x.em('const '+q+'=3*ID['+x.k+'];');
      return { c:[0,1,2].map(j=>'('+B+'['+q+'+'+j+']*'+nv+')'), m:'Math.min(1,Math.max('+B+'['+q+'],'+B+'['+q+'+1],'+B+'['+q+'+2]))' }; } },

  /* ---------- Sorties ---------- */
  sortie:{ cat:'sortie', sink:1, nom:'Sortie', d:"Ce qui part vers les LEDs : une couleur et un niveau. Les fondus d'entrée et de sortie adoucissent le début et la fin quand l'animation est posée comme event.",
    opts:[{ id:'poids', nom:'Poids du moteur', type:'choix', choix:[['oui','appliqué ici (habituel)'],['non','déjà compté dans le graphe (sortie « poids » du Temps)']], def:'oui' }],
    ins:[c('couleur','Couleur','#000000'), n('niveau','Niveau',1,0,4,.01), { id:'entree', nom:"Fondu d'entrée (s)", t:'n', def:.25, min:0, max:10, pas:.05, frame:1 }, { id:'fin', nom:'Fondu de sortie (s)', t:'n', def:.35, min:0, max:10, pas:.05, frame:1 }], outs:[] },
  sortieG:{ cat:'sortie', sink:1, nom:'Sortie du combo', d:"Une sortie de ce combo : ce qui y est branché ressort sur le nœud du combo, au niveau du dessus.", opts:[{ id:'id', nom:'Sortie', type:'texte', def:'v' }], ins:[{ id:'v', nom:'Valeur', t:'n', def:0 }], outs:[] },
};

/* ---------- LES TYPES DE DONNÉES (demande de l'auteur, 1er janv. 2027 ; le principe vient de ComfyUI : chaque prise a un type, un fil ne relie que deux prises du même type) ----------
   Pour le calcul il n'y a que deux sortes de valeurs, 'n' et 'c'. Le TYPE (ty) dit en plus ce que le nombre veut dire : il donne sa couleur à la prise et au fil,
   décide de ce qui se branche (GRAPH.branchable), et choisit le visualiseur du nœud (vue.js).
   Règle : deux prises se branchent si elles ont le même type ; « nombre » (gris) est le type passe-partout des nombres : il va avec tout sauf une couleur.
   Pour passer d'un type précis à un autre (un temps dans un angle, un entier dans un signal…), on passe par une brique de calcul, qui sort un « nombre ». Une couleur ne devient un nombre
   que par la brique Luminosité, et un nombre ne devient une couleur que par Teinte, Dégradé, Rouge vert bleu ou Intensité.
   Un graphe déjà écrit dont un fil ne respecte pas la règle joue toujours (le moteur convertit comme avant) : le contrôle le signale en remarque, l'onglet GRAPH le dessine en pointillés. */
G.TYPES={ couleur:{ nom:'Couleur', col:'#ec5fa4' }, nombre:{ nom:'Nombre', col:'#a4a9ba' }, signal:{ nom:'Signal (0 à 1)', col:'#4fd07e' }, temps:{ nom:'Temps (secondes)', col:'#f3a63b' }, angle:{ nom:'Angle (tours)', col:'#a884ff' }, entier:{ nom:'Entier', col:'#4f9dff' } };
G.typeDe=d=>!d?'nombre':d.ty==='*'?'*':d.t==='c'?'couleur':(d.ty&&d.ty!=='couleur'&&Object.prototype.hasOwnProperty.call(G.TYPES,d.ty)?d.ty:'nombre');
G.branchable=(a,b)=>a==='*'||b==='*'||a===b||(a!=='couleur'&&b!=='couleur'&&(a==='nombre'||b==='nombre'));   /* a : le type d'une sortie, b : celui d'une entrée ('*' = la Sortie d'un combo, qui prend tout) */
{ const TY={
  temps:{ i:{ decalage:'temps' }, o:{ t:'temps', u:'signal', mix:'temps', depart:'temps', duree:'temps', poids:'signal' } }, pos:{ o:{ a:'angle' } }, son:{ o:{ niv:'signal' } },
  rythme:{ i:{ chute:'temps', force:'entier' }, o:{ env:'signal', n:'entier', age:'temps', force:'signal', phase:'signal' } },
  led:{ o:{ alea:'signal', rang:'signal', no:'entier' } }, barre:{ o:{ rang:'signal', u:'signal', alea:'signal', angle:'angle', no:'entier', ordre:'entier', n:'entier' } },
  forme:{ i:{ el:'entier' }, o:{ dans:'signal', rang:'signal', alea:'signal' } }, parForme:{ o:{ dans:'signal' } },
  melange:{ i:{ k:'signal' } }, hasard:{ i:{ n:'entier' }, o:{ v:'signal' } }, polaire:{ o:{ a:'angle' } }, tourne:{ i:{ angle:'angle' } }, ecart:{ i:{ a:'angle', b:'angle' }, o:{ v:'angle' } },
  onde:{ i:{ rapport:'signal' }, o:{ v:'signal' } }, bande:{ o:{ v:'signal' } }, cloche:{ o:{ v:'signal' } }, seuil:{ o:{ v:'signal' } }, bruit:{ o:{ v:'signal' } }, decroit:{ i:{ x:'temps', duree:'temps' }, o:{ v:'signal' } },
  etincelle:{ i:{ t:'temps', densite:'signal', traine:'entier' }, o:{ v:'signal' } }, points:{ i:{ t:'temps', nombre:'entier', graine:'entier', vacille:'signal' }, o:{ v:'signal' } },
  bulles:{ i:{ t:'temps', duree:'temps', nombre:'entier', graine:'entier' }, o:{ v:'signal', eclat:'signal' } }, echos:{ i:{ vie:'temps', force:'entier' }, o:{ v:'signal' } },
  degrade:{ i:{ v:'signal' } }, tsv:{ i:{ t:'angle', s:'signal', v:'signal' } }, rvb:{ i:{ r:'signal', g:'signal', b:'signal' } }, melangeC:{ i:{ k:'signal' } }, lum:{ o:{ v:'signal' } }, palette:{ o:{ t:'angle', s:'signal' } },
  point:{ o:{ a:'angle' } }, selection:{ o:{ dans:'signal', rang:'signal', ordre:'entier', n:'entier' } }, trajet:{ o:{ u:'signal' } },
  effet:{ i:{ t:'temps' } }, prompt:{ i:{ t:'temps', a:'signal', b:'signal', c:'signal', d:'signal' }, o:{ m:'signal' } }, sortie:{ i:{ entree:'temps', fin:'temps' } }, sortieG:{ i:{ v:'*' } } };
  for(const k in TY){ const d=G.NODES[k]; for(const [L,M] of [[d.ins,TY[k].i],[d.outs,TY[k].o]]) if(M) L.forEach((q,j)=>{ if(M[q.id]) L[j]=Object.assign({},q,{ ty:M[q.id] }); }); } }

/* ---------- Combos de l'outil : des briques faites d'autres briques, dans lesquelles on peut entrer ---------- */
const gs=(id,t)=>({ t:'sortieG', o:{ id:id||'v' }, x:620, y:80 });
G.LIB={
  Anneau:{ cat:'motif', d:"Un anneau de lumière autour du centre, de rayon et de largeur réglables.", g:{ ins:[n('rayon','Rayon',.5,0,1.3,.01), n('largeur','Largeur',.1,.01,1,.01)], outs:[o('v','0 à 1')],
    nodes:{ p:{ t:'pos', x:40, y:60 }, c:{ t:'cloche', x:330, y:60, v:{ centre:{ in:'rayon' }, largeur:{ in:'largeur' } } }, s:gs() }, links:[['p','r','c','x'],['c','v','s','v']] } },
  Rayons:{ cat:'motif', d:"Des rayons du centre vers le bord : leur nombre, leur finesse et leur rotation (en tours).", g:{ ins:[n('nombre','Nombre',5,1,24,1), n('finesse','Finesse',3,.3,20,.1), n('rotation','Rotation (tours)',0,-10,10,.01)], outs:[o('v','0 à 1')],
    nodes:{ p:{ t:'pos', x:40, y:60 }, a:{ t:'math', o:{ op:'+' }, x:250, y:60, v:{ b:{ in:'rotation' } } }, m:{ t:'math', o:{ op:'*' }, x:430, y:60, v:{ b:{ in:'nombre' } } }, b:{ t:'bande', x:610, y:60, v:{ finesse:{ in:'finesse' } } }, s:Object.assign(gs(),{ x:800 }) },
    links:[['p','a','a','a'],['a','v','m','a'],['m','v','b','x'],['b','v','s','v']] } },
  Spirale:{ cat:'motif', d:"Des bras qui s'enroulent du centre vers le bord.", g:{ ins:[n('bras','Bras',2,1,12,1), n('enroulement','Enroulement',1.2,-6,6,.05), n('finesse','Finesse',2,.3,20,.1), n('rotation','Rotation (tours)',0,-10,10,.01)], outs:[o('v','0 à 1')],
    nodes:{ p:{ t:'pos', x:40, y:80 }, m1:{ t:'math', o:{ op:'*' }, x:250, y:30, v:{ b:{ in:'bras' } } }, m2:{ t:'math', o:{ op:'*' }, x:250, y:170, v:{ b:{ in:'enroulement' } } }, a1:{ t:'math', o:{ op:'+' }, x:430, y:90 }, a2:{ t:'math', o:{ op:'+' }, x:610, y:90, v:{ b:{ in:'rotation' } } }, b:{ t:'bande', x:790, y:90, v:{ finesse:{ in:'finesse' } } }, s:Object.assign(gs(),{ x:980, y:90 }) },
    links:[['p','a','m1','a'],['p','r','m2','a'],['m1','v','a1','a'],['m2','v','a1','b'],['a1','v','a2','a'],['a2','v','b','x'],['b','v','s','v']] } },
  Balayage:{ cat:'motif', d:"Une barre de lumière droite qui traverse la structure : sa position (-1 à 1), sa direction (en tours) et sa largeur.", g:{ ins:[n('position','Position',0,-1.4,1.4,.01), n('angle','Direction (tours)',0,0,1,.01), n('largeur','Largeur',.15,.01,2,.01)], outs:[o('v','0 à 1')],
    nodes:{ p:{ t:'pos', x:40, y:60 }, t:{ t:'tourne', x:250, y:60, v:{ angle:{ in:'angle' } } }, c:{ t:'cloche', x:450, y:60, v:{ centre:{ in:'position' }, largeur:{ in:'largeur' } } }, s:Object.assign(gs(),{ x:650 }) },
    links:[['p','x','t','x'],['p','y','t','y'],['t','x','c','x'],['c','v','s','v']] } },
  Scintille:{ cat:'motif', d:"Des LEDs qui s'allument au hasard, à une cadence donnée ; la densité règle combien.", g:{ ins:[n('densite','Densité',.05,0,1,.005), n('cadence','Cadence (par s)',12,.5,60,.5)], outs:[o('v','0 ou 1')],
    nodes:{ tm:{ t:'temps', x:40, y:40 }, m:{ t:'math', o:{ op:'*' }, x:230, y:40, v:{ b:{ in:'cadence' } } }, fl:{ t:'fonction', o:{ f:'floor' }, x:410, y:40 }, l:{ t:'led', x:40, y:220 }, a:{ t:'math', o:{ op:'*' }, x:230, y:220, v:{ b:131 } }, b:{ t:'math', o:{ op:'*' }, x:590, y:40, v:{ b:7919 } }, su:{ t:'math', o:{ op:'+' }, x:770, y:130 }, h:{ t:'hasard', x:940, y:130 }, si:{ t:'si', x:1110, y:130, v:{ a:{ in:'densite' } } }, s:Object.assign(gs(),{ x:1290, y:130 }) },
    links:[['tm','t','m','a'],['m','v','fl','x'],['fl','v','b','a'],['l','no','a','a'],['a','v','su','a'],['b','v','su','b'],['su','v','h','n'],['h','v','si','b'],['si','v','s','v']] } },
  Respire:{ cat:'motif', d:"Une respiration lente et régulière, entre un creux et 1.", g:{ ins:[n('tempo','Tempo (par s)',.35,.01,8,.01), n('creux','Creux',0,0,1,.01)], outs:[o('v','creux à 1')],
    nodes:{ tm:{ t:'temps', x:40, y:60 }, m:{ t:'math', o:{ op:'*' }, x:230, y:60, v:{ b:{ in:'tempo' } } }, w:{ t:'onde', x:410, y:60 }, r:{ t:'remap', x:590, y:60, v:{ b0:{ in:'creux' } } }, s:Object.assign(gs(),{ x:790 }) },
    links:[['tm','t','m','a'],['m','v','w','x'],['w','v','r','x'],['r','v','s','v']] } },
};
for(const k in G.LIB) G.LIB[k].nom=k;

/* ---------- Modèles : des animations complètes, à copier pour partir de quelque chose ---------- */
const P=(id,nom,def,min,max,pas)=>({ id, nom, def, min, max, pas });
G.MODELES={
  'Vide':{ d:"Une animation vide : juste la sortie.", span:4, tail:.3, cat:[], forme:[], ins:[], nodes:{ s:{ t:'sortie', x:520, y:120 } }, links:[] },
  'Onde':{ d:"Un anneau part du centre et s'élargit jusqu'au bord.", span:4, tail:.3, cat:['Motion'], forme:['Rings'], ins:[P('vitesse','Vitesse',1,0,4,.05), P('largeur','Largeur',.09,.02,.6,.01)],
    nodes:{ tm:{ t:'temps', x:30, y:60, v:{ vitesse:{ in:'vitesse' } } }, m:{ t:'math', o:{ op:'*' }, x:220, y:60, v:{ b:.3 } }, fr:{ t:'fonction', o:{ f:'fract' }, x:400, y:60 }, mm:{ t:'math', o:{ op:'*' }, x:580, y:60, v:{ b:1.15 } }, an:{ t:'Anneau', x:760, y:60, v:{ largeur:{ in:'largeur' } } }, dg:{ t:'degrade', o:{ grad:'Blanc' }, x:950, y:60 }, s:{ t:'sortie', x:1140, y:60 } },
    links:[['tm','t','m','a'],['m','v','fr','x'],['fr','v','mm','a'],['mm','v','an','rayon'],['an','v','dg','v'],['dg','c','s','couleur']] },
  'Hélice':{ d:"Des bras de lumière tournent ensemble autour du centre.", span:6, tail:.3, cat:['Motion'], forme:['Rays'], ins:[P('vitesse','Vitesse',1,0,4,.05), P('bras','Bras',3,1,12,1)],
    nodes:{ tm:{ t:'temps', x:30, y:60, v:{ vitesse:{ in:'vitesse' } } }, m:{ t:'math', o:{ op:'*' }, x:220, y:60, v:{ b:-.13 } }, ry:{ t:'Rayons', x:410, y:60, v:{ nombre:{ in:'bras' } } }, dg:{ t:'degrade', o:{ grad:'Blanc' }, x:610, y:60 }, s:{ t:'sortie', x:800, y:60 } },
    links:[['tm','t','m','a'],['m','v','ry','rotation'],['ry','v','dg','v'],['dg','c','s','couleur']] },
  'Spirale':{ d:"Deux bras s'enroulent du centre vers le bord en tournant.", span:6, tail:.3, cat:['Motion'], forme:['Spirals'], ins:[P('vitesse','Vitesse',1,0,4,.05)],
    nodes:{ tm:{ t:'temps', x:30, y:60, v:{ vitesse:{ in:'vitesse' } } }, m:{ t:'math', o:{ op:'*' }, x:220, y:60, v:{ b:.5 } }, sp:{ t:'Spirale', x:410, y:60 }, dg:{ t:'degrade', o:{ grad:'Blanc' }, x:610, y:60 }, s:{ t:'sortie', x:800, y:60 } },
    links:[['tm','t','m','a'],['m','v','sp','rotation'],['sp','v','dg','v'],['dg','c','s','couleur']] },
  'Balayage':{ d:"Une barre de lumière traverse la structure d'un bord à l'autre.", span:3, tail:.3, cat:['Motion'], forme:['Bands'], ins:[P('direction','Direction (tours)',0,0,1,.01), P('largeur','Largeur',.15,.03,1,.01)],
    nodes:{ tm:{ t:'temps', x:30, y:60 }, r:{ t:'remap', x:220, y:60, v:{ b0:-1.3, b1:1.3 } }, bl:{ t:'Balayage', x:420, y:60, v:{ angle:{ in:'direction' }, largeur:{ in:'largeur' } } }, dg:{ t:'degrade', o:{ grad:'Blanc' }, x:620, y:60 }, s:{ t:'sortie', x:810, y:60 } },
    links:[['tm','u','r','x'],['r','v','bl','position'],['bl','v','dg','v'],['dg','c','s','couleur']] },
  'Nappes':{ d:"Des nappes irrégulières coulent lentement, comme de la lave.", span:8, tail:.5, cat:['Basics','Volcano'], forme:['Full dome'], ins:[P('vitesse','Vitesse',1,0,4,.05), P('grain','Grain',1,.2,4,.05)],
    nodes:{ p:{ t:'pos', x:30, y:40 }, tm:{ t:'temps', x:30, y:260, v:{ vitesse:{ in:'vitesse' } } }, g1:{ t:'math', o:{ op:'*' }, x:220, y:20, v:{ b:16.3 } }, x1:{ t:'math', o:{ op:'*' }, x:400, y:20, v:{ b:{ in:'grain' } } }, iv:{ t:'fonction', o:{ f:'inv' }, x:220, y:140 }, y1:{ t:'math', o:{ op:'*' }, x:400, y:140, v:{ b:3.5 } }, tt:{ t:'math', o:{ op:'*' }, x:220, y:270, v:{ b:.8 } }, y2:{ t:'math', o:{ op:'-' }, x:580, y:180 }, br:{ t:'bruit', x:760, y:90 }, rm:{ t:'remap', x:930, y:90, v:{ a0:.14, a1:.86 } }, dg:{ t:'degrade', o:{ grad:'Lave' }, x:1130, y:90 }, s:{ t:'sortie', x:1320, y:90 } },
    links:[['p','a','g1','a'],['g1','v','x1','a'],['p','r','iv','x'],['iv','v','y1','a'],['tm','t','tt','a'],['y1','v','y2','a'],['tt','v','y2','b'],['x1','v','br','x'],['y2','v','br','y'],['br','v','rm','x'],['rm','v','dg','v'],['dg','c','s','couleur']] },
  'Étincelles':{ d:"Des points s'allument au hasard sur toute la structure.", span:6, tail:.3, cat:['Basics'], forme:['Points'], ins:[P('densite','Densité',.05,0,.6,.005)],
    nodes:{ sc:{ t:'Scintille', x:60, y:60, v:{ densite:{ in:'densite' } } }, dg:{ t:'degrade', o:{ grad:'Blanc' }, x:280, y:60 }, s:{ t:'sortie', x:480, y:60 } }, links:[['sc','v','dg','v'],['dg','c','s','couleur']] },
  'Couronnes au kick':{ d:"À chaque kick, la couronne suivante s'allume d'un bloc puis retombe.", span:8, tail:.5, cat:['Geometric'], forme:['Rings'], ins:[P('retombee','Retombée (s)',.3,.05,2,.01)],
    nodes:{ ry:{ t:'rythme', x:30, y:40, v:{ chute:{ in:'retombee' } } }, md:{ t:'math', o:{ op:'mod' }, x:230, y:120, v:{ b:4 } }, dv:{ t:'math', o:{ op:'/' }, x:410, y:120, v:{ b:3 } }, fo:{ t:'forme', o:{ liste:'Anneaux' }, x:230, y:260 }, cl:{ t:'cloche', x:600, y:180, v:{ largeur:.2 } }, mu:{ t:'math', o:{ op:'*' }, x:790, y:100 }, dg:{ t:'degrade', o:{ grad:'Feu' }, x:970, y:100 }, gn:{ t:'gain', x:1160, y:100 }, s:{ t:'sortie', x:1350, y:100 } },
    links:[['ry','n','md','a'],['md','v','dv','a'],['fo','rang','cl','x'],['dv','v','cl','centre'],['cl','v','mu','a'],['ry','env','mu','b'],['mu','v','dg','v'],['dg','c','gn','c'],['fo','dans','gn','k'],['gn','c','s','couleur']] },
  'Mosaïque':{ d:"Chaque triangle prend d'un bloc une teinte qui tourne lentement avec sa place sur la structure.", span:8, tail:.5, cat:['Geometric'], forme:['Polygons'], ins:[P('vitesse','Vitesse',1,0,4,.05)],
    nodes:{ p:{ t:'pos', x:30, y:40 }, tm:{ t:'temps', x:30, y:240, v:{ vitesse:{ in:'vitesse' } } }, m:{ t:'math', o:{ op:'*' }, x:220, y:240, v:{ b:.08 } }, a:{ t:'math', o:{ op:'+' }, x:400, y:120 }, pf:{ t:'parForme', o:{ liste:'TRIs' }, x:580, y:120 }, ts:{ t:'tsv', x:770, y:120 }, gn:{ t:'gain', x:960, y:120 }, s:{ t:'sortie', x:1150, y:120 } },
    links:[['p','a','a','a'],['tm','t','m','a'],['m','v','a','b'],['a','v','pf','v'],['pf','v','ts','t'],['ts','c','gn','c'],['pf','dans','gn','k'],['gn','c','s','couleur']] },
  'Balayage dirigé':{ d:"Une bande de lumière avance le long de la flèche tracée à la main sur le dôme.", span:3, tail:.3, cat:['Motion'], forme:['Bands'], ins:[P('largeur','Largeur',.12,.02,1,.01), P('niveau','Niveau',1,0,2,.01)],
    nodes:{ tm:{ t:'temps' }, rm:{ t:'remap', v:{ b0:-.2, b1:1.2 } }, di:{ t:'direction' }, cl:{ t:'cloche', v:{ largeur:{ in:'largeur' } } }, dg:{ t:'degrade', o:{ grad:'Blanc' } }, s:{ t:'sortie', v:{ niveau:{ in:'niveau' } } } },
    links:[['tm','u','rm','x'],['di','u','cl','x'],['rm','v','cl','centre'],['cl','v','dg','v'],['dg','c','s','couleur']] },
  'Chenillard choisi':{ d:"Les barres choisies à la main s'allument l'une après l'autre, dans l'ordre où elles ont été choisies.", span:4, tail:.3, cat:['Geometric'], forme:['Lines'], ins:[P('largeur','Largeur',.08,.01,1,.01), P('niveau','Niveau',1,0,2,.01)],
    nodes:{ tm:{ t:'temps' }, rm:{ t:'remap', v:{ b0:-.1, b1:1.1 } }, se:{ t:'selection' }, cl:{ t:'cloche', v:{ largeur:{ in:'largeur' } } }, dg:{ t:'degrade', o:{ grad:'Feu' } }, gn:{ t:'gain' }, s:{ t:'sortie', v:{ niveau:{ in:'niveau' } } } },
    links:[['tm','u','rm','x'],['se','rang','cl','x'],['rm','v','cl','centre'],['cl','v','dg','v'],['dg','c','gn','c'],['se','dans','gn','k'],['gn','c','s','couleur']] },
  'Trajet lumineux':{ d:"Une lumière court le long du chemin tracé à la main sur le dôme.", span:4, tail:.3, cat:['Motion'], forme:['Lines'], ins:[P('longueur','Longueur',.1,.01,1,.01), P('epaisseur','Épaisseur',.08,.01,.6,.01), P('niveau','Niveau',1,0,2,.01)],
    nodes:{ tm:{ t:'temps' }, rm:{ t:'remap', v:{ b0:-.1, b1:1.1 } }, tj:{ t:'trajet' }, c1:{ t:'cloche', v:{ largeur:{ in:'longueur' } } }, c2:{ t:'cloche', v:{ largeur:{ in:'epaisseur' } } }, mu:{ t:'math', o:{ op:'*' } }, dg:{ t:'degrade', o:{ grad:'Blanc' } }, s:{ t:'sortie', v:{ niveau:{ in:'niveau' } } } },
    links:[['tm','u','rm','x'],['tj','u','c1','x'],['rm','v','c1','centre'],['tj','d','c2','x'],['c1','v','mu','a'],['c2','v','mu','b'],['mu','v','dg','v'],['dg','c','s','couleur']] },
  'Échos au point':{ d:"À chaque kick, une onde part du point posé à la main sur le dôme et s'éloigne.", span:8, tail:.5, cat:['Motion'], forme:['Rings'], ins:[P('vitesse','Vitesse',.85,.1,4,.05), P('largeur','Largeur',.07,.01,.6,.01), P('niveau','Niveau',1,0,2,.01)],
    nodes:{ pt:{ t:'point' }, ec:{ t:'echos', o:{ src:'kick' }, v:{ vitesse:{ in:'vitesse' }, largeur:{ in:'largeur' } } }, dg:{ t:'degrade', o:{ grad:'Océan' } }, s:{ t:'sortie', v:{ niveau:{ in:'niveau' } } } },
    links:[['pt','dist','ec','x'],['ec','v','dg','v'],['dg','c','s','couleur']] },
};
})(typeof window!=='undefined'?(window.GRAPH=window.GRAPH||{}):(globalThis.GRAPH=globalThis.GRAPH||{}));
