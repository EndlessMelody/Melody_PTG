-- All application data is private. Only the server's service_role may call these RPCs.
create table public.melody_requests (
  id uuid primary key default gen_random_uuid(), request_key uuid not null unique, name text not null, contact text not null, channel text not null,
  mode text not null default '', people int not null default 1, concept text not null default '',
  preferred_date text not null default '', location text not null default '', reference text not null default '',
  status text not null default 'new', notes text not null default '', created_at timestamptz not null default now()
);
create table public.melody_customers (
  id uuid primary key default gen_random_uuid(), name text not null, contact text not null, channel text not null,
  created_at timestamptz not null default now()
);
create table public.melody_bookings (
  id uuid primary key default gen_random_uuid(), code text not null unique, customer_id uuid not null references public.melody_customers,
  request_id uuid unique references public.melody_requests, mode text not null check (mode in ('fes','studio','outdoor')),
  people int not null check (people in (1,2)), concept text not null default '', location text not null default '', reference text not null default '',
  status text not null default 'discussion' check (status in ('discussion','awaiting_deposit','confirmed','shot','selecting','retouching','delivered','completed','cancelled')),
  starts_at timestamptz, ends_at timestamptz, quote jsonb not null, extra_approved bigint not null default 0 check(extra_approved >= 0),
  internal_notes text not null default '', checklist jsonb not null default '[]',
  access_hash text not null, access_version int not null default 1,
  selection_locked boolean not null default false, album_published boolean not null default false,
  selection_due timestamptz, retouch_due timestamptz, delivered_at timestamptz, drive_url text not null default '',
  reschedule_count int not null default 0, created_at timestamptz not null default now(),
  check ((starts_at is null and ends_at is null) or (starts_at is not null and ends_at > starts_at))
);
create index melody_booking_dates on public.melody_bookings(starts_at, ends_at);
create table public.melody_payments (
  id uuid primary key default gen_random_uuid(), booking_id uuid not null references public.melody_bookings,
  amount bigint not null check(amount > 0), kind text not null check(kind in ('payment','refund')), note text not null default '',
  request_key uuid not null, created_at timestamptz not null default now(), unique(booking_id,request_key)
);
create table public.melody_photos (
  id uuid primary key default gen_random_uuid(), booking_id uuid not null references public.melody_bookings,
  filename text not null, path text not null unique, kind text not null check(kind in ('solo','couple')),
  sort_order int not null default 0, created_at timestamptz not null default now(), unique(booking_id,filename)
);
create table public.melody_charges (
  id uuid primary key default gen_random_uuid(), booking_id uuid not null references public.melody_bookings,
  title text not null, amount bigint not null check(amount>0), note text not null default '',
  request_key uuid not null, unique(booking_id,request_key),
  status text not null default 'active' check(status in ('active','void')), reason text not null default '',
  created_at timestamptz not null default now()
);
create table public.melody_selections (
  booking_id uuid not null references public.melody_bookings, photo_id uuid not null references public.melody_photos,
  note text not null default '', primary key(booking_id,photo_id)
);
create table public.melody_messages (
  id uuid primary key default gen_random_uuid(), booking_id uuid not null references public.melody_bookings,
  actor text not null check(actor in ('admin','client')), body text not null, created_at timestamptz not null default now()
);
create table public.melody_revisions (
  id uuid primary key default gen_random_uuid(), booking_id uuid not null references public.melody_bookings,
  body text not null, status text not null default 'open', response text not null default '', created_at timestamptz not null default now()
);
create table public.melody_changes (
  id uuid primary key default gen_random_uuid(), booking_id uuid not null references public.melody_bookings,
  kind text not null check(kind in ('reschedule','cancel')), body text not null, status text not null default 'open',
  response text not null default '', created_at timestamptz not null default now()
);
create table public.melody_blocks (
  id uuid primary key default gen_random_uuid(), title text not null, starts_at timestamptz not null,
  ends_at timestamptz not null check(ends_at > starts_at)
);
create table public.melody_notifications (
  id uuid primary key default gen_random_uuid(), booking_id uuid references public.melody_bookings,
  audience text not null check(audience in ('admin','client','both')), title text not null, event_key text unique,
  read_admin timestamptz, read_client timestamptz, created_at timestamptz not null default now()
);
create table public.melody_audit (
  id uuid primary key default gen_random_uuid(), actor text not null, action text not null,
  booking_id uuid references public.melody_bookings, created_at timestamptz not null default now()
);
create table public.melody_content (
  id boolean primary key default true check(id), draft jsonb, published jsonb, version int not null default 0,
  updated_at timestamptz not null default now()
);
insert into public.melody_content(id) values(true);
create table public.melody_sessions (
  token_hash text primary key, booking_id uuid not null references public.melody_bookings,
  access_version int not null, expires_at timestamptz not null
);
create table public.melody_rate_limits (
  key text primary key, count int not null, reset_at timestamptz not null
);

