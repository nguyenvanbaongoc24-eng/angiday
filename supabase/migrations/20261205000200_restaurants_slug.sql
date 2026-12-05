-- T3: Add unique slug to public.restaurants for idempotent curated CSV SQL upserts.
-- Local seed.sql rows keep slug = null and remain unaffected.
alter table public.restaurants
  add column slug text unique
  check (slug is null or slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$');
