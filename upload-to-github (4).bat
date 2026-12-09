@echo off
setlocal EnableDelayedExpansion
chcp 65001 >nul
cd /d "%~dp0"
title Kitabi - Upload to GitHub

set "REPO_NAME=kitabi"
set "MY_EMAIL=martinmichael.2000006@gmail.com"

echo ============================================
echo   Kitabi: upload this folder to GitHub
echo   (public repo, uploaded in parts)
echo ============================================
echo.

where git >nul 2>nul
if errorlevel 1 (
  echo [X] Git is not installed. Install it from https://git-scm.com/download/win then run this file again.
  goto :end
)
where gh >nul 2>nul
if errorlevel 1 (
  echo [X] GitHub CLI is not installed. Install it from https://cli.github.com then run this file again.
  goto :end
)

gh auth status >nul 2>nul
if errorlevel 1 (
  echo You are not logged in to GitHub. Login will start now.
  echo Choose: GitHub.com ^> HTTPS ^> Login with a web browser.
  echo.
  gh auth login -s workflow
) else (
  gh auth refresh -s workflow >nul 2>nul
)
gh auth status >nul 2>nul
if errorlevel 1 (
  echo [X] Login did not complete.
  goto :end
)
gh auth setup-git >nul 2>nul

for /f "delims=" %%i in ('gh api user -q .login') do set "GH_USER=%%i"
echo Logged in as: %GH_USER%
echo.

set "FORCE="
if not exist ".git\kitabi-started" (
  if exist ".git" rmdir /s /q ".git"
  git init -b main
  echo started> ".git\kitabi-started"
  set "FORCE=--force"
)
git symbolic-ref HEAD refs/heads/main
echo upload-to-github.bat>> ".git\info\exclude"

git config --get user.email >nul 2>nul
if errorlevel 1 git config user.email "%MY_EMAIL%"
git config --get user.name >nul 2>nul
if errorlevel 1 git config user.name "%GH_USER%"
git config http.postBuffer 524288000
git config core.safecrlf false

set "REPO_URL=https://github.com/%GH_USER%/%REPO_NAME%"

gh repo view "%GH_USER%/%REPO_NAME%" >nul 2>nul
if errorlevel 1 (
  echo Creating PUBLIC repository %GH_USER%/%REPO_NAME% ...
  gh repo create "%REPO_NAME%" --public
  if errorlevel 1 (
    echo [X] Could not create the repository.
    goto :end
  )
) else (
  echo Repository already exists, making sure it is PUBLIC ...
  gh repo edit "%GH_USER%/%REPO_NAME%" --visibility public --accept-visibility-change-consequences
)
git remote get-url origin >nul 2>nul
if errorlevel 1 (
  git remote add origin "%REPO_URL%.git"
) else (
  git remote set-url origin "%REPO_URL%.git"
)

echo.
echo Uploading in parts. Each part is committed and pushed on its own.
echo.

set "N=0"
call :part "root files and docs"  .gitignore .gitattributes README.md CONTRIBUTING.md CONTRACT.md CHANGES.md DEPLOY.md .github
call :part "server"               server
call :part "database (supabase)"  supabase
call :part "frontend"             frontend
call :part "documentation"        docs
call :part "libraries"            lib
call :part "covers"               covers
call :part "books (PDF)"          books
call :part "everything else"      .
if defined FAILED (
  echo.
  echo [X] Part "%FAILED%" failed. Run this file again, it continues from where it stopped.
  goto :end
)

echo.
echo ============================================
echo   Done. Your public repository link:
echo   %REPO_URL%
echo ============================================
start "" "%REPO_URL%"
start "" "mailto:%MY_EMAIL%?subject=Kitabi%%20repo%%20link&body=%REPO_URL%"
echo.
echo The repository page and a ready email with the link were opened.
goto :end

:part
set /a N+=1
if defined FAILED goto :eof
set "LABEL=%~1"
shift
echo [Part %N%] %LABEL%
:addloop
if "%~1"=="" goto :adddone
if exist "%~1" git add -- "%~1"
shift
goto :addloop
:adddone
git diff --cached --quiet
if errorlevel 1 (
  git commit -q -m "chore: part %N% - %LABEL%"
  if errorlevel 1 (
    set "FAILED=%LABEL% (commit)"
    goto :eof
  )
) else (
  echo     nothing new, skipped
  goto :eof
)
set "TRY=0"
:pushloop
set /a TRY+=1
git push -u origin main %FORCE%
if errorlevel 1 (
  if %TRY% LSS 3 (
    echo     push failed, retrying %TRY% of 3 ...
    timeout /t 5 >nul
    goto :pushloop
  )
  set "FAILED=%LABEL%"
  goto :eof
)
echo     pushed
set "FORCE="
goto :eof

:end
echo.
pause
