-- C3.1: Optimize per-user negative feedback lookup for 2x thumbs-down restaurant blocklist
-- and bound optional reason length.
create index if not exists feedback_user_restaurant_negative_idx
  on public.feedback (user_id, restaurant_id)
  where positive = false;

alter table public.feedback
  add constraint feedback_reason_length
  check (reason is null or char_length(reason) <= 300);
