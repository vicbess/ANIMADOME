# Fenêtre « Ambisonie » de la page : appelé par serve.ps1 (route /api/rec-ambi?do=...&mix=...).
#   list    : sources, réglages enregistrés, résultats et travail en cours (JSON)
#   types   : { files: [{ name, type }] } sur l'entrée standard ; type des pistes pour la prochaine analyse (analysis-types.json)
#   start   : réglages reçus sur l'entrée standard ; { saveOnly } = les enregistrer, sinon créer le fichier ambisonique et son guide
#   auto    : même création, sans la page (fin d'analyse) : le mix entier + les sons déjà ajoutés
#   compare : les pistes séparées de l'auteur, additionnées, redonnent-elles le mix ? (JSON, gardé dans pistes-mix.json)
#   prep    : { paths: [] } ; copie d'écoute et guide de sons pas encore dans le fichier ambisonique
#   export  : copie du fichier ambisonique à l'endroit choisi (boîte de dialogue)
#   status  : avancement du travail en cours (JSON)      cancel : arrête le travail en cours
#   pick    : boîte de dialogue Windows « choisir un fichier son »
#   run     : (interne) le travail lui-même
# RÈGLE : le son de départ (« base ») est SOIT le mix entier, SOIT les pistes de l'auteur, SOIT un jeu de stems, jamais deux à la fois (la musique compterait double) ; vérifié ici aussi, pas seulement dans la page.
# Des sons non déplacés, encodés à part puis additionnés, donnent exactement le mix encodé en bloc : séparer ne sert qu'à déplacer.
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
# copie d'écoute légère (MP3) d'un son : l'onglet Ambisonie lit chaque son à part pour pouvoir le couper. L'audio du mix est déjà lisible tel quel.
function Mix-Audio { $m = Read-Text (Join-Path $mixDir 'mix.json') | ConvertFrom-Json; return [string]$m.audio }
function Listen-Name($file) {
  $full = [IO.Path]::GetFullPath([string]$file)
  return (((Split-Path -Leaf (Split-Path -Parent $full)) + '_' + [IO.Path]::GetFileNameWithoutExtension($full)) -replace '[^\p{L}\p{Nd}_-]', '_')
}
# sons reconnus (stems/sons, tools/extraire-sons.py) : « musique » (le mix moins ces sons) pèse autant que le mix ; elle n'est écrite que lorsqu'un travail en a besoin, et effacée quand ils ne servent plus de départ
$sonsMus = Join-Path $ambi 'stems\sons\musique.flac'
function Musique-AFaire($f) { return ([IO.Path]::GetFullPath([string]$f) -eq [IO.Path]::GetFullPath($sonsMus)) -and -not (Test-Path -LiteralPath $sonsMus) -and (Test-Path -LiteralPath (Join-Path (Split-Path -Parent $sonsMus) 'liste.json')) }
function Listen-Rel($file) {
  $a = Mix-Audio; if ($a -and [IO.Path]::GetFullPath([string]$file) -eq (To-Full $a)) { return $a.Replace('\', '/') }
  return 'ambisonie/ecoute/' + (Listen-Name $file) + '.mp3'
}
function Fresh($rel, $file) { $d = To-Full $rel; return (Test-Path -LiteralPath $d) -and ($d -eq (To-Full $file) -or (Get-Item -LiteralPath $d).LastWriteTimeUtc -gt (Get-Item -LiteralPath $file).LastWriteTimeUtc) }

function Source-Info($p, $group) {
  $full = To-Full $p; $ok = Test-Path -LiteralPath $full
  $label = [IO.Path]::GetFileNameWithoutExtension($full)
  $mb = 0; if ($ok) { $mb = [Math]::Round((Get-Item -LiteralPath $full).Length / 1MB) }
  $set = ''; if ($group -eq 'stems') { $set = Split-Path -Leaf (Split-Path -Parent $full); $label = [IO.Path]::GetFileNameWithoutExtension($full) }
  $l = Listen-Rel $full; $g = 'ambisonie/ecoute/' + (Listen-Name $full) + '.guide.js'
  return @{ path = (To-Rel $full); label = $label; group = $group; set = $set; mb = $mb; missing = (-not $ok); listen = $l; listenOk = ($ok -and (Fresh $l $full)); guide = $g; guideOk = ($ok -and (Fresh $g $full)) }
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
  if (Musique-AFaire $sonsMus) { $m = Source-Info $sonsMus 'stems'; $m.missing = $false; $sources += $m }
  if ($mj.audio) { $sources += Source-Info $mj.audio 'mix' }
  if ($saved) {   # fichiers ajoutés à la main : gardés dans la liste
    $known = @($sources | ForEach-Object { $_.path })   # depuis la 3.0 (« base » enregistrée), un son ajouté porte « add »
    foreach ($tr in @($saved.tracks)) { if ($tr.path -and -not $tr.dup -and ($known -notcontains $tr.path) -and (-not $saved.base -or $tr.add) -and ($tr.path -notmatch '^(tracks|ambisonie/(pistes|stems))/')) { $sources += Source-Info $tr.path 'ajoutés'; $known += $tr.path } }
  }
  return $sources
}

# Version complète et sans perte du mix (mix-complet.flac, faite par tools/mix-complet.py), si elle va avec l'audio de lecture actuel ; sinon rien
function Mix-Complet {
  $t = Read-Text (Join-Path $mixDir 'analysis-audio.json'); if (-not $t) { return $null }
  $c = ($t | ConvertFrom-Json).complet; if (-not $c -or -not $c.fichier) { return $null }
  $p = Join-Path $mixDir ([string]$c.fichier); if (-not (Test-Path -LiteralPath $p) -or (Audio-Changed)) { return $null }
  return [pscustomobject]@{ path = $p; gain = [double]$c.gain }
}
# Les pistes de l'auteur, additionnées, redonnent-elles le mix ? Trois extraits de 30 s comparés à l'audio de lecture (décalage jusqu'à 100 ms et volume compensés). Résultat gardé tant que les fichiers ne changent pas.
function Compare-Pistes([switch]$CacheOnly) {
  $cacheFile = Join-Path $ambi 'pistes-mix.json'; $mix = To-Full (Mix-Audio)
  $p = @(Get-ChildItem -LiteralPath (Join-Path $mixDir 'tracks') -File -ErrorAction SilentlyContinue | Where-Object { $audioExt -contains $_.Extension.ToLower() } | Sort-Object Name)
  if (-not $p.Count -or -not (Test-Path -LiteralPath $mix)) { return $null }
  $key = (@($p + (Get-Item -LiteralPath $mix)) | ForEach-Object { $_.Name + ':' + $_.Length + ':' + $_.LastWriteTimeUtc.Ticks }) -join '|'
  $c = Read-Text $cacheFile; if ($c) { $c = $c | ConvertFrom-Json; if ($c.key -eq $key) { return $c } }
  if ($CacheOnly) { return $null }
  $ff = $Ffmpeg; if (-not $ff) { $ff = 'ffmpeg' }
  $inv = [Globalization.CultureInfo]::InvariantCulture; $dur = Audio-Dur $mix; if ($dur -le 0) { return $null }
  Add-Type -TypeDefinition @'
using System; using System.IO;
public static class PistesMix {
  static float[] R(string f) { byte[] b = File.ReadAllBytes(f); float[] x = new float[b.Length / 4]; Buffer.BlockCopy(b, 0, x, 0, x.Length * 4); return x; }
  public static double[] Go(string a, string b) {   // ce que b explique de a : { part d'énergie restante, gain }
    float[] x = R(a), y = R(b); int L = 800, n = Math.Min(x.Length, y.Length) - 2 * L; if (n < 8000) return null; double best = -1, g = 0, xx = 0; for (int i = 0; i < n; i++) xx += (double)x[i + L] * x[i + L]; if (xx < 1e-3) return null;
    for (int d = 0; d <= 2 * L; d++) { double xy = 0, yy = 0; for (int i = 0; i < n; i += 2) { double q = y[i + d]; xy += x[i + L] * q; yy += q * q; } if (yy <= 0) continue; double s = xy * xy / yy; if (xy > 0 && s > best) { best = s; g = xy / yy; } }
    return new double[] { best < 0 ? 1 : Math.Max(0, 1 - 2 * best / xx), g }; } }
'@
  $tmp = Join-Path $env:TEMP ('animadome_cmp_' + [guid]::NewGuid().ToString('N')); New-Item -ItemType Directory -Force $tmp | Out-Null
  $rest = @(); $gain = @()
  try {
    foreach ($u in 0.2, 0.5, 0.8) {
      $ss = ($dur * $u).ToString('0.00', $inv); $fa = Join-Path $tmp 'a.f32'; $fb = Join-Path $tmp 'b.f32'
      $lp = 'lowpass=f=3000,aresample=8000'
      & $ff -hide_banner -nostdin -loglevel error -y -ss $ss -t 30 -i $mix -ac 1 -af $lp -f f32le $fa 2>&1 | Out-Null
      $in = @(); foreach ($q in $p) { $in += @('-ss', $ss, '-t', '30', '-i', $q.FullName) }
      $lab = (0..($p.Count - 1) | ForEach-Object { "[$($_):a]" }) -join ''
      & $ff -hide_banner -nostdin -loglevel error -y @in -filter_complex ($lab + "amix=inputs=$($p.Count):normalize=0,$lp") -ac 1 -f f32le $fb 2>&1 | Out-Null
      if ((Test-Path -LiteralPath $fa) -and (Test-Path -LiteralPath $fb)) { $r = [PistesMix]::Go($fa, $fb); if ($r) { $rest += $r[0]; $gain += $r[1] } }
      Remove-Item -LiteralPath $fa, $fb -Force -ErrorAction SilentlyContinue
    }
  } finally { Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue }
  if (-not $rest.Count) { return $null }
  $m = ($rest | Measure-Object -Average).Average; $g = $gain | Measure-Object -Average -Minimum -Maximum
  $o = [pscustomobject]@{ key = $key; ok = (($m -lt 0.03) -and ($g.Maximum -lt 1.25 * $g.Minimum)); ecart = [Math]::Round(100 * $m, 1); gain = [Math]::Round($g.Average, 3); n = $p.Count }
  New-Item -ItemType Directory -Force $ambi | Out-Null; Write-Text $cacheFile (ConvertTo-Json $o); return $o
}
function Audio-Dur($f) {
  $ff = $Ffmpeg; if (-not $ff) { $ff = 'ffmpeg' }
  $ErrorActionPreference = 'Continue'; $i = & $ff -hide_banner -i $f 2>&1 | Out-String
  if ($i -match 'Duration: (\d+):(\d+):([0-9.]+)') { return 3600 * [int]$Matches[1] + 60 * [int]$Matches[2] + [double]::Parse($Matches[3], [Globalization.CultureInfo]::InvariantCulture) }; return 0
}

# Écrit la scène à partir des réglages et lance l'encodage ; renvoie 'OK' ou 'KO ...'
function Start-Encode($u) {
  if (-not (Test-Path -LiteralPath $encoder)) { return 'KO encodeur absent : lance Ambisonie\ambisonic\build-cli.ps1' }
  if (Job-Running) { return 'KO un travail ambisonique est déjà en cours' }
  $base = [string]$u.base; if (-not $base) { $base = 'mix' }
  $src = @{}; foreach ($s in @(Get-Sources $u)) { $src[[string]$s.path] = $s }
  $list = @(); $separate = @(); $mixRel = To-Rel (To-Full (Mix-Audio))
  foreach ($tr in @($u.tracks)) {
    if (-not $tr.on -or -not $tr.path) { continue }
    $full = To-Full $tr.path; $rel = To-Rel $full; $g = 'ajoutés'; $set = ''; if ($src[$rel]) { $g = $src[$rel].group; $set = $src[$rel].set }
    if (($g -eq 'mix' -and $base -ne 'mix' -and $base -ne 'stems') -or ($g -eq 'pistes' -and $base -ne 'pistes') -or ($g -eq 'stems' -and $base -ne ('stems:' + $set))) { continue }   # une seule base : le reste ferait doublon
    if (-not (Test-Path -LiteralPath $full) -and -not (Musique-AFaire $full)) { return "KO fichier introuvable : $($tr.path)" }
    $gain = 1.0; if ($null -ne $tr.gain) { $gain = [double]$tr.gain }
    $e = [ordered]@{ file = $full; gain = $gain }
    if ($g -eq 'ajoutés') { $e.add = $true } elseif ($g -eq 'mix') { $e.part = 'mix'; $e.vol = $gain }
    if ($tr.dup) { $e.copy = [int]$tr.dup }   # copie d'un son placé ailleurs (ignoré par l'encodeur)
    if ($tr.start -and [double]$tr.start -gt 0) { $e.start = [double]$tr.start }   # instant du mix où le son commence
    if ($tr.mode -eq 'fixed') { $e.az = [double]$tr.az; $e.el = [double]$tr.el; $e.width = [double]$tr.width }
    elseif ($tr.mode -eq 'path' -and $tr.traj) { $e.path = $tr.traj; $e.width = [double]$tr.width }
    if ($g -eq 'mix' -and $base -eq 'stems') { $separate += $full }
    elseif ($g -eq 'mix') {   # la version complète sans perte, vérifiée d'un bout à l'autre ; à défaut, l'audio de lecture (jamais la somme des pistes : un passage muet ou un décalage y passerait inaperçu)
      $mc = Mix-Complet
      if ($mc) { $e.file = $mc.path; $e.gain = [Math]::Round($gain * $mc.gain, 3); $list += $e; continue }
    }
    $list += $e
  }
  if (-not $list.Count) { return 'KO aucun son de départ : choisis le mix entier ou tes pistes' }
  $order = 2; if ($u.order) { $order = [int]$u.order }; $fmt = 'wv'; if ($u.format -eq 'wav') { $fmt = 'wav' }
  $mode = 'around'; if ($u.mode -eq 'front') { $mode = 'front' }
  $sec = Audio-Dur (To-Full $mixRel); $need = $sec * 48000 * 3 * [Math]::Pow($order + 1, 2) * 1.8
  $free = (New-Object IO.DriveInfo ([IO.Path]::GetPathRoot($mixDir))).AvailableFreeSpace
  if ($need -gt $free) { return ('KO pas assez de place sur le disque : ' + [Math]::Ceiling($need / 1GB) + ' Go nécessaires le temps de la création') }
  $def = { param($v, $d) if ($null -ne $v) { [double]$v } else { $d } }
  New-Item -ItemType Directory -Force $ambi | Out-Null
  $scene = [ordered]@{ order = $order; mode = $mode; spread = (& $def $u.spread 1.5); height = (& $def $u.height 60); front = (& $def $u.front 0); gain = 1.0; format = $fmt; tracks = @($list) }
  Write-Text (Join-Path $ambi 'scene-job.json') (ConvertTo-Json $scene -Depth 8)
  Start-Job2 'encode' @{ separate = @($separate); format = $fmt; name = "$Mix-ambix-o$order" }
  return 'OK'
}
# L'audio du mix a-t-il changé depuis l'analyse ? (taille, puis empreinte si la date a bougé)
function Audio-Changed {
  $f = Join-Path $mixDir 'analysis-audio.json'; $a = To-Full (Mix-Audio); if (-not (Test-Path -LiteralPath $a)) { return $false }
  $t = Read-Text $f; if (-not $t) { return $false }; $o = $t | ConvertFrom-Json; $i = Get-Item -LiteralPath $a
  if ([string]$i.LastWriteTimeUtc.Ticks -eq [string]$o.date) { return $false }
  if ($i.Length -ne $o.taille -or (Get-FileHash -LiteralPath $a -Algorithm MD5).Hash -ne $o.md5) { return $true }
  $o.date = [string]$i.LastWriteTimeUtc.Ticks; Write-Text $f (ConvertTo-Json $o); return $false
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
    $e = [ordered]@{ name = (Split-Path ([string]$t.file) -Leaf); mode = 'stereo'; gain = [double]$t.gain }; if ($t.add) { $e.add = $true }; if ($t.part) { $e.part = $t.part }
    if ($null -ne $t.path) { $e.mode = 'path'; $e.traj = $t.path; $e.width = [double]$t.width }
    elseif ($null -ne $t.az) { $e.mode = 'fixed'; $e.az = [double]$t.az; $e.el = [double]$t.el; $e.width = [double]$t.width }
    $e })
  $sh = [ordered]@{ from = $User; mode = $sc.mode; spread = $sc.spread; height = $sc.height; front = $sc.front; tracks = $tr }; $rg = Get-Saved; if ($rg) { if (@($rg.fixes | Where-Object { $_ }).Count) { $sh.fixes = @($rg.fixes) } }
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
  $wv = Get-ChildItem -LiteralPath $ambi -File -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '^[^.]+\.(wv|wav)$' } | Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1
  $am = To-Full (Mix-Audio); $old = [bool]($wv -and (Test-Path -LiteralPath $am) -and (Get-Item -LiteralPath $am).LastWriteTimeUtc -gt $wv.LastWriteTimeUtc)
  Out-Json @{ pistes = (Compare-Pistes -CacheOnly); complet = [bool](Mix-Complet); audioChanged = (Audio-Changed); audioNewer = $old; dir = $ambi; sources = @($sources); saved = $saved; scene = $scene; outputs = @($outputs); guide = "$stamp"; encoder = (Test-Path -LiteralPath $encoder); job = (Job-Status) }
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
    # fichiers de travail (plusieurs Go) que le travail arrêté net n'a pas pu effacer lui-même
    Remove-Item -LiteralPath (Join-Path $ambi 'reechantillon'), (Join-Path $ambi 'scene-enc.json') -Recurse -Force -ErrorAction SilentlyContinue
    Get-ChildItem -LiteralPath $env:TEMP -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -match ('^animadome_ambi_' + [regex]::Escape($Mix) + '_[0-9a-f]{32}$') } | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    if ($j.type -eq 'export') { $to = [string](Read-Text (Join-Path $ambi 'job-args.json') | ConvertFrom-Json).to; if ($to) { Remove-Item -LiteralPath ($to + '.part') -Force -ErrorAction SilentlyContinue } }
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