-- JWT-based browser roles have no direct table or function access.
do $$ declare t text; begin
  foreach t in array array['requests','customers','bookings','payments','charges','photos','selections','messages','revisions','changes','blocks','notifications','audit','content','sessions','rate_limits'] loop
    execute format('alter table public.melody_%I enable row level security',t);
    execute format('revoke all on public.melody_%I from anon, authenticated',t);
    execute format('grant all on public.melody_%I to service_role',t);
  end loop;
end $$;

create function public.melody_rate_limit(p_key text, p_limit int, p_seconds int) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare n int; begin
  insert into melody_rate_limits(key,count,reset_at) values(p_key,1,now()+make_interval(secs=>p_seconds))
  on conflict(key) do update set count=case when melody_rate_limits.reset_at <= now() then 1 else melody_rate_limits.count+1 end,
    reset_at=case when melody_rate_limits.reset_at <= now() then excluded.reset_at else melody_rate_limits.reset_at end
  returning count into n;
  return n <= p_limit;
end $$;

create function public.melody_read(p_scope text, p_booking_id uuid default null, p_admin boolean default false)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare b jsonb; result jsonb; begin
  if p_scope='content' then return (select published from melody_content where id); end if;
  if p_scope='overview' and p_admin then
    return jsonb_build_object(
      'bookings',coalesce((select jsonb_agg(x order by x.created_at desc) from (
        select b.id,b.code,b.customer_id,c.name,c.contact,c.channel,b.mode,b.people,b.concept,b.location,b.reference,b.status,
          b.starts_at,b.ends_at,(b.quote-'rules') as quote,b.extra_approved,b.created_at,b.selection_locked,b.album_published,b.selection_due,b.retouch_due,b.delivered_at,b.drive_url,b.reschedule_count,
          coalesce((select sum(case when p.kind='payment' then p.amount else -p.amount end) from melody_payments p where p.booking_id=b.id),0) as paid,
          (b.quote->>'amount')::bigint+b.extra_approved+coalesce((select sum(amount) from melody_charges where booking_id=b.id and status='active'),0) as total
        from melody_bookings b join melody_customers c on c.id=b.customer_id) x),'[]'),
      'inquiries',coalesce((select jsonb_agg(r order by created_at desc) from melody_requests r),'[]'),
      'customers',coalesce((select jsonb_agg(c order by name) from melody_customers c),'[]'),
      'blocks',coalesce((select jsonb_agg(x order by starts_at) from melody_blocks x),'[]'),
      'payments',coalesce((select jsonb_agg(p order by created_at desc) from melody_payments p),'[]'),
      'notifications',coalesce((select jsonb_agg(jsonb_build_object('id',n.id,'booking_id',n.booking_id,'audience',n.audience,'title',n.title,'created_at',n.created_at,'read_at',n.read_admin) order by n.created_at desc) from melody_notifications n where n.audience in ('admin','both')),'[]'),
      'audit',coalesce((select jsonb_agg(x order by created_at desc) from (select * from melody_audit order by created_at desc limit 200) x),'[]'),
      'draft',(select draft from melody_content where id),'published',(select published from melody_content where id),
      'content_version',(select version from melody_content where id));
  end if;
  if p_scope='booking' and p_booking_id is not null then
    select (to_jsonb(x)-'access_hash'-'access_version') into b from (
      select b.*,c.name,c.contact,c.channel,
        coalesce((select sum(case when p.kind='payment' then p.amount else -p.amount end) from melody_payments p where p.booking_id=b.id),0) as paid,
        (b.quote->>'amount')::bigint+b.extra_approved+coalesce((select sum(amount) from melody_charges where booking_id=b.id and status='active'),0) as total
      from melody_bookings b join melody_customers c on c.id=b.customer_id where b.id=p_booking_id) x;
    if b is null then raise exception 'NOT_FOUND'; end if;
    if not p_admin then
      b := b-'internal_notes'-'request_id';
      if b->>'status' not in ('delivered','completed') then b:=b||jsonb_build_object('drive_url',''); end if;
    end if;
    return jsonb_build_object('booking',b,
      'photos',coalesce((select jsonb_agg(x order by sort_order,filename) from melody_photos x where booking_id=p_booking_id and (p_admin or (b->>'album_published')::boolean)),'[]'),
      'selections',coalesce((select jsonb_agg(x) from melody_selections x where booking_id=p_booking_id),'[]'),
      'messages',coalesce((select jsonb_agg(x order by created_at) from melody_messages x where booking_id=p_booking_id),'[]'),
      'payments',coalesce((select jsonb_agg(x order by created_at desc) from melody_payments x where booking_id=p_booking_id),'[]'),
      'charges',coalesce((select jsonb_agg(x order by created_at desc) from melody_charges x where booking_id=p_booking_id),'[]'),
      'revisions',coalesce((select jsonb_agg(x order by created_at desc) from melody_revisions x where booking_id=p_booking_id),'[]'),
      'changes',coalesce((select jsonb_agg(x order by created_at desc) from melody_changes x where booking_id=p_booking_id),'[]'),
      'notifications',coalesce((select jsonb_agg(jsonb_build_object('id',n.id,'booking_id',n.booking_id,'audience',n.audience,'title',n.title,'created_at',n.created_at,'read_at',case when p_admin then n.read_admin else n.read_client end) order by created_at desc) from melody_notifications n where booking_id=p_booking_id and (n.audience='both' or n.audience=case when p_admin then 'admin' else 'client' end)),'[]'));
  end if;
  raise exception 'FORBIDDEN';
