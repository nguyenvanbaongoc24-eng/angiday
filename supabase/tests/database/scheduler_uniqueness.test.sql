begin;
select plan(3);
insert into auth.users (id, aud, role) values ('80000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated');
insert into public.suggestions (user_id, dish_id, meal, local_date, notify_at) values ('80000000-0000-0000-0000-000000000001', 'phobo', 'trua', '2026-12-03', '2026-12-03 05:30:00+00');
select throws_ok($$insert into public.suggestions (user_id, dish_id, meal, local_date) values ('80000000-0000-0000-0000-000000000001', 'phobo', 'trua', '2026-12-03')$$, '23505', null, 'same user meal and local day cannot duplicate');
select lives_ok($$insert into public.suggestions (user_id, dish_id, meal, local_date) values ('80000000-0000-0000-0000-000000000001', 'phobo', 'toi', '2026-12-03')$$, 'different meal is allowed');
select throws_ok($$insert into public.suggestions (user_id, dish_id, meal, local_date) values ('80000000-0000-0000-0000-000000000001', 'phobo', 'trua', null)$$, '23502', null, 'local day is mandatory');
select * from finish();
rollback;
