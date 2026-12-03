-- Backend phase B1–B2: object storage catalogue and the owner's Google Drive connection.
-- Existing tables keep their logical `path` columns. melody_storage_objects maps a path to where
-- the bytes really live; a path with no row is a legacy Supabase Storage object (or a local file).
create table public.melody_storage_objects(
  path text primary key check(path ~ '^(private|public)/[a-zA-Z0-9/-]+\.(webp|pdf)$'),
  provider text not null check(provider in ('drive','supabase','local')),
  file_id text check(file_id is null or file_id ~ '^[\w-]{10,200}$'),
  content_type text not null check(content_type in ('image/webp','application/pdf')),
  size bigint not null check(size>0),
  checksum text,
  created_at timestamptz not null default now(),
  check((provider='drive')=(file_id is not null))
);
-- Single row: the owner's Drive. The refresh token is AES-256-GCM sealed by the server
-- (MELODY_TOKEN_KEY); the database never sees it in clear text. Disconnecting clears the token
-- but keeps the account and folder, so a different Google account cannot orphan stored files.
create table public.melody_drive_connection(
  id int primary key default 1 check(id=1),
  account_email text not null,
  refresh_token text,
  scope text not null,
  root_folder_id text not null check(root_folder_id ~ '^[\w-]{10,200}$'),
  write_enabled boolean not null default true,
  quota_limit bigint, quota_usage bigint,
  last_error text, last_checked_at timestamptz,
  connected_at timestamptz not null default now()
);
do $$ declare t text; begin
  foreach t in array array['storage_objects','drive_connection'] loop
    execute format('alter table public.melody_%I enable row level security',t);
    execute format('revoke all on public.melody_%I from public,anon,authenticated',t);
    execute format('grant all on public.melody_%I to service_role',t);
  end loop;
end $$;

create function public.melody_storage(p_action text,p_data jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare r jsonb; begin
  case p_action
    when 'find' then
      select to_jsonb(o) into r from melody_storage_objects o where o.path=p_data->>'path';
    when 'record' then
      insert into melody_storage_objects(path,provider,file_id,content_type,size,checksum)
      values(p_data->>'path',p_data->>'provider',nullif(p_data->>'file_id',''),p_data->>'content_type',
        (p_data->>'size')::bigint,nullif(p_data->>'checksum',''))
      returning to_jsonb(melody_storage_objects.*) into r;
    when 'connection' then
      select to_jsonb(c) into r from melody_drive_connection c where id=1;
    when 'connect' then
      insert into melody_drive_connection(id,account_email,refresh_token,scope,root_folder_id,quota_limit,quota_usage,last_checked_at)
      values(1,p_data->>'account_email',p_data->>'refresh_token',p_data->>'scope',p_data->>'root_folder_id',
        nullif(p_data->>'quota_limit','')::bigint,nullif(p_data->>'quota_usage','')::bigint,now())
      on conflict(id) do update set account_email=excluded.account_email,refresh_token=excluded.refresh_token,
        scope=excluded.scope,root_folder_id=excluded.root_folder_id,quota_limit=excluded.quota_limit,
        quota_usage=excluded.quota_usage,write_enabled=true,last_error=null,last_checked_at=now(),connected_at=now();
      r:='{}'::jsonb;
    when 'disconnect' then
      update melody_drive_connection set refresh_token=null,write_enabled=false,last_checked_at=now() where id=1;
      r:='{}'::jsonb;
    when 'set_write' then
      update melody_drive_connection set write_enabled=(p_data->>'enabled')::boolean where id=1 and refresh_token is not null;
      if not found then raise exception 'NOT_FOUND'; end if;
      r:='{}'::jsonb;
    when 'health' then
      update melody_drive_connection set last_error=nullif(p_data->>'error',''),last_checked_at=now(),
        quota_limit=coalesce(nullif(p_data->>'quota_limit','')::bigint,quota_limit),
        quota_usage=coalesce(nullif(p_data->>'quota_usage','')::bigint,quota_usage)
      where id=1;
      r:='{}'::jsonb;
    when 'stats' then
      select jsonb_build_object(
        'drive',(select count(*) from melody_storage_objects where provider='drive'),
        'drive_bytes',(select coalesce(sum(size),0) from melody_storage_objects where provider='drive'),
        'legacy',(select count(*) from (
          select path from melody_photos union all select path from melody_proofs
          union all select path from melody_attachments
          union all select 'public/'||id::text||'.webp' from melody_public_assets) p
          where not exists(select 1 from melody_storage_objects o where o.path=p.path and o.provider='drive'))
      ) into r;
    else raise exception 'INVALID_INPUT';
  end case;
  return r;
end $$;
revoke all on function public.melody_storage(text,jsonb) from public,anon,authenticated;
grant execute on function public.melody_storage(text,jsonb) to service_role;
