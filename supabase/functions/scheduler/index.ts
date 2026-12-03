/* global Deno, EdgeRuntime */
import { configuredHandler } from '../_shared/scheduler.generated.mjs';

const get = (key: string) => Deno.env.get(key) ?? '';
const handler = configuredHandler({
  SUPABASE_URL: get('SUPABASE_URL'), SUPABASE_SERVICE_ROLE_KEY: get('SUPABASE_SERVICE_ROLE_KEY'),
  VAPID_PUBLIC_KEY: get('VAPID_PUBLIC_KEY'), VAPID_PRIVATE_KEY: get('VAPID_PRIVATE_KEY'),
  VAPID_SUBJECT: get('VAPID_SUBJECT'), ANGIDAY_CRON_SECRET: get('ANGIDAY_CRON_SECRET'),
}, task => EdgeRuntime.waitUntil(task));
Deno.serve(handler);
