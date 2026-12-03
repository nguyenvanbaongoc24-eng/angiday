begin;
select plan(5);
insert into auth.users (id, aud, role) values
  ('10000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated'),
  ('10000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated');
insert into public.user_settings (user_id, location_consent_granted) values ('10000000-0000-0000-0000-000000000001', true), ('10000000-0000-0000-0000-000000000002', true);
insert into public.anchors (id, user_id, name, lat, lng) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'A', 0, 0),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', 'B', 0, 0);
insert into public.meal_anchors values ('10000000-0000-0000-0000-000000000002', 'trua', '20000000-0000-0000-0000-000000000002');
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
select is((select count(*)::integer from public.meal_anchors), 0, 'cannot read another user mapping');
select lives_ok($$insert into public.meal_anchors values ('10000000-0000-0000-0000-000000000001', 'trua', '20000000-0000-0000-0000-000000000001')$$, 'can map own anchor');
select is((select count(*)::integer from public.meal_anchors), 1, 'can read own mapping');
select throws_ok($$insert into public.meal_anchors values ('10000000-0000-0000-0000-000000000001', 'toi', '20000000-0000-0000-0000-000000000002')$$, '23503', null, 'cannot map another user anchor');
reset role;
set local role service_role;
select lives_ok($$insert into public.suggestions (user_id, dish_id, meal, local_date, seed) values ('10000000-0000-0000-0000-000000000001', 'phobo', 'trua', '2025-01-29', 1)$$, 'server role can persist selection');
select * from finish();
rollback;
