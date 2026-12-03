-- Additive client workspace upgrade. Historical charges, selections and consents are untouched.
alter table public.melody_bookings
  add column brief_version int not null default 0,
  add column brief_submitted_version int,
  add column brief_approved_version int,
  add column preferences jsonb not null default '{"angles":"","retouch":"","preserve":"","boundaries":""}',
  add column sample_required boolean not null default false,
  add column sample_version int not null default 0,
  add column sample_status text not null default 'disabled' check(sample_status in ('disabled','draft','pending','approved','changes')),
  add column sample_proofs jsonb not null default '[]',
  add column sample_note text not null default '';
alter table public.melody_photos add column group_name text not null default '';
alter table public.melody_messages add column reply_to uuid references public.melody_messages, add column sender_key text not null default '';

create table public.melody_client_accounts(
  id uuid primary key, email text not null unique, preferences jsonb not null default '{"angles":"","retouch":"","preserve":"","boundaries":""}',
  notifications jsonb not null default '{}', version int not null default 0, created_at timestamptz not null default now()
);
create table public.melody_booking_owners(
  booking_id uuid primary key references public.melody_bookings, account_id uuid not null references public.melody_client_accounts,
  created_at timestamptz not null default now()
);
create index melody_owners_account on public.melody_booking_owners(account_id);
create table public.melody_account_sessions(
  token_hash text primary key, account_id uuid not null references public.melody_client_accounts, expires_at timestamptz not null
);
create table public.melody_charge_proposals(
  id uuid primary key default gen_random_uuid(), booking_id uuid not null references public.melody_bookings,
  title text not null, amount bigint not null check(amount>0), note text not null, status text not null default 'pending' check(status in ('pending','approved','discussion','void')),
  version int not null default 1, response text not null default '', request_key uuid not null,
  charge_id uuid references public.melody_charges, created_at timestamptz not null default now(), unique(booking_id,request_key)
);
create table public.melody_attachments(
  id uuid primary key, booking_id uuid not null references public.melody_bookings, message_id uuid references public.melody_messages,
  filename text not null, path text not null unique, content_type text not null check(content_type in ('image/webp','application/pdf')),
  size int not null check(size>0 and size<=3000000), purpose text not null check(purpose in ('moodboard','message')),
  actor_key text not null, created_at timestamptz not null default now()
);
create table public.melody_sample_rounds(
  booking_id uuid not null references public.melody_bookings, version int not null,
  proofs jsonb not null, note text not null, approved boolean not null, body text not null, annotations jsonb not null default '[]',
  created_at timestamptz not null default now(), primary key(booking_id,version)
);
create table public.melody_photo_progress(
  booking_id uuid not null references public.melody_bookings, photo_id uuid not null references public.melody_photos on delete cascade,
  actor_key text not null, seen boolean not null default false, uncertain boolean not null default false,
  primary key(booking_id,photo_id,actor_key)
);
create table public.melody_companions(
  id uuid primary key default gen_random_uuid(), booking_id uuid not null references public.melody_bookings,
  name text not null, groups jsonb not null, token_hash text not null unique, request_key uuid not null,
  expires_at timestamptz not null default now()+interval '7 days', revoked_at timestamptz,
  unique(booking_id,request_key)
);
create table public.melody_companion_votes(
  companion_id uuid not null references public.melody_companions, photo_id uuid not null references public.melody_photos on delete cascade,
  primary key(companion_id,photo_id)
);
create table public.melody_email_outbox(
  id uuid primary key default gen_random_uuid(), account_id uuid not null references public.melody_client_accounts,
  booking_id uuid not null references public.melody_bookings, event_key text not null unique,
  category text not null, title text not null, status text not null default 'pending' check(status in ('pending','sending','accepted','error','unknown','cancelled')),
  attempts int not null default 0, next_at timestamptz not null default now(), last_error text not null default '',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index melody_outbox_pending on public.melody_email_outbox(status,next_at);

do $$ declare t text; begin
  foreach t in array array['client_accounts','booking_owners','account_sessions','charge_proposals','attachments','sample_rounds','photo_progress','companions','companion_votes','email_outbox'] loop
    execute format('alter table public.melody_%I enable row level security',t);
    execute format('revoke all on public.melody_%I from public,anon,authenticated',t);
    execute format('grant all on public.melody_%I to service_role',t);
  end loop;
end $$;

-- Storage exists in hosted Supabase; PGlite intentionally has no storage schema.
do $$ begin
  if to_regclass('storage.buckets') is not null then
    execute $storage$update storage.buckets set allowed_mime_types=array['image/webp','application/pdf'] where id='melody-private'$storage$;
  end if;
end $$;

-- These RPCs are callable only by the application server. OTP verification is performed there.
create function public.melody_account(p_action text,p_account_id uuid default null,p_data jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare a melody_client_accounts; owner uuid; result jsonb; bid uuid; begin
  if p_action='upsert' then
    insert into melody_client_accounts(id,email) values(coalesce(p_account_id,gen_random_uuid()),lower(p_data->>'email'))
      on conflict(email) do nothing;
    select * into a from melody_client_accounts where email=lower(p_data->>'email');
    if p_account_id is not null and a.id<>p_account_id then raise exception 'FORBIDDEN'; end if;
    return to_jsonb(a);
  elsif p_action='session_create' then
    insert into melody_account_sessions(token_hash,account_id,expires_at) values(p_data->>'hash',p_account_id,now()+interval '7 days'); return '{}';
  elsif p_action='session' then
    select c.* into a from melody_account_sessions s join melody_client_accounts c on c.id=s.account_id where s.token_hash=p_data->>'hash' and s.expires_at>now();
    return to_jsonb(a);
  elsif p_action='session_delete' then
    delete from melody_account_sessions where token_hash=p_data->>'hash'; return '{}';
  end if;
  select * into a from melody_client_accounts where id=p_account_id for update;
  if a.id is null then raise exception 'UNAUTHORIZED'; end if;
  if p_action='list' then
    return jsonb_build_object('account',to_jsonb(a),'bookings',coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'code',b.code,'concept',b.concept,'status',b.status,'starts_at',b.starts_at,'name',c.name) order by b.created_at desc) from melody_booking_owners o join melody_bookings b on b.id=o.booking_id join melody_customers c on c.id=b.customer_id where o.account_id=a.id),'[]'));
  elsif p_action='owns' then
    return to_jsonb(exists(select 1 from melody_booking_owners where account_id=a.id and booking_id=(p_data->>'booking_id')::uuid));
  elsif p_action='claim' then
    bid:=(p_data->>'booking_id')::uuid;
    perform 1 from melody_bookings where id=bid for update;
    if not found then raise exception 'NOT_FOUND'; end if;
    select account_id into owner from melody_booking_owners where booking_id=bid;
    if owner is not null and owner<>a.id then raise exception 'OWNER_REQUIRED'; end if;
    insert into melody_booking_owners(booking_id,account_id) values(bid,a.id) on conflict do nothing;
    return '{}';
  elsif p_action='save' then
    if a.version<>(p_data->>'expected_version')::int then raise exception 'VERSION_CONFLICT'; end if;
    update melody_client_accounts set preferences=p_data->'preferences',notifications=p_data->'notifications',version=version+1 where id=a.id returning * into a;
    return to_jsonb(a);
  end if;
  raise exception 'FORBIDDEN';
