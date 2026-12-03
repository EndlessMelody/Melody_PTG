import { createClient } from '@supabase/supabase-js';
import { AppError, configured, env, localEnabled } from './config';
import { objectStorage } from './storage';
export interface Credential {
  id: string;
  access_hash: string;
  access_version: number;
}
export interface ClientSession {
  booking_id: string;
  access_version: number;
  expires_at: string;
}
function databaseError(error: { message: string; code?: string }): never {
  const upgrade = error.message.match(/\b(SAMPLE_REQUIRED|OWNER_REQUIRED|UNAUTHORIZED)\b/)?.[1];
  if (upgrade) throw new AppError(upgrade === 'UNAUTHORIZED' ? 401 : 409, upgrade);
  const known = error.message.match(
    /\b(POST_LIMIT|CAMPAIGN_CAPACITY|CAMPAIGN_UNAVAILABLE|INVALID_INPUT|CONSENT_REQUIRED|PUBLICATION_IN_USE|UPLOAD_CONFLICT|VERSION_CONFLICT|SLUG_FROZEN|NOT_FOUND|FORBIDDEN|SCHEDULE_CONFLICT|DATES_REQUIRED|DEPOSIT_REQUIRED|INVALID_TRANSITION|QUOTE_FROZEN|USE_CHANGE_REQUEST|SELECTION_LOCKED|SELECTION_REQUIRED|ALBUM_REQUIRED|INVALID_PHOTO|DELIVERY_REQUIRED|REFUND_EXCEEDS_PAID|REVISION_OPEN|REVISION_LIMIT|CHANGE_OPEN|OVERRIDE_REASON_REQUIRED|DRAFT_REQUIRED)\b/,
  )?.[1];
  if (known) throw new AppError(409, known);
  if (error.code === '23505') throw new AppError(409, 'DUPLICATE');
  if (error.code === '23503')
    throw new AppError(
      409,
      'REFERENCE_IN_USE',
      'Dữ liệu này đang được dùng trong bản duyệt hoặc lịch sử booking nên không thể gỡ.',
    );
  console.error('Melody database operation failed:', error.code || 'unknown');
  throw new AppError(503, 'DATABASE_ERROR', 'Không thể lưu dữ liệu lúc này. Vui lòng thử lại.');
}
export async function store() {
  if (!configured()) throw new AppError(503, 'NOT_CONFIGURED');
  if (localEnabled()) {
    const { localDatabase, localFile } = await import('./local');
    const db = await localDatabase();
    const rpc = async <T>(name: string, args: Record<string, unknown> = {}): Promise<T> => {
      const keys = Object.keys(args);
      if (!/^melody_[a-z_]+$/.test(name) || keys.some((k) => !/^p_[a-z_]+$/.test(k)))
        throw new Error('Invalid RPC');
      try {
        const values = Object.values(args).map((v) =>
          v !== null && typeof v === 'object' ? JSON.stringify(v) : v,
        );
        const r = await db.query<{ result: T }>(
          `select public.${name}(${keys.map((k, i) => `${k} => $${i + 1}`).join(',')}) as result`,
          values,
        );
        return r.rows[0]!.result;
      } catch (e) {
        databaseError(e as Error);
      }
    };
    const files = objectStorage(rpc, {
      name: 'local',
      put: async (path, bytes) => void (await localFile(path, bytes)),
      get: async (path) => ({ bytes: await localFile(path) }),
    });
    return {
      rpc,
      async credential(code: string) {
        return (
          await db.query<Credential>(
            'select id,access_hash,access_version from melody_bookings where code=$1',
            [code],
          )
        ).rows[0];
      },
      async credentialById(id: string) {
        return (
          await db.query<Credential>(
            'select id,access_hash,access_version from melody_bookings where id=$1',
            [id],
          )
        ).rows[0];
      },
      async session(hash: string) {
        return (
          await db.query<ClientSession>(
            'select booking_id,access_version,expires_at from melody_sessions where token_hash=$1 and expires_at>now()',
            [hash],
          )
        ).rows[0];
      },
      async saveSession(hash: string, session: ClientSession) {
        await db.query(
          'insert into melody_sessions(token_hash,booking_id,access_version,expires_at) values($1,$2,$3,$4)',
          [hash, session.booking_id, session.access_version, session.expires_at],
        );
      },
      async deleteSession(hash: string) {
        await db.query('delete from melody_sessions where token_hash=$1', [hash]);
      },
      async upload(path: string, bytes: Uint8Array, contentType = 'image/webp') {
        await files.put(path, bytes, contentType);
      },
      async photoPath(id: string, bookingId: string, admin: boolean) {
        return (
          await db.query<{ path: string }>(
            'select p.path from melody_photos p join melody_bookings b on b.id=p.booking_id where p.id=$1 and p.booking_id=$2 and ($3 or b.album_published)',
            [id, bookingId, admin],
          )
        ).rows[0]?.path;
      },
      media: (path: string) => files.get(path),
    };
  }
  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const rpc = async <T>(name: string, args: Record<string, unknown> = {}): Promise<T> => {
    const { data, error } = await db.rpc(name, args);
    if (error) databaseError(error);
    return data as T;
  };
  const files = objectStorage(rpc, {
    name: 'supabase',
    async put(path, bytes, contentType) {
      const bucket = path.startsWith('public/') ? 'melody-public' : 'melody-private';
      const { error } = await db.storage
        .from(bucket)
        .upload(path, bytes, { contentType, upsert: false });
      if (error) databaseError(error);
    },
    async get(path) {
      if (path.startsWith('public/'))
        return { url: db.storage.from('melody-public').getPublicUrl(path).data.publicUrl };
      const { data, error } = await db.storage.from('melody-private').createSignedUrl(path, 300);
      if (error) databaseError(error);
      return { url: data!.signedUrl };
    },
  });
  return {
    rpc,
    async credential(code: string) {
      const { data, error } = await db
        .from('melody_bookings')
        .select('id,access_hash,access_version')
        .eq('code', code)
        .maybeSingle();
      if (error) databaseError(error);
      return data as Credential | null;
    },
    async credentialById(id: string) {
      const { data, error } = await db
        .from('melody_bookings')
        .select('id,access_hash,access_version')
        .eq('id', id)
        .maybeSingle();
      if (error) databaseError(error);
      return data as Credential | null;
    },
    async session(hash: string) {
      const { data, error } = await db
        .from('melody_sessions')
        .select('booking_id,access_version,expires_at')
        .eq('token_hash', hash)
        .gt('expires_at', new Date().toISOString())
        .maybeSingle();
      if (error) databaseError(error);
      return data as ClientSession | null;
    },
    async saveSession(hash: string, session: ClientSession) {
      const { error } = await db.from('melody_sessions').insert({ token_hash: hash, ...session });
      if (error) databaseError(error);
    },
    async deleteSession(hash: string) {
      const { error } = await db.from('melody_sessions').delete().eq('token_hash', hash);
      if (error) databaseError(error);
    },
    async upload(path: string, bytes: Uint8Array, contentType = 'image/webp') {
      await files.put(path, bytes, contentType);
    },
    async photoPath(id: string, bookingId: string, admin: boolean) {
      let query = db
        .from('melody_photos')
        .select('path,melody_bookings!inner(album_published)')
        .eq('id', id)
        .eq('booking_id', bookingId);
      if (!admin) query = query.eq('melody_bookings.album_published', true);
      const { data, error } = await query.maybeSingle();
      if (error) databaseError(error);
      return data?.path as string | undefined;
    },
    media: (path: string) => files.get(path),
  };
}
