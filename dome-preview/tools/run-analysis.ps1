# Analyse d'un mix : lance toutes les étapes dans l'ordre et écrit sa progression sur la sortie standard
# (le serveur la recopie dans mixes\<mix>\analysis.log, que la page affiche).
#   - sans -Tracks : une seule piste, l'audio à lire (A)
#   - avec -Tracks : les pistes séparées de mixes\<mix>\tracks\ (la piste dont le nom contient « music » sert à la batterie et aux stems, sinon la plus forte)
#   Étapes : énergie par bandes -> départs de sons de chaque piste + batterie séparée (htdemucs_ft, drumsep) + temps (beat_this)
#            -> stems (basse, voix, aigus, notes, rugosité) -> kicks / frappes appliqués aux fichiers lus par la page.
#   powershell -ExecutionPolicy Bypass -File tools\run-analysis.ps1 -MixDir "mixes\pyrobeats" [-Tracks]
param([Parameter(Mandatory)][string]$MixDir, [switch]$Tracks)
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
$env:PYTHONIOENCODING = 'utf-8'
$root = Split-Path -Parent $PSScriptRoot
if (-not [System.IO.Path]::IsPathRooted($MixDir)) { $MixDir = Join-Path $root $MixDir }
function L($s) { "[{0}] {1}" -f (Get-Date -Format 'HH:mm:ss'), $s }
function Fail($code, $s) { L "ERREUR: $s"; exit $code }

