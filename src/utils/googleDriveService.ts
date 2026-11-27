import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import type { FavoriteAsset, PriceAlert } from '../types/market';
import type { PortfolioProfile } from './portfolioEngine';
import {
  DEFAULT_DRIVE_ROOT_FOLDER_NAME,
  sanitizeFolderSegment,
  type CrossDevicePortfolioRegistryEntry,
  type DriveDeletedProfileTombstone,
  type DriveRootFolderConfig,
} from './portfolioStorage';

export const GOOGLE_DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.appdata',
] as const;

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';
const REGISTRY_FILE_NAME = 'meridian-portfolios-registry.json';
const GSI_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

const firebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);

const provider = new GoogleAuthProvider();
for (const scope of GOOGLE_DRIVE_SCOPES) {
  provider.addScope(scope);
}

// Mandatory in-memory token cache (never stored in localStorage/sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;
let cachedTokenExpiresAt = 0;
let cachedUserEmail: string | null = null;
let cachedAppDataRegistryFileId: string | null = null;
let gsiLoadPromise: Promise<boolean> | null = null;

interface GisTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface GisTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string; hint?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            hint?: string;
            callback: (resp: GisTokenResponse) => void;
            error_callback?: (err: { type?: string; message?: string }) => void;
          }) => GisTokenClient;
        };
      };
    };
  }
}

export interface DriveFolderItem {
  id: string;
  name: string;
  modifiedTime?: string;
  parents?: string[];
}

export interface DriveAuthSession {
  user: { email: string | null; displayName?: string | null };
  accessToken: string;
}

export interface DriveWorkspaceRegistryPayload {
  schemaVersion: number;
  updatedAt: string;
  rootFolder?: DriveRootFolderConfig | null;
  entries: CrossDevicePortfolioRegistryEntry[];
  deletedProfiles?: DriveDeletedProfileTombstone[];
  masterPin?: { value: string; updatedAt: string };
  favorites?: { items: FavoriteAsset[]; updatedAt: string };
  alerts?: { items: PriceAlert[]; updatedAt: string };
}

function setCachedToken(token: string, expiresInSec = 3500, email?: string | null): void {
  cachedAccessToken = token;
  cachedTokenExpiresAt = Date.now() + Math.max(60, expiresInSec - 90) * 1000;
  if (email !== undefined) {
    cachedUserEmail = email;
  }
}

function clearCachedToken(): void {
  cachedAccessToken = null;
  cachedTokenExpiresAt = 0;
  cachedAppDataRegistryFileId = null;
}

function loadGsiScript(): Promise<boolean> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(false);
  }
  if (window.google?.accounts?.oauth2?.initTokenClient) {
    return Promise.resolve(true);
  }
  if (gsiLoadPromise) return gsiLoadPromise;

  gsiLoadPromise = new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${GSI_SCRIPT_SRC}"]`
    );
    if (existing) {
      existing.addEventListener('load', () =>
        resolve(Boolean(window.google?.accounts?.oauth2?.initTokenClient))
      );
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = GSI_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(Boolean(window.google?.accounts?.oauth2?.initTokenClient));
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });

  return gsiLoadPromise;
}

export function initGoogleDriveAuth(
  onAuthSuccess?: (user: { email: string | null; displayName?: string | null }, token: string) => void,
  onAuthSignedOut?: (user: User | null) => void
): () => void {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user && getCachedDriveAccessToken()) {
      cachedUserEmail = user.email ?? user.displayName ?? cachedUserEmail;
      onAuthSuccess?.(
        { email: cachedUserEmail, displayName: user.displayName },
        cachedAccessToken!
      );
    } else if (!isSigningIn && !getCachedDriveAccessToken()) {
      clearCachedToken();
      onAuthSignedOut?.(user);
    }
  });
}

async function fetchGoogleUserEmailFromToken(token: string): Promise<string | null> {
  try {
    const res = await fetch(`${DRIVE_API_BASE}/about?fields=user(emailAddress,displayName)`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      user?: { emailAddress?: string; displayName?: string };
    };
    return data.user?.emailAddress ?? data.user?.displayName ?? null;
  } catch {
    return null;
  }
}

