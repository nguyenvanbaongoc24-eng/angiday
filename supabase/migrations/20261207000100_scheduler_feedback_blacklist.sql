-- I7: Include per-user restaurant blocklist (>= 2 negative feedback rows) in claim_scheduler_batch
-- so scheduled push notifications respect the same 2x thumbs-down exclusion as Home (/).

create or replace function public.claim_scheduler_batch(p_now timestamptz, p_limit integer default 20)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  token uuid := gen_random_uuid();
  result jsonb;
begin
  if p_now is null or p_limit < 1 or p_limit > 200 then
    raise exception 'Invalid batch' using errcode = '22023';
  end if;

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
      'blacklistRestaurantIds', coalesce((select jsonb_agg(b.restaurant_id order by b.restaurant_id) from (select f.restaurant_id from public.feedback f where f.user_id = q.user_id and f.positive = false group by f.restaurant_id having count(*) >= 2) b), '[]'::jsonb),
      'subscriptions', coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'endpoint',p.endpoint,'keys',jsonb_build_object('p256dh',p.p256dh,'auth',p.auth))) from public.push_subscriptions p where p.user_id = q.user_id), '[]'::jsonb)
    )), '[]'::jsonb),
    'catalog', case when count(q.id) > 0 then jsonb_build_object('dishes',coalesce((select jsonb_agg(to_jsonb(d)) from public.dishes d),'[]'::jsonb),'restaurants',coalesce((select jsonb_agg(to_jsonb(r)) from public.restaurants r),'[]'::jsonb),'links',coalesce((select jsonb_agg(to_jsonb(l)) from public.dish_restaurants l),'[]'::jsonb)) else jsonb_build_object('dishes','[]'::jsonb,'restaurants','[]'::jsonb,'links','[]'::jsonb) end
  ) into result from claimed q join public.user_settings s on s.user_id = q.user_id join public.meal_anchors m on m.user_id = q.user_id and m.meal = q.meal join public.anchors a on a.user_id = q.user_id and a.id = m.anchor_id;
  return result;
end $$;

revoke all on function public.claim_scheduler_batch(timestamptz, integer) from public, anon, authenticated;
grant execute on function public.claim_scheduler_batch(timestamptz, integer) to service_role;
