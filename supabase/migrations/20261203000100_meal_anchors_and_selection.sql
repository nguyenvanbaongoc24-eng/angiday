-- Follows the C2.1 profile migration after rebasing onto main.
alter table public.anchors add constraint anchors_user_id_id_unique unique (user_id, id);
alter table public.user_settings add column min_reviews integer not null default 50 check (min_reviews >= 0);

create table public.meal_anchors (
  user_id uuid not null references auth.users(id) on delete cascade,
  meal text not null check (meal in ('sang', 'trua', 'toi')),
  anchor_id uuid not null,
  primary key (user_id, meal),
  foreign key (user_id, anchor_id) references public.anchors(user_id, id) on delete cascade
);
alter table public.meal_anchors enable row level security;
create policy meal_anchors_own on public.meal_anchors for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Nullable for suggestions created before this migration; new API selections supply both.
alter table public.suggestions add column local_date date;
alter table public.suggestions add column seed bigint check (seed between 0 and 4294967295);
create index suggestions_user_meal_date_created_idx on public.suggestions (user_id, meal, local_date, created_at desc);
