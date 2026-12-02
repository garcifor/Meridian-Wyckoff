@echo off
chcp 65001 >nul
setlocal
title Detener Servidor Meridian Wyckoff

set "STOPPED=0"
for /f "tokens=5" %%P in ('netstat -ano ^| findstr /R /C:":3001 .*LISTENING"') do (
    if not "%%P"=="0" (
        taskkill /PID %%P /T /F >nul 2>&1
        set "STOPPED=1"
    )
)

if "%STOPPED%"=="1" (
    echo Servidor local de Meridian Wyckoff detenido correctamente.
) else (
    echo No habia ningun servidor de Meridian Wyckoff escuchando en el puerto 3001.
)
timeout /t 2 >nul
exit /b 0