function getGoogleOAuthClientId(): string {
  const fromEnv =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env.VITE_GOOGLE_OAUTH_CLIENT_ID as string | undefined)?.trim()
      : undefined;
  if (fromEnv) return fromEnv;
  return ((firebaseConfig as { oAuthClientId?: string }).oAuthClientId ?? '').trim();
}

function hasCustomEnvOAuthClientId(): boolean {
  return Boolean(
    typeof import.meta !== 'undefined' &&
      import.meta.env &&
      (import.meta.env.VITE_GOOGLE_OAUTH_CLIENT_ID as string | undefined)?.trim()
  );
}

async function signInInteractiveWithGis(clientId: string): Promise<DriveAuthSession> {
  const loaded = await loadGsiScript();
  if (!loaded || !window.google?.accounts?.oauth2?.initTokenClient) {
    throw new Error(
      'No se pudo cargar Google Identity Services (accounts.google.com/gsi/client). Comprueba tu conexión a internet.'
    );
  }

  return new Promise<DriveAuthSession>((resolve, reject) => {
    try {
      const client = window.google!.accounts!.oauth2!.initTokenClient({
        client_id: clientId,
        scope: GOOGLE_DRIVE_SCOPES.join(' '),
        callback: async (resp: GisTokenResponse) => {
          if (resp.error || !resp.access_token) {
            reject(
              new Error(
                resp.error_description ||
                  resp.error ||
                  'Inicio de sesión con Google cancelado o no autorizado.'
              )
            );
            return;
          }
          const email =
            (await fetchGoogleUserEmailFromToken(resp.access_token)) ||
            cachedUserEmail ||
            'Google Drive';
          setCachedToken(resp.access_token, resp.expires_in ?? 3500, email);
          resolve({
            user: { email },
            accessToken: resp.access_token,
          });
        },
        error_callback: (err) => {
          if (err?.type === 'popup_closed') {
            reject(new Error('Ventana de inicio de sesión cerrada antes de completar el acceso.'));
            return;
          }
          reject(
            new Error(
              err?.message ||
                'No se pudo abrir la ventana de Google OAuth (revisa el bloqueador de ventanas emergentes o el origen autorizado http://localhost:3000).'
            )
          );
        },
      });
      client.requestAccessToken({ prompt: 'select_account' });
    } catch (err: unknown) {
      reject(
        err instanceof Error
          ? err
          : new Error('Error iniciando el cliente de Google Identity Services.')
      );
    }
  });
}

/**
 * Attempts a completely silent OAuth token acquisition via Google Identity Services
 * (no popup if the user already granted Drive access in Chrome). Returns null cleanly if
 * interactive sign-in is required or offline.
 */
export async function trySilentDriveSignIn(
  emailHint?: string | null
): Promise<DriveAuthSession | null> {
  const existing = getCachedDriveAccessToken();
  if (existing) {
    return {
      user: { email: cachedUserEmail ?? emailHint ?? auth.currentUser?.email ?? null },
      accessToken: existing,
    };
  }

  const clientId = getGoogleOAuthClientId();
  if (!clientId) return null;

  const loaded = await loadGsiScript();
  if (!loaded || !window.google?.accounts?.oauth2?.initTokenClient) return null;

  return new Promise<DriveAuthSession | null>((resolve) => {
    let settled = false;
    const finish = (val: DriveAuthSession | null) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };

    const timer = window.setTimeout(() => finish(null), 6000);

    try {
      const client = window.google!.accounts!.oauth2!.initTokenClient({
        client_id: clientId,
        scope: GOOGLE_DRIVE_SCOPES.join(' '),
        hint: emailHint || undefined,
        callback: async (resp: GisTokenResponse) => {
          window.clearTimeout(timer);
          if (!resp.access_token || resp.error) {
            finish(null);
            return;
          }
          const email =
            emailHint ||
            auth.currentUser?.email ||
            (await fetchGoogleUserEmailFromToken(resp.access_token));
          setCachedToken(resp.access_token, resp.expires_in ?? 3500, email);
          finish({
            user: { email: cachedUserEmail },
            accessToken: resp.access_token,
          });
        },
        error_callback: () => {
          window.clearTimeout(timer);
          finish(null);
        },
      });
      client.requestAccessToken({
        prompt: '',
        hint: emailHint || undefined,
      });
    } catch {
      window.clearTimeout(timer);
      finish(null);
    }
  });
}

