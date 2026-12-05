begin;
select plan(9);

-- Seed two users and two suggestions owned by user A
insert into auth.users (id, email)
values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'beta-a@example.com'),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'beta-b@example.com')
on conflict (id) do nothing;

insert into public.suggestions (id, user_id, dish_id, meal, local_date)
values
  ('11111111-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'phobo', 'sang', '2026-12-05'),
  ('22222222-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001', 'comtam', 'trua', '2026-12-05');

-- Act as user A
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);

select is(
  public.record_suggestion_metric('11111111-0000-4000-8000-000000000001', 'opened'),
  true,
  'owner can record opened_at on own suggestion'
);

select is(
  (select opened_at is not null from public.suggestions where id = '11111111-0000-4000-8000-000000000001'),
  true,
  'opened_at is populated after recording opened'
);

select is(
  public.record_suggestion_metric('11111111-0000-4000-8000-000000000001', 'directions_clicked'),
  true,
  'owner can record directions_clicked_at on own suggestion'
);

select is(
  (select directions_clicked_at is not null from public.suggestions where id = '11111111-0000-4000-8000-000000000001'),
  true,
  'directions_clicked_at is populated after recording directions_clicked'
);

select throws_ok(
  $$select public.record_suggestion_metric('11111111-0000-4000-8000-000000000001', 'unknown_event')$$,
  '22023',
  null,
  'invalid event name is rejected'
);

-- Act as user B and try to tamper with user A's unopened suggestion
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated"}', true);

select is(
  public.record_suggestion_metric('22222222-0000-4000-8000-000000000002', 'opened'),
  false,
  'another user cannot record opened_at via RPC'
);

select is(
  public.record_suggestion_metric('22222222-0000-4000-8000-000000000002', 'directions_clicked'),
  false,
  'another user cannot record directions_clicked_at via RPC'
);

-- Direct UPDATE must also be blocked by RLS (0 rows updated)
update public.suggestions
set opened_at = now()
where id = '22222222-0000-4000-8000-000000000002';

reset role;
select is(
  (select opened_at is null and directions_clicked_at is null from public.suggestions where id = '22222222-0000-4000-8000-000000000002'),
  true,
  'user A suggestion metrics remain untouched after user B attempts RPC and direct UPDATE'
);

-- Anon cannot call the RPC at all
set local role anon;
select throws_ok(
  $$select public.record_suggestion_metric('22222222-0000-4000-8000-000000000002', 'opened')$$,
  '42501',
  null,
  'anon cannot execute record_suggestion_metric'
);

select * from finish();
rollback;
