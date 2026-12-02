@echo off
chcp 65001 >nul
setlocal
title Meridian Wyckoff - Plataforma de Trading y Wyckoff Studio

cd /d "%~dp0"
set "PATH=C:\Program Files\nodejs;%PATH%"
set "PORT=3001"
set "URL=http://localhost:3001"

:: Modo interno: esperar a que el servidor responda y abrir la app web
if /i "%~1"=="--wait-and-open" goto :WAIT_AND_OPEN

:: Si el servidor ya esta en marcha, abrir directamente la app y salir sin dejar consola
curl.exe -sf "%URL%/api/health" >nul 2>&1
if %errorlevel%==0 (
    call :OPEN_APP
    exit /b 0
)

:: Por defecto, relanzar el servidor en modo silencioso (sin ventana negra ni segundo icono en barra de tareas)
if /i not "%~1"=="--bg" if /i not "%~1"=="--console" (
    if exist "%~dp0Iniciar-Meridian-Wyckoff-Silencioso.vbs" (
        start "" wscript.exe //nologo "%~dp0Iniciar-Meridian-Wyckoff-Silencioso.vbs"
        exit /b 0
    )
)

:: Esperar en segundo plano a que el servidor responda y abrir la app web
start "" /b cmd /c ""%~f0" --wait-and-open"

if /i "%~1"=="--bg" (
    if not exist "%~dp0data" mkdir "%~dp0data" >nul 2>&1
    call npm.cmd run dev > "%~dp0data\server.log" 2>&1
    exit /b %errorlevel%
)

:: Modo consola visible (solo si se invoca explicitamente con --console)
echo ==============================================================
echo   Meridian Wyckoff - Plataforma de Trading y Wyckoff Studio
echo ==============================================================
echo.
echo Iniciando servidor local en %URL%...
echo (Deja esta ventana abierta mientras uses la aplicacion; cierrala para detener el servidor.)
echo.
call npm.cmd run dev
if errorlevel 1 (
    echo.
    echo [ERROR] No se pudo arrancar el servidor de Meridian Wyckoff.
    pause
)
exit /b %errorlevel%

:WAIT_AND_OPEN
for /L %%i in (1,1,60) do (
    curl.exe -sf "%URL%/api/health" >nul 2>&1 && (
        call :OPEN_APP
        exit /b 0
    )
    ping -n 2 127.0.0.1 >nul
)
call :OPEN_APP
exit /b 0

:OPEN_APP
set "PF86=%ProgramFiles(x86)%"

:: 1. Ventana independiente en modo app en Chrome
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
    start "" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" --new-window --app=%URL%
    exit /b 0
)
if exist "%PF86%\Google\Chrome\Application\chrome.exe" (
    start "" "%PF86%\Google\Chrome\Application\chrome.exe" --new-window --app=%URL%
    exit /b 0
)
if exist "%LocalAppData%\Google\Chrome\Application\chrome.exe" (
    start "" "%LocalAppData%\Google\Chrome\Application\chrome.exe" --new-window --app=%URL%
    exit /b 0
)

:: 2. Fallback: ventana independiente en modo app en Edge
if exist "%PF86%\Microsoft\Edge\Application\msedge.exe" (
    start "" "%PF86%\Microsoft\Edge\Application\msedge.exe" --new-window --app=%URL%
    exit /b 0
)
if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" (
    start "" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" --new-window --app=%URL%
    exit /b 0
)

:: 3. Ultimo recurso: navegador predeterminado
start "" "%URL%"
exit /b 0
