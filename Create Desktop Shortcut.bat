@echo off
setlocal
cd /d "%~dp0"

set "APP_DIR=%~dp0"
if "%APP_DIR:~-1%"=="\" set "APP_DIR=%APP_DIR:~0,-1%"

powershell -NoProfile -ExecutionPolicy Bypass -Command "$dir = $env:APP_DIR; $ws = New-Object -ComObject WScript.Shell; $desktop = [Environment]::GetFolderPath('Desktop'); $s = $ws.CreateShortcut((Join-Path $desktop 'Kabeer Production Board.lnk')); $s.TargetPath = (Join-Path $dir 'Start Kabeer Board.bat'); $s.WorkingDirectory = $dir; $s.IconLocation = (Join-Path $dir 'public\app-icon.ico') + ',0'; $s.Description = 'Kabeer Packaging SPC - Production Control Board'; $s.Save(); Write-Host 'Desktop shortcut created successfully!'"

echo.
echo You can now launch the software directly from your Desktop:
echo   Kabeer Production Board
echo.
pause
