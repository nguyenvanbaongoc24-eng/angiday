create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Request headers remain in pg_net's transient queue until delivery. Restrict SQL access.
revoke all on table net.http_request_queue, net._http_response from public, anon, authenticated;

create function public.trigger_angiday_scheduler() returns bigint language plpgsql security definer set search_path = '' as $$
declare endpoint text; shared_secret text;
begin
  select decrypted_secret into endpoint from vault.decrypted_secrets where name = 'angiday_scheduler_url';
  select decrypted_secret into shared_secret from vault.decrypted_secrets where name = 'angiday_scheduler_secret';
  if endpoint is null or endpoint !~ '^https://[a-z0-9-]+\.supabase\.co/functions/v1/scheduler$' or shared_secret is null or length(shared_secret) < 32 then
    raise exception 'Scheduler configuration missing';
  end if;
  return net.http_post(url := endpoint, body := '{}'::jsonb, headers := jsonb_build_object('Content-Type','application/json','x-angiday-cron',shared_secret), timeout_milliseconds := 2000);
end $$;
revoke all on function public.trigger_angiday_scheduler() from public, anon, authenticated, service_role;

-- The owner schedules this function after configuring Vault and Edge secrets.
