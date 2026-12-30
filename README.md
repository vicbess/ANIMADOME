# ANIMADÔME

Outil léger de **prévisualisation 2D / 3D d'animations lumineuses** pour un dôme géodésique de LEDs adressables, conçu pour écrire des scénarios lumineux calés sur des mix audio, et pour y **travailler à plusieurs**.

L'outil tourne dans le navigateur (HTML + JavaScript, rien à installer côté page) avec un petit serveur local PowerShell. Il sert à **concevoir et valider** les animations ; l'export vers un logiciel de pilotage (TouchDesigner, sACN/DMX…) n'est pas encore inclus.

> Les **mix** (descriptif, réglages, analyse du son) sont dans un dépôt séparé : [MIX_Animadome](https://github.com/vicbess/MIX_Animadome).

---

## Installation (Windows)

1. Installer **[Git for Windows](https://git-scm.com/download/win)** et un navigateur récent (Chrome ou Edge). PowerShell 5.1 est déjà présent sous Windows 10/11.
2. Cloner l'outil :
   ```bash
   git clone https://github.com/vicbess/ANIMADOME.git
   cd ANIMADOME
   ```
3. Lancer le script de premier démarrage :
   ```bash
   powershell -ExecutionPolicy Bypass -File setup.ps1
   ```
   Il vérifie Git et ta clé GitHub, **récupère les mix** dans `dome-preview/mixes`, règle l'identité utilisée pour tes publications et te dit où placer l'audio.
4. **Ajouter l'audio** du mix avec le bouton **⚙** (à côté du sélecteur de mix) puis **Select Audio files** : **A** = le fichier à lire (obligatoire, copié à la bonne place dans le dossier du mix), **B** = des pistes séparées de bonne qualité à analyser (facultatif, même durée que A). Les cases **« Mon audio contient… »** ajoutent la reconnaissance des sons (animaux, bruitages, ambiances) ; seul l'outil coché est installé, au clic sur « Valider ». Les fichiers audio ne sont jamais sur GitHub : les collaborateurs se les échangent directement. Tu peux aussi les déposer à la main à l'endroit indiqué par `setup.ps1`.
5. Lancer `RUN_ANIMADOME.bat` (à la racine du projet : démarre le serveur dans une fenêtre réduite puis ouvre la page ; l'icône `dome-preview/assets/animadome-b.ico` sert pour un raccourci sur le bureau) ou `dome-preview/lancer-apercu.bat` (ou `powershell -ExecutionPolicy Bypass -File dome-preview/serve.ps1`) puis ouvrir <http://localhost:8765/show.html>. Le serveur s'arrête tout seul quand la dernière page est fermée (jamais pendant une analyse, un rendu ou un téléchargement).

### Accès en écriture (pour publier)
Lire et utiliser l'outil ne demande aucun compte. **Publier** (une version de l'outil ou des phases d'un mix) demande :
- d'être **collaborateur** sur les dépôts concernés (le propriétaire t'invite avec ton pseudo GitHub) ;
- de **connecter Git à ton compte GitHub**, une seule fois : `git credential-manager github login` (une fenêtre s'ouvre) si le dossier a été cloné en `https://`, ou une **clé SSH** (`ssh-keygen -t ed25519`, puis coller le contenu de `~/.ssh/id_ed25519.pub` dans GitHub > Settings > SSH keys) s'il l'a été en `git@github.com:` ;
- une adresse de commit : utilise l'adresse « noreply » de GitHub (Settings > Emails) pour ne pas exposer ta vraie adresse. `setup.ps1` te la demande.

## Créer un spectacle, étape par étape

Dans la page, le bouton **?** au bout des onglets ouvre ces tutoriels à l'étape où tu en es ; on y avance à son rythme.

### 1. Partir du son
![Partir du son](dome-preview/docs/img/guide-1-son.gif)

Ne télécharge que des contenus que tu as le droit d'utiliser.

### 2. Le son dans le dôme (facultatif)
![Le son dans le dôme](dome-preview/docs/img/guide-2-ambi.gif)

### 3. Trouver une direction
![Trouver une direction](dome-preview/docs/img/guide-3-style.gif)

### 4. Raconter en phases
![Raconter en phases](dome-preview/docs/img/guide-4-phases.gif)

### 5. Donner vie
![Donner vie](dome-preview/docs/img/guide-5-anim.gif)

### 6. Rythmer et ponctuer
![Rythmer et ponctuer](dome-preview/docs/img/guide-6-events.gif)

### 7. Prendre du recul
![Prendre du recul](dome-preview/docs/img/guide-7-recul.gif)

### 8. Partager
![Partager](dome-preview/docs/img/guide-8-partage.gif)

Une phase dont un collaborateur a publié une autre version devient **jaune striée de rouge**. Les fichiers audio ne sont jamais publiés.

## Ambisonie (son dans le dôme)

L'**ambisonie** est un fichier son (ambiX) qui décrit d'où vient chaque son ; le décodage vers les enceintes se fait hors de l'outil. Dans la page, tout ce qui en parle est écrit en **bleu clair**.

1. **Rien à faire pour le mix** : à la fin de l'analyse, le mix entier est réparti dans le dôme. Il part toujours d'une copie complète et sans perte, `mix-complet.flac`, gardée dans le dossier du mix : si tu lis un MP3, donne aussi le WAV ou le FLAC du mix (ou toutes ses pistes) en **B**.
2. **Ajouter des sons** (onglet **AMBISONIE**) : un bruitage, une voix ; choisir quand il commence, puis glisser sa croix sur le dôme. Plusieurs clefs font un trajet.
3. **Mettre à jour l'ambisonie**, puis **Exporter…** pour copier le fichier.

**Et les animations ?** Par défaut, elles gardent leur place. Pour qu'un effet suive un son placé dans AMBISONIE, sélectionne-le puis coche **linker à un son** (cadre en bas à gauche du dôme). Seule sa place change, jamais son moment, sa couleur ni son effet.

Sans ambisonie, le bouton devient **Visualiser stéréo** : gauche à l'ouest, droite à l'est.

## Banque d'effets

L'onglet **EVENT BANK** montre tous les effets en vignettes animées. **Classer par** : *Thèmes* (volcan, eau, ciel, forêt…) ou *Géométrie* (anneaux, rayons, spirales, polygones…) ; un effet peut être dans plusieurs listes. Un clic sur une vignette ouvre ses réglages ; la glisser sur la timeline pose l'effet, la glisser sur un titre l'y range. Un effet pas encore rangé attend dans la liste « ? ».

## Mettre à jour l'outil

Les versions de l'outil sont des **étiquettes Git** (`v1.1.0`…) de la branche `main`, avec leurs nouveautés dans `CHANGELOG.md`. Le bandeau du haut s'ouvre quand la souris va en haut de l'écran ; l'icône de **calepin**, à droite du titre, contient la version, **PUBLISH ▾** et **UPDATE ▾** :

- **publish tool version** : demande un numéro de version et les nouveautés, enregistre les modifications de l'outil, puis envoie la branche et l'étiquette sur GitHub. Refuse si la version existe déjà.
- **update tool version** : liste les versions publiées (date et notes) et installe celle que tu choisis, **sans toucher à tes mix**. Refuse s'il reste des modifications locales non publiées. Il faut ensuite relancer le serveur et recharger la page.
- **update full mix phases** (même menu **UPDATE ▾**) : met à jour d'un seul coup toutes les phases du mix qui diffèrent de la publication d'un collaborateur, après confirmation ; une seule sauvegarde, annulable. **update tool version** est aussi dans ce menu.

Seul le dépôt officiel de l'outil est utilisé ; il faut un accès en écriture pour publier.

## Connecter une IA au prompteur

Sous le panneau de droite, **Connecter l'IA** lance Claude Code en arrière-plan pour chaque prompt envoyé après la connexion ; la progression et la réponse s'affichent au-dessus du prompteur. Il faut Claude Code installé et connecté une fois (`claude auth login`). Il peut lire et modifier les fichiers du projet, mais ne lance aucune commande et ne modifie pas les scripts ; le serveur reconstruit la page ensuite. Pour « Créer l'anim de la phase » et « Clean anim/transitions de phase », il suit les règles d'animation du projet (`dome-preview/docs/moteur-effets.md`), voit le résultat en images et se corrige (Edge ou Chrome requis).

## Travailler à plusieurs sur un mix

Le travail se partage **phase par phase** : chacun publie dans son propre fichier (`publish/<nom>_phases.json`), sans écraser celui des autres. Le format est décrit dans le [README des mix](https://github.com/vicbess/MIX_Animadome).

## Travailler avec Claude (facultatif)

La page contient une zone de prompt (« PROMPTEUR : ask me anything ») : chaque prompt est écrit dans un fichier local du mix, que `watch-requests.ps1` surveille. Un assistant de code (par exemple [Claude Code](https://claude.com/claude-code) ouvert dans ce dossier) lit les demandes (« ajoute tel event à 5:30 ») et modifie le descriptif, les réglages et l'outil.

Tout ce qu'il doit savoir de l'outil (procédure, règles, fichiers) est dans [`CLAUDE.md`](CLAUDE.md), que Claude Code lit automatiquement. Ce qu'il doit savoir de **chaque mix** (intention, palette, règles de l'auteur, décisions durables) est dans le fichier `CONTEXT.md` du mix : il le lit au début de chaque session, le tient à jour, et il est **publié avec les phases** (une pastille « ● contexte mis à jour » prévient quand un collaborateur en a publié une nouvelle version). Pour qu'il traite tes prompts, ouvre-le dans le dossier du projet et demande-lui de lancer le serveur et le veilleur. L'outil fonctionne très bien sans. La page considère qu'une IA est **connectée** tant que le veilleur `watch-requests.ps1` tourne (il écrit un signe de vie dans `dome-preview/.ai-alive`) : c'est vérifié au chargement de la page ou au clic sur un bouton grisé.

## Organisation du dépôt

```
ANIMADOME/
├─ RUN_ANIMADOME.bat         lance le serveur et ouvre la page
├─ setup.ps1                 premier démarrage (Git, identité, mix, audio)
├─ CLAUDE.md                 consignes pour un assistant
├─ CHANGELOG.md              versions publiées
├─ .claude/skills/           connaissances pour un assistant (son et lumière, motion design)
├─ Ambisonie/ambisonic/      encodeur stéréo vers ambisonie
├─ dome-preview/
│  ├─ show.template.html     source de la page (effets, vues, interface)
│  ├─ show.html              page générée
│  ├─ build.ps1              reconstruit show.html à partir du template
│  ├─ dome-geometry.json     plan du dôme
│  ├─ serve.ps1              serveur local (+ publication / mise à jour par Git)
│  ├─ watch-requests.ps1     veilleur de prompts
│  ├─ parse-descriptif.ps1   lecture du descriptif
│  ├─ lancer-apercu.bat      ancien lanceur (identique à RUN_ANIMADOME.bat)
│  ├─ assets/                logo et textures de la vue Cinematic
│  ├─ docs/moteur-effets.md  effets et règles d'animation (mémoire de l'outil)
│  ├─ compare.js             vue Comparer : deux versions du mix côte à côte
│  ├─ tools/                 analyse du son et son installation (facultatives), contrôle en images, purge
│  └─ mixes/                 dépôt séparé des mix (non suivi par ce dépôt)
├─ LICENSE                   MIT
└─ README.md
```

## Analyse du son (facultatif)

**Select Audio files** peut analyser le mix (ou des pistes séparées) pour caler les animations sur les kicks, les frappes, les temps et les stems. Les mix déjà analysés n'en ont pas besoin. Il faut Python 3.11, ffmpeg et, dans `audio-analysis\venv` :

```
python -m venv audio-analysis\venv
audio-analysis\venv\Scripts\pip install numpy scipy scikit-learn librosa soundfile torch torchaudio demucs beat-this mdxnet-infer
```

PyTorch avec CUDA est conseillé (environ 25 minutes pour un mix de 50 minutes sur une GTX 1080) ; sans carte graphique NVIDIA, l'analyse se fait sur le processeur, beaucoup plus lentement (depuis la 3.1.1). Les modèles se téléchargent au premier lancement. Les stems en option « vents » et « réverb » demandent en plus `pip install --no-deps audio-separator` (sans `--no-deps`, pip remplace PyTorch CUDA par une version plus lente).

Si l'audio à lire est décalé par rapport aux pistes analysées (silence ajouté par un export MP3, par exemple), il est recalé automatiquement.

## Licence et crédits

Code sous licence [MIT](LICENSE). Les mix, leur audio et leurs droits appartiennent à leurs auteurs ; l'audio n'est jamais publié dans ces dépôts.

Outils tiers utilisés (installés séparément, jamais redistribués ici) : Demucs (MIT), drumsep / mdxnet-infer, audio-separator, beat_this (MIT), PyTorch (BSD), librosa (ISC), numpy et scipy (BSD), ffmpeg (LGPL/GPL, installé via winget). Reconnaissance des sons, facultative et chacun sous sa propre licence : BirdNET, BEATs (PretrainedSED), CLAP, shazamio, SAM Audio (Meta, licence à accepter soi-même). Le skill `.claude/skills/motion-design` (MIT, LottieFiles) est inclus avec sa licence.

L'encodeur ambisonique (`Ambisonie/ambisonic/`, stéréo vers ambisonie ACN/SN3D) reprend le code de **Benoît Maillet** ([BimBim134/ambisonic](https://github.com/BimBim134/ambisonic)), utilisé avec son accord.