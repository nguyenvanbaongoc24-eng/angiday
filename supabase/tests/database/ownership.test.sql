begin;
select plan(3);
insert into auth.users (id, aud, role) values
  ('00000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated');
insert into public.eat_history (user_id, dish_id, eaten_at)
values ('00000000-0000-0000-0000-000000000002', 'phobo', now());
select is((select count(*)::integer from public.dishes), 21, 'seed has 21 dishes');
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
select is((select count(*)::integer from public.eat_history), 0, 'user A cannot read user B history');
select throws_ok($$insert into public.eat_history (user_id, dish_id, eaten_at) values ('00000000-0000-0000-0000-000000000002', 'phobo', now())$$, '42501', null, 'user A cannot write user B history');
select * from finish();
rollback;
