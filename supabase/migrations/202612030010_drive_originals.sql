-- Backend phase B3: full-resolution originals uploaded by the browser straight to Google Drive.
-- The small WebP preview keeps its existing `path`; the original is linked through `original_path`.
alter table public.melody_storage_objects drop constraint melody_storage_objects_path_check;
alter table public.melody_storage_objects add constraint melody_storage_objects_path_check
  check(path ~ '^(private|public)/[a-zA-Z0-9/-]+\.(webp|pdf|jpg|png|avif)$');
alter table public.melody_storage_objects drop constraint melody_storage_objects_content_type_check;
alter table public.melody_storage_objects add constraint melody_storage_objects_content_type_check
  check(content_type in ('image/webp','application/pdf','image/jpeg','image/png','image/avif'));

alter table public.melody_photos add column original_path text unique;
alter table public.melody_proofs add column original_path text unique;

-- A started resumable upload. The browser holds Google's session URL; the server only trusts a
-- Drive file whose appProperties carry this id, whose size matches and that sits in Melody's folder.
create table public.melody_uploads(
  id uuid primary key,
  booking_id uuid not null references public.melody_bookings,
  target text not null check(target in ('photo','proof')),
  target_id uuid not null,
  path text not null unique check(path ~ '^private/[a-f0-9-]{36}/originals/[a-f0-9-]{36}\.(jpg|png|webp|avif)$'),
  filename text not null check(length(filename) between 1 and 255),
  content_type text not null check(content_type in ('image/jpeg','image/png','image/webp','image/avif')),
  size bigint not null check(size>0 and size<=200000000),
  file_id text check(file_id is null or file_id ~ '^[\w-]{10,200}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now()+interval '1 day',
  completed_at timestamptz
);
create index melody_uploads_target on public.melody_uploads(target,target_id);
alter table public.melody_uploads enable row level security;
revoke all on public.melody_uploads from public,anon,authenticated;
grant all on public.melody_uploads to service_role;

create function public.melody_original(p_action text,p_data jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare r jsonb; u melody_uploads; bid uuid:=(p_data->>'booking_id')::uuid; tid uuid:=(p_data->>'target_id')::uuid; existing text; begin
  case p_action
    when 'start' then
      if p_data->>'target'='photo' then
        select original_path into existing from melody_photos where id=tid and booking_id=bid for update;
      elsif p_data->>'target'='proof' then
        select original_path into existing from melody_proofs where id=tid and booking_id=bid for update;
      else raise exception 'INVALID_INPUT'; end if;
      if not found then raise exception 'NOT_FOUND'; end if;
      if existing is not null then raise exception 'DUPLICATE'; end if;
      -- A retry replaces an unfinished upload for the same photo.
      delete from melody_uploads where target=p_data->>'target' and target_id=tid and completed_at is null;
      insert into melody_uploads(id,booking_id,target,target_id,path,filename,content_type,size)
      values((p_data->>'id')::uuid,bid,p_data->>'target',tid,p_data->>'path',p_data->>'filename',
        p_data->>'content_type',(p_data->>'size')::bigint)
      returning to_jsonb(melody_uploads.*) into r;
    when 'get' then
      select to_jsonb(x) into r from melody_uploads x where id=(p_data->>'id')::uuid and booking_id=bid;
    when 'finish' then
      select * into u from melody_uploads where id=(p_data->>'id')::uuid and booking_id=bid for update;
      if u.id is null then raise exception 'NOT_FOUND'; end if;
      if u.completed_at is not null then return jsonb_build_object('path',u.path,'duplicate',true); end if;
      if u.expires_at<=now() then raise exception 'UPLOAD_CONFLICT'; end if;
      insert into melody_storage_objects(path,provider,file_id,content_type,size,checksum)
      values(u.path,'drive',p_data->>'file_id',u.content_type,u.size,nullif(p_data->>'checksum',''));
      if u.target='photo' then
        update melody_photos set original_path=u.path where id=u.target_id and original_path is null;
      else
        update melody_proofs set original_path=u.path where id=u.target_id and original_path is null;
      end if;
      if not found then raise exception 'DUPLICATE'; end if;
      update melody_uploads set completed_at=now(),file_id=p_data->>'file_id' where id=u.id;
      insert into melody_audit(actor,action,booking_id) values(coalesce(p_data->>'actor','admin'),'original_add',u.booking_id);
      r:=jsonb_build_object('path',u.path);
    when 'file' then
      select jsonb_build_object('file_id',o.file_id,'size',o.size) into r
      from melody_storage_objects o
      where o.provider='drive' and o.path=(case p_data->>'target'
        when 'photo' then (select original_path from melody_photos where id=tid and booking_id=bid)
        when 'proof' then (select original_path from melody_proofs where id=tid and booking_id=bid) end);
    else raise exception 'INVALID_INPUT';
  end case;
  return r;
end $$;
revoke all on function public.melody_original(text,jsonb) from public,anon,authenticated;
grant execute on function public.melody_original(text,jsonb) to service_role;
