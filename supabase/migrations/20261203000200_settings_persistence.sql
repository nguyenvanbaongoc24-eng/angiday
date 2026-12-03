alter table public.user_settings
  add column location_consent_granted boolean not null default false,
  add column location_consent_updated_at timestamptz,
  add column onboarding_completed boolean not null default false,
  add column theme_layout text not null default 'big' check (theme_layout in ('big', 'compact')),
  add column theme_blur integer not null default 18 check (theme_blur between 0 and 40),
  add column theme_radius integer not null default 22 check (theme_radius between 0 and 40);
alter table public.anchors
  add column anchor_key text check (anchor_key in ('home', 'work')),
  add column address text not null default '',
  alter column lat drop not null,
  alter column lng drop not null,
  add constraint anchors_coordinate_pair check ((lat is null) = (lng is null)),
  add constraint anchors_user_key_unique unique (user_id, anchor_key);

create function public.guard_anchor_consent() returns trigger language plpgsql set search_path = '' as $$
declare consent boolean;
begin
  if new.lat is not null or new.lng is not null then
    select location_consent_granted into consent from public.user_settings where user_id = new.user_id for update;
    if consent is distinct from true then raise exception 'Location consent required' using errcode = '23514'; end if;
  end if;
  return new;
end $$;
create trigger anchors_require_consent before insert or update of lat, lng, user_id on public.anchors for each row execute function public.guard_anchor_consent();

create function public.handle_location_consent() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' or old.location_consent_granted is distinct from new.location_consent_granted then
    new.location_consent_updated_at := now();
  else
    new.location_consent_updated_at := old.location_consent_updated_at;
  end if;
  return new;
end $$;
create trigger settings_consent_timestamp before insert or update on public.user_settings for each row execute function public.handle_location_consent();
create function public.clear_revoked_anchor_coordinates() returns trigger language plpgsql set search_path = '' as $$
begin
  if not new.location_consent_granted then
    update public.anchors set lat = null, lng = null where user_id = new.user_id and (lat is not null or lng is not null);
  end if;
  return new;
end $$;
create trigger settings_clear_revoked_coordinates after update of location_consent_granted on public.user_settings for each row execute function public.clear_revoked_anchor_coordinates();
create function public.clear_deleted_settings_coordinates() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from auth.users where id = old.user_id) then
    update public.anchors set lat = null, lng = null where user_id = old.user_id and (lat is not null or lng is not null);
  end if;
  return old;
end $$;
create trigger settings_clear_deleted_coordinates before delete on public.user_settings for each row execute function public.clear_deleted_settings_coordinates();

create function public.replace_keyed_anchors(items jsonb) returns void language plpgsql set search_path = '' as $$
declare item jsonb; uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items) > 2 then raise exception 'Invalid anchors' using errcode = '22023'; end if;
  if exists (select 1 from jsonb_array_elements(items) x where x->>'key' is null or x->>'key' not in ('home', 'work')) or
     (select count(*) from jsonb_array_elements(items)) <> (select count(distinct x->>'key') from jsonb_array_elements(items) x) then
    raise exception 'Invalid anchor key' using errcode = '22023';
  end if;
  delete from public.anchors where user_id = uid and anchor_key is not null and anchor_key not in (select x->>'key' from jsonb_array_elements(items) x);
  for item in select * from jsonb_array_elements(items) loop
    insert into public.anchors(user_id, anchor_key, name, address, lat, lng)
    values (uid, item->>'key', item->>'label', item->>'address', (item->>'lat')::numeric, (item->>'lng')::numeric)
    on conflict (user_id, anchor_key) do update set name = excluded.name, address = excluded.address, lat = excluded.lat, lng = excluded.lng;
  end loop;
end $$;
revoke all on function public.replace_keyed_anchors(jsonb) from public, anon;
grant execute on function public.replace_keyed_anchors(jsonb) to authenticated;
