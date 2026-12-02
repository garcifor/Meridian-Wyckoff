import { execSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { build as esbuild } from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');
const PORTABLE_FOLDER_NAME = 'Meridian_Wyckoff_App';

function parseArgs(argv) {
  const args = { skipChecks: false, outDir: null, skipRuntime: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--skip-checks') args.skipChecks = true;
    else if (a === '--skip-runtime') args.skipRuntime = true;
    else if (a === '--out' && argv[i + 1]) {
      args.outDir = argv[i + 1];
      i++;
    }
  }
  return args;
}

function detectGoogleDriveBase() {
  if (process.platform === 'win32') {
    const letters = [
      'G', 'M', 'H', 'I', 'J', 'K', 'L', 'D', 'E', 'F',
      'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z',
    ];
    for (const letter of letters) {
      for (const sub of ['Mi unidad', 'My Drive']) {
        const candidate = `${letter}:\\${sub}`;
        try {
          if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
            return candidate;
          }
        } catch {
          // Ignore unready drive letters
        }
      }
    }
    const homeDrive = path.join(os.homedir(), 'Google Drive');
    if (fs.existsSync(homeDrive)) return homeDrive;
  } else {
    const cloudStorage = path.join(os.homedir(), 'Library', 'CloudStorage');
    if (fs.existsSync(cloudStorage)) {
      for (const entry of fs.readdirSync(cloudStorage)) {
        if (entry.startsWith('GoogleDrive-')) {
          for (const sub of ['My Drive', 'Mi unidad']) {
            const candidate = path.join(cloudStorage, entry, sub);
            if (fs.existsSync(candidate)) return candidate;
          }
        }
      }
    }
  }
  return null;
}

function runCmd(cmd) {
  console.log(`\n> ${cmd}`);
  execSync(cmd, {
    cwd: PROJECT_ROOT,
    stdio: 'inherit',
    env: {
      ...process.env,
      PATH:
        process.platform === 'win32'
          ? `C:\\Program Files\\nodejs;${process.env.PATH || ''}`
          : process.env.PATH,
    },
  });
}

function getGitShortHash() {
  try {
    return execSync('git rev-parse --short HEAD', { cwd: PROJECT_ROOT, encoding: 'utf-8' }).trim();
  } catch {
    return 'unknown';
  }
}

function writeCrlfUtf8(filePath, content) {
  const crlf = content.replace(/\r\n/g, '\n').replace(/\n/g, '\r\n');
  fs.writeFileSync(filePath, crlf, 'utf-8');
}

function writeLfUtf8(filePath, content) {
  const lf = content.replace(/\r\n/g, '\n');
  fs.writeFileSync(filePath, lf, 'utf-8');
}

