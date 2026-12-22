@echo off
cd /d "%~dp0"
title Khazendar Newsroom
rem Installs or updates the app. Day to day, open the Khazendar Newsroom shortcut: no console.
if /i "%~1"=="--browser" goto browser
powershell.exe -NoProfile -File "%~dp0scripts\newsroom\install.ps1" -Open
if not errorlevel 1 exit /b 0
echo Could not open the Windows app. Opening the browser version instead.
:browser
set KHAZENDAR_OPEN_BROWSER=1
node scripts\control-room.mjs
pause
