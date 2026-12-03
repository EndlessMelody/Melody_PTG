-- Studio operations. Additive; no historical selections are billed retroactively.
alter table public.melody_bookings
  add column selection_note text not null default '',
  add column campaign_id uuid,
  add column source_post_id uuid,
  add column reminders_paused_until timestamptz;
create table public.melody_campaigns (
  id uuid primary key default gen_random_uuid(), draft jsonb not null, published jsonb,
  status text not null default 'draft' check(status in ('draft','active','paused')),
  version int not null default 1, updated_at timestamptz not null default now()
);
create table public.melody_expenses (
  id uuid primary key default gen_random_uuid(), booking_id uuid references public.melody_bookings,
  title text not null, category text not null check(category in ('studio','travel','equipment','retouch','other')),
  amount bigint not null check(amount>0), paid_on date not null, note text not null default '',
  status text not null default 'active' check(status in ('active','void')), reason text not null default '',
  version int not null default 1
);
create table public.melody_facebook_posts (
  id uuid primary key default gen_random_uuid(), data jsonb not null, archived boolean not null default false,
  version int not null default 1
);
create unique index melody_facebook_url on public.melody_facebook_posts((data->>'url'));
create table public.melody_post_stats (
  id uuid primary key default gen_random_uuid(), post_id uuid not null references public.melody_facebook_posts,
  stats jsonb not null, request_key uuid not null, created_at timestamptz not null default now(), unique(post_id,request_key)
);
alter table public.melody_bookings add foreign key(campaign_id) references public.melody_campaigns,
  add foreign key(source_post_id) references public.melody_facebook_posts;
create table public.melody_studio_settings (
  id boolean primary key default true check(id), enabled boolean not null default true, version int not null default 0
);
insert into public.melody_studio_settings(id) values(true);
create table public.melody_operation_events (
  id uuid primary key default gen_random_uuid(), actor text not null, action text not null,
  booking_id uuid references public.melody_bookings, record_id uuid,
  details jsonb not null default '{}', created_at timestamptz not null default now()
);
create table public.melody_reminder_events (
  id uuid primary key default gen_random_uuid(), booking_id uuid not null references public.melody_bookings,
  kind text not null, body text not null, event_key text not null unique, created_at timestamptz not null default now()
);
alter table public.melody_messages drop constraint melody_messages_actor_check;
alter table public.melody_messages add check(actor in ('admin','client','system'));
create index melody_selections_booking on public.melody_selections(booking_id);
create index melody_tasks_booking on public.melody_retouch_tasks(booking_id);
create index melody_reminders_booking_day on public.melody_reminder_events(booking_id,created_at desc);
do $$ declare t text; begin
  foreach t in array array['campaigns','expenses','facebook_posts','post_stats','studio_settings','operation_events','reminder_events'] loop
    execute format('alter table public.melody_%I enable row level security',t);
    execute format('revoke all on public.melody_%I from public,anon,authenticated',t);
    execute format('grant all on public.melody_%I to service_role',t);
  end loop;
end $$;

alter function public.melody_command(text,jsonb,text,uuid) rename to melody_command_v3;
alter function public.melody_read(text,uuid,boolean) rename to melody_read_v3;
alter function public.melody_reminders() rename to melody_reminders_v1;
revoke all on function public.melody_command_v3(text,jsonb,text,uuid),public.melody_read_v3(text,uuid,boolean),public.melody_reminders_v1() from public,anon,authenticated,service_role;

create function public.melody_command(p_action text,p_data jsonb,p_actor text,p_booking_id uuid default null)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare b melody_bookings; camp melody_campaigns; ex melody_expenses; post melody_facebook_posts;
  data jsonb:=p_data; result jsonb; cfg jsonb; q jsonb; rid uuid; n int; used int; amount bigint; extra bigint; total bigint; old_extra bigint;
  admin boolean:=p_actor like 'admin:%';
