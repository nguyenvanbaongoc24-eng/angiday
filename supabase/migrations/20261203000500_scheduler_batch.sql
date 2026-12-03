alter table public.suggestions alter column dish_id drop not null;
alter table public.suggestions rename column delivery_claimed_at to claimed_at;
alter table public.suggestions add column claim_token uuid;
alter table public.suggestions add column attempts integer not null default 0 check (attempts >= 0);
alter table public.suggestions add column last_error text;
alter table public.suggestions drop constraint suggestions_delivery_status_check;
alter table public.suggestions add constraint suggestions_delivery_status_check check (delivery_status in ('sent','failed','unknown','missed','deferred'));

create table public.weather_daily_usage (usage_day date primary key, units integer not null check (units between 0 and 10000));
alter table public.weather_daily_usage enable row level security;
revoke all on public.weather_daily_usage from public, anon, authenticated;
create table public.weather_reservations (reserved_at timestamptz not null, units integer not null check (units > 0));
alter table public.weather_reservations enable row level security;
revoke all on public.weather_reservations from public, anon, authenticated;
create table public.weather_cache (lat numeric(5,3) not null, lng numeric(6,3) not null, category text not null check (category in ('mua','nong','mat')), temperature numeric, expires_at timestamptz not null, primary key (lat,lng));
alter table public.weather_cache enable row level security;
revoke all on public.weather_cache from public, anon, authenticated;

create function public.reserve_weather_units(p_units integer) returns boolean language plpgsql security definer set search_path = '' as $$
declare observed_at timestamptz; used_day bigint; used_hour bigint; used_minute bigint;
begin
  if p_units is null or p_units < 1 or p_units >= 600 then return false; end if;
  perform pg_catalog.pg_advisory_xact_lock(4811132102);
  observed_at := pg_catalog.clock_timestamp();
  delete from public.weather_reservations where reserved_at <= observed_at - interval '1 day';
  select coalesce(sum(units),0), coalesce(sum(units) filter (where reserved_at > observed_at - interval '1 hour'),0), coalesce(sum(units) filter (where reserved_at > observed_at - interval '1 minute'),0)
  into used_day, used_hour, used_minute from public.weather_reservations;
  if used_day + p_units >= 10000 or used_hour + p_units >= 5000 or used_minute + p_units >= 600 then return false; end if;
  insert into public.weather_reservations(reserved_at,units) values (observed_at,p_units);
  insert into public.weather_daily_usage(usage_day, units) values ((observed_at at time zone 'UTC')::date, p_units)
  on conflict (usage_day) do update set units = public.weather_daily_usage.units + excluded.units;
  return true;
end $$;
revoke all on function public.reserve_weather_units(integer) from public, anon, authenticated;
grant execute on function public.reserve_weather_units(integer) to service_role;

