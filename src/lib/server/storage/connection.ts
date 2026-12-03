import { AppError, env } from '../config';
import {
  DRIVE_SCOPE,
  DriveStorageClient,
  GoogleOAuth,
  ROOT_FOLDER_NAME,
  googleConfigured,
  redirectUri,
} from './google';
import {
  driveClient,
  driveConnection,
  forgetDriveConnection,
  type Rpc,
  type StorageStats,
} from './index';
import { seal, tokenKey, unseal } from './seal';

export interface DriveStatus {
  configured: boolean;
  missing: string[];
  redirectUri: string;
  connected: boolean;
  email: string | null;
  writeEnabled: boolean;
  quota: { limit: number | null; usage: number | null };
  lastError: string | null;
  lastCheckedAt: string | null;
  connectedAt: string | null;
  stats: StorageStats;
}

const stats = (rpc: Rpc) => rpc<StorageStats>('melody_storage', { p_action: 'stats', p_data: {} });

export async function driveStatus(rpc: Rpc, origin: string, check = false): Promise<DriveStatus> {
  if (check) await checkDrive(rpc);
  const [connection, counts] = await Promise.all([driveConnection(rpc, true), stats(rpc)]);
  const missing = [
    !env('MELODY_GOOGLE_CLIENT_ID') && 'MELODY_GOOGLE_CLIENT_ID',
    !env('MELODY_GOOGLE_CLIENT_SECRET') && 'MELODY_GOOGLE_CLIENT_SECRET',
    !tokenKey() && 'MELODY_TOKEN_KEY',
  ].filter(Boolean) as string[];
  return {
    configured: googleConfigured(),
    missing,
    redirectUri: redirectUri(origin),
    connected: !!connection?.refresh_token,
    email: connection?.account_email || null,
    writeEnabled: !!(connection?.refresh_token && connection.write_enabled),
    quota: {
      limit: connection?.quota_limit != null ? Number(connection.quota_limit) : null,
      usage: connection?.quota_usage != null ? Number(connection.quota_usage) : null,
    },
    lastError: connection?.last_error || null,
    lastCheckedAt: connection?.last_checked_at || null,
    connectedAt: connection?.refresh_token ? connection.connected_at : null,
    stats: {
      drive: Number(counts.drive),
      drive_bytes: Number(counts.drive_bytes),
      legacy: Number(counts.legacy),
    },
  };
}

/** Calls Drive with the stored token and records the result (quota, or the failure code). */
export async function checkDrive(rpc: Rpc, client = (t: string) => driveClient(t)) {
  const connection = await driveConnection(rpc, true);
  if (!connection?.refresh_token) return;
  try {
    const about = await client(unseal(connection.refresh_token)).about();
    await rpc('melody_storage', {
      p_action: 'health',
      p_data: { error: '', quota_limit: about.limit ?? '', quota_usage: about.usage ?? '' },
    });
  } catch (e) {
    const code = e instanceof AppError ? e.code : 'DRIVE_UNAVAILABLE';
    await rpc('melody_storage', { p_action: 'health', p_data: { error: code } });
  } finally {
    forgetDriveConnection();
  }
}

/** Finishes the OAuth callback: verifies scope and account, prepares the root folder, stores the sealed token. */
export async function completeConnection(
  rpc: Rpc,
  input: { code: string; verifier: string; redirect: string },
  oauth = new GoogleOAuth(),
  transport: typeof fetch = fetch,
) {
  const grant = await oauth.exchange(input.code, input.verifier, input.redirect);
  const revoke = () => oauth.revoke(grant.refresh_token || grant.access_token);
  if (!grant.scope?.split(' ').includes(DRIVE_SCOPE)) {
    await revoke();
    throw new AppError(
      400,
      'DRIVE_SCOPE_MISSING',
      'Google chưa cấp quyền lưu file. Hãy kết nối lại và đánh dấu ô cho phép Melody tạo và quản lý file.',
    );
  }
  if (!grant.refresh_token)
    throw new AppError(
      502,
      'GOOGLE_AUTH_FAILED',
      'Google không trả về khóa lâu dài. Hãy gỡ quyền của ứng dụng trong tài khoản Google rồi kết nối lại.',
    );
  const drive = new DriveStorageClient(async () => grant.access_token, transport);
  const about = await drive.about();
  const [previous, counts] = await Promise.all([driveConnection(rpc, true), stats(rpc)]);
  if (previous && previous.account_email !== about.email && Number(counts.drive) > 0) {
    await revoke();
    throw new AppError(
      409,
      'DRIVE_ACCOUNT_MISMATCH',
      `Ảnh đang lưu trên Drive của ${previous.account_email}. Hãy kết nối lại đúng tài khoản đó.`,
    );
  }
  const root =
    previous?.account_email === about.email && (await drive.folderUsable(previous.root_folder_id))
      ? previous.root_folder_id
      : await drive.createFolder(ROOT_FOLDER_NAME);
  // Revoke the token being replaced so only one long-lived grant exists.
  if (previous?.refresh_token) {
    try {
      await oauth.revoke(unseal(previous.refresh_token));
    } catch {
      /* unreadable old token: nothing to revoke */
    }
  }
  await rpc('melody_storage', {
    p_action: 'connect',
    p_data: {
      account_email: about.email,
      refresh_token: seal(grant.refresh_token),
      scope: grant.scope,
      root_folder_id: root,
      quota_limit: about.limit ?? '',
      quota_usage: about.usage ?? '',
    },
  });
  forgetDriveConnection();
  return about.email;
}

export async function disconnectDrive(rpc: Rpc, oauth = new GoogleOAuth()) {
  const connection = await driveConnection(rpc, true);
  if (connection?.refresh_token) {
    try {
      await oauth.revoke(unseal(connection.refresh_token));
    } catch {
      /* still clear the stored token */
    }
  }
  await rpc('melody_storage', { p_action: 'disconnect', p_data: {} });
  forgetDriveConnection();
}
