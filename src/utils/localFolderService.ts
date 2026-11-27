import type { PortfolioProfile } from './portfolioEngine';
import {
  DEFAULT_LOCAL_FOLDER_NAME,
  sanitizeFolderSegment,
  type LocalHandleCheckState,
  type LocalStorageBackend,
  type PortfolioStorageLocation,
} from './portfolioStorage';

const DEVICE_ID_STORAGE_KEY = 'meridian_device_id_v1';
const LOCAL_FOLDERS_CATALOG_KEY = 'meridian_local_folders_v1';
const LOCAL_FILES_STORAGE_PREFIX = 'meridian_local_folder_file_v1:';
const IDB_NAME = 'meridian_local_folders_db';
const IDB_STORE = 'directory_handles';

export interface LocalDeviceFolderRecord {
  id: string;
  folderName: string;
  folderPath: string;
  backend: LocalStorageBackend;
  handleKey?: string;
  createdAt: string;
}

export interface DeviceIdentity {
  deviceId: string;
  deviceLabel: string;
}

// Browser File System Access API minimal structural types
interface FsaPermissionDescriptor {
  mode?: 'read' | 'readwrite';
}

interface FsaWritableStream {
  write: (data: string) => Promise<void>;
  close: () => Promise<void>;
}

interface FsaFileHandle {
  name: string;
  getFile: () => Promise<File>;
  createWritable: () => Promise<FsaWritableStream>;
}

interface FsaDirectoryHandle {
  kind: 'directory';
  name: string;
  queryPermission?: (desc?: FsaPermissionDescriptor) => Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission?: (desc?: FsaPermissionDescriptor) => Promise<'granted' | 'denied' | 'prompt'>;
  getDirectoryHandle: (
    name: string,
    options?: { create?: boolean }
  ) => Promise<FsaDirectoryHandle>;
  getFileHandle: (
    name: string,
    options?: { create?: boolean }
  ) => Promise<FsaFileHandle>;
  removeEntry?: (name: string) => Promise<void>;
}

declare global {
  interface Window {
    showDirectoryPicker?: (options?: {
      id?: string;
      mode?: 'read' | 'readwrite';
    }) => Promise<FsaDirectoryHandle>;
  }
}

function detectReadableDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Este dispositivo';
  const ua = navigator.userAgent || '';
  let os = 'Equipo';
  if (/iPad/i.test(ua)) os = 'iPad';
  else if (/iPhone/i.test(ua)) os = 'iPhone';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'Mac';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Navegador';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';

  return `${os} · ${browser}`;
}

export function getCurrentDeviceIdentity(): DeviceIdentity {
  const deviceLabel = detectReadableDeviceLabel();
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return { deviceId: 'device-server', deviceLabel };
  }
  try {
    let existing = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (!existing) {
      const rand =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      existing = `dev-${rand}`;
      localStorage.setItem(DEVICE_ID_STORAGE_KEY, existing);
    }
    return { deviceId: existing, deviceLabel };
  } catch {
    return { deviceId: 'dev-session-fallback', deviceLabel };
  }
}

export function isNativeDirectoryPickerAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  return typeof window.showDirectoryPicker === 'function';
}

function openHandleDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB no disponible'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Error abriendo IndexedDB'));
  });
}

async function saveDirectoryHandleToIdb(
  key: string,
  handle: FsaDirectoryHandle
): Promise<void> {
  const db = await openHandleDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(handle, key);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('No se pudo memorizar la carpeta local'));
    };
  });
}

async function loadDirectoryHandleFromIdb(
  key: string
): Promise<FsaDirectoryHandle | null> {
  try {
    const db = await openHandleDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as FsaDirectoryHandle | undefined) ?? null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    });
  } catch {
    return null;
  }
}

