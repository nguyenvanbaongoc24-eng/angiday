-- Beta metrics on suggestions: record only timestamps (opened_at, directions_clicked_at).
-- No extra personal data, no external analytics SDKs.

alter table public.suggestions
  add column if not exists opened_at timestamptz,
  add column if not exists directions_clicked_at timestamptz;

create or replace function public.record_suggestion_metric(
  p_suggestion_id uuid,
  p_event text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_updated integer;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_event = 'opened' then
    update public.suggestions
    set opened_at = coalesce(opened_at, now())
    where id = p_suggestion_id
      and user_id = v_uid;
  elsif p_event = 'directions_clicked' then
    update public.suggestions
    set directions_clicked_at = coalesce(directions_clicked_at, now())
    where id = p_suggestion_id
      and user_id = v_uid;
  else
    raise exception 'Invalid suggestion metric event: %', p_event using errcode = '22023';
  end if;

  get diagnostics v_updated = row_count;
  return v_updated > 0;
end;
$$;

revoke all on function public.record_suggestion_metric(uuid, text) from public, anon, authenticated;
grant execute on function public.record_suggestion_metric(uuid, text) to authenticated;
