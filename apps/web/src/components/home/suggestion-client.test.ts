import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  SuggestionApiError,
  fetchSuggestion,
  formatWeatherLabel,
  formatWeatherSource,
  getSuggestionDetailHref,
  parseSuggestionPayload,
  recordEatenDish,
  shuffleSuggestion,
  submitRestaurantFeedback,
} from './suggestion-client';

const SAMPLE_PAYLOAD = {
  suggestion: {
    dish: { id: 'phobo', name: 'Phở bò tái nạm' },
    restaurant: {
      id: '20000000-0000-4000-8000-000000000001',
      name: 'Phở Hòa Pasteur',
      rating: 4.5,
      reviewCount: 412,
      distanceM: 420,
      is_placeholder: false,
    },
    reasons: ['Trời mưa 24°C, hợp món nóng', 'Quán đạt 4.5★'],
    directions: {
      google: 'https://www.google.com/maps/dir/?api=1&destination=10.78,106.69',
      apple: 'https://maps.apple.com/?daddr=10.78,106.69',
    },
    maps: {
      google: 'https://www.google.com/maps/dir/?api=1&destination=10.78,106.69',
      apple: 'https://maps.apple.com/?daddr=10.78,106.69',
    },
  },
  weather: { category: 'mua', temperatureC: 24, fallback: false },
};

describe('suggestion-client', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('parses a valid suggestion payload including optional id and null directions', () => {
    const parsed = parseSuggestionPayload(SAMPLE_PAYLOAD);
    expect(parsed.suggestion?.dish.id).toBe('phobo');
    expect(parsed.suggestion?.restaurant.distanceM).toBe(420);
    expect(parsed.suggestion?.directions?.google).toContain('google.com/maps');
    expect(getSuggestionDetailHref(parsed.suggestion)).toBeNull();

    const withId = parseSuggestionPayload({
      ...SAMPLE_PAYLOAD,
      suggestion: {
        ...SAMPLE_PAYLOAD.suggestion,
        id: '550e8400-e29b-41d4-a716-446655440000',
        directions: null,
        maps: null,
      },
    });
    expect(getSuggestionDetailHref(withId.suggestion)).toBe(
      '/s/550e8400-e29b-41d4-a716-446655440000',
    );
    expect(withId.suggestion?.directions).toBeNull();
  });

  it('parses null suggestion payloads cleanly', () => {
    const parsed = parseSuggestionPayload({
      suggestion: null,
      weather: { category: 'mat', temperatureC: null, fallback: true },
    });
    expect(parsed.suggestion).toBeNull();
    expect(formatWeatherLabel(parsed.weather)).toBe('Chưa lấy được thời tiết');
    expect(formatWeatherSource(parsed.weather, 'Nhà')).toBeNull();
  });

  it('formats weather labels and transparent weather source for all categories (L3)', () => {
    expect(
      formatWeatherLabel({ category: 'mua', temperatureC: 24.4, fallback: false }),
    ).toBe('Mưa · 24°C');
    expect(
      formatWeatherLabel({ category: 'nong', temperatureC: 35.1, fallback: false }),
    ).toBe('Nắng nóng · 35°C');
    expect(
      formatWeatherLabel({ category: 'mat', temperatureC: null, fallback: false }),
    ).toBe('Dịu mát');
    expect(
      formatWeatherSource({
        category: 'mat',
        temperatureC: 30.1,
        fallback: false,
        label: 'Nắng',
        anchorName: 'Nhà',
        observedAt: '17:00',
      }),
    ).toBe('Thời tiết tại Nhà lúc 17:00: Nắng, 30°C');
    expect(
      formatWeatherSource(
        {
          category: 'mua',
          temperatureC: 26.4,
          fallback: false,
          label: 'Mưa phùn',
          observedAt: '12:00',
        },
        'Công ty',
      ),
    ).toBe('Thời tiết tại Công ty lúc 12:00: Mưa phùn, 26°C');
  });

  it('calls GET /api/suggestion and surfaces 401 and 409 anchor_missing errors', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify(SAMPLE_PAYLOAD), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'Vui lòng đăng nhập.' }), {
          status: 401,
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: 'Hãy chọn điểm neo cho bữa ăn.',
            code: 'anchor_missing',
          }),
          { status: 409 },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    const ok = await fetchSuggestion('trua');
    expect(ok.suggestion?.dish.name).toBe('Phở bò tái nạm');
    expect(ok.suggestion?.dish.imageUrl).toBeNull();
    const withImg = parseSuggestionPayload({
      ...SAMPLE_PAYLOAD,
      suggestion: {
        ...SAMPLE_PAYLOAD.suggestion,
        dish: { ...SAMPLE_PAYLOAD.suggestion.dish, imageUrl: '/dishes/phobo.webp' },
      },
    });
    expect(withImg.suggestion?.dish.imageUrl).toBe('/dishes/phobo.webp');
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/suggestion?meal=trua',
      expect.objectContaining({ method: 'GET', credentials: 'same-origin' }),
    );

    await expect(fetchSuggestion('sang')).rejects.toMatchObject({
      status: 401,
      code: 'unauthorized',
    });

    await expect(fetchSuggestion('toi')).rejects.toMatchObject({
      status: 409,
      code: 'anchor_missing',
    });
  });

  it('calls POST /api/suggestion/shuffle, /api/history, and /api/feedback with JSON headers', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify(SAMPLE_PAYLOAD), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), { status: 201 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ ok: true, blocked: true, negativeCount: 2 }),
          { status: 201 },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    const shuffled = await shuffleSuggestion('trua');
    expect(shuffled.suggestion?.dish.id).toBe('phobo');
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/suggestion/shuffle',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ meal: 'trua' }),
      }),
    );

    const historyRes = await recordEatenDish('phobo');
    expect(historyRes).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/history',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dishId: 'phobo' }),
      }),
    );

    const fb = await submitRestaurantFeedback(
      '20000000-0000-4000-8000-000000000001',
      false,
    );
    expect(fb).toEqual({ ok: true, blocked: true, negativeCount: 2 });
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      '/api/feedback',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          restaurantId: '20000000-0000-4000-8000-000000000001',
          positive: false,
        }),
      }),
    );
  });

  it('maps network errors to SuggestionApiError with Vietnamese guidance', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));

    await expect(fetchSuggestion('trua')).rejects.toBeInstanceOf(
      SuggestionApiError,
    );
    await expect(fetchSuggestion('trua')).rejects.toMatchObject({
      status: 0,
      code: 'network_error',
    });
  });

  it('strips directions client-side for placeholder restaurants and rejects malformed payloads', () => {
    const parsed = parseSuggestionPayload({
      ...SAMPLE_PAYLOAD,
      suggestion: {
        ...SAMPLE_PAYLOAD.suggestion,
        restaurant: {
          ...SAMPLE_PAYLOAD.suggestion.restaurant,
          is_placeholder: true,
        },
      },
    });
    expect(parsed.suggestion?.restaurant.is_placeholder).toBe(true);
    expect(parsed.suggestion?.directions).toBeNull();
    expect(parsed.suggestion?.maps).toBeNull();

    expect(() => parseSuggestionPayload({ suggestion: { dish: null } })).toThrow(
      SuggestionApiError,
    );
  });
});
