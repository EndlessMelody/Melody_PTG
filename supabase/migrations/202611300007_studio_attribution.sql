-- Keep manual inquiry attribution when converting an inquiry to a booking.
alter table public.melody_requests add column source_post_id uuid references public.melody_facebook_posts;
alter function public.melody_command(text,jsonb,text,uuid) rename to melody_command_v4;
revoke all on function public.melody_command_v4(text,jsonb,text,uuid) from public,anon,authenticated,service_role;
create function public.melody_command(p_action text,p_data jsonb,p_actor text,p_booking_id uuid default null)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare data jsonb:=p_data; result jsonb; source uuid; b melody_bookings; current_total bigint; begin
  if p_action='request_update' and p_actor like 'admin:%' and p_data ? 'source_post_id' then
    source:=(p_data->>'source_post_id')::uuid;
    if source is not null and not exists(select 1 from melody_facebook_posts where id=source) then raise exception 'NOT_FOUND'; end if;
    result:=melody_command_v4(p_action,p_data,p_actor,p_booking_id);
    update melody_requests set source_post_id=source where id=(p_data->>'id')::uuid and status<>'converted';
    return result;
  end if;
  if p_action='booking_create' and p_actor like 'admin:%' and p_data->>'source_post_id' is null and p_data->>'request_id' is not null then
    select source_post_id into source from melody_requests where id=(p_data->>'request_id')::uuid;
    if source is not null then data:=data||jsonb_build_object('source_post_id',source); end if;
  end if;
  if p_action='selection_lock' and (p_actor='client' or p_actor like 'admin:%') then
    select * into b from melody_bookings where id=p_booking_id for update;
    if b.selection_locked and p_data ? 'expected_total' then
      current_total:=(b.quote->>'amount')::bigint+b.extra_approved+coalesce((select sum(c.amount) from melody_charges c where c.booking_id=b.id and c.status='active'),0);
      if (p_data->>'expected_total')::bigint<>current_total then raise exception 'VERSION_CONFLICT'; end if;
    end if;
  end if;
  result:=melody_command_v4(p_action,data,p_actor,p_booking_id);
  if p_action='selection_lock' and b.id is not null and not b.selection_locked then
    update melody_operation_events set details=details||jsonb_build_object('selections',coalesce((select jsonb_agg(jsonb_build_object('photo_id',s.photo_id,'filename',p.filename,'kind',p.kind,'note',s.note)) from melody_selections s join melody_photos p on p.id=s.photo_id where s.booking_id=b.id),'[]'))
      where booking_id=b.id and action='selection_billed' and (details->>'version')::int=(result->>'version')::int;
  end if;
  return result;
end $$;
revoke all on function public.melody_command(text,jsonb,text,uuid) from public,anon,authenticated;
grant execute on function public.melody_command(text,jsonb,text,uuid) to service_role;
