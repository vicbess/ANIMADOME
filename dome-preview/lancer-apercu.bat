@echo off
rem Ancien lanceur : fait la meme chose que RUN_ANIMADOME.bat.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0launch.ps1" -Port 8765
