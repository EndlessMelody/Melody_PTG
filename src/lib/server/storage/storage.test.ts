import { randomBytes } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { seal, unseal } from './seal';
import { DRIVE_SCOPE, DriveStorageClient, GoogleOAuth, authorizationUrl, pkce } from './google';
import {
  driveFolders,
  forgetDriveConnection,
  objectStorage,
  type DriveConnection,
  type LegacyBackend,
  type Rpc,
  type StorageObject,
} from './index';
import { completeConnection } from './connection';
import { AppError } from '../config';

const key = randomBytes(32);
process.env.MELODY_TOKEN_KEY = key.toString('base64');
process.env.MELODY_GOOGLE_CLIENT_ID = 'client-id';
process.env.MELODY_GOOGLE_CLIENT_SECRET = 'client-secret';

/** In-memory stand-in for the melody_storage RPC. */
function fakeDb(connection: Partial<DriveConnection> | null = null, driveFiles = 0) {
  const objects = new Map<string, StorageObject>();
  const state = {
    connection: connection as DriveConnection | null,
    health: [] as unknown[],
    saved: null as unknown,
  };
  const rpc = vi.fn(async (_name: string, args: Record<string, unknown> = {}) => {
    const data = args.p_data as Record<string, unknown>;
    switch (args.p_action) {
      case 'connection':
        return state.connection;
      case 'find':
        return objects.get(data.path as string) || null;
      case 'record':
        objects.set(data.path as string, data as unknown as StorageObject);
        return data;
      case 'health':
        state.health.push(data);
        return {};
      case 'stats':
        return { drive: driveFiles, drive_bytes: 0, legacy: 0 };
      case 'connect':
        state.saved = data;
        return {};
    }
    throw new Error(`unexpected ${String(args.p_action)}`);
  }) as unknown as Rpc;
  return { rpc, objects, state };
}
const legacy = (): LegacyBackend & { put: ReturnType<typeof vi.fn> } => ({
  name: 'supabase',
  put: vi.fn(async () => undefined),
  get: vi.fn(async (path: string) => ({ url: `https://supabase.test/${path}` })),
});
const connected = (over: Partial<DriveConnection> = {}): Partial<DriveConnection> => ({
  account_email: 'melody@gmail.com',
  refresh_token: seal('refresh-1', key),
  root_folder_id: 'root_folder_1234',
  write_enabled: true,
  ...over,
});

beforeEach(() => forgetDriveConnection());

describe('token sealing', () => {
  it('round-trips and rejects a different key', () => {
    const sealed = seal('secret-refresh-token', key);
    expect(sealed).not.toContain('secret');
    expect(unseal(sealed, key)).toBe('secret-refresh-token');
    expect(() => unseal(sealed, randomBytes(32))).toThrow(/kết nối lại/);
  });
  it('uses a fresh IV per seal', () => {
    expect(seal('x', key)).not.toBe(seal('x', key));
  });
});

describe('OAuth request', () => {
  it('asks only for drive.file, offline, with PKCE', () => {
    const p = pkce();
    const url = new URL(
      authorizationUrl({ state: p.state, challenge: p.challenge, redirect: 'https://x.test/cb' }),
    );
    expect(url.searchParams.get('scope')).toBe(DRIVE_SCOPE);
    expect(url.searchParams.get('access_type')).toBe('offline');
    expect(url.searchParams.get('prompt')).toBe('consent');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('code_challenge')).not.toBe(p.verifier);
  });
});

describe('Drive folders', () => {
  it('maps logical paths to folders', () => {
    expect(driveFolders('private/0b6c/abc.webp')).toEqual(['Bookings', '0b6c']);
    expect(driveFolders('public/abc.webp')).toEqual(['Website']);
    expect(() => driveFolders('etc/passwd')).toThrow();
  });
  it('finds or creates each folder once', async () => {
    const calls: string[] = [];
    const transport = vi.fn(async (input: URL | RequestInfo, init?: RequestInit) => {
      const url = String(input);
      calls.push(`${init?.method || 'GET'} ${url.split('?')[0]}`);
      if (init?.method === 'POST') return Response.json({ id: `created_${calls.length}_folder` });
      return Response.json({ files: [] });
    }) as unknown as typeof fetch;
    const client = new DriveStorageClient(async () => 'token', transport);
    const [a, b] = await Promise.all([
      client.folder('root_folder_1234', ['Bookings', 'b1']),
      client.folder('root_folder_1234', ['Bookings', 'b1']),
    ]);
    expect(a).toBe(b);
    expect(calls.filter((c) => c.startsWith('POST'))).toHaveLength(2);
  });
});

