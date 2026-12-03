-- Keep published URLs reserved even when a project is temporarily removed.
create table public.melody_project_urls(id uuid primary key, slug text not null unique);
alter table public.melody_project_urls enable row level security;
revoke all on public.melody_project_urls from public,anon,authenticated;
grant all on public.melody_project_urls to service_role;
insert into public.melody_project_urls(id,slug)
  select (p->>'id')::uuid,p->>'slug' from public.melody_content c,
  jsonb_array_elements(coalesce(c.published->'projects','[]')) p;
create function public.melody_reserve_project_urls() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
declare p jsonb; begin
  if new.published is not distinct from old.published then return new; end if;
  for p in select * from jsonb_array_elements(coalesce(new.published->'projects','[]')) loop
    if exists(select 1 from melody_project_urls where id=(p->>'id')::uuid and slug<>p->>'slug')
      or exists(select 1 from melody_project_urls where slug=p->>'slug' and id<>(p->>'id')::uuid)
    then raise exception 'SLUG_FROZEN'; end if;
    insert into melody_project_urls(id,slug) values((p->>'id')::uuid,p->>'slug') on conflict do nothing;
  end loop;
  return new;
end $$;
create trigger melody_reserve_project_urls before update of published on public.melody_content for each row execute function public.melody_reserve_project_urls();
revoke all on function public.melody_reserve_project_urls() from public,anon,authenticated,service_role;
