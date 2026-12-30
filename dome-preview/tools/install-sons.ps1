# Installe les outils de reconnaissance des sons choisis dans « Select Audio files » (cases « Mon audio contient… »), chacun séparément, avec son modèle :
#   animaux = BirdNET (1,9 Go)   bruits = BEATs (500 Mo)   ambiance = CLAP (1,7 Go)   titres = shazamio (10 Mo)
#   powershell -ExecutionPolicy Bypass -File dome-preview\tools\install-sons.ps1 -Outils animaux,bruits
# Ils vont dans audio-analysis\venv-reco, qui réutilise PyTorch et librosa de l'environnement d'analyse (audio-analysis\venv) sans les copier ni les modifier.
#   ... -Sam -LicenceAcceptee   installe SAM Audio (Meta), qui isole les sons bien plus proprement que le moteur provisoire. Avant, à faire soi-même :
#        1) demander l'accès et accepter la licence : https://huggingface.co/facebook/sam-audio-small   2) se connecter : audio-analysis\venv-sam\Scripts\hf.exe auth login (proposé par ce script)
#        -LicenceAcceptee veut dire « j'ai lu et accepté la licence SAM » : à écrire soi-même, jamais à la place de quelqu'un. Jamais lancé par la page.
param([string]$Outils = '', [switch]$Sam, [switch]$LicenceAcceptee)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false); $env:PYTHONIOENCODING = 'utf-8'
$repo = Split-Path -Parent (Split-Path -Parent $PSScriptRoot); $aa = Join-Path $repo 'audio-analysis'
$base = Join-Path $aa 'venv\Scripts\python.exe'; $py = Join-Path $aa 'venv-reco\Scripts\python.exe'; $sed = Join-Path $aa 'PretrainedSED'
if (-not (Test-Path -LiteralPath $base)) { throw "Installe d'abord les outils d'analyse du son (icône clé à molette de « Select Audio files », ou tools\install-analysis.ps1)." }
function Lance([string]$quoi, [string]$exe, [string[]]$arg) { $ErrorActionPreference = 'Continue'; & $exe @arg 2>&1 | ForEach-Object { "$_" }; $c = $LASTEXITCODE; $ErrorActionPreference = 'Stop'; if ($c -ne 0) { throw "$quoi a échoué (code $c)" } }   # pip et git écrivent des messages normaux sur la sortie d'erreur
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
if (-not (Test-Path -LiteralPath $ps)) { Lance 'venv' $base @('-m', 'venv', $ve) }
Lance 'PyTorch' $ps @('-m', 'pip', 'install', 'torch==2.8.0', 'torchaudio==2.8.0', 'torchvision==0.23.0', '--index-url', 'https://download.pytorch.org/whl/cu128')
Lance 'SAM Audio' $ps @('-m', 'pip', 'install', 'soundfile', 'huggingface_hub', 'git+https://github.com/facebookresearch/sam-audio.git')
& $ps -c "from huggingface_hub import whoami; whoami()" 2>$null; if ($LASTEXITCODE -ne 0) { & (Join-Path $ve 'Scripts\hf.exe') auth login }
Lance 'modèle SAM Audio (5 Go)' $ps @('-X', 'utf8', '-c', "from huggingface_hub import snapshot_download as d; d('facebook/sam-audio-small'); print('modele pret')")
$es = Join-Path ([IO.Path]::GetTempPath()) ('animadome_sam_' + $PID); New-Item -ItemType Directory -Force $es | Out-Null   # essai réel sur 3 s de bruit : sam-separe.py contourne deux modules que Windows ne sait pas charger
try { Lance 'essai' $ps @('-X', 'utf8', '-c', "import sys, json, numpy as np, soundfile as sf; d = sys.argv[1]; sf.write(d + '/0.wav', np.random.randn(144000) * .05, 48000); json.dump([dict(i=0, en='dog barking', anc=[])], open(d + '/travaux.json', 'w'))", $es); Lance 'essai de SAM Audio' $ps @('-X', 'utf8', (Join-Path $PSScriptRoot 'sam-separe.py'), $es) } finally { Remove-Item -LiteralPath $es -Recurse -Force -ErrorAction SilentlyContinue }
Rename-Item -LiteralPath $ve -NewName 'venv-sam'
'SAM Audio installé : la prochaine analyse s''en sert toute seule. Mix déjà analysé : audio-analysis\venv-reco\Scripts\python.exe -X utf8 dome-preview\tools\extraire-sons.py dome-preview\mixes\<mix>'
exit 0
