begin;
select plan(8);

insert into auth.users (id, aud, role) values
  ('50000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated'),
  ('50000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated');

-- User A subscribes on shared device (e1) and personal device (e2)
set local role authenticated;
select set_config('request.jwt.claim.sub', '50000000-0000-0000-0000-000000000001', true);

select lives_ok(
  $$select public.upsert_push_subscription('https://fcm.googleapis.com/fcm/send/shared-device', 'p256dh-a1', 'auth-a1')$$,
  'user A can register shared device endpoint'
);
select lives_ok(
  $$select public.upsert_push_subscription('https://fcm.googleapis.com/fcm/send/personal-a', 'p256dh-a2', 'auth-a2')$$,
  'user A can register personal device endpoint'
);
select is((select count(*)::integer from public.push_subscriptions), 2, 'user A sees both own endpoints');

-- User B signs in on the shared device
select set_config('request.jwt.claim.sub', '50000000-0000-0000-0000-000000000002', true);
select is((select count(*)::integer from public.push_subscriptions), 0, 'user B cannot read user A endpoints');

select lives_ok(
  $$select public.upsert_push_subscription('https://fcm.googleapis.com/fcm/send/shared-device', 'p256dh-b1', 'auth-b1')$$,
  'user B can re-bind shared device endpoint to themselves'
);
select is((select count(*)::integer from public.push_subscriptions), 1, 'user B now owns only the shared device endpoint');

-- Switch back to user A: shared device was reassigned, personal device remains intact
select set_config('request.jwt.claim.sub', '50000000-0000-0000-0000-000000000001', true);
select is(
  (select array_agg(endpoint)::text[] from public.push_subscriptions),
  array['https://fcm.googleapis.com/fcm/send/personal-a']::text[],
  'user A no longer owns reassigned shared endpoint but keeps personal endpoint'
);

-- Unauthenticated anon cannot call upsert_push_subscription
reset role;
set local role anon;
select throws_ok(
  $$select public.upsert_push_subscription('https://fcm.googleapis.com/fcm/send/anon', 'p256dh', 'auth')$$,
  '42501',
  null,
  'anon cannot execute upsert_push_subscription'
);

select * from finish();
rollback;
