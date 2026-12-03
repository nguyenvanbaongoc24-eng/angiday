begin;
select plan(7);
insert into auth.users (id, aud, role) values ('70000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated'), ('70000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated');
insert into auth.sessions (id, user_id, created_at) values
 ('71000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000001', now() - interval '5 minutes'),
 ('71000000-0000-0000-0000-000000000002', '70000000-0000-0000-0000-000000000001', now() - interval '16 minutes'),
 ('71000000-0000-0000-0000-000000000003', '70000000-0000-0000-0000-000000000002', now());
set local role anon;
select is((select count(*)::integer from generate_series(1, 61) where public.take_magic_link_slot()), 60, 'rolling global limit allows 60 requests');
select ok(not public.take_magic_link_slot(), 'rate limit applies across calls');
select throws_ok($$select * from public.magic_link_attempts$$, '42501', null, 'anon cannot read limiter table');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"70000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"71000000-0000-0000-0000-000000000001"}', true);
select ok(public.current_session_recent(), 'recent current session accepted');
select set_config('request.jwt.claims', '{"sub":"70000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"71000000-0000-0000-0000-000000000002"}', true);
select ok(not public.current_session_recent(), 'old session rejected');
select set_config('request.jwt.claims', '{"sub":"70000000-0000-0000-0000-000000000001","role":"authenticated","session_id":"71000000-0000-0000-0000-000000000003"}', true);
select ok(not public.current_session_recent(), 'another user session rejected');
select set_config('request.jwt.claims', '{"sub":"70000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select ok(not public.current_session_recent(), 'missing session rejected');
select * from finish();
rollback;