begin
  if p_action in ('campaign_save','campaign_publish','campaign_pause','expense_save','expense_void','facebook_save','facebook_archive','facebook_stats','reminder_settings','booking_reminders') then
    if not admin then raise exception 'FORBIDDEN'; end if;
    rid:=coalesce((p_data->>'id')::uuid,gen_random_uuid());
    if p_action like 'campaign_%' then
      perform pg_advisory_xact_lock(3011202601);
      select * into camp from melody_campaigns where id=rid for update;
      if coalesce(camp.version,0) is distinct from (p_data->>'expected_version')::int then raise exception 'VERSION_CONFLICT'; end if;
      if p_action='campaign_save' then
        cfg:=p_data->'config';
        if (cfg->>'endsAt')::timestamptz <= (cfg->>'startsAt')::timestamptz then raise exception 'INVALID_INPUT'; end if;
        insert into melody_campaigns(id,draft) values(rid,cfg) on conflict(id) do update set draft=excluded.draft,version=melody_campaigns.version+1,updated_at=now();
      elsif camp.id is null then raise exception 'NOT_FOUND';
      elsif p_action='campaign_publish' then
        select count(*) into used from melody_bookings where campaign_id=rid and status<>'cancelled';
        if (camp.draft->>'capacity')::int < used then raise exception 'CAMPAIGN_CAPACITY'; end if;
        if (camp.draft->>'endsAt')::timestamptz<=now() then raise exception 'CAMPAIGN_UNAVAILABLE'; end if;
        if (camp.draft->>'featured')::boolean then
          update melody_campaigns set published=jsonb_set(published,'{featured}','false'),version=version+1 where id<>rid and (published->>'featured')::boolean;
        end if;
        update melody_campaigns set published=draft,status='active',version=version+1,updated_at=now() where id=rid;
      else update melody_campaigns set status='paused',version=version+1 where id=rid;
      end if;
      select version into n from melody_campaigns where id=rid;
    elsif p_action like 'expense_%' then
      select * into ex from melody_expenses where id=rid for update;
      if coalesce(ex.version,0) is distinct from (p_data->>'expected_version')::int then raise exception 'VERSION_CONFLICT'; end if;
      if p_action='expense_save' then
        if ex.status='void' then raise exception 'INVALID_TRANSITION'; end if;
        cfg:=p_data->'expense';
        insert into melody_expenses(id,booking_id,title,category,amount,paid_on,note)
          values(rid,(cfg->>'booking_id')::uuid,cfg->>'title',cfg->>'category',(cfg->>'amount')::bigint,(cfg->>'paid_on')::date,cfg->>'note')
          on conflict(id) do update set booking_id=excluded.booking_id,title=excluded.title,category=excluded.category,amount=excluded.amount,paid_on=excluded.paid_on,note=excluded.note,version=melody_expenses.version+1;
      else
        if ex.id is null then raise exception 'NOT_FOUND'; end if;
        update melody_expenses set status='void',reason=p_data->>'reason',version=version+1 where id=rid;
      end if;
      select version into n from melody_expenses where id=rid;
    elsif p_action like 'facebook_%' then
      perform pg_advisory_xact_lock(3011202602);
      select * into post from melody_facebook_posts where id=rid for update;
      if p_action='facebook_stats' then
        if post.id is null then raise exception 'NOT_FOUND'; end if;
        insert into melody_post_stats(post_id,stats,request_key) values(rid,p_data->'stats',(p_data->>'request_key')::uuid) on conflict(post_id,request_key) do nothing;
      else
        if coalesce(post.version,0) is distinct from (p_data->>'expected_version')::int then raise exception 'VERSION_CONFLICT'; end if;
        if p_action='facebook_save' then
          cfg:=p_data->'post';
          if cfg->>'campaign_id' is not null and not exists(select 1 from melody_campaigns where id=(cfg->>'campaign_id')::uuid) then raise exception 'NOT_FOUND'; end if;
          if post.id is null and (select count(*) from melody_facebook_posts where not archived)>=5 then raise exception 'POST_LIMIT'; end if;
          insert into melody_facebook_posts(id,data) values(rid,cfg) on conflict(id) do update set data=excluded.data,version=melody_facebook_posts.version+1;
        else
          if post.id is null then raise exception 'NOT_FOUND'; end if;
          if not (p_data->>'archived')::boolean and post.archived and (select count(*) from melody_facebook_posts where not archived)>=5 then raise exception 'POST_LIMIT'; end if;
          update melody_facebook_posts set archived=(p_data->>'archived')::boolean,version=version+1 where id=rid;
        end if;
      end if;
      select version into n from melody_facebook_posts where id=rid;
    elsif p_action='reminder_settings' then
      update melody_studio_settings set enabled=(p_data->>'enabled')::boolean,version=version+1 where id and version=(p_data->>'expected_version')::int returning version into n;
      if not found then raise exception 'VERSION_CONFLICT'; end if;
    else
      update melody_bookings set reminders_paused_until=(p_data->>'paused_until')::timestamptz where id=p_booking_id;
      if not found then raise exception 'NOT_FOUND'; end if;
    end if;
    insert into melody_operation_events(actor,action,booking_id,record_id,details) values(p_actor,p_action,p_booking_id,rid,p_data||jsonb_build_object('previous',to_jsonb(ex)));
    return jsonb_build_object('id',rid,'version',coalesce(n,0));
  end if;
  if p_action='booking_create' and admin then
    if p_data->>'campaign_id' is not null then
      select * into camp from melody_campaigns where id=(p_data->>'campaign_id')::uuid for update;
      cfg:=camp.published;
      if camp.status is distinct from 'active' or cfg is null or now()<(cfg->>'startsAt')::timestamptz or now()>=(cfg->>'endsAt')::timestamptz
        or not (cfg->'modes' ? (p_data->>'mode')) or ((cfg->>'people')::int<>0 and (cfg->>'people')::int<>(p_data->>'people')::int) then raise exception 'CAMPAIGN_UNAVAILABLE'; end if;
      select count(*) into used from melody_bookings where campaign_id=camp.id and status<>'cancelled';
      if cfg->>'capacity' is not null and used>=(cfg->>'capacity')::int then raise exception 'CAMPAIGN_CAPACITY'; end if;
      q:=p_data->'quote'; amount:=(q->>'amount')::bigint;
      extra:=least(amount,case when cfg->>'discountKind'='percent' then round(amount*(cfg->>'discount')::numeric/100)::bigint else (cfg->>'discount')::bigint end);
      -- Keep a positive package/deposit so existing quote editing and deposit guards remain valid.
      if amount-extra<1 then raise exception 'INVALID_INPUT'; end if;
      q:=q||jsonb_build_object('amount',amount-extra,'deposit',greatest(1,round((amount-extra)*(p_data->>'depositPercent')::numeric/100)),
        'solo',(q->>'solo')::int+(cfg->>'bonusSolo')::int,'couple',(q->>'couple')::int+(cfg->>'bonusCouple')::int,
        'campaign',jsonb_build_object('id',camp.id,'name',cfg->>'name','originalAmount',amount,'discount',extra,'bonusSolo',(cfg->>'bonusSolo')::int,'bonusCouple',(cfg->>'bonusCouple')::int));
      data:=jsonb_set(data,'{quote}',q);
    end if;
    if p_data->>'source_post_id' is not null and not exists(select 1 from melody_facebook_posts where id=(p_data->>'source_post_id')::uuid) then raise exception 'NOT_FOUND'; end if;
    result:=melody_command_v3(p_action,data,p_actor,p_booking_id);
    update melody_bookings set campaign_id=camp.id,source_post_id=(p_data->>'source_post_id')::uuid where id=(result->>'id')::uuid;
    return result;
  end if;
  if p_action in ('selection_save','selection_lock','selection_reopen') then
    if p_actor<>'client' and not admin then raise exception 'FORBIDDEN'; end if;
    select * into b from melody_bookings where id=p_booking_id for update;
    if b.id is null then raise exception 'NOT_FOUND'; end if;
    if p_action='selection_lock' and b.selection_locked then return jsonb_build_object('version',b.selection_version); end if;
    old_extra:=b.extra_approved;
    if p_action='selection_lock' then
      select (greatest(count(*) filter(where p.kind='solo')-(b.quote->>'solo')::int,0)+greatest(count(*) filter(where p.kind='couple')-(b.quote->>'couple')::int,0))*(b.quote->>'extraRate')::bigint
        into extra from melody_selections s join melody_photos p on p.id=s.photo_id where s.booking_id=b.id;
      total:=(b.quote->>'amount')::bigint+extra+coalesce((select sum(charge.amount) from melody_charges charge where charge.booking_id=b.id and charge.status='active'),0);
      if (p_data ? 'expected_total' and (p_data->>'expected_total')::bigint<>total) or (extra>0 and not p_data ? 'expected_total') then raise exception 'VERSION_CONFLICT'; end if;
    end if;
    result:=melody_command_v3(p_action,p_data,p_actor,p_booking_id);
    if p_action='selection_save' and p_data ? 'note' then update melody_bookings set selection_note=p_data->>'note' where id=b.id;
    elsif p_action='selection_lock' then
      update melody_bookings set extra_approved=extra where id=b.id;
      insert into melody_operation_events(actor,action,booking_id,details) values(p_actor,'selection_billed',b.id,jsonb_build_object('version',result->'version','extra',extra,'total',total,'previousExtra',old_extra,'selection_note',b.selection_note));
      insert into melody_notifications(booking_id,audience,title) values(b.id,'both','Danh sách đã chốt; phí ảnh thêm và tổng thanh toán đã được cập nhật.');
    elsif p_action='selection_reopen' then update melody_bookings set extra_approved=old_extra where id=b.id;
    end if;
    return result;
  end if;
  if p_action='quote_update' and admin then
    select * into b from melody_bookings where id=p_booking_id for update;
    if b.quote ? 'campaign' then data:=jsonb_set(data,'{quote}',(data->'quote')||jsonb_build_object('campaign',b.quote->'campaign')); end if;
  end if;
  return melody_command_v3(p_action,data,p_actor,p_booking_id);
