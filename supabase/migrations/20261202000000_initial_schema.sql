create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  avoid_tags text[] not null default '{}', repeat_window integer not null default 7 check (repeat_window in (7, 30)),
  min_rating numeric(2,1) not null default 4.0 check (min_rating between 3.5 and 4.8),
  meal_times jsonb not null default '{"sang":"07:30","trua":"12:00","toi":"19:00"}',
  lead_minutes integer not null default 30 check (lead_minutes in (15, 30, 45)),
  theme text not null default 'aurora' check (theme in ('aurora', 'violet', 'glass', 'sunset', 'mono'))
);
create table public.anchors (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  name text not null, lat numeric(5,3) not null check (lat between -90 and 90),
  lng numeric(6,3) not null check (lng between -180 and 180), unique(user_id, name)
);
create table public.dishes (
  id text primary key, name text not null,
  meals text[] not null check (cardinality(meals) > 0 and meals <@ array['sang', 'trua', 'toi']::text[] and array_position(meals, null) is null),
  temp text not null check (temp in ('nong', 'tt', 'mat')),
  is_veg boolean not null, avoid_tags text[] not null default '{}', illustration jsonb not null
);
create table public.restaurants (
  id uuid primary key default gen_random_uuid(), name text not null, area text not null,
  rating numeric(2,1) not null check (rating between 0 and 5), review_count integer not null check (review_count >= 0),
  lat numeric(9,6) check (lat between -90 and 90), lng numeric(9,6) check (lng between -180 and 180),
  verified_at timestamptz, is_placeholder boolean not null default true, check ((lat is null) = (lng is null))
);
create table public.dish_restaurants (
  dish_id text not null references public.dishes(id) on delete cascade,
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  primary key (dish_id, restaurant_id)
);
create table public.eat_history (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  dish_id text not null references public.dishes(id), eaten_at timestamptz not null
);
create index eat_history_user_eaten_at_idx on public.eat_history (user_id, eaten_at);
create table public.suggestions (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  dish_id text not null references public.dishes(id), restaurant_id uuid references public.restaurants(id),
  meal text not null check (meal in ('sang', 'trua', 'toi')), created_at timestamptz not null default now(), sent_at timestamptz
);
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique, p256dh text not null, auth text not null
);
create table public.feedback (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  restaurant_id uuid not null references public.restaurants(id), positive boolean not null, reason text,
  created_at timestamptz not null default now()
);
alter table public.dishes enable row level security;
alter table public.restaurants enable row level security;
alter table public.dish_restaurants enable row level security;
create policy dishes_read on public.dishes for select to authenticated using (true);
create policy restaurants_read on public.restaurants for select to authenticated using (true);
create policy dish_restaurants_read on public.dish_restaurants for select to authenticated using (true);
alter table public.suggestions enable row level security;
create policy suggestions_read_own on public.suggestions for select to authenticated using ((select auth.uid()) = user_id);
do $$
declare t text;
begin
  foreach t in array array['profiles','user_settings','anchors','eat_history','push_subscriptions','feedback'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy own_rows on public.%I for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
  end loop;
end $$;
