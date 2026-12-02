# Local database

The seed SQL is generated from `data/dishes.seed.json`. Run `node supabase/generate-seed.mjs` after changing that file and commit the resulting `supabase/seed.sql`. Restaurant locations are unknown and remain null; seed restaurants are marked as placeholders.

Use Docker and the Supabase CLI to run `supabase start`, `supabase db reset`, and `supabase test db`. These commands target the local stack; never pass `--remote` for this test. Local CLI versions may pick up service versions from a linked project's ignored `.temp` directory. For an isolated reproduction, copy `migrations`, `tests`, and `seed.sql` to a separate unlinked Supabase project and run the same commands there. The C0.2 verification used CLI 2.33.9 in such an isolated project.

For database-only checks with CLI 2.33.9, start the isolated stack using `supabase start -x gotrue,realtime,storage-api,imgproxy,kong,mailpit,postgrest,postgres-meta,studio,edge-runtime,logflare,vector,supavisor`, then run `supabase db reset` and `supabase test db`. The full stack produced an HTTP 502 during container restart on the verification machine.

For C2.4: add `notify_at` and enforce uniqueness for `(user_id, meal, local date)` in `suggestions` as part of the scheduler design.