end $$;

alter function public.melody_command(text,jsonb,text,uuid) rename to melody_command_v5;
alter function public.melody_read(text,uuid,boolean) rename to melody_read_v4;
revoke all on function public.melody_command_v5(text,jsonb,text,uuid),public.melody_read_v4(text,uuid,boolean) from public,anon,authenticated,service_role;

create function public.melody_command(p_action text,p_data jsonb,p_actor text,p_booking_id uuid default null) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
#variable_conflict use_column
<<upgrade>>
declare b melody_bookings; admin boolean:=p_actor like 'admin:%'; client boolean:=p_actor='client' or p_actor like 'client:%';
  actor_key text:=case when p_actor='client' then 'legacy:'||p_booking_id::text else p_actor end;
  result jsonb; proposal melody_charge_proposals; rid uuid; asset melody_attachments; items jsonb; item jsonb; old_item jsonb;
  ids jsonb; bid uuid; current_version int; account_id uuid; message_id uuid; handled boolean:=true; title text;
begin
  if p_actor like 'client:%' and not exists(select 1 from melody_booking_owners where booking_id=p_booking_id and account_id=substring(p_actor from 8)::uuid) then raise exception 'FORBIDDEN'; end if;
  if p_action in ('brief_save','brief_submit','brief_approve','sample_settings','sample_publish','sample_reply','charge_propose','charge_reply','charge_proposal_void','photo_group','photo_progress','companion_create','companion_revoke','attachment_add','owner_transfer','email_retry','message') then
    if not admin and not client then raise exception 'FORBIDDEN'; end if;
    select * into b from melody_bookings where id=p_booking_id for update;
    if b.id is null then raise exception 'NOT_FOUND'; end if;
    if p_action in ('brief_approve','sample_settings','sample_publish','charge_propose','charge_proposal_void','photo_group','owner_transfer','email_retry') and not admin then raise exception 'FORBIDDEN'; end if;
    if p_action in ('brief_submit','sample_reply','charge_reply') and not client then raise exception 'FORBIDDEN'; end if;
    if b.status in ('cancelled','completed') and p_action not in ('attachment_add','message','companion_revoke','email_retry','owner_transfer','photo_progress') then raise exception 'INVALID_TRANSITION'; end if;
    case p_action
    when 'brief_save' then
      if b.status not in ('discussion','awaiting_deposit','confirmed') then raise exception 'INVALID_TRANSITION'; end if;
      if (p_data->>'expected_version')::int is distinct from b.brief_version then raise exception 'VERSION_CONFLICT'; end if;
      items:='[]';
      for item in select value from jsonb_array_elements(p_data->'items') loop
        select value into old_item from jsonb_array_elements(b.moodboard->'items') where value->>'key'=item->>'key';
        if old_item is null then
          if item->>'key' like 'attachment:%' then
            select * into asset from melody_attachments where id=substring(item->>'key' from 12)::uuid and booking_id=b.id and purpose='moodboard' and content_type='image/webp';
            if asset.id is null then raise exception 'INVALID_PHOTO'; end if;
            old_item:=jsonb_build_object('key',item->>'key','url','/api/client/attachments/'||asset.id::text,'title',asset.filename,'alt',asset.filename);
          else
            -- Library selections are resolved by the server, never trust a submitted URL.
            select value into old_item from jsonb_array_elements(coalesce(p_data->'_library','[]')) where value->>'key'=item->>'key';
            if old_item is null then raise exception 'INVALID_PHOTO'; end if;
          end if;
        end if;
        items:=items||jsonb_build_array(old_item||jsonb_build_object('note',item->>'note'));
      end loop;
      update melody_bookings set moodboard=jsonb_build_object('items',items,'note',p_data->>'note'),preferences=p_data->'preferences',brief_version=brief_version+1,brief_submitted_version=null,brief_approved_version=null where id=b.id;
      result:=jsonb_build_object('version',b.brief_version+1);
    when 'brief_submit' then
      if b.status not in ('discussion','awaiting_deposit','confirmed') then raise exception 'INVALID_TRANSITION'; end if;
      if (p_data->>'expected_version')::int is distinct from b.brief_version then raise exception 'VERSION_CONFLICT'; end if;
      if b.brief_submitted_version=b.brief_version then return '{}'; end if;
      update melody_bookings set brief_submitted_version=brief_version where id=b.id;
      title:='Khách đã gửi brief buổi chụp để Melody xác nhận.';
    when 'brief_approve' then
      if (p_data->>'expected_version')::int is distinct from b.brief_version or b.brief_submitted_version is distinct from b.brief_version then raise exception 'VERSION_CONFLICT'; end if;
      update melody_bookings set brief_approved_version=brief_version where id=b.id;
      title:='Brief buổi chụp đã được Melody xác nhận.';
    when 'sample_settings' then
      if (p_data->>'expected_version')::int is distinct from b.sample_version then raise exception 'VERSION_CONFLICT'; end if;
      if (p_data->>'required')::boolean=b.sample_required then return jsonb_build_object('version',b.sample_version); end if;
      if (p_data->>'required')::boolean and b.status='delivered' then raise exception 'INVALID_TRANSITION'; end if;
      if not (p_data->>'required')::boolean and b.sample_required and length(trim(p_data->>'reason'))=0 then raise exception 'OVERRIDE_REASON_REQUIRED'; end if;
      update melody_bookings set sample_required=(p_data->>'required')::boolean,sample_status=case when (p_data->>'required')::boolean then 'draft' else 'disabled' end,sample_version=sample_version+1,sample_proofs='[]',sample_note='' where id=b.id;
      result:=jsonb_build_object('version',b.sample_version+1);
    when 'sample_publish' then
      if not b.sample_required or b.status<>'retouching' then raise exception 'INVALID_TRANSITION'; end if;
      if (p_data->>'expected_version')::int is distinct from b.sample_version then raise exception 'VERSION_CONFLICT'; end if;
      ids:=p_data->'proofs';
      if jsonb_array_length(ids) not between 1 and 3 or exists(select 1 from jsonb_array_elements_text(ids) x where not exists(select 1 from melody_proofs p join melody_selections s on s.photo_id=p.photo_id and s.booking_id=p.booking_id where p.id=x::uuid and p.booking_id=b.id and p.version=(select max(v.version) from melody_proofs v where v.photo_id=p.photo_id))) then raise exception 'INVALID_PHOTO'; end if;
      if b.sample_status='pending' and jsonb_array_length(b.sample_proofs)>0 then
        insert into melody_sample_rounds(booking_id,version,proofs,note,approved,body,annotations) values(b.id,b.sample_version,b.sample_proofs,b.sample_note,false,'Bộ mẫu đã được thay bằng phiên bản mới.','[]') on conflict do nothing;
      end if;
      update melody_bookings set sample_proofs=ids,sample_note=p_data->>'note',sample_version=sample_version+1,sample_status='pending' where id=b.id;
      title:='Bản mẫu retouch mới đang chờ bạn duyệt.';
    when 'sample_reply' then
      if not b.sample_required or b.sample_status<>'pending' or (p_data->>'expected_version')::int is distinct from b.sample_version then raise exception 'VERSION_CONFLICT'; end if;
      if exists(select 1 from jsonb_array_elements(p_data->'annotations') x where not b.sample_proofs ? (x->>'proofId')) then raise exception 'INVALID_PHOTO'; end if;
      insert into melody_sample_rounds(booking_id,version,proofs,note,approved,body,annotations) values(b.id,b.sample_version,b.sample_proofs,b.sample_note,(p_data->>'approved')::boolean,p_data->>'body',p_data->'annotations');
      update melody_bookings set sample_status=case when (p_data->>'approved')::boolean then 'approved' else 'changes' end where id=b.id;
      title:='Khách đã phản hồi bản mẫu retouch.';
    when 'charge_propose' then
      if p_data->>'id' is null then
        select * into proposal from melody_charge_proposals where booking_id=b.id and request_key=(p_data->>'request_key')::uuid;
        if proposal.id is not null then return jsonb_build_object('id',proposal.id,'version',proposal.version); end if;
        insert into melody_charge_proposals(booking_id,title,amount,note,request_key) values(b.id,p_data->>'title',(p_data->>'amount')::bigint,p_data->>'note',(p_data->>'request_key')::uuid) returning * into proposal;
      else
        select * into proposal from melody_charge_proposals where id=(p_data->>'id')::uuid and booking_id=b.id for update;
        if proposal.id is null then raise exception 'NOT_FOUND'; end if;
        if proposal.status not in ('pending','discussion') or proposal.version<>(p_data->>'expected_version')::int then raise exception 'VERSION_CONFLICT'; end if;
        update melody_charge_proposals set title=p_data->>'title',amount=(p_data->>'amount')::bigint,note=p_data->>'note',status='pending',response='',version=version+1 where id=proposal.id returning * into proposal;
      end if;
      title:='Có chi phí bổ sung cần bạn xác nhận.';
      result:=jsonb_build_object('id',proposal.id,'version',proposal.version);
    when 'charge_reply' then
      select * into proposal from melody_charge_proposals where id=(p_data->>'id')::uuid and booking_id=b.id for update;
      if proposal.id is null then raise exception 'NOT_FOUND'; end if;
      if proposal.status<>'pending' or proposal.version<>(p_data->>'expected_version')::int then raise exception 'VERSION_CONFLICT'; end if;
      if (p_data->>'approved')::boolean then
        result:=melody_command_v5('charge_add',jsonb_build_object('title',proposal.title,'amount',proposal.amount,'note',proposal.note,'request_key',proposal.request_key),'admin:client-approved',b.id);
        select id into rid from melody_charges where booking_id=b.id and request_key=proposal.request_key;
      end if;
      update melody_charge_proposals set status=case when (p_data->>'approved')::boolean then 'approved' else 'discussion' end,response=p_data->>'response',charge_id=rid,version=version+1 where id=proposal.id;
      title:='Khách đã phản hồi chi phí bổ sung.';
    when 'charge_proposal_void' then
      select * into proposal from melody_charge_proposals where id=(p_data->>'id')::uuid and booking_id=b.id for update;
      if proposal.id is null then raise exception 'NOT_FOUND'; end if;
      if proposal.version<>(p_data->>'expected_version')::int or proposal.status='void' then raise exception 'VERSION_CONFLICT'; end if;
      if proposal.charge_id is not null then perform melody_command_v5('charge_void',jsonb_build_object('id',proposal.charge_id,'reason',p_data->>'reason'),p_actor,b.id); end if;
      update melody_charge_proposals set status='void',response=p_data->>'reason',version=version+1 where id=proposal.id;
      title:='Đề nghị chi phí bổ sung đã được hủy.';
    when 'photo_group' then
      if exists(select 1 from jsonb_array_elements_text(p_data->'photos') x where not exists(select 1 from melody_photos where id=x::uuid and booking_id=b.id)) then raise exception 'INVALID_PHOTO'; end if;
      update melody_photos set group_name=p_data->>'group' where booking_id=b.id and id in(select value::uuid from jsonb_array_elements_text(p_data->'photos'));
    when 'photo_progress' then
      if not exists(select 1 from melody_photos where id=(p_data->>'photo_id')::uuid and booking_id=b.id) or (not admin and not b.album_published) then raise exception 'INVALID_PHOTO'; end if;
      insert into melody_photo_progress(booking_id,photo_id,actor_key,seen,uncertain) values(b.id,(p_data->>'photo_id')::uuid,actor_key,(p_data->>'seen')::boolean,(p_data->>'uncertain')::boolean)
      on conflict on constraint melody_photo_progress_pkey do update set seen=excluded.seen,uncertain=excluded.uncertain;
    when 'companion_create' then
      if b.selection_locked or b.status<>'selecting' or not b.album_published then raise exception 'SELECTION_LOCKED'; end if;
      if exists(select 1 from jsonb_array_elements_text(p_data->'groups') x where not exists(select 1 from melody_photos where booking_id=b.id and group_name=x)) then raise exception 'INVALID_PHOTO'; end if;
      insert into melody_companions(booking_id,name,groups,token_hash,request_key) values(b.id,p_data->>'name',p_data->'groups',p_data->>'_token_hash',(p_data->>'request_key')::uuid) returning id into rid;
      result:=jsonb_build_object('id',rid);
    when 'companion_revoke' then
      update melody_companions set revoked_at=now() where id=(p_data->>'id')::uuid and booking_id=b.id;
      if not found then raise exception 'NOT_FOUND'; end if;
    when 'attachment_add' then
      insert into melody_attachments(id,booking_id,filename,path,content_type,size,purpose,actor_key) values((p_data->>'id')::uuid,b.id,p_data->>'filename',p_data->>'path',p_data->>'content_type',(p_data->>'size')::int,p_data->>'purpose',actor_key);
      result:=jsonb_build_object('id',p_data->'id');
    when 'message' then
      if p_data->>'reply_to' is not null and not exists(select 1 from melody_messages where id=(p_data->>'reply_to')::uuid and booking_id=b.id) then raise exception 'NOT_FOUND'; end if;
      ids:=coalesce(p_data->'attachments','[]');
      if jsonb_array_length(ids)>5 or exists(select 1 from jsonb_array_elements_text(ids) x where not exists(select 1 from melody_attachments where id=x::uuid and booking_id=b.id and purpose='message' and actor_key=upgrade.actor_key and message_id is null)) then raise exception 'FORBIDDEN'; end if;
      insert into melody_messages(booking_id,actor,body,reply_to,sender_key) values(b.id,case when admin then 'admin' else 'client' end,p_data->>'body',(p_data->>'reply_to')::uuid,actor_key) returning id into message_id;
      update melody_attachments set message_id=upgrade.message_id where id in(select value::uuid from jsonb_array_elements_text(ids));
      title:=case when admin then 'Melody có lời nhắn mới cho bạn.' else 'Khách có lời nhắn mới.' end;
      result:=jsonb_build_object('id',message_id);
    when 'owner_transfer' then
      select id into account_id from melody_client_accounts where email=lower(p_data->>'email');
      if account_id is null then raise exception 'NOT_FOUND'; end if;
      insert into melody_booking_owners(booking_id,account_id) values(b.id,account_id) on conflict(booking_id) do update set account_id=excluded.account_id;
      -- A transfer also revokes old booking-code sessions and companion links.
      update melody_bookings set access_version=access_version+1,access_hash=coalesce(p_data->>'_access_hash',access_hash) where id=b.id;
      update melody_companions set revoked_at=now() where booking_id=b.id and revoked_at is null;
    when 'email_retry' then
      update melody_email_outbox set status='pending',attempts=0,next_at=now(),last_error='',updated_at=now() where id=(p_data->>'id')::uuid and booking_id=b.id and status in ('error','unknown');
      if not found then raise exception 'NOT_FOUND'; end if;
    end case;
    if p_action not in ('photo_progress','attachment_add') then
      insert into melody_operation_events(actor,action,booking_id,details) values(p_actor,p_action,b.id,p_data-'_library'-'_token_hash'-'_access_hash');
    end if;
    if title is not null then insert into melody_notifications(booking_id,audience,title) values(b.id,case when admin then 'client' else 'admin' end,title); end if;
    return coalesce(result,'{}');
  end if;
  if p_action='booking_status' and p_data->>'status' in ('delivered','completed') then
    select * into b from melody_bookings where id=p_booking_id for update;
    if b.sample_required and b.sample_status<>'approved' then raise exception 'SAMPLE_REQUIRED'; end if;
  end if;
  result:=melody_command_v5(p_action,p_data,case when p_actor like 'client:%' then 'client' else p_actor end,p_booking_id);
  if p_action='charge_void' and admin then
    update melody_charge_proposals set status='void',response=p_data->>'reason',version=version+1 where booking_id=p_booking_id and charge_id=(p_data->>'id')::uuid and status='approved';
  end if;
  return result;
