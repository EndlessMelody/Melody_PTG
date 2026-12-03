-- Journey v3. Additive migration; existing financial/scheduling rules remain in v2/v1.
alter table public.melody_requests add column moodboard jsonb not null default '{"items":[],"note":""}';
alter table public.melody_bookings
  add column moodboard jsonb not null default '{"items":[],"note":""}',
  add column favorites_version int not null default 0,
  add column session_note text not null default '',
  add column session_checklist jsonb not null default '[]',
  add column delivery_title text not null default '',
  add column delivery_note text not null default '',
  add column delivery_cover uuid references public.melody_proofs;
alter table public.melody_proofs
  add column change_note text not null default '',
  add column request_key uuid,
  add column fingerprint text not null default '';
create unique index melody_proof_request on public.melody_proofs(booking_id,request_key) where request_key is not null;
create table public.melody_favorites (
  booking_id uuid not null references public.melody_bookings,
  photo_id uuid not null references public.melody_photos on delete cascade,
  primary key(booking_id,photo_id)
);
create table public.melody_retouch_tasks (
  booking_id uuid not null references public.melody_bookings,
  photo_id uuid primary key references public.melody_photos,
  status text not null default 'todo' check(status in ('todo','in_progress','waiting','done')),
  note text not null default '', version int not null default 1, updated_at timestamptz not null default now()
);
create table public.melody_feedback (
  id uuid primary key default gen_random_uuid(),booking_id uuid not null references public.melody_bookings,
  body text not null,response text not null default '',request_key uuid not null,
  created_at timestamptz not null default now(),unique(booking_id,request_key)
);
create table public.melody_consents (
  id uuid primary key default gen_random_uuid(),booking_id uuid not null references public.melody_bookings,
  proof_id uuid not null references public.melody_proofs,credit text not null default '',
  status text not null check(status in ('pending','approved','declined','withdrawal_pending','withdrawn')),
  version int not null default 1,response text not null default '',created_at timestamptz not null default now(),
  unique(booking_id,proof_id)
);
create table public.melody_consent_events (
  id uuid primary key default gen_random_uuid(),consent_id uuid not null references public.melody_consents,
  version int not null,actor text not null,status text not null,credit text not null,created_at timestamptz not null default now()
);
create table public.melody_public_assets (
  id uuid primary key,consent_id uuid not null references public.melody_consents,
  url text not null unique,filename text not null,credit text not null,created_at timestamptz not null default now()
);
create table public.melody_payment_notices (
  id uuid primary key default gen_random_uuid(),booking_id uuid not null references public.melody_bookings,
  status text not null default 'pending' check(status in ('pending','verified','rejected')),
  payment_id uuid references public.melody_payments,reason text not null default '',created_at timestamptz not null default now()
);
create unique index melody_one_pending_notice on public.melody_payment_notices(booking_id) where status='pending';
create table public.melody_conversation_resolutions (
  booking_id uuid primary key references public.melody_bookings,resolved_until timestamptz not null,note text not null
);
create table public.melody_content_history (
  id uuid primary key default gen_random_uuid(),content jsonb not null,reason text not null,actor text not null,
  created_at timestamptz not null default now()
);
-- Recover the most recent historical notice from structured audit events, not notification text.
insert into public.melody_payment_notices(id,booking_id,status,payment_id,created_at)
select a.id,a.booking_id,case when p.id is null then 'pending' else 'verified' end,p.id,a.created_at
from (select distinct on(booking_id) id,booking_id,created_at from public.melody_audit
  where action='payment_notice' and booking_id is not null order by booking_id,created_at desc) a
left join lateral(select id from public.melody_payments where booking_id=a.booking_id and kind='payment' and created_at>=a.created_at order by created_at limit 1) p on true;
do $$ declare t text; begin
  foreach t in array array['favorites','retouch_tasks','feedback','consents','consent_events','public_assets','payment_notices','conversation_resolutions','content_history'] loop
    execute format('alter table public.melody_%I enable row level security',t);
    execute format('revoke all on public.melody_%I from public,anon,authenticated',t);
    execute format('grant all on public.melody_%I to service_role',t);
  end loop;
end $$;

