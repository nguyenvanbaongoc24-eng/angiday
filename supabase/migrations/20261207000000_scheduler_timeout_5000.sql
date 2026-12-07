-- J2: Raise pg_net HTTP timeout from 2000ms to 5000ms to tolerate Edge Function cold starts.
create or replace function public.trigger_angiday_scheduler()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare endpoint text; shared_secret text;
begin
  select decrypted_secret into endpoint from vault.decrypted_secrets where name = 'angiday_scheduler_url';
  select decrypted_secret into shared_secret from vault.decrypted_secrets where name = 'angiday_scheduler_secret';
  if endpoint is null or endpoint !~ '^https://[a-z0-9-]+\.supabase\.co/functions/v1/scheduler$' or shared_secret is null or length(shared_secret) < 32 then
    raise exception 'Scheduler configuration missing';
  end if;
  return net.http_post(url := endpoint, body := '{}'::jsonb, headers := jsonb_build_object('Content-Type','application/json','x-angiday-cron',shared_secret), timeout_milliseconds := 5000);
end $$;

revoke all on function public.trigger_angiday_scheduler() from public, anon, authenticated, service_role;
