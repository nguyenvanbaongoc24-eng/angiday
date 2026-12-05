import type { PushPayload, PushSubscription } from './types';

export interface BatchJob { id: string; notifyAt: string; subscriptions: PushSubscription[]; [key: string]: unknown }
export interface BatchResult { id: string; status: 'sent' | 'failed' | 'unknown' | 'missed' | 'deferred'; attempts: number; lastError: string | null; selection?: { dishId: string; restaurantId: string; seed: number } }
export type BuiltPush = PushPayload & { selection?: { dishId: string; restaurantId: string; seed: number } };
export interface BatchDependencies {
  claim(now: Date, limit: number): Promise<BatchJob[]>;
  weather(jobs: BatchJob[]): Promise<Map<string, unknown>>;
  build(job: BatchJob, weather: Map<string, unknown>): Promise<BuiltPush | null>;
  send(subscription: PushSubscription, payload: PushPayload): Promise<number>;
  finish(results: BatchResult[]): Promise<void>;
  prune(ids: string[]): Promise<void>;
  now(): number;
}
export async function processBatch(deps: BatchDependencies, now: Date, options: { limit?: number; concurrency?: number; timeoutMs?: number } = {}) {
  const jobs = await deps.claim(now, options.limit ?? 20);
  if (!jobs.length) return { claimed: 0, processed: 0 };
  const weather = await deps.weather(jobs);
  const results: BatchResult[] = [], expired: string[] = [];
  let cursor = 0;
  async function work() {
    for (;;) {
      const job = jobs[cursor++]; if (!job) return;
      const age = deps.now() - Date.parse(job.notifyAt);
      if (!Number.isFinite(age) || age > 20 * 60_000) { results.push({ id: job.id, status: 'missed', attempts: 0, lastError: null }); continue; }
      if (age < 0) { results.push({ id: job.id, status: 'deferred', attempts: 0, lastError: null }); continue; }
      let payload: BuiltPush | null;
      try { payload = await deps.build(job, weather); } catch { payload = null; }
      if (!payload) { results.push({ id: job.id, status: 'failed', attempts: 0, lastError: 'build_failed' }); continue; }
      let delivered = false, unknown = false, missed = false, attempts = 0, failure: string | null = null;
      for (const subscription of job.subscriptions) {
        for (let attempt = 0; attempt < 4; attempt++) {
          if (deps.now() - Date.parse(job.notifyAt) > 20 * 60_000) { missed = true; failure = 'expired'; break; }
          let timer: ReturnType<typeof setTimeout> | undefined;
          try {
            attempts++;
            const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), options.timeoutMs ?? 5000); });
            const status = await Promise.race([deps.send(subscription, payload), timeout]);
            if (status >= 200 && status < 300) { delivered = true; break; }
            if (status === 404 || status === 410) { expired.push(subscription.id); failure = 'expired'; break; }
            if (status === 429 || status >= 500) { failure = 'provider_error'; continue; }
            failure = 'rejected'; break;
          } catch { unknown = true; failure = 'unknown'; break; }
          finally { if (timer !== undefined) clearTimeout(timer); }
        }
      }
      results.push({ id: job.id, status: unknown ? 'unknown' : delivered ? 'sent' : missed ? 'missed' : 'failed', attempts, lastError: failure, ...(payload.selection ? { selection: payload.selection } : {}) });
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, Math.min(10, options.concurrency ?? 10)) }, () => work()));
  if (results.length) await deps.finish(results);
  if (expired.length) {
    try { await deps.prune(expired); } catch { /* Best-effort prune after delivery status is recorded. */ }
  }
  return { claimed: jobs.length, processed: results.length };
}
