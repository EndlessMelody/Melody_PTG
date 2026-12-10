-- Guest chat: the round bubble on the public site. A guest is known only by a random cookie
-- token; the database keeps its SHA-256 digest, never the token itself.
create table public.melody_chat_threads(
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique check(token_hash ~ '^[a-f0-9]{64}$'),
  name text not null check(length(name) between 1 and 80),
  contact text not null default '' check(length(contact) <= 200),
  page text not null default '' check(length(page) <= 300),
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  admin_read_at timestamptz,
  guest_read_at timestamptz,
  archived boolean not null default false
);
create index melody_chat_threads_recent on public.melody_chat_threads(archived,last_message_at desc);

create table public.melody_chat_messages(
  id bigint generated always as identity primary key,
  thread_id uuid not null references public.melody_chat_threads on delete cascade,
  sender text not null check(sender in ('guest','admin')),
  body text not null check(length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index melody_chat_messages_thread on public.melody_chat_messages(thread_id,id);

alter table public.melody_chat_threads enable row level security;
alter table public.melody_chat_messages enable row level security;
revoke all on public.melody_chat_threads, public.melody_chat_messages from public,anon,authenticated;
grant all on public.melody_chat_threads, public.melody_chat_messages to service_role;

create function public.melody_chat(p_action text,p_data jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare t melody_chat_threads; tid uuid; body_text text:=btrim(coalesce(p_data->>'body','')); after_id bigint:=coalesce((p_data->>'after')::bigint,0); begin
  if p_action like 'guest_%' then
    select * into t from melody_chat_threads where token_hash=p_data->>'token_hash';
  end if;
  case p_action
    -- Guest side: everything is scoped by the cookie digest.
    when 'guest_state' then
      if t.id is null then return jsonb_build_object('started',false); end if;
      update melody_chat_threads set guest_read_at=now() where id=t.id;
      return jsonb_build_object('started',true,'name',t.name,'contact',t.contact,
        'messages',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'sender',m.sender,'body',m.body,'created_at',m.created_at) order by m.id)
          from melody_chat_messages m where m.thread_id=t.id and m.id>after_id),'[]'::jsonb));
    when 'guest_unread' then
      if t.id is null then return jsonb_build_object('started',false,'unread',false); end if;
      return jsonb_build_object('started',true,'unread',exists(select 1 from melody_chat_messages m
        where m.thread_id=t.id and m.sender='admin' and m.created_at>coalesce(t.guest_read_at,'-infinity')));
    when 'guest_send' then
      if length(body_text) not between 1 and 2000 then raise exception 'INVALID_INPUT'; end if;
      if t.id is null then
        if length(btrim(coalesce(p_data->>'name',''))) not between 1 and 80 then raise exception 'INVALID_INPUT'; end if;
        insert into melody_chat_threads(token_hash,name,contact,page)
        values(p_data->>'token_hash',btrim(p_data->>'name'),btrim(coalesce(p_data->>'contact','')),left(coalesce(p_data->>'page',''),300))
        returning * into t;
      end if;
      -- A thread holds at most 500 messages; past that the guest is asked to use the booking form.
      if (select count(*) from melody_chat_messages where thread_id=t.id) >= 500 then raise exception 'POST_LIMIT'; end if;
      insert into melody_chat_messages(thread_id,sender,body) values(t.id,'guest',body_text);
      update melody_chat_threads set last_message_at=now(),guest_read_at=now(),archived=false where id=t.id;
      return jsonb_build_object('ok',true);
    -- Studio side.
    when 'admin_list' then
      return coalesce((select jsonb_agg(row order by (row->>'last_message_at') desc) from (
        select jsonb_build_object('id',th.id,'name',th.name,'contact',th.contact,'page',th.page,
          'created_at',th.created_at,'last_message_at',th.last_message_at,'archived',th.archived,
          'unread',(select count(*) from melody_chat_messages m where m.thread_id=th.id and m.sender='guest'
            and m.created_at>coalesce(th.admin_read_at,'-infinity')),
          'last',(select jsonb_build_object('sender',m.sender,'body',left(m.body,140)) from melody_chat_messages m
            where m.thread_id=th.id order by m.id desc limit 1)) as row
        from melody_chat_threads th
        where th.archived=coalesce((p_data->>'archived')::boolean,false)
        order by th.last_message_at desc limit 200) s),'[]'::jsonb);
    when 'admin_unread' then
      return to_jsonb((select count(*) from melody_chat_threads th where not th.archived and exists(
        select 1 from melody_chat_messages m where m.thread_id=th.id and m.sender='guest'
          and m.created_at>coalesce(th.admin_read_at,'-infinity'))));
    when 'admin_thread' then
      tid:=(p_data->>'id')::uuid;
      update melody_chat_threads set admin_read_at=now() where id=tid returning * into t;
      if t.id is null then raise exception 'NOT_FOUND'; end if;
      return jsonb_build_object('id',t.id,'name',t.name,'contact',t.contact,'page',t.page,
        'created_at',t.created_at,'archived',t.archived,'guest_read_at',t.guest_read_at,
        'messages',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'sender',m.sender,'body',m.body,'created_at',m.created_at) order by m.id)
          from melody_chat_messages m where m.thread_id=t.id),'[]'::jsonb));
    when 'admin_send' then
      tid:=(p_data->>'id')::uuid;
      if length(body_text) not between 1 and 2000 then raise exception 'INVALID_INPUT'; end if;
      perform 1 from melody_chat_threads where id=tid for update;
      if not found then raise exception 'NOT_FOUND'; end if;
      insert into melody_chat_messages(thread_id,sender,body) values(tid,'admin',body_text);
      update melody_chat_threads set last_message_at=now(),admin_read_at=now(),archived=false where id=tid;
      return jsonb_build_object('ok',true);
    when 'admin_archive' then
      update melody_chat_threads set archived=coalesce((p_data->>'archived')::boolean,true) where id=(p_data->>'id')::uuid;
      if not found then raise exception 'NOT_FOUND'; end if;
      return jsonb_build_object('ok',true);
    when 'admin_delete' then
      delete from melody_chat_threads where id=(p_data->>'id')::uuid;
      if not found then raise exception 'NOT_FOUND'; end if;
      return jsonb_build_object('ok',true);
    else raise exception 'INVALID_INPUT';
  end case;
end $$;
revoke all on function public.melody_chat(text,jsonb) from public,anon,authenticated;
grant execute on function public.melody_chat(text,jsonb) to service_role;
