@echo off
setlocal EnableExtensions
title Kabeer Packaging SPC - Production Board Launcher

cd /d "%~dp0"
set "APP_URL=http://127.0.0.1:4173"
set "HEALTH_URL=http://127.0.0.1:4173/api/health"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo [ERROR] Node.js is not installed on this computer.
  echo Please install Node.js LTS from https://nodejs.org and run this launcher again.
  echo.
  pause
  exit /b 1
)

if not exist "%~dp0dist\index.html" (
  echo Building Kabeer Packaging SPC Production Board for first run...
  call npm run build
  if errorlevel 1 (
    echo.
    echo [ERROR] Build failed. Please check the error above.
    pause
    exit /b 1
  )
)

rem Start local persistence server only if it is not already running
powershell -NoProfile -Command "try { Invoke-WebRequest -UseBasicParsing -Uri '%HEALTH_URL%' -TimeoutSec 1 | Out-Null; exit 0 } catch { exit 1 }"
if errorlevel 1 (
  start "Kabeer Production Board Server" /min node server.mjs
  for /L %%i in (1,1,20) do (
    powershell -NoProfile -Command "try { Invoke-WebRequest -UseBasicParsing -Uri '%HEALTH_URL%' -TimeoutSec 1 | Out-Null; exit 0 } catch { exit 1 }"
    if not errorlevel 1 goto server_ready
    timeout /t 1 /nobreak >nul
  )
)

:server_ready
rem Open in standalone desktop app window using Edge or Chrome if available
set "BROWSER="
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" set "BROWSER=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not defined BROWSER if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" set "BROWSER=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if not defined BROWSER if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" set "BROWSER=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not defined BROWSER if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" set "BROWSER=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"

if defined BROWSER (
  start "" "%BROWSER%" --app="%APP_URL%" --window-size=1440,900
) else (
  start "" "%APP_URL%"
)

exit /b 0
