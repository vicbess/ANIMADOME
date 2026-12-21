# Architecture du projet
- **Rôle du logiciel :** prévisualiser en 2D, 3D et en vidéo (Cinematic) des animations lumineuses pour un dôme géodésique de 120 barres de LEDs, synchronisées sur un mix audio.
- **Technologies :** HTML / JavaScript (canvas 2D, WebGL), serveur local PowerShell 5.1 avec C# intégré, Python (analyse du son), ffmpeg, Git.
- **Dossiers clés :**
  - `dome-preview/` -> l'outil : `show.template.html` (source), `show.html` (généré), `serve.ps1`, `build.ps1`, `ambisonie.js`, `ytdlp.js` (onglets du panneau de droite), `compare.js` (vue COMPARER, deux dômes côte à côte), `ai.js` (IA du prompteur, `/api/ai` : `claude -p --restricted`)
  - `dome-preview/mixes/<mix>/` -> un mix = un dépôt Git séparé (audio, descriptif, `fxmap.js`, `CONTEXT.md`)
  - `dome-preview/tools/` -> scripts d'analyse du son et de calques automatiques
  - `dome-preview/docs/` -> `MEMOIRE.md` (mémoire), `moteur-effets.md` (moteur d'effets), `ARCHITECTURE.md`
  - `audio-analysis/`, `_local/` -> modèles et fichiers locaux, ignorés par Git
- **Point d'entrée :** `RUN_ANIMADOME.bat` -> `dome-preview/serve.ps1` (port 8765) -> page `show.html`, générée par `build.ps1` à partir de `show.template.html`.
