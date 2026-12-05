import type { PushPayload, PushSubscription } from './types';
import type { SendPushResponse } from './push';

export interface BatchJob { id: string; notifyAt: string; subscriptions: PushSubscription[]; [key: string]: unknown }
export interface BatchResult { id: string; status: 'sent' | 'failed' | 'unknown' | 'missed' | 'deferred'; attempts: number; lastError: string | null; selection?: { dishId: string; restaurantId: string; seed: number } }
export type BuiltPush = PushPayload & { selection?: { dishId: string; restaurantId: string; seed: number } };
export interface BatchDependencies {
  claim(now: Date, limit: number): Promise<BatchJob[]>;
  weather(jobs: BatchJob[]): Promise<Map<string, unknown>>;
  build(job: BatchJob, weather: Map<string, unknown>): Promise<BuiltPush | null>;
  send(subscription: PushSubscription, payload: PushPayload): Promise<number | SendPushResponse>;
  finish(results: BatchResult[]): Promise<void>;
  prune(ids: string[]): Promise<void>;
  now(): number;
  sleep?(ms: number): Promise<void>;
}

const LATE_WINDOW_MS = 20 * 60_000;
const defaultSleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

export async function processBatch(
  deps: BatchDependencies,
  now: Date,
  options: { limit?: number; concurrency?: number; timeoutMs?: number; baseBackoffMs?: number; maxBackoffMs?: number } = {},
) {
  const jobs = await deps.claim(now, options.limit ?? 20);
  if (!jobs.length) return { claimed: 0, processed: 0 };
  const weather = await deps.weather(jobs);
  const results: BatchResult[] = [], expired: string[] = [];
  const sleep = deps.sleep ?? defaultSleep;
  const baseBackoffMs = options.baseBackoffMs ?? 500;
  const maxBackoffMs = options.maxBackoffMs ?? 15_000;
  let cursor = 0;

  async function work() {
    for (;;) {
      const job = jobs[cursor++]; if (!job) return;
      const notifyMs = Date.parse(job.notifyAt);
      const age = deps.now() - notifyMs;
      if (!Number.isFinite(age) || age > LATE_WINDOW_MS) { results.push({ id: job.id, status: 'missed', attempts: 0, lastError: null }); continue; }
      if (age < 0) { results.push({ id: job.id, status: 'deferred', attempts: 0, lastError: null }); continue; }
      let payload: BuiltPush | null;
      try { payload = await deps.build(job, weather); } catch { payload = null; }
      if (!payload) { results.push({ id: job.id, status: 'failed', attempts: 0, lastError: 'build_failed' }); continue; }
      let delivered = false, unknown = false, missed = false, attempts = 0, failure: string | null = null;
      for (const subscription of job.subscriptions) {
        for (let attempt = 0; attempt < 4; attempt++) {
          if (deps.now() - notifyMs > LATE_WINDOW_MS) { missed = true; failure = 'expired'; break; }
          let timer: ReturnType<typeof setTimeout> | undefined;
          try {
            attempts++;
            const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), options.timeoutMs ?? 5000); });
            const raw = await Promise.race([deps.send(subscription, payload), timeout]);
            const status = typeof raw === 'number' ? raw : raw.status;
            const retryAfterMs = typeof raw === 'number' ? undefined : raw.retryAfterMs;
            if (status >= 200 && status < 300) { delivered = true; break; }
            if (status === 404 || status === 410) { expired.push(subscription.id); failure = 'expired'; break; }
            if (status === 429 || status >= 500) {
              failure = 'provider_error';
              if (attempt < 3) {
                const progressiveMs = baseBackoffMs * (2 ** attempt);
                const desiredMs = Math.min(maxBackoffMs, Math.max(progressiveMs, retryAfterMs ?? 0));
                const remainingMs = (notifyMs + LATE_WINDOW_MS) - deps.now();
                if (desiredMs >= remainingMs) { missed = true; failure = 'expired'; break; }
                if (desiredMs > 0) await sleep(desiredMs);
              }
              continue;
            }
            failure = 'rejected'; break;
          } catch { unknown = true; failure = 'unknown'; break; }
          finally { if (timer !== undefined) clearTimeout(timer); }
        }
      }
      // Multi-device rule: if at least one device succeeded, final status is 'sent'.
      const finalStatus = delivered ? 'sent' : unknown ? 'unknown' : missed ? 'missed' : 'failed';
      results.push({
        id: job.id,
        status: finalStatus,
        attempts,
        lastError: delivered ? null : failure,
        ...(payload.selection ? { selection: payload.selection } : {}),
      });
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, Math.min(10, options.concurrency ?? 10)) }, () => work()));
  if (results.length) await deps.finish(results);
  if (expired.length) {
    try { await deps.prune(expired); } catch { /* Best-effort prune after delivery status is recorded. */ }
  }
  return { claimed: jobs.length, processed: results.length };
}
