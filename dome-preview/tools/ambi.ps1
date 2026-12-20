# Fenêtre « Ambisonie » de la page : appelé par serve.ps1 (route /api/rec-ambi?do=...&mix=...).
#   list    : sources, réglages enregistrés, résultats et travail en cours (JSON)
#   types   : { files: [{ name, type }] } sur l'entrée standard ; type des pistes pour la prochaine analyse (analysis-types.json)
#   start   : réglages reçus sur l'entrée standard ; lance en arrière-plan les outputs cochés (stems, fichier ambisonique, guide)
#   final   : comme start, mais le fichier ambisonique final est écrit à l'endroit choisi (boîte de dialogue)
#   delete  : { "path": "..." } sur l'entrée standard ; envoie une piste à la corbeille (jamais l'audio du mix)
#   status  : avancement du travail en cours (JSON)
#   cancel  : arrête le travail en cours
#   pick    : boîte de dialogue Windows « choisir un fichier son »
#   run     : (interne) le travail lui-même
# Encodeur stéréo -> ambisonie : Benoît Maillet (BimBim134/ambisonic), adapté au dôme.
param([Parameter(Mandatory)][string]$Do, [string]$Mix = '', [string]$Ffmpeg = '', [string]$User = '')
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding $false
[Console]::OutputEncoding = $utf8
$root = Split-Path -Parent $PSScriptRoot
$encoder = Join-Path (Split-Path -Parent $root) 'Ambisonie\ambisonic\bin\ambisonic.exe'
$audioExt = @('.wav', '.flac', '.mp3')

function Out-Json($o) { [Console]::Out.Write((ConvertTo-Json $o -Depth 8 -Compress)) }
function Read-Body {
  $r = New-Object System.IO.StreamReader([Console]::OpenStandardInput(), $utf8)
  return $r.ReadToEnd().TrimStart([char]0xFEFF)
}
function Read-Text($p) { if (Test-Path -LiteralPath $p) { return [IO.File]::ReadAllText($p, $utf8) }; return '' }
function Write-Text($p, $t) { [IO.File]::WriteAllText($p, $t, $utf8) }

if ($Do -eq 'pick') {
  $scr = "Add-Type -AssemblyName System.Windows.Forms; [Console]::OutputEncoding = New-Object Text.UTF8Encoding `$false; `$f = New-Object System.Windows.Forms.Form; `$f.TopMost = `$true; `$f.ShowInTaskbar = `$false; `$f.Opacity = 0; `$f.StartPosition = 'CenterScreen'; `$f.Show(); `$f.Activate(); `$d = New-Object System.Windows.Forms.OpenFileDialog; `$d.Title = 'Piste a spatialiser'; `$d.Filter = 'Son (*.wav;*.flac;*.mp3)|*.wav;*.flac;*.mp3'; `$d.Multiselect = `$true; if (`$d.ShowDialog(`$f) -eq 'OK') { [Console]::Out.Write((`$d.FileNames -join '|')) }"
  $enc = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($scr))
  & powershell.exe -NoProfile -STA -ExecutionPolicy Bypass -EncodedCommand $enc
  exit 0
}

if (-not ($Mix -match '^[\p{L}\p{Nd}_-]+$')) { [Console]::Out.Write('KO mix manquant'); exit 0 }
$mixDir = Join-Path (Join-Path $root 'mixes') $Mix
if (-not (Test-Path -LiteralPath $mixDir)) { [Console]::Out.Write('KO mix introuvable'); exit 0 }
$ambi = Join-Path $mixDir 'ambisonie'
$jobFile = Join-Path $ambi 'job.json'
$logFile = Join-Path $ambi 'job.log'
$doneFile = Join-Path $ambi 'job.done'

