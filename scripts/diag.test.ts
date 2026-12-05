import { createECDH } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { buildDiagnosticsReport, redactSensitiveText } from './diag.mjs';

function makeVapidPair() {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  const rawPriv = ecdh.getPrivateKey();
  const paddedPriv =
    rawPriv.length < 32
      ? Buffer.concat([Buffer.alloc(32 - rawPriv.length), rawPriv])
      : rawPriv;
  return {
    publicKey: ecdh.getPublicKey().toString('base64url'),
    privateKey: paddedPriv.toString('base64url'),
  };
}

describe('E3 pnpm diag read-only diagnostic report & secret redaction', () => {
  it('redacts emails, JWTs, bearer tokens, provider keys, and hex secrets', () => {
    const raw =
      'user=owner@secret-domain.vn jwt=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3OCJ9.abcdefgh12345678 ' +
      'auth=Bearer tok_secret_xyz123 key=sb_secret_abcdef1234567890 cron=' +
      'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2';
    const clean = redactSensitiveText(raw);
    expect(clean).not.toContain('owner@secret-domain.vn');
    expect(clean).not.toContain('eyJhbGciOiJIUzI1NiJ9');
    expect(clean).not.toContain('tok_secret_xyz123');
    expect(clean).not.toContain('sb_secret_abcdef1234567890');
    expect(clean).not.toContain('a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4');
    expect(clean).toContain('[REDACTED_EMAIL]');
    expect(clean).toContain('[REDACTED_JWT]');
    expect(clean).toContain('[REDACTED_TOKEN]');
    expect(clean).toContain('[REDACTED_KEY]');
    expect(clean).toContain('[REDACTED_HEX]');
  });

  it('prints versions, commit, env presence only, preflight, and smoke results without leaking any secret', async () => {
    const vapid = makeVapidPair();
    const serviceRole = 'sb_secret_NEVER_LEAK_SERVICE_ROLE_999999';
    const cronSecret = 'deadbeef'.repeat(8);
    const emailSubject = 'mailto:owner-private@angiday.test';

    const mockFetch = async (url) => {
      if (String(url).includes('/api/')) {
        return new Response(null, { status: 401 });
      }
      return new Response('ok', {
        status: 200,
        headers: {
          'content-security-policy-report-only': "default-src 'self'; frame-ancestors 'none'",
          'x-content-type-options': 'nosniff',
          'referrer-policy': 'strict-origin-when-cross-origin',
          'permissions-policy': 'geolocation=()',
        },
      });
    };

    const report = await buildDiagnosticsReport({
      root: process.cwd(),
      nodeVersion: 'v22.14.0',
      pnpmVersion: '11.25.0',
      supabaseVersion: '2.22.0',
      commit: 'abc1234',
      branch: 'main',
      dirty: false,
      url: 'https://angiday.vercel.app',
      fetchImpl: mockFetch,
      env: {
        NEXT_PUBLIC_SUPABASE_URL: 'https://demo.supabase.co',
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_demo_key_12345',
        NEXT_PUBLIC_APP_URL: 'https://angiday.vercel.app',
        NEXT_PUBLIC_VAPID_PUBLIC_KEY: vapid.publicKey,
        SUPABASE_SERVICE_ROLE_KEY: serviceRole,
        VAPID_PRIVATE_KEY: vapid.privateKey,
        VAPID_SUBJECT: emailSubject,
        ANGIDAY_CRON_SECRET: cronSecret,
      },
    });

    expect(report).toContain('Commit: abc1234');
    expect(report).toContain('Node: v22.14.0 | pnpm: 11.25.0 | Supabase CLI: 2.22.0');
    expect(report).toContain('- SUPABASE_SERVICE_ROLE_KEY: CÓ');
    expect(report).toContain('Kết quả Preflight (6/6 ĐẠT)');
    expect(report).toContain('Tổng kết smoke: 11/11 đạt.');

    // Zero secret or email leakage
    expect(report).not.toContain(serviceRole);
    expect(report).not.toContain(vapid.privateKey);
    expect(report).not.toContain(vapid.publicKey);
    expect(report).not.toContain(cronSecret);
    expect(report).not.toContain('owner-private@angiday.test');
    expect(report).not.toContain('sb_publishable_demo_key_12345');
  });

  it('redacts secrets echoed inside smoke errors and strips URL credentials on valid and invalid URLs', async () => {
    const vapid = makeVapidPair();
    const serviceRole = 'sb_secret_ERROR_ECHO_999999';
    const cronSecret = 'cafebabe'.repeat(8);
    const throwingFetch = async () => {
      throw new Error(
        `Upstream failed with vapid=${vapid.privateKey} sr=${serviceRole} cron=${cronSecret} mail=leak@example.com`,
      );
    };

    const validCredReport = await buildDiagnosticsReport({
      root: process.cwd(),
      nodeVersion: 'v22.14.0',
      pnpmVersion: '11.25.0',
      supabaseVersion: '2.22.0',
      commit: 'abc1234',
      branch: 'main',
      dirty: false,
      url: 'https://myuser:supersecretpass@angiday.vercel.app/path?token=xyz',
      fetchImpl: throwingFetch,
      env: {
        NEXT_PUBLIC_SUPABASE_URL: 'https://demo.supabase.co',
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_demo_key_12345',
        NEXT_PUBLIC_APP_URL: 'https://angiday.vercel.app',
        NEXT_PUBLIC_VAPID_PUBLIC_KEY: vapid.publicKey,
        SUPABASE_SERVICE_ROLE_KEY: serviceRole,
        VAPID_PRIVATE_KEY: vapid.privateKey,
        VAPID_SUBJECT: 'mailto:owner@example.com',
        ANGIDAY_CRON_SECRET: cronSecret,
      },
    });

    expect(validCredReport).toContain('Smoke Deployed (https://angiday.vercel.app)');
    expect(validCredReport).not.toContain('myuser');
    expect(validCredReport).not.toContain('supersecretpass');
    expect(validCredReport).not.toContain(vapid.privateKey);
    expect(validCredReport).not.toContain(serviceRole);
    expect(validCredReport).not.toContain(cronSecret);
    expect(validCredReport).not.toContain('leak@example.com');

    const invalidCredReport = await buildDiagnosticsReport({
      root: process.cwd(),
      nodeVersion: 'v22.14.0',
      pnpmVersion: '11.25.0',
      supabaseVersion: '2.22.0',
      commit: 'abc1234',
      branch: 'main',
      dirty: false,
      url: 'ftp://myuser:supersecretpass@localhost',
      env: {},
    });

    expect(invalidCredReport).toContain('URL không hợp lệ');
    expect(invalidCredReport).not.toContain('myuser');
    expect(invalidCredReport).not.toContain('supersecretpass');
  });
});