describe('objectStorage', () => {
  it('writes to the legacy backend when Drive is not connected', async () => {
    const db = fakeDb(null);
    const backend = legacy();
    await objectStorage(db.rpc, backend).put('private/b1/a.webp', new Uint8Array([1, 2]));
    expect(backend.put).toHaveBeenCalled();
    expect(db.objects.get('private/b1/a.webp')?.provider).toBe('supabase');
  });
  it('writes to Drive when connected and reads it back from Drive', async () => {
    const db = fakeDb(connected());
    const backend = legacy();
    const drive = {
      folder: vi.fn(async () => 'booking_folder_1'),
      upload: vi.fn(async () => ({ id: 'drive_file_123', md5Checksum: 'abc' })),
      download: vi.fn(async () => Buffer.from([9, 9])),
    } as unknown as DriveStorageClient;
    const tokens: string[] = [];
    const files = objectStorage(db.rpc, backend, (t) => (tokens.push(t), drive));
    await files.put('private/b1/a.webp', new Uint8Array([1, 2]));
    expect(backend.put).not.toHaveBeenCalled();
    expect(tokens[0]).toBe('refresh-1');
    expect(db.objects.get('private/b1/a.webp')).toMatchObject({
      provider: 'drive',
      file_id: 'drive_file_123',
      size: 2,
    });
    const asset = await files.get('private/b1/a.webp');
    expect('bytes' in asset && [...asset.bytes]).toEqual([9, 9]);
    // Paths with no catalogue row are legacy objects.
    expect(await files.get('private/b1/old.webp')).toEqual({
      url: 'https://supabase.test/private/b1/old.webp',
    });
  });
  it('respects the write switch', async () => {
    const db = fakeDb(connected({ write_enabled: false }));
    const backend = legacy();
    await objectStorage(db.rpc, backend).put('public/a.webp', new Uint8Array([1]));
    expect(backend.put).toHaveBeenCalled();
  });
  it('records a revoked token as a health problem', async () => {
    const db = fakeDb(connected());
    const revoked = async (): Promise<string> => {
      throw new AppError(503, 'DRIVE_DISCONNECTED');
    };
    const client = new DriveStorageClient(revoked, vi.fn() as unknown as typeof fetch);
    await expect(
      objectStorage(db.rpc, legacy(), () => client).put('public/a.webp', new Uint8Array([1])),
    ).rejects.toMatchObject({ code: 'DRIVE_DISCONNECTED' });
    expect(db.state.health).toEqual([{ error: 'DRIVE_DISCONNECTED' }]);
  });
  it('fails clearly when a Drive object exists but Drive is disconnected', async () => {
    const db = fakeDb(connected({ refresh_token: null }));
    db.objects.set('private/b1/a.webp', {
      path: 'private/b1/a.webp',
      provider: 'drive',
      file_id: 'drive_file_123',
      content_type: 'image/webp',
      size: 1,
      checksum: null,
    });
    await expect(objectStorage(db.rpc, legacy()).get('private/b1/a.webp')).rejects.toMatchObject({
      code: 'DRIVE_DISCONNECTED',
    });
  });
});

describe('completeConnection', () => {
  function google(scope = DRIVE_SCOPE, email = 'melody@gmail.com') {
    const fetches: string[] = [];
    const oauthTransport = vi.fn(async (input: URL | RequestInfo) => {
      fetches.push(String(input));
      if (String(input).includes('/revoke')) return new Response('');
      return Response.json({
        access_token: 'access',
        expires_in: 3600,
        refresh_token: 'refresh-new',
        scope,
      });
    }) as unknown as typeof fetch;
    const driveTransport = vi.fn(async (input: URL | RequestInfo, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/about'))
        return Response.json({
          user: { emailAddress: email },
          storageQuota: { limit: '16106127360', usage: '1000' },
        });
      if (init?.method === 'POST') return Response.json({ id: 'new_root_folder_1' });
      return Response.json({ mimeType: 'application/vnd.google-apps.folder', trashed: false });
    }) as unknown as typeof fetch;
    return { oauth: new GoogleOAuth('id', 'secret', oauthTransport), driveTransport, fetches };
  }
  const input = { code: 'code', verifier: 'verifier', redirect: 'https://x.test/cb' };

  it('stores a sealed token and creates the root folder', async () => {
    const db = fakeDb(null);
    const g = google();
    expect(await completeConnection(db.rpc, input, g.oauth, g.driveTransport)).toBe(
      'melody@gmail.com',
    );
    const saved = db.state.saved as Record<string, string>;
    expect(saved.root_folder_id).toBe('new_root_folder_1');
    expect(saved.refresh_token).not.toContain('refresh-new');
    expect(unseal(saved.refresh_token!, key)).toBe('refresh-new');
  });
  it('refuses when the drive.file permission was unticked', async () => {
    const g = google('openid');
    await expect(
      completeConnection(fakeDb(null).rpc, input, g.oauth, g.driveTransport),
    ).rejects.toMatchObject({ code: 'DRIVE_SCOPE_MISSING' });
    expect(g.fetches.some((f) => f.includes('/revoke'))).toBe(true);
  });
  it('refuses another account while files live on the previous Drive', async () => {
    const db = fakeDb(connected({ refresh_token: null }), 5);
    const g = google(DRIVE_SCOPE, 'someone@gmail.com');
    await expect(
      completeConnection(db.rpc, input, g.oauth, g.driveTransport),
    ).rejects.toMatchObject({ code: 'DRIVE_ACCOUNT_MISMATCH' });
    expect(db.state.saved).toBeNull();
  });
  it('reuses the existing root folder when the same account reconnects', async () => {
    const db = fakeDb(connected({ refresh_token: null }), 5);
    const g = google();
    await completeConnection(db.rpc, input, g.oauth, g.driveTransport);
    expect((db.state.saved as Record<string, string>).root_folder_id).toBe('root_folder_1234');
  });
});
