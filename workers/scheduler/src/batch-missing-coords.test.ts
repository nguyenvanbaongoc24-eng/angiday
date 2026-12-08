import type { SupabaseClient } from '@supabase/supabase-js';
import type { VapidKeys } from '@block65/webcrypto-web-push';
import { describe, expect, it, vi } from 'vitest';
import { createBatchDependencies } from './batch-repository';

const VAPID: VapidKeys = {
  subject: 'mailto:test@angiday.vn',
  publicKey: 'public',
  privateKey: 'private',
};

function runBuildWithRestaurant(restaurant: {
  id: string;
  name: string;
  rating: number;
  review_count: number;
  lat: number | null;
  lng: number | null;
  verified_at: string | null;
  is_placeholder: boolean;
}) {
  const jobId = '550e8400-e29b-41d4-a716-446655440077';
  const job = {
    id: jobId,
    claimToken: 'claim-k3',
    userId: 'user-k3',
    meal: 'trua',
    localDate: '2026-12-07',
    notifyAt: '2026-12-07T04:30:00Z',
    anchor: { name: 'Công ty', lat: 10.776, lng: 106.701 },
    settings: { avoid: [], window: 7, minRating: 4.0, minReviews: 50 },
    selection: null,
    history: [],
    subscriptions: [
      { id: 'sub-1', endpoint: 'https://fcm.googleapis.com/fcm/send/k3', keys: { p256dh: 'p', auth: 'a' } },
    ],
  };
  const catalog = {
    dishes: [
      { id: 'phobo', name: 'Phở bò tái nạm', meals: ['trua'], temp: 'nong', is_veg: false, avoid_tags: [] },
    ],
    restaurants: [{ ...restaurant, is_hidden: false }],
    links: [{ dish_id: 'phobo', restaurant_id: restaurant.id }],
  };
  const client = {
    rpc: vi.fn(async () => ({ data: { jobs: [job], catalog }, error: null })),
  } as unknown as SupabaseClient;
  const deps = createBatchDependencies(client, VAPID);
  return deps.claim(new Date('2026-12-07T04:32:00Z'), 20).then((claimed) =>
    deps.build(claimed[0]!, new Map([[jobId, { weather: 'mat', temperature: 28, fallback: false }]])),
  );
}

describe('K3 push body distance / missing-coords wording', () => {
  it('shows "Quán mẫu, chưa có bản đồ" instead of "chưa rõ khoảng cách" for placeholder restaurants', async () => {
    const payload = await runBuildWithRestaurant({
      id: '94000000-0000-0000-0000-000000000011',
      name: 'Phở Lệ',
      rating: 4.6,
      review_count: 500,
      lat: null,
      lng: null,
      verified_at: null,
      is_placeholder: true,
    });
    expect(payload?.body).toContain('Quán mẫu, chưa có bản đồ');
    expect(payload?.body).not.toContain('chưa rõ khoảng cách');
  });

  it('shows "Quán chưa có tọa độ bản đồ" for verified real restaurants lacking lat/lng', async () => {
    const payload = await runBuildWithRestaurant({
      id: '94000000-0000-0000-0000-000000000012',
      name: 'Phở Thật',
      rating: 4.6,
      review_count: 500,
      lat: null,
      lng: null,
      verified_at: '2026-12-01T00:00:00Z',
      is_placeholder: false,
    });
    expect(payload?.body).toContain('Quán chưa có tọa độ bản đồ');
    expect(payload?.body).not.toContain('chưa rõ khoảng cách');
  });

  it('formats real distance in m / km when verified restaurant has coordinates', async () => {
    const near = await runBuildWithRestaurant({
      id: '94000000-0000-0000-0000-000000000013',
      name: 'Phở Gần',
      rating: 4.6,
      review_count: 500,
      lat: 10.779,
      lng: 106.701,
      verified_at: '2026-12-01T00:00:00Z',
      is_placeholder: false,
    });
    expect(near?.body).toMatch(/\d+ m/);

    const far = await runBuildWithRestaurant({
      id: '94000000-0000-0000-0000-000000000014',
      name: 'Phở Xa',
      rating: 4.6,
      review_count: 500,
      lat: 10.79,
      lng: 106.701,
      verified_at: '2026-12-01T00:00:00Z',
      is_placeholder: false,
    });
    expect(far?.body).toMatch(/\d+,\d km/);
  });
});