create function public.melody_snapshot(p_content jsonb,p_reason text,p_actor text) returns void
language plpgsql security definer set search_path=public,pg_temp as $$ begin
  if p_content is null then return; end if;
  insert into melody_content_history(content,reason,actor) values(p_content,p_reason,p_actor);
  delete from melody_content_history where created_at<now()-interval '90 days'
    or id in(select id from melody_content_history order by created_at desc,id desc offset 50);
end $$;
create function public.melody_check_public_rights(p_content jsonb) returns void
language plpgsql security definer set search_path=public,pg_temp as $$ begin
  -- Coordinate with consent changes so a concurrent withdrawal cannot race publication.
  perform 1 from melody_consents where id in(select consent_id from melody_public_assets where position(url in p_content::text)>0) order by id for update;
  if exists(select 1 from melody_public_assets a join melody_consents c on c.id=a.consent_id
    where c.status<>'approved' and position(a.url in p_content::text)>0) then raise exception 'CONSENT_REQUIRED'; end if;
end $$;
alter function public.melody_command(text,jsonb,text,uuid) rename to melody_command_v2;
alter function public.melody_read(text,uuid,boolean) rename to melody_read_v2;
revoke all on function public.melody_command_v2(text,jsonb,text,uuid),public.melody_read_v2(text,uuid,boolean) from public,anon,authenticated,service_role;

create function public.melody_command(p_action text,p_data jsonb,p_actor text,p_booking_id uuid default null)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare b melody_bookings; c melody_content; co melody_consents; task melody_retouch_tasks; result jsonb; rid uuid; n int; content jsonb; st text;
  admin boolean:=p_actor like 'admin:%';