end $$;

-- Scheduling is serialized across confirmed bookings and unavailable blocks.
create function public.melody_check_schedule(p_id uuid,p_start timestamptz,p_end timestamptz) returns void
language plpgsql security definer set search_path=public,pg_temp as $$ begin
  perform pg_advisory_xact_lock(741128);
  if p_start is null or p_end is null or p_end<=p_start then raise exception 'DATES_REQUIRED'; end if;
  if exists(select 1 from melody_bookings where id<>p_id and status in ('confirmed','shot','selecting','retouching','delivered','completed') and starts_at<p_end and ends_at>p_start)
    or exists(select 1 from melody_blocks where id<>p_id and starts_at<p_end and ends_at>p_start)
  then raise exception 'SCHEDULE_CONFLICT'; end if;
end $$;

create function public.melody_command(p_action text,p_data jsonb,p_actor text,p_booking_id uuid default null)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare b melody_bookings; bid uuid:=p_booking_id; cid uuid; rid uuid; n bigint; paid bigint; old_status text;
  title text:=''; audience text:='both'; entry jsonb; target text; st timestamptz; en timestamptz;
  allowed boolean:=false; admin boolean:=p_actor like 'admin:%'; result jsonb:='{}';
begin
  if p_action='request_create' and p_actor='public' then
    insert into melody_requests(request_key,name,contact,channel,mode,people,concept,preferred_date,location,reference)
    values((p_data->>'request_key')::uuid,p_data->>'name',p_data->>'contact',p_data->>'channel',p_data->>'mode',(p_data->>'people')::int,p_data->>'concept',p_data->>'preferred_date',p_data->>'location',p_data->>'reference') on conflict(request_key) do nothing returning id into rid;
    if rid is null then return '{}'; end if;
    insert into melody_notifications(audience,title) values('admin','Có yêu cầu đặt chụp mới');
    return jsonb_build_object('id',rid);
  end if;
  if not admin and p_actor<>'client' then raise exception 'FORBIDDEN'; end if;
  if not admin and p_action not in ('message','checklist','selection_save','selection_lock','revision_create','change_create','payment_notice','notifications_read') then raise exception 'FORBIDDEN'; end if;
  if bid is not null then
    select * into b from melody_bookings where id=bid for update;
    if b.id is null then raise exception 'NOT_FOUND'; end if;
  elsif not admin then raise exception 'FORBIDDEN'; end if;

  case p_action
  when 'content_save' then
    update melody_content set draft=p_data->'content',updated_at=now() where id;
  when 'content_publish' then
    perform 1 from melody_content where id for update;
    if (select draft from melody_content where id) is null then raise exception 'DRAFT_REQUIRED'; end if;
    update melody_content set published=draft,version=version+1,updated_at=now() where id;
  when 'request_update' then
    update melody_requests set status=p_data->>'status',notes=p_data->>'notes' where id=(p_data->>'id')::uuid and status<>'converted';
  when 'customer_update' then
    update melody_customers set name=p_data->>'name',contact=p_data->>'contact',channel=p_data->>'channel' where id=(p_data->>'id')::uuid;
    if not found then raise exception 'NOT_FOUND'; end if;
  when 'booking_create' then
    if p_data->>'request_id' is not null then
      perform 1 from melody_requests where id=(p_data->>'request_id')::uuid for update;
      if not found then raise exception 'NOT_FOUND'; end if;
    end if;
    cid:=nullif(p_data->>'customer_id','')::uuid;
    if cid is null then
      insert into melody_customers(name,contact,channel) values(p_data->>'name',p_data->>'contact',p_data->>'channel') returning id into cid;
    end if;
    insert into melody_bookings(code,customer_id,request_id,mode,people,concept,location,reference,quote,access_hash)
    values(p_data->>'code',cid,(p_data->>'request_id')::uuid,p_data->>'mode',(p_data->>'people')::int,p_data->>'concept',p_data->>'location',p_data->>'reference',p_data->'quote',p_data->>'access_hash') returning id into bid;
    update melody_requests set status='converted' where id=(p_data->>'request_id')::uuid;
    title:='Booking đã được tạo. Cùng Melody chuẩn bị buổi chụp của bạn.';
    result:=jsonb_build_object('id',bid,'code',p_data->>'code');
  when 'booking_update' then
    st:=nullif(p_data->>'starts_at','')::timestamptz; en:=nullif(p_data->>'ends_at','')::timestamptz;
    if b.status not in ('discussion','awaiting_deposit','cancelled') then
      if st is distinct from b.starts_at or en is distinct from b.ends_at then
        if b.status<>'confirmed' then raise exception 'USE_CHANGE_REQUEST'; end if;
        raise exception 'USE_CHANGE_REQUEST';
      end if;
      perform melody_check_schedule(bid,st,en);
    end if;
    update melody_bookings set concept=p_data->>'concept',location=p_data->>'location',reference=p_data->>'reference',internal_notes=p_data->>'internal_notes',starts_at=st,ends_at=en,retouch_due=nullif(p_data->>'retouch_due','')::timestamptz where id=bid;
    title:='Thông tin buổi chụp đã được cập nhật.';
  when 'quote_update' then
    if b.status not in ('discussion','awaiting_deposit') then raise exception 'QUOTE_FROZEN'; end if;
    update melody_bookings set quote=p_data->'quote' where id=bid;
    title:='Báo giá và phạm vi buổi chụp đã được cập nhật.';
  when 'booking_status' then
    target:=p_data->>'status'; old_status:=b.status;
    allowed:=case b.status
      when 'discussion' then target in ('awaiting_deposit','cancelled')
      when 'awaiting_deposit' then target in ('discussion','confirmed','cancelled')
      when 'confirmed' then target in ('shot','cancelled')
      when 'shot' then target in ('selecting','cancelled')
      when 'selecting' then target in ('retouching','cancelled')
      when 'retouching' then target in ('delivered','cancelled')
      when 'delivered' then target in ('retouching','completed') else false end;
    if not allowed then raise exception 'INVALID_TRANSITION'; end if;
    if target='confirmed' then
      select coalesce(sum(case when kind='payment' then amount else -amount end),0) into paid from melody_payments where booking_id=bid;
      if paid<(b.quote->>'deposit')::bigint or (b.quote->>'deposit')::bigint<=0 then raise exception 'DEPOSIT_REQUIRED'; end if;
      perform melody_check_schedule(bid,b.starts_at,b.ends_at);
    end if;
    if target='selecting' and not b.album_published then raise exception 'ALBUM_REQUIRED'; end if;
    if target='retouching' and b.status='selecting' and not b.selection_locked then raise exception 'SELECTION_REQUIRED'; end if;
    if target='delivered' and b.drive_url='' then raise exception 'DELIVERY_REQUIRED'; end if;
    if target='completed' and exists(select 1 from melody_revisions where booking_id=bid and status='open') then raise exception 'REVISION_OPEN'; end if;
    update melody_bookings set status=target,delivered_at=case when target='delivered' then coalesce(delivered_at,now()) else delivered_at end where id=bid;
    title:='Tiến độ buổi chụp đã được cập nhật.';
  when 'payment_create' then
    if exists(select 1 from melody_payments where booking_id=bid and request_key=(p_data->>'request_key')::uuid) then return '{}'; end if;
    if p_data->>'kind'='refund' then
      select coalesce(sum(case when kind='payment' then amount else -amount end),0) into paid from melody_payments where booking_id=bid;
      if (p_data->>'amount')::bigint>paid then raise exception 'REFUND_EXCEEDS_PAID'; end if;
    end if;
    insert into melody_payments(booking_id,amount,kind,note,request_key) values(bid,(p_data->>'amount')::bigint,p_data->>'kind',p_data->>'note',(p_data->>'request_key')::uuid);
    title:='Melody đã cập nhật giao dịch thanh toán.';
  when 'payment_notice' then title:='Khách báo đã chuyển khoản. Cần Melody đối soát và xác nhận.'; audience:='admin';
  when 'charge_add' then
    if b.status in ('cancelled','completed') then raise exception 'INVALID_TRANSITION'; end if;
    insert into melody_charges(booking_id,title,amount,note,request_key) values(bid,p_data->>'title',(p_data->>'amount')::bigint,p_data->>'note',(p_data->>'request_key')::uuid) on conflict(booking_id,request_key) do nothing returning id into rid;
    if rid is null then return '{}'; end if;
    title:='Melody đã ghi nhận khoản ngoài gói theo thỏa thuận.';
  when 'charge_void' then
    update melody_charges set status='void',reason=p_data->>'reason' where booking_id=bid and id=(p_data->>'id')::uuid and status='active';
    if not found then raise exception 'NOT_FOUND'; end if;
    title:='Một khoản ngoài gói đã được hủy. Chi tiết có trong mục Thanh toán.';
  when 'access_rotate' then
    update melody_bookings set access_hash=p_data->>'access_hash',access_version=access_version+1 where id=bid;
    delete from melody_sessions where booking_id=bid;
    result:=jsonb_build_object('id',bid,'code',b.code);
  when 'photo_add' then
    if b.selection_locked then raise exception 'SELECTION_LOCKED'; end if;
    insert into melody_photos(booking_id,filename,path,kind,sort_order) values(bid,p_data->>'filename',p_data->>'path',p_data->>'kind',(p_data->>'sort_order')::int) returning id into rid;
    result:=jsonb_build_object('id',rid);
  when 'photo_remove' then
    if b.selection_locked then raise exception 'SELECTION_LOCKED'; end if;
    delete from melody_selections where booking_id=bid and photo_id=(p_data->>'id')::uuid;
    delete from melody_photos where booking_id=bid and id=(p_data->>'id')::uuid;
  when 'photo_update' then
    if b.selection_locked then raise exception 'SELECTION_LOCKED'; end if;
    update melody_photos set kind=p_data->>'kind',sort_order=(p_data->>'sort_order')::int where booking_id=bid and id=(p_data->>'id')::uuid;
  when 'album_publish' then
    if b.status not in ('shot','selecting') then raise exception 'INVALID_TRANSITION'; end if;
    if not exists(select 1 from melody_photos where booking_id=bid) then raise exception 'ALBUM_REQUIRED'; end if;
    update melody_bookings set album_published=true,status='selecting',selection_due=coalesce(selection_due,now()+interval '3 days') where id=bid;
    title:='Album preview đã sẵn sàng. Bạn hãy chọn ảnh retouch trong vòng 03 ngày.';
  when 'selection_save' then
    if b.selection_locked or b.status<>'selecting' or not b.album_published then raise exception 'SELECTION_LOCKED'; end if;
    if jsonb_array_length(p_data->'selections')<>(select count(distinct x->>'photo_id') from jsonb_array_elements(p_data->'selections') x) then raise exception 'INVALID_PHOTO'; end if;
    if exists(select 1 from jsonb_array_elements(p_data->'selections') x where not exists(select 1 from melody_photos where id=(x->>'photo_id')::uuid and booking_id=bid)) then raise exception 'INVALID_PHOTO'; end if;
    delete from melody_selections where booking_id=bid;
    insert into melody_selections(booking_id,photo_id,note) select bid,(x->>'photo_id')::uuid,x->>'note' from jsonb_array_elements(p_data->'selections') x;
    if admin then insert into melody_audit(actor,action,booking_id) values(p_actor,p_action,bid); end if;
    return '{}';
  when 'selection_lock' then
    if b.selection_locked then return '{}'; end if;
    if b.status<>'selecting' or not b.album_published then raise exception 'INVALID_TRANSITION'; end if;
    if not exists(select 1 from melody_selections where booking_id=bid) then raise exception 'SELECTION_REQUIRED'; end if;
    update melody_bookings set selection_locked=true where id=bid;
    title:=case when admin then 'Melody đã chốt danh sách ảnh theo trao đổi / điều khoản chọn ảnh.' else 'Danh sách ảnh retouch đã được chốt.' end;
  when 'selection_reopen' then
    if b.status not in ('selecting','retouching') then raise exception 'INVALID_TRANSITION'; end if;
    update melody_bookings set selection_locked=false,status='selecting',extra_approved=0 where id=bid;
    title:='Melody đã mở lại danh sách chọn ảnh để bạn cập nhật.';
  when 'extra_approve' then
    if not b.selection_locked then raise exception 'SELECTION_REQUIRED'; end if;
    select greatest(count(*) filter(where p.kind='solo')-(b.quote->>'solo')::int,0)+greatest(count(*) filter(where p.kind='couple')-(b.quote->>'couple')::int,0)
      into n from melody_selections s join melody_photos p on p.id=s.photo_id where s.booking_id=bid;
    update melody_bookings set extra_approved=n*(b.quote->>'extraRate')::bigint where id=bid;
    title:='Phí retouch bổ sung đã được xác nhận sau khi trao đổi.';
  when 'checklist' then
    update melody_bookings set checklist=p_data->'checklist' where id=bid;
    return '{}';
  when 'message' then
    insert into melody_messages(booking_id,actor,body) values(bid,case when admin then 'admin' else 'client' end,p_data->>'body');
    title:=case when admin then 'Melody có lời nhắn mới cho bạn.' else 'Khách có lời nhắn mới.' end;
    audience:=case when admin then 'client' else 'admin' end;
  when 'revision_create' then
    if b.status<>'delivered' then raise exception 'DELIVERY_REQUIRED'; end if;
    if exists(select 1 from melody_revisions where booking_id=bid and status='open') then raise exception 'REVISION_OPEN'; end if;
    select count(*) into n from melody_revisions where booking_id=bid and status<>'rejected';
    if n >= (b.quote->>'revisionLimit')::int then raise exception 'REVISION_LIMIT'; end if;
    insert into melody_revisions(booking_id,body) values(bid,p_data->>'body');
    title:='Có yêu cầu chỉnh sửa ảnh mới.'; audience:='admin';
  when 'revision_resolve' then
    update melody_revisions set status=p_data->>'status',response=p_data->>'response' where booking_id=bid and id=(p_data->>'id')::uuid and status='open';
    if not found then raise exception 'NOT_FOUND'; end if;
    title:='Melody đã phản hồi yêu cầu chỉnh sửa.';
  when 'delivery_update' then
    update melody_bookings set drive_url=p_data->>'drive_url' where id=bid;
    title:='Link bàn giao đã được cập nhật.';
  when 'change_create' then
    if b.status not in ('discussion','awaiting_deposit','confirmed') then raise exception 'INVALID_TRANSITION'; end if;
    if exists(select 1 from melody_changes where booking_id=bid and status='open') then raise exception 'CHANGE_OPEN'; end if;
    insert into melody_changes(booking_id,kind,body) values(bid,p_data->>'kind',p_data->>'body');
    title:='Có yêu cầu đổi / hủy lịch cần xử lý.'; audience:='admin';
  when 'change_resolve' then
    select kind into target from melody_changes where booking_id=bid and id=(p_data->>'id')::uuid and status='open' for update;
    if target is null then raise exception 'NOT_FOUND'; end if;
    if p_data->>'status'='accepted' then
      if b.status not in ('discussion','awaiting_deposit','confirmed') then raise exception 'INVALID_TRANSITION'; end if;
      if target='cancel' then update melody_bookings set status='cancelled' where id=bid;
      else
        if (b.reschedule_count>=1 or b.starts_at<now()+interval '3 days') and length(coalesce(p_data->>'response',''))<10 then raise exception 'OVERRIDE_REASON_REQUIRED'; end if;
        st:=(p_data->>'starts_at')::timestamptz; en:=(p_data->>'ends_at')::timestamptz;
        perform melody_check_schedule(bid,st,en);
        update melody_bookings set starts_at=st,ends_at=en,reschedule_count=reschedule_count+1 where id=bid;
      end if;
    end if;
    update melody_changes set status=p_data->>'status',response=p_data->>'response' where booking_id=bid and id=(p_data->>'id')::uuid;
    title:='Melody đã phản hồi yêu cầu đổi / hủy lịch.';
  when 'block_create' then
    rid:=gen_random_uuid(); st:=(p_data->>'starts_at')::timestamptz; en:=(p_data->>'ends_at')::timestamptz;
    perform melody_check_schedule(rid,st,en);
    insert into melody_blocks(id,title,starts_at,ends_at) values(rid,p_data->>'title',st,en);
  when 'block_remove' then delete from melody_blocks where id=(p_data->>'id')::uuid;
  when 'notifications_read' then
    if admin then update melody_notifications set read_admin=now() where audience in ('admin','both') and (bid is null or booking_id=bid);
    else update melody_notifications set read_client=now() where booking_id=bid and audience in ('client','both'); end if;
    return '{}';
  else raise exception 'UNKNOWN_ACTION'; end case;
  insert into melody_audit(actor,action,booking_id) values(p_actor,p_action,bid);
  if title<>'' then insert into melody_notifications(booking_id,audience,title) values(bid,audience,title); end if;
  return result;
