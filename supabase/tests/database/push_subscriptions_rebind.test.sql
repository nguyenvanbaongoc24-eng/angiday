begin;
select plan(10);

insert into auth.users (id, aud, role) values
  ('50000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated'),
  ('50000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated');

-- User A subscribes on shared device (e1) and personal device (e2)
set local role authenticated;
select set_config('request.jwt.claim.sub', '50000000-0000-0000-0000-000000000001', true);

select lives_ok(
  $$select public.upsert_push_subscription('https://fcm.googleapis.com/fcm/send/shared-device', repeat('A', 87), repeat('a', 22))$$,
  'user A can register shared device endpoint'
);
select lives_ok(
  $$select public.upsert_push_subscription('https://fcm.googleapis.com/fcm/send/shared-device', repeat('B', 87), repeat('b', 22))$$,
  'user A re-subscribing same endpoint is idempotent'
);
select is((select count(*)::integer from public.push_subscriptions), 1, 'same-user re-subscribe keeps 1 row');

select lives_ok(
  $$select public.upsert_push_subscription('https://fcm.googleapis.com/fcm/send/personal-a', repeat('C', 87), repeat('c', 22))$$,
  'user A can register personal device endpoint'
);
select is((select count(*)::integer from public.push_subscriptions), 2, 'user A sees both own endpoints');

-- Reject non-allowlisted endpoint host in RPC (defense in depth)
select throws_ok(
  $$select public.upsert_push_subscription('https://evil.example/push', repeat('A', 87), repeat('a', 22))$$,
  '22023',
  null,
  'RPC rejects non-allowlisted push host'
);

-- User B signs in on the shared device
select set_config('request.jwt.claim.sub', '50000000-0000-0000-0000-000000000002', true);
select is((select count(*)::integer from public.push_subscriptions), 0, 'user B cannot read user A endpoints');

select lives_ok(
  $$select public.upsert_push_subscription('https://fcm.googleapis.com/fcm/send/shared-device', repeat('D', 87), repeat('d', 22))$$,
  'user B can re-bind shared device endpoint to themselves'
);

-- Switch back to user A: shared device was reassigned, personal device remains intact
select set_config('request.jwt.claim.sub', '50000000-0000-0000-0000-000000000001', true);
select is(
  (select array_agg(endpoint)::text[] from public.push_subscriptions),
  array['https://fcm.googleapis.com/fcm/send/personal-a']::text[],
  'user A no longer owns reassigned shared endpoint but keeps personal endpoint'
);

-- Unauthenticated anon cannot call upsert_push_subscription
reset role;
select set_config('request.jwt.claim.sub', '', true);
set local role anon;
select throws_ok(
  $$select public.upsert_push_subscription('https://fcm.googleapis.com/fcm/send/anon', repeat('A', 87), repeat('a', 22))$$,
  '42501',
  null,
  'anon cannot execute upsert_push_subscription'
);

select * from finish();
rollback;
