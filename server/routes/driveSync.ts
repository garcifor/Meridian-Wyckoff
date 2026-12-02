import type { Express } from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { FavoriteAsset, PriceAlert } from '../../src/types/market';
import type { PortfolioProfile } from '../../src/features/portfolio/engine/types';
import {
  DEFAULT_DRIVE_ROOT_FOLDER_NAME,
  sanitizeFolderSegment,
  type CrossDevicePortfolioRegistryEntry,
  type DriveDeletedProfileTombstone,
} from '../../src/utils/portfolioStorage';

const WORKSPACE_FILE_NAME = 'meridian-workspace.json';
const PORTFOLIO_FILE_NAME = 'cartera.json';

export interface DesktopDriveMountCandidate {
  label: string;
  basePath: string;
  provider: 'google_drive' | 'onedrive' | 'custom';
}

export interface DesktopDriveWorkspaceFile {
  schemaVersion: number;
  updatedAt: string;
  entries: CrossDevicePortfolioRegistryEntry[];
  deletedProfiles: DriveDeletedProfileTombstone[];
  masterPin?: { value: string; updatedAt: string };
  favorites?: { items: FavoriteAsset[]; updatedAt: string };
  alerts?: { items: PriceAlert[]; updatedAt: string };
}

const MOUNT_CACHE_TTL_MS = 5 * 60 * 1000;
let cachedMounts: { at: number; items: DesktopDriveMountCandidate[] } | null = null;

/**
 * Detects mounted Google Drive for Desktop ("Mi unidad" / "My Drive") and OneDrive folders
 * cleanly across Windows, macOS, and Linux, regardless of drive letter on each PC.
 * Uses fast-path checks (__dirname parent + in-memory cache) so requests finish in <5ms
 * without stalling on disconnected Windows drive letters.
 */
export function detectCloudDriveMounts(forceRefresh = false): DesktopDriveMountCandidate[] {
  if (!forceRefresh && cachedMounts && Date.now() - cachedMounts.at < MOUNT_CACHE_TTL_MS) {
    return cachedMounts.items;
  }

  const candidates: DesktopDriveMountCandidate[] = [];
  const seen = new Set<string>();

  const pushUnique = (item: DesktopDriveMountCandidate) => {
    const key = path.resolve(item.basePath).toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push(item);
  };

  let foundGoogleDrive = false;

  // Fast path 1: if Meridian Portable is running directly from "<Drive>:\Mi unidad\Meridian_App",
  // its parent directory IS Google Drive — zero drive-letter probing needed (< 1 ms)!
  const probeDirs: string[] = [process.cwd()];
  if (typeof __dirname === 'string') {
    probeDirs.push(__dirname);
  }
  for (const probeDir of probeDirs) {
    try {
      const parentDir = path.dirname(path.resolve(probeDir));
      const baseName = path.basename(parentDir).toLowerCase();
      if (
        (baseName === 'mi unidad' || baseName === 'my drive') &&
        fs.existsSync(parentDir) &&
        fs.statSync(parentDir).isDirectory()
      ) {
        pushUnique({
          label: `Google Drive (${parentDir})`,
          basePath: parentDir,
          provider: 'google_drive',
        });
        foundGoogleDrive = true;
      }
    } catch {
      // Ignore
    }
  }

  if (process.platform === 'win32') {
    if (!foundGoogleDrive) {
      // Probe drive letters and stop as soon as Google Drive is found so we don't stall on empty drives
      const letters = [
        'M',
        'G',
        'H',
        'I',
        'J',
        'K',
        'L',
        'D',
        'E',
        'F',
        'N',
        'O',
        'P',
        'Q',
        'R',
        'S',
        'T',
        'U',
        'V',
        'W',
        'X',
        'Y',
        'Z',
      ];
      for (const letter of letters) {
        for (const sub of ['Mi unidad', 'My Drive']) {
          const candidate = `${letter}:\\${sub}`;
          try {
            if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
              pushUnique({
                label: `Google Drive (${candidate})`,
                basePath: candidate,
                provider: 'google_drive',
              });
              foundGoogleDrive = true;
              break;
            }
          } catch {
            // Ignore unready / disconnected drives
          }
        }
        if (foundGoogleDrive) break;
      }
    }

    const userHome = os.homedir();
    for (const sub of ['Google Drive', 'OneDrive']) {
      const candidate = path.join(userHome, sub);
      try {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
          pushUnique({
            label: sub === 'OneDrive' ? `OneDrive (${candidate})` : `Google Drive (${candidate})`,
            basePath: candidate,
            provider: sub === 'OneDrive' ? 'onedrive' : 'google_drive',
          });
        }
      } catch {
        // Ignore
      }
    }
  } else {
    // ChromeOS Flex (Crostini Linux) shared Google Drive mount
    for (const candidate of [
      '/mnt/chromeos/GoogleDrive/MyDrive',
      '/mnt/chromeos/GoogleDrive/Mi unidad',
    ]) {
      try {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
          pushUnique({
            label: `Google Drive ChromeOS (${candidate})`,
            basePath: candidate,
            provider: 'google_drive',
          });
        }
      } catch {
        // Ignore
      }
    }

    // macOS / Linux Google Drive for Desktop
    const userHome = os.homedir();
    const cloudStorage = path.join(userHome, 'Library', 'CloudStorage');
    try {
      if (fs.existsSync(cloudStorage)) {
        for (const dir of fs.readdirSync(cloudStorage)) {
          if (dir.startsWith('GoogleDrive-')) {
            for (const sub of ['My Drive', 'Mi unidad']) {
              const candidate = path.join(cloudStorage, dir, sub);
              if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
                pushUnique({
                  label: `Google Drive (${dir})`,
                  basePath: candidate,
                  provider: 'google_drive',
                });
              }
            }
          }
        }
      }
    } catch {
      // Ignore
    }
  }

  cachedMounts = { at: Date.now(), items: candidates };
  return candidates;
}

