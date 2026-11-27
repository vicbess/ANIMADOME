# Compile l'outil en ligne de commande « ambisonic.exe » sans CMake ni JUCE.
# Il faut un compilateur C++17 dans le PATH (LLVM-MinGW : clang++ ou g++).
# Usage : powershell -ExecutionPolicy Bypass -File build-cli.ps1
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$cxx = $null
foreach ($c in @('clang++', 'g++')) {
    if (Get-Command $c -ErrorAction SilentlyContinue) { $cxx = $c; break }
}
if ($null -eq $cxx) { throw 'Aucun compilateur C++ (clang++ ou g++) dans le PATH.' }
New-Item -ItemType Directory -Force bin | Out-Null
$src = @('src/main.cpp', 'src/audio.cpp', 'src/scene.cpp', 'src/encoder.cpp', 'src/spherical_harmonics.cpp')
& $cxx -std=c++17 -O2 -Wall -Wextra -Isrc -Ithird_party @src -static -o bin/ambisonic.exe
if ($LASTEXITCODE -ne 0) { throw "Compilation echouee ($LASTEXITCODE)" }
Write-Host "OK : bin/ambisonic.exe"
