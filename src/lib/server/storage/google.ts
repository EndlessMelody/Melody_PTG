import { createHash, randomBytes } from 'node:crypto';
import { AppError, env } from '../config';
import { tokenKey } from './seal';

/** Only files this app creates. Non-sensitive scope: no Google security review needed. */
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
export const ROOT_FOLDER_NAME = 'Melody Studio';
const FOLDER = 'application/vnd.google-apps.folder';
const validId = /^[\w-]{10,200}$/;

export const googleConfigured = () =>
  !!(env('MELODY_GOOGLE_CLIENT_ID') && env('MELODY_GOOGLE_CLIENT_SECRET') && tokenKey());

/** The redirect must match the OAuth client exactly; preview deployments use the portal origin. */
export function redirectUri(origin: string) {
  return (
    env('MELODY_GOOGLE_REDIRECT_URI') ||
    new URL('/api/admin/drive-storage/callback', env('MELODY_PORTAL_ORIGIN') || origin).href
  );
}

export function pkce() {
  const verifier = randomBytes(48).toString('base64url');
  return {
    state: randomBytes(24).toString('base64url'),
    verifier,
    challenge: createHash('sha256').update(verifier).digest('base64url'),
  };
}

export function authorizationUrl(input: { state: string; challenge: string; redirect: string }) {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: env('MELODY_GOOGLE_CLIENT_ID'),
    redirect_uri: input.redirect,
    response_type: 'code',
    scope: DRIVE_SCOPE,
    // offline + consent: Google returns a refresh token on every connect, not only the first.
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'false',
    state: input.state,
    code_challenge: input.challenge,
    code_challenge_method: 'S256',
  }).toString();
  return url.href;
}

export interface TokenGrant {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  scope?: string;
}
export interface DriveAbout {
  email: string;
  limit?: number;
  usage?: number;
}
export interface DriveListItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  properties?: Record<string, string>;
}
export interface DriveObject {
  id: string;
  size?: string;
  md5Checksum?: string;
}

const disconnected = () =>
  new AppError(
    503,
    'DRIVE_DISCONNECTED',
    'Google Drive đã ngắt kết nối hoặc bị thu hồi quyền. Hãy kết nối lại Drive trong Cài đặt.',
  );
const unavailable = (status: number) =>
  new AppError(
    status === 429 || status === 403 ? 429 : 503,
    'DRIVE_UNAVAILABLE',
    status === 429 || status === 403
      ? 'Google Drive đang giới hạn tốc độ. Vui lòng thử lại sau ít phút.'
      : 'Google Drive chưa phản hồi. Vui lòng thử lại.',
  );

/** OAuth token endpoints. Transport is injectable so tests never call Google. */
export class GoogleOAuth {
  constructor(
    private clientId = env('MELODY_GOOGLE_CLIENT_ID'),
    private clientSecret = env('MELODY_GOOGLE_CLIENT_SECRET'),
    private transport: typeof fetch = fetch,
  ) {}
  private async token(params: Record<string, string>): Promise<TokenGrant> {
    const response = await this.transport('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: this.clientId,
        client_secret: this.clientSecret,
        ...params,
      }),
      signal: AbortSignal.timeout(15000),
    });
    const data = (await response.json().catch(() => ({}))) as TokenGrant & { error?: string };
    if (!response.ok || !data.access_token) {
      if (data.error === 'invalid_grant') throw disconnected();
      throw new AppError(
        502,
        'GOOGLE_AUTH_FAILED',
        'Google chưa xác nhận kết nối. Vui lòng thử lại.',
      );
    }
    return data;
  }
  exchange(code: string, verifier: string, redirect: string) {
    return this.token({
      grant_type: 'authorization_code',
      code,
      code_verifier: verifier,
      redirect_uri: redirect,
    });
  }
  refresh(refreshToken: string) {
    return this.token({ grant_type: 'refresh_token', refresh_token: refreshToken });
  }
  async revoke(token: string) {
    await this.transport('https://oauth2.googleapis.com/revoke', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token }),
      signal: AbortSignal.timeout(10000),
    }).catch(() => undefined);
  }
}

