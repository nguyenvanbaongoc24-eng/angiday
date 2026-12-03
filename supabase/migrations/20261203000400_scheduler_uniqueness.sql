-- Keep legacy rows, but refuse migration if duplicate keys need an explicit cleanup decision.
update public.suggestions set local_date = (created_at at time zone 'Asia/Ho_Chi_Minh')::date where local_date is null;
alter table public.suggestions alter column local_date set default ((now() at time zone 'Asia/Ho_Chi_Minh')::date), alter column local_date set not null;
alter table public.suggestions add column notify_at timestamptz;
alter table public.suggestions add column delivery_claimed_at timestamptz;
alter table public.suggestions add column delivery_status text check (delivery_status in ('sent', 'failed', 'unknown'));
alter table public.suggestions add constraint suggestions_user_meal_local_date_unique unique (user_id, meal, local_date);
create index suggestions_due_idx on public.suggestions (notify_at) where sent_at is null;
alter table public.user_settings add column quiet_mode boolean not null default false;