begin
  if p_actor='public' and p_action='request_create' then
    perform pg_advisory_xact_lock(hashtextextended(p_data->>'request_key',0));
    if exists(select 1 from melody_requests where request_key=(p_data->>'request_key')::uuid) then
      return melody_command_v2(p_action,p_data,p_actor,p_booking_id);
    end if;
    result:=melody_command_v2(p_action,p_data,p_actor,p_booking_id);
    if result->>'id' is not null then update melody_requests set moodboard=coalesce(p_data->'moodboard','{"items":[],"note":""}') where id=(result->>'id')::uuid; end if;
    return result;
  end if;
  if not admin and p_actor<>'client' then raise exception 'FORBIDDEN'; end if;
  if not admin and p_action not in ('favorites_save','feedback_create','consent_save','message','checklist','selection_save','selection_lock','revision_create','change_create','payment_notice','notifications_read') then raise exception 'FORBIDDEN'; end if;
  if p_action in ('content_save','content_publish','content_restore') then
    if not admin then raise exception 'FORBIDDEN'; end if;
    select * into c from melody_content where id for update;
    if (p_data->>'expected_version')::int is distinct from c.draft_revision then raise exception 'VERSION_CONFLICT'; end if;
    if p_action='content_restore' then
      select h.content into content from melody_content_history h where h.id=(p_data->>'id')::uuid and h.created_at>=now()-interval '90 days';
      if content is null then raise exception 'NOT_FOUND'; end if;
      -- Permanent project URLs must survive restoration of a pre-publication draft.
      if content ? 'projects' then
        content:=jsonb_set(content,'{projects}',coalesce((select jsonb_agg(case when u.slug is null then p else p||jsonb_build_object('slug',u.slug) end)
          from jsonb_array_elements(content->'projects') p left join melody_project_urls u on u.id=(p->>'id')::uuid),'[]'));
      end if;
      perform melody_snapshot(c.draft,'before_restore',p_actor);
      result:=melody_command_v2('content_save',jsonb_build_object('content',content,'expected_version',c.draft_revision),p_actor,null);
      insert into melody_audit(actor,action) values(p_actor,p_action);return result;
    end if;
    if p_action='content_publish' then
      perform melody_check_public_rights(p_data->'content');
      perform melody_snapshot(c.draft,'publish',p_actor);
    elsif c.draft is distinct from p_data->'content' and not exists(select 1 from melody_content_history where created_at>now()-interval '5 minutes') then
      perform melody_snapshot(c.draft,'autosave',p_actor);
    end if;
    return melody_command_v2(p_action,p_data,p_actor,p_booking_id);
  end if;
  if p_booking_id is not null then
    select * into b from melody_bookings where id=p_booking_id for update;
    if b.id is null then raise exception 'NOT_FOUND'; end if;
  elsif p_action not in ('booking_create','request_update','customer_update','block_create','block_remove','notifications_read') then raise exception 'FORBIDDEN'; end if;
  case p_action
  when 'notifications_read' then
    if admin then update melody_notifications n set read_admin=now() where n.audience in ('admin','both') and (p_booking_id is null or n.booking_id=p_booking_id);
    else update melody_notifications n set read_client=now() where n.booking_id=b.id and n.audience in ('client','both'); end if;
  when 'favorites_save' then
    if b.selection_locked or not b.album_published or b.status<>'selecting' then raise exception 'SELECTION_LOCKED'; end if;
    if (p_data->>'expected_version')::int is distinct from b.favorites_version then raise exception 'VERSION_CONFLICT'; end if;
    if exists(select 1 from jsonb_array_elements_text(p_data->'photos') x where not exists(select 1 from melody_photos where id=x::uuid and booking_id=b.id)) then raise exception 'INVALID_PHOTO'; end if;
    delete from melody_favorites where booking_id=b.id;
    insert into melody_favorites(booking_id,photo_id) select b.id,x::uuid from jsonb_array_elements_text(p_data->'photos') x;
    update melody_bookings set favorites_version=favorites_version+1 where id=b.id returning favorites_version into n;
    return jsonb_build_object('version',n);
  when 'retouch_task_save' then
    if not admin then raise exception 'FORBIDDEN'; end if;
    if not exists(select 1 from melody_selections where booking_id=b.id and photo_id=(p_data->>'photo_id')::uuid) then raise exception 'INVALID_PHOTO'; end if;
    select * into task from melody_retouch_tasks where photo_id=(p_data->>'photo_id')::uuid;
    if (p_data->>'expected_version')::int is distinct from coalesce(task.version,0) then raise exception 'VERSION_CONFLICT'; end if;
    insert into melody_retouch_tasks(booking_id,photo_id,status,note) values(b.id,(p_data->>'photo_id')::uuid,p_data->>'status',p_data->>'note')
      on conflict(photo_id) do update set status=excluded.status,note=excluded.note,version=melody_retouch_tasks.version+1,updated_at=now() returning version into n;
    insert into melody_audit(actor,action,booking_id) values(p_actor,p_action,b.id);return jsonb_build_object('version',n);
  when 'session_update' then
    if not admin then raise exception 'FORBIDDEN'; end if;
    update melody_bookings set session_note=p_data->>'note',session_checklist=p_data->'checklist' where id=b.id;
  when 'delivery_presentation' then
    if not admin then raise exception 'FORBIDDEN'; end if;
    if p_data->>'cover' is not null and not exists(select 1 from melody_proofs where id=(p_data->>'cover')::uuid and booking_id=b.id) then raise exception 'INVALID_PHOTO'; end if;
    update melody_bookings set delivery_title=p_data->>'title',delivery_note=p_data->>'note',delivery_cover=(p_data->>'cover')::uuid where id=b.id;
  when 'feedback_create' then
    if b.delivered_at is null then raise exception 'DELIVERY_REQUIRED'; end if;
    insert into melody_feedback(booking_id,body,request_key) values(b.id,p_data->>'body',(p_data->>'request_key')::uuid) on conflict(booking_id,request_key) do nothing;
  when 'feedback_resolve' then
    if not admin then raise exception 'FORBIDDEN'; end if;
    update melody_feedback set response=p_data->>'response' where id=(p_data->>'id')::uuid and booking_id=b.id;
    if not found then raise exception 'NOT_FOUND'; end if;
  when 'consent_save' then
    if b.delivered_at is null then raise exception 'DELIVERY_REQUIRED'; end if;
    if not exists(select 1 from melody_proofs where id=(p_data->>'proof_id')::uuid and booking_id=b.id) then raise exception 'INVALID_PHOTO'; end if;
    select * into co from melody_consents where booking_id=b.id and proof_id=(p_data->>'proof_id')::uuid for update;
    if (p_data->>'expected_version')::int is distinct from coalesce(co.version,0) then raise exception 'VERSION_CONFLICT'; end if;
    if (p_data->>'allow')::boolean then
      st:=case when co.status in ('pending','approved') and co.credit=p_data->>'credit' then co.status else 'pending' end;
    else st:=case when co.status in ('approved','withdrawal_pending') then 'withdrawal_pending' else 'withdrawn' end; end if;
    insert into melody_consents(booking_id,proof_id,credit,status) values(b.id,(p_data->>'proof_id')::uuid,p_data->>'credit',st)
      on conflict(booking_id,proof_id) do update set credit=excluded.credit,status=excluded.status,response='',version=melody_consents.version+1 returning * into co;
    insert into melody_consent_events(consent_id,version,actor,status,credit) values(co.id,co.version,p_actor,co.status,co.credit);
    result:=jsonb_build_object('version',co.version);
  when 'consent_resolve' then
    if not admin then raise exception 'FORBIDDEN'; end if;
    select * into co from melody_consents where id=(p_data->>'id')::uuid and booking_id=b.id for update;
    if co.id is null then raise exception 'NOT_FOUND'; end if;
    if (p_data->>'expected_version')::int is distinct from co.version then raise exception 'VERSION_CONFLICT'; end if;
    if not ((co.status='pending' and p_data->>'status' in ('approved','declined')) or (co.status='withdrawal_pending' and p_data->>'status'='withdrawn')) then raise exception 'INVALID_TRANSITION'; end if;
    if p_data->>'status'='withdrawn' and exists(select 1 from melody_public_assets a,melody_content mc where a.consent_id=co.id and position(a.url in coalesce(mc.published,'{}')::text)>0) then raise exception 'PUBLICATION_IN_USE'; end if;
    update melody_consents set status=p_data->>'status',response=p_data->>'response',version=version+1 where id=co.id returning * into co;
    insert into melody_consent_events(consent_id,version,actor,status,credit) values(co.id,co.version,p_actor,co.status,co.credit);
  when 'public_asset_register' then
    if not admin then raise exception 'FORBIDDEN'; end if;
    select * into co from melody_consents where id=(p_data->>'consent_id')::uuid and booking_id=b.id for update;
    if co.status is distinct from 'approved' or co.version is distinct from (p_data->>'consent_version')::int then raise exception 'CONSENT_REQUIRED'; end if;
    insert into melody_public_assets(id,consent_id,url,filename,credit) values((p_data->>'id')::uuid,co.id,p_data->>'url',p_data->>'filename',co.credit);
  when 'message_resolve' then
    if not admin then raise exception 'FORBIDDEN'; end if;
    insert into melody_conversation_resolutions(booking_id,resolved_until,note) values(b.id,now(),p_data->>'note')
      on conflict(booking_id) do update set resolved_until=excluded.resolved_until,note=excluded.note;
  when 'payment_notice' then
    select id into rid from melody_payment_notices where booking_id=b.id and status='pending';
    if rid is not null then return jsonb_build_object('id',rid); end if;
    perform melody_command_v2(p_action,p_data,p_actor,p_booking_id);
    insert into melody_payment_notices(booking_id) values(b.id) returning id into rid;return jsonb_build_object('id',rid);
  when 'payment_notice_resolve' then
    if not admin then raise exception 'FORBIDDEN'; end if;
    if p_data->>'payment_id' is not null and not exists(select 1 from melody_payments where id=(p_data->>'payment_id')::uuid and booking_id=b.id and kind='payment') then raise exception 'NOT_FOUND'; end if;
    update melody_payment_notices set status=case when p_data->>'payment_id' is null then 'rejected' else 'verified' end,payment_id=(p_data->>'payment_id')::uuid,reason=p_data->>'reason' where id=(p_data->>'id')::uuid and booking_id=b.id and status='pending';
    if not found then raise exception 'NOT_FOUND'; end if;
  when 'proof_add' then
    if not admin then raise exception 'FORBIDDEN'; end if;
    if p_data->>'request_key' is not null then
      select id into rid from melody_proofs where booking_id=b.id and request_key=(p_data->>'request_key')::uuid;
      if rid is not null then
        if exists(select 1 from melody_proofs where id=rid and (photo_id<>(p_data->>'photo_id')::uuid or fingerprint<>p_data->>'fingerprint')) then raise exception 'UPLOAD_CONFLICT'; end if;
        return jsonb_build_object('id',rid,'duplicate',true);
      end if;
    end if;
    result:=melody_command_v2(p_action,p_data,p_actor,p_booking_id);
    update melody_proofs set change_note=coalesce(p_data->>'change_note',''),request_key=(p_data->>'request_key')::uuid,fingerprint=coalesce(p_data->>'fingerprint','') where id=(result->>'id')::uuid;
    return result;
  else
    result:=melody_command_v2(p_action,p_data,p_actor,p_booking_id);
    if p_action='booking_create' and p_data->>'request_id' is not null then
      update melody_bookings set moodboard=(select moodboard from melody_requests where id=(p_data->>'request_id')::uuid) where id=(result->>'id')::uuid;
    elsif p_action='photo_remove' then update melody_bookings set favorites_version=favorites_version+1 where id=b.id; end if;
    return result;
  end case;
  insert into melody_audit(actor,action,booking_id) values(p_actor,p_action,b.id);
  return coalesce(result,'{}');
