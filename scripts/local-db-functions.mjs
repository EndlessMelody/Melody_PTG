// Local dev only: compares the SQL functions installed in a local PGlite database with what the
// migration files define today, and optionally re-creates the stale ones.
//
//   node scripts/local-db-functions.mjs <database dir>           report only
//   node scripts/local-db-functions.mjs <database dir> --repair  re-create stale functions
//
// A local database is migrated once per file, so if a migration file was edited after it ran,
// the database keeps the old function bodies. Renames (`alter function … rename to …`) are
// followed, so the expected body of e.g. melody_command_v6 is the melody_command that 008 defines.
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { unaccent } from '@electric-sql/pglite/contrib/unaccent';

const [dir, flag] = process.argv.slice(2);
if (!dir || !/(?:^|[\\/])\.melody-local[\\/]|scratchpad|[\\/]tmp[\\/]/i.test(dir))
  throw new Error('Pass a local PGlite database directory (.melody-local/<namespace>/database).');
const repair = flag === '--repair';

/** name → { body, statement } after applying every migration in order. */
const expected = new Map();
const root = 'supabase/migrations';
for (const file of (await readdir(root)).filter((f) => f.endsWith('.sql')).sort()) {
  const sql = await readFile(join(root, file), 'utf8');
  const pattern =
    /alter function public\.(\w+)\([^)]*\) rename to (\w+)\s*;|create (?:or replace )?function public\.(\w+)\s*\(/gi;
  let match;
  while ((match = pattern.exec(sql))) {
    if (match[1]) {
      const entry = expected.get(match[1]);
      expected.delete(match[1]);
      if (entry) expected.set(match[2], entry);
      continue;
    }
    const start = match.index;
    const open = /\$(\w*)\$/g;
    open.lastIndex = start;
    const tag = open.exec(sql);
    const close = sql.indexOf(tag[0], tag.index + tag[0].length);
    const end = sql.indexOf(';', close);
    expected.set(match[3], {
      file,
      body: sql.slice(tag.index + tag[0].length, close),
      statement: sql.slice(start, end + 1),
    });
  }
}

const db = new PGlite(dir, { extensions: { unaccent } });
const installed = (
  await db.query(
    `select p.proname as name, p.prosrc as body, count(*) over (partition by p.proname) as overloads
     from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public'`,
  )
).rows;
const normal = (s) => s.replace(/\r\n/g, '\n').trim();
const stale = [];
for (const fn of installed) {
  const want = expected.get(fn.name);
  if (!want) continue;
  if (Number(fn.overloads) > 1) {
    console.log(`? ${fn.name}: overloaded, skipped`);
    continue;
  }
  if (normal(fn.body) !== normal(want.body)) stale.push({ name: fn.name, ...want });
}
const missing = [...expected.keys()].filter((name) => !installed.some((f) => f.name === name));
console.log(`${installed.length} public functions, ${expected.size} defined by migrations.`);
for (const s of stale) console.log(`✗ stale: ${s.name} (defined in ${s.file})`);
for (const m of missing) console.log(`✗ missing: ${m}`);
if (!stale.length && !missing.length) console.log('✓ every function matches the migrations');

// Constraint drift from the same edited migration (008): these foreign keys gained
// `on delete cascade` after some local databases had already run it.
const cascades = [
  ['melody_photo_progress', 'melody_photo_progress_photo_id_fkey'],
  ['melody_companion_votes', 'melody_companion_votes_photo_id_fkey'],
];
const drifted = [];
for (const [table, name] of cascades) {
  const row = (
    await db.query(
      `select pg_get_constraintdef(oid) as def from pg_constraint where conname=$1 and conrelid=to_regclass($2)`,
      [name, `public.${table}`],
    )
  ).rows[0];
  if (row && !/on delete cascade/i.test(row.def)) {
    drifted.push([table, name]);
    console.log(`✗ ${table}.${name}: missing ON DELETE CASCADE`);
  }
}

if (repair && (stale.length || drifted.length)) {
  await db.transaction(async (tx) => {
    for (const [table, name] of drifted) {
      await tx.exec(
        `alter table public.${table} drop constraint ${name}, add constraint ${name} foreign key (photo_id) references public.melody_photos(id) on delete cascade;`,
      );
      console.log(`↻ repaired ${table}.${name}`);
    }
    for (const s of stale) {
      // Re-create under the function's current (possibly renamed) name, keeping its grants.
      const statement = s.statement.replace(
        /create (?:or replace )?function public\.\w+\s*\(/i,
        `create or replace function public.${s.name}(`,
      );
      await tx.exec(statement);
      console.log(`↻ repaired ${s.name}`);
    }
  });
}
await db.close();
