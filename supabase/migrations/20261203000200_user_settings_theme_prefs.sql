-- C2.2: Persist theme_prefs, location consent, onboarding flag on user_settings,
-- and anchor_key + address metadata on anchors.
alter table public.user_settings
  add column theme_prefs jsonb not null default '{"themeId":"aurora","layout":"big","blurPx":18,"radiusPx":22}'::jsonb
    check (
      jsonb_typeof(theme_prefs) = 'object'
      and pg_column_size(theme_prefs) <= 4096
      and (
        not (theme_prefs ? 'themeId')
        or theme_prefs->>'themeId' in ('aurora', 'violet', 'glass', 'sunset', 'mono')
      )
      and (
        not (theme_prefs ? 'layout')
        or theme_prefs->>'layout' in ('big', 'compact')
      )
      and (
        not (theme_prefs ? 'blurPx')
        or (
          jsonb_typeof(theme_prefs->'blurPx') = 'number'
          and (theme_prefs->>'blurPx')::numeric between 0 and 40
        )
      )
      and (
        not (theme_prefs ? 'radiusPx')
        or (
          jsonb_typeof(theme_prefs->'radiusPx') = 'number'
          and (theme_prefs->>'radiusPx')::numeric between 0 and 40
        )
      )
    ),
  add column location_consent_granted boolean not null default false,
  add column location_consent_updated_at timestamptz,
  add column onboarding_completed boolean not null default false;

alter table public.anchors
  add column anchor_key text check (anchor_key is null or anchor_key in ('home', 'work')),
  add column address text not null default '' check (char_length(address) <= 300);

create unique index anchors_user_id_anchor_key_uidx
  on public.anchors (user_id, anchor_key)
  where anchor_key is not null;
