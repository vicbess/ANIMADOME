# Encodeur ambisonique, version ANIMADÔME

Base : encodeur stéréo → ambisonie de **Benoît Maillet** (BimBim134/ambisonic). Ajouts pour le dôme : élévation, orientation de l'avant, scène multipiste (position fixe ou trajectoire), sortie 24 bits et WavPack sans perte.

## Compiler
`powershell -ExecutionPolicy Bypass -File build-cli.ps1` → `bin/ambisonic.exe` (compilateur LLVM-MinGW, installé par winget ; ni CMake ni JUCE nécessaires). CMake reste possible : `-DAMBI_BUILD_PLUGIN=OFF` pour ne pas compiler le VST3.

## Utiliser
```
ambisonic.exe morceau.wav                       (un fichier ou un dossier, chaque fichier encodé seul)
ambisonic.exe --scene scene.json --out mix.wv    (toutes les pistes sommées dans un seul fichier)
```
Réglages : `--order` (défaut 2 = 9 canaux), `--spread` (1,5), `--height` (60° : hauteur atteinte par la répartition stéréo, 0 = horizon seul comme l'original), `--front` (0° : où est l'avant du dôme), `--gain` (0,45 ≈ niveau de l'original), `--format wv|wav` (WavPack sans perte via ffmpeg par défaut, ou WAV 24 bits), `--ffmpeg CHEMIN`. Sur la ligne de commande, ils l'emportent sur la scène.

Sortie : **ambiX** (ACN / SN3D). Angles en degrés, convention ambiX : azimut 0 = avant, **+90 = gauche**, élévation 0 = horizon, 90 = zénith.

## Format de la scène (JSON, UTF-8)
```json
{
  "order": 2, "height": 60, "front": 0, "gain": 0.45,
  "tracks": [
    { "file": "pistes/MUSIC.wav" },
    { "file": "stems/voix.wav", "az": 90, "el": 30, "width": 40 },
    { "file": "stems/fx.wav", "gain": 0.8, "path": [[0, 0, 10], [10, 360, 70]] }
  ]
}
```
- Chemins relatifs au dossier de la scène ; pistes mono ou stéréo, **même fréquence d'échantillonnage** pour toutes.
- Piste sans `az` / `el` / `path` : répartition stéréo → sphère (Benoît), avec `spread` et `height` réglables par piste.
- `az` + `el` : position fixe. `path` : trajectoire `[t (s), az, el]`, interpolée en ligne droite, tenue avant la première et après la dernière clé ; pas de repli de l'azimut (0 → 360 = un tour complet).
- `width` : écart en degrés entre gauche et droite d'une piste placée (0 = source ponctuelle). `gain` : gain linéaire de la piste.

## Guide visuel (fenêtre « Ambisonie » de la page)
`--guide FICHIER.js` écrit en même temps que l'encodage un guide léger (par piste, 20 valeurs/s, 3 bandes ; format décrit dans `src/guide.hpp`). `--no-audio` : le guide seul. `--progress` : avancement en lignes `PROGRESS 0.42`. Au-delà de 4 Go, le WAV est écrit en RF64.

`--mode around|front` (clé `"mode"` de la scène) : `front` (défaut) = répartition de Benoît sur un arc centré devant ; `around` = tout autour, sans avant (gain = mid + sin(a) × side).