/** Drive v3 client for app-created files, authorised by a bearer token provider. */
export class DriveStorageClient {
  private folders = new Map<string, Promise<string>>();
  constructor(
    private accessToken: () => Promise<string>,
    private transport: typeof fetch = fetch,
  ) {}
  private async call(url: string, init: RequestInit = {}, timeout = 20000) {
    const response = await this.transport(url, {
      ...init,
      headers: {
        ...(init.headers as Record<string, string>),
        Authorization: `Bearer ${await this.accessToken()}`,
      },
      signal: AbortSignal.timeout(timeout),
    });
    if (response.status === 401) throw disconnected();
    if (response.status === 404) throw new AppError(404, 'NOT_FOUND');
    if (!response.ok) {
      const reason = (
        (await response.json().catch(() => ({}))) as { error?: { errors?: { reason?: string }[] } }
      ).error?.errors?.[0]?.reason;
      if (reason === 'storageQuotaExceeded')
        throw new AppError(
          507,
          'DRIVE_FULL',
          'Google Drive đã hết dung lượng. Hãy giải phóng dung lượng hoặc nâng gói Google One rồi thử lại.',
        );
      throw unavailable(
        response.status === 403 && !/rateLimit|RateLimit/.test(reason || '')
          ? 503
          : response.status,
      );
    }
    return response;
  }
  async about(): Promise<DriveAbout> {
    const r = await this.call(
      'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress),storageQuota(limit,usage)',
    );
    const data = (await r.json()) as {
      user?: { emailAddress?: string };
      storageQuota?: { limit?: string; usage?: string };
    };
    if (!data.user?.emailAddress) throw new AppError(502, 'GOOGLE_AUTH_FAILED');
    const n = (v?: string) => (v && /^\d+$/.test(v) ? Number(v) : undefined);
    return {
      email: data.user.emailAddress.toLowerCase(),
      limit: n(data.storageQuota?.limit),
      usage: n(data.storageQuota?.usage),
    };
  }
  /** True when the folder still exists, is not trashed and this app can see it. */
  async folderUsable(id: string) {
    if (!validId.test(id)) return false;
    try {
      const r = await this.call(
        `https://www.googleapis.com/drive/v3/files/${id}?fields=id,mimeType,trashed`,
      );
      const data = (await r.json()) as { mimeType?: string; trashed?: boolean };
      return data.mimeType === FOLDER && !data.trashed;
    } catch (e) {
      if (e instanceof AppError && e.code === 'NOT_FOUND') return false;
      throw e;
    }
  }
  async createFolder(name: string, parent?: string) {
    const r = await this.call('https://www.googleapis.com/drive/v3/files?fields=id', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, mimeType: FOLDER, ...(parent ? { parents: [parent] } : {}) }),
    });
    const { id } = (await r.json()) as { id?: string };
    if (!id || !validId.test(id)) throw unavailable(502);
    return id;
  }
  /** Lets anyone with the link view this file or folder (and, for a folder, what is inside). */
  async shareWithAnyone(id: string) {
    if (!validId.test(id)) throw new AppError(404, 'NOT_FOUND');
    await this.call(`https://www.googleapis.com/drive/v3/files/${id}/permissions?fields=id`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'reader', type: 'anyone', allowFileDiscovery: false }),
    });
  }
  /** Finds an app-created folder by name; `root` means the top of My Drive. */
  async findFolder(name: string, parent: string) {
    const q = `name = '${name.replace(/['\\]/g, '\\$&')}' and '${parent}' in parents and mimeType = '${FOLDER}' and trashed = false`;
    const r = await this.call(
      `https://www.googleapis.com/drive/v3/files?${new URLSearchParams({ q, fields: 'files(id)', pageSize: '1', orderBy: 'createdTime' })}`,
    );
    return ((await r.json()) as { files?: { id: string }[] }).files?.[0]?.id;
  }
  /** Resolves a folder chain under root, creating missing folders. Memoised per process. */
  folder(root: string, names: string[]): Promise<string> {
    if (!names.length) return Promise.resolve(root);
    const key = `${root}/${names.join('/')}`;
    let pending = this.folders.get(key);
    if (!pending) {
      pending = (async () => {
        const parent = await this.folder(root, names.slice(0, -1));
        const name = names.at(-1)!;
        return (await this.findFolder(name, parent)) || this.createFolder(name, parent);
      })();
      pending.catch(() => this.folders.delete(key));
      this.folders.set(key, pending);
    }
    return pending;
  }
  async upload(
    parent: string,
    name: string,
    bytes: Uint8Array,
    contentType: string,
  ): Promise<DriveObject> {
    const boundary = `melody${randomBytes(12).toString('hex')}`;
    const head = Buffer.from(
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, parents: [parent] })}\r\n--${boundary}\r\nContent-Type: ${contentType}\r\n\r\n`,
    );
    const body = Buffer.concat([head, Buffer.from(bytes), Buffer.from(`\r\n--${boundary}--`)]);
    const r = await this.call(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,size,md5Checksum',
      {
        method: 'POST',
        headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
        body,
      },
      60000,
    );
    const data = (await r.json()) as DriveObject;
    if (!data.id || !validId.test(data.id)) throw unavailable(502);
    return data;
  }
  /**
   * Opens a resumable upload session. The browser then sends the bytes straight to Google, so
   * large originals never pass through a Vercel function (4.5 MB body limit). `origin` must be
   * the page origin: Google only answers the browser's cross-origin PUTs for that origin.
   */
  async startResumable(input: {
    parent: string;
    name: string;
    contentType: string;
    size: number;
    origin: string;
    appProperties: Record<string, string>;
    /** Public custom properties: readable by the website's API key (e.g. melodyFocus). */
    properties?: Record<string, string>;
  }) {
    const r = await this.call(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,size,md5Checksum',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=UTF-8',
          'X-Upload-Content-Type': input.contentType,
          'X-Upload-Content-Length': String(input.size),
          Origin: input.origin,
        },
        body: JSON.stringify({
          name: input.name,
          mimeType: input.contentType,
          parents: [input.parent],
          appProperties: input.appProperties,
          ...(input.properties ? { properties: input.properties } : {}),
        }),
      },
    );
    const location = r.headers.get('location');
    if (!location || !location.startsWith('https://www.googleapis.com/upload/drive/v3/files'))
      throw unavailable(502);
    return location;
  }
  /** Files directly inside a folder that this app can see (drive.file: the ones it created). */
  async listFiles(parent: string) {
    if (!validId.test(parent)) throw new AppError(404, 'NOT_FOUND');
    const q = `'${parent}' in parents and trashed = false`;
    const r = await this.call(
      `https://www.googleapis.com/drive/v3/files?${new URLSearchParams({ q, fields: 'files(id,name,mimeType,modifiedTime,properties)', pageSize: '1000' })}`,
    );
    return ((await r.json()) as { files?: DriveListItem[] }).files || [];
  }
  /** Renames, moves or sets public properties on an app-created file. */
  async updateFile(
    id: string,
    change: {
      name?: string;
      properties?: Record<string, string | null>;
      addParents?: string;
      removeParents?: string;
    },
  ) {
    if (!validId.test(id)) throw new AppError(404, 'NOT_FOUND');
    const params = new URLSearchParams({ fields: 'id' });
    if (change.addParents) params.set('addParents', change.addParents);
    if (change.removeParents) params.set('removeParents', change.removeParents);
    const body: Record<string, unknown> = {};
    if (change.name) body.name = change.name;
    if (change.properties) body.properties = change.properties;
    await this.call(`https://www.googleapis.com/drive/v3/files/${id}?${params}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  }
  async metadata(id: string) {
    if (!validId.test(id)) throw new AppError(404, 'NOT_FOUND');
    const r = await this.call(
      `https://www.googleapis.com/drive/v3/files/${id}?fields=id,name,size,mimeType,md5Checksum,trashed,parents,appProperties,properties`,
    );
    return (await r.json()) as {
      id: string;
      size?: string;
      mimeType?: string;
      md5Checksum?: string;
      trashed?: boolean;
      name?: string;
      parents?: string[];
      appProperties?: Record<string, string>;
      properties?: Record<string, string>;
    };
  }
  /** First bytes of a file, to check its real type without downloading it. */
  async head(id: string, length = 32) {
    if (!validId.test(id)) throw new AppError(404, 'NOT_FOUND');
    const r = await this.call(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`, {
      headers: { Range: `bytes=0-${length - 1}` },
    });
    return Buffer.from(await r.arrayBuffer()).subarray(0, length);
  }
  async download(id: string, max = 25000000) {
    if (!validId.test(id)) throw new AppError(404, 'NOT_FOUND');
    const r = await this.call(
      `https://www.googleapis.com/drive/v3/files/${id}?alt=media`,
      {},
      30000,
    );
    if (Number(r.headers.get('content-length') || 0) > max) throw new AppError(413, 'TOO_LARGE');
    const reader = r.body?.getReader();
    if (!reader) throw unavailable(502);
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > max) {
        await reader.cancel();
        throw new AppError(413, 'TOO_LARGE');
      }
      chunks.push(value);
    }
    return Buffer.concat(chunks);
  }
}
