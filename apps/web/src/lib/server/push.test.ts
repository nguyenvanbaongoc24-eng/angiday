import { describe, expect, it, vi } from 'vitest';
import { createPushHandlers, sendAndPrune } from './push';

const origin = 'https://angiday.example';
const subscription = { endpoint: 'https://fcm.googleapis.com/fcm/send/example', keys: { p256dh: 'A'.repeat(87), auth: 'B'.repeat(22) } };
function request(method: string, body: unknown) { return new Request(`${origin}/api/push/subscribe`, { method, headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body) }); }
function setup(user: string | null = 'user-a') {
  const save = vi.fn(async () => {}), remove = vi.fn(async () => {});
  return { save, remove, handlers: createPushHandlers({ origin, user: async () => user, save, remove }) };
}
describe('push subscriptions', () => {
  it('requires a verified session for both methods', async () => {
    const { handlers, save, remove } = setup(null);
    expect((await handlers.post(request('POST', subscription))).status).toBe(401);
    expect((await handlers.delete(request('DELETE', { endpoint: subscription.endpoint }))).status).toBe(401);
    expect(save).not.toHaveBeenCalled(); expect(remove).not.toHaveBeenCalled();
  });
  it('uses the session identity, not a submitted user id', async () => {
    const { handlers, save, remove } = setup();
    expect((await handlers.post(request('POST', { ...subscription, user_id: 'user-b' }))).status).toBe(200);
    expect(save).toHaveBeenCalledWith('user-a', subscription);
    expect((await handlers.delete(request('DELETE', { endpoint: subscription.endpoint, user_id: 'user-b' }))).status).toBe(200);
    expect(remove).toHaveBeenCalledWith('user-a', subscription.endpoint);
  });
  it('rejects untrusted origins and unsafe endpoints', async () => {
    const { handlers } = setup();
    expect((await handlers.post(new Request(`${origin}/api/push/subscribe`, { method: 'POST', headers: { origin: 'https://evil.example', 'content-type': 'application/json' }, body: JSON.stringify(subscription) }))).status).toBe(403);
    expect((await handlers.post(request('POST', { ...subscription, endpoint: 'https://localhost/internal' }))).status).toBe(400);
    expect((await handlers.post(request('POST', { ...subscription, endpoint: 'https://fcm.googleapis.com.evil.example/push' }))).status).toBe(400);
  });
});
describe('push delivery cleanup', () => {
  it.each([404, 410])('prunes only the expired subscription on %i', async statusCode => {
    const remove = vi.fn(async () => {});
    expect(await sendAndPrune(subscription, async () => { throw { statusCode }; }, remove)).toBe('expired');
    expect(remove).toHaveBeenCalledWith(subscription.endpoint);
  });
  it('does not prune transient failures', async () => {
    const remove = vi.fn(async () => {});
    await expect(sendAndPrune(subscription, async () => { throw { statusCode: 503 }; }, remove)).rejects.toBeDefined();
    expect(remove).not.toHaveBeenCalled();
  });
});
