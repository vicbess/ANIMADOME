# Purge des fichiers inutilisés d'un mix : appelé par serve.ps1 (route /api/purge?do=list|go&mix=...).
#   list : JSON { busy, items:[{ path, kind, mb, why }] } ; ne supprime rien.
#   go   : tableau JSON de chemins relatifs sur l'entrée standard ; seuls ceux qui sont encore candidats sont envoyés à la corbeille Windows.
# Périmètre : le dossier du mix, rien d'autre. Jamais touchés : audio du mix, mix-complet.flac, pistes de l'auteur (tracks/), analyses, descriptif, fxmap, layers, CONTEXT.md, publish/, variants/, exports/, clean/ (sauf les copies de contexte au-delà des 5 dernières).
param([Parameter(Mandatory)][string]$Do, [Parameter(Mandatory)][string]$Mix)
$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding $false
[Console]::OutputEncoding = $utf8
if ($Mix -notmatch '^[A-Za-z0-9_\-]+$') { [Console]::Out.Write('KO mix invalide'); exit 0 }
$root = Split-Path -Parent $PSScriptRoot
$mixDir = [IO.Path]::GetFullPath((Join-Path $root ('mixes\' + $Mix)))
if (-not (Test-Path -LiteralPath $mixDir)) { [Console]::Out.Write('KO mix introuvable'); exit 0 }
$pre = $mixDir.TrimEnd('\') + '\'

function Size-Of($p) { if (Test-Path -LiteralPath $p -PathType Container) { $s = (Get-ChildItem -LiteralPath $p -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum } else { $s = (Get-Item -LiteralPath $p -Force).Length }; if (-not $s) { $s = 0 }; return $s }
function Recent($p, $min) { return (Test-Path -LiteralPath $p) -and (((Get-Date) - (Get-Item -LiteralPath $p).LastWriteTime).TotalMinutes -lt $min) }
$busy = (Recent (Join-Path $mixDir 'analysis.log') 3) -or (Recent (Join-Path $mixDir 'ambisonie\job.log') 3)

function Get-Candidates {
  $c = @()
  # RÈGLE de l'auteur (22 déc. 2026) : ses pistes (tracks/) et mix-complet.flac ne sont JAMAIS proposés ; seulement les anciens lots mis de côté dans pistes-remplacees/ quand il en a donné de nouveaux
  $reg0 = ''; $rf0 = Join-Path $mixDir 'ambisonie\reglages.json'; if (Test-Path -LiteralPath $rf0) { $reg0 = [IO.File]::ReadAllText($rf0, $utf8) }
  $od = Join-Path $mixDir 'pistes-remplacees'
  if (-not $busy -and (Test-Path -LiteralPath $od)) { foreach ($d in Get-ChildItem -LiteralPath $od -Directory -Force) { $c += [pscustomobject]@{ p = $d.FullName; kind = 'anciennes pistes'; why = 'remplacées par un envoi plus récent' } } }
  # jeux de stems d'ambisonie anciens : on garde le plus récent et ceux que les réglages citent encore
  $sd = Join-Path $mixDir 'ambisonie\stems'
  if (-not $busy -and (Test-Path -LiteralPath $sd)) {
    $reg = ''; $rf = Join-Path $mixDir 'ambisonie\reglages.json'; if (Test-Path -LiteralPath $rf) { $reg = [IO.File]::ReadAllText($rf, $utf8) }
    $sets = @{}
    foreach ($d in Get-ChildItem -LiteralPath $sd -Directory -Force) { if ($d.Name -eq 'sons') { if ($reg -notmatch '"base"\s*:\s*"stems:sons"') { $c += [pscustomobject]@{ p = $d.FullName; kind = 'sons reconnus'; why = 'l''ambisonie part du mix entier et ne s''en sert pas ; sans eux, plus aucun son reconnu ne peut être placé avant une nouvelle analyse' } }; continue }   # jamais compté comme un jeu de stems
      $r = $d.Name -replace '-(vents|reverb)$', ''; if (-not $sets.ContainsKey($r)) { $sets[$r] = @() }; $sets[$r] += $d }
    if ($sets.Count) {
      $newest = $sets.Keys | Sort-Object { ($sets[$_] | Measure-Object LastWriteTime -Maximum).Maximum } -Descending | Select-Object -First 1
      foreach ($r in $sets.Keys) {
        if ($reg -match ('"base"\s*:\s*"stems:' + [regex]::Escape($r))) { continue }   # jeu utilisé par l'ambisonie
        if ($r -eq $newest) {   # le plus récent : inutile aussi une fois ses courbes et ses directions enregistrées
          $pf = Join-Path $mixDir 'positions.js'; $pt = ''; if (Test-Path -LiteralPath $pf) { $pt = [IO.File]::ReadAllText($pf, $utf8) }
          foreach ($d in $sets[$r]) { $need = '"bass"'; if ($d.Name -match '-vents$') { $need = '"wind"' } elseif ($d.Name -match '-reverb$') { $need = '"reverb"' }; if ($pt.Contains($need)) { $c += [pscustomobject]@{ p = $d.FullName; kind = 'stems'; why = 'leurs courbes et leurs directions sont enregistrées ; utiles seulement pour déplacer un instrument dans l''ambisonie' } } }
          continue
        }
        foreach ($d in $sets[$r]) { $c += [pscustomobject]@{ p = $d.FullName; kind = 'stems d''ambisonie'; why = 'ancien jeu de stems (« ' + $newest + ' » est plus récent)' } }
      }
    }
  }
  # essais de séparation, anciennes copies de CONTEXT.md (les 5 dernières restent), journaux d'erreur
  $ad = Join-Path $mixDir 'ambisonie'
  if (-not $busy -and (Test-Path -LiteralPath $ad)) { foreach ($d in Get-ChildItem -LiteralPath $ad -Directory -Force -Filter 'essai-*') { if ($reg0.Contains($d.Name)) { continue }; $c += [pscustomobject]@{ p = $d.FullName; kind = 'essai de stems'; why = 'essai de séparation, cité par aucun réglage' } } }
  $bd = Join-Path $mixDir 'clean\backups'
  if (Test-Path -LiteralPath $bd) { foreach ($d in Get-ChildItem -LiteralPath $bd -Directory -Force -Filter 'context-*' | Sort-Object CreationTime -Descending | Select-Object -Skip 5) { $c += [pscustomobject]@{ p = $d.FullName; kind = 'ancienne copie du contexte'; why = 'les 5 plus récentes sont gardées' } } }
  if (-not $busy) { foreach ($f in Get-ChildItem -LiteralPath $mixDir -File -Force -Filter '*.err') { $c += [pscustomobject]@{ p = $f.FullName; kind = 'journal d''erreurs'; why = 'journal d''une analyse terminée' } } }
  # sauvegardes et fichiers temporaires
  foreach ($dir in @($mixDir, (Join-Path $mixDir 'ambisonie'))) {
    if (Test-Path -LiteralPath $dir) { foreach ($f in Get-ChildItem -LiteralPath $dir -File -Force | Where-Object { $_.Name -match '\.(bak|tmp)(\.[a-z]+)?$' }) { $c += [pscustomobject]@{ p = $f.FullName; kind = 'sauvegarde / temporaire'; why = 'fichier .bak ou .tmp' } } }
  }
  return $c
}

$cand = Get-Candidates
if ($Do -eq 'list') {
  $items = @($cand | ForEach-Object { [pscustomobject]@{ path = $_.p.Substring($pre.Length).Replace('\', '/'); kind = $_.kind; why = $_.why; mb = [math]::Round((Size-Of $_.p) / 1MB, 1) } })
  [Console]::Out.Write((ConvertTo-Json ([pscustomobject]@{ busy = $busy; items = $items }) -Depth 5 -Compress)); exit 0
}
if ($Do -eq 'go') {
  if ($busy) { [Console]::Out.Write('KO une analyse ou une conversion est en cours'); exit 0 }
  $r = New-Object System.IO.StreamReader([Console]::OpenStandardInput(), $utf8); $js = $r.ReadToEnd().TrimStart([char]0xFEFF) | ConvertFrom-Json; $req = @($js)   # en deux temps : PowerShell 5.1 rend le tableau JSON comme un seul objet, et @(… | ConvertFrom-Json) ne contiendrait qu'un élément
  Add-Type -AssemblyName Microsoft.VisualBasic; $n = 0; $mb = 0.0
  foreach ($rel in $req) {
    $full = [IO.Path]::GetFullPath((Join-Path $mixDir ([string]$rel).Replace('/', '\')))
    $ok = $cand | Where-Object { $_.p -eq $full }
    if (-not $ok -or -not $full.StartsWith($pre)) { continue }   # jamais un chemin qui n'est pas candidat ou qui sort du mix
    $mb += (Size-Of $full) / 1MB
    try {
      if (Test-Path -LiteralPath $full -PathType Container) { [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($full, 'OnlyErrorDialogs', 'SendToRecycleBin') }
      else { [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($full, 'OnlyErrorDialogs', 'SendToRecycleBin') }
      $n++
    } catch { [Console]::Out.Write('KO ' + $_.Exception.Message); exit 0 }
  }
  [Console]::Out.Write('OK ' + $n + ' ' + [math]::Round($mb, 1)); exit 0
}
[Console]::Out.Write('KO action inconnue')