export async function signInWithGoogleDrive(): Promise<DriveAuthSession> {
  const clientId = getGoogleOAuthClientId();

  // If the user configured their own OAuth Client ID in .env.local, use Google Identity Services directly (no Firebase domain restriction!)
  if (hasCustomEnvOAuthClientId() && clientId) {
    return signInInteractiveWithGis(clientId);
  }

  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('No se obtuvo el token de acceso de Google Drive.');
    }
    const email = result.user.email ?? result.user.displayName ?? null;
    setCachedToken(credential.accessToken, 3500, email);
    return {
      user: { email, displayName: result.user.displayName },
      accessToken: credential.accessToken,
    };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code ?? '';
    const msg = err instanceof Error ? err.message : '';
    if (
      (code === 'auth/unauthorized-domain' || msg.includes('auth/unauthorized-domain')) &&
      clientId
    ) {
      // Automatic fallback to direct Google Identity Services when Firebase blocks localhost
      try {
        return await signInInteractiveWithGis(clientId);
      } catch (gisErr: unknown) {
        const gisMsg = gisErr instanceof Error ? gisErr.message : '';
        throw new Error(
          `El dominio localhost no está autorizado en el proyecto Firebase por defecto. Configura tu propio ID de cliente OAuth en .env.local (VITE_GOOGLE_OAUTH_CLIENT_ID) o añade "localhost" en Firebase Auth.${gisMsg ? ` Detalle: ${gisMsg}` : ''}`
        );
      }
    }
    throw err;
  } finally {
    isSigningIn = false;
  }
}

export async function signOutGoogleDrive(): Promise<void> {
  clearCachedToken();
  cachedUserEmail = null;
  try {
    await auth.signOut();
  } catch {
    // Ignore Firebase sign-out errors if session was GIS-only
  }
}

export function getCachedDriveAccessToken(): string | null {
  if (!cachedAccessToken) return null;
  if (cachedTokenExpiresAt > 0 && Date.now() >= cachedTokenExpiresAt) {
    cachedAccessToken = null;
    return null;
  }
  return cachedAccessToken;
}

export function getCurrentGoogleUser(): { email: string | null; displayName?: string | null } | null {
  if (auth.currentUser) {
    return { email: auth.currentUser.email, displayName: auth.currentUser.displayName };
  }
  if (cachedUserEmail) {
    return { email: cachedUserEmail };
  }
  return null;
}

async function driveFetch(
  url: string,
  init: RequestInit = {},
  allowSilentRetry = true
): Promise<Response> {
  let token = getCachedDriveAccessToken();
  if (!token && allowSilentRetry) {
    const refreshed = await trySilentDriveSignIn(cachedUserEmail);
    token = refreshed?.accessToken ?? null;
  }
  if (!token) {
    throw new Error('AUTH_REQUIRED');
  }
  const headers = new Headers(init.headers ?? {});
  headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    clearCachedToken();
    if (allowSilentRetry) {
      const refreshed = await trySilentDriveSignIn(cachedUserEmail);
      if (refreshed?.accessToken) {
        return driveFetch(url, init, false);
      }
    }
    throw new Error('AUTH_EXPIRED');
  }
  return res;
}

