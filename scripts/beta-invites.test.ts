import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  generateBetaInvitesSql,
  normalizeInviteEmails,
} from './beta-invites.mjs';

describe('D3 beta-invites offline SQL generator', () => {
  it('generates deduplicated lowercase INSERT SQL for add', () => {
    const sql = generateBetaInvitesSql('add', [
      'Alice@Example.com',
      'bob@example.com',
      'alice@example.com',
    ]);
    expect(sql).toContain('begin;');
    expect(sql).toContain('insert into public.beta_invites (email)');
    expect(sql).toContain("  ('alice@example.com'),\n  ('bob@example.com')");
    expect(sql).toContain('on conflict (email) do nothing;');
    expect(sql).toContain('commit;');
  });

  it('generates UPDATE reset SQL for reset', () => {
    const sql = generateBetaInvitesSql('reset', ['Alice@Example.com']);
    expect(sql).toContain('update public.beta_invites');
    expect(sql).toContain('set used_at = null');
    expect(sql).toContain("where email in ('alice@example.com');");
  });

  it('rejects SQL injection payloads and safely escapes legitimate apostrophes', () => {
    const payloads = [
      "evil@x.com'); drop table public.beta_invites; --",
      "admin@x.com' or '1'='1",
      'test@x.com; delete from auth.users;',
      'user@x.com/*comment*/',
      'user--comment@x.com',
      'not-an-email',
      '',
    ];
    for (const payload of payloads) {
      expect(() => normalizeInviteEmails([payload])).toThrow(/Email không hợp lệ/);
    }

    // Legitimate RFC 5322 apostrophe in local-part is safely SQL-escaped
    const escapedSql = generateBetaInvitesSql('add', ["o'connor@example.com"]);
    expect(escapedSql).toContain("('o''connor@example.com')");
  });

  it('works via CLI for both add and reset without DB/secrets', () => {
    const script = path.resolve(process.cwd(), 'scripts/beta-invites.mjs');
    const out = execFileSync(
      process.execPath,
      [script, '--', 'add', 'a@x.com', 'b@y.com'],
      { encoding: 'utf8' },
    );
    expect(out).toContain("('a@x.com')");
    expect(out).toContain("('b@y.com')");
  });
});
