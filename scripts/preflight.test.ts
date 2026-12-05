import { createECDH } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  checkEnvVars,
  checkMigrations,
  checkSupabaseCli,
  checkTodoLegal,
  checkVapidPair,
  runPreflight,
} from './preflight.mjs';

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

describe('D2 preflight checks', () => {
  it('checks env vars by name only and never leaks secret values in output', () => {
    const secretSentinel = 'SUPER_SECRET_SENTINEL_VALUE_1234567890';
    const fail = checkEnvVars({
      NEXT_PUBLIC_SUPABASE_URL: 'https://demo.supabase.co',
      SUPABASE_SERVICE_ROLE_KEY: secretSentinel,
    });
    expect(fail.ok).toBe(false);
    expect(fail.detail).toContain('NEXT_PUBLIC_APP_URL');
    expect(fail.detail).not.toContain(secretSentinel);
    expect(fail.fix).not.toContain(secretSentinel);

    const vapid = makeVapidPair();
    const ok = checkEnvVars({
      NEXT_PUBLIC_SUPABASE_URL: 'https://demo.supabase.co',
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_demo',
      NEXT_PUBLIC_APP_URL: 'https://angiday.vercel.app',
      NEXT_PUBLIC_VAPID_PUBLIC_KEY: vapid.publicKey,
      SUPABASE_SERVICE_ROLE_KEY: secretSentinel,
      VAPID_PRIVATE_KEY: vapid.privateKey,
      VAPID_SUBJECT: 'mailto:owner@example.com',
      ANGIDAY_CRON_SECRET: 'a'.repeat(64),
    });
    expect(ok.ok).toBe(true);
    expect(ok.detail).not.toContain(secretSentinel);
  });

  it('validates VAPID P-256 format and cryptographic public/private key pairing', () => {
    const pairA = makeVapidPair();
    const pairB = makeVapidPair();

    expect(
      checkVapidPair(pairA.publicKey, pairA.privateKey, 'mailto:test@example.com').ok,
    ).toBe(true);

    const mismatched = checkVapidPair(pairA.publicKey, pairB.privateKey, 'mailto:test@example.com');
    expect(mismatched.ok).toBe(false);
    expect(mismatched.detail).toContain('không khớp');
    expect(mismatched.detail).not.toContain(pairB.privateKey);

    const badSubj = checkVapidPair(pairA.publicKey, pairA.privateKey, 'owner@example.com');
    expect(badSubj.ok).toBe(false);
    expect(badSubj.detail).toContain('mailto:');
  });

  it('validates migration ordering and rejects duplicate timestamps', () => {
    const real = checkMigrations(path.resolve(process.cwd(), 'supabase/migrations'));
    expect(real.ok).toBe(true);

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'angiday-mig-'));
    try {
      fs.writeFileSync(path.join(tmp, '20261205000100_a.sql'), '');
      fs.writeFileSync(path.join(tmp, '20261205000100_b.sql'), '');
      const dup = checkMigrations(tmp);
      expect(dup.ok).toBe(false);
      expect(dup.detail).toContain('Trùng timestamp');
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('validates Supabase CLI version >= 2.0.0', () => {
    expect(checkSupabaseCli('2.20.1').ok).toBe(true);
    expect(checkSupabaseCli('1.198.0').ok).toBe(false);
    expect(checkSupabaseCli('not-a-version').ok).toBe(false);
  });

  it('detects unmarked TODO(legal) leaks while allowing tracked legal files in beta mode', () => {
    const repoCheck = checkTodoLegal(process.cwd());
    expect(repoCheck.ok).toBe(true);

    const strictCheck = checkTodoLegal(process.cwd(), { strictLegal: true });
    expect(strictCheck.ok).toBe(false);

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'angiday-legal-'));
    try {
      const leakDir = path.join(tmp, 'apps/web/src/components/home');
      fs.mkdirSync(leakDir, { recursive: true });
      fs.writeFileSync(
        path.join(leakDir, 'leaked.tsx'),
        'export const msg = "[TODO(legal)] leaked";\n',
      );
      const leaked = checkTodoLegal(tmp);
      expect(leaked.ok).toBe(false);
      expect(leaked.detail).toContain('leaked.tsx');
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('passes full runPreflight when all inputs are valid', () => {
    const vapid = makeVapidPair();
    const report = runPreflight({
      root: process.cwd(),
      supabaseVersion: '2.22.0',
      env: {
        NEXT_PUBLIC_SUPABASE_URL: 'https://demo.supabase.co',
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_demo',
        NEXT_PUBLIC_APP_URL: 'https://angiday.vercel.app',
        NEXT_PUBLIC_VAPID_PUBLIC_KEY: vapid.publicKey,
        SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_demo_value',
        VAPID_PRIVATE_KEY: vapid.privateKey,
        VAPID_SUBJECT: 'mailto:owner@example.com',
        ANGIDAY_CRON_SECRET: 'b'.repeat(64),
      },
    });
    expect(report.ok).toBe(true);
    expect(report.passed).toBe(report.total);
  });
});
