begin;
select plan(12);

insert into auth.users (id, aud, role) values
  ('30000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated'),
  ('30000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated');

-- Seed user B's settings, anchor, and meal_anchor as superuser
insert into public.user_settings (
  user_id, avoid_tags, repeat_window, min_rating, lead_minutes, theme, theme_prefs, location_consent_granted, onboarding_completed
) values (
  '30000000-0000-0000-0000-000000000002',
  array['haisan'],
  30,
  4.3,
  15,
  'violet',
  '{"themeId":"violet","layout":"compact","blurPx":14,"radiusPx":18}'::jsonb,
  true,
  true
);

insert into public.anchors (id, user_id, anchor_key, name, address, lat, lng) values
  ('40000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000002', 'home', 'Nhà B', 'Quận 3', 10.782, 106.688);

insert into public.meal_anchors (user_id, meal, anchor_id) values
  ('30000000-0000-0000-0000-000000000002', 'sang', '40000000-0000-0000-0000-000000000002');

-- Check theme_prefs constraints
select throws_ok(
  $$insert into public.user_settings (user_id, theme_prefs) values ('30000000-0000-0000-0000-000000000001', '[]'::jsonb)$$,
  '23514',
  null,
  'theme_prefs rejects non-object JSON'
);

select throws_ok(
  $$insert into public.user_settings (user_id, theme_prefs) values ('30000000-0000-0000-0000-000000000001', '{"themeId":"invalid"}'::jsonb)$$,
  '23514',
  null,
  'theme_prefs rejects invalid themeId'
);

select throws_ok(
  $$insert into public.user_settings (user_id, theme_prefs) values ('30000000-0000-0000-0000-000000000001', '{"layout":"huge"}'::jsonb)$$,
  '23514',
  null,
  'theme_prefs rejects invalid layout'
);

-- Switch to authenticated user A
set local role authenticated;
select set_config('request.jwt.claim.sub', '30000000-0000-0000-0000-000000000001', true);

-- User A cannot read user B's settings or anchors
select is((select count(*)::integer from public.user_settings), 0, 'user A cannot read user B settings');
select is((select count(*)::integer from public.anchors), 0, 'user A cannot read user B anchors');
select is((select count(*)::integer from public.meal_anchors), 0, 'user A cannot read user B meal_anchors');

-- User A cannot write user B's settings or anchors
select throws_ok(
  $$insert into public.user_settings (user_id, min_rating) values ('30000000-0000-0000-0000-000000000002', 4.5)$$,
  '42501',
  null,
  'user A cannot insert user B settings'
);

update public.user_settings set min_rating = 3.5 where user_id = '30000000-0000-0000-0000-000000000002';
select throws_ok(
  $$insert into public.anchors (user_id, anchor_key, name, lat, lng) values ('30000000-0000-0000-0000-000000000002', 'work', 'Hack', 10.777, 106.701)$$,
  '42501',
  null,
  'user A cannot insert user B anchors'
);

-- User A CAN write and read own settings, anchor, and meal_anchor
select lives_ok(
  $$insert into public.user_settings (user_id, theme, theme_prefs, location_consent_granted, onboarding_completed)
    values ('30000000-0000-0000-0000-000000000001', 'sunset', '{"themeId":"sunset","layout":"big","blurPx":20,"radiusPx":24}'::jsonb, true, true)$$,
  'user A can write own settings with theme_prefs'
);

select lives_ok(
  $$insert into public.anchors (id, user_id, anchor_key, name, address, lat, lng)
    values ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'home', 'Nhà A', 'Quận 1', 10.777, 106.701)$$,
  'user A can write own anchor'
);

select lives_ok(
  $$insert into public.meal_anchors (user_id, meal, anchor_id)
    values ('30000000-0000-0000-0000-000000000001', 'sang', '40000000-0000-0000-0000-000000000001')$$,
  'user A can map own meal_anchor'
);

-- Verify as superuser that user B's settings were NOT modified by user A's UPDATE attempt
reset role;
select is(
  (select min_rating::text from public.user_settings where user_id = '30000000-0000-0000-0000-000000000002'),
  '4.3',
  'user A UPDATE did not modify user B settings'
);

select * from finish();
rollback;
