# Changelog

## v4.0.0 — 2027-01-01

**Sons du mix**
- SAM Audio s'installe sur un nouvel ordinateur depuis une copie du modèle (dossier ou adresse https), sans attendre l'accord de Meta ni créer de compte : voir le README. Si le téléchargement échoue, l'installation l'explique.

**EVENT BANK**
- Filtre **Utilisés dans ce mix** : seulement les effets déjà employés dans le mix en cours.

**Animations nodales (onglet GRAPH)**
- Nouvel onglet **GRAPH** : une animation se fabrique en reliant des briques (temps, position, son, rythme, motifs, couleurs) jusqu'à une Sortie.
- Le dôme reste le visualiseur, en 2D, 3D ou Cinematic : il montre l'animation en direct, **Seule** ou **Sur le mix**, ou la sortie du **Nœud sélectionné**.
- Niveaux LED, barre, forme : une brique peut agir par LED, par barre ou par forme d'une GéoList.
- Combos : plusieurs briques groupées en une seule, dans laquelle on entre ; enregistrables comme briques du mix.
- Seuls les paramètres exposés (◇) d'une animation s'animent sur la timeline, avec leurs clefs et leurs courbes.
- Briques Son et Rythme : stems, sons reconnus, kicks, temps et mesures.
- **39 effets de l'outil sont désormais rendus par leur graphe** (les 16 de la banque, Flash, Onde de choc, Spirale, Marée, Aurore, Déflagration, Langue, Rouleau…) : même rendu (Pyrobeats, Sylvasonic et Paradiseislst mesurés à plus de 99,8 % de la 3.2.0), et leurs paramètres exposés s'animent sur la timeline.
- **Tout effet a son graphe** : le bouton **Graphe** de chaque effet d'EVENT BANK ouvre ses nœuds (version convertie, ou brique Prompt au rendu identique).
- Brique **Prompt (IA)**, pour ce qui ne se fabrique pas en briques (morph, effet trop long ou trop varié) : un texte, le code que l'IA écrit d'après ce texte, quatre réglages à exposer, une couleur et un masque en sortie.
- Dans GRAPH, en « Seule », la timeline est celle de l'animation, lue en boucle.
- **Types de données** : chaque prise a la couleur de son type (couleur, nombre, signal, temps, angle, entier) ; un fil ne relie que des types qui vont ensemble, et ce qui ne peut pas le recevoir se grise quand on le tire.
- **Gestes** : Y maintenu = ciseaux ; secouer un nœud le détache ; le glisser sur un fil l'y insère.
- **Visualiseurs** (◉) : chaque nœud montre en direct ce qu'il sort (dôme en petit, ou courbe dans le temps).
- Briques « À la main » : Direction, Point, Sélection de barres et Trajet se règlent en dessinant directement sur le dôme 2D (flèche, point, barres choisies dans l'ordre, chemin libre).
- Un clic sur un effet posé (timeline ou journal) affiche son panneau à la place des onglets ; le désélectionner le referme. On y trouve le **viewer de l'effet** (l'effet seul, en boucle, pause au clic, avec ses clés), sa couleur et sa luminosité au sélecteur visuel (roue, carré ou anneau + triangle), sa position et ses paramètres exposés. Le dôme et la timeline de la page restent ceux du mix.
- **Boucle**, **bounce** et **reverse** : sur un effet posé, en boucle ou bounce la poignée de fin n'en change plus la vitesse (plus long, l'animation se rejoue, ou fait l'aller-retour) ; reverse la joue à l'envers.
- **Layers** : en Vue Phase, chaque effet posé est un layer à la couleur moyenne de son animation, dans une rangée (on le glisse vers le haut pour le passer par-dessus). Chaque layer a son mode de fusion (ajouter, recouvrir, écran, éclaircir, multiplier) et ses fondus d'entrée et de sortie : Ctrl + glisser sur son bord gauche ou droit.
- Corrigé : teinter un effet blanc posé par-dessus un autre donnait des teintes au hasard LED par LED.
- Les animations nodales sont dans EVENT BANK et dans le journal comme les autres, et partent avec les phases publiées.
- Accès facultatif pour une IA locale (serveur MCP `tools/mcp-animadome.js`, Node.js) : elle écrit le même graphe, vérifié avant d'être enregistré, que l'on reprend à la main.

**Tutoriels**
- Images refaites, avec une nouvelle étape « Fabriquer ses animations » (bouton **?** et README).

## v3.2.0 — 2026-12-30

**Sons du mix**
- « Select Audio files » : cases « Mon audio contient… » (animaux, bruitages ou voix, ambiances). Seul l'outil coché s'installe, au clic sur « Valider ».
- Les sons reconnus sont isolés un par un et plaçables dans le dôme ; le JOURNAL dit quel son chaque animation suit. Le descriptif d'un nouveau mix est proposé d'après eux.
- SAM Audio (Meta, facultatif, licence à accepter) isole nettement mieux : 16 dB de propreté au lieu de 8 sur 51 bruits de test.
- DL YOUTUBE : la qualité se vérifie toute seule dès qu'une adresse est collée ; titre et qualité s'affichent de nouveau (« undefined ») ; les erreurs de YouTube sont expliquées en français.
- « Artistes et morceaux » : bouton « Chercher les titres » (Shazam), qui propose une liste à relire.
- Son du mix absent : les animations se lisent quand même.

**AMBISONIE**
- Une ligne par son, avec sa mini timeline, symétrie et double symétrie ; les sons cochés et leurs clefs s'affichent aussi sur la grande timeline.
- « Anim auto » (nécessite une IA) refait l'animation liée à un son, et recommence quand sa place change.
- Par défaut, une animation ne suit plus les sons (tous les mix) ; case « linker à un son » pour qu'elle en suive un.