export function listMemorizedLocalFolders(): LocalDeviceFolderRecord[] {
  const fallbackDefault: LocalDeviceFolderRecord = {
    id: 'local-default',
    folderName: DEFAULT_LOCAL_FOLDER_NAME,
    folderPath: `Local / ${DEFAULT_LOCAL_FOLDER_NAME}`,
    backend: 'browser_local',
    createdAt: new Date().toISOString().slice(0, 10),
  };

  if (typeof localStorage === 'undefined') return [fallbackDefault];
  try {
    const raw = localStorage.getItem(LOCAL_FOLDERS_CATALOG_KEY);
    if (!raw) {
      localStorage.setItem(LOCAL_FOLDERS_CATALOG_KEY, JSON.stringify([fallbackDefault]));
      return [fallbackDefault];
    }
    const parsed = JSON.parse(raw) as LocalDeviceFolderRecord[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [fallbackDefault];
    }
    return parsed;
  } catch {
    return [fallbackDefault];
  }
}

function saveMemorizedLocalFolders(records: LocalDeviceFolderRecord[]): void {
  try {
    localStorage.setItem(LOCAL_FOLDERS_CATALOG_KEY, JSON.stringify(records));
  } catch {
    // ignore quota errors
  }
}

export function createBrowserLocalFolder(folderNameRaw: string): LocalDeviceFolderRecord {
  const folderName = sanitizeFolderSegment(folderNameRaw);
  if (!folderName) {
    throw new Error('Introduce un nombre válido para la nueva carpeta local.');
  }
  const existing = listMemorizedLocalFolders();
  const match = existing.find(
    (f) => f.folderName.toLowerCase() === folderName.toLowerCase()
  );
  if (match) return match;

  const created: LocalDeviceFolderRecord = {
    id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    folderName,
    folderPath: `Local / ${folderName}`,
    backend: 'browser_local',
    createdAt: new Date().toISOString().slice(0, 10),
  };
  saveMemorizedLocalFolders([created, ...existing]);
  return created;
}

