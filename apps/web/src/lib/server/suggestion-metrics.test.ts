import { describe, expect, it, vi } from 'vitest';
import { createSuggestionMetricsHandlers } from './suggestion-metrics';

const VALID_ID = '11111111-0000-4000-8000-000000000001';

function makeRequest(body: unknown, headers: Record<string, string> = {}) {
  return new Request('http://localhost:3000/api/suggestion/event', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

describe('POST /api/suggestion/event', () => {
  it('rejects unauthenticated requests with 401', async () => {
    const recordMetric = vi.fn();
    const handlers = createSuggestionMetricsHandlers({
      origin: 'http://localhost:3000',
      user: async () => null,
      recordMetric,
    });
    const res = await handlers.post(
      makeRequest({ suggestionId: VALID_ID, event: 'opened' }),
    );
    expect(res.status).toBe(401);
    expect(recordMetric).not.toHaveBeenCalled();
  });

  it('rejects cross-origin requests and non-JSON content types', async () => {
    const recordMetric = vi.fn();
    const handlers = createSuggestionMetricsHandlers({
      origin: 'http://localhost:3000',
      user: async () => 'user-1',
      recordMetric,
    });
    expect(
      (
        await handlers.post(
          makeRequest(
            { suggestionId: VALID_ID, event: 'opened' },
            { origin: 'https://evil.invalid' },
          ),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await handlers.post(
          new Request('http://localhost:3000/api/suggestion/event', {
            method: 'POST',
            headers: { 'content-type': 'text/plain' },
            body: 'hi',
          }),
        )
      ).status,
    ).toBe(415);
    expect(recordMetric).not.toHaveBeenCalled();
  });

  it('validates suggestionId UUID, event enum, and rejects extra keys', async () => {
    const recordMetric = vi.fn();
    const handlers = createSuggestionMetricsHandlers({
      origin: 'http://localhost:3000',
      user: async () => 'user-1',
      recordMetric,
    });
    expect(
      (await handlers.post(makeRequest({ suggestionId: 'not-a-uuid', event: 'opened' }))).status,
    ).toBe(400);
    expect(
      (await handlers.post(makeRequest({ suggestionId: VALID_ID, event: 'clicked' }))).status,
    ).toBe(400);
    expect(
      (
        await handlers.post(
          makeRequest({ suggestionId: VALID_ID, event: 'opened', userId: 'forged' }),
        )
      ).status,
    ).toBe(400);
    expect(recordMetric).not.toHaveBeenCalled();
  });

  it('records opened and directions_clicked for owned suggestion and returns 404 when not owned', async () => {
    const recordMetric = vi
      .fn()
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);
    const handlers = createSuggestionMetricsHandlers({
      origin: 'http://localhost:3000',
      user: async () => 'user-1',
      recordMetric,
    });

    const openRes = await handlers.post(
      makeRequest({ suggestionId: VALID_ID, event: 'opened' }),
    );
    expect(openRes.status).toBe(200);
    expect(openRes.headers.get('cache-control')).toBe('no-store');
    expect(recordMetric).toHaveBeenNthCalledWith(1, VALID_ID, 'opened');

    const dirRes = await handlers.post(
      makeRequest({ suggestionId: VALID_ID, event: 'directions_clicked' }),
    );
    expect(dirRes.status).toBe(200);
    expect(recordMetric).toHaveBeenNthCalledWith(2, VALID_ID, 'directions_clicked');

    const notOwnedRes = await handlers.post(
      makeRequest({ suggestionId: VALID_ID, event: 'opened' }),
    );
    expect(notOwnedRes.status).toBe(404);
  });
});