$mj = Join-Path $MixDir 'mix.json'
if (-not (Test-Path $mj)) { Fail 3 "mix.json introuvable dans $MixDir" }
$audioRel = (Get-Content $mj -Raw -Encoding UTF8 | ConvertFrom-Json).audio
$audio = Join-Path $MixDir ($audioRel -replace '/', '\')
if (-not (Test-Path $audio)) { Fail 3 "le fichier audio à lire est introuvable : $audio" }

L "Vérification des outils d'analyse..."
$chk = & (Join-Path $PSScriptRoot 'check-analysis.ps1') | ConvertFrom-Json
if (-not $chk.ok) { L ("ERREUR OUTILS: manquants : " + ($chk.missing -join ', ')); L $chk.help; exit 2 }
$py = $chk.python
if ($chk.ffmpeg) { $env:PATH = (Split-Path -Parent $chk.ffmpeg) + ';' + $env:PATH }   # trouvé hors du PATH (juste après son installation) : les étapes l'appellent par son nom
$tracksDir = Join-Path $MixDir 'tracks'
# cases « Mon audio contient… » de Select Audio files (analysis-types.json, champ sons) : seuls les outils cochés tournent ; rien de coché = analyse simple
$sonPy = Join-Path (Split-Path -Parent $root) 'audio-analysis\venv-reco\Scripts\python.exe'; $sonTmp = ''; $sonOutils = ''
$tj = Join-Path $MixDir 'analysis-types.json'
if (Test-Path -LiteralPath $tj) { try { $sonOutils = @((Get-Content -LiteralPath $tj -Raw -Encoding UTF8 | ConvertFrom-Json).sons | Where-Object { @('animaux', 'bruits', 'ambiance') -contains $_ }) -join ',' } catch { } }
if ($sonOutils -and -not (Test-Path -LiteralPath $sonPy)) { L "SONS : outils de reconnaissance non installés (tools\install-sons.ps1), étape passée"; $sonOutils = '' }
$nE = if ($sonOutils) { 5 } else { 4 }   # étapes annoncées à la barre de progression de la page
if ($Tracks -and -not (Get-ChildItem $tracksDir -File -ErrorAction SilentlyContinue)) { Fail 3 "aucune piste dans $tracksDir" }
if (-not $Tracks -and (Test-Path $tracksDir)) { $od = Join-Path $MixDir 'pistes-remplacees'; New-Item -ItemType Directory -Force $od | Out-Null; Move-Item -LiteralPath $tracksDir -Destination (Join-Path $od (Get-Date -Format 'yyyyMMdd-HHmmss')) }   # analyse sans pistes : les anciennes, d'un autre audio, sont mises de côté, jamais effacées

# l'audio à lire doit être calé sur les audios analysés, sinon les animations partent avant ou après le son (MP3 exporté sans étiquette : 47 ms de retard) : mesuré et corrigé avant tout calcul
$cale = ''
if ($Tracks) {
  & $py -I -X utf8 (Join-Path $PSScriptRoot 'align-audio.py') $MixDir 2>&1 | ForEach-Object { if ("$_" -match '^AUDIO: ') { $cale = "$_" }; L $_ }
  if ($LASTEXITCODE -ne 0) { $cale = "AUDIO: calage de l'audio à lire non vérifié (code $LASTEXITCODE)"; L $cale }
}

L "ETAPE 1/$nE : énergie par bandes de l'audio à lire"
& (Join-Path $PSScriptRoot 'analyze-mix.ps1') -Audio $audio -OutDir $MixDir -NoAudioCopy | ForEach-Object { L $_ }
if ($LASTEXITCODE -ne 0 -and $null -ne $LASTEXITCODE) { Fail 4 "analyse de l'énergie en échec" }

$work = Join-Path $env:TEMP ('animadome_v2_' + [guid]::NewGuid().ToString('N'))
try {
  L "ETAPE 2/$nE : départs de sons par piste, séparation de la batterie, temps (longue étape : plusieurs dizaines de minutes sur un mix d'une heure)"
  & $py -I -X utf8 (Join-Path $PSScriptRoot 'analyze-v2.py') $MixDir --work $work 2>&1 | ForEach-Object { if ("$_" -notmatch 'Separating|\d+%\||it/s\]') { "$_" } }
  if ($LASTEXITCODE -ne 0) { Fail 5 "analyse des pistes en échec (code $LASTEXITCODE)" }
  $drums = Get-ChildItem $work -Recurse -Filter drums.wav | Select-Object -First 1
  if (-not $drums) { Fail 5 "les stems séparés sont introuvables" }
  $sd = $drums.DirectoryName; $sj = Join-Path $MixDir 'stems.js'
  L "ETAPE 3/$nE : stems (basse, voix, aigus, notes, rugosité)"
  & $py -I -X utf8 (Join-Path $PSScriptRoot 'analyze-stems.py') $sd $sj; if ($LASTEXITCODE -ne 0) { Fail 6 "analyse des stems en échec" }
  & $py -I -X utf8 (Join-Path $PSScriptRoot 'analyze-extra.py') $sd $sj; if ($LASTEXITCODE -ne 0) { Fail 6 "compléments en échec" }
  # stems gardés d'une version plus ancienne de cet audio : mis de côté, sinon ils resteraient à la place des nouveaux
  $nm0 = $drums.Directory.Name; $sf0 = Get-ChildItem -LiteralPath $tracksDir -File -ErrorAction SilentlyContinue | Where-Object { $_.BaseName -eq $nm0 } | Select-Object -First 1; if (-not $sf0) { $sf0 = Get-Item -LiteralPath $audio }
  $ne0 = $sf0.LastWriteTimeUtc; if ($sf0.CreationTimeUtc -gt $ne0) { $ne0 = $sf0.CreationTimeUtc }
  foreach ($k in $nm0, "$nm0-vents", "$nm0-reverb") {
    $d0 = Join-Path (Join-Path (Join-Path $MixDir 'ambisonie') 'stems') $k; $v0 = @(Get-ChildItem -LiteralPath $d0 -File -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTimeUtc -lt $ne0 })
    if ($v0.Count) { $od0 = Join-Path (Join-Path $MixDir 'pistes-remplacees') ((Get-Date -Format 'yyyyMMdd-HHmmss') + '-stems'); New-Item -ItemType Directory -Force $od0 | Out-Null; Move-Item -LiteralPath $d0 -Destination (Join-Path $od0 $k); L "Anciens stems mis de côté : $k" }
  }
  # stems en plus choisis dans la fenêtre « Stems à séparer » : gardés pour l'ambisonie, plus leur courbe de niveau dans stems.js
  $ty = Join-Path $MixDir 'analysis-types.json'
  if (Test-Path -LiteralPath $ty) {
    $ex = @((Get-Content -LiteralPath $ty -Raw -Encoding UTF8 | ConvertFrom-Json).extra | Where-Object { $_ })
    if ($ex.Count) {
      $nm = $drums.Directory.Name; $srcF = Get-ChildItem -LiteralPath $tracksDir -File -ErrorAction SilentlyContinue | Where-Object { $_.BaseName -eq $nm } | Select-Object -First 1
      $srcPath = $audio; if ($srcF) { $srcPath = $srcF.FullName }
      & (Join-Path $PSScriptRoot 'extra-stems.ps1') -MixDir $MixDir -Source $srcPath -Py $py -Extra ($ex -join ',') | ForEach-Object { L $_ }
      & $py -I -X utf8 (Join-Path $PSScriptRoot 'stem-curves.py') $MixDir --piste $nm --types ($ex -join ',') | ForEach-Object { L $_ }   # leurs courbes : une case par stem dans la page
    }
  }
  # mélodie tenue, bourdon, insectes et chants d'oiseaux (voix.js) ; mélodie suivie sur le stem Vents s'il a été séparé : un échec ici ne bloque pas l'analyse
  & $py -I -X utf8 (Join-Path $PSScriptRoot 'voix.py') $MixDir 2>&1 | ForEach-Object { L $_ }
  if ($LASTEXITCODE -ne 0) { L "voix et chants non calculés (code $LASTEXITCODE) : l'analyse continue" }
  # direction gauche / droite de chaque son (positions.js) : lue par la page ; un échec ici ne bloque pas l'analyse
  & $py -I -X utf8 (Join-Path $PSScriptRoot 'positions.py') $MixDir --stems $sd 2>&1 | ForEach-Object { L $_ }
  if ($LASTEXITCODE -ne 0) { L "positions gauche/droite non calculées (code $LASTEXITCODE) : l'analyse continue" }
  # le reste et la voix servent encore à reconnaître puis isoler les sons, une fois mix-complet.flac écrit : gardés à part jusque-là
  $sonTmp = ''
  if ($sonOutils) { $sonTmp = Join-Path $env:TEMP ('animadome_sons_' + $PID); New-Item -ItemType Directory -Force $sonTmp | Out-Null; foreach ($k in 'other', 'vocals') { $sw = Join-Path $sd "$k.wav"; if (Test-Path -LiteralPath $sw) { Copy-Item -LiteralPath $sw -Destination $sonTmp } } }
  # case « conserver » cochée sur la musique séparée : batterie, basse, voix et reste gardés (FLAC), pour déplacer un instrument dans l'ambisonie ; sinon effacés : leurs courbes et leurs directions sont enregistrées et suffisent à la page
  $ty = Join-Path $MixDir 'analysis-types.json'
  if ((Test-Path -LiteralPath $ty) -and (Get-Content -LiteralPath $ty -Raw -Encoding UTF8 | ConvertFrom-Json).keepStems) {
    $keep = Join-Path (Join-Path (Join-Path $MixDir 'ambisonie') 'stems') (Split-Path $sd -Leaf); New-Item -ItemType Directory -Force $keep | Out-Null
    $fr = @{ drums = 'batterie'; bass = 'basse'; vocals = 'voix'; other = 'reste' }
    foreach ($k in $fr.Keys) { $src = Join-Path $sd "$k.wav"; $dst = Join-Path $keep ($fr[$k] + '.flac'); if ((Test-Path -LiteralPath $src) -and -not (Test-Path -LiteralPath $dst)) { & ffmpeg -hide_banner -nostdin -loglevel error -y -i $src -c:a flac -sample_fmt s32 -bits_per_raw_sample 24 $dst 2>&1 | ForEach-Object { L $_ } } }
    L "Stems gardés pour l'ambisonie : $keep"
  } else {
    $nm = $drums.Directory.Name; $pj = Join-Path $MixDir 'positions.js'; $txt = ''; if (Test-Path -LiteralPath $pj) { $txt = [IO.File]::ReadAllText($pj) }
    foreach ($s in @(@($nm, 'bass'), @("$nm-vents", 'wind'), @("$nm-reverb", 'reverb'))) {
      $d = Join-Path (Join-Path (Join-Path $MixDir 'ambisonie') 'stems') $s[0]
      if ((Test-Path -LiteralPath $d) -and $txt.Contains('"' + $s[1] + '"')) { Remove-Item -LiteralPath $d -Recurse -Force -ErrorAction SilentlyContinue; L "Stems effacés (courbes et directions gardées) : $($s[0])" }
    }
  }
  L "ETAPE 4/$nE : kicks, frappes et temps appliqués au mix"
  & $py -I -X utf8 (Join-Path $PSScriptRoot 'apply-analysis-v2.py') $MixDir | ForEach-Object { L $_ }
  if ($LASTEXITCODE -ne 0) { Fail 7 "application de l'analyse en échec" }
} finally { Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue }
if ($Tracks) {   # copies des pistes de l'auteur : TOUJOURS gardées (meilleure qualité que l'audio de lecture, et déplaçables dans l'ambisonie), en FLAC sans perte ; seuls les stems s'effacent
  foreach ($w in Get-ChildItem -LiteralPath $tracksDir -File | Where-Object { $_.Extension -match '^\.(wav|aif|aiff)$' }) {
    $o = [IO.Path]::ChangeExtension($w.FullName, '.flac'); & ffmpeg -hide_banner -nostdin -loglevel error -y -i $w.FullName -c:a flac -sample_fmt s32 -bits_per_raw_sample 24 $o 2>&1 | ForEach-Object { L $_ }
    if ($LASTEXITCODE -eq 0) { Remove-Item -LiteralPath $w.FullName -Force; L "Piste gardée en FLAC : $($w.BaseName)" } else { Remove-Item -LiteralPath $o -Force -ErrorAction SilentlyContinue }
  }
}
# empreinte de l'audio analysé : la page prévient si le fichier change ensuite, même à durée égale
$ai = Get-Item -LiteralPath $audio
[IO.File]::WriteAllText((Join-Path $MixDir 'analysis-audio.json'), (ConvertTo-Json @{ taille = $ai.Length; date = [string]$ai.LastWriteTimeUtc.Ticks; md5 = (Get-FileHash -LiteralPath $audio -Algorithm MD5).Hash }), (New-Object System.Text.UTF8Encoding($false)))
# version complète et sans perte du mix (mix-complet.flac) : toujours gardée dans le dossier, l'ambisonie part d'elle
$plein = ''
& $py -I -X utf8 (Join-Path $PSScriptRoot 'mix-complet.py') $MixDir 2>&1 | ForEach-Object { if ("$_" -match '^COMPLET: ') { $plein = "$_" }; L $_ }
# sons reconnus : quoi et quand (sons.js, affichés dans le JOURNAL), puis isolés pour être placés dans l'ambisonie, puis descriptif proposé. Rien de tout cela ne bloque l'analyse.
$dit = ''
foreach ($v in @((Join-Path $MixDir 'sons.js'), (Join-Path $MixDir 'ambisonie\stems\sons'))) {   # ceux d'un ancien audio : mis de côté, sinon la page montrerait des sons qui n'y sont plus
  if ((Test-Path -LiteralPath $v) -and (Get-Item -LiteralPath $v).LastWriteTimeUtc -lt $ai.LastWriteTimeUtc) { $ov = Join-Path (Join-Path $MixDir 'pistes-remplacees') ((Get-Date -Format 'yyyyMMdd-HHmmss') + '-sons'); New-Item -ItemType Directory -Force $ov | Out-Null; Move-Item -LiteralPath $v -Destination $ov }
}
if ($sonOutils) {
  L "ETAPE 5/5 : sons reconnus ($sonOutils)"
  $bruit = 'Warning|warn\(|FutureWarning|Loading|Materializing|\d+%\||RemoteException'
  & $sonPy -X utf8 (Join-Path $PSScriptRoot 'reconnaissance.py') $MixDir --outils $sonOutils --stems $sonTmp 2>&1 | ForEach-Object { if ("$_" -notmatch $bruit) { L $_ } }
  if ($LASTEXITCODE -ne 0) { L "sons non reconnus (code $LASTEXITCODE) : l'analyse continue" } else {
    if ($sonOutils -match 'animaux|bruits') { & $sonPy -X utf8 (Join-Path $PSScriptRoot 'extraire-sons.py') $MixDir --stems $sonTmp 2>&1 | ForEach-Object { if ("$_" -notmatch $bruit) { L $_ } }
    if ($LASTEXITCODE -ne 0) { L "sons non isolés (code $LASTEXITCODE) : l'analyse continue" } }
    & $py -I -X utf8 (Join-Path $PSScriptRoot 'descriptif-sons.py') $MixDir 2>&1 | ForEach-Object { if ("$_" -match '^DESCRIPTIF: ') { $dit = "$_" }; L $_ }
  }
}
if ($sonTmp -and (Test-Path -LiteralPath $sonTmp)) { Get-ChildItem -LiteralPath $sonTmp -File | Remove-Item -Force -ErrorAction SilentlyContinue; Remove-Item -LiteralPath $sonTmp -Force -ErrorAction SilentlyContinue }
# ambisonie du mix entier : créée toute seule, en arrière-plan ; un échec ici ne change rien à l'analyse
$amb = & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'ambi.ps1') -Do auto -Mix (Split-Path $MixDir -Leaf)
if ("$amb" -match '^OK') { L "AMBISONIE : création lancée en arrière-plan" } else { L "AMBISONIE : non créée ($amb)" }
if ($cale) { L $cale }
if ($plein) { L $plein }
if ($dit) { L $dit }
L "TERMINE : recharge la page pour utiliser la nouvelle analyse."
exit 0
