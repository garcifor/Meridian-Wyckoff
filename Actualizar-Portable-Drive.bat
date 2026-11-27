@echo off
chcp 65001 >nul
setlocal
title Actualizar Meridian Wyckoff Portable en Google Drive

cd /d "%~dp0"
set "PATH=C:\Program Files\nodejs;%PATH%"

echo ==============================================================
echo   Publicando Meridian Wyckoff Portable en Google Drive...
echo ==============================================================
echo.

call npm.cmd run deploy:portable
if errorlevel 1 (
    echo.
    echo [ERROR] No se pudo actualizar el portable. Revisa el mensaje anterior.
    pause
    exit /b 1
)

echo.
echo Actualizacion completada. Google Drive sincronizara los cambios en unos segundos.
pause
exit /b 0