export function resolveDesktopRootFolder(params?: {
  customRootPath?: string | null;
  relativeFolderName?: string | null;
}): {
  available: boolean;
  rootPath: string | null;
  rootName: string;
  provider: 'google_drive' | 'onedrive' | 'custom' | null;
  mounts: DesktopDriveMountCandidate[];
} {
  const mounts = detectCloudDriveMounts();
  const cleanRel = sanitizeFolderSegment(params?.relativeFolderName || '') || DEFAULT_DRIVE_ROOT_FOLDER_NAME;

  if (params?.customRootPath && params.customRootPath.trim()) {
    const resolved = path.resolve(params.customRootPath.trim());
    const parent = path.dirname(resolved);
    if (fs.existsSync(resolved) || fs.existsSync(parent)) {
      const matchedMount = mounts.find((m) =>
        resolved.toLowerCase().startsWith(path.resolve(m.basePath).toLowerCase())
      );
      return {
        available: true,
        rootPath: resolved,
        rootName: path.basename(resolved) || cleanRel,
        provider: matchedMount?.provider ?? 'custom',
        mounts,
      };
    }
  }

  // Prefer Google Drive mount, then OneDrive
  const preferred =
    mounts.find((m) => m.provider === 'google_drive') ?? mounts[0] ?? null;
  if (!preferred) {
    return {
      available: false,
      rootPath: null,
      rootName: cleanRel,
      provider: null,
      mounts,
    };
  }

  return {
    available: true,
    rootPath: path.join(preferred.basePath, cleanRel),
    rootName: cleanRel,
    provider: preferred.provider,
    mounts,
  };
}

function isPathInsideRoot(rootPath: string, targetPath: string): boolean {
  const resolvedRoot = path.resolve(rootPath).toLowerCase();
  const resolvedTarget = path.resolve(targetPath).toLowerCase();
  return (
    resolvedTarget === resolvedRoot ||
    resolvedTarget.startsWith(resolvedRoot + path.sep.toLowerCase())
  );
}

