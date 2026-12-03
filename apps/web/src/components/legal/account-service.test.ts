import { describe, expect, it, vi } from 'vitest';
import { createAccountService } from './account-service';

describe('accountService.deleteAccount (A4.4 connected to C2.1)', () => {
  it('calls DELETE /api/account and succeeds on 200', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ ok: true }), { status: 200 }),
      );
    const service = createAccountService(fetchMock);

    const result = await service.deleteAccount();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/account',
      expect.objectContaining({ method: 'DELETE', credentials: 'same-origin' }),
    );
    expect(result).toEqual({ ok: true });
  });

  it('surfaces 401 Vietnamese server error when unauthenticated', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'Vui lòng đăng nhập.' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const service = createAccountService(fetchMock);

    const result = await service.deleteAccount();
    expect(result).toEqual({
      ok: false,
      errorMessage: 'Vui lòng đăng nhập.',
    });
  });

  it('flags reauthRequired on 403 with code reauth_required (Issue #21)', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          code: 'reauth_required',
          error: 'Vui lòng đăng nhập lại trong vòng 15 phút để xóa tài khoản.',
        }),
        { status: 403, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    const service = createAccountService(fetchMock);

    const result = await service.deleteAccount();
    expect(result).toEqual({
      ok: false,
      reauthRequired: true,
      errorMessage:
        'Vui lòng đăng nhập lại trong vòng 15 phút để xóa tài khoản.',
    });
  });

  it('surfaces 503 server error without swallowing failures', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ error: 'Không thể xóa tài khoản. Hãy thử lại.' }),
        { status: 503, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    const service = createAccountService(fetchMock);

    const result = await service.deleteAccount();
    expect(result).toEqual({
      ok: false,
      errorMessage: 'Không thể xóa tài khoản. Hãy thử lại.',
    });
  });

  it('handles network rejection cleanly', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('offline'));
    const service = createAccountService(fetchMock);

    const result = await service.deleteAccount();
    expect(result.ok).toBe(false);
    expect(result.errorMessage).toContain('Không thể kết nối');
  });
});