export async function pickSystemLocalFolder(
  newSubfolderName?: string
): Promise<{
  ok: true;
  folder: LocalDeviceFolderRecord;
} | {
  ok: false;
  cancelled?: boolean;
  blockedByIframe?: boolean;
  error: string;
}> {
  if (!isNativeDirectoryPickerAvailable() || !window.showDirectoryPicker) {
    return {
      ok: false,
      blockedByIframe: true,
      error:
        'El selector nativo de carpetas no está disponible en este navegador. Puedes elegir o crear una carpeta local memorizada en este dispositivo abajo.',
    };
  }

  try {
    const pickedParent = await window.showDirectoryPicker({
      id: 'meridian-portfolios',
      mode: 'readwrite',
    });

    let targetHandle = pickedParent;
    let folderName = pickedParent.name;
    let folderPath = `Local / ${pickedParent.name}`;

    const cleanSub = newSubfolderName ? sanitizeFolderSegment(newSubfolderName) : '';
    if (cleanSub) {
      targetHandle = await pickedParent.getDirectoryHandle(cleanSub, { create: true });
      folderName = cleanSub;
      folderPath = `Local / ${pickedParent.name} / ${cleanSub}`;
    }

    const handleKey = `fsa-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    await saveDirectoryHandleToIdb(handleKey, targetHandle);

    const record: LocalDeviceFolderRecord = {
      id: handleKey,
      folderName,
      folderPath,
      backend: 'fsa',
      handleKey,
      createdAt: new Date().toISOString().slice(0, 10),
    };

    const prev = listMemorizedLocalFolders();
    const deduped = prev.filter(
      (f) => f.folderPath.toLowerCase() !== record.folderPath.toLowerCase()
    );
    saveMemorizedLocalFolders([record, ...deduped]);

    return { ok: true, folder: record };
  } catch (err: unknown) {
    const e = err as { name?: string; message?: string };
    if (e?.name === 'AbortError') {
      return { ok: false, cancelled: true, error: 'Selección de carpeta cancelada.' };
    }
    if (
      e?.name === 'SecurityError' ||
      /cross-origin|sub frame|iframe/i.test(e?.message ?? '')
    ) {
      return {
        ok: false,
        blockedByIframe: true,
        error:
          'El navegador restringe el selector nativo de disco dentro de vista embebida. Usa el selector o creador de carpetas locales de este dispositivo.',
      };
    }
    return {
      ok: false,
      error: e?.message || 'No se pudo acceder a la carpeta del sistema.',
    };
  }
}

export async function checkLocalStorageAccess(
  storage: PortfolioStorageLocation,
  currentDeviceId: string
): Promise<LocalHandleCheckState> {
  if (storage.ownerDeviceId !== currentDeviceId) {
    return 'other_device';
  }

  if (storage.localBackend === 'fsa' && storage.localHandleKey) {
    const handle = await loadDirectoryHandleFromIdb(storage.localHandleKey);
    if (!handle) return 'missing';
    try {
      if (typeof handle.queryPermission === 'function') {
        const perm = await handle.queryPermission({ mode: 'readwrite' });
        if (perm === 'granted') return 'granted';
        return 'prompt';
      }
      return 'granted';
    } catch {
      return 'prompt';
    }
  }

  // Memorized browser-local device folder
  const folders = listMemorizedLocalFolders();
  const exists = folders.some(
    (f) => f.folderName.toLowerCase() === storage.folderName.toLowerCase()
  );
  if (!exists) {
    createBrowserLocalFolder(storage.folderName);
  }
  return 'browser_local';
}

export async function requestLocalHandlePermission(
  localHandleKey: string
): Promise<boolean> {
  const handle = await loadDirectoryHandleFromIdb(localHandleKey);
  if (!handle) return false;
  if (typeof handle.requestPermission !== 'function') return true;
  try {
    const res = await handle.requestPermission({ mode: 'readwrite' });
    return res === 'granted';
  } catch {
    return false;
  }
}

export async function writePortfolioToLocalFolder(
  profile: PortfolioProfile,
  storage: PortfolioStorageLocation
): Promise<{ ok: boolean; error?: string }> {
  const payload = JSON.stringify(
    {
      schemaVersion: 1,
      savedAt: new Date().toISOString(),
      profile,
    },
    null,
    2
  );

  // Always write device-local mirror so browser_local & fast reloads work
  try {
    localStorage.setItem(
      `${LOCAL_FILES_STORAGE_PREFIX}${storage.folderName}/${storage.fileName}`,
      payload
    );
  } catch {
    // ignore storage quota errors
  }

  if (storage.localBackend === 'fsa' && storage.localHandleKey) {
    const handle = await loadDirectoryHandleFromIdb(storage.localHandleKey);
    if (!handle) {
      return {
        ok: false,
        error: `No se encontró el acceso a la carpeta local "${storage.folderName}".`,
      };
    }
    try {
      const fileHandle = await handle.getFileHandle(storage.fileName, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(payload);
      await writable.close();
      return { ok: true };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error escribiendo archivo local.';
      return { ok: false, error: msg };
    }
  }

  return { ok: true };
}

export async function readPortfolioFromLocalFolder(
  storage: PortfolioStorageLocation
): Promise<PortfolioProfile | null> {
  if (storage.localBackend === 'fsa' && storage.localHandleKey) {
    const handle = await loadDirectoryHandleFromIdb(storage.localHandleKey);
    if (handle) {
      try {
        const fileHandle = await handle.getFileHandle(storage.fileName);
        const file = await fileHandle.getFile();
        const text = await file.text();
        const parsed = JSON.parse(text) as { profile?: PortfolioProfile };
        if (parsed?.profile) return parsed.profile;
      } catch {
        // fall through to local mirror
      }
    }
  }

  try {
    const raw = localStorage.getItem(
      `${LOCAL_FILES_STORAGE_PREFIX}${storage.folderName}/${storage.fileName}`
    );
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { profile?: PortfolioProfile };
    return parsed?.profile ?? null;
  } catch {
    return null;
  }
}

export async function removePortfolioFromLocalFolder(
  storage: PortfolioStorageLocation
): Promise<void> {
  try {
    localStorage.removeItem(
      `${LOCAL_FILES_STORAGE_PREFIX}${storage.folderName}/${storage.fileName}`
    );
  } catch {
    // ignore
  }
  if (storage.localBackend === 'fsa' && storage.localHandleKey) {
    const handle = await loadDirectoryHandleFromIdb(storage.localHandleKey);
    if (handle && typeof handle.removeEntry === 'function') {
      try {
        await handle.removeEntry(storage.fileName);
      } catch {
        // ignore if already removed
      }
    }
  }
}