# chemin d'un fichier du mix -> relatif au dossier du mix (barres obliques) ; sinon chemin complet
function To-Rel($p) {
  $full = [IO.Path]::GetFullPath($p); $base = [IO.Path]::GetFullPath($mixDir) + '\'
  if ($full.StartsWith($base, [StringComparison]::OrdinalIgnoreCase)) { return $full.Substring($base.Length).Replace('\', '/') }
  return $full
}
function To-Full($p) {
  $w = ([string]$p).Replace('/', '\')
  if (-not [IO.Path]::IsPathRooted($w)) { $w = Join-Path $mixDir $w }
  if ($w -match '\.wav$' -and -not (Test-Path -LiteralPath $w)) { $f = [IO.Path]::ChangeExtension($w, '.flac'); if (Test-Path -LiteralPath $f) { return $f } }   # son converti en FLAC depuis (réglages plus anciens)
  return $w
}
# copie d'écoute légère (MP3) d'un son converti : l'onglet Ambisonie lit chaque son à part pour pouvoir le couper
function Listen-Rel($file) {
  $full = [IO.Path]::GetFullPath([string]$file)
  $n = (Split-Path -Leaf (Split-Path -Parent $full)) + '_' + [IO.Path]::GetFileNameWithoutExtension($full)
  return 'ambisonie/ecoute/' + ($n -replace '[^\p{L}\p{Nd}_-]', '_') + '.mp3'
}
function Listen-List($scene) {
  return @(foreach ($t in @($scene.tracks)) { $r = Listen-Rel $t.file; @{ file = [string]$t.file; url = $r; ok = (Test-Path -LiteralPath (To-Full $r)) } })
}

function Source-Info($p, $group) {
  $full = To-Full $p; $ok = Test-Path -LiteralPath $full
  $label = [IO.Path]::GetFileNameWithoutExtension($full)
  if ($group -eq 'stems') { $label = (Split-Path -Leaf (Split-Path -Parent $full)) + ' / ' + $label }
  $mb = 0; if ($ok) { $mb = [Math]::Round((Get-Item -LiteralPath $full).Length / 1MB) }
  return @{ path = (To-Rel $full); label = $label; group = $group; mb = $mb; missing = (-not $ok) }
}
function Job-Running {
  if (-not (Test-Path -LiteralPath $jobFile) -or (Test-Path -LiteralPath $doneFile)) { return $false }
  $j = Read-Text $jobFile | ConvertFrom-Json
  $p = Get-Process -Id $j.pid -ErrorAction SilentlyContinue
  return [bool]($p -and $p.ProcessName -like 'powershell*')
}
function Job-Status {
  $s = @{ running = $false; type = ''; progress = 0; label = ''; ok = $null; log = '' }
  if (-not (Test-Path -LiteralPath $jobFile)) { return $s }
  $j = Read-Text $jobFile | ConvertFrom-Json
  $s.type = $j.type; $s.running = Job-Running
  $lines = @(); if (Test-Path -LiteralPath $logFile) { $lines = @(Get-Content -LiteralPath $logFile -Encoding UTF8) }
  foreach ($l in $lines) {
    if ($l -match '^PROGRESS ([0-9.]+)') { $s.progress = [double]::Parse($Matches[1], [Globalization.CultureInfo]::InvariantCulture) }
    elseif ($l -match '^ETAPE (.*)') { $s.label = $Matches[1] }
    elseif ($l -match '^WAVPACK') { $s.label = 'compression WavPack (sans perte)' }
  }
  $s.lowered = [bool](@($lines | Where-Object { $_ -match '^ETAPE volume baiss' }).Count)
  $s.log = (@($lines | Where-Object { $_ -notmatch '^PROGRESS ' }) | Select-Object -Last 8) -join "`n"
  if (-not $s.running) { $s.ok = ((Read-Text $doneFile).Trim() -eq '0') }
  return $s
}
function Start-Job2($type, $job) {
  if (Job-Running) { [Console]::Out.Write('KO un travail ambisonique est déjà en cours'); exit 0 }
  Remove-Item -LiteralPath $doneFile, $logFile -Force -ErrorAction SilentlyContinue
  $job.type = $type
  Write-Text (Join-Path $ambi 'job-args.json') (ConvertTo-Json $job -Depth 8)
  $a = "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`" -Do run -Mix $Mix"
  if ($Ffmpeg) { $a += " -Ffmpeg `"$Ffmpeg`"" }
  $p = Start-Process powershell.exe -ArgumentList $a -WindowStyle Hidden -PassThru
  Write-Text $jobFile (ConvertTo-Json @{ pid = $p.Id; type = $type })
  [Console]::Out.Write('OK')
}

function Get-Saved {
  $t = Read-Text (Join-Path $ambi 'reglages.json'); if (-not $t) { return $null }
  $s = $t | ConvertFrom-Json
  foreach ($tr in @($s.tracks)) { if ($tr.path -match '\.wav$') { $tr.path = To-Rel (To-Full $tr.path) } }
  return $s
}
function Get-Sources($saved) {
  $mj = Read-Text (Join-Path $mixDir 'mix.json') | ConvertFrom-Json
  $sources = @()
  foreach ($d in @((Join-Path $mixDir 'tracks'), (Join-Path $ambi 'pistes'))) {
    if (Test-Path -LiteralPath $d) { Get-ChildItem -LiteralPath $d -File | Where-Object { $audioExt -contains $_.Extension.ToLower() } | ForEach-Object { $sources += Source-Info $_.FullName 'pistes' } }
  }
  $stems = Join-Path $ambi 'stems'
  if (Test-Path -LiteralPath $stems) { Get-ChildItem -LiteralPath $stems -Recurse -File | Where-Object { $audioExt -contains $_.Extension.ToLower() } | ForEach-Object { $sources += Source-Info $_.FullName 'stems' } }
  if ($mj.audio) { $sources += Source-Info $mj.audio 'mix' }
  if ($saved) {   # fichiers ajoutés à la main : gardés dans la liste
    $known = @($sources | ForEach-Object { $_.path })
    foreach ($tr in @($saved.tracks)) { if ($tr.path -and -not $tr.dup -and ($known -notcontains $tr.path) -and ($tr.path -notmatch '^(tracks|ambisonie/pistes)/')) { $sources += Source-Info $tr.path 'ajoutés' } }
  }
  return $sources
}

# Écrit la scène à partir des réglages et lance l'encodage ; renvoie 'OK' ou 'KO ...'
function Start-Encode($u, $finalPath = '') {
  if (-not (Test-Path -LiteralPath $encoder)) { return 'KO encodeur absent : lance Ambisonie\ambisonic\build-cli.ps1' }
  if (Job-Running) { return 'KO un travail ambisonique est déjà en cours' }
  $combine = ($u.outAudio -ne $false); $mkGuide = ($u.outGuide -ne $false); $mkStems = ($u.outStems -ne $false)
  if ($finalPath) { $combine = $true; $mkGuide = $true }
  $list = @(); $separate = @()
  foreach ($tr in @($u.tracks)) {
    if (-not $tr.on) { continue }
    $full = To-Full $tr.path
    if (-not (Test-Path -LiteralPath $full)) { return "KO fichier introuvable : $($tr.path)" }
    $e = [ordered]@{ file = $full; gain = [double]$tr.gain }
    if ($tr.dup) { $e.copy = [int]$tr.dup }   # copie d'un son placé ailleurs (ignoré par l'encodeur)
    if ($tr.mode -eq 'fixed') { $e.az = [double]$tr.az; $e.el = [double]$tr.el; $e.width = [double]$tr.width }
    elseif ($tr.mode -eq 'path' -and $tr.traj) { $e.path = $tr.traj; $e.width = [double]$tr.width }
    elseif ($mkStems -and $tr.mode -eq 'stems') {
      $d = Join-Path (Join-Path $ambi 'stems') ([IO.Path]::GetFileNameWithoutExtension($full))
      if (@(Get-ChildItem -LiteralPath $d -File -ErrorAction SilentlyContinue | Where-Object { $audioExt -contains $_.Extension.ToLower() }).Count -lt 4) { $separate += $full }
    }
    $list += $e
  }
  if (-not $list.Count) { return 'KO aucune piste cochée' }
  $order = [int]$u.order; $fmt = 'wv'; if ($u.format -eq 'wav') { $fmt = 'wav' }
  $mode = 'around'; if ($u.mode -eq 'front') { $mode = 'front' }
  $scene = [ordered]@{ order = $order; mode = $mode; spread = [double]$u.spread; height = [double]$u.height; front = [double]$u.front; gain = [double]$u.gain; tracks = @($list) }
  Write-Text (Join-Path $ambi 'scene-job.json') (ConvertTo-Json $scene -Depth 8)
  if (-not $combine -and -not $mkGuide -and -not $separate.Count) { return 'KO rien à créer : coche un output' }
  Start-Job2 'encode' @{ combine = $combine; guide = $mkGuide; separate = @($separate); finalPath = $finalPath; format = $fmt; name = "$Mix-ambix-o$order" }
  return 'OK'
}

# ---------- carte visuelle partagée : publiée avec les phases (publish/<utilisateur>_ambi.js), sans aucun chemin de la machine ----------
$guideFile = Join-Path $ambi 'ambi-guide.js'
function Is-Shared($f) { $t = [System.IO.File]::ReadAllText($f); return $t.Substring(0, [Math]::Min(60, $t.Length)).Contains('"shared"') }   # carte reçue d'un autre : jamais republiée sous ton nom
if ($Do -eq 'share') {
  if ($User -notmatch '^[A-Za-z0-9_-]{2,30}$') { [Console]::Out.Write('KO utilisateur'); exit 0 }
  if (-not (Test-Path -LiteralPath $guideFile) -or (Is-Shared $guideFile)) { exit 0 }
  $sc = Read-Text (Join-Path $ambi 'scene.json'); if (-not $sc) { exit 0 }
  $sc = $sc | ConvertFrom-Json
  $tr = @(foreach ($t in @($sc.tracks)) {
    $e = [ordered]@{ name = (Split-Path ([string]$t.file) -Leaf); mode = 'stereo'; gain = [double]$t.gain }
    if ($null -ne $t.path) { $e.mode = 'path'; $e.traj = $t.path; $e.width = [double]$t.width }
    elseif ($null -ne $t.az) { $e.mode = 'fixed'; $e.az = [double]$t.az; $e.el = [double]$t.el; $e.width = [double]$t.width }
    $e })
  $sh = [ordered]@{ from = $User; mode = $sc.mode; spread = $sc.spread; height = $sc.height; front = $sc.front; tracks = $tr }
  $g = [System.IO.File]::ReadAllText($guideFile, [System.Text.Encoding]::UTF8)
  $head = 'window.AMBI_GUIDE={'; if (-not $g.StartsWith($head)) { exit 0 }
  $pub = Join-Path $mixDir 'publish'; New-Item -ItemType Directory -Force $pub | Out-Null
  [System.IO.File]::WriteAllText((Join-Path $pub ($User + '_ambi.js')), $head + '"shared":' + (ConvertTo-Json $sh -Depth 8 -Compress) + ',' + $g.Substring($head.Length), (New-Object System.Text.UTF8Encoding($false)))
  [Console]::Out.Write('OK'); exit 0
}
if ($Do -eq 'pull') {   # récupère la carte publiée par un collaborateur (lue sur origin/main, déjà rapatrié), sans écraser une carte que tu as calculée
  if ($User -notmatch '^[A-Za-z0-9_-]{2,30}$') { exit 0 }
  if ((Test-Path -LiteralPath $guideFile) -and -not (Is-Shared $guideFile)) { exit 0 }
  New-Item -ItemType Directory -Force $ambi | Out-Null
  $tmp = Join-Path $ambi 'ambi-guide.recu.js'; $mixes = Join-Path $root 'mixes'
  & cmd.exe /c "git -C `"$mixes`" show origin/main:$Mix/publish/$($User)_ambi.js > `"$tmp`" 2>nul"
  if ($LASTEXITCODE -ne 0) { Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue; $local = Join-Path $mixDir ('publish\' + $User + '_ambi.js'); if (Test-Path -LiteralPath $local) { Copy-Item -LiteralPath $local $tmp } else { exit 0 } }
  Move-Item -LiteralPath $tmp -Destination $guideFile -Force
  [Console]::Out.Write('OK'); exit 0
}

if ($Do -eq 'list') {
  if (-not (Test-Path -LiteralPath $guideFile)) {   # pas de carte ici : la plus récente publiée avec les phases
    $last = Get-ChildItem -LiteralPath (Join-Path $mixDir 'publish') -Filter *_ambi.js -ErrorAction SilentlyContinue | Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1
    if ($last) { New-Item -ItemType Directory -Force $ambi | Out-Null; Copy-Item -LiteralPath $last.FullName $guideFile }
  }
  $saved = Get-Saved
  $sources = @(Get-Sources $saved)
  $scene = $null; $t = Read-Text (Join-Path $ambi 'scene.json'); if ($t) { $scene = $t | ConvertFrom-Json }
  $outputs = @()
  if (Test-Path -LiteralPath $ambi) { Get-ChildItem -LiteralPath $ambi -File | Where-Object { ($_.Extension -eq '.wv' -or $_.Extension -eq '.wav') -and $_.Name -notmatch '\.part\.' } | ForEach-Object { $outputs += @{ name = $_.Name; mb = [Math]::Round($_.Length / 1MB); date = $_.LastWriteTime.ToString('dd/MM HH:mm') } } }
  $guide = Join-Path $ambi 'ambi-guide.js'
  $stamp = 0; if (Test-Path -LiteralPath $guide) { $stamp = (Get-Item -LiteralPath $guide).LastWriteTimeUtc.Ticks }
  $listen = @(); if ($scene) { $listen = @(Listen-List $scene) }
  Out-Json @{ listen = $listen; dir = $ambi; sources = @($sources); saved = $saved; scene = $scene; outputs = @($outputs); guide = "$stamp"; encoder = (Test-Path -LiteralPath $encoder); job = (Job-Status) }
  exit 0
}

if ($Do -eq 'status') { Out-Json (Job-Status); exit 0 }

if ($Do -eq 'cancel') {
  if (Job-Running) {
    $j = Read-Text $jobFile | ConvertFrom-Json
    & taskkill.exe /PID $j.pid /T /F | Out-Null
    Write-Text $doneFile '1'
    Add-Content -LiteralPath $logFile -Value 'ERREUR : annulé' -Encoding UTF8
    Get-ChildItem -LiteralPath $ambi -File -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '\.part\.' } | Remove-Item -Force -ErrorAction SilentlyContinue
  }
  [Console]::Out.Write('OK'); exit 0
}

if ($Do -eq 'types') {
  Write-Text (Join-Path $mixDir 'analysis-types.json') (Read-Body)
  [Console]::Out.Write('OK'); exit 0
}

if ($Do -eq 'start') {
  $body = Read-Body
  $u = $body | ConvertFrom-Json
  New-Item -ItemType Directory -Force $ambi | Out-Null
  Write-Text (Join-Path $ambi 'reglages.json') $body
  if ($u.saveOnly) { [Console]::Out.Write('OK'); exit 0 }
  $r = Start-Encode $u
  if ($r -ne 'OK') { [Console]::Out.Write($r) }   # en cas de succès, Start-Job2 a déjà répondu OK
  exit 0
}

if ($Do -eq 'delete') {
  $u = Read-Body | ConvertFrom-Json
  $src = @(Get-Sources (Get-Saved)) | Where-Object { $_.path -eq $u.path } | Select-Object -First 1
  if (-not $src -or $src.group -eq 'mix' -or $src.missing) { [Console]::Out.Write('KO ce fichier ne peut pas être supprimé'); exit 0 }
  if (Job-Running) { [Console]::Out.Write('KO un travail ambisonique est en cours'); exit 0 }
  try {
    Add-Type -AssemblyName Microsoft.VisualBasic
    [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile((To-Full $src.path), 'OnlyErrorDialogs', 'SendToRecycleBin')
    [Console]::Out.Write('OK')
  } catch { [Console]::Out.Write('KO ' + $_.Exception.Message) }
  exit 0
}

if ($Do -eq 'final') {
  $body = Read-Body
  $u = $body | ConvertFrom-Json
  New-Item -ItemType Directory -Force $ambi | Out-Null
  Write-Text (Join-Path $ambi 'reglages.json') $body
  $fmt = 'wv'; if ($u.format -eq 'wav') { $fmt = 'wav' }
  $scr = "Add-Type -AssemblyName System.Windows.Forms; [Console]::OutputEncoding = New-Object Text.UTF8Encoding `$false; `$f = New-Object System.Windows.Forms.Form; `$f.TopMost = `$true; `$f.ShowInTaskbar = `$false; `$f.Opacity = 0; `$f.StartPosition = 'CenterScreen'; `$f.Show(); `$f.Activate(); `$d = New-Object System.Windows.Forms.SaveFileDialog; `$d.Title = 'Ambisonie finale'; `$d.Filter = 'Ambisonie (*.$fmt)|*.$fmt'; `$d.FileName = '$Mix-ambix-o$([int]$u.order).$fmt'; if (`$d.ShowDialog(`$f) -eq 'OK') { [Console]::Out.Write(`$d.FileName) }"
  $dest = [string](& powershell.exe -NoProfile -STA -ExecutionPolicy Bypass -EncodedCommand ([Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($scr))))
  if (-not $dest) { [Console]::Out.Write('ANNULE'); exit 0 }
  $r = Start-Encode $u $dest.Trim()
  if ($r -ne 'OK') { [Console]::Out.Write($r) }
  exit 0
}

if ($Do -eq 'run') {
  $ErrorActionPreference = 'Continue'
  function Log($t) { Add-Content -LiteralPath $logFile -Value $t -Encoding UTF8 }
  function Log-Line($t) { if ($t.Trim() -and $t -ne 'System.Management.Automation.RemoteException') { Log $t } }   # lignes vides de la sortie d'erreur : ignorées
  function Split-Stems($source) {   # 4 stems Demucs, rangés dans ambisonie/stems/<piste>/ ; renvoie ce dossier
      Log 'ETAPE vérification des outils d''analyse'
      $chk = & (Join-Path $PSScriptRoot 'check-analysis.ps1') | ConvertFrom-Json
      if (-not $chk.ok) { throw ('outils d''analyse manquants : ' + ($chk.missing -join ', ')) }
      $work = Join-Path $env:TEMP ('animadome_ambi_' + [guid]::NewGuid().ToString('N'))
      try {
        # les stems de Demucs sortent en 44,1 kHz : ils sont remis à la fréquence de la source (l'encodeur exige une seule fréquence)
        $info = & $ff -hide_banner -i $source 2>&1 | Out-String
        $rate = 48000; if ($info -match '(\d{4,6}) Hz') { $rate = [int]$Matches[1] }
        $script:pass = 1; $script:last = -1
        Log 'ETAPE séparation en stems (long)'
        & $chk.python -I -X utf8 -m demucs -n htdemucs_ft --float32 -o $work $source 2>&1 | ForEach-Object {
          if ("$_" -match '(\d+)%\|') {
            $pc = [int]$Matches[1]
            if ($pc -lt $script:last - 20) { $script:pass++ }
            if ($pc -ne $script:last) { $script:last = $pc; Log ('PROGRESS ' + ([Math]::Min(1, (($script:pass - 1) + $pc / 100) / 4)).ToString([Globalization.CultureInfo]::InvariantCulture)) }
          } else { Log-Line "$_" }
        }
        $stemFiles = @(Get-ChildItem $work -Recurse -Filter *.wav -ErrorAction SilentlyContinue)
        if ($LASTEXITCODE -ne 0 -or $stemFiles.Count -lt 4) { throw 'la séparation a échoué' }
        $dest = Join-Path (Join-Path $ambi 'stems') ([IO.Path]::GetFileNameWithoutExtension($source))
        New-Item -ItemType Directory -Force $dest | Out-Null
        foreach ($s in $stemFiles) {
          Log ('ETAPE écriture de ' + $s.Name)
          & $ff -hide_banner -nostdin -loglevel error -y -i $s.FullName -ar $rate -c:a flac -sample_fmt s32 -bits_per_raw_sample 24 -compression_level 8 (Join-Path $dest ($s.BaseName + '.flac')) 2>&1 | ForEach-Object { Log "$_" }
          if ($LASTEXITCODE -ne 0) { throw ('écriture de ' + $s.Name + ' impossible') }
          Remove-Item -LiteralPath (Join-Path $dest $s.Name) -Force -ErrorAction SilentlyContinue   # ancienne version WAV du même stem
        }
      } finally { Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue }
      return $dest
  }
  $code = 1
  try {
    $job = Read-Text (Join-Path $ambi 'job-args.json') | ConvertFrom-Json
    $ff = $Ffmpeg; if (-not $ff) { $ff = 'ffmpeg' }
    $sources = @($job.separate | Where-Object { $_ })
    if ($sources.Count) {   # les stems remplacent la musique dont ils sortent dans la scène, avec son gain
      $sc = Read-Text (Join-Path $ambi 'scene-job.json') | ConvertFrom-Json
      $tracks = @($sc.tracks)
      foreach ($src in $sources) {
        $dir = Split-Stems $src
        $tracks = @(foreach ($t in $tracks) {
          if ($t.file -eq $src) { Get-ChildItem -LiteralPath $dir -File -Filter *.flac | ForEach-Object { [pscustomobject]@{ file = $_.FullName; gain = $t.gain } } } else { $t } })
      }
      $sc.tracks = $tracks
      Write-Text (Join-Path $ambi 'scene-job.json') (ConvertTo-Json $sc -Depth 8)
    }
    if (-not $job.combine -and -not $job.guide) { Log 'ETAPE terminé'; $code = 0 }
    else {
      $guideTmp = Join-Path $ambi 'ambi-guide.part.js'
      $part = Join-Path $ambi ($job.name + '.part.' + $job.format)
      $a = @('--scene', (Join-Path $ambi 'scene-job.json'), '--progress', '--format', $job.format, '--ffmpeg', $ff)
      if ($job.guide) { $a += @('--guide', $guideTmp) }
      if ($job.combine) { $a += @('--out', $part); Log 'ETAPE encodage' } else { $a += '--no-audio'; Log 'ETAPE calcul du guide' }
      # l'encodeur exige une seule fréquence : les fichiers différents sont convertis dans un dossier temporaire (la scène gardée désigne toujours les originaux)
      $encScene = Join-Path $ambi 'scene-job.json'
      $sc = Read-Text $encScene | ConvertFrom-Json
      $rates = @(foreach ($t in @($sc.tracks)) { $i = & $ff -hide_banner -i $t.file 2>&1 | Out-String; if ($i -match 'Audio:.*?(\d{4,6}) Hz') { [int]$Matches[1] } else { 0 } })
      $target = 48000; $seen = @($rates | Where-Object { $_ } | Select-Object -Unique); if ($seen.Count -eq 1) { $target = $seen[0] }
      $resampled = Join-Path $ambi 'reechantillon'
      if (@($rates | Where-Object { $_ -and $_ -ne $target }).Count) {
        Remove-Item -LiteralPath $resampled -Recurse -Force -ErrorAction SilentlyContinue
        $k = 0
        foreach ($t in @($sc.tracks)) {
          if ($rates[$k] -and $rates[$k] -ne $target) {
            $d = Join-Path $resampled "$k"; New-Item -ItemType Directory -Force $d | Out-Null
            $out = Join-Path $d ([IO.Path]::GetFileNameWithoutExtension($t.file) + '.wav')
            Log ('ETAPE conversion en ' + $target + ' Hz : ' + (Split-Path ([string]$t.file) -Leaf))
            & $ff -hide_banner -nostdin -loglevel error -y -i $t.file -vn -ar $target -c:a pcm_s24le -rf64 auto $out 2>&1 | ForEach-Object { Log "$_" }
            if ($LASTEXITCODE -ne 0) { throw ('conversion de fréquence impossible : ' + (Split-Path ([string]$t.file) -Leaf)) }
            $t.file = $out
          }
          $k++
        }
        $encScene = Join-Path $ambi 'scene-enc.json'
        Write-Text $encScene (ConvertTo-Json $sc -Depth 8)
        $a[1] = $encScene
      }
      $script:lower = 0
      $run = { & $encoder @a 2>&1 | ForEach-Object { if ("$_" -match 'try --gain ([0-9.]+)') { $script:lower = [double]::Parse($Matches[1].TrimEnd('.'), [Globalization.CultureInfo]::InvariantCulture) }; Log-Line "$_" } }
      & $run
      $code = $LASTEXITCODE
      if ($code -eq 0 -and $script:lower -gt 0) {   # la somme des sons sature : une seconde passe, un peu moins fort
        $sc = Read-Text (Join-Path $ambi 'scene-job.json') | ConvertFrom-Json
        $sc.gain = [Math]::Floor($script:lower * 990) / 1000
        Write-Text (Join-Path $ambi 'scene-job.json') (ConvertTo-Json $sc -Depth 8)
        if ($encScene -ne (Join-Path $ambi 'scene-job.json')) { $es = Read-Text $encScene | ConvertFrom-Json; $es.gain = $sc.gain; Write-Text $encScene (ConvertTo-Json $es -Depth 8) }
        Log ('ETAPE volume baissé (gain ' + $sc.gain + ') pour éviter la saturation')
        & $run
        $code = $LASTEXITCODE
      }
      if ($code -eq 0) {
        if ($job.combine) {
          $final = [string]$job.finalPath; if (-not $final) { $final = Join-Path $ambi ($job.name + '.' + $job.format) }
          Move-Item -LiteralPath $part -Destination $final -Force -ErrorAction Stop
        }
        if ($job.guide) {
          Move-Item -LiteralPath $guideTmp -Destination (Join-Path $ambi 'ambi-guide.js') -Force
          Move-Item -LiteralPath (Join-Path $ambi 'scene-job.json') -Destination (Join-Path $ambi 'scene.json') -Force
          $sc = Read-Text (Join-Path $ambi 'scene.json') | ConvertFrom-Json
          $ts = @($sc.tracks); $k = 0
          foreach ($t in $ts) {
            $k++; $dst = To-Full (Listen-Rel $t.file)
            if ((Test-Path -LiteralPath $dst) -and ((Get-Item -LiteralPath $dst).LastWriteTimeUtc -gt (Get-Item -LiteralPath $t.file).LastWriteTimeUtc)) { continue }
            Log ("ETAPE copie d'écoute $k/$($ts.Count)"); Log ('PROGRESS ' + (($k - 1) / $ts.Count).ToString([Globalization.CultureInfo]::InvariantCulture))
            New-Item -ItemType Directory -Force (Split-Path -Parent $dst) | Out-Null
            & $ff -hide_banner -nostdin -loglevel error -y -i $t.file -vn -c:a libmp3lame -b:a 128k ($dst + '.part.mp3') 2>&1 | ForEach-Object { Log-Line "$_" }
            if ($LASTEXITCODE -eq 0) { Move-Item -LiteralPath ($dst + '.part.mp3') -Destination $dst -Force } else { Remove-Item -LiteralPath ($dst + '.part.mp3') -Force -ErrorAction SilentlyContinue }
          }
        } else { Remove-Item -LiteralPath (Join-Path $ambi 'scene-job.json') -Force -ErrorAction SilentlyContinue }
        Log 'ETAPE terminé'
      } else { Remove-Item -LiteralPath $part, $guideTmp -Force -ErrorAction SilentlyContinue }
    }
  } catch { Log ('ERREUR : ' + $_.Exception.Message) }
  Remove-Item -LiteralPath (Join-Path $ambi 'reechantillon'), (Join-Path $ambi 'scene-enc.json') -Recurse -Force -ErrorAction SilentlyContinue
  Write-Text $doneFile "$code"
  exit $code
}

[Console]::Out.Write('KO action inconnue')
