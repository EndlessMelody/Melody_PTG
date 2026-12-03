// Development-only database. Production cannot enter this module through store().
import { PGlite } from '@electric-sql/pglite';
import { unaccent } from '@electric-sql/pglite/contrib/unaccent';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { AppError, localEnabled, env } from './config';
import { defaultContent } from '../portal/defaults';
let initialization: Promise<PGlite> | undefined;
function localDirectory() {
  const namespace = env('MELODY_LOCAL_NAMESPACE') || 'v1';
  if (!/^[a-z0-9-]{1,64}$/.test(namespace)) throw new AppError(503, 'NOT_CONFIGURED');
  return join(process.cwd(), '.melody-local', namespace);
}
export async function localDatabase() {
  if (!localEnabled()) throw new AppError(503, 'NOT_CONFIGURED');
  initialization ??= (async () => {
    await mkdir(localDirectory(), { recursive: true });
    const db = new PGlite(join(localDirectory(), 'database'), { extensions: { unaccent } });
    const exists = await db.query("select to_regclass('public.melody_content') as name");
    if (!(exists.rows[0] as { name: string | null }).name) {
      await db.exec(
        'create role anon; create role authenticated; create role service_role bypassrls;',
      );
      const migration = await readFile(
        join(process.cwd(), 'supabase/migrations/202611280001_portal.sql'),
        'utf8',
      );
      await db.exec(migration);
      await db.query('update melody_content set draft=$1::jsonb, published=$1::jsonb, version=1', [
        JSON.stringify(defaultContent()),
      ]);
    }
    await db.exec(
      'create table if not exists melody_local_migrations(name text primary key, applied_at timestamptz default now())',
    );
    // 001 was already bootstrapped above (or by an earlier release). 002 configures Supabase Storage only.
    await db.exec(
      "insert into melody_local_migrations(name) values('202611280001_portal.sql'),('202611280002_storage.sql') on conflict do nothing",
    );
    const { readdir } = await import('node:fs/promises');
    for (const name of (await readdir(join(process.cwd(), 'supabase/migrations')))
      .filter((n) => n.endsWith('.sql'))
      .sort()) {
      const applied = await db.query('select 1 from melody_local_migrations where name=$1', [name]);
      if (applied.rows.length) continue;
      const sql = await readFile(join(process.cwd(), 'supabase/migrations', name), 'utf8');
      await db.transaction(async (tx) => {
        await tx.exec(sql);
        await tx.query('insert into melody_local_migrations(name) values($1)', [name]);
      });
    }
    return db;
  })();
  return initialization;
}
export async function localFile(path: string, bytes?: Uint8Array) {
  if (!localEnabled() || !/^(?:private|public)\/[a-zA-Z0-9/-]+\.(?:webp|pdf)$/.test(path))
    throw new AppError(404, 'NOT_FOUND');
  const file = join(localDirectory(), 'media', ...path.split('/'));
  if (bytes) {
    await mkdir(join(file, '..'), { recursive: true });
    await writeFile(file, bytes);
  }
  return bytes || readFile(file);
}