create function public.claim_scheduler_batch(p_now timestamptz, p_limit integer default 20) returns jsonb language plpgsql security definer set search_path = '' as $$
declare token uuid := gen_random_uuid(); result jsonb;
begin
  if p_now is null or p_limit < 1 or p_limit > 200 then raise exception 'Invalid batch' using errcode = '22023'; end if;
  with due as (
    select s.user_id, m.meal, days.day::date as local_date,
      ((days.day::date + case when (s.meal_times->>m.meal) ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then (s.meal_times->>m.meal)::time else null end) at time zone 'Asia/Ho_Chi_Minh') - make_interval(mins => s.lead_minutes) as notify_at
    from public.user_settings s
    cross join (values ('sang'), ('trua'), ('toi')) m(meal)
    cross join lateral generate_series((p_now at time zone 'Asia/Ho_Chi_Minh')::date - 1, (p_now at time zone 'Asia/Ho_Chi_Minh')::date + 1, interval '1 day') days(day)
    join public.meal_anchors ma on ma.user_id = s.user_id and ma.meal = m.meal
    join public.anchors a on a.id = ma.anchor_id and a.user_id = s.user_id
    where s.location_consent_granted and not s.quiet_mode and a.lat is not null and a.lng is not null
      and exists (select 1 from public.push_subscriptions p where p.user_id = s.user_id)
  )
  insert into public.suggestions(user_id, meal, local_date, notify_at)
  select user_id, meal, local_date, notify_at from due where notify_at <= p_now and notify_at >= p_now - interval '1 day'
  on conflict (user_id, meal, local_date) do update set notify_at = excluded.notify_at where public.suggestions.notify_at is null;

  update public.suggestions set delivery_status = case when claimed_at is null then 'missed' else 'unknown' end, last_error = 'expired'
  where sent_at is null and delivery_status is null and notify_at < p_now - interval '20 minutes';

  with picked as (
    select q.id from public.suggestions q
    join public.user_settings s on s.user_id = q.user_id
    join public.meal_anchors m on m.user_id = q.user_id and m.meal = q.meal
    join public.anchors a on a.id = m.anchor_id and a.user_id = q.user_id
    where q.notify_at <= p_now and q.notify_at >= p_now - interval '20 minutes' and q.claimed_at is null and q.sent_at is null
      and q.delivery_status is null and s.location_consent_granted and not s.quiet_mode and a.lat is not null and a.lng is not null
      and exists (select 1 from public.push_subscriptions p where p.user_id = q.user_id)
    order by q.notify_at, q.id for update of q skip locked limit p_limit
  ), claimed as (
    update public.suggestions q set claimed_at = p_now, claim_token = token, attempts = q.attempts + 1
    from picked where q.id = picked.id returning q.*
  )
  select jsonb_build_object(
    'jobs', coalesce(jsonb_agg(jsonb_build_object(
      'id', q.id, 'claimToken', q.claim_token, 'userId', q.user_id, 'meal', q.meal, 'localDate', q.local_date, 'notifyAt', q.notify_at,
      'anchor', jsonb_build_object('name', a.name, 'lat', a.lat, 'lng', a.lng),
      'settings', jsonb_build_object('avoid', s.avoid_tags, 'window', s.repeat_window, 'minRating', s.min_rating, 'minReviews', s.min_reviews),
      'selection', case when q.seed is not null and q.dish_id is not null and q.restaurant_id is not null then jsonb_build_object('dishId',q.dish_id,'restaurantId',q.restaurant_id,'seed',q.seed) else null end,
      'history', coalesce((select jsonb_agg(jsonb_build_object('id',h.dish_id,'eatenAt',h.eaten_at)) from public.eat_history h where h.user_id = q.user_id and h.eaten_at >= p_now - interval '31 days'), '[]'::jsonb),
      'subscriptions', coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'endpoint',p.endpoint,'keys',jsonb_build_object('p256dh',p.p256dh,'auth',p.auth))) from public.push_subscriptions p where p.user_id = q.user_id), '[]'::jsonb)
    )), '[]'::jsonb),
    'catalog', case when count(q.id) > 0 then jsonb_build_object('dishes',coalesce((select jsonb_agg(to_jsonb(d)) from public.dishes d),'[]'::jsonb),'restaurants',coalesce((select jsonb_agg(to_jsonb(r)) from public.restaurants r),'[]'::jsonb),'links',coalesce((select jsonb_agg(to_jsonb(l)) from public.dish_restaurants l),'[]'::jsonb)) else jsonb_build_object('dishes','[]'::jsonb,'restaurants','[]'::jsonb,'links','[]'::jsonb) end
  ) into result from claimed q join public.user_settings s on s.user_id = q.user_id join public.meal_anchors m on m.user_id = q.user_id and m.meal = q.meal join public.anchors a on a.user_id = q.user_id and a.id = m.anchor_id;
  return result;
end $$;
revoke all on function public.claim_scheduler_batch(timestamptz,integer) from public, anon, authenticated;
grant execute on function public.claim_scheduler_batch(timestamptz,integer) to service_role;

create function public.finish_scheduler_batch(p_results jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  if jsonb_typeof(p_results) <> 'array' or jsonb_array_length(p_results) > 200 then raise exception 'Invalid results' using errcode = '22023'; end if;
  update public.suggestions q set
    delivery_status = x.status, last_error = x.last_error, attempts = greatest(q.attempts, coalesce(x.attempts, 0)),
    sent_at = case when x.status = 'sent' then now() else q.sent_at end,
    dish_id = coalesce(x.dish_id, q.dish_id), restaurant_id = coalesce(x.restaurant_id, q.restaurant_id), seed = coalesce(x.seed, q.seed)
  from jsonb_to_recordset(p_results) as x(id uuid, claim_token uuid, status text, last_error text, attempts integer, dish_id text, restaurant_id uuid, seed bigint)
  where q.id = x.id and q.claim_token = x.claim_token and q.claimed_at is not null and q.delivery_status is null and x.status in ('sent','failed','unknown','missed');
end $$;
revoke all on function public.finish_scheduler_batch(jsonb) from public, anon, authenticated;
grant execute on function public.finish_scheduler_batch(jsonb) to service_role;
