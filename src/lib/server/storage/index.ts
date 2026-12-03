import { createHash } from 'node:crypto';
import { AppError } from '../config';
import { DriveStorageClient, GoogleOAuth, googleConfigured } from './google';
import { unseal } from './seal';

export type Rpc = <T>(name: string, args?: Record<string, unknown>) => Promise<T>;
export type Asset =
  { bytes: Uint8Array; contentType?: string } | { url: string; contentType?: string };
/** Where bytes go when Drive is not connected (or writing to Drive is switched off). */
export interface LegacyBackend {
  name: 'supabase' | 'local';
  put(path: string, bytes: Uint8Array, contentType: string): Promise<void>;
  get(path: string): Promise<Asset>;
}
export interface DriveConnection {
  account_email: string;
  refresh_token: string | null;
  scope: string;
  root_folder_id: string;
  write_enabled: boolean;
  quota_limit: number | null;
  quota_usage: number | null;
  last_error: string | null;
  last_checked_at: string | null;
  connected_at: string;
}
export interface StorageObject {
  path: string;
  provider: 'drive' | 'supabase' | 'local';
  file_id: string | null;
  content_type: string;
  size: number;
  checksum: string | null;
}
export interface StorageStats {
  drive: number;
  drive_bytes: number;
  legacy: number;
}

const hash = (v: string) => createHash('sha256').update(v).digest('hex');
let connectionCache: { value: Promise<DriveConnection | null>; expires: number } | undefined;
const accessTokens = new Map<string, { token: string; expires: number }>();
const clients = new Map<string, DriveStorageClient>();

export function forgetDriveConnection() {
  connectionCache = undefined;
  accessTokens.clear();
  clients.clear();
}

/** The owner's connection row, cached briefly so media requests do not each hit the database. */
export function driveConnection(rpc: Rpc, fresh = false) {
  if (!fresh && connectionCache && connectionCache.expires > Date.now())
    return connectionCache.value;
  const value = rpc<DriveConnection | null>('melody_storage', {
    p_action: 'connection',
    p_data: {},
  });
  connectionCache = { value, expires: Date.now() + 30000 };
  value.catch(() => {
    if (connectionCache?.value === value) connectionCache = undefined;
  });
  return value;
}

/** One client per refresh token: keeps the folder memo and the short-lived access token. */
export function driveClient(
  refreshToken: string,
  oauth = new GoogleOAuth(),
  transport: typeof fetch = fetch,
) {
  const key = hash(refreshToken);
  let client = clients.get(key);
  if (!client) {
    client = new DriveStorageClient(async () => {
      const cached = accessTokens.get(key);
      if (cached && cached.expires > Date.now()) return cached.token;
      const grant = await oauth.refresh(refreshToken);
      // Refresh a minute early so a long upload does not start with a token about to expire.
      accessTokens.set(key, {
        token: grant.access_token,
        expires: Date.now() + Math.max(60, grant.expires_in - 60) * 1000,
      });
      return grant.access_token;
    }, transport);
    clients.set(key, client);
  }
  return client;
}

/** Drive folder for a logical path: private/<booking>/x.webp → Bookings/<booking>; public/x.webp → Website. */
export function driveFolders(path: string) {
  const parts = path.split('/');
  if (parts.length < 2 || !['private', 'public'].includes(parts[0]!))
    throw new AppError(400, 'INVALID_INPUT');
  return [parts[0] === 'public' ? 'Website' : 'Bookings', ...parts.slice(1, -1)];
}

const healthCodes = new Set([
  'DRIVE_DISCONNECTED',
  'TOKEN_UNREADABLE',
  'DRIVE_FULL',
  'TOKEN_KEY_MISSING',
]);
async function reportHealth(rpc: Rpc, error: unknown) {
  if (!(error instanceof AppError) || !healthCodes.has(error.code)) return;
  forgetDriveConnection();
  await rpc('melody_storage', { p_action: 'health', p_data: { error: error.code } }).catch(
    () => undefined,
  );
}

export function objectStorage(
  rpc: Rpc,
  legacy: LegacyBackend,
  client: (refreshToken: string) => DriveStorageClient = (t) => driveClient(t),
) {
  const record = (data: Omit<StorageObject, 'checksum'> & { checksum?: string | null }) =>
    rpc('melody_storage', { p_action: 'record', p_data: data });
  return {
    async put(path: string, bytes: Uint8Array, contentType = 'image/webp') {
      const connection = await driveConnection(rpc);
      if (connection?.write_enabled && connection.refresh_token) {
        try {
          if (!googleConfigured())
            throw new AppError(
              503,
              'DRIVE_NOT_CONFIGURED',
              'Chưa cấu hình Google OAuth trên máy chủ.',
            );
          const drive = client(unseal(connection.refresh_token));
          const parent = await drive.folder(connection.root_folder_id, driveFolders(path));
          const file = await drive.upload(parent, path.split('/').at(-1)!, bytes, contentType);
          await record({
            path,
            provider: 'drive',
            file_id: file.id,
            content_type: contentType,
            size: bytes.length,
            checksum: file.md5Checksum || null,
          });
        } catch (e) {
          await reportHealth(rpc, e);
          throw e;
        }
        return;
      }
      await legacy.put(path, bytes, contentType);
      await record({
        path,
        provider: legacy.name,
        file_id: null,
        content_type: contentType,
        size: bytes.length,
      });
    },
    async get(path: string): Promise<Asset> {
      const row = await rpc<StorageObject | null>('melody_storage', {
        p_action: 'find',
        p_data: { path },
      });
      if (row?.provider !== 'drive') return legacy.get(path);
      const connection = await driveConnection(rpc);
      if (!connection?.refresh_token)
        throw new AppError(
          503,
          'DRIVE_DISCONNECTED',
          'Ảnh này nằm trên Google Drive nhưng Drive chưa được kết nối. Hãy kết nối lại trong Cài đặt.',
        );
      try {
        const bytes = await client(unseal(connection.refresh_token)).download(row.file_id!);
        return { bytes, contentType: row.content_type };
      } catch (e) {
        await reportHealth(rpc, e);
        throw e;
      }
    },
  };
}
