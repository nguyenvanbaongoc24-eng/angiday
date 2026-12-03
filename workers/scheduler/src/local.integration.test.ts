import { createECDH, generateKeyPairSync, randomBytes, randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { createBatchDependencies } from './batch-repository';
import { processBatch } from './batch';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL, secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
const enabled = process.env.ANGIDAY_LOCAL_SCHEDULER_TEST === '1' && !!url && !!secret && ['localhost', '127.0.0.1'].includes(new URL(url).hostname);
describe.skipIf(!enabled)('local scheduler integration', () => {
  it('selects a real fixture, atomically claims and sends only once', async () => {
    const client = createClient(url!, secret!, { auth: { persistSession: false } });
    const suffix = randomUUID().replaceAll('-', ''), dishId = `fixture${suffix}`;
    let userId = '', restaurantId = '';
    const check = <T>(value: { data: T; error: unknown }) => { if (value.error) throw new Error('Local fixture failed'); return value.data; };
    try {
      const created = await client.auth.admin.createUser({ email: `test-${suffix}@example.invalid`, password: `T-${suffix}z9`, email_confirm: true });
      if (created.error || !created.data.user) throw new Error('Local fixture failed');
      userId = created.data.user.id;
      check(await client.from('user_settings').insert({ user_id: userId, min_rating: 4.8, location_consent_granted: true }));
      const anchor = check(await client.from('anchors').insert({ user_id: userId, name: 'fixture', lat: 0, lng: 0 }).select('id').single());
      if (!anchor) throw new Error('Local fixture failed');
      check(await client.from('meal_anchors').insert({ user_id: userId, meal: 'trua', anchor_id: anchor.id }));
      check(await client.from('dishes').insert({ id: dishId, name: 'Món kiểm thử', meals: ['trua'], temp: 'tt', is_veg: false, avoid_tags: [], illustration: {} }));
      const restaurant = check(await client.from('restaurants').insert({ name: 'fixture', area: 'fixture', rating: 4.9, review_count: 100, lat: 0.001, lng: 0.001, is_placeholder: false, verified_at: new Date().toISOString() }).select('id').single()); if (!restaurant) throw new Error('Local fixture failed'); restaurantId = restaurant.id;
      check(await client.from('dish_restaurants').insert({ dish_id: dishId, restaurant_id: restaurantId }));
      const browser = createECDH('prime256v1'); browser.generateKeys();
      check(await client.from('push_subscriptions').insert({ user_id: userId, endpoint: `https://fcm.googleapis.com/fcm/send/${suffix}`, p256dh: browser.getPublicKey().toString('base64url'), auth: randomBytes(16).toString('base64url') }));
      const pair = generateKeyPairSync('ec', { namedCurve: 'prime256v1' }), jwk = pair.privateKey.export({ format: 'jwk' });
      const publicKey = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x!, 'base64url'), Buffer.from(jwk.y!, 'base64url')]).toString('base64url');
      const now = new Date('2026-12-03T04:32:00Z');
      const fetcher = vi.fn(async (input: RequestInfo | URL) => new URL(String(input)).hostname === 'api.open-meteo.com' ? new Response(JSON.stringify({ current: { weather_code: 0, temperature_2m: 28 } })) : new Response(null, { status: 201 }));
      const vapid = { subject: 'mailto:test@example.invalid', publicKey, privateKey: jwk.d! };
      const one = createBatchDependencies(client, vapid, { fetcher, now: () => now.getTime() });
      const two = createBatchDependencies(client, vapid, { fetcher, now: () => now.getTime() });
      await Promise.all([processBatch(one, now), processBatch(two, now)]); await processBatch(one, now);
      const rows = check(await client.from('suggestions').select('id,claimed_at,delivery_status,sent_at').eq('user_id', userId).eq('meal', 'trua'));
      if (!rows) throw new Error('Local fixture failed');
      expect(rows).toHaveLength(1); expect(rows[0].delivery_status).toBe('sent'); expect(rows[0].claimed_at).toBeTruthy(); expect(rows[0].sent_at).toBeTruthy();
      expect(fetcher.mock.calls.filter(([input]) => new URL(String(input)).hostname === 'fcm.googleapis.com')).toHaveLength(1);
    } finally {
      if (userId) await client.auth.admin.deleteUser(userId);
      if (dishId) await client.from('dishes').delete().eq('id', dishId);
      if (restaurantId) await client.from('restaurants').delete().eq('id', restaurantId);
    }
  }, 30000);
});