end $$;

create function public.melody_reminders() returns void language plpgsql security definer set search_path=public,pg_temp as $$ begin
  insert into melody_notifications(booking_id,audience,title,event_key)
    select id,'both','Buổi chụp của bạn diễn ra trong 24 giờ tới. Cùng kiểm tra checklist nhé.','shoot:'||id||':'||starts_at::text
    from melody_bookings where status='confirmed' and starts_at between now() and now()+interval '24 hours' on conflict(event_key) do nothing;
  insert into melody_notifications(booking_id,audience,title,event_key)
    select id,'both','Đã đến hạn chọn ảnh. Nếu cần thêm thời gian, hãy nhắn Melody.','selection:'||id||':'||selection_due::text
    from melody_bookings where status='selecting' and not selection_locked and selection_due<now() on conflict(event_key) do nothing;
  insert into melody_notifications(booking_id,audience,title,event_key)
    select id,'admin','Booking đã đến hạn hậu kỳ dự kiến.','retouch:'||id||':'||retouch_due::text
    from melody_bookings where status='retouching' and retouch_due<now() on conflict(event_key) do nothing;
  insert into melody_notifications(booking_id,audience,title,event_key)
    select id,'both','Ảnh bàn giao sắp đủ 01 tháng. Hãy tải về và sao lưu.','delivery:'||id
    from melody_bookings where delivered_at is not null and delivered_at+interval '25 days'<now() on conflict(event_key) do nothing;
  delete from melody_sessions where expires_at<now();
  delete from melody_rate_limits where reset_at<now()-interval '1 day';
end $$;

revoke all on function public.melody_rate_limit(text,int,int),public.melody_read(text,uuid,boolean),public.melody_check_schedule(uuid,timestamptz,timestamptz),public.melody_command(text,jsonb,text,uuid),public.melody_reminders() from public,anon,authenticated;
grant execute on function public.melody_rate_limit(text,int,int),public.melody_read(text,uuid,boolean),public.melody_command(text,jsonb,text,uuid),public.melody_reminders() to service_role;
