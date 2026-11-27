import type { FavoriteAsset, PriceAlert } from '../types/market';
import type { PortfolioProfile } from './portfolioEngine';
import type {
  CrossDevicePortfolioRegistryEntry,
  DriveDeletedProfileTombstone,
} from './portfolioStorage';

export interface DesktopDriveMount {
  label: string;
  basePath: string;
  provider: 'google_drive' | 'onedrive' | 'custom';
}

export interface DesktopDriveStatusResponse {
  available: boolean;
  rootPath: string | null;
  rootName: string;
  provider: 'google_drive' | 'onedrive' | 'custom' | null;
  mounts: DesktopDriveMount[];
  error?: string;
}

export interface DesktopDriveWorkspacePayload {
  schemaVersion: number;
  updatedAt: string;
  entries: CrossDevicePortfolioRegistryEntry[];
  deletedProfiles: DriveDeletedProfileTombstone[];
  masterPin?: { value: string; updatedAt: string };
  favorites?: { items: FavoriteAsset[]; updatedAt: string };
  alerts?: { items: PriceAlert[]; updatedAt: string };
}

export interface DesktopDriveFolderItem {
  name: string;
  fullPath: string;
}

function buildRootQuery(params?: {
  rootPath?: string | null;
  relativeFolder?: string | null;
}): URLSearchParams {
  const qs = new URLSearchParams();
  if (params?.rootPath) qs.set('rootPath', params.rootPath);
  if (params?.relativeFolder) qs.set('relativeFolder', params.relativeFolder);
  return qs;
}

export async function fetchDesktopDriveStatus(params?: {
  rootPath?: string | null;
  relativeFolder?: string | null;
}): Promise<DesktopDriveStatusResponse | null> {
  try {
    const qs = buildRootQuery(params);
    const url = `/api/drive-sync/status${qs.toString() ? `?${qs.toString()}` : ''}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    return (await res.json()) as DesktopDriveStatusResponse;
  } catch {
    return null;
  }
}

export async function fetchDesktopDriveFolders(
  dir: string
): Promise<{ dir: string; folders: DesktopDriveFolderItem[] }> {
  const qs = new URLSearchParams({ dir });
  const res = await fetch(`/api/drive-sync/folders?${qs.toString()}`);
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Error listando carpetas (${res.status}).`);
  }
  return (await res.json()) as { dir: string; folders: DesktopDriveFolderItem[] };
}

export async function fetchDesktopDriveWorkspace(params?: {
  rootPath?: string | null;
  relativeFolder?: string | null;
}): Promise<{
  rootPath: string;
  rootName: string;
  provider: 'google_drive' | 'onedrive' | 'custom' | null;
  workspace: DesktopDriveWorkspacePayload;
}> {
  const qs = buildRootQuery(params);
  const res = await fetch(`/api/drive-sync/workspace${qs.toString() ? `?${qs.toString()}` : ''}`);
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Error leyendo espacio de Google Drive (${res.status}).`);
  }
  return (await res.json()) as {
    rootPath: string;
    rootName: string;
    provider: 'google_drive' | 'onedrive' | 'custom' | null;
    workspace: DesktopDriveWorkspacePayload;
  };
}

export async function fetchDesktopDriveProfile(params: {
  rootPath?: string | null;
  relativeFolder?: string | null;
  folderName: string;
  fileName?: string;
}): Promise<PortfolioProfile | null> {
  const qs = buildRootQuery(params);
  qs.set('folderName', params.folderName);
  if (params.fileName) qs.set('fileName', params.fileName);
  const res = await fetch(`/api/drive-sync/profile?${qs.toString()}`);
  if (!res.ok) return null;
  const data = (await res.json()) as { profile?: PortfolioProfile };
  return data.profile ?? null;
}

export async function saveDesktopDriveProfile(params: {
  rootPath?: string | null;
  relativeFolder?: string | null;
  profile: PortfolioProfile;
  previousFolderName?: string;
}): Promise<{
  ok: boolean;
  folderName: string;
  folderPath: string;
  fileName: string;
  savedAt: string;
}> {
  const res = await fetch('/api/drive-sync/profile', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Error guardando cartera en Drive (${res.status}).`);
  }
  return (await res.json()) as {
    ok: boolean;
    folderName: string;
    folderPath: string;
    fileName: string;
    savedAt: string;
  };
}

export async function saveDesktopDriveWorkspace(params: {
  rootPath?: string | null;
  relativeFolder?: string | null;
  workspace: Omit<DesktopDriveWorkspacePayload, 'schemaVersion' | 'updatedAt'>;
}): Promise<{ ok: boolean; savedAt: string; rootPath: string }> {
  const res = await fetch('/api/drive-sync/workspace', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Error guardando índice en Drive (${res.status}).`);
  }
  return (await res.json()) as { ok: boolean; savedAt: string; rootPath: string };
}

export async function trashDesktopDriveFolder(params: {
  rootPath?: string | null;
  relativeFolder?: string | null;
  folderName: string;
}): Promise<void> {
  const res = await fetch('/api/drive-sync/trash-folder', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Error moviendo carpeta a la Papelera (${res.status}).`);
  }
}
