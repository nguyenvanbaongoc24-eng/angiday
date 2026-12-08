import type { SupabaseClient } from '@supabase/supabase-js';
import type { VapidKeys } from '@block65/webcrypto-web-push';
import { describe, expect, it, vi } from 'vitest';
import { createBatchDependencies } from './batch-repository';

const VAPID: VapidKeys = {
  subject: 'mailto:test@angiday.vn',
  publicKey: 'public',
  privateKey: 'private',
};

describe('createBatchDependencies push deep link url (K1)', () => {
  it('includes same-origin /s/<suggestionId> url in push payload data', async () => {
    const suggestionId = '550e8400-e29b-41d4-a716-446655440099';
    const job = {
      id: suggestionId,
      claimToken: 'claim-k1',
      userId: 'user-k1',
      meal: 'trua',
      localDate: '2026-12-07',
      notifyAt: '2026-12-07T04:30:00Z',
      anchor: { name: 'Công ty', lat: 10.776, lng: 106.701 },
      settings: { avoid: [], window: 7, minRating: 4.0, minReviews: 50 },
      selection: null,
      history: [],
      subscriptions: [
        {
          id: 'sub-1',
          endpoint: 'https://fcm.googleapis.com/fcm/send/k1',
          keys: { p256dh: 'p', auth: 'a' },
        },
      ],
    };
    const catalog = {
      dishes: [
        { id: 'phobo', name: 'Phở bò tái nạm', meals: ['trua'], temp: 'nong', is_veg: false, avoid_tags: [] },
      ],
      restaurants: [
        {
          id: '94000000-0000-0000-0000-000000000099',
          name: 'Phở Hòa',
          rating: 4.6,
          review_count: 500,
          lat: 10.776,
          lng: 106.701,
          verified_at: '2026-12-01T00:00:00Z',
          is_placeholder: false,
          is_hidden: false,
        },
      ],
      links: [{ dish_id: 'phobo', restaurant_id: '94000000-0000-0000-0000-000000000099' }],
    };

    const client = {
      rpc: vi.fn(async () => ({ data: { jobs: [job], catalog }, error: null })),
    } as unknown as SupabaseClient;
    const deps = createBatchDependencies(client, VAPID);
    const claimed = await deps.claim(new Date('2026-12-07T04:32:00Z'), 20);
    const payload = await deps.build(
      claimed[0]!,
      new Map([[suggestionId, { weather: 'mat', temperature: 28, fallback: false }]]),
    );

    expect(payload).not.toBeNull();
    expect(payload?.data).toEqual({
      suggestionId,
      url: `/s/${suggestionId}`,
    });
  });
});