end $$;

create function public.melody_read(p_scope text,p_booking_id uuid default null,p_admin boolean default false) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare r jsonb; b melody_bookings; u jsonb; begin
  r:=melody_read_v4(p_scope,p_booking_id,p_admin);
  if p_scope<>'booking' then return r; end if;
  select * into b from melody_bookings where id=p_booking_id;
  u:=jsonb_build_object('brief_version',b.brief_version,'brief_submitted_version',b.brief_submitted_version,'brief_approved_version',b.brief_approved_version,'preferences',b.preferences,
    'sample_required',b.sample_required,'sample_version',b.sample_version,'sample_status',b.sample_status,'sample_proofs',b.sample_proofs,'sample_note',b.sample_note,
    'sample_rounds',coalesce((select jsonb_agg(s order by version desc) from melody_sample_rounds s where booking_id=b.id),'[]'),
    'proposals',coalesce((select jsonb_agg(p order by created_at desc) from melody_charge_proposals p where booking_id=b.id),'[]'),
    'attachments',coalesce((select jsonb_agg(to_jsonb(a)-'path'-'actor_key'-'booking_id') from melody_attachments a where booking_id=b.id and (purpose='moodboard' or message_id is not null)),'[]'),
    'companions',coalesce((select jsonb_agg(to_jsonb(c)-'token_hash'-'request_key'-'booking_id') from melody_companions c where booking_id=b.id),'[]'),
    'votes',coalesce((select jsonb_agg(v) from (select v.photo_id,count(*)::int as count from melody_companion_votes v join melody_companions c on c.id=v.companion_id where c.booking_id=b.id and c.revoked_at is null and c.expires_at>now() group by v.photo_id) v),'[]'));
  if p_admin then
    u:=u||jsonb_build_object('owner_email',(select a.email from melody_booking_owners o join melody_client_accounts a on a.id=o.account_id where o.booking_id=b.id),
      'email_outbox',coalesce((select jsonb_agg(x) from (select id,category,status,attempts,last_error,created_at from melody_email_outbox where booking_id=b.id order by created_at desc limit 100) x),'[]'));
  end if;
  -- Preserve the old public/delivery gate, adding only explicitly published samples before delivery.
  if not p_admin and b.delivered_at is null then
    r:=jsonb_set(r,'{proofs}',coalesce((select jsonb_agg(to_jsonb(p)-'path'-'request_key'-'fingerprint' order by p.version desc) from melody_proofs p where p.booking_id=b.id and (b.sample_proofs ? p.id::text or exists(select 1 from melody_sample_rounds s where s.booking_id=b.id and s.proofs ? p.id::text))),'[]'));
  end if;
  r:=jsonb_set(r,'{photos}',coalesce((select jsonb_agg(to_jsonb(p)-'path' order by p.sort_order,p.filename) from melody_photos p where p.booking_id=b.id and (p_admin or b.album_published)),'[]'));
  return r||jsonb_build_object('upgrade',u);
