import { dueMeals, type DueMeal } from './schedule';

export interface ScheduledUser { id: string; mealTimes: Record<'sang' | 'trua' | 'toi', string>; leadMinutes: number; quietMode: boolean }
export interface PushSubscription { id: string; endpoint: string; keys: { p256dh: string; auth: string } }
export interface PushPayload { title: string; body: string; icon: string; data: { suggestionId: string } }
export type DeliveryStatus = 'sent' | 'failed' | 'unknown';
export interface SchedulerRepository {
  keepAlive(): Promise<void>;
  users(): Promise<ScheduledUser[]>;
  prepare(userId: string, due: DueMeal, now: Date): Promise<{ id: string; payload: PushPayload } | null>;
  claim(id: string, now: Date): Promise<boolean>;
  subscriptions(userId: string): Promise<PushSubscription[]>;
  send(subscription: PushSubscription, payload: PushPayload): Promise<number>;
  prune(id: string): Promise<void>;
  finish(id: string, status: DeliveryStatus): Promise<void>;
}
export async function runScheduler(repo: SchedulerRepository, now: Date) {
  await repo.keepAlive();
  const users = await repo.users();
  let due = 0, attempted = 0, errors = 0;
  for (const user of users) for (const meal of dueMeals(user, now)) {
    due++;
    try {
      const item = await repo.prepare(user.id, meal, now);
      if (!item || !(await repo.claim(item.id, now))) continue;
      attempted++;
      let delivered = false, unknown = false;
      try {
        const subscriptions = await repo.subscriptions(user.id);
        for (const subscription of subscriptions) {
          try {
            const status = await repo.send(subscription, item.payload);
            if (status >= 200 && status < 300) delivered = true;
            else if (status === 404 || status === 410) await repo.prune(subscription.id);
          } catch { unknown = true; }
        }
      } catch { unknown = true; }
      await repo.finish(item.id, unknown ? 'unknown' : delivered ? 'sent' : 'failed');
    } catch { errors++; }
  }
  return { due, attempted, errors };
}
