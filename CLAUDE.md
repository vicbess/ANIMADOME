# ANIMADÔME : consignes pour un assistant (Claude Code)

Ce fichier explique à un assistant comment travailler sur ce projet. L'utilisateur parle **français** : réponds et commite en français.

## Le projet en bref
Outil de prévisualisation 2D / 3D d'animations lumineuses pour un dôme géodésique de LEDs (120 barres adressables). Une page HTML/JS (`dome-preview/show.html`) + un serveur local PowerShell (`serve.ps1`, port 8765). Chaque **mix** (audio + scénario) est un dossier dans `dome-preview/mixes/<nom>/`, qui est **un dépôt Git séparé** (`MIX_Animadome`), ignoré par le dépôt de l'outil.

Pas d'export TouchDesigner / sACN / DMX pour l'instant : ne pas y travailler sauf demande explicite. Pas d'animations « globales » (appliquées à tout le dôme sans raison musicale) sans demande.

## Contexte de chaque mix (à lire en premier)
Chaque mix a un fichier **`dome-preview/mixes/<mix>/CONTEXT.md`** : intention artistique, palette, règles posées par l'auteur, vocabulaire, décisions durables.
- **Au début de chaque session**, lis le `CONTEXT.md` du (des) mix concerné(s) avant de toucher à quoi que ce soit.
- **Mets-le à jour** dès que l'utilisateur donne une consigne durable (une règle, un choix, une préférence qui vaut pour la suite). Chaque collaborateur écrit ses notes sous `### Notes de <utilisateur>` ; la partie principale est tenue par le propriétaire du mix.
- **Avant toute publication** (`publish phases`), vérifie que `CONTEXT.md` reflète les décisions de la session (il part avec les phases) ; la page signale « ● contexte mis à jour » quand un autre en a publié un : récupère-le.
- Jamais d'information personnelle ici (adresse, identifiants, chemins).
## Économie de tokens (règles de l'auteur, valables pour tous ses projets)
1. **Démarrage** : lis `dome-preview/docs/ARCHITECTURE.md` et seulement le bloc « État actuel » en tête de `dome-preview/docs/MEMOIRE.md` (le reste à la demande), plus le `CONTEXT.md` du mix concerné.
2. **Lecture ciblée** : jamais tout le projet ; ignore `node_modules`, `.git`, `dist`, `build`, `__pycache__` ; n'ouvre que 1 ou 2 fichiers utiles.
3. **Pas de sous-agents ni de sessions parallèles** sans demande explicite.
4. **Réponses courtes** : les extraits modifiés, jamais des fichiers entiers.
5. **Fin de tâche** : mets à jour le bloc « État actuel » de MEMOIRE.md (10 lignes max : fait, fichiers modifiés, bugs, prochaine étape).
6. Projet sans `CLAUDE.md` ni `docs/MEMOIRE.md` : propose de les créer.

## Règles essentielles (détail dans `dome-preview/docs/MEMOIRE.md`)
- **CLAUDE.md reste court** : tout détail nouveau va dans `dome-preview/docs/MEMOIRE.md`, jamais ici (≤ 80 lignes, ≤ 6 000 caractères).
- **Goût** : pas de passage abrupt (morph), lois de scénographie LED (`moteur-effets.md`), un look par mix, analyser les pistes séparées. Détail : MEMOIRE.md, « Goût de l'auteur ».
- **Règle immuable des animations** : toute animation (base, 2D, event, auto ou main) apparaît dans le journal avec son interrupteur ⏻ (désactivée = gris clair dans la timeline), a une description d'une phrase au survol, et tout event s'étire avec sa poignée de fin (ralenti calé par défaut ; flash ≤ 1,2 s : répétition). « Rien » passe par-dessus tout, events compris. Détail : MEMOIRE.md, « Couches d'animation ».
- **Cinematic** : aucune Pénombre ; effets en fonctions pures du temps, < 16 ms par image ; session dédiée, niveau supérieur.
- **Modèle** : artistique = niveau supérieur ; mécanique = courant ; une session neuve par phase.
- **Badges** **IA** et **clé à molette** sur tout nouveau bouton concerné.
- **Prompts** : lance `watch-requests.ps1` en tâche de fond ; par prompt : lire, appliquer, `build.ps1`, vérifier, `prompts-done.json`.
- **Règles** : events (type unique, 18 car. max ; ajout via la page, jamais en éditant `events-timing.json`), noms ≤ 12 car., phases (rang jamais changé), effets < 2 ms, banque : luminosité, global → local, **tout effet créé est rangé (un thème et une forme au moins)**, 2D = référence. Détail : MEMOIRE.md, « Règles détaillées ».
- **Skills** `animadome-son-lumiere`, `motion-design` ; `moteur-effets.md` à compléter.
- **Pièges** : `show.template.html` par remplacements exacts + `build.ps1` ; relancer `serve.ps1` après modification.

## Lancer
```
powershell -ExecutionPolicy Bypass -File dome-preview\serve.ps1 -Port 8765   (serveur)
powershell -ExecutionPolicy Bypass -File dome-preview\watch-requests.ps1   (veilleur)
```
`RUN_ANIMADOME.bat` lance tout. Page : <http://localhost:8765/show.html>. PowerShell **5.1** : ni `&&` ni ternaire. `.ps1` en UTF-8 **avec BOM**, le reste sans BOM.

**Notes de version** : une ligne dans `dome-preview/release-notes-next.md` à chaque changement notable de l'outil.

## Où est quoi (architecture : `dome-preview/docs/ARCHITECTURE.md` ; tableau complet : MEMOIRE.md, « Où est quoi »)
- `dome-preview/show.template.html` : **source** de la page ; `show.html` en est généré par `build.ps1`.
- `dome-preview/graph/` : animations nodales (`docs/graphes.md`). **Tout effet a son graphe** (v4). `graphs.json` **jamais à la main** : onglet GRAPH ou MCP `animadome`.
- `mixes/<mix>/` : `mix.json`, `descriptif-<mix>.txt`, `fxmap.js`, `events-timing.json` (**géré par la page**), analyse (calculée), `CONTEXT.md`, `publish/`.

## Git
- Dépôt de l'outil : **branche `main` uniquement**. Dépôt des mix : idem. Commits en français.
- N'envoie rien sur GitHub sans demande de l'utilisateur. Versions de l'outil : **publish tool version** (étiquette `vX.Y.Z` + `CHANGELOG.md`) ; phases : **publish phases**.
- **README à chaque publication faite par une IA** : mets à jour et envoie celui de l'outil (`README.md`) et celui des mix (`mixes/README.md`).
- Identité de commit : nom d'utilisateur GitHub + adresse **noreply** ; jamais d'adresse personnelle dans un commit, un en-tête ou une requête.
- Ne publie ni audio, ni stems, ni historique de prompts, ni mot de passe / jeton / clé ; les envois passent par la clé SSH de l'utilisateur, jamais par ses identifiants.