function escapeDriveQueryValue(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export async function listDriveFolders(
  parentId = 'root'
): Promise<DriveFolderItem[]> {
  const q = `mimeType = 'application/vnd.google-apps.folder' and '${escapeDriveQueryValue(
    parentId
  )}' in parents and trashed = false`;
  const params = new URLSearchParams({
    q,
    fields: 'files(id,name,modifiedTime,parents)',
    orderBy: 'name',
    pageSize: '100',
  });
  const res = await driveFetch(`${DRIVE_API_BASE}/files?${params.toString()}`);
  if (!res.ok) {
    throw new Error(`Error listando carpetas en Google Drive (${res.status}).`);
  }
  const data = (await res.json()) as { files?: DriveFolderItem[] };
  return data.files ?? [];
}

export async function findDriveFolderByName(
  folderNameRaw: string,
  parentId = 'root'
): Promise<DriveFolderItem | null> {
  const folderName = sanitizeFolderSegment(folderNameRaw);
  if (!folderName) return null;
  const q = `mimeType = 'application/vnd.google-apps.folder' and name = '${escapeDriveQueryValue(
    folderName
  )}' and '${escapeDriveQueryValue(parentId)}' in parents and trashed = false`;
  const params = new URLSearchParams({
    q,
    fields: 'files(id,name,modifiedTime,parents)',
    pageSize: '5',
  });
  const res = await driveFetch(`${DRIVE_API_BASE}/files?${params.toString()}`);
  if (!res.ok) return null;
  const data = (await res.json()) as { files?: DriveFolderItem[] };
  return data.files?.[0] ?? null;
}

export async function createDriveFolder(
  folderNameRaw: string,
  parentId = 'root'
): Promise<DriveFolderItem> {
  const folderName = sanitizeFolderSegment(folderNameRaw);
  if (!folderName) {
    throw new Error('Introduce un nombre válido para la nueva carpeta de Google Drive.');
  }
  const res = await driveFetch(`${DRIVE_API_BASE}/files?fields=id,name,modifiedTime,parents`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
      parents: [parentId],
    }),
  });
  if (!res.ok) {
    throw new Error(`No se pudo crear la carpeta "${folderName}" en Google Drive (${res.status}).`);
  }
  return (await res.json()) as DriveFolderItem;
}

/**
 * Finds an existing non-trashed folder by name inside parentId, or creates it if missing.
 */
export async function ensureDriveFolder(
  folderNameRaw: string,
  parentId = 'root'
): Promise<DriveFolderItem> {
  const existing = await findDriveFolderByName(folderNameRaw, parentId);
  if (existing) return existing;
  return createDriveFolder(folderNameRaw, parentId);
}

/**
 * Verifies the configured root folder or automatically finds/creates "Mi Unidad / Meridian_Carteras".
 */
export async function ensureRootDriveFolder(
  preferredRoot?: DriveRootFolderConfig | null
): Promise<DriveRootFolderConfig> {
  if (preferredRoot?.id) {
    const check = await checkDriveFolderAccessible(preferredRoot.id);
    if (check.accessible) {
      return {
        id: preferredRoot.id,
        name: check.folderName || preferredRoot.name,
        path: preferredRoot.path || `Google Drive / Mi Unidad / ${check.folderName || preferredRoot.name}`,
      };
    }
  }
  const ensured = await ensureDriveFolder(DEFAULT_DRIVE_ROOT_FOLDER_NAME, 'root');
  return {
    id: ensured.id,
    name: ensured.name,
    path: `Google Drive / Mi Unidad / ${ensured.name}`,
  };
}

export async function renameDriveFileOrFolder(
  fileId: string,
  newNameRaw: string
): Promise<void> {
  const cleanName = sanitizeFolderSegment(newNameRaw);
  if (!fileId || !cleanName) return;
  const res = await driveFetch(`${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: cleanName }),
  });
  if (!res.ok && res.status !== 404) {
    throw new Error(`No se pudo renombrar la carpeta en Google Drive (${res.status}).`);
  }
}

/**
 * Moves a file or folder (and all contents inside it) to Google Drive Trash (recoverable for 30 days).
 */
export async function trashDriveFileOrFolder(fileId: string): Promise<void> {
  if (!fileId) return;
  const res = await driveFetch(`${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ trashed: true }),
  });
  if (!res.ok && res.status !== 404) {
    throw new Error(`No se pudo mover la carpeta a la Papelera de Google Drive (${res.status}).`);
  }
}

