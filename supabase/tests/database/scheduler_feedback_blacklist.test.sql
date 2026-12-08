begin;
select plan(6);

insert into auth.users(id, aud, role) values
  ('92000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated'),
  ('92000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated');

insert into public.user_settings(user_id, meal_times, lead_minutes, location_consent_granted) values
  ('92000000-0000-0000-0000-000000000001', '{"sang":"07:30","trua":"12:00","toi":"19:00"}', 30, true),
  ('92000000-0000-0000-0000-000000000002', '{"sang":"07:30","trua":"12:00","toi":"19:00"}', 30, true);

insert into public.anchors(id, user_id, name, lat, lng) values
  ('93000000-0000-0000-0000-000000000001', '92000000-0000-0000-0000-000000000001', 'Nhà A', 10.776, 106.701),
  ('93000000-0000-0000-0000-000000000002', '92000000-0000-0000-0000-000000000002', 'Nhà B', 10.776, 106.701);

insert into public.meal_anchors(user_id, meal, anchor_id) values
  ('92000000-0000-0000-0000-000000000001', 'trua', '93000000-0000-0000-0000-000000000001'),
  ('92000000-0000-0000-0000-000000000002', 'trua', '93000000-0000-0000-0000-000000000002');

insert into public.push_subscriptions(user_id, endpoint, p256dh, auth) values
  ('92000000-0000-0000-0000-000000000001', 'https://fcm.googleapis.com/fcm/send/blacklist-user-a', repeat('A', 87), repeat('a', 22)),
  ('92000000-0000-0000-0000-000000000002', 'https://fcm.googleapis.com/fcm/send/blacklist-user-b', repeat('B', 87), repeat('b', 22));

insert into public.restaurants(id, name, area, rating, review_count, is_placeholder) values
  ('94000000-0000-0000-0000-000000000001', 'Quán bị ẩn A', 'Quận 1', 4.6, 200, true),
  ('94000000-0000-0000-0000-000000000002', 'Quán 1 lần chê', 'Quận 1', 4.5, 180, true),
  ('94000000-0000-0000-0000-000000000003', 'Quán bình thường', 'Quận 3', 4.4, 150, true);

-- User A downvotes R1 twice (blocked), R2 once + 1 positive (not blocked)
-- User B downvotes R1 once + 2 positive (not blocked; unaffected by User A)
insert into public.feedback(user_id, restaurant_id, positive) values
  ('92000000-0000-0000-0000-000000000001', '94000000-0000-0000-0000-000000000001', false),
  ('92000000-0000-0000-0000-000000000001', '94000000-0000-0000-0000-000000000001', false),
  ('92000000-0000-0000-0000-000000000001', '94000000-0000-0000-0000-000000000002', false),
  ('92000000-0000-0000-0000-000000000001', '94000000-0000-0000-0000-000000000002', true),
  ('92000000-0000-0000-0000-000000000002', '94000000-0000-0000-0000-000000000001', false),
  ('92000000-0000-0000-0000-000000000002', '94000000-0000-0000-0000-000000000001', true),
  ('92000000-0000-0000-0000-000000000002', '94000000-0000-0000-0000-000000000001', true);

set local role service_role;
create temp table batch_out as
select public.claim_scheduler_batch('2026-12-03T04:32:00Z', 20) as payload;

select is(
  jsonb_array_length((select payload->'jobs' from batch_out)),
  2,
  'claims both due users'
);

select is(
  (select j->'blacklistRestaurantIds'
   from batch_out, jsonb_array_elements(payload->'jobs') j
   where j->>'userId' = '92000000-0000-0000-0000-000000000001'),
  '["94000000-0000-0000-0000-000000000001"]'::jsonb,
  'user A receives only restaurants with >= 2 negative feedbacks'
);

select is(
  (select j->'blacklistRestaurantIds'
   from batch_out, jsonb_array_elements(payload->'jobs') j
   where j->>'userId' = '92000000-0000-0000-0000-000000000002'),
  '[]'::jsonb,
  'user B blacklist is empty and isolated from user A'
);

reset role;

select ok(
  (select prosecdef and 'search_path=""' = any(proconfig)
   from pg_proc
   where pronamespace = 'public'::regnamespace
     and proname = 'claim_scheduler_batch'),
  'claim_scheduler_batch preserves security definer and empty search_path'
);

set local role authenticated;
select throws_ok(
  $$select public.claim_scheduler_batch(now(), 20)$$,
  '42501',
  null,
  'authenticated role cannot call claim_scheduler_batch'
);

set local role anon;
select throws_ok(
  $$select public.claim_scheduler_batch(now(), 20)$$,
  '42501',
  null,
  'anon role cannot call claim_scheduler_batch'
);

select * from finish();
rollback;