end $$;

create or replace function public.melody_proof_path(p_id uuid,p_booking_id uuid,p_admin boolean) returns text
language sql security definer set search_path=public,pg_temp as $$
  select p.path from melody_proofs p join melody_bookings b on b.id=p.booking_id where p.id=p_id and p.booking_id=p_booking_id and (p_admin or b.delivered_at is not null or b.sample_proofs ? p.id::text or exists(select 1 from melody_sample_rounds s where s.booking_id=b.id and s.proofs ? p.id::text));
$$;

create function public.melody_client_extras(p_booking_id uuid,p_actor text) returns jsonb
language sql security definer set search_path=public,pg_temp as $$
  select jsonb_build_object('progress',coalesce((select jsonb_agg(jsonb_build_object('photo_id',photo_id,'seen',seen,'uncertain',uncertain)) from melody_photo_progress where booking_id=p_booking_id and actor_key=p_actor),'[]'),
    'draft_attachments',coalesce((select jsonb_agg(to_jsonb(a)-'path'-'actor_key'-'booking_id') from melody_attachments a where booking_id=p_booking_id and actor_key=p_actor and purpose='message' and message_id is null),'[]'));
$$;
create function public.melody_attachment(p_id uuid,p_booking_id uuid,p_actor text) returns jsonb
language sql security definer set search_path=public,pg_temp as $$
  select to_jsonb(a) from melody_attachments a where a.id=p_id and a.booking_id=p_booking_id and (p_actor like 'admin:%' or a.purpose='moodboard' or a.message_id is not null or a.actor_key=p_actor);
