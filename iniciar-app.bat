@echo off
cd /d "%~dp0"
echo Iniciando servidor local em http://localhost:8765/ ...
start "" "http://localhost:8765/"
powershell -ExecutionPolicy Bypass -File "%~dp0scripts\serve.ps1" -Port 8765
