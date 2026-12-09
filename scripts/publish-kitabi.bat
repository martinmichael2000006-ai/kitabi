@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Kitabi - Publish
where node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js first from https://nodejs.org then double-click this file again.
  pause
  exit /b 1
)
node publish.mjs %*
echo.
pause