if ($Do -eq 'auto') {   # fin d'analyse : le mix entier et les sons déjà ajoutés ; les anciens stems et le réglage d'un ancien audio ne comptent plus
  $u = Get-Saved; if (-not $u) { $u = [pscustomobject]@{ order = 2; mode = 'around'; spread = 1.5; height = 60; front = 0; format = 'wv'; tracks = @() } }
  $rel = To-Rel (To-Full (Mix-Audio)); $known = @{}; foreach ($s in @(Get-Sources $null)) { $known[[string]$s.path] = $true }
  $keep = @(@($u.tracks) | Where-Object { $_ -and $_.path -and $_.on -and (-not $u.base -or $_.add) -and -not $known[[string]$_.path] -and $_.path -notmatch '^(tracks|ambisonie/(pistes|stems))/' -and (Test-Path -LiteralPath (To-Full $_.path)) })
  foreach ($k in $keep) { $k | Add-Member -Force add $true }
  $t = @([pscustomobject]@{ path = $rel; on = $true; mode = 'stereo'; az = 0; el = 90; width = 60; gain = 1 }) + $keep
  $u | Add-Member -Force base 'mix'; $u | Add-Member -Force tracks $t; foreach ($k in 'saveOnly', 'removed', 'gain', 'outAudio', 'outGuide', 'outStems') { $u.PSObject.Properties.Remove($k) }   # réglages d'avant la 3.0
  New-Item -ItemType Directory -Force $ambi | Out-Null; Write-Text (Join-Path $ambi 'reglages.json') (ConvertTo-Json $u -Depth 8)
  $r = Start-Encode $u; if ($r -ne 'OK') { [Console]::Out.Write($r) }; exit 0
}

