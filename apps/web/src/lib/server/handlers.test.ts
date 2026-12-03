import { describe, expect, it, vi } from 'vitest';
import { createHandlers, InvalidDishError } from './handlers';

describe('suggestion API handlers', () => {
  const setup = (user: { id: string } | null = { id: 'trusted' }) => {
    const service = { get: vi.fn().mockResolvedValue({ suggestion: null }), shuffle: vi.fn().mockResolvedValue({ suggestion: null }) };
    const record = vi.fn().mockResolvedValue(undefined);
    const handlers = createHandlers({ authenticate: vi.fn().mockResolvedValue(user), service: () => service, recordHistory: record });
    return { handlers, service, record };
  };
  it('rejects unauthenticated requests', async () => {
    const { handlers } = setup(null);
    expect((await handlers.get(new Request('http://localhost/api/suggestion?meal=trua'))).status).toBe(401);
  });
  it('validates meals and uses verified user id for reads and shuffle', async () => {
    const { handlers, service } = setup();
    expect((await handlers.get(new Request('http://localhost/api/suggestion?meal=no'))).status).toBe(400);
    const get = await handlers.get(new Request('http://localhost/api/suggestion?meal=trua'));
    expect(get.status).toBe(200); expect(get.headers.get('cache-control')).toContain('no-store');
    expect(service.get).toHaveBeenCalledWith('trusted', 'trua');
    const request = new Request('http://localhost/api/suggestion/shuffle', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ meal: 'trua', userId: 'forged' }) });
    expect((await handlers.shuffle(request)).status).toBe(200);
    expect(service.shuffle).toHaveBeenCalledWith('trusted', 'trua');
  });
  it('records only the verified user and rejects malformed input', async () => {
    const { handlers, record } = setup();
    expect((await handlers.history(new Request('http://localhost/api/history', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{' }))).status).toBe(400);
    const request = new Request('http://localhost/api/history', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dishId: 'phobo', userId: 'forged' }) });
    expect((await handlers.history(request)).status).toBe(201);
    expect(record).toHaveBeenCalledWith(expect.objectContaining({ id: 'trusted' }), 'phobo');
  });
  it('returns 400 for an unknown dish instead of masking it as an outage', async () => {
    const { handlers, record } = setup(); record.mockRejectedValueOnce(new InvalidDishError());
    const request = new Request('http://localhost/api/history', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dishId: 'missing' }) });
    expect((await handlers.history(request)).status).toBe(400);
  });
  it('rejects cross-origin or non-JSON mutation requests', async () => {
    const { handlers, record } = setup();
    const crossOrigin = new Request('http://localhost/api/history', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://example.invalid' }, body: JSON.stringify({ dishId: 'phobo' }) });
    expect((await handlers.history(crossOrigin)).status).toBe(403);
    const simple = new Request('http://localhost/api/history', { method: 'POST', body: JSON.stringify({ dishId: 'phobo' }) });
    expect((await handlers.history(simple)).status).toBe(415);
    expect(record).not.toHaveBeenCalled();
  });
});
