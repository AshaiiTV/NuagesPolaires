@echo off
setlocal
cd /d "%~dp0"
node scripts/preview-local.js
if errorlevel 1 pause
