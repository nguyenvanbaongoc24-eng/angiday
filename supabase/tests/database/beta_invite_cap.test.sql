begin;
select plan(9);

-- Default config is 50 max_users and require_invite = true
select is(
  (select max_users from public.beta_config where id = 1),
  50,
  'beta_config defaults max_users to 50'
);

-- Uninvited email is blocked with beta_not_invited
select is(
  (select public.before_user_created_beta_guard('{"user":{"email":"stranger@example.com"}}'::jsonb)->'error'->>'message'),
  'beta_not_invited',
  'uninvited user is rejected with beta_not_invited'
);

-- Invited email is allowed and consumes the invite
insert into public.beta_invites (email) values ('invited@example.com');
select is(
  (select public.before_user_created_beta_guard('{"user":{"email":"Invited@Example.com"}}'::jsonb)),
  '{}'::jsonb,
  'invited email (case-insensitive) is allowed'
);
select is(
  (select used_at is not null from public.beta_invites where email = 'invited@example.com'),
  true,
  'email invite is marked used'
);

-- Consumed email invite cannot be reused until reset (e.g. after user deletion)
select is(
  (select public.before_user_created_beta_guard('{"user":{"email":"invited@example.com"}}'::jsonb)->'error'->>'message'),
  'beta_not_invited',
  'consumed email invite cannot be reused'
);

update public.beta_invites set used_at = null where email = 'invited@example.com';
select is(
  (select public.before_user_created_beta_guard('{"user":{"email":"invited@example.com"}}'::jsonb)),
  '{}'::jsonb,
  'reset email invite can be used again'
);

-- Cap enforcement: when auth.users count reaches max_users, even invited user gets beta_full
insert into public.beta_invites (email) values ('late@example.com');
update public.beta_config set max_users = (select count(*)::integer from auth.users) where id = 1;
select is(
  (select public.before_user_created_beta_guard('{"user":{"email":"late@example.com"}}'::jsonb)->'error'->>'message'),
  'beta_full',
  'user above max_users cap is rejected with beta_full'
);

-- Security: authenticated and anon cannot read beta_invites or invoke the guard hook
set local role authenticated;
select throws_ok(
  $$select * from public.beta_invites$$,
  '42501',
  null,
  'authenticated cannot read beta_invites'
);
select throws_ok(
  $$select public.before_user_created_beta_guard('{}'::jsonb)$$,
  '42501',
  null,
  'authenticated cannot execute before_user_created_beta_guard'
);

select * from finish();
rollback;