export async function checkDriveFolderAccessible(
  folderId: string
): Promise<{ accessible: boolean; folderName?: string }> {
  if (!folderId) return { accessible: false };
  try {
    const res = await driveFetch(
      `${DRIVE_API_BASE}/files/${encodeURIComponent(folderId)}?fields=id,name,trashed,mimeType`
    );
    if (!res.ok) return { accessible: false };
    const meta = (await res.json()) as {
      id?: string;
      name?: string;
      trashed?: boolean;
      mimeType?: string;
    };
    if (
      !meta.id ||
      meta.trashed ||
      meta.mimeType !== 'application/vnd.google-apps.folder'
    ) {
      return { accessible: false };
    }
    return { accessible: true, folderName: meta.name };
  } catch (err: unknown) {
    if (err instanceof Error && (err.message === 'AUTH_REQUIRED' || err.message === 'AUTH_EXPIRED')) {
      throw err;
    }
    return { accessible: false };
  }
}

async function uploadJsonMultipart(params: {
  fileId?: string;
  metadata: Record<string, unknown>;
  jsonPayload: unknown;
}): Promise<{ id: string; name: string; modifiedTime?: string }> {
  const boundary = `meridian_boundary_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const metadataPart = JSON.stringify(params.metadata);
  const contentPart = JSON.stringify(params.jsonPayload, null, 2);

  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${metadataPart}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${contentPart}\r\n` +
    `--${boundary}--`;

  const url = params.fileId
    ? `${DRIVE_UPLOAD_BASE}/files/${encodeURIComponent(
        params.fileId
      )}?uploadType=multipart&fields=id,name,modifiedTime`
    : `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=id,name,modifiedTime`;

  const res = await driveFetch(url, {
    method: params.fileId ? 'PATCH' : 'POST',
    headers: {
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(
      `Error guardando en Google Drive (${res.status}): ${errText.slice(0, 140)}`
    );
  }
  return (await res.json()) as { id: string; name: string; modifiedTime?: string };
}

export async function savePortfolioFileToDrive(params: {
  profile: PortfolioProfile;
  folderId: string;
  fileName: string;
  existingFileId?: string;
}): Promise<{ fileId: string; fileName: string; modifiedTime?: string }> {
  const { profile, folderId, fileName, existingFileId } = params;

  const metadata: Record<string, unknown> = existingFileId
    ? { name: fileName }
    : {
        name: fileName,
        mimeType: 'application/json',
        parents: [folderId],
        appProperties: {
          meridianPortfolioId: profile.id,
        },
      };

  const uploaded = await uploadJsonMultipart({
    fileId: existingFileId,
    metadata,
    jsonPayload: {
      schemaVersion: 2,
      savedAt: new Date().toISOString(),
      profile,
    },
  });

  return {
    fileId: uploaded.id,
    fileName: uploaded.name,
    modifiedTime: uploaded.modifiedTime,
  };
}

export async function findPortfolioFileInDriveFolder(
  folderId: string,
  profileId: string,
  fallbackFileName?: string
): Promise<string | null> {
  const byPropQ = `'${escapeDriveQueryValue(
    folderId
  )}' in parents and trashed = false and appProperties has { key='meridianPortfolioId' and value='${escapeDriveQueryValue(
    profileId
  )}' }`;
  const params = new URLSearchParams({
    q: byPropQ,
    fields: 'files(id,name)',
    pageSize: '5',
  });
  const res = await driveFetch(`${DRIVE_API_BASE}/files?${params.toString()}`);
  if (res.ok) {
    const data = (await res.json()) as { files?: Array<{ id: string }> };
    if (data.files && data.files[0]?.id) return data.files[0].id;
  }

  if (fallbackFileName) {
    const byNameQ = `'${escapeDriveQueryValue(
      folderId
    )}' in parents and name = '${escapeDriveQueryValue(
      fallbackFileName
    )}' and trashed = false`;
    const p2 = new URLSearchParams({
      q: byNameQ,
      fields: 'files(id,name)',
      pageSize: '5',
    });
    const res2 = await driveFetch(`${DRIVE_API_BASE}/files?${p2.toString()}`);
    if (res2.ok) {
      const data2 = (await res2.json()) as { files?: Array<{ id: string }> };
      if (data2.files && data2.files[0]?.id) return data2.files[0].id;
    }
  }

  return null;
}

export async function loadPortfolioFileFromDrive(
  fileId: string
): Promise<PortfolioProfile | null> {
  const res = await driveFetch(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?alt=media`
  );
  if (!res.ok) return null;
  const parsed = (await res.json()) as { profile?: PortfolioProfile };
  return parsed?.profile ?? null;
}

export async function deleteDriveFile(fileId: string): Promise<void> {
  const res = await driveFetch(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}`,
    { method: 'DELETE' }
  );
  if (!res.ok && res.status !== 404) {
    throw new Error(`No se pudo eliminar el archivo de Google Drive (${res.status}).`);
  }
}

async function findAppDataRegistryFileId(): Promise<string | null> {
  if (cachedAppDataRegistryFileId) return cachedAppDataRegistryFileId;
  const params = new URLSearchParams({
    spaces: 'appDataFolder',
    q: `name = '${REGISTRY_FILE_NAME}' and trashed = false`,
    fields: 'files(id,name)',
    pageSize: '5',
  });
  const res = await driveFetch(`${DRIVE_API_BASE}/files?${params.toString()}`);
  if (!res.ok) return null;
  const data = (await res.json()) as { files?: Array<{ id: string }> };
  cachedAppDataRegistryFileId = data.files?.[0]?.id ?? null;
  return cachedAppDataRegistryFileId;
}

export async function loadDriveWorkspaceRegistry(): Promise<DriveWorkspaceRegistryPayload | null> {
  const fileId = await findAppDataRegistryFileId();
  if (!fileId) return null;
  const res = await driveFetch(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?alt=media`
  );
  if (!res.ok) return null;
  const parsed = (await res.json()) as Partial<DriveWorkspaceRegistryPayload>;
  return {
    schemaVersion: parsed.schemaVersion ?? 1,
    updatedAt: parsed.updatedAt ?? new Date(0).toISOString(),
    rootFolder: parsed.rootFolder ?? null,
    entries: Array.isArray(parsed.entries) ? parsed.entries : [],
    deletedProfiles: Array.isArray(parsed.deletedProfiles) ? parsed.deletedProfiles : [],
    masterPin: parsed.masterPin,
    favorites: parsed.favorites,
    alerts: parsed.alerts,
  };
}

export async function saveDriveWorkspaceRegistry(
  payload: Omit<DriveWorkspaceRegistryPayload, 'schemaVersion' | 'updatedAt'>
): Promise<void> {
  const existingId = await findAppDataRegistryFileId();
  const metadata: Record<string, unknown> = existingId
    ? { name: REGISTRY_FILE_NAME }
    : {
        name: REGISTRY_FILE_NAME,
        mimeType: 'application/json',
        parents: ['appDataFolder'],
      };

  const uploaded = await uploadJsonMultipart({
    fileId: existingId ?? undefined,
    metadata,
    jsonPayload: {
      schemaVersion: 2,
      updatedAt: new Date().toISOString(),
      ...payload,
    },
  });
  cachedAppDataRegistryFileId = uploaded.id;
}

export async function loadDrivePortfolioRegistry(): Promise<
  CrossDevicePortfolioRegistryEntry[]
> {
  const reg = await loadDriveWorkspaceRegistry();
  return reg?.entries ?? [];
}

export async function saveDrivePortfolioRegistry(
  entries: CrossDevicePortfolioRegistryEntry[]
): Promise<void> {
  const existing = await loadDriveWorkspaceRegistry();
  await saveDriveWorkspaceRegistry({
    rootFolder: existing?.rootFolder ?? null,
    entries,
    deletedProfiles: existing?.deletedProfiles ?? [],
    masterPin: existing?.masterPin,
    favorites: existing?.favorites,
    alerts: existing?.alerts,
  });
}