**Animations**
- Un effet sélectionné se déplace sur le dôme (croix verte ou champs X et Y) ; chaque déplacement pose une clef (autokey, touche K).
- Étirer un event le retime vraiment : il commence et finit avec sa bande.
- Nouveaux effets : « Gyrophare », « Volaille », « Tracteur », et l'anim secondaire « OndeClave ».
- Les interrupteurs du JOURNAL sont propres à chaque mix.

**EVENT BANK**
- Chaque effet est une vignette animée ; un clic ouvre son texte et ses réglages, sans rien jouer sur le dôme.
- On glisse un effet sur la timeline pour le poser, ou sur un titre de catégorie pour le ranger.
- Deux classements au choix : par thèmes, ou par géométrie (anneaux, rayons, spirales, lignes, polygones, étoiles…). Un effet peut être dans plusieurs listes ; un effet pas encore rangé attend dans la liste « ? ».
- Les catégories sont en haut : un clic affiche tous leurs effets, du plus global au plus local. Deux nouvelles : « Motion » (dont « Course de barres » et « Fuite ») et « Animals ». Couleur désaturée par défaut, sauf pour les effets à plusieurs teintes.
- « Vague diagonale » devient « Vague continue », « Lave bruitée » devient « Noise A » (les mix qui les utilisent marchent toujours). « Transe », « Arpège » et « Volute » passent dans Geometric.

**Interface**
- Les phrases d'explication des onglets s'affichent au survol de leur titre.
- Bandeau du haut caché : il s'ouvre quand la souris va en haut de l'écran, et reste ouvert tant qu'il y a un point à vérifier ou une barre de chargement.
- Icône de calepin à droite du titre : version, PUBLISH et UPDATE.
- « Points à vérifier » : boutons « Résolu » et « Ignorer » ; les points ignorés se retrouvent dans le calepin.
- GéoLists : nouvelle liste « BARRES » ; « Désélectionner GéoLists » apparaît aussi en 2D et en 3D.
- Un clic sur le haut-parleur coupe ou remet le son ; en 3D, un clic simple lance ou met en pause.
- « Créer nouveau mix » ne demande plus que le titre ; « Description auto » à partir de l'analyse ou du nuancier.
- Tutoriels « ? » : plus rien ne défile tout seul.
- Insérer, déplacer ou supprimer une phase marche aussi sur un mix tout neuf.

## v3.1.1 — 2026-12-22

