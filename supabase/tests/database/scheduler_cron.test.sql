begin;
select plan(2);
select has_function('public', 'trigger_angiday_scheduler', array[]::text[], 'private scheduler trigger exists');
set local role authenticated;
select throws_ok($$select public.trigger_angiday_scheduler()$$, '42501', null, 'authenticated cannot invoke privileged trigger');
select * from finish();
rollback;
