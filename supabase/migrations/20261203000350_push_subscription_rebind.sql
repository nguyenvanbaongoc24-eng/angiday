-- C2.3: Allow an authenticated user on a shared device to re-bind an existing
-- browser push endpoint to their own user_id without exposing other users' rows.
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
    or p_endpoint !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9]([a-z0-9-]*\.)+push\.apple\.com)/'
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