**Corrections (relecture complète de l'outil)**
- Un event posé automatiquement que tu déplaces, étires ou supprimes garde ta modification après rechargement ; son interrupteur ⏻ le suit.
- Déplacer, insérer ou supprimer une phase emmène aussi ses courbes et ses interrupteurs.
- « Update phase » récupère aussi une phase que tu n'avais pas encore dans ton mix.
- Un message s'affiche si un event ou une courbe n'a pas pu être enregistré (serveur arrêté).
- Publication : un envoi interrompu reprend au clic suivant ; deux personnes qui modifient le même CONTEXT.md gardent chacune leurs lignes ; ta version la plus récente d'une phase l'emporte sur ta version en ligne.
- AMBISONIE : cliquer sur une croix choisit le son sans créer de clef ; changer le début d'un son décale aussi le trajet de ses copies ; Ctrl+Z annule aussi le début d'un son ; annuler un travail n'oublie plus de gros fichiers temporaires.
- Analyse : fonctionne sur un ordinateur sans carte graphique NVIDIA (plus lente), avec un mix sans batterie ou sans chant d'oiseau, et juste après l'installation de ffmpeg. Des stems gardés d'un ancien audio ne restent plus à la place des nouveaux.
- Descriptif : une ligne qui commence par « Questions » n'efface plus les phases suivantes.
- `setup.ps1` reconnaît enfin une clé SSH valable.
- Le serveur local refuse les demandes venant d'un autre site.

## v3.1.0 — 2026-12-22

**Son et ambisonie**
- « Select Audio files » : une copie sans perte de tes pistes reste toujours dans le dossier du mix. Seuls les stems sont effacés à la fin de l'analyse, sauf si tu coches « conserver les stems ».
- Chaque mix garde une version complète et sans perte (« mix-complet.flac »), et l'ambisonie est créée à partir d'elle. Si tu ne donnes qu'un MP3, l'outil te demande le WAV ou le FLAC.
- « Visualiser ambisonie » peut être décoché dans l'onglet AMBISONIE.
- Les animations suivent plus franchement la direction de leur son, surtout les oiseaux. Les effets locaux suivent leur instrument tout seuls.
- L'ambisonie d'un mix dont les pistes exportées étaient incomplètes ou décalées pouvait être muette par endroits : corrigé, la copie est vérifiée d'un bout à l'autre et calée sur la lecture.
- Tes pistes ne sont plus jamais effacées ni proposées dans « Fichiers inutiles » ; un ancien lot remplacé est mis de côté.
- `tools/controle-mix.py` vérifie ces règles sur tous les mix.
- Onglet AMBISONIE plus simple : un seul volet de réglages, plus aucun menu déroulant ; « tout autour » est la répartition conseillée.

**Cinematic**
- La rotation lente du dôme tourne toujours dans le sens horaire, un peu plus vite quand la musique s'anime. Avant, la forme Torsion pouvait la faire reculer.

**Phases publiées**
- Une phase publiée est maintenant complète : ses variations d'intensité et ses events automatiques partent avec elle, et « Update phase » les récupère. Republie tes phases pour en profiter.
- « Update phase » échouait sur un mix sans event écrit dans `fxmap.js` : corrigé.

## v3.0.0 — 2026-12-22

**Ambisonie refaite, plus simple**
- Le mix entier est mis dans le dôme tout seul à la fin de l'analyse. L'onglet sert à ajouter ses propres sons, choisir quand ils commencent, les placer, puis mettre à jour et exporter.
- Textes d'explication en bleu clair ; avertissement si l'audio a changé depuis l'analyse.
- Pistes séparées utilisées quand elles redonnent le mix (meilleure qualité) ; stems d'analyse supprimés sauf « Garder les stems ».
- Chaque event suit seul le son qu'il accompagne (place dans AMBISONIE, sinon gauche / droite de la stéréo). La liste s'affiche à la fin de la création ; chacun peut rester où il était. Seule la place change.
- La création d'une animation par l'IA reçoit les règles de placement par le son.

**Tutoriels**
- Un seul bouton « ? » au bout des onglets : huit étapes en images, du son au partage, les mêmes dans le README.

**« Gérer ce Mix » (⚙)**
- Créer un mix, fichiers audio, description globale, nuancier et fichiers inutiles au même endroit.
- Nuancier : rôles des couleurs, harmonies en un clic, « Nuancier auto » à partir de la timeline, du descriptif ou d'un autre mix.
- Description et nuancier publiés avec les phases, et pris en compte par la création d'animations ; avertissement s'il en manque un.
- Sauvegardes limitées aux 5 dernières par mix, dont les 2 dernières que tu as nommées.

**Comparer**
- Seules les phases modifiées sont recalculées (environ 2 s au lieu de 20) ; sauvegardes de nouveau proposées.

**Effets**
- Canopée : mode « feuilles » (vent, rafales, taches de soleil) qui peut virer à l'automne (`turn`) ou devenir un palmier (`morph`).
- `fond` : un effet posé derrière les autres. Fontaine et Chœur : réglages calmes (`soft`, `gap`, `att`). Nouvel event « Chute » (feuilles mortes).

**Affichage**
- Revu de 800 px de large à la 4K : plus d'onglet ni de bouton coupé, textes plus grands sur grand écran.

## v2.9.3 — 2026-12-21

- Corrigé : « Purger les fichiers inutilisés » n'envoyait rien à la corbeille quand plusieurs éléments étaient cochés ; la fenêtre affiche maintenant l'envoi en cours, le résultat et la liste à jour.
- Petits écrans (≤ 1400 px de large ou ≤ 700 px de haut) : boutons et titres resserrés, la barre d'affichage de l'ambisonie passe à la ligne au lieu de déborder.
- « Tout désélectionner » (GéoLists) masqué quand rien n'est sélectionné.
- Les boutons posés sur le dôme (vue, LEDs/barre, GéoLists, ambisonie, RGB) rétrécissent avec le dôme (jusqu'à 70 %) pour ne pas cacher le visuel.
- Bandeau du haut sur une ligne (PUBLISH/UPDATE à droite), « Suppr. fichiers inutiles » après « Select Audio files » ; prompteur affiché seulement avec une IA connectée ; toujours accessible sur fenêtre basse.
- Nouvel onglet JOURNAL (à côté de DESCRIPTIF) : animations et events de la phase ; titre centré entre « Suppr. fichiers inutiles » et la version.
- Le bandeau « View » est au-dessus du visualiseur (il ne le recouvre plus) ; « Tout désélectionner » seulement quand des barres sont sélectionnées.
- Volume et « Stems » sur la ligne des boutons de lecture (coches des stems en dessous) ; « Connecter l'IA » devient « Accéder au prompteur (connecter IA) » avec badge IA jaune.
- GéoLists : les listes à gauche et à droite du dôme, « Pairs / Impairs only » centrés au-dessus, barre d'ambisonie masquée.
- GéoLists : listes globales à gauche, locales à droite ; « Pairs / Impairs only » plus grands ; nom de la liste affichée centré sous le dôme.
- Boutons des listes GéoLists plus grands (suivent la hauteur d'écran) ; moins d'espace vide sous le bandeau du titre.
- Journal : phrase explicative, consigne centrée, une carte par couche d'animation (compacte sur petit écran).
- Onglets Descriptif et Journal : boutons de la phase et ligne « PHASE n + timing » centrés.
- Nouvel onglet COMPARER : une version gardée des animations (automatique, mémorisée ou publiée) à côté de l'actuelle, sur la même lecture, avec les phases qui diffèrent et le retour à cette version (relancer serve.ps1).
- Cadres explicatifs collés sous les onglets ; texte et champ d'adresse de DL YouTube simplifiés.
- DL YouTube : « Mettre à jour yt-dlp » centré en haut, mention sur les droits retirée ; bord haut des cadres explicatifs fusionné avec les onglets.
- Sous-titre de phase centré, consigne du Journal reformulée ; COMPARER : copie à gauche du panneau, deux dômes à la même taille ; place rendue sous la ligne des raccourcis.
- GéoLists : nom de la liste centré sous le dôme, dans sa propre bande. COMPARER : publications précédentes et sauvegardes avant modification dans la liste.
- COMPARER : Nouvelle vue. Ce nouveau mode permet de comparer deux versions d'un miex (l'actuelle face aux publications précédentes)
- N° Barres et N° Géo fonctionnent en vue 3D. COMPARER : caméra et sélecteurs plus bas et centrés ; l'onglet Ambisonie quitte la vue.
- « Update phase » s'ouvre tout de suite avec les publications déjà lues ; GitHub est revérifié en arrière-plan.

## v2.9.2 — 2026-12-20

- Cinq nouveaux events dans la banque, dessinés avec les barres du dôme : Craquement, Regard, Goutte, Dominos, Migration.
- Corrigé : les réglages propres d'un event de la banque (couleurs, place, taille) sont maintenant publiés avec les phases.

## v2.9.1 — 2026-12-20

- Stems enregistrés en FLAC 24 bits au lieu du WAV : même son, environ moitié moins de place ; les anciens stems WAV restent lisibles.

## v2.9.0 — 2026-12-20

- Analyse : `tools/reanalyse-passage.py` refait l'analyse d'un seul passage quand l'audio est remplacé par une version de même durée ; le reste de l'analyse ne change pas.
- Timeline : les cases « Stems » correspondent aux stems réellement disponibles du mix (guitare, piano, vents et réverb compris quand ils ont été séparés) ; sans stem, le bouton disparaît. La barre passe à la ligne au lieu d'être coupée.
- Ambisonie : « Visualiser ambisonie » masqué tant que la carte n'est pas calculée ; Select Audio files : case « Créer l'ambisonie une fois l'analyse terminée ».
- Analyse : la direction gauche / droite de chaque son est mesurée ; sans ambisonie, le bouton devient « Visualiser stéréo » (gauche à l'ouest, droite à l'est, vue 2D).
- Purge : bouton « Purger les fichiers inutilisés » (à côté de Select Audio files) : aperçu puis corbeille Windows, limité au dossier du mix. Barre d'analyse : progression de la séparation de batterie (étape 2) au lieu d'un palier fixe à 34 %.
- Animations placées par le son : avec le réglage `son`, un effet naît du côté d'où vient son instrument (sa place dans AMBISONIE, sinon sa stéréo) ; « Créer l'anim de la phase » indique la source utilisée, et les fiches de phase listent les stems présents et leur direction.
- Analyse : si l'audio à lire est décalé par rapport aux audios analysés (MP3 exporté avec un silence de 47 ms au début, par exemple), il est recalé automatiquement, sans réencodage quand c'est possible ; la fenêtre de fin indique « Synchro : … ».
- Nouveaux effets dans la banque, dessinés avec les barres du dôme : Magma, Lézardes, Nimbe, Filantes, Océane, Chenaux, Embruns, Veines, Saccade, Infra, Ouh, Claves, Sève, Peaux, Vertige, Bricole, Infini, Orgue, Clarines.
- Description d'une phase : le texte ne reste plus en rouge quand l'assistant a fait l'animation sans passer par le bouton « Créer l'anim de la phase » ; il redevient rouge si tu le modifies ensuite.
- « Créer l'anim de la phase » : l'IA reçoit les règles de l'auteur, la fiche sonore et des images de la phase ; elle voit le résultat en images et se corrige jusqu'à trois fois. Les fichiers sont sauvegardés avant, et l'état d'avant revient si la page ne s'affiche plus.
- « Clean anim/transitions de phase » : règles claires (quoi chercher, transitions, quoi ne jamais toucher), problèmes constatés sur des images et des mesures, corrections contrôlées de la même façon ; « Rien à corriger » quand tout va bien.

## v2.8.0 — 2026-12-19

- Descriptif : « Éditer la description » enregistre le texte sans jamais lancer d'animation ; la phase passe en rouge avec la note « L'anim ne prend pas encore les modifs suivantes » jusqu'au clic sur « Créer l'anim de la phase » (animations de base ou events, avec précisions). Le sous-titre de la phase (contexte général) est éditable. Se promener dans la timeline pendant l'édition ne valide plus le texte.
- « Clean anim/transitions de phase » (ex-Nettoyer l'anim) lisse aussi les transitions avec les phases voisines.
- Phase vierge par défaut : le temps sans phase (fin de mix, mix vide) est une vraie phase en pointillés, écrite dans le descriptif à sa première modification ; les autres trous sont cadrés en pointillés avec « Créer cette phase ».
- En-tête de phase : nom et timing à gauche (flèche →), boutons en haut, textes plus petits ; « Éditer » sans badge IA ; phrases d'onglet centrées.
- Phases : insertion dans la dernière entrée de fxmap.js corrigée (virgule manquante), plus de création en double, jamais de phases qui se chevauchent.
- Lancement : RUN_ANIMADOME.bat relance proprement le serveur et ouvre Chrome ; le serveur s'arrête seul quand la dernière page est fermée (jamais pendant une analyse, un rendu ou un téléchargement).
- Analyse : à la fin, la timeline repasse en Vue Piste entière ; la durée du mix vient de l'analyse si elle dépasse la dernière phase.
- Connecter l'IA : message d'erreur précisé (claude auth login, ou veilleur de prompts dans une session Claude).
- Ambisonie : placement manuel, dupliquer un son, clefs (étendue, symétrie, double symétrie, volume), annuler / rétablir, retour live stéréo (casque), création en arrière-plan avec fenêtre de fin, conversion automatique des fréquences, « contraste » dans la visualisation, onglet réorganisé et notice (README) raccourcie.
- Banque d'effets : 13 nouveaux effets de forêt qui dessinent avec les barres du dôme (Canopée, Chants, Éclosion, Stridule, Didgé, Volute, Arpège, Transe, Géants, Coassée, Marais, Fontaine, Chœur).

## v2.7.0 — 2026-11-27

- Ambisonie : nouvel onglet. Conversion du son en fichier ambisonique (ambiX, WavPack ou WAV 24 bits) avec l'encodeur de Benoît Maillet livré avec l'outil ; sons répartis tout autour ou « à placer ».
- Ambisonie : écoute son par son dans l'onglet, « Visualiser ambisonie » (carte 2D sous les LEDs, nuage de points 3D, moyenne, points cardinaux), « écouter la zone » sélectionnée dans GéoLists.
- Ambisonie : croix des sons déplaçables en 2D, clefs d'animation sur la timeline. La carte visuelle est publiée et récupérée avec les phases.
- Select Audio files : A = audio à lire, B = audios à analyser (une seule « Musique ») ; analyse automatique ; case « Créer un nouveau mix » ; fenêtre « Stems à séparer » (guitare / piano, vents, réverb en option).
- Nouvel onglet DL YOUTUBE : meilleure qualité audio d'une vidéo ou d'une playlist.
- Prompteur : bouton « Connecter l'IA » (Claude Code en arrière-plan).
- Ctrl+Z / Ctrl+Y pour les events et les courbes d'animation ; l'enregistrement des events ne bloque plus au-delà d'environ 4 000 caractères. Les clefs ne dépassent plus leurs voisines.
- Menu UPDATE à côté de PUBLISH (version de l'outil, toutes les phases du mix) ; liens GitHub rangés dans les menus.
- F11 n'agit que dans Cinematic ; fond Glacier : ondes et aurore corrigées.
- Vue : compte barres / LEDs affiché seulement au changement.

## v2.6.0 — 2026-11-23

- Courbes d'animation : chaque effet ou event peut avoir une courbe de luminosité (icône de courbe dans le journal, rouge quand elle existe) ; une seule courbe est éditable à la fois, les autres restent tracées en noir. Clic sur la ligne = clé, tirer = déplacer, Alt+clic = supprimer ; clic sur une clé = roue des couleurs qui part de la couleur de l'effet. Le gain agit sur tous les effets (jusqu'à 150 % pour amplifier). La courbe suit l'event quand on le déplace, l'étire ou le duplique, et le séparateur de phase quand on le déplace. Aucune courbe n'existe tant qu'on n'a pas posé de clé. Enregistrées dans mixes/<mix>/curves.json (serveur local à relancer), publiées et récupérées avec les phases.
- Timeline : Vue Phase avec cadre blanc en surbrillance, barre colorée des phases 25 % plus haute, fond noir pur, délimitations blanches d'une phase en Vue Piste zoomée ; deux crans de molette pour entrer / sortir de la Vue Phase ; le bouton affiche la vue active ; les poignées de limites de phases sont réservées à la Vue Piste et demandent confirmation.
- Mise à l'échelle : quand la timeline grandit (Vue Phase, mode courbe), le reste de l'interface rétrécit d'autant : plus de barre de défilement, les raccourcis du bas restent visibles.
- Events : le nom d'un event réagit comme sa tirette (déplacer, Maj+glisser dupliquer, Alt+clic supprimer) ; tout event s'allonge / se raccourcit avec sa poignée de fin (ralenti calé sur la bande, les flashs se répètent) ; déplaçables en Vue Piste zoomée ; la couche Events décochée les rend insaisissables ; « Rien » éteint tout le dôme, events compris.
- Journal : chaque animation a son interrupteur ⏻ (gris clair dans la timeline quand elle est coupée ; ses boutons restent accessibles après un on/off) et une description au survol ; le journal garde ses trois lignes visibles.
- Event Bank : un clic sur un effet le joue toujours (Fuite réparé, Course de barres visible, effets qui agissent sur une lumière existante joués sur la scène) ; nouveau bouton « Couleur de l'effet » (teinte et saturation) appliqué par « + Ajouter ».
- Vues 2D / 3D : une liste GéoLists ou une sélection active n'affiche plus que ses barres ; « Tout désélectionner » devient blanc ; case « Patron visible » (décochée par défaut) pour les traits gris du dôme éteint.
- Cinematic : aucune Pénombre (règle de l'auteur) ; prototypes « squelette fantôme » et « sillage » disponibles (CINE.ghost, CINE.trail), désactivés par défaut.
- Effets : Pénombre refaite sans masque spatial, réglages ct de Pulsation audio, Braises et Vagues ; Bassins répartis uniformément sur les flocons ; nouvel event EmptyBars ; glitchs aléatoires de GeoPulse ; Gerbes calé sur la durée de sa bande ; trois events oiseaux (Parade, Colibri, Duo) et passe contraste de SYLVASONIC.
- Divers : numéro de version centré au-dessus de PUBLISH ; relecture de code (publication qui marquait toutes les phases modifiées, hit-test des courbes, events de banque étirables).

## v2.5.1 — 2026-11-22

- Phases : les EFFETS suivent les limites. Déplacer un séparateur, insérer ou supprimer une phase recale les temps d'effets ancrés sur les bornes de la phase (début / fin d'évolution, fenêtres, bornes des courbes) ; les temps accrochés au son et les events ne bougent pas. Correction : l'insertion d'une phase ne laisse pas l'image inchangée (les effets des deux phases sont recalés sur leur nouvelle durée).
- Phases : créer une phase relit les publications des collaborateurs : numéro déjà pris évité avec avertissement, rappel si des mises à jour existent. Survol d'une phase : info-bulle avec son titre et le dernier collaborateur qui l'a publiée.
- Phases : bouton « Delete phase » (confirmation, non annulable) : la phase disparaît, son numéro reste réservé, la phase précédente reprend sa durée et ses effets la suivent ; les events ne bougent pas.
- Phases : un numéro purement numérique imposé ({36}) fait continuer la numérotation ; phase-brief.py et aniCheckPhase prennent le numéro affiché (35b…), plus le rang.
- Messages d'erreur plus clairs à l'enregistrement des fichiers de phases ; un ancien serveur local demande d'être relancé.
- Menu de la barre des phases : s'ouvre au-dessus du clic quand il manque de la place en bas.

## v2.5.0 — 2026-11-22

- Phases : poignée sur la limite de deux phases (barre colorée de la timeline) pour changer leur durée à la souris. Descriptif, fxmap.js et calques automatiques suivent ; les events ne bougent pas ; impossible de supprimer ou de réordonner une phase ; bulle « Annuler ».
- Phases : clic sur la barre colorée -> « Insert new phase at mm:ss » coupe la phase cliquée en deux ; la nouvelle phase garde les effets de l'ancienne (rien ne change à l'image). Numérotation sans décalage : 35 -> 35b -> 35b1... (31 après la dernière phase). Numéro imposé écrit {35b} dans le descriptif.
- Update phase : si le timing de la phase publiée a changé ou si une phase a été insérée à cet endroit, un avertissement demande confirmation (action annulable) ; ta phase garde ses bornes et son numéro. Les phases publiées portent leur numéro.
- Menu de la barre des phases : s'ouvre au-dessus du clic quand il manque de la place en bas.

## v2.4.0 — 2026-11-22

- Enregistrement Cinematic dans une fenêtre dédiée (autre processus) : l'outil reste fluide pendant l'enregistrement, la page principale suit l'avancement et peut être rechargée. La vue Cinematic (bouton grisé) est inaccessible pendant ce temps. À la fin, une fenêtre propose d'ouvrir le dossier de la vidéo.
- Vidéos nommées Mix_aammjj_duréeMn_résolution (ex. Pyrobeats_261121_49mn_1080p) ; _2, _3… si le fichier existe déjà (une vidéo n'est jamais écrasée).
- Cinematic : au rechargement la vue s'affiche directement (plus d'éclair de vue 2D) ; plus d'images noires si la lecture est lancée avant la fin de la préparation des effets.
- Rappel « F5 : actualiser la page » en haut de chaque vue ; les boutons de dossier et de fichier s'ouvrent devant le navigateur ; RUN_ANIMADOME a son raccourci avec l'icône ANIMADÔME (dome-preview/tools/make-shortcut.ps1).
- Dôme un peu plus petit dans toutes les vues ; barre de lecture du mix dessinée sur la vidéo ; poignée de redimensionnement du dôme masquée en Cinematic.
- Nouveaux fonds Cinematic : Géode, Glitch, Glacier (fissures de glace, aurore, lac), Ruissellements (cycle de l'eau, montagnes, lac qui reflète le dôme, pluie, nuages), Forêt tropicale (monstera au premier plan, perroquets, profondeur de champ). Fond marin : méduses, algues dégradées. Volcan : roche texturée, failles en spirale, vignettage. Jour venteux : aurore boréale, bourrasques. Space-Opéra plus clair. Fond Roche supprimé.
- Géode : fractales (arbres et cristaux en trémie) derrière les cristaux, qui se résorbent ; prismes qui clignotent sur les kicks, déviés et rebondissant sur le vrai contour du dôme, à sa couleur ; éclats aspirés vers le dôme ; glints.
- Traînées de vitesse nettes à la base, floues au loin ; forme « Torsion » sans saut ; 3D sphere moins coûteuse ; effets qui s'atténuent près du dôme suivant sa forme réelle.
- Règles de travail : nouvelle section « Lois de scénographie LED » (noir pur, 60 / 30 / 10, lissage attaque / relâchement, palette restreinte, respiration, un comportement par type de son) dans docs/moteur-effets.md.

## v2.3.1 — 2026-11-20

Optimisation et rangement.
- Nettoyage de l'outil : README mis à jour (vue Cinematic, mode par défaut, analyse en arrière-plan, notes de version), script obsolète analyze-gut.ps1 retiré (remplacé par l'analyse des stems), anciennes mesures du mode Automatique purgées, variable inutilisée supprimée
- Cinematic : enregistrement hors ligne rendu indépendant de la vitesse du PC pour les fondus de forme et de Constellation ; coûts par fond mesurés et notés dans la documentation (docs/moteur-effets.md)

## v2.3.0 — 2026-11-19

Cinematic repensé : nouveaux fonds, formes du dôme, barre de lecture aux couleurs du mix, menu des phases et liens GitHub.
- Cinematic, fond Forêt : préparation 12 fois plus rapide et plus de reconstruction à chaque redimensionnement (l'onglet pouvait se figer).
- Cinematic, fond Automatique : chaque fond lu utilise ses effets par défaut (le panneau ne montre plus de cases dans ce mode), au lieu de tout cocher ou tout décocher
- Cinematic : nouveaux fonds animés Glacier (lac entouré de banquise bleu glacier qui se fend en rythme, aurore boréale, neige, flocons cristallins, givre, scintilles) et Jour venteux (météo du temps gris au beau temps selon la tonalité de la musique, nuages, air liquide, bourrasques, confettis).
- Interface : plus de curseur en forme de main sur les boutons et la timeline (flèche partout) ; en Cinematic, les calques 2D / 3D sont masqués pour ne jamais apparaître derrière la vidéo quand la fenêtre est réduite
- Cinematic, fond Automatique : couleurs → fonds revues (rose et violet → Géode, bleu clair → Jour venteux, bleu → Ruissellements, bleu foncé → Fond marin) ; « 20 000 lieues sous les mers » devient « Fond marin »
- Cinematic : la timeline habituelle et les boutons de phases, de boucle et de stems disparaissent ; il reste une barre de lecture (lecture / pause, timer, volume) dont la piste reprend les couleurs du mix, identique en fenêtre normale et en plein écran
- Interface : bloc timer et boutons de lecture plus compact (le timer passe au-dessus des boutons quand la colonne est étroite), prompteur qui n'est plus rogné dans les fenêtres basses (la liste des animations défile), plus de filet au-dessus de « Réglages enregistrement » en Cinematic
- Menu d'une phase : « Update phase » (la fenêtre vérifie toute seule sur GitHub et dit si la phase est à jour) à la place de « updater phase » et « check for updates », nouveau « Go to phases Github » ; bouton « Go to Animadome Github » à droite de PUBLISH ; sur un mix sans phase décrite, le grand titre et le nom du mix de Cinematic sont aux couleurs de la roue chromatique
- Cinematic, tiroir Nomenclature : option « Barre de lecture » (active par défaut) qui dessine tout en bas de la vidéo un trait fin aux couleurs du mix, avec la partie jouée lumineuse, une lueur à la position et de fines coupures aux débuts de morceaux ; elle est aussi dans les vidéos enregistrées
- Cinematic : sélecteur « Forme du Dôme » (Arcs, Bulle, 3D sphere, Cristal, Torsion, Fleur) avec la case « Anguleux », au-dessus du tiroir FX Dôme ; « Constellation » devient une case de FX Dôme, avec une forme proposée pour chaque fond et un fondu entre deux formes.
- Cinematic : tiroirs « FX Dome » et « FX globaux » (anciennement FX et Effets fixes) ; en mode Automatique, la forme du dôme suit le fond lu avec un fondu à chaque transition

## v2.2.0 — 2026-11-19

Cinematic plus complet, analyse du son en arrière-plan et veilles allégées.
- Cinematic : « Réglages enregistrement » (images par seconde live 10 à 60, enregistrement toujours à 60 FPS, son AAC 320 kbps, « Select better audio quality » pour utiliser un WAV ou FLAC à la place du MP3), bouton 📁 pour ouvrir le dossier d'export, descriptif en infobulle de chaque effet de fond (ce qu'il fait et en fonction de quoi il varie), timeline réduite par défaut dans la vue, logo BIODÔME réaligné
- Plein écran Cinematic (F11) : sélecteur de mix et barre de lecture, curseur et toute l'interface qui s'effacent après 4 s sans mouvement de souris
- Fonds animés : Forêt, Géode (cristaux, réfraction, éclats de verre) et Glitch (électronique, cartes à puces), avec leurs effets de fond cochés par défaut ; « Automatique » démarre sans aucun effet coché
- Timeline : la barre de séquences prend la couleur moyenne du dôme en fonction du temps (plus une couleur par séquence)
- Select Audio files : l'analyse se fait en arrière-plan avec une barre de progression sur la timeline, le journal au clic et une fenêtre « Ton son est analysé ! » ; titre « C · Descriptif écrit »
- Mode par défaut sans IA : un mix sans phase décrite montre une couleur uniforme qui parcourt la roue chromatique, avec une pulsation douce sur le rythme
- Vue 3D : caméra « centre » dézoomée par défaut et verrouillée vers le bas à 100° du zénith
- Interface : badges IA verts quand une IA est connectée, notes de version pré-remplies dans Publish, veilles en arrière-plan espacées (descriptif 12 s, GitHub 15 min, veilleur 5 s), timeline qui retrouve sa taille en quittant Cinematic

## v2.1.0 — 2026-11-19

Mode Cinematic affiné et raccourci de lancement.
- Cinematic : réglage « Images par seconde (live) » (10 à 60, défaut 20) séparé de l'enregistrement, désormais toujours à 60 FPS ; compteur de FPS sous la vidéo ; clic sur le dôme = lecture / pause ; F11 et Échap reviennent à la fenêtre normale sans changer de vue
- Tiroirs du panneau Cinematic : « FX », « Effets fixes » (Lens Dirt, Vignettage, Grain, nouvelles Aberrations chromatiques cochées par défaut), « Effets du fond » par fond avec défauts propres (Braises volantes sur Volcan et lave, Lucioles flottantes sur Forêt et 20 000 lieues sous les mers, rien de coché en Automatique) ; Étincelles du dôme rangées dans le fond Volcan et lave ; fonds renommés (Space-Opéra, Hyperespace, Nébuleuses, Bancs animaux marins)
- Fonds : Papier brûlé et Braises plus vivants sur Volcan, fond marin retouché, méduses qui pulsent sur le beat, Lens Dirt moins fort
- « Artiste et morceau » : lit la liste enregistrée dans le mix, coché par défaut s'il y a une liste, texte dans le style du logo ; fenêtre renommée « Artistes et morceaux (chapitres de la playlist) » ; astuce Ctrl + Espace pour coller le timing
- Interface : prompteur toujours visible (en bas dans GéoLists et Event Bank), avec une tirette pour l'agrandir ; menus déroulants au-dessus du contenu ; séparateur de la timeline plus discret et plus proche ; notes de version et aide du descriptif plus lisibles ; bouton d'analyse grisé sans outils
- Nouveau : RUN_ANIMADOME.bat à la racine (lance le serveur et ouvre la page) et son icône ; README, CLAUDE.md et docs/moteur-effets.md mis à jour

## v2.0.0 — 2026-11-18

Vue Cinematic, repères IA / outil et mode d'emploi plus clair.
- Vue Cinematic (version YouTube du dôme) intégrée à l'onglet de gauche : fonds animés (étoiles, volcan et lave, 20 000 lieues sous les mers, roche, géode, glacier, forêt, jour venteux, ruissellements, glitch, noir, et un mode Automatique qui suit la couleur du dôme), halos, glints, vagues et échos sur les kicks, traînées de vitesse, Lens Dirt, grain, rotation lente, logo, titre du mix et « Artiste et morceau » (liste de chapitres « Artistes et morceaux », texte YouTube copiable)
- Record : enregistrement MP4 image par image en arrière-plan (intervalle au choix, Full HD ou 4K, 30 ou 60 i/s, H.264 réglé pour la fluidité), les vues 2D et 3D restent utilisables ; aperçu plein écran F11 ; cache de lecture automatique
- Panneau de réglages Cinematic dans le volet de droite (fond, effets, nomenclature, format, enregistrement) ; le descriptif et l'Event Bank s'effacent dans cette vue ; la vue choisie est rétablie au rechargement
- Repères d'avertissement : badge jaune IA (ce qui envoie un prompt à une IA, boutons grisés sans IA connectée, proposition de la connecter) et badge orange clé à molette (outil à installer : ffmpeg, Git, outils d'analyse du son, installation proposée avec confirmation de la commande)
- Phases de Pyrobeats refaites et publiées ; nouveaux effets de fond et d'events
- Interface : ordre des vues 2D / 3D / GéoLists, séparateur de la timeline, texte des raccourcis, en-tête réorganisé (version au-dessus de PUBLISH, barre d'enregistrement à droite)
- Docs : README, CLAUDE.md (mode Cinematic, repères IA / outil, veilleur au démarrage), docs/moteur-effets.md ; skill motion-design (MIT) inclus

## v1.4.0 — 2026-11-16

Interface et outils pour travailler phase par phase.
- Poignée au-dessus de la timeline : elle réduit en conséquence le dôme et la fenêtre de texte ; au démarrage l'interface remplit 100 % de l'espace (les tailles réglées à la souris ne durent que la session) ; plus de marge inutile en bas
- Pipette RGB : cadre fixe en bas à droite du schéma 2D (masqué en 3D et GéoLists) ; le texte « barres adressables » passe à gauche
- Nouveaux effets : Montagne, BattementDnB (pulsation générale sur chaque kick et caisse claire), Grondement (variations de basse), VoixAnneau (la voix remplit un anneau comme une barre de volume, pleine au volume maximum de la phase) ; nouveaux events Foudre, Aurore, ÉchoCristal, Panache, Surchauffe
- tools/fill-gaps.py : comble les trous d'export (passages où les pistes fournies sont muettes) en analysant le mix lui-même
- tools/phase-brief.py : fiche rythmique d'une phase ; aniCheckPhase(n) dans la page : bilan de vérification ; docs/moteur-effets.md : aide-mémoire du moteur d'effets
- auto-layers.py : layers-plan.json (phase réglée à la main), events-plan snap:false, échelle d'énergie inchangée par les trous comblés
- CLAUDE.md : règles de choix du modèle par niveau, méthode phase par phase, noms d'animations de 12 caractères au plus

## v1.3.0 — 2026-11-15

Couches d'animation et nouveaux events.
- Trois couches dans le journal : Anim base layer, Anim secondaire (variations chaînées : intensité, accélération, contraste du rythme, couleur) et Events, avec un interrupteur par couche (qui coupe aussi la timeline), encarts colorés, Ctrl+clic = mode solo temporaire, clic = aller à l'effet dans la timeline, bouton prompter
- Passe automatique (tools/auto-layers.py -> layers.js, annulable en supprimant le fichier) : variations, events ajoutés et calés sur le rythme (premier temps, kicks, attaques marquées ; fin sur une mesure ou une phrase)
- 6 nouveaux events dans la banque : OndeDeChoc, Spirale, Balayage (Geometric / Basics), Marée, Bulles (Water), Cendres (Volcano)
- Poignées de redimensionnement du dôme (la fenêtre de phase garde sa hauteur) et de la timeline ; LEDs par barre mémorisées
- Select Audio Files : avertissement si les durées diffèrent, possibilité de joindre le descriptif écrit
- Zone de prompt renommée PROMPTEUR : ask me anything ; ligne de phase et boutons à droite ; plus d'erreur 404 pour un rapport de nettoyage absent

## v1.2.0 — 2026-11-15

Nouvelle analyse du son, bien plus précise.
- Select Audio files : avertissement si les pistes n'ont pas la même durée ; copies de pistes supprimées après l'analyse ; bouton sur une seule ligne
- Analyse : départs de sons de chaque piste en 44,1 kHz (superflux), batterie séparée (Demucs htdemucs_ft + drumsep : kick, caisse claire, toms, hi-hat, ride, crash), temps et premiers temps par beat_this, bilan par phase à relire avec le descriptif (analysis2.report.md)
- Les kicks et frappes qui pilotent les animations viennent de la batterie séparée (beaucoup mieux calés sur les temps)
- Anciens outils d'analyse remplacés (analyze-beats, stems-to-beats, analyze-tracks) ; check-analysis vérifie beat_this et mdxnet-infer
- Serveur : plus d'erreur 404 en console pour un rapport de nettoyage absent
- README, CLAUDE.md et skill mis à jour

## v1.1.0 — 2026-11-14

Première version utilisable à 100 % par des collaborateurs.
- Publication des phases d'un mix (fichier préfixé par le nom d'utilisateur) et récupération d'UNE phase (clic sur la barre colorée, « PHASE X » ou le titre), avec marqueurs jaune strié de rouge, check for updates, vérification discrète sur GitHub, sauvegarde et annulation
- Boutons publish tool version / update tool version
- Journal des events en encarts (description au survol), titre de phase et timing réorganisés
- Vue 3D : halo des LEDs, ciel étoilé, caméra Free passant sous le dôme
- Mix dans un dépôt séparé ; CLAUDE.md, setup.ps1, build.ps1, README complétés

## v1.0.0 — 2026-11-14

Première version publiée.
- Vue 2D de référence et vue 3D (Top, Free, Centre), halo des LEDs, ciel étoilé
- GéoLists, timeline, Event Bank, analyse du son
- Mix séparés de l'outil (dépôt MIX_Animadome)
- Boutons publish tool version / update version

