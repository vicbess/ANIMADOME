# Installe les outils de reconnaissance des sons choisis dans « Select Audio files » (cases « Mon audio contient… »), chacun séparément, avec son modèle :
#   animaux = BirdNET (1,9 Go)   bruits = BEATs (500 Mo)   ambiance = CLAP (1,7 Go)   titres = shazamio (10 Mo)
#   powershell -ExecutionPolicy Bypass -File dome-preview\tools\install-sons.ps1 -Outils animaux,bruits
# Ils vont dans audio-analysis\venv-reco, qui réutilise PyTorch et librosa de l'environnement d'analyse (audio-analysis\venv) sans les copier ni les modifier.
#   ... -Sam -LicenceAcceptee   installe SAM Audio (Meta), qui isole les sons bien plus proprement que le moteur provisoire. Avant, à faire soi-même :
#        1) demander l'accès et accepter la licence : https://huggingface.co/facebook/sam-audio-small   2) se connecter : audio-analysis\venv-sam\Scripts\hf.exe auth login (proposé par ce script)
#        -LicenceAcceptee veut dire « j'ai lu et accepté la licence SAM » : à écrire soi-même, jamais à la place de quelqu'un. Jamais lancé par la page.
#   Nouvel ordinateur, sans attendre l'accord de Meta ni compte Hugging Face : la licence SAM autorise à copier et à transmettre le modèle avec son texte.
#        ... -CopieSam D:\SAM-Audio                                  sur un ordinateur où SAM Audio marche : prépare le dossier de copie (5,1 Go)
#        ... -Sam -LicenceAcceptee -ModeleSam D:\SAM-Audio           sur le nouveau : l'installe depuis ce dossier, ou depuis une adresse https:// où ses fichiers sont en ligne
param([string]$Outils = '', [switch]$Sam, [switch]$LicenceAcceptee, [string]$ModeleSam = '', [string]$CopieSam = '')
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false); $env:PYTHONIOENCODING = 'utf-8'
$repo = Split-Path -Parent (Split-Path -Parent $PSScriptRoot); $aa = Join-Path $repo 'audio-analysis'
$base = Join-Path $aa 'venv\Scripts\python.exe'; $py = Join-Path $aa 'venv-reco\Scripts\python.exe'; $sed = Join-Path $aa 'PretrainedSED'
if (-not (Test-Path -LiteralPath $base)) { throw "Installe d'abord les outils d'analyse du son (icône clé à molette de « Select Audio files », ou tools\install-analysis.ps1)." }
function Lance([string]$quoi, [string]$exe, [string[]]$arg) { $ErrorActionPreference = 'Continue'; & $exe @arg 2>&1 | ForEach-Object { "$_" }; $c = $LASTEXITCODE; $ErrorActionPreference = 'Stop'; if ($c -ne 0) { throw "$quoi a échoué (code $c)" } }   # pip et git écrivent des messages normaux sur la sortie d'erreur
# Modèle SAM Audio copié : audio-analysis\sam-audio-small. Empreintes vérifiées : un fichier abîmé ou remplacé n'est jamais chargé
$modele = Join-Path $aa 'sam-audio-small'; $empreintes = @{ 'checkpoint.pt' = '8C44FDA9821FD9F2EC8977304E3C0F55290D9EACB6BBF25B4B8FB1F69C2A8C06'; 'config.json' = '50A67C841676043AFDD3AF6484EF6A1B47E300E36EE24EB3E07C31DA8216F47B' }
function Verifie([string]$dossier) { foreach ($n in $empreintes.Keys) { $f = Join-Path $dossier $n; if (-not (Test-Path -LiteralPath $f)) { throw "Fichier absent de la copie : $n" }; if ((Get-FileHash -LiteralPath $f).Hash -ne $empreintes[$n]) { throw "Fichier abîmé ou différent du modèle d'origine : $n" } }; if (-not (Test-Path -LiteralPath (Join-Path $dossier 'LICENSE'))) { throw 'La licence SAM (fichier LICENSE) doit accompagner le modèle.' } }
if ($CopieSam) {
  $src = $modele
  if (-not (Test-Path -LiteralPath (Join-Path $src 'checkpoint.pt'))) { $hf = if ($env:HF_HOME) { $env:HF_HOME } else { Join-Path $env:USERPROFILE '.cache\huggingface' }; $src = Get-ChildItem (Join-Path $hf 'hub\models--facebook--sam-audio-small\snapshots') -Directory -ErrorAction SilentlyContinue | Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName 'checkpoint.pt') } | Select-Object -First 1 -ExpandProperty FullName }
  if (-not $src) { throw 'SAM Audio n''est pas installé sur cet ordinateur : rien à copier.' }
  New-Item -ItemType Directory -Force $CopieSam | Out-Null; 'Copie du modèle (5,1 Go)...'
  foreach ($n in 'checkpoint.pt', 'config.json', 'LICENSE', 'README.md') { $f = Join-Path $src $n; if (Test-Path -LiteralPath $f) { Copy-Item -LiteralPath $f -Destination $CopieSam -Force } }
  'Vérification...'; Verifie $CopieSam
  [IO.File]::WriteAllText((Join-Path (Resolve-Path -LiteralPath $CopieSam).ProviderPath 'LISEZ-MOI.txt'), "Modèle SAM Audio « small » de Meta, copie non modifiée, distribuée sous la licence SAM (fichier LICENSE, à lire et à garder avec le modèle).`r`n`r`nPour l'installer dans Animadôme, depuis le dossier de l'outil :`r`npowershell -ExecutionPolicy Bypass -File dome-preview\tools\install-sons.ps1 -Sam -LicenceAcceptee -ModeleSam `"<ce dossier>`"`r`n", (New-Object System.Text.UTF8Encoding($true)))
  "Copie prête : $CopieSam"; exit 0
}
$L = @($Outils -split '[,\s]+' | Where-Object { $_ })
foreach ($o in $L) { if (@('animaux', 'bruits', 'ambiance', 'titres') -notcontains $o) { throw "outil inconnu : $o" } }
if (-not $L.Count -and -not $Sam) { throw 'Précise -Outils animaux,bruits,ambiance,titres (un ou plusieurs).' }
if ($L.Count) {
  if ($L -contains 'animaux' -and $aa.Length + 192 -gt 259 -and (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem' -ErrorAction SilentlyContinue).LongPathsEnabled -ne 1) { throw "Le dossier d'Animadôme est rangé trop profond pour BirdNET (chemin de $($repo.Length) caractères, 52 au plus) : déplace-le, par exemple dans Documents." }   # Windows limite les chemins à 260 caractères
  if (-not (Test-Path -LiteralPath $py)) {
    "Création de l'environnement de reconnaissance"; Lance 'venv' $base @('-m', 'venv', (Join-Path $aa 'venv-reco'))
    [IO.File]::WriteAllText((Join-Path $aa 'venv-reco\Lib\site-packages\base.pth'), (Join-Path $aa 'venv\Lib\site-packages'), (New-Object System.Text.UTF8Encoding($false)))
  }
  # PyTorch et numpy de l'environnement d'analyse sont imposés : sans cela, un module en installe une autre version à côté, incompatible avec torchaudio
  $lim = Join-Path $aa 'venv-reco\versions-imposees.txt'
  & $base -c "import sys; from importlib.metadata import version as v; open(sys.argv[1], 'w').write(''.join('%s==%s\n' % (n, v(n)) for n in ('torch', 'torchaudio', 'numpy')))" $lim; if ($LASTEXITCODE -ne 0) { throw 'versions de PyTorch illisibles' }
  $pip = @('-m', 'pip', 'install', '--disable-pip-version-check', '--progress-bar', 'off', '-c', $lim)
  if ($L -contains 'animaux') {
    'BirdNET : modules (1,5 Go)...'; Lance 'BirdNET' $py ($pip + 'birdnet_analyzer==3.0.0')
    'BirdNET : modèle (350 Mo)...'; $t = Join-Path $env:TEMP ('animadome_bn_' + $PID); New-Item -ItemType Directory -Force $t | Out-Null
    try { Lance 'essai BirdNET' $py @('-X', 'utf8', '-c', "import sys, numpy as np, soundfile as sf; sf.write(sys.argv[1], np.random.randn(144000) * .01, 48000)", (Join-Path $t 'essai.wav')); Lance 'modèle BirdNET' (Join-Path $aa 'venv-reco\Scripts\birdnet-analyze.exe') @((Join-Path $t 'essai.wav'), '-o', $t, '--rtype', 'csv', '--quiet') }
    finally { Get-ChildItem -LiteralPath $t -File | Remove-Item -Force -ErrorAction SilentlyContinue; Remove-Item -LiteralPath $t -Force -ErrorAction SilentlyContinue }
  }
  if ($L -contains 'bruits') {
    'BEATs : modules...'
    $c = (& $base -c "import torch; print(torch.__version__)"); $v = @{ '2.8.0' = '0.23.0' }[($c -split '\+')[0]]; $tv = 'torchvision'; if ($v) { $tv = "torchvision==$v" }   # torchvision doit suivre la version de PyTorch
    $idx = @(); if ($c -match '\+(cu\d+)') { $idx = @('--index-url', "https://download.pytorch.org/whl/$($Matches[1])") }; Lance 'torchvision' $py ($pip + @('--no-deps', $tv) + $idx)   # avant timm, qui en prendrait une autre
    Lance 'BEATs' $py ($pip + @('timm==1.0.32', 'transformers==5.27.1', 'pandas', 'av', 'h5py', 'jsonpickle', 'intervaltree', 'more-itertools', 'nnAudio'))
    if (-not (Test-Path -LiteralPath $sed)) { if (-not (Get-Command git -ErrorAction SilentlyContinue)) { throw 'git est introuvable : installe Git, puis recommence.' }; Lance 'git clone' 'git' @('clone', '--quiet', 'https://github.com/fschmid56/PretrainedSED.git', $sed); Lance 'git checkout' 'git' @('-C', $sed, 'checkout', '--quiet', '1aa47e482f7e89904cba2338999345025d8b4e36') }
    'BEATs : modèle (400 Mo)...'; Push-Location $sed
    try { Lance 'modèle BEATs' $py @('-X', 'utf8', '-c', "import sys; sys.path.insert(0, '.'); from models.beats.BEATs_wrapper import BEATsWrapper as B; from models.prediction_wrapper import PredictionsWrapper as P; P(B(), checkpoint='BEATs_strong_1'); print('BEATs pret')") } finally { Pop-Location }
  }
  if ($L -contains 'ambiance') {
    'CLAP : modules...'; Lance 'CLAP' $py ($pip + 'transformers==5.27.1')
    'CLAP : modèle (1,5 Go)...'; Lance 'modèle CLAP' $py @('-X', 'utf8', '-c', "from transformers import ClapModel, ClapProcessor; m='laion/larger_clap_general'; ClapModel.from_pretrained(m); ClapProcessor.from_pretrained(m); print('CLAP pret')")
  }
  if ($L -contains 'titres') { 'Shazam : module...'; Lance 'shazamio' $py ($pip + 'shazamio==0.9.0') }
  'Installé : ' + ($L -join ', ')
}
if (-not $Sam) { exit 0 }
if (-not $LicenceAcceptee) { throw 'SAM Audio : lis et accepte sa licence sur https://huggingface.co/facebook/sam-audio-small, puis relance avec -Sam -LicenceAcceptee.' }
$vs = Join-Path $aa 'venv-sam'; $ve = Join-Path $aa 'venv-sam-essai'; $ps = Join-Path $ve 'Scripts\python.exe'   # préparé dans venv-sam-essai, renommé quand tout marche : sans venv-sam, l'analyse garde le moteur provisoire
if (Test-Path -LiteralPath $vs) { 'SAM Audio est déjà installé.'; exit 0 }
if ($aa.Length + 194 -gt 259 -and (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem' -ErrorAction SilentlyContinue).LongPathsEnabled -ne 1) { throw "Le dossier d'Animadôme est rangé trop profond pour SAM Audio (chemin de $($repo.Length) caractères, 50 au plus) : déplace-le, par exemple dans Documents." }
if ($ModeleSam -and -not (Test-Path -LiteralPath $modele)) {   # d'abord le modèle : une mauvaise copie se voit avant les longues installations
  $me = $modele + '-essai'; New-Item -ItemType Directory -Force $me | Out-Null
  if ($ModeleSam -match '^https://') { foreach ($n in 'LICENSE', 'config.json', 'checkpoint.pt') { $f = Join-Path $me $n; if ($n -ne 'checkpoint.pt') { Remove-Item -LiteralPath $f -Force -ErrorAction SilentlyContinue } elseif ((Test-Path -LiteralPath $f) -and (Get-FileHash -LiteralPath $f).Hash -eq $empreintes[$n]) { continue }; "Téléchargement : $n"; Lance $n 'curl.exe' @('-fsSL', '--retry', '5', '-C', '-', '-o', $f, ($ModeleSam.TrimEnd('/') + '/' + $n)) } }   # -C - : un téléchargement coupé reprend où il en était
  else { if (-not (Test-Path -LiteralPath (Join-Path $ModeleSam 'checkpoint.pt'))) { throw "Pas de modèle SAM Audio dans $ModeleSam" }; 'Copie du modèle (5,1 Go)...'; foreach ($n in 'LICENSE', 'config.json', 'checkpoint.pt') { Copy-Item -LiteralPath (Join-Path $ModeleSam $n) -Destination $me -Force } }
  'Vérification du modèle...'; try { Verifie $me } catch { Remove-Item -LiteralPath $me -Recurse -Force; throw }
  Rename-Item -LiteralPath $me -NewName 'sam-audio-small'
}
if (-not (Test-Path -LiteralPath $ps)) { Lance 'venv' $base @('-m', 'venv', $ve) }
Lance 'PyTorch' $ps @('-m', 'pip', 'install', 'torch==2.8.0', 'torchaudio==2.8.0', 'torchvision==0.23.0', '--index-url', 'https://download.pytorch.org/whl/cu128')
Lance 'SAM Audio' $ps @('-m', 'pip', 'install', 'soundfile', 'huggingface_hub', 'git+https://github.com/facebookresearch/sam-audio.git')
if (-not (Test-Path -LiteralPath $modele)) {
  & $ps -c "from huggingface_hub import whoami; whoami()" 2>$null; if ($LASTEXITCODE -ne 0) { & (Join-Path $ve 'Scripts\hf.exe') auth login }
  try { Lance 'modèle SAM Audio (5 Go)' $ps @('-X', 'utf8', '-c', "from huggingface_hub import snapshot_download as d; d('facebook/sam-audio-small'); print('modele pret')") }
  catch { throw "Le modèle SAM Audio n'a pas pu être téléchargé : l'accès n'est peut-être pas encore accordé par Meta (à demander sur la page du modèle facebook/sam-audio-small, sur Hugging Face). Plan B, sans compte ni attente : sur un ordinateur où SAM Audio marche, lancer ce script avec -CopieSam <dossier>, puis ici avec -Sam -LicenceAcceptee -ModeleSam <ce dossier, ou une adresse https:// où il est en ligne>. Sans SAM Audio, Animadôme isole quand même les sons avec son filtre intégré, moins proprement." }
}
$es = Join-Path ([IO.Path]::GetTempPath()) ('animadome_sam_' + $PID); New-Item -ItemType Directory -Force $es | Out-Null   # essai réel sur 3 s de bruit : sam-separe.py contourne deux modules que Windows ne sait pas charger
try { Lance 'essai' $ps @('-X', 'utf8', '-c', "import sys, json, numpy as np, soundfile as sf; d = sys.argv[1]; sf.write(d + '/0.wav', np.random.randn(144000) * .05, 48000); json.dump([dict(i=0, en='dog barking', anc=[])], open(d + '/travaux.json', 'w'))", $es); Lance 'essai de SAM Audio' $ps @('-X', 'utf8', (Join-Path $PSScriptRoot 'sam-separe.py'), $es) } finally { Remove-Item -LiteralPath $es -Recurse -Force -ErrorAction SilentlyContinue }
Rename-Item -LiteralPath $ve -NewName 'venv-sam'
'SAM Audio installé : la prochaine analyse s''en sert toute seule. Mix déjà analysé : audio-analysis\venv-reco\Scripts\python.exe -X utf8 dome-preview\tools\extraire-sons.py dome-preview\mixes\<mix>'
exit 0
