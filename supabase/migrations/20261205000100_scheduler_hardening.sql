-- T1: Scheduler hardening
-- 1) Allow finish_scheduler_batch to release 'deferred' claims for retry on next tick.
-- 2) Allow Microsoft Edge WNS push endpoints (*.notify.windows.com) in upsert_push_subscription.

create or replace function public.finish_scheduler_batch(p_results jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if jsonb_typeof(p_results) <> 'array' or jsonb_array_length(p_results) > 200 then
    raise exception 'Invalid results' using errcode = '22023';
  end if;

  -- Release deferred claims (e.g., clock skew where notify_at > now) so they can be re-claimed when due.
  update public.suggestions q set
    claimed_at = null,
    claim_token = null,
    delivery_status = null,
    last_error = null
  from jsonb_to_recordset(p_results) as x(
    id uuid, claim_token uuid, status text, last_error text, attempts integer,
    dish_id text, restaurant_id uuid, seed bigint
  )
  where q.id = x.id
    and q.claim_token = x.claim_token
    and q.claimed_at is not null
    and q.delivery_status is null
    and x.status = 'deferred';

  -- Record terminal delivery outcomes.
  update public.suggestions q set
    delivery_status = x.status,
    last_error = x.last_error,
    attempts = greatest(q.attempts, coalesce(x.attempts, 0)),
    sent_at = case when x.status = 'sent' then now() else q.sent_at end,
    dish_id = coalesce(x.dish_id, q.dish_id),
    restaurant_id = coalesce(x.restaurant_id, q.restaurant_id),
    seed = coalesce(x.seed, q.seed)
  from jsonb_to_recordset(p_results) as x(
    id uuid, claim_token uuid, status text, last_error text, attempts integer,
    dish_id text, restaurant_id uuid, seed bigint
  )
  where q.id = x.id
    and q.claim_token = x.claim_token
    and q.claimed_at is not null
    and q.delivery_status is null
    and x.status in ('sent', 'failed', 'unknown', 'missed');
end $$;

revoke all on function public.finish_scheduler_batch(jsonb) from public, anon, authenticated;
grant execute on function public.finish_scheduler_batch(jsonb) to service_role;

create or replace function public.upsert_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'unauthorized' using errcode = '42501';
  end if;

  if p_endpoint is null
    or char_length(p_endpoint) = 0
    or char_length(p_endpoint) > 2048
    or p_endpoint !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9]([a-z0-9-]*\.)+push\.apple\.com|[a-z0-9]([a-z0-9-]*\.)+notify\.windows\.com)/'
  then
    raise exception 'invalid endpoint' using errcode = '22023';
  end if;

  if p_p256dh is null
    or p_p256dh !~ '^[A-Za-z0-9_-]{87}$'
    or p_auth is null
    or p_auth !~ '^[A-Za-z0-9_-]{22}$'
  then
    raise exception 'invalid push keys' using errcode = '22023';
  end if;

  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (v_uid, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = excluded.user_id,
        p256dh = excluded.p256dh,
        auth = excluded.auth;
end;
$$;

revoke all on function public.upsert_push_subscription(text, text, text) from public, anon;
grant execute on function public.upsert_push_subscription(text, text, text) to authenticated;
