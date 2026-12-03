begin;
select plan(10);
insert into auth.users (id, aud, role) values
  ('00000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated');
insert into public.eat_history (user_id, dish_id, eaten_at)
values ('00000000-0000-0000-0000-000000000002', 'phobo', now());
select is((select count(*)::integer from public.dishes), 21, 'seed has 21 dishes');
select throws_ok($$insert into public.dishes values ('bad-temp', 'test', array['sang'], 'bad', false, '{}', '{}')$$, '23514', null, 'dish temperature is constrained');
select throws_ok($$insert into public.dishes values ('bad-meal', 'test', array['bad'], 'nong', false, '{}', '{}')$$, '23514', null, 'dish meals are constrained');
select throws_ok($$insert into public.user_settings (user_id, lead_minutes) values ('00000000-0000-0000-0000-000000000001', 60)$$, '23514', null, 'lead minutes are constrained');
select throws_ok($$insert into public.user_settings (user_id, theme) values ('00000000-0000-0000-0000-000000000001', 'bad')$$, '23514', null, 'theme is constrained');
select throws_ok($$insert into public.suggestions (user_id, dish_id, meal) values ('00000000-0000-0000-0000-000000000001', 'phobo', 'bad')$$, '23514', null, 'suggestion meal is constrained');
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
select is((select count(*)::integer from public.eat_history), 0, 'user A cannot read user B history');
select throws_ok($$insert into public.eat_history (user_id, dish_id, eaten_at) values ('00000000-0000-0000-0000-000000000002', 'phobo', now())$$, '42501', null, 'user A cannot write user B history');
select throws_ok($$insert into public.dishes values ('new-dish', 'test', array['sang'], 'nong', false, '{}', '{}')$$, '42501', null, 'authenticated cannot insert dishes');
select throws_ok($$insert into public.suggestions (user_id, dish_id, meal) values ('00000000-0000-0000-0000-000000000001', 'phobo', 'sang')$$, '42501', null, 'authenticated cannot insert suggestions');
select * from finish();
rollback;
