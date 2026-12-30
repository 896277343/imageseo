@echo off
chcp 65001 >nul
cd /d "%~dp0"
title SF6 OEM/ODM Image Organizer

:: Auto-close any old process still listening on port 3456
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":3456 " ^| findstr "LISTENING"') do (
    taskkill /F /PID %%a >nul 2>&1
)

set "NODE_EXE=node"
where node >nul 2>&1
if errorlevel 1 (
    if exist "C:\Program Files\nodejs\node.exe" (
        set "NODE_EXE=C:\Program Files\nodejs\node.exe"
    ) else if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" (
        set "NODE_EXE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
    ) else (
        echo [INFO] Node.js not found, opening index.html directly...
        start "" "%~dp0index.html"
        exit /b 0
    )
)

echo Working Dir: %CD%
echo Starting local server on http://127.0.0.1:3456 ...
"%NODE_EXE%" "%~dp0server.js"
pause
