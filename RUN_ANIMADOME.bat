@echo off
rem ANIMADOME : (re)lance le serveur local puis ouvre la page dans Chrome.
rem Le serveur s arrete tout seul quand la derniere page Animadome est fermee. Relancer ce raccourci = redemarrage propre.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0dome-preview\launch.ps1" -Port 8765
