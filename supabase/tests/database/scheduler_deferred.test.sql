begin;
select plan(6);

insert into auth.users(id, aud, role) values
  ('95000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated');
insert into public.user_settings(user_id, meal_times, lead_minutes, location_consent_granted) values
  ('95000000-0000-0000-0000-000000000001', '{"sang":"07:30","trua":"12:00","toi":"19:00"}', 30, true);
insert into public.anchors(id, user_id, name, lat, lng) values
  ('96000000-0000-0000-0000-000000000001', '95000000-0000-0000-0000-000000000001', 'Nhà', 10.777, 106.701);
insert into public.meal_anchors(user_id, meal, anchor_id) values
  ('95000000-0000-0000-0000-000000000001', 'trua', '96000000-0000-0000-0000-000000000001');

-- Verify Microsoft Edge WNS endpoint (*.notify.windows.com) is accepted by upsert_push_subscription
set local role authenticated;
select set_config('request.jwt.claim.sub', '95000000-0000-0000-0000-000000000001', true);
select lives_ok(
  $$select public.upsert_push_subscription('https://wns2-ln2p.notify.windows.com/w/?token=abc', repeat('A', 87), repeat('a', 22))$$,
  'upsert_push_subscription accepts Microsoft Edge WNS *.notify.windows.com'
);
select throws_ok(
  $$select public.upsert_push_subscription('https://notify.windows.com/w/?token=abc', repeat('A', 87), repeat('a', 22))$$,
  '22023',
  null,
  'upsert_push_subscription rejects bare notify.windows.com without subdomain'
);

-- Claim due job as service_role
reset role;
set local role service_role;
with claimed as (
  select (public.claim_scheduler_batch('2026-12-05T04:32:00Z', 20)->'jobs'->0) as job
)
select public.finish_scheduler_batch(
  jsonb_build_array(
    jsonb_build_object(
      'id', (job->>'id')::uuid,
      'claim_token', (job->>'claimToken')::uuid,
      'status', 'deferred',
      'last_error', null,
      'attempts', 0,
      'dish_id', null,
      'restaurant_id', null,
      'seed', null
    )
  )
) from claimed;

reset role;
select is(
  (select claimed_at is null and claim_token is null and delivery_status is null
   from public.suggestions
   where user_id = '95000000-0000-0000-0000-000000000001' and meal = 'trua' and local_date = '2026-12-05'),
  true,
  'deferred finish releases claimed_at, claim_token, and delivery_status'
);

set local role service_role;
select is(
  jsonb_array_length(public.claim_scheduler_batch('2026-12-05T04:33:00Z', 20)->'jobs'),
  1,
  'released deferred job can be re-claimed on subsequent tick'
);

-- Wrong claim_token cannot release or overwrite claim
select public.finish_scheduler_batch(
  jsonb_build_array(
    jsonb_build_object(
      'id', (select id from public.suggestions where user_id = '95000000-0000-0000-0000-000000000001' and meal = 'trua' and local_date = '2026-12-05'),
      'claim_token', gen_random_uuid(),
      'status', 'deferred',
      'last_error', null,
      'attempts', 0
    )
  )
);
reset role;
select is(
  (select claimed_at is not null from public.suggestions
   where user_id = '95000000-0000-0000-0000-000000000001' and meal = 'trua' and local_date = '2026-12-05'),
  true,
  'mismatched claim_token cannot release deferred job'
);

set local role anon;
select throws_ok(
  $$select public.finish_scheduler_batch('[]'::jsonb)$$,
  '42501',
  null,
  'anon cannot call finish_scheduler_batch'
);

select * from finish();
rollback;
