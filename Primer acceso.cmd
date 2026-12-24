@echo off
setlocal
cd /d "%~dp0"
python.exe scripts\acceso.py copy
if errorlevel 1 (
    pause
    exit /b 1
)
start "" "https://nube.zethalvarezh.com/#acceso"
