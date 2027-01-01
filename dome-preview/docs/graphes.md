# Animations nodales : le langage de graphe d'Animadôme

Fichier généré par `node dome-preview/tools/mcp-animadome.js --doc` (la liste des briques vient du code : ne pas la retoucher à la main).

Une animation nodale est un petit graphe : des **briques** (nœuds) reliées par des **fils**, qui finit dans une brique **Sortie**.
Elle se fabrique à la souris dans l'onglet **GRAPH** de la page, ou s'écrit en JSON par une IA à travers les outils MCP ci-dessous.
C'est le même objet dans les deux cas : ce qu'une IA écrit, l'auteur le reprend à la main, et l'inverse.
Elle est enregistrée dans `mixes/<mix>/graphs.json`, apparaît dans EVENT BANK, se pose sur la timeline comme tout effet,
et **seuls ses paramètres exposés** (`ins`) s'animent sur la timeline (en plus de la teinte, de la position, de la vitesse et du lien à un son, communs à tous les effets).

## Les niveaux : LED, barre, forme, structure

Le plus petit élément est la LED ; une barre est une suite de LEDs ; une forme (triangle, anneau, rayon…) est un groupe de barres, pris dans une GéoList ; la structure entière est le dôme (ou toute autre forme décrite dans `graph/forme.js`).
Chaque brique calcule soit une valeur **commune à toute l'image** (le temps, le niveau d'un son), soit une valeur **par LED** (la position, un motif).
Les briques « LED », « Barre », « Forme », « Par barre » et « Par forme » donnent le niveau auquel on travaille : par exemple « Par barre » rend une valeur identique pour toutes les LEDs d'une même barre.
Un **combo** est une brique faite d'autres briques (`t:"grp"`) ; enregistré dans le mix, il devient une brique réutilisable (« Mes briques »).

## Format d'une animation

```json
{ "d": "Une phrase qui dit ce que fait l'animation.",
  "span": 4, "tail": 0.3,
  "cat": ["Motion"], "forme": ["Rings"],
  "ins": [ { "id": "vitesse", "nom": "Vitesse", "def": 1, "min": 0, "max": 4, "pas": 0.05 } ],
  "nodes": { "idDuNoeud": { "t": "typeDeBrique", "o": { "option": "valeur" }, "v": { "entree": 0.5 } } },
  "links": [ ["noeudSource", "sortie", "noeudCible", "entree"] ] }
```

- `d` : obligatoire, une phrase (affichée au survol dans le journal et dans EVENT BANK).
- `span` : durée en secondes quand on la pose ; `tail` : temps laissé ensuite pour finir de s'éteindre.
- `cat` (thèmes) parmi : Basics, Motion, Geometric, Volcano, Water, Sky, Stone, Forest, Animals. `forme` parmi : Full dome, Rings, Rays, Spirals, Bands, Lines, Sectors, Polygons, Stars, Points. Sans classement, l'animation va dans la liste « ? » : toujours classer.
- `ins` : les paramètres exposés. Identifiant en lettres et chiffres, différent de : n, span, t0, fond, slow, son, src, eff, grad, k, lean, mods, layer.
- `nodes` : chaque nœud a un type `t` (une brique de la liste plus bas), des options `o`, et des valeurs `v` pour ses entrées non reliées.
  Une valeur d'entrée est un nombre, une couleur `"#rrggbb"`, ou `{"in":"idDuParametre"}` pour la brancher sur un paramètre exposé.
- `links` : un fil va d'une sortie vers une entrée. Une entrée ne reçoit qu'un fil ; pas de boucle.
- Les positions `x`, `y` des nœuds sont **facultatives** : sans elles, le graphe est rangé automatiquement.
- Combo local : `{ "t":"grp", "nom":"…", "g": { "ins":[{ "id":"e1","nom":"…","t":"n","def":0 }], "nodes":{…}, "links":[…] } }` ; ses sorties sont ses nœuds `sortieG` (option `id`, entrée `v` à relier : un nombre ou une couleur), ses entrées se lisent dedans par `{"in":"e1"}`. La liste `outs` d'un combo n'est pas à écrire : elle est recalculée.

## Règles

