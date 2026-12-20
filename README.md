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
4. **Ajouter l'audio** du mix avec le bouton **Select Audio files** (sous le sélecteur de mix) : **A** = le fichier à lire (obligatoire, copié à la bonne place dans le dossier du mix), **B** = des pistes séparées de bonne qualité à analyser (facultatif, même durée que A). Les fichiers audio ne sont jamais sur GitHub : les collaborateurs se les échangent directement. Tu peux aussi les déposer à la main à l'endroit indiqué par `setup.ps1`.
5. Lancer `RUN_ANIMADOME.bat` (à la racine du projet : démarre le serveur dans une fenêtre réduite puis ouvre la page ; l'icône `dome-preview/assets/animadome-b.ico` sert pour un raccourci sur le bureau) ou `dome-preview/lancer-apercu.bat` (ou `powershell -ExecutionPolicy Bypass -File dome-preview/serve.ps1`) puis ouvrir <http://localhost:8765/show.html>. Le serveur s'arrête tout seul quand la dernière page est fermée (jamais pendant une analyse, un rendu ou un téléchargement).

### Accès en écriture (pour publier)
Lire et utiliser l'outil ne demande aucun compte. **Publier** (une version de l'outil ou des phases d'un mix) demande :
- d'être **collaborateur** sur les dépôts concernés (le propriétaire t'invite avec ton pseudo GitHub) ;
- une **clé SSH** liée à ton compte GitHub : `ssh-keygen -t ed25519`, puis coller le contenu de `~/.ssh/id_ed25519.pub` dans GitHub > Settings > SSH keys ;
- une adresse de commit : utilise l'adresse « noreply » de GitHub (Settings > Emails) pour ne pas exposer ta vraie adresse. `setup.ps1` te la demande.

## Ce que fait l'outil

Le détail de chaque bouton est dans son infobulle ; voici les grandes étapes.

1. **Voir le dôme** : vue 2D (la référence), vue 3D, et **GéoLists** pour sélectionner des formes.
2. **Écrire le scénario** : le mix est découpé en phases (fichier texte « descriptif »), chacune avec des effets continus et des **events** posés sur la timeline, choisis dans l'**Event Bank**. **Éditer la description** change le texte d'une phase ; il reste en rouge tant que l'animation ne le suit pas.
3. **Se faire aider par l'IA** (facultatif) : **Créer l'anim de la phase** anime une phase d'après son texte et le son, **Clean anim/transitions de phase** cherche et corrige les défauts et les passages abrupts.
4. **Habiller pour la vidéo** : la **vue Cinematic** met le dôme sur un fond animé et enregistre le mix en MP4 (Full HD ou 4K, ffmpeg requis).
5. **Spatialiser le son** : voir ci-dessous.
6. **Partager** : les phases se publient et se récupèrent entre collaborateurs.

Un badge **IA** signale ce qui dépense des tokens, un badge **clé à molette** un outil à installer. **Purger les fichiers inutilisés** (à côté de **Select Audio files**) montre ce qui ne sert plus dans le dossier du mix, puis l'envoie à la corbeille Windows.

## Ambisonie (son dans le dôme)

L'onglet **AMBISONIE** produit un fichier ambisonique (ambiX) à partir du mix ; le décodage vers les enceintes se fait hors de l'outil.

