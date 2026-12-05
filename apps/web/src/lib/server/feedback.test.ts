import { describe, expect, it } from 'vitest';
import {
  computeBlockedRestaurantIds,
  createFeedbackHandlers,
  InvalidRestaurantError,
} from './feedback';

const ORIGIN = 'https://app.angiday.test';
const REST_A = '61000000-0000-4000-8000-000000000001';
const REST_B = '61000000-0000-4000-8000-000000000002';

describe('C3.1 feedback handlers and 2x thumbs-down blocklist', () => {
  it('computes blocked restaurant IDs only when negative count >= 2', () => {
    expect(computeBlockedRestaurantIds([REST_A])).toEqual([]);
    expect(computeBlockedRestaurantIds([REST_A, REST_B, REST_A])).toEqual([
      REST_A,
    ]);
  });

  it('rejects unauthenticated requests with 401, mismatched origin with 403, and non-JSON with 415', async () => {
    const unauth = createFeedbackHandlers({
      origin: ORIGIN,
      user: async () => null,
      loadNegativeRestaurantIds: async () => [],
      insertFeedback: async () => {},
    });
    expect((await unauth.get()).status).toBe(401);
    expect(
      (
        await unauth.post(
          new Request(`${ORIGIN}/api/feedback`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ restaurantId: REST_A, positive: true }),
          }),
        )
      ).status,
    ).toBe(401);

    const authed = createFeedbackHandlers({
      origin: ORIGIN,
      user: async () => 'user-1',
      loadNegativeRestaurantIds: async () => [],
      insertFeedback: async () => {},
    });
    expect(
      (
        await authed.post(
          new Request(`${ORIGIN}/api/feedback`, {
            method: 'POST',
            headers: {
              origin: 'https://evil.example',
              'Content-Type': 'application/json',
            },
            body: '{}',
          }),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await authed.post(
          new Request(`${ORIGIN}/api/feedback`, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain' },
            body: '{}',
          }),
        )
      ).status,
    ).toBe(415);
  });

  it('blocks a restaurant for the current user after 2nd thumbs-down and returns 201', async () => {
    const negatives: string[] = [];
    const handlers = createFeedbackHandlers({
      origin: ORIGIN,
      user: async () => 'user-1',
      loadNegativeRestaurantIds: async () => negatives,
      insertFeedback: async (_uid, input) => {
        if (!input.positive) negatives.push(input.restaurantId);
      },
    });

    const first = await handlers.post(
      new Request(`${ORIGIN}/api/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantId: REST_A,
          positive: false,
          reason: 'Đợi hơi lâu',
        }),
      }),
    );
    expect(first.status).toBe(201);
    expect(await first.json()).toEqual({
      ok: true,
      blocked: false,
      negativeCount: 1,
    });

    const second = await handlers.post(
      new Request(`${ORIGIN}/api/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ restaurantId: REST_A, positive: false }),
      }),
    );
    expect(second.status).toBe(201);
    expect(await second.json()).toEqual({
      ok: true,
      blocked: true,
      negativeCount: 2,
    });

    const list = await handlers.get();
    expect(list.status).toBe(200);
    expect(list.headers.get('cache-control')).toBe('no-store');
    expect(await list.json()).toEqual({ blockedRestaurantIds: [REST_A] });
  });

  it('returns 400 on unknown restaurant FK or invalid payload', async () => {
    const handlers = createFeedbackHandlers({
      origin: ORIGIN,
      user: async () => 'user-1',
      loadNegativeRestaurantIds: async () => [],
      insertFeedback: async () => {
        throw new InvalidRestaurantError();
      },
    });

    expect(
      (
        await handlers.post(
          new Request(`${ORIGIN}/api/feedback`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ restaurantId: 'not-a-uuid', positive: true }),
          }),
        )
      ).status,
    ).toBe(400);

    expect(
      (
        await handlers.post(
          new Request(`${ORIGIN}/api/feedback`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ restaurantId: REST_A, positive: false }),
          }),
        )
      ).status,
    ).toBe(400);
  });
});