$$;

create function public.melody_companion(p_hash text,p_action text default 'read',p_photo_id uuid default null,p_vote boolean default false) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare c melody_companions; b melody_bookings; begin
  select * into c from melody_companions where token_hash=p_hash for update;
  if c.id is null or c.revoked_at is not null or c.expires_at<=now() then raise exception 'UNAUTHORIZED'; end if;
  select * into b from melody_bookings where id=c.booking_id for update;
  if not b.album_published or b.status in ('cancelled','completed') then raise exception 'FORBIDDEN'; end if;
  if p_photo_id is not null and not exists(select 1 from melody_photos p where p.id=p_photo_id and p.booking_id=b.id and c.groups ? p.group_name) then raise exception 'INVALID_PHOTO'; end if;
  if p_action='vote' then
    if b.selection_locked or b.status<>'selecting' then raise exception 'SELECTION_LOCKED'; end if;
    if p_vote then insert into melody_companion_votes(companion_id,photo_id) values(c.id,p_photo_id) on conflict do nothing;
    else delete from melody_companion_votes where companion_id=c.id and photo_id=p_photo_id; end if;
  elsif p_action='media' then
    return (select jsonb_build_object('path',path) from melody_photos where id=p_photo_id and booking_id=b.id);
  elsif p_action<>'read' then raise exception 'FORBIDDEN'; end if;
  return jsonb_build_object('name',c.name,'expires_at',c.expires_at,'locked',b.selection_locked or b.status<>'selecting',
    'photos',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'filename',p.filename,'group_name',p.group_name) order by p.sort_order,p.filename) from melody_photos p where p.booking_id=b.id and c.groups ? p.group_name),'[]'),
    'votes',coalesce((select jsonb_agg(photo_id) from melody_companion_votes where companion_id=c.id),'[]'));
