alter table public.feedback add constraint feedback_reason_enum check (reason is null or reason in ('taste','price','distance','service','other')) not valid;
create index feedback_user_restaurant_negative_idx on public.feedback(user_id, restaurant_id) where not positive;

-- RLS on feedback applies to each caller, so no user can see another user's blacklist.
create view public.feedback_blacklist with (security_invoker = true) as
  select user_id, restaurant_id from public.feedback where not positive group by user_id, restaurant_id having count(*) >= 2;
revoke all on public.feedback_blacklist from public, anon;
grant select on public.feedback_blacklist to authenticated, service_role;

-- The aggregate deliberately exposes counts only, never individual identities or reasons.
create view public.feedback_restaurant_stats with (security_barrier = true) as
  select restaurant_id, count(*) filter (where positive) as positive_count, count(*) filter (where not positive) as negative_count
  from public.feedback group by restaurant_id;
revoke all on public.feedback_restaurant_stats from public, anon;
grant select on public.feedback_restaurant_stats to authenticated, service_role;
