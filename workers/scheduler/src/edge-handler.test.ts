import { describe, expect, it, vi } from 'vitest';
import { createEdgeHandler } from './edge-handler';

describe('edge cron endpoint', () => {
  it('rejects missing, short, or wrong secrets before starting work', async () => {
    const start = vi.fn(async () => {}), waitUntil = vi.fn();
    const shortHandler = createEdgeHandler({ secret: 'short-secret', start, waitUntil });
    expect((await shortHandler(new Request('https://example.invalid', { method: 'POST', headers: { 'x-angiday-cron': 'short-secret' } }))).status).toBe(503);
    const validSecret = 'a'.repeat(32);
    const handler = createEdgeHandler({ secret: validSecret, start, waitUntil });
    expect((await handler(new Request('https://example.invalid', { method: 'POST' }))).status).toBe(401);
    expect((await handler(new Request('https://example.invalid', { method: 'POST', headers: { 'x-angiday-cron': 'wrong' } }))).status).toBe(401);
    expect(start).not.toHaveBeenCalled();
  });
  it('returns 202 without waiting for the background batch', async () => {
    let finish: (() => void) | undefined;
    const validSecret = 'a'.repeat(32);
    const start = vi.fn(() => new Promise<void>(resolve => { finish = resolve; })), waitUntil = vi.fn();
    const handler = createEdgeHandler({ secret: validSecret, start, waitUntil });
    const response = await handler(new Request('https://example.invalid', { method: 'POST', headers: { 'x-angiday-cron': validSecret } }));
    expect(response.status).toBe(202); expect(waitUntil).toHaveBeenCalledOnce(); finish?.();
  });
});