if ($Do -eq 'compare') { $c = Compare-Pistes; if ($c) { Out-Json $c } else { [Console]::Out.Write('null') }; exit 0 }
if ($Do -eq 'prep') {
  $u = Read-Body | ConvertFrom-Json; $p = @(@($u.paths) | Where-Object { $_ -and ((Test-Path -LiteralPath (To-Full $_)) -or (Musique-AFaire (To-Full $_))) } | ForEach-Object { To-Full $_ })
  if (-not $p.Count) { [Console]::Out.Write('KO aucun fichier'); exit 0 }
  New-Item -ItemType Directory -Force $ambi | Out-Null; Start-Job2 'prep' @{ files = @($p) }; exit 0
}

if ($Do -eq 'export') {
  $wv = Get-ChildItem -LiteralPath $ambi -File -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '^[^.]+\.(wv|wav)$' } | Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1
  if (-not $wv) { [Console]::Out.Write('KO aucune ambisonie à exporter'); exit 0 }
  $fmt = $wv.Extension.TrimStart('.')
  $scr = "Add-Type -AssemblyName System.Windows.Forms; [Console]::OutputEncoding = New-Object Text.UTF8Encoding `$false; `$f = New-Object System.Windows.Forms.Form; `$f.TopMost = `$true; `$f.ShowInTaskbar = `$false; `$f.Opacity = 0; `$f.StartPosition = 'CenterScreen'; `$f.Show(); `$f.Activate(); `$d = New-Object System.Windows.Forms.SaveFileDialog; `$d.Title = 'Exporter l''ambisonie'; `$d.Filter = 'Ambisonie (*.$fmt)|*.$fmt'; `$d.FileName = '$($wv.Name)'; if (`$d.ShowDialog(`$f) -eq 'OK') { [Console]::Out.Write(`$d.FileName) }"
  $dest = ([string](& powershell.exe -NoProfile -STA -ExecutionPolicy Bypass -EncodedCommand ([Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($scr))))).Trim()
  if (-not $dest) { [Console]::Out.Write('ANNULE'); exit 0 }
  if ([IO.Path]::GetFullPath($dest) -eq $wv.FullName) { [Console]::Out.Write('KO choisis un autre endroit que le fichier d''origine'); exit 0 }
  Start-Job2 'export' @{ from = $wv.FullName; to = $dest }; exit 0
}

