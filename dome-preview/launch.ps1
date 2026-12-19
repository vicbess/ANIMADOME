# Lance (ou relance) le serveur Animadôme puis ouvre la page dans Chrome.
# Un ancien serveur sur le même port est arrêté d'abord (aucun doublon). Le serveur s'arrête tout seul quand la dernière page est fermée.
param([int]$Port = 8765, [switch]$NoBrowser)
$root = $PSScriptRoot
try { Invoke-WebRequest -Uri "http://localhost:$Port/api/quit" -Method Post -Headers @{ 'X-Animadome' = '1' } -UseBasicParsing -TimeoutSec 3 | Out-Null } catch {}
Start-Sleep -Milliseconds 800
# serveurs restants sur ce port (anciennes versions sans /api/quit) : arrêtés par leur numéro de processus
Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | Where-Object { $_.CommandLine -match 'serve\.ps1' -and $_.CommandLine -match "-Port\s+$Port\b" } | ForEach-Object { try { Stop-Process -Id $_.ProcessId -Force -ErrorAction Stop } catch {} }
Start-Sleep -Milliseconds 500
Start-Process powershell -WindowStyle Hidden -WorkingDirectory $root -ArgumentList '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $root 'serve.ps1'), '-Port', $Port
$url = "http://localhost:$Port/show.html"; $ok = $false
for ($i = 0; $i -lt 40 -and -not $ok; $i++) { try { $r = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 2; $ok = ($r.StatusCode -eq 200) } catch { Start-Sleep -Milliseconds 500 } }
if (-not $ok) { Write-Host 'Le serveur ne répond pas.'; exit 1 }
if ($NoBrowser) { exit 0 }
$chrome = @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe", "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if ($chrome) { Start-Process $chrome -ArgumentList $url } else { Start-Process $url }
