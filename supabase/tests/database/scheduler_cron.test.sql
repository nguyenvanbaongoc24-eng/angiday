begin;
select plan(8);
select has_function('public', 'trigger_angiday_scheduler', array[]::text[], 'private scheduler trigger exists');
select is(
  (select prosecdef from pg_proc where oid = 'public.trigger_angiday_scheduler()'::regprocedure),
  true,
  'trigger_angiday_scheduler remains security definer'
);
select ok(
  (select 'search_path=""' = any(coalesce(proconfig, array[]::text[])) from pg_proc where oid = 'public.trigger_angiday_scheduler()'::regprocedure),
  'trigger_angiday_scheduler keeps empty search_path'
);
select ok(
  pg_get_functiondef('public.trigger_angiday_scheduler()'::regprocedure) like '%timeout_milliseconds := 5000%',
  'trigger_angiday_scheduler uses 5000ms pg_net timeout'
);
select is(has_function_privilege('anon', 'public.trigger_angiday_scheduler()', 'EXECUTE'), false, 'anon cannot execute trigger');
select is(has_function_privilege('authenticated', 'public.trigger_angiday_scheduler()', 'EXECUTE'), false, 'authenticated cannot execute trigger');
select is(has_function_privilege('service_role', 'public.trigger_angiday_scheduler()', 'EXECUTE'), false, 'service_role cannot execute trigger');
set local role authenticated;
select throws_ok($$select public.trigger_angiday_scheduler()$$, '42501', null, 'authenticated cannot invoke privileged trigger');
select * from finish();
rollback;