1. **Créer Ambisonie…** : choisir les sons (leur somme doit redonner le mix, pas deux fois le même), et pour chacun **répartition auto** (tout autour), **placement manuel** ou **stems** (séparer d'abord une musique).
2. Choisir les sorties (écrire l’audio, guide visuel, stems), puis **Créer**.
3. Dans l'onglet : écouter et voir chaque son (**Visualiser ambisonie**), déplacer les sons placés sur la vue 2D.
4. **Écrire l'ambisonie finale…** : enregistre le fichier à l'endroit de ton choix.

Les stems sont gardés en FLAC 24 bits (sans perte) dans le dossier du mix. Sans ambisonie, le bouton devient **Visualiser stéréo** : gauche à l'ouest, droite à l'est. Certaines animations naissent du côté d'où vient leur instrument.

## Mettre à jour l'outil

Les versions de l'outil sont des **étiquettes Git** (`v1.1.0`…) de la branche `main`, avec leurs nouveautés dans `CHANGELOG.md`. Les deux boutons sont à droite du titre, sous le numéro de version :

- **publish tool version** : demande un numéro de version et les nouveautés, enregistre les modifications de l'outil, puis envoie la branche et l'étiquette sur GitHub. Refuse si la version existe déjà.
- **update tool version** : liste les versions publiées (date et notes) et installe celle que tu choisis, **sans toucher à tes mix**. Refuse s'il reste des modifications locales non publiées. Il faut ensuite relancer le serveur et recharger la page.
- **update full mix phases** (même menu **UPDATE ▾**) : met à jour d'un seul coup toutes les phases du mix qui diffèrent de la publication d'un collaborateur, après confirmation ; une seule sauvegarde, annulable. **update tool version** est aussi dans ce menu.

Seul le dépôt officiel de l'outil est utilisé ; il faut un accès en écriture pour publier.

## Télécharger de l'audio et créer un mix

- Onglet **DL YOUTUBE** (panneau de droite) : colle une adresse (playlist : toute la playlist ; vidéo : cette vidéo seule), **vérifie la qualité** disponible, puis **télécharge** la meilleure piste audio, sans ré-encodage par défaut (WAV, FLAC ou MP3 320 en option), dans un dossier à son nom sur le bureau. Nécessite yt-dlp (la page propose de l'installer). Ne télécharge que des contenus que tu as le droit d'utiliser.
- **Select Audio files** > **Créer un nouveau mix** : donne un nom, choisis l'audio ; le dossier `mixes/<nom>/` est créé comme les autres et la page s'ouvre dessus.

## Connecter une IA au prompteur

Sous le panneau de droite, **Connecter l'IA** lance Claude Code en arrière-plan pour chaque prompt envoyé après la connexion ; la progression et la réponse s'affichent au-dessus du prompteur. Il faut Claude Code installé et connecté une fois (`claude auth login`). Il peut lire et modifier les fichiers du projet, mais ne lance aucune commande et ne modifie pas les scripts ; le serveur reconstruit la page ensuite. Pour « Créer l'anim de la phase » et « Clean anim/transitions de phase », il suit les règles d'animation du projet (`dome-preview/docs/moteur-effets.md`), voit le résultat en images et se corrige (Edge ou Chrome requis).

## Travailler à plusieurs sur un mix

Chaque mix est un projet qui dépend d'un audio. Le travail se partage **phase par phase** :

- **publish phases** (en haut à gauche, à côté du choix du mix, ou dans le menu d'une phase) publie **toutes les phases** du mix d'un coup, dans `publish/<ton nom d'utilisateur>_phases.json`. Le nom est **toujours en préfixe** : deux personnes qui publient en même temps n'écrasent rien. Chaque phase contient son texte, ses réglages, ses events (copies comprises) et son timing, avec un numéro de version qui n'augmente que si son contenu change.
- **Ctrl+Z** annule et **Ctrl+Y** rétablit les modifications d'events (déplacés, étirés, ajoutés, dupliqués ou supprimés) et de courbes d'animation, jusqu'à 30 pas.
- Quand un **autre utilisateur** a publié une version qui diffère de la tienne, la **barre colorée** de la phase devient **jaune striée de rouge** (numéro en jaune). Le test se fait sur GitHub toutes les 3 minutes, sans rien écrire chez toi.
- **Clic sur la barre colorée d'une phase, ou sur « PHASE X » / son titre** : menu avec
  - **updater phase X** : liste les versions disponibles (utilisateur, version, date, nombre d'events) et remplace le texte, les réglages et les events de cette phase par la version choisie. Une sauvegarde est faite et un bouton **Annuler** restaure l'état précédent ;
  - **check for updates** : vérifie tout de suite sur GitHub et indique les phases à mettre à jour ;
  - **publish phases** : publie toutes les phases.
- Les bornes des phases sont fixées par la personne qui démarre le mix ; une version dont les bornes diffèrent des tiennes n'est pas encore récupérable.
- La **carte visuelle d'ambisonie** (d'où vient le son) voyage avec les phases : « publish phases » l'envoie si tu l'as calculée, la mise à jour de phases récupère celle du collaborateur sans écraser la tienne. Les fichiers audio ambisoniques ne sont jamais publiés.

Le détail du format est dans le [README des mix](https://github.com/vicbess/MIX_Animadome).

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
│  ├─ lancer-apercu.bat      lance le serveur et la page
│  ├─ assets/                logo et textures de la vue Cinematic
│  ├─ docs/moteur-effets.md  effets et règles d'animation (mémoire de l'outil)
│  ├─ compare.html           comparaison de versions d'une phase côte à côte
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

PyTorch avec CUDA est conseillé (environ 25 minutes pour un mix de 50 minutes sur une GTX 1080). Les modèles se téléchargent au premier lancement. Les stems en option « vents » et « réverb » demandent en plus `pip install --no-deps audio-separator` (sans `--no-deps`, pip remplace PyTorch CUDA par une version plus lente).

Si l'audio à lire est décalé par rapport aux pistes analysées (silence ajouté par un export MP3, par exemple), il est recalé automatiquement.

## Licence et crédits

Code sous licence [MIT](LICENSE). Les mix, leur audio et leurs droits appartiennent à leurs auteurs ; l'audio n'est jamais publié dans ces dépôts.

Outils tiers utilisés (installés séparément, jamais redistribués ici) : Demucs (MIT), drumsep / mdxnet-infer, audio-separator, beat_this (MIT), PyTorch (BSD), librosa (ISC), numpy et scipy (BSD), ffmpeg (LGPL/GPL, installé via winget). Le skill `.claude/skills/motion-design` (MIT, LottieFiles) est inclus avec sa licence.

L'encodeur ambisonique (`Ambisonie/ambisonic/`, stéréo vers ambisonie ACN/SN3D) reprend le code de **Benoît Maillet** ([BimBim134/ambisonic](https://github.com/BimBim134/ambisonic)), utilisé avec son accord.