import { describe, expect, it, vi } from 'vitest';
import { createFeedbackHandlers } from './feedback';

const origin = 'https://angiday.example';
const restaurantId = '11111111-1111-4111-8111-111111111111';
const request = (body: unknown) => new Request(`${origin}/api/feedback`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body) });
function setup(user: string | null = 'verified') {
  const save = vi.fn(async () => {}); return { save, handlers: createFeedbackHandlers({ origin, user: async () => user, save }) };
}
describe('feedback API', () => {
  it('requires a verified user and uses its identity', async () => {
    const unauth = setup(null); expect((await unauth.handlers.post(request({ restaurantId, positive: false, reason: 'taste' }))).status).toBe(401); expect(unauth.save).not.toHaveBeenCalled();
    const { handlers, save } = setup(); expect((await handlers.post(request({ restaurantId, positive: false, reason: 'taste', userId: 'forged' }))).status).toBe(201);
    expect(save).toHaveBeenCalledWith('verified', { restaurantId, positive: false, reason: 'taste' });
  });
  it('rejects invalid restaurant IDs, reason enums and origins', async () => {
    const { handlers, save } = setup();
    expect((await handlers.post(request({ restaurantId: 'bad', positive: true }))).status).toBe(400);
    expect((await handlers.post(request({ restaurantId, positive: false, reason: 'unknown' }))).status).toBe(400);
    expect((await handlers.post(new Request(`${origin}/api/feedback`, { method: 'POST', headers: { origin: 'https://evil.invalid', 'content-type': 'application/json' }, body: '{}' }))).status).toBe(403);
    expect(save).not.toHaveBeenCalled();
  });
});
