begin;
select plan(5);

-- Invalid slug format is rejected
select throws_ok(
  $$insert into public.restaurants (slug, name, area, rating, review_count, is_placeholder)
    values ('Invalid Slug!', 'Quán Lỗi', 'Quận 1', 4.5, 50, false)$$,
  '23514',
  null,
  'restaurants.slug rejects uppercase or spaces'
);

-- Initial insert by slug succeeds
select lives_ok(
  $$insert into public.restaurants (slug, name, area, rating, review_count, lat, lng, verified_at, is_placeholder)
    values ('pho-test-q1', 'Phở Test Q1', 'Quận 1', 4.5, 50, 10.77689, 106.70090, '2026-12-01T00:00:00+07:00', false)$$,
  'insert curated restaurant with unique slug succeeds'
);

-- Idempotent upsert by slug updates fields without creating a duplicate row
select lives_ok(
  $$insert into public.restaurants (slug, name, area, rating, review_count, lat, lng, verified_at, is_placeholder)
    values ('pho-test-q1', 'Phở Test Q1 (Cập nhật)', 'Quận 1', 4.7, 50, 10.77690, 106.70091, '2026-12-05T00:00:00+07:00', false)
    on conflict (slug) do update set
      name = excluded.name,
      rating = excluded.rating,
      lat = excluded.lat,
      lng = excluded.lng,
      verified_at = excluded.verified_at,
      is_placeholder = excluded.is_placeholder$$,
  'idempotent upsert on slug updates existing row'
);

select is(
  (select count(*)::integer from public.restaurants where slug = 'pho-test-q1'),
  1,
  'upsert on slug keeps exactly 1 row'
);

select is(
  (select rating::text from public.restaurants where slug = 'pho-test-q1'),
  '4.7',
  'upsert on slug persists updated rating'
);

select * from finish();
rollback;
