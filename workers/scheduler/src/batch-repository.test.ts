import type { SupabaseClient } from '@supabase/supabase-js';
import type { VapidKeys } from '@block65/webcrypto-web-push';
import { describe, expect, it, vi } from 'vitest';
import { createBatchDependencies } from './batch-repository';

const VAPID: VapidKeys = {
  subject: 'mailto:test@angiday.vn',
  publicKey: 'public',
  privateKey: 'private',
};

const R1 = '94000000-0000-0000-0000-000000000001';
const R2 = '94000000-0000-0000-0000-000000000002';

const CATALOG = {
  dishes: [
    { id: 'phobo', name: 'Phở bò tái nạm', meals: ['trua'], temp: 'nong', is_veg: false, avoid_tags: [] },
    { id: 'comtam', name: 'Cơm tấm sườn bì chả', meals: ['trua'], temp: 'tt', is_veg: false, avoid_tags: [] },
  ],
  restaurants: [
    { id: R1, name: 'Phở Quán A', rating: 4.9, review_count: 800, lat: 10.776, lng: 106.701, verified_at: '2026-12-01T00:00:00Z', is_placeholder: false, is_hidden: false },
    { id: R2, name: 'Cơm Tấm Quán B', rating: 4.5, review_count: 300, lat: 10.777, lng: 106.702, verified_at: '2026-12-01T00:00:00Z', is_placeholder: false, is_hidden: false },
  ],
  links: [
    { dish_id: 'phobo', restaurant_id: R1 },
    { dish_id: 'comtam', restaurant_id: R2 },
  ],
};

function makeClaimedJob(overrides: Record<string, unknown> = {}) {
  return {
    id: 'job-1',
    claimToken: 'claim-1',
    userId: 'user-a',
    meal: 'trua',
    localDate: '2026-12-07',
    notifyAt: '2026-12-07T04:30:00Z',
    anchor: { name: 'Công ty', lat: 10.776, lng: 106.701 },
    settings: { avoid: [], window: 7, minRating: 4.0, minReviews: 50 },
    selection: null,
    history: [],
    blacklistRestaurantIds: [],
    subscriptions: [{ id: 'sub-1', endpoint: 'https://fcm.googleapis.com/fcm/send/1', keys: { p256dh: 'p', auth: 'a' } }],
    ...overrides,
  };
}

describe('createBatchDependencies blacklistRestaurantIds (I7)', () => {
  it('excludes user-blacklisted restaurants (including stale prior selection) while leaving other users unaffected', async () => {
    const jobA = makeClaimedJob({
      id: 'job-a',
      userId: 'user-a',
      // Even if a prior selection existed for R1, blacklisting R1 must force picking R2
      selection: { dishId: 'phobo', restaurantId: R1, seed: 123 },
      blacklistRestaurantIds: [R1],
    });
    const jobB = makeClaimedJob({
      id: 'job-b',
      userId: 'user-b',
      selection: { dishId: 'phobo', restaurantId: R1, seed: 123 },
      blacklistRestaurantIds: [],
    });
    const jobC = makeClaimedJob({
      id: 'job-c',
      userId: 'user-c',
      blacklistRestaurantIds: [R1, R2],
    });

    const rpc = vi.fn(async () => ({
      data: { jobs: [jobA, jobB, jobC], catalog: CATALOG },
      error: null,
    }));
    const client = { rpc } as unknown as SupabaseClient;
    const deps = createBatchDependencies(client, VAPID);

    const claimed = await deps.claim(new Date('2026-12-07T04:32:00Z'), 20);
    expect(claimed).toHaveLength(3);

    const weather = new Map([
      ['job-a', { weather: 'mua', temperature: 24, fallback: false }],
      ['job-b', { weather: 'mua', temperature: 24, fallback: false }],
      ['job-c', { weather: 'mua', temperature: 24, fallback: false }],
    ]);

    const payloadA = await deps.build(claimed[0]!, weather);
    expect(payloadA).not.toBeNull();
    expect(payloadA?.selection?.restaurantId).toBe(R2);
    expect(payloadA?.selection?.dishId).toBe('comtam');
    expect(payloadA?.body).toContain('Cơm Tấm Quán B');

    const payloadB = await deps.build(claimed[1]!, weather);
    expect(payloadB).not.toBeNull();
    expect(payloadB?.selection?.restaurantId).toBe(R1);
    expect(payloadB?.selection?.dishId).toBe('phobo');

    const payloadC = await deps.build(claimed[2]!, weather);
    expect(payloadC).toBeNull();
  });
});