end $$;

create function public.melody_studio_read() returns jsonb
language sql security definer set search_path=public,pg_temp as $$
select jsonb_build_object(
  'campaigns',coalesce((select jsonb_agg(to_jsonb(c)||jsonb_build_object('used',(select count(*) from melody_bookings b where b.campaign_id=c.id and b.status<>'cancelled'),'received',(select coalesce(sum(case p.kind when 'refund' then -p.amount else p.amount end),0) from melody_payments p join melody_bookings b on b.id=p.booking_id where b.campaign_id=c.id)) order by c.updated_at desc) from melody_campaigns c),'[]'),
  'expenses',coalesce((select jsonb_agg(e order by e.paid_on desc,e.id) from melody_expenses e),'[]'),
  'posts',coalesce((select jsonb_agg(p.data||jsonb_build_object('id',p.id,'version',p.version,'archived',p.archived,
    'snapshots',coalesce((select jsonb_agg(s.stats||jsonb_build_object('id',s.id,'created_at',s.created_at) order by s.created_at desc,s.id desc) from melody_post_stats s where s.post_id=p.id),'[]'),
    'bookings',(select count(*) from melody_bookings b where b.source_post_id=p.id),
    'received',(select coalesce(sum(case t.kind when 'refund' then -t.amount else t.amount end),0) from melody_payments t join melody_bookings b on b.id=t.booking_id where b.source_post_id=p.id))) from melody_facebook_posts p),'[]'),
  'summaries',coalesce((select jsonb_agg(jsonb_build_object('id',b.id,
    'selected_solo',(select count(*) from melody_selections s join melody_photos p on p.id=s.photo_id where s.booking_id=b.id and p.kind='solo'),
    'selected_couple',(select count(*) from melody_selections s join melody_photos p on p.id=s.photo_id where s.booking_id=b.id and p.kind='couple'),
    'photo_count',(select count(*) from melody_photos where booking_id=b.id),
    'notes',(select count(*) from melody_selections where booking_id=b.id and note<>''),
    'done',(select count(*) from melody_retouch_tasks t join melody_selections s on s.photo_id=t.photo_id and s.booking_id=t.booking_id where t.booking_id=b.id and t.status='done'),
    'cover',(select '/api/admin/media/'||p.id::text||'?booking='||b.id::text from melody_photos p left join melody_selections s on s.photo_id=p.id where p.booking_id=b.id order by (s.photo_id is not null) desc,p.sort_order,p.id limit 1),
    'unread',(select count(*) from melody_messages m where m.booking_id=b.id and m.actor='client' and m.created_at>greatest(coalesce((select max(created_at) from melody_messages where booking_id=b.id and actor='admin'),'-infinity'::timestamptz),coalesce((select resolved_until from melody_conversation_resolutions where booking_id=b.id),'-infinity'::timestamptz))))) from melody_bookings b),'[]'),
  'settings',(select jsonb_build_object('enabled',enabled,'version',version) from melody_studio_settings where id),
  'events',coalesce((select jsonb_agg(x) from (select id,action,created_at,details from melody_operation_events where action like 'expense_%' order by created_at desc limit 100) x),'[]'),
  'reminders',coalesce((select jsonb_agg(x) from (select e.*,c.name from melody_reminder_events e join melody_bookings b on b.id=e.booking_id join melody_customers c on c.id=b.customer_id order by e.created_at desc limit 100) x),'[]')
);
$$;
create function public.melody_read(p_scope text,p_booking_id uuid default null,p_admin boolean default false)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r jsonb; begin
  r:=melody_read_v3(p_scope,p_booking_id,p_admin);
  if p_scope='overview' and p_admin then r:=r||jsonb_build_object('studio',melody_studio_read());
  elsif p_scope='booking' then
    r:=jsonb_set(r,'{booking}',(r->'booking')||(select jsonb_build_object('selection_note',selection_note,'campaign_id',campaign_id,'source_post_id',source_post_id,'reminders_paused_until',reminders_paused_until) from melody_bookings where id=p_booking_id));
    if p_admin then r:=r||jsonb_build_object('operation_events',coalesce((select jsonb_agg(e order by e.created_at desc) from melody_operation_events e where e.booking_id=p_booking_id),'[]')); end if;
  end if;
  return r;
