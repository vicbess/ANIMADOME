# Crée le raccourci RUN_ANIMADOME.lnk (avec l'icône ANIMADÔME) à la racine du projet ; avec -Desktop, aussi sur le bureau.
# Un fichier .bat ne peut pas porter d'icône : c'est ce raccourci qui l'affiche. Il contient des chemins propres à ta machine : il n'est jamais versionné (.gitignore).
param([switch]$Desktop)
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$bat = Join-Path $root 'RUN_ANIMADOME.bat'
$ico = Join-Path $root 'dome-preview\assets\animadome-b.ico'
$sh = New-Object -ComObject WScript.Shell
$targets = @((Join-Path $root 'RUN_ANIMADOME.lnk'))
if ($Desktop) { $targets += (Join-Path ([Environment]::GetFolderPath('Desktop')) 'ANIMADOME.lnk') }
foreach ($t in $targets) {
  $s = $sh.CreateShortcut($t)
  $s.TargetPath = $bat; $s.WorkingDirectory = $root; $s.IconLocation = "$ico,0"; $s.WindowStyle = 7
  $s.Description = 'ANIMADOME : lance le serveur local et ouvre la page'
  $s.Save(); Write-Host ('OK ' + $t)
}
