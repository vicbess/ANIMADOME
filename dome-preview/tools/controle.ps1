# Planches d'images et mesures d'une phase, pour une IA extérieure (veilleur de prompts). Serveur Animadôme lancé.
#   powershell -ExecutionPolicy Bypass -File dome-preview\tools\controle.ps1 -Mix sylvasonic -Phase 14:30 -Nom avant
# « avant » d'abord, puis un autre nom (apres-1, apres-2…) après build.ps1 : signale aussi les autres phases modifiées par erreur.
param([Parameter(Mandatory=$true)][string]$Mix, [Parameter(Mandatory=$true)][string]$Phase, [string]$Nom = 'avant', [int]$Port = 8765)
[Console]::OutputEncoding = New-Object Text.UTF8Encoding($false)
$p = $Phase.Split(':'); $s = if ($p.Count -gt 1) { [int]$p[0] * 60 + [int]$p[1] } else { [int]$Phase }
$r = Invoke-WebRequest -UseBasicParsing -Method Post -Body '' -Headers @{ 'X-Animadome' = '1' } -TimeoutSec 180 -Uri "http://localhost:$Port/api/controle-lancer?mix=$Mix&phase=$s&nom=$Nom"
[Text.Encoding]::UTF8.GetString($r.RawContentStream.ToArray())
