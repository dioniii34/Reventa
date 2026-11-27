@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Para iniciar NEXO Gear, instala Node.js 22.13 o posterior.
  pause
  exit /b 1
)
node server.mjs --open
if errorlevel 1 pause
