-- Additive UX upgrade. Existing quotes, sessions and media stay intact.
create schema if not exists extensions;
create extension if not exists unaccent with schema extensions;
alter table public.melody_bookings add column selection_version int not null default 0;
alter table public.melody_content add column draft_revision int not null default 0;
alter table public.melody_revisions add column annotations jsonb not null default '[]';
create table public.melody_proofs (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.melody_bookings,
  photo_id uuid not null references public.melody_photos,
  version int not null check(version>0), path text not null unique,
  created_at timestamptz not null default now(), unique(photo_id,version)
);
alter table public.melody_proofs enable row level security;
revoke all on public.melody_proofs from public,anon,authenticated;
grant all on public.melody_proofs to service_role;

-- Keep the original business rules behind wrappers; browser roles cannot call either.
alter function public.melody_command(text,jsonb,text,uuid) rename to melody_command_v1;
alter function public.melody_read(text,uuid,boolean) rename to melody_read_v1;
revoke all on function public.melody_command_v1(text,jsonb,text,uuid),public.melody_read_v1(text,uuid,boolean) from public,anon,authenticated,service_role;

create function public.melody_command(p_action text,p_data jsonb,p_actor text,p_booking_id uuid default null)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare b melody_bookings; c melody_content; r jsonb; item jsonb; rid uuid; n int;
begin
  if p_action in ('content_save','content_publish') then
    if p_actor not like 'admin:%' then raise exception 'FORBIDDEN'; end if;
    select * into c from melody_content where id for update;
    if (p_data->>'expected_version')::int is distinct from c.draft_revision then raise exception 'VERSION_CONFLICT'; end if;
    if p_action='content_save' then
      -- Published project URLs are permanent. Unpublishing is allowed; reusing an ID with a new URL is not.
      if exists(select 1 from jsonb_array_elements(coalesce(c.published->'projects','[]')) oldp
        join jsonb_array_elements(coalesce(p_data->'content'->'projects','[]')) newp on oldp->>'id'=newp->>'id'
        where oldp->>'slug'<>newp->>'slug') then raise exception 'SLUG_FROZEN'; end if;
      update melody_content set draft=p_data->'content',draft_revision=draft_revision+1,updated_at=now() where id returning draft_revision into n;
      return jsonb_build_object('version',n);
    end if;
    -- The HTTP layer validates this exact revision before reaching here.
    if c.draft is null then raise exception 'DRAFT_REQUIRED'; end if;
    update melody_content set draft=p_data->'content',published=p_data->'content',version=version+1,updated_at=now() where id;
    insert into melody_audit(actor,action) values(p_actor,p_action);
    return jsonb_build_object('version',c.draft_revision);
  end if;
  if p_action in ('selection_save','selection_lock','selection_reopen','photo_remove','proof_add','revision_create') then
    if p_actor<>'client' and p_actor not like 'admin:%' then raise exception 'FORBIDDEN'; end if;
    select * into b from melody_bookings where id=p_booking_id for update;
    if b.id is null then raise exception 'NOT_FOUND'; end if;
    if p_action in ('selection_save','selection_lock') and
      (p_data->>'expected_version')::int is distinct from b.selection_version then raise exception 'VERSION_CONFLICT'; end if;
    if p_action='proof_add' then
      if p_actor not like 'admin:%' then raise exception 'FORBIDDEN'; end if;
      if not exists(select 1 from melody_selections where booking_id=b.id and photo_id=(p_data->>'photo_id')::uuid) then raise exception 'INVALID_PHOTO'; end if;
      select coalesce(max(version),0)+1 into n from melody_proofs where photo_id=(p_data->>'photo_id')::uuid;
      insert into melody_proofs(booking_id,photo_id,version,path) values(b.id,(p_data->>'photo_id')::uuid,n,p_data->>'path') returning id into rid;
      insert into melody_audit(actor,action,booking_id) values(p_actor,p_action,b.id);
      return jsonb_build_object('id',rid,'version',n);
    end if;
    if p_action='revision_create' then
      for item in select * from jsonb_array_elements(coalesce(p_data->'annotations','[]')) loop
        if not exists(select 1 from melody_proofs where booking_id=b.id and id=(item->>'proofId')::uuid) then raise exception 'INVALID_PHOTO'; end if;
      end loop;
      r:=melody_command_v1(p_action,p_data,p_actor,p_booking_id);
      update melody_revisions set annotations=coalesce(p_data->'annotations','[]') where booking_id=b.id and status='open';
      return r;
    end if;
    r:=melody_command_v1(p_action,p_data,p_actor,p_booking_id);
    update melody_bookings set selection_version=selection_version+1 where id=b.id returning selection_version into n;
    return r||jsonb_build_object('version',n);
  end if;
  return melody_command_v1(p_action,p_data,p_actor,p_booking_id);
end $$;

create function public.melody_read(p_scope text,p_booking_id uuid default null,p_admin boolean default false)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r jsonb; begin
  r:=melody_read_v1(p_scope,p_booking_id,p_admin);
  if p_scope='overview' and p_admin then
    r:=r||jsonb_build_object('draft_revision',(select draft_revision from melody_content where id));
  elsif p_scope='booking' then
    r:=r||jsonb_build_object(
      'draft_scope',(select id::text||':'||access_version::text from melody_bookings where id=p_booking_id),
      'proofs',coalesce((select jsonb_agg(to_jsonb(p)-'path' order by p.version desc,p.created_at desc) from melody_proofs p
        join melody_bookings b on b.id=p.booking_id where p.booking_id=p_booking_id and (p_admin or b.status in ('delivered','completed'))),'[]'));
  end if;
  return r;
end $$;

create function public.melody_proof_path(p_id uuid,p_booking_id uuid,p_admin boolean)
returns text language sql security definer set search_path=public,pg_temp as $$
  select p.path from melody_proofs p join melody_bookings b on b.id=p.booking_id
  where p.id=p_id and p.booking_id=p_booking_id and (p_admin or b.status in ('delivered','completed'));
$$;
create function public.melody_search(p_query text) returns jsonb
language sql security definer set search_path=public,extensions,pg_temp as $$
  select coalesce(jsonb_agg(x),'[]') from (
    select 'booking' as kind,b.id,c.name as title,b.code||' · '||b.concept as subtitle
    from melody_bookings b join melody_customers c on c.id=b.customer_id
    where unaccent(lower(c.name||' '||c.contact||' '||b.code||' '||b.concept)) like '%'||unaccent(lower(p_query))||'%'
    union all select 'customer',id,name,contact from melody_customers
    where unaccent(lower(name||' '||contact)) like '%'||unaccent(lower(p_query))||'%'
    union all select 'inquiry',id,name,contact||' · '||concept from melody_requests
    where unaccent(lower(name||' '||contact||' '||concept)) like '%'||unaccent(lower(p_query))||'%'
    limit 20
  ) x;
$$;
revoke all on function public.melody_command(text,jsonb,text,uuid),public.melody_read(text,uuid,boolean),public.melody_proof_path(uuid,uuid,boolean),public.melody_search(text) from public,anon,authenticated;
grant execute on function public.melody_command(text,jsonb,text,uuid),public.melody_read(text,uuid,boolean),public.melody_proof_path(uuid,uuid,boolean),public.melody_search(text) to service_role;