if ($Do -eq 'run') {
  $ErrorActionPreference = 'Continue'
  function Log($t) { Add-Content -LiteralPath $logFile -Value $t -Encoding UTF8 }
  function Log-Line($t) { if ($t.Trim() -and $t -ne 'System.Management.Automation.RemoteException') { Log $t } }   # lignes vides de la sortie d'erreur : ignorées
  function Split-Stems($source) {   # 4 stems Demucs, rangés dans ambisonie/stems/<piste>/ ; renvoie ce dossier
      Log 'ETAPE vérification des outils d''analyse'
      $chk = & (Join-Path $PSScriptRoot 'check-analysis.ps1') | ConvertFrom-Json
      if (-not $chk.ok) { throw ('outils d''analyse manquants : ' + ($chk.missing -join ', ')) }
      $work = Join-Path $env:TEMP ('animadome_ambi_' + $Mix + '_' + [guid]::NewGuid().ToString('N'))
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
  function Make-Listen($file) {
    $rel = Listen-Rel $file; if (Fresh $rel $file) { return }
    $dst = To-Full $rel; New-Item -ItemType Directory -Force (Split-Path -Parent $dst) | Out-Null
    & $ff -hide_banner -nostdin -loglevel error -y -i $file -vn -c:a libmp3lame -b:a 128k ($dst + '.part.mp3') 2>&1 | ForEach-Object { Log-Line "$_" }
    if ($LASTEXITCODE -eq 0) { Move-Item -LiteralPath ($dst + '.part.mp3') -Destination $dst -Force } else { Remove-Item -LiteralPath ($dst + '.part.mp3') -Force -ErrorAction SilentlyContinue }
  }
  function Faire-Musique($files) {   # « musique » demandée et absente : écrite maintenant
    if (-not @($files | Where-Object { $_ -and (Musique-AFaire $_) }).Count) { return }
    Log 'ETAPE musique sans les sons reconnus'; $sp = Join-Path (Split-Path -Parent $root) 'audio-analysis\venv-reco\Scripts\python.exe'
    if (-not (Test-Path -LiteralPath $sp)) { throw 'les outils de reconnaissance des sons ne sont plus installés' }
    & $sp -X utf8 (Join-Path $PSScriptRoot 'extraire-sons.py') $mixDir --musique 2>&1 | ForEach-Object { Log-Line "$_" }
    if (-not (Test-Path -LiteralPath $sonsMus)) { throw 'la musique sans les sons reconnus n''a pas pu être écrite' }
  }
  $code = 1
  try {
    $job = Read-Text (Join-Path $ambi 'job-args.json') | ConvertFrom-Json
    $ff = $Ffmpeg; if (-not $ff) { $ff = 'ffmpeg' } else { $env:PATH = (Split-Path -Parent $ff) + ';' + $env:PATH }   # Demucs l'appelle par son nom
    if ($job.type -eq 'export') { Log 'ETAPE copie du fichier'; $pt = [string]$job.to + '.part'; try { Copy-Item -LiteralPath $job.from -Destination $pt -Force -ErrorAction Stop; Move-Item -LiteralPath $pt -Destination $job.to -Force -ErrorAction Stop } catch { Remove-Item -LiteralPath $pt -Force -ErrorAction SilentlyContinue; throw }; Log 'ETAPE terminé'; $code = 0; return }
    if ($job.type -eq 'prep') {   # son pas encore dans le fichier : de quoi l'entendre, le voir et le placer
      Faire-Musique @($job.files); $k = 0; $n = @($job.files).Count
      foreach ($file in @($job.files)) {
        Log ('ETAPE ' + (Split-Path $file -Leaf)); Log ('PROGRESS ' + ($k / $n).ToString([Globalization.CultureInfo]::InvariantCulture)); $k++
        Make-Listen $file
        $g = To-Full ('ambisonie/ecoute/' + (Listen-Name $file) + '.guide.js')
        if (-not (Fresh (To-Rel $g) $file)) { $ps = Join-Path $ambi 'scene-prep.json'; Write-Text $ps (ConvertTo-Json @{ order = 1; tracks = @(@{ file = $file; gain = 1 }) } -Depth 5); New-Item -ItemType Directory -Force (Split-Path -Parent $g) | Out-Null; & $encoder --scene $ps --no-audio --guide $g 2>&1 | ForEach-Object { Log-Line "$_" }; if ($LASTEXITCODE -ne 0) { throw 'guide impossible' }; Remove-Item -LiteralPath $ps -Force -ErrorAction SilentlyContinue }
      }
      Log 'PROGRESS 1'; Log 'ETAPE terminé'; $code = 0; return
    }
    $job | Add-Member -Force combine $true; $job | Add-Member -Force guide $true
    $sources = @($job.separate | Where-Object { $_ })
    Faire-Musique @(@((Read-Text (Join-Path $ambi 'scene-job.json') | ConvertFrom-Json).tracks) | ForEach-Object { $_.file })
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
      $rg = Get-Saved; if ($rg) {   # la base devient ce jeu de stems
        $rg.base = 'stems:' + (Split-Path -Leaf $dir); foreach ($t in @($rg.tracks)) { if ($t.path -eq (To-Rel $sources[0])) { $t.on = $false } }
        $rg.tracks = @(@($rg.tracks) + @(Get-ChildItem -LiteralPath $dir -File -Filter *.flac | ForEach-Object { [pscustomobject]@{ path = (To-Rel $_.FullName); on = $true; mode = 'stereo'; az = 0; el = 90; width = 60; gain = 1 } }) | Where-Object { $_ })
        Write-Text (Join-Path $ambi 'reglages.json') (ConvertTo-Json $rg -Depth 8) }
    }
    if (-not $job.combine -and -not $job.guide) { Log 'ETAPE terminé'; $code = 0 }
    else {
      $guideTmp = Join-Path $ambi 'ambi-guide.part.js'
      $part = Join-Path $ambi ($job.name + '.part.' + $job.format)
      $a = @('--scene', (Join-Path $ambi 'scene-job.json'), '--progress', '--format', $job.format, '--ffmpeg', $ff)
      if ($job.guide) { $a += @('--guide', $guideTmp) }
      if ($job.combine) { $a += @('--out', $part); Log 'ETAPE encodage' } else { $a += '--no-audio'; Log 'ETAPE calcul du guide' }
      # MP3 : décodé par ffmpeg (l'encodeur garderait le petit silence de tête du format : 25 à 50 ms de retard sur la lecture) ; son ajouté qui commence plus tard : décalé d'autant.
      # l'encodeur exige une seule fréquence : les fichiers différents sont convertis dans un dossier temporaire (la scène gardée désigne toujours les originaux)
      $encScene = Join-Path $ambi 'scene-job.json'
      $sc = Read-Text $encScene | ConvertFrom-Json
      $rates = @(foreach ($t in @($sc.tracks)) { $i = & $ff -hide_banner -i $t.file 2>&1 | Out-String; if ($i -match 'Audio:.*?(\d{4,6}) Hz') { [int]$Matches[1] } else { 0 } })
      $target = 48000; $seen = @($rates | Where-Object { $_ } | Select-Object -Unique); if ($seen.Count -eq 1) { $target = $seen[0] }
      $resampled = Join-Path $ambi 'reechantillon'
      $conv = @(foreach ($t in @($sc.tracks)) { $r = $rates[@($sc.tracks).IndexOf($t)]; [bool](($r -and $r -ne $target) -or ([string]$t.file) -match '\.mp3$' -or $t.start) })
      if ($conv -contains $true) {
        Remove-Item -LiteralPath $resampled -Recurse -Force -ErrorAction SilentlyContinue
        $k = 0
        foreach ($t in @($sc.tracks)) {
          if ($conv[$k]) {
            $d = Join-Path $resampled "$k"; New-Item -ItemType Directory -Force $d | Out-Null
            $out = Join-Path $d ([IO.Path]::GetFileNameWithoutExtension($t.file) + '.wav')
            $af = @(); if ($t.start) { $af = @('-af', ('adelay=' + [int](1000 * [double]$t.start) + ':all=1')) }
            Log ('ETAPE préparation de ' + (Split-Path ([string]$t.file) -Leaf))
            & $ff -hide_banner -nostdin -loglevel error -y -i $t.file -vn @af -ar $target -c:a pcm_s24le -rf64 auto $out 2>&1 | ForEach-Object { Log "$_" }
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
          $final = Join-Path $ambi ($job.name + '.' + $job.format)
          Move-Item -LiteralPath $part -Destination $final -Force -ErrorAction Stop
        }
        if ($job.guide) {
          Move-Item -LiteralPath $guideTmp -Destination (Join-Path $ambi 'ambi-guide.js') -Force
          Move-Item -LiteralPath (Join-Path $ambi 'scene-job.json') -Destination (Join-Path $ambi 'scene.json') -Force
          $sc = Read-Text (Join-Path $ambi 'scene.json') | ConvertFrom-Json
          $ts = @($sc.tracks); $k = 0
          foreach ($t in @($ts | Where-Object { -not $_.part })) { $k++; Log ("ETAPE copie d'écoute $k"); Make-Listen $t.file }
          # copies d'écoute et anciens fichiers ambisoniques de l'outil qui ne correspondent plus : effacés (l'outil les refait)
          $use = @($ts | ForEach-Object { Listen-Name $_.file }) + @(@(Get-Sources (Get-Saved)) | Where-Object { $_.group -ne 'stems' } | ForEach-Object { Listen-Name (To-Full $_.path) })
          Get-ChildItem -LiteralPath (Join-Path $ambi 'ecoute') -File -ErrorAction SilentlyContinue | Where-Object { $use -notcontains ($_.Name -replace '\.(guide\.js|mp3)$', '') } | Remove-Item -Force -ErrorAction SilentlyContinue
          Get-ChildItem -LiteralPath $ambi -File -ErrorAction SilentlyContinue | Where-Object { $_.Name -match ('^' + [regex]::Escape($Mix) + '-ambix-o\d\.(wv|wav)$') -and $_.FullName -ne $final } | Remove-Item -Force -ErrorAction SilentlyContinue
          if ([string](Get-Saved).base -ne 'stems:sons') { Remove-Item -LiteralPath $sonsMus -Force -ErrorAction SilentlyContinue }   # refaite si on replace un son
        } else { Remove-Item -LiteralPath (Join-Path $ambi 'scene-job.json') -Force -ErrorAction SilentlyContinue }
        Log 'ETAPE terminé'
      } else { Remove-Item -LiteralPath $part, $guideTmp -Force -ErrorAction SilentlyContinue }
    }
  } catch { Log ('ERREUR : ' + $_.Exception.Message) } finally {
  Remove-Item -LiteralPath (Join-Path $ambi 'reechantillon'), (Join-Path $ambi 'scene-enc.json') -Recurse -Force -ErrorAction SilentlyContinue
  Write-Text $doneFile "$code" }
  exit $code
}

[Console]::Out.Write('KO action inconnue')