end $$;

create function public.melody_reminders() returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare b melody_bookings; kind text; body text; event text; rid uuid; begin
  -- Serializes cron and page-load callers; eligibility is rechecked with each booking locked.
  perform pg_advisory_xact_lock(3011202603);
  delete from melody_sessions where expires_at<now();
  delete from melody_rate_limits where reset_at<now()-interval '1 day';
  if not (select enabled from melody_studio_settings where id) then return; end if;
  for b in select * from melody_bookings where status not in ('cancelled','completed') and (reminders_paused_until is null or reminders_paused_until<=now()) order by id for update loop
    kind:=null; body:=null; event:=null;
    if exists(select 1 from melody_reminder_events where booking_id=b.id and (created_at at time zone 'Asia/Bangkok')::date=(now() at time zone 'Asia/Bangkok')::date) then continue; end if;
    if b.status='awaiting_deposit' and b.created_at<now()-interval '24 hours' and (select coalesce(sum(case p.kind when 'refund' then -p.amount else p.amount end),0) from melody_payments p where p.booking_id=b.id)<(b.quote->>'deposit')::bigint then
      kind:='deposit';body:='Nhắc đặt cọc cho booking '||b.code||'. Anh/chị có thể xem số tiền và thông tin chuyển khoản trong mục Thanh toán.';event:='deposit:'||b.id;
    elsif b.status='selecting' and not b.selection_locked and b.selection_due is not null and b.selection_due<=now()+interval '24 hours' then
      kind:=case when b.selection_due<=now()-interval '24 hours' then 'selection_after' when b.selection_due>now() then 'selection_before' else null end;
      body:='Nhắc chọn ảnh cho booking '||b.code||'. Hãy xem lại ghi chú, phí ảnh thêm và chốt danh sách trong portal. Nếu cần thêm thời gian, hãy nhắn Melody.';
      event:=kind||':'||b.id||':'||b.selection_due;
    elsif b.status='confirmed' and b.starts_at between now() and now()+interval '24 hours' then
      kind:='shoot';body:='Buổi chụp của bạn diễn ra trong 24 giờ tới. Cùng xem lại giờ hẹn và checklist chuẩn bị nhé.';event:='shoot:'||b.id||':'||b.starts_at;
    elsif b.delivered_at is not null then
      kind:=case when b.delivered_at<now()-interval '25 days' then 'backup' else 'delivery' end;
      body:=case when kind='backup' then 'Ảnh bàn giao sắp đủ một tháng. Hãy tải về và sao lưu bộ ảnh của bạn.' else 'Bộ ảnh của bạn đã được bàn giao. Mở mục Bàn giao để xem ảnh và tải bộ ảnh nhé.' end;
      event:=kind||':'||b.id||':'||b.delivered_at;
    end if;
    if kind is not null then
      rid:=null;
      insert into melody_reminder_events(booking_id,kind,body,event_key) values(b.id,kind,body,event) on conflict(event_key) do nothing returning id into rid;
      if rid is not null then
        insert into melody_messages(booking_id,actor,body) values(b.id,'system',body);
        insert into melody_notifications(booking_id,audience,title,event_key) values(b.id,'client',body,'auto:'||event) on conflict(event_key) do nothing;
      end if;
    end if;
    if b.status='retouching' and b.retouch_due<now() then
      insert into melody_notifications(booking_id,audience,title,event_key) values(b.id,'admin','Booking đã quá hạn hậu kỳ.','retouch:'||b.id||':'||b.retouch_due) on conflict(event_key) do nothing;
    end if;
  end loop;
