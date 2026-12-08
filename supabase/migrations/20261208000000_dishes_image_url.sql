-- K2: Add optional dish image_url restricted to owner-provided local assets (/dishes/...)
-- or free Supabase Storage public objects (<bucket>/<object>). Prevents arbitrary external web hotlinking,
-- dot/double-slash segments, and percent-encoded path traversal.

alter table public.dishes
  add column if not exists image_url text;

alter table public.dishes
  drop constraint if exists dishes_image_url_safe_source;

alter table public.dishes
  add constraint dishes_image_url_safe_source
  check (
    image_url is null
    or (
      image_url not like '%..%'
      and image_url !~* '%(2e|2f|5c)'
      and image_url !~ '/\.(/|$)'
      and image_url !~ '%(?![0-9A-Fa-f]{2})'
      and (
        image_url ~ '^/dishes/[A-Za-z0-9._-]+(/[A-Za-z0-9._-]+)*$'
        or image_url ~ '^https://[a-z0-9]([a-z0-9-]*[a-z0-9])?\.supabase\.co/storage/v1/object/public/[A-Za-z0-9._-]+/[A-Za-z0-9._%-]+(/[A-Za-z0-9._%-]+)*$'
      )
    )
  );
