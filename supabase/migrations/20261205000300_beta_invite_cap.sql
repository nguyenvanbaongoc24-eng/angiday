-- T4: Closed-beta user cap and invite gate via Supabase Auth Hook ("before user created").
-- Protects free-tier quotas (default max_users = 50) without exposing invite lists to clients.

create table public.beta_config (
  id integer primary key default 1 check (id = 1),
  max_users integer not null default 50 check (max_users >= 0),
  require_invite boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.beta_config enable row level security;
revoke all on public.beta_config from public, anon, authenticated;

insert into public.beta_config (id, max_users, require_invite)
values (1, 50, true)
on conflict (id) do nothing;

create table public.beta_invites (
  id uuid primary key default gen_random_uuid(),
  email text unique check (email is null or email = lower(trim(email))),
  invite_code text unique check (invite_code is null or char_length(invite_code) between 6 and 64),
  used_at timestamptz,
  created_at timestamptz not null default now(),
  check (email is not null or invite_code is not null)
);
alter table public.beta_invites enable row level security;
revoke all on public.beta_invites from public, anon, authenticated;

create or replace function public.before_user_created_beta_guard(event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_max_users integer;
  v_require_invite boolean;
  v_current_users bigint;
  v_email text;
  v_code text;
  v_invite_id uuid;
begin
  -- Serialize concurrent signups so the max_users cap cannot be raced.
  perform pg_catalog.pg_advisory_xact_lock(4811132109);

  select max_users, require_invite
    into v_max_users, v_require_invite
  from public.beta_config
  where id = 1;

  if v_max_users is null then
    return jsonb_build_object(
      'error', jsonb_build_object('http_code', 403, 'message', 'beta_full')
    );
  end if;

  select count(*) into v_current_users from auth.users;
  if v_current_users >= v_max_users then
    return jsonb_build_object(
      'error', jsonb_build_object('http_code', 403, 'message', 'beta_full')
    );
  end if;

  if coalesce(v_require_invite, true) then
    v_email := lower(trim(coalesce(event->'user'->>'email', '')));
    v_code := trim(coalesce(event->'user'->'user_metadata'->>'invite_code', ''));

    select id into v_invite_id
    from public.beta_invites
    where used_at is null
      and (
        (v_email <> '' and email = v_email)
        or (v_code <> '' and invite_code = v_code)
      )
    order by created_at asc
    limit 1
    for update;

    if v_invite_id is null then
      return jsonb_build_object(
        'error', jsonb_build_object('http_code', 403, 'message', 'beta_not_invited')
      );
    end if;

    update public.beta_invites
    set used_at = now()
    where id = v_invite_id;
  end if;

  return '{}'::jsonb;
end;
$$;

grant usage on schema public to supabase_auth_admin;
revoke all on function public.before_user_created_beta_guard(jsonb) from public, anon, authenticated;
grant execute on function public.before_user_created_beta_guard(jsonb) to supabase_auth_admin;
