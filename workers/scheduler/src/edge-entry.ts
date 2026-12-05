import { createClient } from '@supabase/supabase-js';
import { createBatchDependencies } from './batch-repository';
import { processBatch } from './batch';
import { createEdgeHandler } from './edge-handler';

export interface EdgeEnv { SUPABASE_URL: string; SUPABASE_SERVICE_ROLE_KEY: string; VAPID_PUBLIC_KEY: string; VAPID_PRIVATE_KEY: string; VAPID_SUBJECT: string; ANGIDAY_CRON_SECRET: string }
export function configuredHandler(env: EdgeEnv, waitUntil: (task: Promise<unknown>) => void) {
  return createEdgeHandler({ secret: env.ANGIDAY_CRON_SECRET, waitUntil, async start() {
    if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY || !env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY || !env.VAPID_SUBJECT) throw new Error('Missing configuration');
    const client = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    const deps = createBatchDependencies(client, { subject: env.VAPID_SUBJECT, publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY });
    const counts = await processBatch(deps, new Date(), { limit: 40, concurrency: 10, timeoutMs: 5000 });
    console.info(JSON.stringify({ event: 'scheduler_batch', ...counts }));
  } });
}