end $$;

create function public.melody_read(p_scope text,p_booking_id uuid default null,p_admin boolean default false)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r jsonb; begin
  r:=melody_read_v2(p_scope,p_booking_id,p_admin);
  if p_scope='booking' then
    r:=r||jsonb_build_object(
      'favorites',coalesce((select jsonb_agg(photo_id order by photo_id) from melody_favorites where booking_id=p_booking_id),'[]'),
      'payment_notices',case when p_admin then coalesce((select jsonb_agg(n order by n.created_at desc) from melody_payment_notices n where booking_id=p_booking_id),'[]') else '[]' end,
      'retouch_tasks',case when p_admin then coalesce((select jsonb_agg(t) from melody_retouch_tasks t where booking_id=p_booking_id),'[]') else '[]' end,
      'consents',coalesce((select jsonb_agg(c order by created_at) from melody_consents c where booking_id=p_booking_id),'[]'),
      'feedback',coalesce((select jsonb_agg(f order by created_at desc) from melody_feedback f where booking_id=p_booking_id),'[]'),
      'proofs',coalesce((select jsonb_agg(to_jsonb(p)-'path'-'request_key'-'fingerprint' order by p.version desc,p.created_at desc) from melody_proofs p join melody_bookings b on b.id=p.booking_id where p.booking_id=p_booking_id and (p_admin or b.delivered_at is not null)),'[]'));
  elsif p_scope='overview' and p_admin then
    r:=r||jsonb_build_object('public_assets',coalesce((select jsonb_agg(a order by a.created_at desc) from melody_public_assets a join melody_consents c on c.id=a.consent_id where c.status='approved'),'[]'));
  end if;
  return r;
