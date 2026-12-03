begin;
select plan(7);

insert into auth.users (id, aud, role) values
  ('60000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated'),
  ('60000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated');

insert into public.restaurants (id, name, area, rating, review_count, is_placeholder) values
  ('61000000-0000-0000-0000-000000000001', 'Quán Test Feedback 1', 'Quận 1', 4.5, 100, true),
  ('61000000-0000-0000-0000-000000000002', 'Quán Test Feedback 2', 'Quận 3', 4.4, 80, true);

-- User A records 2 negative feedback rows on restaurant 1, and 1 negative on restaurant 2
set local role authenticated;
select set_config('request.jwt.claim.sub', '60000000-0000-0000-0000-000000000001', true);

select lives_ok(
  $$insert into public.feedback (user_id, restaurant_id, positive, reason) values
    ('60000000-0000-0000-0000-000000000001', '61000000-0000-0000-0000-000000000001', false, 'Đợi lâu'),
    ('60000000-0000-0000-0000-000000000001', '61000000-0000-0000-0000-000000000001', false, 'Món nguội'),
    ('60000000-0000-0000-0000-000000000001', '61000000-0000-0000-0000-000000000002', false, 'Hơi mặn')$$,
  'user A can record own feedback'
);

-- Reason length constraint rejects > 300 chars
select throws_ok(
  $$insert into public.feedback (user_id, restaurant_id, positive, reason) values
    ('60000000-0000-0000-0000-000000000001', '61000000-0000-0000-0000-000000000001', false, repeat('x', 301))$$,
  '23514',
  null,
  'feedback reason enforces 300-char limit'
);

-- Only restaurant 1 meets the >= 2 negative threshold for user A
select is(
  (select array_agg(restaurant_id)::uuid[] from (
    select restaurant_id from public.feedback where positive = false group by restaurant_id having count(*) >= 2
  ) blocked),
  array['61000000-0000-0000-0000-000000000001'::uuid],
  'user A has restaurant 1 blocked (>= 2 thumbs-down) and restaurant 2 not blocked (1 thumbs-down)'
);

-- User A cannot write feedback for user B
select throws_ok(
  $$insert into public.feedback (user_id, restaurant_id, positive) values
    ('60000000-0000-0000-0000-000000000002', '61000000-0000-0000-0000-000000000001', false)$$,
  '42501',
  null,
  'user A cannot insert feedback for user B'
);

-- Switch to user B: user B sees 0 feedback rows and has 0 blocked restaurants
select set_config('request.jwt.claim.sub', '60000000-0000-0000-0000-000000000002', true);
select is((select count(*)::integer from public.feedback), 0, 'user B cannot read user A feedback');
select is(
  (select count(*)::integer from (
    select restaurant_id from public.feedback where positive = false group by restaurant_id having count(*) >= 2
  ) blocked),
  0,
  'user A blocklist does not affect user B'
);
select lives_ok(
  $$insert into public.feedback (user_id, restaurant_id, positive) values
    ('60000000-0000-0000-0000-000000000002', '61000000-0000-0000-0000-000000000001', true)$$,
  'user B can independently submit positive feedback for restaurant 1'
);

select * from finish();
rollback;