function buildPortableWindowsLauncherBat() {
  return `@echo off
chcp 65001 >nul
setlocal
title Meridian Wyckoff - Plataforma de Trading y Wyckoff Studio (Portable)

set "APP_DIR=%~dp0"
set "PORT=3001"
set "URL=http://localhost:3001"

:: Modo interno: esperar a que el servidor responda y abrir la app web
if "%~1"=="--wait-and-open" goto :WAIT_AND_OPEN

echo ==============================================================
echo   Meridian Wyckoff - Plataforma de Trading (Version Portable)
echo ==============================================================
echo.

:: Comprobar si el servidor ya esta en marcha
curl.exe -sf "%URL%/api/health" >nul 2>&1
if %errorlevel%==0 (
    echo El servidor local ya estaba en ejecucion en %URL%.
    echo Abriendo Meridian Wyckoff en modo app web...
    call :OPEN_APP
    timeout /t 2 >nul
    exit /b 0
)

:: Elegir Node.js: primero el instalado en Windows (arranque rapido sin bajar runtime de Drive),
:: y si este PC no tiene Node.js, usar automaticamente runtime\\node.exe incluido en Drive.
set "NODE_EXE="
if exist "C:\\Program Files\\nodejs\\node.exe" (
    set "NODE_EXE=C:\\Program Files\\nodejs\\node.exe"
)
if not defined NODE_EXE (
    for /f "delims=" %%N in ('where node.exe 2^>nul') do (
        if not defined NODE_EXE set "NODE_EXE=%%N"
    )
)
if not defined NODE_EXE (
    if exist "%APP_DIR%runtime\\node.exe" (
        set "NODE_EXE=%APP_DIR%runtime\\node.exe"
        echo Usando motor Node.js portable incluido en Drive...
    )
)

if not defined NODE_EXE (
    echo [ERROR] No se encontro Node.js ni en este equipo ni en "%APP_DIR%runtime\\node.exe".
    pause
    exit /b 1
)

echo Iniciando Meridian desde: %APP_DIR%
echo (Deja esta ventana abierta mientras uses la aplicacion; cierrala para detener el servidor.)
echo.

:: Esperar en segundo plano a que el servidor responda y abrir la app web
start "" /b cmd /c ""%~f0" --wait-and-open"

:: Arrancar el servidor portable (sin node_modules)
set "MERIDIAN_DIST_DIR=%APP_DIR%dist"
"%NODE_EXE%" "%APP_DIR%server.cjs"
if errorlevel 1 (
    echo.
    echo [ERROR] No se pudo arrancar Meridian Portable.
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
if exist "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" (
    start "" "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" --new-window --app=%URL%
    exit /b 0
)
if exist "%PF86%\\Google\\Chrome\\Application\\chrome.exe" (
    start "" "%PF86%\\Google\\Chrome\\Application\\chrome.exe" --new-window --app=%URL%
    exit /b 0
)
if exist "%LocalAppData%\\Google\\Chrome\\Application\\chrome.exe" (
    start "" "%LocalAppData%\\Google\\Chrome\\Application\\chrome.exe" --new-window --app=%URL%
    exit /b 0
)

:: 2. Fallback: ventana independiente en modo app en Edge
if exist "%PF86%\\Microsoft\\Edge\\Application\\msedge.exe" (
    start "" "%PF86%\\Microsoft\\Edge\\Application\\msedge.exe" --new-window --app=%URL%
    exit /b 0
)
if exist "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" (
    start "" "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" --new-window --app=%URL%
    exit /b 0
)

:: 3. Ultimo recurso: navegador predeterminado
start "" "%URL%"
exit /b 0
`;
}

function buildDesktopUniversalShortcutBat() {
  return `@echo off
chcp 65001 >nul
setlocal
title Buscando Meridian Wyckoff en Google Drive...

set "FOUND="
for %%D in (G M H I J K D E F N O P Q R S T U V W X Y Z) do (
    if not defined FOUND if exist "%%D:\\Mi unidad\\${PORTABLE_FOLDER_NAME}\\Iniciar-Meridian-Wyckoff.bat" set "FOUND=%%D:\\Mi unidad\\${PORTABLE_FOLDER_NAME}\\Iniciar-Meridian-Wyckoff.bat"
    if not defined FOUND if exist "%%D:\\My Drive\\${PORTABLE_FOLDER_NAME}\\Iniciar-Meridian-Wyckoff.bat" set "FOUND=%%D:\\My Drive\\${PORTABLE_FOLDER_NAME}\\Iniciar-Meridian-Wyckoff.bat"
)

if not defined FOUND (
    echo [ERROR] No se encontro ${PORTABLE_FOLDER_NAME}\\Iniciar-Meridian-Wyckoff.bat en ninguna unidad de Google Drive.
    echo Comprueba que Google Drive para ordenador esta abierto y conectado.
    pause
    exit /b 1
)

call "%FOUND%"
exit /b %errorlevel%
`;
}

