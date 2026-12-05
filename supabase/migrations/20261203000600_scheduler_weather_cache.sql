create function public.reserve_weather_batch(p_cells jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare cached jsonb; missing jsonb; count_missing integer;
begin
  if jsonb_typeof(p_cells) <> 'array' or jsonb_array_length(p_cells) > 200 then raise exception 'Invalid weather batch' using errcode = '22023'; end if;
  delete from public.weather_cache where expires_at <= now() - interval '1 day';
  with cells as (select distinct round(lat,3) lat, round(lng,3) lng from jsonb_to_recordset(p_cells) as x(lat numeric,lng numeric) where lat between -90 and 90 and lng between -180 and 180)
  select coalesce(jsonb_agg(jsonb_build_object('lat',c.lat,'lng',c.lng,'category',w.category,'temperature',w.temperature)) filter (where w.lat is not null), '[]'::jsonb),
         coalesce(jsonb_agg(jsonb_build_object('lat',c.lat,'lng',c.lng)) filter (where w.lat is null), '[]'::jsonb)
  into cached, missing from cells c left join public.weather_cache w on w.lat = c.lat and w.lng = c.lng and w.expires_at > now();
  count_missing := jsonb_array_length(missing);
  if count_missing > 0 and not public.reserve_weather_units(count_missing) then missing := '[]'::jsonb; end if;
  return jsonb_build_object('cached',cached,'missing',missing);
end $$;
revoke all on function public.reserve_weather_batch(jsonb) from public, anon, authenticated;
grant execute on function public.reserve_weather_batch(jsonb) to service_role;

create function public.store_weather_batch(p_values jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  if jsonb_typeof(p_values) <> 'array' or jsonb_array_length(p_values) > 200 then raise exception 'Invalid weather batch' using errcode = '22023'; end if;
  insert into public.weather_cache(lat,lng,category,temperature,expires_at)
  select round(x.lat,3), round(x.lng,3), x.category, x.temperature, now() + interval '1 hour'
  from jsonb_to_recordset(p_values) as x(lat numeric,lng numeric,category text,temperature numeric)
  where x.lat between -90 and 90 and x.lng between -180 and 180 and x.category in ('mua','nong','mat')
  on conflict (lat,lng) do update set category=excluded.category, temperature=excluded.temperature, expires_at=excluded.expires_at;
end $$;
revoke all on function public.store_weather_batch(jsonb) from public, anon, authenticated;
grant execute on function public.store_weather_batch(jsonb) to service_role;
