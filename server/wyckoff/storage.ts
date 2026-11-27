import fs from 'fs';
import path from 'path';
import { DEFAULT_DRIVE_ROOT_FOLDER_NAME } from '../../src/utils/portfolioStorage';
import { detectCloudDriveMounts } from '../routes/driveSync';
import type {
  WyckoffJournalEntry,
  WyckoffWorkspaceStored,
  WyckoffWorkspaceSummary,
} from './types';

interface WyckoffStorageData {
  schemaVersion: number;
  updatedAt: string;
  nextJournalId: number;
  workspaces: Record<string, WyckoffWorkspaceStored>;
  journal: WyckoffJournalEntry[];
}

const WYCKOFF_DRIVE_SUBFOLDER = 'Wyckoff_Studio';
const WYCKOFF_DRIVE_FILE = 'wyckoff-studio-data.json';

function emptyData(): WyckoffStorageData {
  return {
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
    nextJournalId: 1,
    workspaces: {},
    journal: [],
  };
}

function getLocalStoragePath(): string {
  return path.resolve(process.cwd(), 'data', 'wyckoff-storage.json');
}

export function resolveWyckoffDriveFilePath(): string | null {
  try {
    const mounts = detectCloudDriveMounts(false);
    const primary = mounts.find((m) => m.provider === 'google_drive') ?? mounts[0];
    if (!primary) return null;
    const driveRoot = path.join(primary.basePath, DEFAULT_DRIVE_ROOT_FOLDER_NAME);
    // Only write into Drive if the shared Meridian_Carteras folder exists or Drive base is writable
    if (!fs.existsSync(primary.basePath)) return null;
    const wyckoffDir = path.join(driveRoot, WYCKOFF_DRIVE_SUBFOLDER);
    return path.join(wyckoffDir, WYCKOFF_DRIVE_FILE);
  } catch {
    return null;
  }
}

function readJsonFile(filePath: string): WyckoffStorageData | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<WyckoffStorageData>;
    return {
      schemaVersion: 1,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date(0).toISOString(),
      nextJournalId: typeof parsed.nextJournalId === 'number' ? parsed.nextJournalId : 1,
      workspaces:
        parsed.workspaces && typeof parsed.workspaces === 'object' ? parsed.workspaces : {},
      journal: Array.isArray(parsed.journal) ? parsed.journal : [],
    };
  } catch {
    return null;
  }
}

function atomicWriteJson(filePath: string, data: WyckoffStorageData): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmpPath, filePath);
}

export function loadWyckoffStorage(): { data: WyckoffStorageData; driveSynced: boolean } {
  const localPath = getLocalStoragePath();
  const drivePath = resolveWyckoffDriveFilePath();

  const localData = readJsonFile(localPath);
  const driveData = drivePath ? readJsonFile(drivePath) : null;

  if (driveData && localData) {
    const driveTs = Date.parse(driveData.updatedAt) || 0;
    const localTs = Date.parse(localData.updatedAt) || 0;
    const winner = driveTs >= localTs ? driveData : localData;
    return { data: winner, driveSynced: true };
  }
  if (driveData) {
    return { data: driveData, driveSynced: true };
  }
  if (localData) {
    return { data: localData, driveSynced: Boolean(drivePath) };
  }
  return { data: emptyData(), driveSynced: Boolean(drivePath) };
}

export function saveWyckoffStorage(data: WyckoffStorageData): { driveSynced: boolean; drivePath: string | null } {
  data.updatedAt = new Date().toISOString();
  const localPath = getLocalStoragePath();
  try {
    atomicWriteJson(localPath, data);
  } catch (err) {
    console.warn('[WyckoffStorage] No se pudo guardar en disco local:', err);
  }

  const drivePath = resolveWyckoffDriveFilePath();
  let driveSynced = false;
  if (drivePath) {
    try {
      atomicWriteJson(drivePath, data);
      driveSynced = true;
    } catch (err) {
      console.warn('[WyckoffStorage] No se pudo sincronizar con Google Drive:', err);
    }
  }
  return { driveSynced, drivePath };
}

export function listWorkspaces(): WyckoffWorkspaceSummary[] {
  const { data } = loadWyckoffStorage();
  return Object.values(data.workspaces)
    .sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''))
    .map((w) => {
      const meta = (w.payload?.meta as Record<string, string> | undefined) ?? {};
      return {
        key: w.key,
        symbol: w.symbol,
        timeframe: w.timeframe,
        updated_at: w.updated_at,
        name: meta.name || w.symbol,
        exchange: meta.exchange || '',
        provider: meta.provider || 'auto',
        source: meta.source || '',
      };
    });
}

export function getWorkspaceByKey(key: string): WyckoffWorkspaceStored | null {
  const { data } = loadWyckoffStorage();
  return data.workspaces[key] ?? null;
}

export function upsertWorkspace(params: {
  key: string;
  symbol: string;
  timeframe: string;
  payload: Record<string, unknown>;
}): { saved: boolean; key: string; driveSynced: boolean } {
  const { data } = loadWyckoffStorage();
  data.workspaces[params.key] = {
    key: params.key,
    symbol: params.symbol,
    timeframe: params.timeframe,
    updated_at: new Date().toISOString().replace('T', ' ').slice(0, 19),
    payload: params.payload,
  };
  const { driveSynced } = saveWyckoffStorage(data);
  return { saved: true, key: params.key, driveSynced };
}

export function deleteWorkspaceByKey(key: string): { deleted: boolean; key: string; driveSynced: boolean } {
  const { data } = loadWyckoffStorage();
  delete data.workspaces[key];
  const { driveSynced } = saveWyckoffStorage(data);
  return { deleted: true, key, driveSynced };
}

export function listJournalEntries(): WyckoffJournalEntry[] {
  const { data } = loadWyckoffStorage();
  return [...data.journal].sort((a, b) => b.id - a.id).slice(0, 150);
}

export function addJournalEntry(
  entry: Omit<WyckoffJournalEntry, 'id' | 'created_at'>
): { id: number; saved: boolean; driveSynced: boolean } {
  const { data } = loadWyckoffStorage();
  const maxExisting = data.journal.reduce((m, t) => Math.max(m, t.id || 0), 0);
  const id = Math.max(data.nextJournalId || 1, maxExisting + 1);
  data.nextJournalId = id + 1;

  data.journal.unshift({
    id,
    created_at: new Date().toISOString().replace('T', ' ').slice(0, 19),
    ...entry,
  });
  const { driveSynced } = saveWyckoffStorage(data);
  return { id, saved: true, driveSynced };
}

export function deleteJournalEntry(id: number): { deleted: boolean; driveSynced: boolean } {
  const { data } = loadWyckoffStorage();
  data.journal = data.journal.filter((t) => t.id !== id);
  const { driveSynced } = saveWyckoffStorage(data);
  return { deleted: true, driveSynced };
}