function writeJsonAtomic(filePath: string, data: unknown): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const content = JSON.stringify(data, null, 2);
  const tmpPath = `${filePath}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tmpPath, content, 'utf-8');
    fs.renameSync(tmpPath, filePath);
  } catch {
    // Fallback direct write if virtual filesystem rejects atomic rename
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // Ignore cleanup error
    }
    fs.writeFileSync(filePath, content, 'utf-8');
  }
}

function readJsonSafe<T>(filePath: string): T | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function ensureDirExists(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function readPortfolioFromFolder(folderPath: string, preferredFileName?: string): PortfolioProfile | null {
  const candidates = [
    preferredFileName ? path.join(folderPath, preferredFileName) : null,
    path.join(folderPath, PORTFOLIO_FILE_NAME),
  ].filter((p): p is string => Boolean(p));

  for (const filePath of candidates) {
    const parsed = readJsonSafe<{ profile?: PortfolioProfile } | PortfolioProfile>(filePath);
    if (parsed) {
      if ('profile' in parsed && parsed.profile && parsed.profile.id) {
        return parsed.profile;
      }
      if ('id' in parsed && 'positions' in parsed) {
        return parsed as PortfolioProfile;
      }
    }
  }

  // Scan for any *.json portfolio file inside the subfolder
  try {
    const files = fs.readdirSync(folderPath).filter((f) => f.endsWith('.json'));
    for (const f of files) {
      const parsed = readJsonSafe<{ profile?: PortfolioProfile }>(path.join(folderPath, f));
      if (parsed?.profile?.id) return parsed.profile;
    }
  } catch {
    // Ignore
  }
  return null;
}

export function registerDriveSyncRoutes(app: Express): void {
  // 1. Detect Google Drive / OneDrive mount & list subfolders inside a given base path
  app.get('/api/drive-sync/status', (req, res) => {
    try {
      const customRootPath =
        typeof req.query.rootPath === 'string' ? req.query.rootPath : undefined;
      const relativeFolderName =
        typeof req.query.relativeFolder === 'string' ? req.query.relativeFolder : undefined;

      const resolved = resolveDesktopRootFolder({ customRootPath, relativeFolderName });
      if (resolved.available && resolved.rootPath) {
        ensureDirExists(resolved.rootPath);
      }
      res.json(resolved);
    } catch (err: unknown) {
      res.status(500).json({
        available: false,
        error: err instanceof Error ? err.message : 'Error detectando carpeta de Google Drive.',
      });
    }
  });

  // 2. Browse subfolders inside a drive/folder path (for changing the matrix folder)
  app.get('/api/drive-sync/folders', (req, res) => {
    try {
      const targetDir = typeof req.query.dir === 'string' ? req.query.dir.trim() : '';
      if (!targetDir || !fs.existsSync(targetDir)) {
        res.status(400).json({ error: 'Carpeta no encontrada.' });
        return;
      }
      const entries = fs.readdirSync(targetDir, { withFileTypes: true });
      const folders = entries
        .filter((e) => e.isDirectory() && !e.name.startsWith('.'))
        .map((e) => ({
          name: e.name,
          fullPath: path.join(targetDir, e.name),
        }))
        .sort((a, b) => a.name.localeCompare(b.name, 'es'));

      res.json({ dir: path.resolve(targetDir), folders });
    } catch (err: unknown) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'No se pudieron listar las carpetas.',
      });
    }
  });

  // 3. Read workspace index + scan subfolders for any standalone portfolio JSONs
  app.get('/api/drive-sync/workspace', (req, res) => {
    try {
      const customRootPath =
        typeof req.query.rootPath === 'string' ? req.query.rootPath : undefined;
      const relativeFolderName =
        typeof req.query.relativeFolder === 'string' ? req.query.relativeFolder : undefined;

      const resolved = resolveDesktopRootFolder({ customRootPath, relativeFolderName });
      if (!resolved.available || !resolved.rootPath) {
        res.status(404).json({ error: 'No se detectó ninguna carpeta sincronizada de Google Drive.' });
        return;
      }

      ensureDirExists(resolved.rootPath);
      const workspacePath = path.join(resolved.rootPath, WORKSPACE_FILE_NAME);
      const existing = readJsonSafe<DesktopDriveWorkspaceFile>(workspacePath);

      const workspace: DesktopDriveWorkspaceFile = {
        schemaVersion: existing?.schemaVersion ?? 2,
        updatedAt: existing?.updatedAt ?? new Date(0).toISOString(),
        entries: Array.isArray(existing?.entries) ? existing.entries : [],
        deletedProfiles: Array.isArray(existing?.deletedProfiles) ? existing.deletedProfiles : [],
        masterPin: existing?.masterPin,
        favorites: existing?.favorites,
        alerts: existing?.alerts,
      };

      // Also discover any portfolio folder that exists on disk even if workspace index wasn't updated
      const knownIds = new Set(workspace.entries.map((e) => e.profileId));
      const deletedIds = new Set(workspace.deletedProfiles.map((d) => d.profileId));
      try {
        const subdirs = fs
          .readdirSync(resolved.rootPath, { withFileTypes: true })
          .filter((d) => d.isDirectory() && !d.name.startsWith('.'));

        for (const sub of subdirs) {
          const folderFullPath = path.join(resolved.rootPath, sub.name);
          const prof = readPortfolioFromFolder(folderFullPath);
          if (!prof || knownIds.has(prof.id) || deletedIds.has(prof.id)) continue;
          workspace.entries.push({
            profileId: prof.id,
            name: prof.name,
            description: prof.description,
            pinCode: prof.pinCode,
            baseCurrency: prof.baseCurrency,
            createdAt: prof.createdAt,
            positionsCount: prof.positions.length,
            updatedAt: prof.updatedAt || new Date().toISOString(),
            revision: prof.revision ?? 1,
            storage: {
              ...(prof.storage ?? {
                type: 'drive',
                folderName: sub.name,
                folderPath: folderFullPath,
                fileName: PORTFOLIO_FILE_NAME,
                ownerDeviceId: 'desktop-drive',
                ownerDeviceLabel: 'Google Drive',
              }),
              type: 'drive',
              folderName: sub.name,
              folderPath: folderFullPath,
              driveFolderId: sub.name,
              driveFileId: PORTFOLIO_FILE_NAME,
            },
          });
          knownIds.add(prof.id);
        }
      } catch {
        // Ignore scan error
      }

      res.json({
        rootPath: resolved.rootPath,
        rootName: resolved.rootName,
        provider: resolved.provider,
        workspace,
      });
    } catch (err: unknown) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Error leyendo el espacio de Google Drive.',
      });
    }
  });

  // 4. Load a single portfolio JSON from its subfolder
  app.get('/api/drive-sync/profile', (req, res) => {
    try {
      const customRootPath =
        typeof req.query.rootPath === 'string' ? req.query.rootPath : undefined;
      const relativeFolderName =
        typeof req.query.relativeFolder === 'string' ? req.query.relativeFolder : undefined;
      const folderName = sanitizeFolderSegment(
        typeof req.query.folderName === 'string' ? req.query.folderName : ''
      );
      const fileName =
        typeof req.query.fileName === 'string' ? path.basename(req.query.fileName) : undefined;

      const resolved = resolveDesktopRootFolder({ customRootPath, relativeFolderName });
      if (!resolved.available || !resolved.rootPath || !folderName) {
        res.status(400).json({ error: 'Parámetros de carpeta inválidos.' });
        return;
      }

      const folderPath = path.join(resolved.rootPath, folderName);
      if (!isPathInsideRoot(resolved.rootPath, folderPath)) {
        res.status(403).json({ error: 'Ruta fuera de la carpeta matriz.' });
        return;
      }

      const profile = readPortfolioFromFolder(folderPath, fileName);
      if (!profile) {
        res.status(404).json({ error: 'Archivo de cartera no encontrado.' });
        return;
      }

      res.json({ profile, folderPath });
    } catch (err: unknown) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Error leyendo cartera desde Drive.',
      });
    }
  });

  // 5. Save a portfolio into its own subfolder (<Root>/<PortfolioName>/cartera.json) + rename if needed
  app.post('/api/drive-sync/profile', (req, res) => {
    try {
      const {
        rootPath: customRootPath,
        relativeFolder,
        profile,
        previousFolderName,
      } = req.body as {
        rootPath?: string;
        relativeFolder?: string;
        profile?: PortfolioProfile;
        previousFolderName?: string;
      };

      if (!profile || !profile.id || !profile.name) {
        res.status(400).json({ error: 'Datos de cartera incompletos.' });
        return;
      }

      const resolved = resolveDesktopRootFolder({
        customRootPath,
        relativeFolderName: relativeFolder,
      });
      if (!resolved.available || !resolved.rootPath) {
        res.status(404).json({ error: 'No se detectó la carpeta matriz de Google Drive.' });
        return;
      }

      ensureDirExists(resolved.rootPath);
      const desiredFolderName = sanitizeFolderSegment(profile.name) || 'Cartera';
      const targetFolderPath = path.join(resolved.rootPath, desiredFolderName);

      if (!isPathInsideRoot(resolved.rootPath, targetFolderPath)) {
        res.status(403).json({ error: 'Nombre de carpeta no permitido.' });
        return;
      }

      // If portfolio was renamed, rename its Drive subfolder cleanly
      const prevClean = sanitizeFolderSegment(previousFolderName || '');
      if (prevClean && prevClean !== desiredFolderName) {
        const oldFolderPath = path.join(resolved.rootPath, prevClean);
        if (
          isPathInsideRoot(resolved.rootPath, oldFolderPath) &&
          fs.existsSync(oldFolderPath) &&
          !fs.existsSync(targetFolderPath)
        ) {
          try {
            fs.renameSync(oldFolderPath, targetFolderPath);
          } catch {
            // If rename fails (e.g. file locked momentarily), create new folder and write below
          }
        }
      }

      ensureDirExists(targetFolderPath);
      const targetFilePath = path.join(targetFolderPath, PORTFOLIO_FILE_NAME);
      const nowIso = new Date().toISOString();

      writeJsonAtomic(targetFilePath, {
        schemaVersion: 2,
        savedAt: nowIso,
        profile: {
          ...profile,
          storage: {
            ...(profile.storage ?? {
              type: 'drive',
              folderName: desiredFolderName,
              folderPath: targetFolderPath,
              fileName: PORTFOLIO_FILE_NAME,
              ownerDeviceId: 'desktop-drive',
              ownerDeviceLabel: 'Google Drive',
            }),
            type: 'drive',
            folderName: desiredFolderName,
            folderPath: targetFolderPath,
            fileName: PORTFOLIO_FILE_NAME,
            driveFolderId: desiredFolderName,
            driveFileId: PORTFOLIO_FILE_NAME,
            lastSyncedAt: nowIso,
          },
        },
      });

      res.json({
        ok: true,
        folderName: desiredFolderName,
        folderPath: targetFolderPath,
        fileName: PORTFOLIO_FILE_NAME,
        savedAt: nowIso,
      });
    } catch (err: unknown) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Error guardando cartera en Google Drive.',
      });
    }
  });

  // 6. Save workspace index (entries, tombstones, masterPin, optional favorites/alerts)
  app.post('/api/drive-sync/workspace', (req, res) => {
    try {
      const {
        rootPath: customRootPath,
        relativeFolder,
        workspace,
      } = req.body as {
        rootPath?: string;
        relativeFolder?: string;
        workspace?: Omit<DesktopDriveWorkspaceFile, 'schemaVersion' | 'updatedAt'>;
      };

      if (!workspace) {
        res.status(400).json({ error: 'Workspace vacío.' });
        return;
      }

      const resolved = resolveDesktopRootFolder({
        customRootPath,
        relativeFolderName: relativeFolder,
      });
      if (!resolved.available || !resolved.rootPath) {
        res.status(404).json({ error: 'No se detectó la carpeta matriz de Google Drive.' });
        return;
      }

      ensureDirExists(resolved.rootPath);
      const nowIso = new Date().toISOString();
      const workspacePath = path.join(resolved.rootPath, WORKSPACE_FILE_NAME);

      writeJsonAtomic(workspacePath, {
        schemaVersion: 2,
        updatedAt: nowIso,
        ...workspace,
      });

      res.json({ ok: true, savedAt: nowIso, rootPath: resolved.rootPath });
    } catch (err: unknown) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Error guardando índice en Google Drive.',
      });
    }
  });

  // 7. Delete portfolio folder on Drive (moves to Google Drive Trash automatically on Drive mount!)
  app.post('/api/drive-sync/trash-folder', (req, res) => {
    try {
      const {
        rootPath: customRootPath,
        relativeFolder,
        folderName: rawFolderName,
      } = req.body as {
        rootPath?: string;
        relativeFolder?: string;
        folderName?: string;
      };

      const folderName = sanitizeFolderSegment(rawFolderName || '');
      const resolved = resolveDesktopRootFolder({
        customRootPath,
        relativeFolderName: relativeFolder,
      });
      if (!resolved.available || !resolved.rootPath || !folderName) {
        res.status(400).json({ error: 'Parámetros inválidos para eliminar carpeta.' });
        return;
      }

      const targetFolderPath = path.join(resolved.rootPath, folderName);
      if (!isPathInsideRoot(resolved.rootPath, targetFolderPath) || targetFolderPath === resolved.rootPath) {
        res.status(403).json({ error: 'Ruta fuera de la carpeta matriz.' });
        return;
      }

      if (fs.existsSync(targetFolderPath)) {
        // On Google Drive for Desktop mounts (e.g. M:\Mi unidad), removing the directory
        // automatically moves it to Google Drive's online Trash (recoverable for 30 days).
        fs.rmSync(targetFolderPath, { recursive: true, force: true });
      }

      res.json({ ok: true, trashedPath: targetFolderPath });
    } catch (err: unknown) {
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'No se pudo mover la carpeta a la Papelera de Drive.',
      });
    }
  });
}
