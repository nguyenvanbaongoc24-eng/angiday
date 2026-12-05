-- Allow hiding placeholder (or retired) restaurants that are still referenced by
-- suggestions or feedback so they can be excluded from the recommendation engine
-- without breaking foreign-key history.

alter table public.restaurants
  add column if not exists is_hidden boolean not null default false;