function buildLinuxChromeOsLauncherSh() {
  return `#!/usr/bin/env bash
set -euo pipefail

APP_DIR="$(cd "$(dirname "\${BASH_SOURCE[0]}")" && pwd)"
export PORT=3001
URL="http://localhost:3001"

open_url() {
  if command -v garcon-url-handler >/dev/null 2>&1; then
    garcon-url-handler "$URL" >/dev/null 2>&1 &
  elif command -v google-chrome >/dev/null 2>&1; then
    google-chrome --new-window --app="$URL" >/dev/null 2>&1 &
  elif command -v xdg-open >/dev/null 2>&1; then
    xdg-open "$URL" >/dev/null 2>&1 &
  else
    echo "Abre $URL en tu navegador Chrome."
  fi
}

if curl -sf "$URL/api/health" >/dev/null 2>&1; then
  echo "Meridian ya estaba en ejecucion en $URL."
  open_url
  exit 0
fi

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] Node.js no esta instalado en este entorno Linux."
  echo "Instalalo una vez con: sudo apt update && sudo apt install -y nodejs"
  exit 1
fi

echo "Iniciando Meridian Portable desde: $APP_DIR"
(
  for _ in $(seq 1 40); do
    if curl -sf "$URL/api/health" >/dev/null 2>&1; then
      open_url
      exit 0
    fi
    sleep 0.5
  done
) &

export MERIDIAN_DIST_DIR="$APP_DIR/dist"
exec node "$APP_DIR/server.cjs"
`;
}