end $$;
revoke all on function public.melody_command(text,jsonb,text,uuid),public.melody_read(text,uuid,boolean),public.melody_studio_read(),public.melody_reminders() from public,anon,authenticated;
grant execute on function public.melody_command(text,jsonb,text,uuid),public.melody_read(text,uuid,boolean),public.melody_studio_read(),public.melody_reminders() to service_role;

create function public.melody_check_public_rights_preview(p_content jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$ begin
  perform melody_check_public_rights(p_content); return '{}';
end $$;
create function public.melody_public_campaign() returns jsonb
language sql security definer set search_path=public,pg_temp as $$
  select jsonb_build_object('text',published->>'name'||case when coalesce(published->>'description','')='' then '' else ' · '||(published->>'description') end,'start',published->>'startsAt','end',published->>'endsAt')
  from melody_campaigns c where status='active' and (published->>'featured')::boolean
    and now()>=(published->>'startsAt')::timestamptz and now()<(published->>'endsAt')::timestamptz
    and (published->>'capacity' is null or (select count(*) from melody_bookings b where b.campaign_id=c.id and b.status<>'cancelled')<(published->>'capacity')::int)
  order by updated_at desc,id limit 1;
$$;
revoke all on function public.melody_check_public_rights_preview(jsonb),public.melody_public_campaign() from public,anon,authenticated;
grant execute on function public.melody_check_public_rights_preview(jsonb),public.melody_public_campaign() to service_role;