end $$;

-- Generate only future emails for verified accounts that opted in. No historical backfill.
create function public.melody_queue_email() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
declare category text; a melody_client_accounts; begin
  if new.booking_id is null or new.audience not in ('client','both') then return new; end if;
  category:=case when new.title ~* 'mẫu|duyệt|retouch|chỉnh sửa' then 'proofs' when new.title ~* 'chọn ảnh|preview' then 'selection'
    when new.title ~* 'bàn giao|sao lưu' then 'delivery' when new.title ~* 'lời nhắn' then 'messages' when new.title ~* 'lịch|buổi hẹn' then 'schedule' else 'agreement' end;
  select c.* into a from melody_booking_owners o join melody_client_accounts c on c.id=o.account_id where o.booking_id=new.booking_id;
  if a.id is not null and coalesce((a.notifications->>category)::boolean,false) then
    insert into melody_email_outbox(account_id,booking_id,event_key,category,title) values(a.id,new.booking_id,new.id::text||':'||a.id::text,category,new.title) on conflict do nothing;
  end if;
  return new;
end $$;
create trigger melody_notification_email after insert on public.melody_notifications for each row execute function public.melody_queue_email();

create function public.melody_email(p_action text,p_data jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare result jsonb; begin
  if p_action='claim' then
    update melody_email_outbox set status='unknown',last_error='Kết quả lần gửi trước chưa rõ; cần kiểm tra trước khi gửi lại.',updated_at=now() where status='sending' and updated_at<now()-interval '5 minutes';
    update melody_email_outbox e set status='cancelled',updated_at=now() where status in ('pending','error') and not exists(select 1 from melody_booking_owners o join melody_client_accounts a on a.id=o.account_id where o.booking_id=e.booking_id and a.id=e.account_id and coalesce((a.notifications->>e.category)::boolean,false));
    with pending as (select id from melody_email_outbox where status in ('pending','error') and attempts<5 and next_at<=now() order by created_at for update skip locked limit 5),
      claimed as (update melody_email_outbox set status='sending',attempts=attempts+1,updated_at=now() where id in(select id from pending) returning *)
    select coalesce(jsonb_agg(to_jsonb(c)||jsonb_build_object('email',a.email)),'[]') into result from claimed c join melody_client_accounts a on a.id=c.account_id;
    return result;
  elsif p_action='finish' then
    if p_data->>'status' not in ('accepted','error','unknown') then raise exception 'INVALID_INPUT'; end if;
    update melody_email_outbox set status=p_data->>'status',last_error=coalesce(p_data->>'error',''),updated_at=now(),next_at=now()+interval '1 hour' where id=(p_data->>'id')::uuid and status='sending';
    return '{}';
  end if;
  raise exception 'FORBIDDEN';
end $$;

-- Explicit grants: no direct table access and no callable internal RPCs from a browser JWT.
do $$ declare f record; begin
  for f in select p.oid::regprocedure signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('melody_account','melody_command','melody_read','melody_proof_path','melody_client_extras','melody_attachment','melody_companion','melody_queue_email','melody_email') loop
    execute format('revoke all on function %s from public,anon,authenticated',f.signature);
    execute format('grant execute on function %s to service_role',f.signature);
  end loop;
end $$;
