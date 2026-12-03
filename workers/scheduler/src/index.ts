import { createClient } from '@supabase/supabase-js';
import { createSchedulerRepository } from './repository';
import { runScheduler } from './runner';

interface Env { SUPABASE_URL: string; SUPABASE_SERVICE_ROLE_KEY: string; VAPID_PUBLIC_KEY: string; VAPID_PRIVATE_KEY: string; VAPID_SUBJECT: string }
interface Controller { scheduledTime: number }
interface Context { waitUntil(promise: Promise<unknown>): void }
export default {
  scheduled(controller: Controller, env: Env, context: Context) {
    context.waitUntil((async () => {
      try {
        if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY || !env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY || !env.VAPID_SUBJECT) throw new Error('Missing configuration');
        const client = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
        const repo = createSchedulerRepository(client, { subject: env.VAPID_SUBJECT, publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY });
        const counts = await runScheduler(repo, new Date(controller.scheduledTime));
        console.info(JSON.stringify({ event: 'scheduler_run', ...counts }));
      } catch { console.error(JSON.stringify({ event: 'scheduler_unavailable' })); }
    })());
  },
};
