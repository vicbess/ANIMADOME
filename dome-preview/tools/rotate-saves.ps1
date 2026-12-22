# Ne garde que les Keep dernières sauvegardes d'un mix (celles proposées par COMPARER : variants/<nom> et clean/backups/<id> contenant des animations).
# Parmi ces Keep, les 2 plus récentes sauvegardes nommées (tout ce que l'outil n'a pas créé seul) ont leur place réservée : les automatiques ne les chassent pas.
# Les plus anciennes partent à la corbeille Windows. Appelé par serve.ps1 à l'ouverture de la liste.  -List : montre sans rien supprimer.
param([Parameter(Mandatory = $true)][ValidatePattern('^[A-Za-z0-9_-]{1,40}$')][string]$Mix, [int]$Keep = 5, [switch]$List)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName Microsoft.VisualBasic
$md = Join-Path (Join-Path (Split-Path $PSScriptRoot -Parent) 'mixes') $Mix
$saves = @()
foreach ($sub in 'variants', 'clean\backups') {
  $base = Join-Path $md $sub
  if (-not (Test-Path -LiteralPath $base)) { continue }
  foreach ($d in Get-ChildItem -LiteralPath $base -Directory) {
    if ($sub -eq 'variants' -and ($d.Name -eq 'publiee' -or $d.Name -like 'git-*' -or $d.Name -like 'sauv-*')) { continue }   # copies de travail, pas des sauvegardes
    if ((Test-Path -LiteralPath (Join-Path $d.FullName 'fxmap.js')) -or (Test-Path -LiteralPath (Join-Path $d.FullName 'layers.js'))) { $saves += $d }
  }
}
$auto = '^(auto|pull|create|clean|edit|prompt|style|phase|descr|curves|context|controle)[-0-9]'
$saves = @($saves | Sort-Object CreationTime -Descending)
$named = @($saves | Where-Object { $_.Name -notmatch $auto } | Select-Object -First ([math]::Min(2, $Keep)))
$serie = @(); $prev = $null   # série automatique (même genre, moins de 10 min d'écart) : seule la première compte, c'est l'état d'avant la série
foreach ($d in @($saves | Where-Object { $_.Name -match $auto } | Sort-Object CreationTime)) { $g = $d.Name -replace '[0-9].*$', ''; if ($prev -and $prev.g -eq $g -and ($d.CreationTime - $prev.t).TotalMinutes -lt 10) { $serie += $d }; $prev = @{ g = $g; t = $d.CreationTime } }
$rest = @($saves | Where-Object { ($named -notcontains $_) -and ($serie -notcontains $_) } | Select-Object -First ([math]::Max(0, $Keep - $named.Count)))
$old = @($saves | Where-Object { ($named -notcontains $_) -and ($rest -notcontains $_) -and ((Get-Date) - $_.CreationTime).TotalMinutes -gt 30 })   # une sauvegarde de moins de 30 min peut encore servir à « Annuler »
if ($List) { $saves | Where-Object { $old -notcontains $_ } | ForEach-Object { $q = ''; if ($named -contains $_) { $q = '  (nommée)' }; "garde {0:yyyy-MM-dd HH:mm}  {1}{2}" -f $_.CreationTime, $_.FullName.Substring($md.Length + 1), $q }; "$($saves.Count) sauvegardes, $($old.Count) à retirer"; return }
foreach ($d in $old) {
  [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($d.FullName, 'OnlyErrorDialogs', 'SendToRecycleBin')
  $copy = Join-Path (Join-Path $md 'variants') ('sauv-' + $d.Name)   # copie de travail de COMPARER
  if (Test-Path -LiteralPath $copy) { Remove-Item -LiteralPath $copy -Recurse -Force }
}
"$($old.Count) sauvegarde(s) mise(s) à la corbeille"