end $$;
create or replace function public.melody_proof_path(p_id uuid,p_booking_id uuid,p_admin boolean)
returns text language sql security definer set search_path=public,pg_temp as $$
  select p.path from melody_proofs p join melody_bookings b on b.id=p.booking_id
  where p.id=p_id and p.booking_id=p_booking_id and (p_admin or b.delivered_at is not null);
$$;
create function public.melody_history(p_id uuid default null,p_offset int default 0) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$ begin
  if p_id is not null then return (select to_jsonb(h) from melody_content_history h where id=p_id and h.created_at>=now()-interval '90 days'); end if;
  return jsonb_build_object('total',(select count(*) from melody_content_history where created_at>=now()-interval '90 days'),'items',coalesce((select jsonb_agg(x) from (select id,reason,actor,created_at from melody_content_history where created_at>=now()-interval '90 days' order by created_at desc,id desc limit 20 offset greatest(0,p_offset)) x),'[]'));
end $$;
create function public.melody_inbox(p_kind text default '',p_offset int default 0) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare rows jsonb; begin
  with items as (
    select r.id,'inquiry'::text as kind,null::uuid as booking_id,r.name,'Yêu cầu chụp mới'::text as title,r.created_at,
      '/admin/?view=inquiries&inquiry='||r.id::text||'&q='||r.name as href from melody_requests r where status='new'
    union all select b.id,'message',b.id,c.name,'Hội thoại đang chờ trả lời',m.created_at,'/admin/?view=bookings&booking='||b.id::text||'&tab=messages'
      from melody_bookings b join melody_customers c on c.id=b.customer_id
      join lateral(select max(created_at) as created_at from melody_messages where booking_id=b.id and actor='client') m on m.created_at is not null
      where m.created_at>greatest(coalesce((select max(created_at) from melody_messages where booking_id=b.id and actor='admin'),'-infinity'::timestamptz),coalesce((select resolved_until from melody_conversation_resolutions where booking_id=b.id),'-infinity'::timestamptz))
    union all select p.id,'payment',b.id,c.name,'Khách báo chuyển khoản — cần đối soát',p.created_at,'/admin/?view=bookings&booking='||b.id::text||'&tab=payments'
      from melody_payment_notices p join melody_bookings b on b.id=p.booking_id join melody_customers c on c.id=b.customer_id where p.status='pending'
    union all select x.id,'change',b.id,c.name,'Yêu cầu đổi / hủy lịch',x.created_at,'/admin/?view=bookings&booking='||b.id::text||'&tab=overview'
      from melody_changes x join melody_bookings b on b.id=x.booking_id join melody_customers c on c.id=b.customer_id where x.status='open'
    union all select x.id,'revision',b.id,c.name,'Yêu cầu chỉnh sửa ảnh',x.created_at,'/admin/?view=bookings&booking='||b.id::text||'&tab=delivery'
      from melody_revisions x join melody_bookings b on b.id=x.booking_id join melody_customers c on c.id=b.customer_id where x.status='open'
    union all select x.id,'consent',b.id,c.name,case when x.status='withdrawal_pending' then 'Khách yêu cầu gỡ ảnh đã cho phép' else 'Quyền giới thiệu ảnh cần duyệt' end,x.created_at,'/admin/?view=bookings&booking='||b.id::text||'&tab=delivery'
      from melody_consents x join melody_bookings b on b.id=x.booking_id join melody_customers c on c.id=b.customer_id where x.status in ('pending','withdrawal_pending')
    union all select x.id,'feedback',b.id,c.name,'Góp ý sau buổi chụp',x.created_at,'/admin/?view=bookings&booking='||b.id::text||'&tab=delivery'
      from melody_feedback x join melody_bookings b on b.id=x.booking_id join melody_customers c on c.id=b.customer_id where x.response=''
  ) select coalesce(jsonb_agg(i order by case when i.kind='consent' and i.title like '%gỡ%' then 0 else 1 end,i.created_at),'[]') into rows from items i;
  return jsonb_build_object('total',jsonb_array_length(rows),'counts',(select coalesce(jsonb_object_agg(kind,n),'{}') from (select x->>'kind' as kind,count(*) as n from jsonb_array_elements(rows) x group by x->>'kind') g),
    'items',coalesce((select jsonb_agg(x) from (select x from jsonb_array_elements(rows) x where p_kind='' or x->>'kind'=p_kind limit 20 offset greatest(0,p_offset)) t),'[]'));
end $$;
create function public.melody_upload_retry(p_booking_id uuid,p_key uuid,p_photo_id uuid,p_fingerprint text) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare p melody_proofs; begin
  select * into p from melody_proofs where booking_id=p_booking_id and request_key=p_key;
  if p.id is null then return null; end if;
  if p.photo_id<>p_photo_id or p.fingerprint<>p_fingerprint then raise exception 'UPLOAD_CONFLICT'; end if;
  return jsonb_build_object('id',p.id,'version',p.version,'duplicate',true);
end $$;
revoke all on function public.melody_snapshot(jsonb,text,text),public.melody_check_public_rights(jsonb) from public,anon,authenticated,service_role;
revoke all on function public.melody_command(text,jsonb,text,uuid),public.melody_read(text,uuid,boolean),public.melody_history(uuid,int),public.melody_inbox(text,int),public.melody_upload_retry(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.melody_command(text,jsonb,text,uuid),public.melody_read(text,uuid,boolean),public.melody_history(uuid,int),public.melody_inbox(text,int),public.melody_upload_retry(uuid,uuid,uuid,text) to service_role;
