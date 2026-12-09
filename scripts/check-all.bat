@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Kitabi - Full check (no push)
where node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js first from https://nodejs.org then double-click this file again.
  pause
  exit /b 1
)
node publish.mjs --db --no-push %*
echo.
pause