1. Une seule brique **Sortie** au premier niveau ; son entrée « Couleur » doit être reliée (sinon rien ne s'allume).
2. Une animation est une **fonction pure du temps** : pas de hasard qui change d'une image à l'autre (la brique Hasard est fixe par LED ou par barre), aucun passage abrupt : la Sortie fait le fondu d'entrée et de sortie.
3. **Par défaut une animation ne suit pas le son.** N'employer « Son » ou « Rythme » que si la demande le dit ; choisir alors la source avec l'outil `sources_son` (les stems sont le meilleur lien au rythme : batterie pour les coups, basse pour les nappes).
4. Exposer peu de paramètres (2 à 5), ceux qu'un auteur voudra animer : vitesse, largeur, teinte, densité, force du lien au son.
5. Nom : 18 caractères au plus, sans # | + @ " < > : * / \, différent de tout effet existant.
6. Le noir est une couleur : laisser respirer. Un niveau de 0 à 1 qui découpe une couleur passe par « Intensité » (`gain`).
7. Toujours vérifier (`verifier_animation`) avant d'écrire, et corriger chaque erreur : elles nomment le nœud en cause.

## Démarche pour une IA (outils MCP `animadome`)

1. `guide` (ce texte), `lister_mixes`, puis `lister_animations` du mix pour ne pas refaire ce qui existe.
2. Partir si possible d'un graphe tout fait : `lister_modeles` (modèles et bibliothèque convertie, c'est-à-dire les effets de l'outil réécrits en nœuds), `lire_modele`, puis adapter. Sinon écrire le graphe ; `verifier_animation` jusqu'à ce qu'il soit valide ; `ecrire_animation`.
3. Pour retoucher : `lire_animation`, modifier, `ecrire_animation` avec `remplacer:true`.
4. Dire à l'auteur le nom de l'animation et ses paramètres. C'est lui qui la pose sur la timeline : ne jamais modifier `events-timing.json` ni `graphs.json` à la main.

Autres outils : `sources_son`, `lire_brique`, `ecrire_brique`, `supprimer_brique`, `supprimer_animation`.

## La brique Prompt (animations « full IA »)

Pour ce qui ne se fabrique pas en briques (morph de transition, effet trop long ou trop varié), le nœud `prompt` porte un texte (`o.texte` : ce que le nœud doit faire) et le nom d'un code (`o.fx`) : un effet écrit en JavaScript selon `dome-preview/docs/moteur-effets.md`, comme tout effet de l'outil. Le graphe ne contient jamais de code.
Ce code lit `p.pr1` à `p.pr4` (0 à 1) : les quatre réglages libres du nœud (entrées `a` à `d`, à nommer dans `o.noms`, par exemple `"Densité, Largeur"`), exposables comme toute entrée.
Le nœud sort sa couleur (`c`) et un masque de 0 à 1 (`m`). Pour un morph, brancher `m` sur le `k` (Dose) d'un « Mélange de couleurs » en mode `fondu`, entre les deux images. Tant que `o.fx` est vide, le nœud sort du noir.
Demande « brique Prompt » : écrire le code, puis inscrire son nom dans `o.fx` (et `o.noms`) avec `ecrire_animation`. Préférer de vraies briques chaque fois que c'est possible.

## Exemples

Un anneau qui part du centre (paramètres Vitesse et Largeur) :

```json
{"d":"Un anneau part du centre et s'élargit jusqu'au bord.","span":4,"tail":0.3,"cat":["Motion"],"forme":["Rings"],"ins":[{"id":"vitesse","nom":"Vitesse","def":1,"min":0,"max":4,"pas":0.05},{"id":"largeur","nom":"Largeur","def":0.09,"min":0.02,"max":0.6,"pas":0.01}],"nodes":{"tm":{"t":"temps","v":{"vitesse":{"in":"vitesse"}}},"m":{"t":"math","o":{"op":"*"},"v":{"b":0.3}},"fr":{"t":"fonction","o":{"f":"fract"}},"mm":{"t":"math","o":{"op":"*"},"v":{"b":1.15}},"an":{"t":"Anneau","v":{"largeur":{"in":"largeur"}}},"dg":{"t":"degrade","o":{"grad":"Blanc"}},"s":{"t":"sortie"}},"links":[["tm","t","m","a"],["m","v","fr","x"],["fr","v","mm","a"],["mm","v","an","rayon"],["an","v","dg","v"],["dg","c","s","couleur"]]}
```

Une animation liée au rythme (chaque kick allume la couronne suivante) :

```json
{"d":"À chaque kick, la couronne suivante s'allume d'un bloc puis retombe.","span":8,"tail":0.5,"cat":["Geometric"],"forme":["Rings"],"ins":[{"id":"retombee","nom":"Retombée (s)","def":0.3,"min":0.05,"max":2,"pas":0.01}],"nodes":{"ry":{"t":"rythme","v":{"chute":{"in":"retombee"}}},"md":{"t":"math","o":{"op":"mod"},"v":{"b":4}},"dv":{"t":"math","o":{"op":"/"},"v":{"b":3}},"fo":{"t":"forme","o":{"liste":"Anneaux"}},"cl":{"t":"cloche","v":{"largeur":0.2}},"mu":{"t":"math","o":{"op":"*"}},"dg":{"t":"degrade","o":{"grad":"Feu"}},"gn":{"t":"gain"},"s":{"t":"sortie"}},"links":[["ry","n","md","a"],["md","v","dv","a"],["fo","rang","cl","x"],["dv","v","cl","centre"],["cl","v","mu","a"],["ry","env","mu","b"],["mu","v","dg","v"],["dg","c","gn","c"],["fo","dans","gn","k"],["gn","c","s","couleur"]]}
```

Chaque triangle prend une teinte d'un bloc (travail au niveau « forme ») :

```json
{"d":"Chaque triangle prend d'un bloc une teinte qui tourne lentement avec sa place sur la structure.","span":8,"tail":0.5,"cat":["Geometric"],"forme":["Polygons"],"ins":[{"id":"vitesse","nom":"Vitesse","def":1,"min":0,"max":4,"pas":0.05}],"nodes":{"p":{"t":"pos"},"tm":{"t":"temps","v":{"vitesse":{"in":"vitesse"}}},"m":{"t":"math","o":{"op":"*"},"v":{"b":0.08}},"a":{"t":"math","o":{"op":"+"}},"pf":{"t":"parForme","o":{"liste":"TRIs"}},"ts":{"t":"tsv"},"gn":{"t":"gain"},"s":{"t":"sortie"}},"links":[["p","a","a","a"],["tm","t","m","a"],["m","v","a","b"],["a","v","pf","v"],["pf","v","ts","t"],["ts","c","gn","c"],["pf","dans","gn","k"],["gn","c","s","couleur"]]}
```

## Les briques

### Types de données

Chaque entrée et chaque sortie a un type : `couleur` (Couleur), `nombre` (Nombre), `signal` (Signal (0 à 1)), `temps` (Temps (secondes)), `angle` (Angle (tours)), `entier` (Entier).
Un lien ne relie que deux prises du même type. `nombre` est le type passe-partout des nombres : il se branche sur tout sauf une couleur.
Pour passer d'un type précis à un autre (un `temps` dans un `angle`, un `entier` dans un `signal`…), passer par une brique de calcul (`math`, `fonction`, `remap`…), qui sort un `nombre`. Une couleur ne devient un nombre que par `lum` ; un nombre ne devient une couleur que par `tsv`, `degrade`, `rvb` ou `gain`.
Un lien qui ne respecte pas cette règle est signalé en remarque par le contrôle.

### Entrées

- **`temps`** (Temps) : Le temps de l'animation : t en secondes depuis son début (multiplié par la vitesse), son avancement de 0 à 1, le temps du morceau, l'instant où elle commence dans le morceau et sa durée posée.
  - entrées : `vitesse` Vitesse (nombre, 1) ; `decalage` Décalage (s) (temps, 0)
  - sorties : `t` t (s) (temps) ; `u` avancement (signal) ; `mix` temps du mix (temps) ; `depart` instant de départ (s) (temps) ; `duree` durée posée (s) (temps) ; `poids` poids (fondu entre phases) (signal)
- **`pos`** (Position) : Où se trouve chaque LED : x (gauche -1, droite 1), y (bas -1, haut 1), r (0 au centre, 1 au bord), angle en tours (0 à 1), hauteur (1 au sommet), et sa place dans l'emprise de la structure de 0 à 1 (de gauche à droite, de haut en bas).
  - sorties : `x` x (nombre) ; `y` y (nombre) ; `r` r (centre vers bord) (nombre) ; `a` angle (tours) (angle) ; `h` hauteur (nombre) ; `u` de gauche à droite (0 à 1) (nombre) ; `v` de haut en bas (0 à 1) (nombre)
- **`son`** (Son) : Le niveau d'une source de son à l'instant joué, de 0 à 1 : un stem (batterie, basse, voix, synthés), un son reconnu du mix, ou une bande du mix entier.
  - réglage `o.src` (Source) : `stem:drums`, `stem:bass`, `stem:vocals`, `stem:other`, `bass`, `mid`, `high`, `rms`, `flux`, `vocals`, ou `sn:<son reconnu du mix>` ; par défaut `stem:drums`
  - sorties : `niv` niveau (signal)
- **`rythme`** (Rythme) : Les coups d'une source : kicks, frappes, temps et mesures du morceau, ou les attaques d'un stem précis (batterie, basse, voix, synthés) ou d'un son reconnu. Donne une impulsion qui retombe après chaque coup, le nombre de coups déjà joués, le temps depuis le dernier, sa force, et l'avancement jusqu'au coup suivant.
  - réglage `o.src` (Coups) : `kick`, `hit`, `beat`, `mesure`, `stem:drums`, `stem:bass`, `stem:vocals`, `stem:other`, ou `sn:<son reconnu du mix>` ; par défaut `kick`
  - entrées : `chute` Retombée (s) (temps, 0.14) ; `force` Force minimale (1 à 9) (entier, 1)
  - sorties : `env` impulsion (signal) ; `n` compteur (entier) ; `age` temps depuis (s) (temps) ; `force` force du coup (0 à 1) (signal) ; `phase` avancement vers le suivant (signal)
- **`nombre`** (Nombre) : Un nombre fixe, à brancher partout où il sert (et à exposer pour l'animer sur la timeline).
  - entrées : `v` Valeur (nombre, 1)
  - sorties : `v` valeur (nombre)

### Niveaux : LED, barre, forme

- **`led`** (LED) : Le niveau le plus bas : chaque LED, avec un hasard fixe, son rang (0 à 1) et son numéro.
  - sorties : `alea` hasard par LED (signal) ; `rang` rang (0 à 1) (signal) ; `no` numéro (entier)
- **`barre`** (Barre) : La barre qui porte la LED : son rang (0 à 1), la place de la LED le long de la barre, un hasard fixe par barre, son orientation, son numéro, sa place parmi les barres (0, 1, 2…) et le nombre de barres.
  - sorties : `rang` rang (0 à 1) (signal) ; `u` le long de la barre (signal) ; `alea` hasard par barre (signal) ; `angle` orientation (angle) ; `no` numéro (entier) ; `ordre` place (0, 1, 2…) (entier) ; `n` nombre de barres (entier)
- **`forme`** (Forme) : Les formes d'une liste géométrique (anneaux, triangles, rayons…) : la LED en fait-elle partie, le rang de sa forme, un hasard par forme, la distance au centre de sa forme.
  - réglage `o.liste` (Liste) : le nom d'une liste géométrique (`Anneaux`, `TRIs`, `Rayons`, `BARRES`…) ; par défaut `Anneaux`
  - entrées : `el` Forme n° (-1 = toutes) (entier, -1)
  - sorties : `dans` dans la forme (signal) ; `rang` rang de la forme (signal) ; `alea` hasard par forme (signal) ; `dist` distance à son centre (nombre)
- **`parBarre`** (Par barre) : Monte d'un niveau : la valeur d'entrée devient la même sur toute la barre (celle de son milieu). La barre s'allume donc d'un seul bloc.
  - entrées : `v` Valeur (nombre, 0)
  - sorties : `v` valeur par barre (nombre)
- **`parForme`** (Par forme) : Monte de deux niveaux : la valeur d'entrée devient la même sur toute une forme de la liste (anneau, triangle…) ; 0 hors de la liste.
  - réglage `o.liste` (Liste) : le nom d'une liste géométrique (`Anneaux`, `TRIs`, `Rayons`, `BARRES`…) ; par défaut `TRIs`
  - entrées : `v` Valeur (nombre, 0)
  - sorties : `v` valeur par forme (nombre) ; `dans` dans la liste (signal)

### Nombres

- **`math`** (Calcul) : Une opération entre deux nombres.
  - réglage `o.op` (Opération) : `+` additionner, `-` soustraire, `*` multiplier, `/` diviser, `min` le plus petit, `max` le plus grand, `pow` puissance, `mod` modulo ; par défaut `*`
  - entrées : `a` A (nombre, 0) ; `b` B (nombre, 1)
  - sorties : `v` résultat (nombre)
- **`fonction`** (Fonction) : Transforme un nombre : sinus, valeur absolue, partie décimale, borné entre 0 et 1…
  - réglage `o.f` (Fonction) : `sin` sinus (radians), `cos` cosinus (radians), `abs` valeur absolue, `fract` partie décimale, `floor` arrondi vers le bas, `sqrt` racine, `inv` 1 - x, `clamp` borné 0 à 1, `smooth` adouci 0 à 1, `sq` carré, `exp` exponentielle ; par défaut `clamp`
  - entrées : `x` x (nombre, 0)
  - sorties : `v` résultat (nombre)
- **`remap`** (Plage) : Ramène un nombre d'une plage à une autre (bornée) : de [de, à] vers [vers, jusqu'à].
  - entrées : `x` x (nombre, 0) ; `a0` de (nombre, 0) ; `a1` à (nombre, 1) ; `b0` vers (nombre, 0) ; `b1` jusqu'à (nombre, 1)
  - sorties : `v` résultat (nombre)
- **`melange`** (Mélange) : Passe d'un nombre A à un nombre B selon la dose (0 = A, 1 = B).
  - entrées : `a` A (nombre, 0) ; `b` B (nombre, 1) ; `k` Dose (signal, 0.5)
  - sorties : `v` résultat (nombre)
- **`si`** (Si) : Si A est plus grand que B, rend « alors », sinon rend « sinon ».
  - entrées : `a` A (nombre, 0) ; `b` B (nombre, 0.5) ; `alors` alors (nombre, 1) ; `sinon` sinon (nombre, 0)
  - sorties : `v` résultat (nombre)
- **`hasard`** (Hasard) : Un nombre au hasard entre 0 et 1, toujours le même pour une même graine (nombre entier).
  - entrées : `n` Graine (entier, 0)
  - sorties : `v` hasard (signal)
- **`polaire`** (Polaire) : Change x, y en distance au centre et en angle (tours).
  - entrées : `x` x (nombre, 0) ; `y` y (nombre, 0)
  - sorties : `r` distance (nombre) ; `a` angle (tours) (angle)
- **`tourne`** (Tourne) : Fait tourner un point x, y autour du centre, d'un angle en tours.
  - entrées : `x` x (nombre, 0) ; `y` y (nombre, 0) ; `angle` Angle (tours) (angle, 0)
  - sorties : `x` x (nombre) ; `y` y (nombre)
- **`ecart`** (Écart d'angle) : Le plus court écart entre deux angles comptés en tours (de 0 à 0,5) : sert à dessiner un secteur, un rayon ou une tête qui tourne, sans couture.
  - entrées : `a` Angle A (tours) (angle, 0) ; `b` Angle B (tours) (angle, 0)
  - sorties : `v` écart (0 à 0,5) (angle)

### Motifs

- **`onde`** (Onde) : Une oscillation régulière de 0 à 1 : sinus, triangle, dent de scie ou créneau ; x compte les tours.
  - réglage `o.forme` (Forme) : `sin` sinus, `tri` triangle, `scie` dent de scie, `carre` créneau ; par défaut `sin`
  - entrées : `x` x (tours) (nombre, 0) ; `rapport` Part allumée (créneau) (signal, 0.5)
  - sorties : `v` 0 à 1 (signal)
- **`bande`** (Bandes) : Des bandes de lumière régulières : une bande par tour de x, d'autant plus fine que la finesse est grande.
  - entrées : `x` x (tours) (nombre, 0) ; `finesse` Finesse (nombre, 1.6)
  - sorties : `v` 0 à 1 (signal)
- **`cloche`** (Tache) : Une tache douce : 1 quand x vaut le centre, puis s'efface sur la largeur.
  - entrées : `x` x (nombre, 0) ; `centre` Centre (nombre, 0) ; `largeur` Largeur (nombre, 0.1)
  - sorties : `v` 0 à 1 (signal)
- **`seuil`** (Seuil) : 0 sous le bas, 1 au-dessus du haut, passage adouci entre les deux.
  - entrées : `x` x (nombre, 0) ; `bas` Bas (nombre, 0) ; `haut` Haut (nombre, 1)
  - sorties : `v` 0 à 1 (signal)
- **`bruit`** (Bruit) : Des nappes irrégulières et douces, de 0 à 1, selon deux nombres (par exemple la position, décalée par le temps pour les faire couler).
  - entrées : `x` x (nombre, 0) ; `y` y (nombre, 0)
  - sorties : `v` 0 à 1 (signal)
- **`decroit`** (Retombée) : Vaut 1 au départ puis retombe : x est le temps écoulé en secondes, la durée règle la vitesse de la retombée.
  - entrées : `x` Temps écoulé (s) (temps, 0) ; `duree` Durée (s) (temps, 0.3)
  - sorties : `v` 0 à 1 (signal)
- **`etincelle`** (Étincelles) : Des LEDs s'allument au hasard puis s'éteignent en quelques images : la densité règle combien, la cadence leur renouvellement, la traîne le nombre d'images pendant lesquelles chacune s'efface.
  - entrées : `t` Temps (s) (temps, temps de l'animation) ; `densite` Densité (signal, 0.05) ; `cadence` Cadence (par s) (nombre, 12) ; `traine` Traîne (images) (entier, 4)
  - sorties : `v` 0 à 1 (signal)
- **`points`** (Points qui dérivent) : Des points lumineux dérivent du centre vers le bord (ou vers le centre avec une vitesse négative) en vacillant, chacun sur son rayon : cendres, pollens, lucioles. La graine change le tirage.
  - entrées : `t` Temps (s) (temps, temps de l'animation) ; `nombre` Nombre (entier, 26) ; `graine` Graine (tirage) (entier, 0) ; `vitesse` Vitesse (nombre, 1) ; `taille` Taille (nombre, 0.04) ; `derive` Dérive (nombre, 0.35) ; `vacille` Vacillement (signal, 0.4) ; `portee` Portée (1 = le bord) (nombre, 1.25)
  - sorties : `v` lumière (signal)
- **`bulles`** (Bulles) : Des bulles naissent au bord l'une après l'autre, montent vers le centre en dérivant puis éclatent. Deux sorties : le corps des bulles et leur éclat, à colorer séparément.
  - entrées : `t` Temps (s) (temps, temps de l'animation) ; `duree` Durée du lâcher (s) (temps, 9) ; `nombre` Nombre (entier, 14) ; `graine` Graine (tirage) (entier, 0) ; `taille` Taille (nombre, 0.06) ; `portee` Portée (1 = le bord) (nombre, 1.25)
  - sorties : `v` corps (signal) ; `eclat` éclat (signal)
- **`echos`** (Échos des coups) : Chaque coup d'une source lance une onde qui s'éloigne ; plusieurs ondes peuvent se suivre, chacune s'efface en avançant. L'entrée Distance dit de quoi l'onde s'éloigne : le centre (r de Position), un point posé à la main, le départ d'une flèche…
  - réglage `o.src` (Coups) : `kick`, `hit`, `beat`, `mesure`, `stem:drums`, `stem:bass`, `stem:vocals`, `stem:other`, ou `sn:<son reconnu du mix>` ; par défaut `kick`
  - entrées : `x` Distance (nombre, 0) ; `vitesse` Vitesse (nombre, 0.85) ; `largeur` Largeur (nombre, 0.07) ; `vie` Durée de vie (s) (temps, 1.5) ; `force` Force minimale (1 à 9) (entier, 1) ; `depart` Onde au départ (0 ou 1) (nombre, 1)
  - sorties : `v` lumière (signal)

### Couleurs

- **`couleur`** (Couleur) : Une couleur fixe.
  - réglage `o.hex` (Couleur) : `#rrggbb` ; par défaut `#ffffff`
  - sorties : `c` couleur (couleur)
- **`degrade`** (Dégradé) : Change un nombre de 0 à 1 en couleur, le long d'un dégradé (du plus sombre au plus clair).
  - réglage `o.grad` (Dégradé) : `Blanc`, `Lave`, `Feu`, `Océan`, `Violet`, `Arc-en-ciel`, ou `"#rrggbb>#rrggbb>…"` ; par défaut `Blanc`
  - entrées : `v` Valeur (signal, 0)
  - sorties : `c` couleur (couleur)
- **`tsv`** (Teinte) : Fabrique une couleur avec une teinte (en tours : 0 rouge, 0,33 vert, 0,66 bleu), une saturation et une luminosité.
  - entrées : `t` Teinte (tours) (angle, 0) ; `s` Saturation (signal, 1) ; `v` Luminosité (signal, 1)
  - sorties : `c` couleur (couleur)
- **`rvb`** (Rouge vert bleu) : Fabrique une couleur à partir de trois nombres.
  - entrées : `r` Rouge (signal, 1) ; `g` Vert (signal, 1) ; `b` Bleu (signal, 1)
  - sorties : `c` couleur (couleur)
- **`gain`** (Intensité) : Multiplie une couleur par un nombre : c'est ainsi qu'un motif (0 à 1) découpe une couleur.
  - entrées : `c` Couleur (couleur, #ffffff) ; `k` Intensité (nombre, 1)
  - sorties : `c` couleur (couleur)
- **`melangeC`** (Mélange de couleurs) : Combine deux couleurs : fondu, addition, multiplication, écran ou la plus claire des deux ; la dose règle la part de B.
  - réglage `o.mode` (Mode) : `fondu` fondu, `plus` ajouter, `fois` multiplier, `ecran` écran, `clair` la plus claire ; par défaut `plus`
  - entrées : `a` A (couleur, #ffffff) ; `b` B (couleur, #ffffff) ; `k` Dose (signal, 1)
  - sorties : `c` couleur (couleur)
- **`lum`** (Luminosité) : La luminosité d'une couleur, en nombre de 0 à 1.
  - entrées : `c` Couleur (couleur, #ffffff)
  - sorties : `v` luminosité (signal)
- **`palette`** (Palette) : Les palettes des effets de l'outil : selon la distance au centre, donne une teinte (en tours) et une saturation, à brancher sur la brique Teinte.
  - réglage `o.pal` (Palette) : `fire` feu (jaune au centre, rouge au bord), `ember` braise, `lava` lave, `violet` violet, `ocean` océan (bleus, quelques LEDs orangées) ; par défaut `fire`
  - entrées : `r` Distance (0 centre, 1 bord) (nombre, 0)
  - sorties : `t` teinte (tours) (angle) ; `s` saturation (signal)

### À la main, sur le dôme

- **`direction`** (Direction) : Une flèche tracée à la main sur le dôme 2D. Donne, pour chaque LED, où elle se trouve le long de la flèche (0 au départ, 1 à la pointe, et ça continue au-delà), son écart sur le côté (positif à gauche) et sa distance au départ : de quoi faire avancer un motif dans le sens voulu.
  - entrées : `x0` Départ x (nombre, -0.6) ; `y0` Départ y (nombre, 0) ; `x1` Pointe x (nombre, 0.6) ; `y1` Pointe y (nombre, 0)
  - sorties : `u` le long de la flèche (nombre) ; `d` écart sur le côté (nombre) ; `dist` distance au départ (nombre)
- **`point`** (Point) : Un point posé à la main sur le dôme 2D. Donne, pour chaque LED, sa distance à ce point et son angle autour de lui : un centre déplacé pour un anneau, des rayons, une onde.
  - entrées : `x` x (nombre, 0) ; `y` y (nombre, 0)
  - sorties : `dist` distance au point (nombre) ; `a` angle autour du point (tours) (angle) ; `dx` écart x (nombre) ; `dy` écart y (nombre)
- **`selection`** (Sélection) : Des barres choisies à la main sur le dôme 2D (clic ou glissé). Donne : la LED est-elle dans le choix, le rang de sa barre dans l'ordre où elles ont été choisies (de 0 à 1), sa place (0, 1, 2…) et le nombre de barres choisies. Rien de choisi : toute la structure, dans l'ordre des barres.
  - réglage `o.sel` (Barres) : les numéros des barres choisies, dans l'ordre voulu (`"12,45,7"`) ; vide = toutes les barres ; par défaut `(vide)`
  - sorties : `dans` dans le choix (signal) ; `rang` rang dans le choix (0 à 1) (signal) ; `ordre` place (0, 1, 2…) (entier) ; `n` nombre choisi (entier)
- **`trajet`** (Trajet) : Un chemin tracé à la main sur le dôme 2D. Donne, pour chaque LED, où elle se trouve le long du chemin (0 au départ, 1 à l'arrivée) et à quelle distance elle en est : de quoi faire courir une lumière sur un dessin libre.
  - réglage `o.pts` (Chemin) : les points du chemin, `"x,y x,y …"` (x de -1 à gauche à 1 à droite, y de -1 en bas à 1 en haut) ; par défaut `-0.7,-0.25 -0.35,0.3 0,-0.05 0.35,0.3 0.7,-0.25`
  - sorties : `u` le long du chemin (0 à 1) (signal) ; `d` distance au chemin (nombre)

### Effets et combos

- **`effet`** (Effet existant) : Un effet déjà écrit dans Animadôme (banque ou effet de l'outil), utilisé comme une brique : il rend ses couleurs, à recolorer, découper ou mélanger.
  - réglage `o.fx` (Effet) : le nom d'un effet existant ; par défaut `Étincelles`
  - réglage `o.reglages` (Réglages (JSON)) ; par défaut `(vide)`
  - entrées : `t` Temps (s) (temps, temps de l'animation) ; `niveau` Niveau (nombre, 1)
  - sorties : `c` couleur (couleur)
- **`prompt`** (Prompt (IA)) : Un nœud écrit par l'IA à partir d'un texte, pour ce qui ne se fabrique pas en briques : morph de transition, effet trop long ou trop varié. Il garde des réglages à exposer, une couleur et un masque (0 à 1) en sortie.
  - réglage `o.texte` (Prompt) ; par défaut `(vide)`
  - réglage `o.fx` (Code) ; par défaut `(vide)`
  - réglage `o.noms` (Noms des réglages) ; par défaut `(vide)`
  - entrées : `t` Temps (s) (temps, temps de l'animation) ; `niveau` Niveau (nombre, 1) ; `a` Réglage 1 (signal, 0.5) ; `b` Réglage 2 (signal, 0.5) ; `c` Réglage 3 (signal, 0.5) ; `d` Réglage 4 (signal, 0.5)
  - sorties : `c` couleur (couleur) ; `m` masque (signal)

### Sortie

- **`sortie`** (Sortie) : Ce qui part vers les LEDs : une couleur et un niveau. Les fondus d'entrée et de sortie adoucissent le début et la fin quand l'animation est posée comme event.
  - réglage `o.poids` (Poids du moteur) : `oui` appliqué ici (habituel), `non` déjà compté dans le graphe (sortie « poids » du Temps) ; par défaut `oui`
  - entrées : `couleur` Couleur (couleur, #000000) ; `niveau` Niveau (nombre, 1) ; `entree` Fondu d'entrée (s) (temps, 0.25) ; `fin` Fondu de sortie (s) (temps, 0.35)
- **`sortieG`** (Sortie du combo) : Une sortie de ce combo : ce qui y est branché ressort sur le nœud du combo, au niveau du dessus.
  - réglage `o.id` (Sortie) ; par défaut `v`
  - entrées : `v` Valeur (*, 0)

### Combos de l'outil (des briques faites de briques ; on peut y entrer)

- **`Anneau`** : Un anneau de lumière autour du centre, de rayon et de largeur réglables.
  - entrées : `rayon` Rayon (nombre, 0.5) ; `largeur` Largeur (nombre, 0.1)
  - sorties : `v` 0 à 1 (nombre)
- **`Rayons`** : Des rayons du centre vers le bord : leur nombre, leur finesse et leur rotation (en tours).
  - entrées : `nombre` Nombre (nombre, 5) ; `finesse` Finesse (nombre, 3) ; `rotation` Rotation (tours) (nombre, 0)
  - sorties : `v` 0 à 1 (nombre)
- **`Spirale`** : Des bras qui s'enroulent du centre vers le bord.
  - entrées : `bras` Bras (nombre, 2) ; `enroulement` Enroulement (nombre, 1.2) ; `finesse` Finesse (nombre, 2) ; `rotation` Rotation (tours) (nombre, 0)
  - sorties : `v` 0 à 1 (nombre)
- **`Balayage`** : Une barre de lumière droite qui traverse la structure : sa position (-1 à 1), sa direction (en tours) et sa largeur.
  - entrées : `position` Position (nombre, 0) ; `angle` Direction (tours) (nombre, 0) ; `largeur` Largeur (nombre, 0.15)
  - sorties : `v` 0 à 1 (nombre)
- **`Scintille`** : Des LEDs qui s'allument au hasard, à une cadence donnée ; la densité règle combien.
  - entrées : `densite` Densité (nombre, 0.05) ; `cadence` Cadence (par s) (nombre, 12)
  - sorties : `v` 0 ou 1 (nombre)
- **`Respire`** : Une respiration lente et régulière, entre un creux et 1.
  - entrées : `tempo` Tempo (par s) (nombre, 0.35) ; `creux` Creux (nombre, 0)
  - sorties : `v` creux à 1 (nombre)