function buildReadmeTxt(versionInfo) {
  return `Meridian - Version Portable en Google Drive
===========================================
Ultima actualizacion: ${versionInfo.builtAt}
Commit: ${versionInfo.gitCommit}
Node.js runtime incluido: ${versionInfo.nodeVersion}

USO EN WINDOWS (con o sin Node.js instalado)
--------------------------------------------
1. Asegurate de tener Google Drive para ordenador abierto.
2. Haz doble clic en "Iniciar-Meridian.bat" (o copia "Lanzar-Meridian-Desde-Escritorio.bat"
   a tu Escritorio: funciona automaticamente sin importar si Drive es G:, M:, H:, etc.).
3. La primera vez en un PC nuevo, si quieres el icono como App Web en Chrome:
   abre http://localhost:3000 -> icono de instalar en la barra de direcciones -> Instalar.

USO EN CHROMEOS FLEX (con Linux activado)
-----------------------------------------
1. Comparte "Mi unidad" (o Meridian_App y Meridian_Carteras) con Linux en Archivos.
2. En la terminal de Linux (una sola vez): sudo apt update && sudo apt install -y nodejs
3. Ejecuta: bash "/mnt/chromeos/GoogleDrive/MyDrive/Meridian_App/Iniciar-Meridian-Linux.sh"

TUS CARTERAS
------------
Se guardan por separado en "Mi unidad / Meridian_Carteras" para que actualizar la app
nunca toque tus datos.
`;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';

  const targetDir = args.outDir
    ? path.resolve(args.outDir)
    : (() => {
        const driveBase = detectGoogleDriveBase();
        if (!driveBase) {
          throw new Error(
            'No se detecto ninguna unidad de Google Drive ("Mi unidad" / "My Drive"). Abre Google Drive para ordenador o pasa --out <ruta>.'
          );
        }
        return path.join(driveBase, PORTABLE_FOLDER_NAME);
      })();

  console.log(`=== Meridian Portable Deploy ===`);
  console.log(`Destino: ${targetDir}`);

  if (!args.skipChecks) {
    runCmd(`${npmCmd} run lint`);
    runCmd(`${npmCmd} test`);
  }

  // 1. Build frontend (dist/)
  runCmd(`${npmCmd} run build`);

  // 2. Bundle backend (server.prod.ts -> single standalone server.cjs, zero node_modules!)
  const stageDir = path.join(PROJECT_ROOT, '.portable-build');
  fs.rmSync(stageDir, { recursive: true, force: true });
  fs.mkdirSync(stageDir, { recursive: true });

  const serverBundlePath = path.join(stageDir, 'server.cjs');
  console.log('\n> Empaquetando servidor en server.cjs con esbuild...');
  await esbuild({
    entryPoints: [path.join(PROJECT_ROOT, 'server.prod.ts')],
    outfile: serverBundlePath,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node20',
    minify: true,
    sourcemap: false,
    define: {
      'process.env.NODE_ENV': '"production"',
    },
  });

  const serverSizeKb = Math.round(fs.statSync(serverBundlePath).size / 1024);
  console.log(`  server.cjs generado (${serverSizeKb} KB)`);

  // 3. Deploy cleanly into Google Drive folder
  fs.mkdirSync(targetDir, { recursive: true });

  // Copy server.cjs
  fs.copyFileSync(serverBundlePath, path.join(targetDir, 'server.cjs'));

  // Replace dist/ cleanly so old hashed assets do not pile up in Drive
  const targetDist = path.join(targetDir, 'dist');
  fs.rmSync(targetDist, { recursive: true, force: true });
  fs.cpSync(path.join(PROJECT_ROOT, 'dist'), targetDist, { recursive: true });

  // Write launchers
  writeCrlfUtf8(path.join(targetDir, 'Iniciar-Meridian-Wyckoff.bat'), buildPortableWindowsLauncherBat());
  writeCrlfUtf8(
    path.join(targetDir, 'Lanzar-Meridian-Wyckoff-Desde-Escritorio.bat'),
    buildDesktopUniversalShortcutBat()
  );
  writeLfUtf8(
    path.join(targetDir, 'Iniciar-Meridian-Wyckoff-Linux.sh'),
    buildLinuxChromeOsLauncherSh()
  );

  // Copy portable Windows node.exe ONLY if missing or version/size changed
  const runtimeDir = path.join(targetDir, 'runtime');
  const targetNodeExe = path.join(runtimeDir, 'node.exe');
  const targetNodeVersionFile = path.join(runtimeDir, 'node-version.txt');
  const sourceNodeExe = process.execPath;
  const currentNodeVersion = process.version;

  let runtimeCopied = false;
  if (!args.skipRuntime && process.platform === 'win32' && fs.existsSync(sourceNodeExe)) {
    fs.mkdirSync(runtimeDir, { recursive: true });
    const existingVersion = fs.existsSync(targetNodeVersionFile)
      ? fs.readFileSync(targetNodeVersionFile, 'utf-8').trim()
      : '';
    const srcSize = fs.statSync(sourceNodeExe).size;
    const dstSize = fs.existsSync(targetNodeExe) ? fs.statSync(targetNodeExe).size : -1;

    if (existingVersion !== currentNodeVersion || srcSize !== dstSize) {
      console.log(`\n> Copiando runtime portable node.exe (${currentNodeVersion}, ${(srcSize / 1024 / 1024).toFixed(1)} MB)...`);
      fs.copyFileSync(sourceNodeExe, targetNodeExe);
      fs.writeFileSync(targetNodeVersionFile, currentNodeVersion, 'utf-8');
      runtimeCopied = true;
    } else {
      console.log(`\n> runtime/node.exe (${currentNodeVersion}) ya esta actualizado en Drive (omitida copia).`);
    }
  }

  const versionInfo = {
    app: 'Meridian Wyckoff - Plataforma de Trading y Wyckoff Studio',
    builtAt: new Date().toISOString(),
    gitCommit: getGitShortHash(),
    nodeVersion: currentNodeVersion,
    serverBundleKb: serverSizeKb,
  };
  fs.writeFileSync(
    path.join(targetDir, 'version.json'),
    JSON.stringify(versionInfo, null, 2),
    'utf-8'
  );
  writeCrlfUtf8(path.join(targetDir, 'LEEME-PORTABLE.txt'), buildReadmeTxt(versionInfo));

  // Cleanup temp stage dir
  fs.rmSync(stageDir, { recursive: true, force: true });

  console.log('\n=======================================================');
  console.log(`Portable publicado correctamente en: ${targetDir}`);
  console.log(`- server.cjs: ${serverSizeKb} KB`);
  console.log(`- runtime/node.exe: ${runtimeCopied ? 'copiado' : 'ya actualizado'}`);
  console.log('=======================================================');
}

main().catch((err) => {
  console.error('\n[ERROR] Fallo el despliegue portable:', err instanceof Error ? err.message : err);
  process.exit(1);
});
