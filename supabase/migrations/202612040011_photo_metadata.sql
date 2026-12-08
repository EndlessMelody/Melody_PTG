-- Photography-first redesign, step 1: the data a photo-led layout needs.
--   width/height    pixel size of the original after EXIF orientation, so layouts keep the true ratio
--   taken_at, exif  capture time and camera data read in the browser before the preview strips it
--   focal_x/y       where to keep the subject when a layout has to crop (percent, 50/50 = centre)
--   dominant_color  matte shown while the photo loads, and the source of the adaptive accent
--   pick, rating    the photographer's culling marks; never shown to clients
-- Rows uploaded before this migration keep null size/colour; layouts fall back to a 4:5 frame.
alter table public.melody_photos
  add column width int check(width is null or width between 1 and 100000),
  add column height int check(height is null or height between 1 and 100000),
  add column taken_at timestamptz,
  add column exif jsonb not null default '{}'::jsonb
    check(jsonb_typeof(exif)='object' and octet_length(exif::text)<=2000),
  add column focal_x real not null default 50 check(focal_x between 0 and 100),
  add column focal_y real not null default 50 check(focal_y between 0 and 100),
  add column dominant_color text check(dominant_color is null or dominant_color ~ '^#[0-9a-f]{6}$'),
  add column pick text not null default 'none' check(pick in ('none','pick','reject')),
  add column rating smallint not null default 0 check(rating between 0 and 5),
  add constraint melody_photos_size_pair check((width is null)=(height is null));

alter function public.melody_command(text,jsonb,text,uuid) rename to melody_command_v6;
alter function public.melody_read(text,uuid,boolean) rename to melody_read_v5;
revoke all on function public.melody_command_v6(text,jsonb,text,uuid),public.melody_read_v5(text,uuid,boolean)
  from public,anon,authenticated,service_role;

create function public.melody_command(p_action text,p_data jsonb,p_actor text,p_booking_id uuid default null)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare admin boolean:=p_actor like 'admin:%'; result jsonb; pid uuid; meta jsonb;
begin
  -- Culling and focal point are Studio-only and allowed after the client's selection is locked.
  if p_action in ('photo_cull','photo_focal') then
    if not admin then raise exception 'FORBIDDEN'; end if;
    if p_action='photo_cull' then
      update melody_photos set
        pick=coalesce(p_data->>'pick',pick),
        rating=coalesce((p_data->>'rating')::smallint,rating)
      where booking_id=p_booking_id and id=(p_data->>'id')::uuid returning id into pid;
    else
      update melody_photos set focal_x=(p_data->>'x')::real,focal_y=(p_data->>'y')::real
      where booking_id=p_booking_id and id=(p_data->>'id')::uuid returning id into pid;
    end if;
    if pid is null then raise exception 'NOT_FOUND'; end if;
    return jsonb_build_object('id',pid);
  end if;
  result:=melody_command_v6(p_action,p_data-'meta',p_actor,p_booking_id);
  -- `meta` is only set by /api/admin/upload, which validates it; the command API refuses photo_add.
  if p_action='photo_add' and admin and jsonb_typeof(p_data->'meta')='object' then
    meta:=p_data->'meta';
    update melody_photos set
      width=(meta->>'width')::int,
      height=(meta->>'height')::int,
      taken_at=(meta->>'taken_at')::timestamptz,
      exif=coalesce(meta->'exif','{}'::jsonb),
      dominant_color=meta->>'dominant_color'
    where id=(result->>'id')::uuid;
  end if;
  return result;
end $$;

create function public.melody_read(p_scope text,p_booking_id uuid default null,p_admin boolean default false)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r jsonb:=melody_read_v5(p_scope,p_booking_id,p_admin);
begin
  -- Clients see the photo's shape and colour, not the photographer's culling or the Drive original.
  if not p_admin and jsonb_typeof(r->'photos')='array' then
    r:=jsonb_set(r,'{photos}',coalesce(
      (select jsonb_agg(x-'pick'-'rating'-'original_path' order by n) from jsonb_array_elements(r->'photos') with ordinality t(x,n)),
      '[]'::jsonb));
  end if;
  return r;
end $$;

revoke all on function public.melody_command(text,jsonb,text,uuid),public.melody_read(text,uuid,boolean)
  from public,anon,authenticated;
grant execute on function public.melody_command(text,jsonb,text,uuid),public.melody_read(text,uuid,boolean)
  to service_role;
