import { describe, expect, it, vi } from 'vitest';
import { runSmokeChecks } from './smoke-deployed.mjs';

const FULL_SECURITY_HEADERS = {
  'content-security-policy-report-only':
    "default-src 'self'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
};

describe('T5 smoke:deployed post-deployment checker', () => {
  it('passes all 11 checks when public routes return 200, APIs return 401, and security headers are present', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (
        ['/welcome', '/login', '/manifest.webmanifest', '/sw.js'].includes(
          url.pathname,
        )
      ) {
        return new Response('ok', {
          status: 200,
          headers: FULL_SECURITY_HEADERS,
        });
      }
      if (url.pathname.startsWith('/api/')) {
        return new Response(JSON.stringify({ error: 'Vui lòng đăng nhập.' }), {
          status: 401,
        });
      }
      return new Response('not found', { status: 404 });
    });

    const report = await runSmokeChecks('https://angiday.example', fetchMock);
    expect(report.ok).toBe(true);
    expect(report.passed).toBe(11);
    expect(report.total).toBe(11);
  });

  it('fails when a security header is missing or an unauthenticated API leaks 200', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.pathname === '/api/settings') {
        return new Response('{}', { status: 200 });
      }
      if (url.pathname.startsWith('/api/')) {
        return new Response('{}', { status: 401 });
      }
      return new Response('ok', { status: 200 }); // missing security headers
    });

    const report = await runSmokeChecks('https://angiday.example', fetchMock);
    expect(report.ok).toBe(false);
    expect(
      report.results.find((r) => r.label === 'GET /api/settings (unauth)')?.ok,
    ).toBe(false);
    expect(
      report.results.find(
        (r) => r.label === 'Header content-security-policy-report-only',
      )?.ok,
    ).toBe(false);
  });
});
