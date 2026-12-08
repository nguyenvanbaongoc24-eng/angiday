begin;
select plan(9);

select lives_ok(
  $$insert into public.dishes (id, name, meals, temp, is_veg, avoid_tags, illustration, image_url)
    values ('k2_null', 'Món không ảnh', array['trua'], 'nong', false, '{}', '{}'::jsonb, null)$$,
  'allows null image_url'
);

select lives_ok(
  $$insert into public.dishes (id, name, meals, temp, is_veg, avoid_tags, illustration, image_url)
    values ('k2_local', 'Phở bò ảnh local', array['sang'], 'nong', false, '{}', '{}'::jsonb, '/dishes/phobo.webp')$$,
  'allows local /dishes/ image_url'
);

select lives_ok(
  $$insert into public.dishes (id, name, meals, temp, is_veg, avoid_tags, illustration, image_url)
    values ('k2_storage', 'Cơm tấm Storage', array['trua'], 'tt', false, '{}', '{}'::jsonb, 'https://hdhvmnzrylorpetkxysa.supabase.co/storage/v1/object/public/dishes/comtam.webp')$$,
  'allows Supabase Storage public bucket image_url'
);

select throws_ok(
  $$insert into public.dishes (id, name, meals, temp, is_veg, avoid_tags, illustration, image_url)
    values ('k2_hotlink', 'Hotlink web', array['trua'], 'tt', false, '{}', '{}'::jsonb, 'https://random-web.example/pho.jpg')$$,
  '23514',
  null,
  'rejects arbitrary external web hotlink image_url'
);

select throws_ok(
  $$insert into public.dishes (id, name, meals, temp, is_veg, avoid_tags, illustration, image_url)
    values ('k2_traversal', 'Path traversal', array['trua'], 'tt', false, '{}', '{}'::jsonb, '/dishes/../icons/icon-192.png')$$,
  '23514',
  null,
  'rejects path traversal in local image_url'
);

select throws_ok(
  $$insert into public.dishes (id, name, meals, temp, is_veg, avoid_tags, illustration, image_url)
    values ('k2_encoded', 'Encoded traversal', array['trua'], 'tt', false, '{}', '{}'::jsonb, 'https://hdhvmnzrylorpetkxysa.supabase.co/storage/v1/object/public/dishes/%2e%2e/private/a.jpg')$$,
  '23514',
  null,
  'rejects percent-encoded path traversal in Storage image_url'
);

select throws_ok(
  $$insert into public.dishes (id, name, meals, temp, is_veg, avoid_tags, illustration, image_url)
    values ('k2_double_slash', 'Double slash', array['trua'], 'tt', false, '{}', '{}'::jsonb, '/dishes//phobo.webp')$$,
  '23514',
  null,
  'rejects double slash in local image_url'
);

select throws_ok(
  $$insert into public.dishes (id, name, meals, temp, is_veg, avoid_tags, illustration, image_url)
    values ('k2_no_object', 'Missing object segment', array['trua'], 'tt', false, '{}', '{}'::jsonb, 'https://hdhvmnzrylorpetkxysa.supabase.co/storage/v1/object/public/dishes')$$,
  '23514',
  null,
  'rejects Storage URL missing object path'
);

select throws_ok(
  $$insert into public.dishes (id, name, meals, temp, is_veg, avoid_tags, illustration, image_url)
    values ('k2_proto', 'Protocol relative', array['trua'], 'tt', false, '{}', '{}'::jsonb, '//evil.example/pho.jpg')$$,
  '23514',
  null,
  'rejects protocol-relative image_url'
);

select * from finish();
rollback;
