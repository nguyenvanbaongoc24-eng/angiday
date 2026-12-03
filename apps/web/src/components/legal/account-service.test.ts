import { describe, expect, it, vi } from 'vitest';
import { createAccountService } from './account-service';

describe('accountService.deleteAccount (A3.2)', () => {
  it('calls DELETE /api/account and returns api mode on 200', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    const service = createAccountService(fetchMock);

    const result = await service.deleteAccount();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/account',
      expect.objectContaining({ method: 'DELETE' }),
    );
    expect(result).toEqual({ ok: true, mode: 'api' });
  });

  it('falls back to stub mode on 404 while C2.1 endpoint is pending', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 404 }));
    const service = createAccountService(fetchMock);

    const result = await service.deleteAccount();
    expect(result).toEqual({ ok: true, mode: 'stub' });
  });

  it('returns error on 500 server failure', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 500 }));
    const service = createAccountService(fetchMock);

    const result = await service.deleteAccount();
    expect(result.ok).toBe(false);
    expect(result.errorMessage).toContain('500');
  });
});
