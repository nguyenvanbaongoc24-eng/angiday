-- Only timestamps are stored; the limiter never stores email addresses or IPs.
create table public.magic_link_attempts (attempted_at timestamptz not null);
alter table public.magic_link_attempts enable row level security;
revoke all on public.magic_link_attempts from public, anon, authenticated;

create function public.take_magic_link_slot() returns boolean language plpgsql security definer set search_path = '' as $$
declare observed_at timestamptz;
begin
  perform pg_catalog.pg_advisory_xact_lock(4811132101);
  observed_at := pg_catalog.clock_timestamp();
  delete from public.magic_link_attempts where attempted_at <= observed_at - interval '1 minute';
  if (select count(*) from public.magic_link_attempts) >= 60 then return false; end if;
  insert into public.magic_link_attempts (attempted_at) values (observed_at);
  return true;
end $$;
revoke all on function public.take_magic_link_slot() from public;
grant execute on function public.take_magic_link_slot() to anon, authenticated;

create function public.current_session_recent() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.sessions s
    where s.user_id = auth.uid() and s.id::text = auth.jwt()->>'session_id'
      and s.created_at >= statement_timestamp() - interval '15 minutes'
      and s.created_at <= statement_timestamp()
      and (s.not_after is null or s.not_after > statement_timestamp())
  );
$$;
revoke all on function public.current_session_recent() from public, anon;
grant execute on function public.current_session_recent() to authenticated;
