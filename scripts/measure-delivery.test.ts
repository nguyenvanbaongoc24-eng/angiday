import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildMeasureDeliveryOutput,
  summarizeM7Samples,
} from './measure-delivery.mjs';

describe('D4 measure:delivery read-only tool', () => {
  it('extracts read-only SQL from docs/OPERATIONS.md and includes M7 recording table & thresholds', () => {
    const out = buildMeasureDeliveryOutput(process.cwd());
    expect(out).toContain('from public.suggestions');
    expect(out).toContain('on_time_5m_pct');
    expect(out).toContain('thumbs_down_pct');
    expect(out).toContain('week2_retention_pct');
    expect(out).toContain('Thiết bị');
    expect(out).toContain('Hệ điều hành');
    expect(out).toContain('Giờ hẹn');
    expect(out).toContain('Giờ nhận');
    expect(out).toContain('Chênh lệch');
    expect(out).toContain('>= 95%');
    expect(out).toContain('>= 50%');
    expect(out).toContain('>= 60%');
    expect(out).toContain('< 20%');
    // Strictly read-only SQL
    const sqlOnly = buildMeasureDeliveryOutput(process.cwd(), { sqlOnly: true });
    expect(sqlOnly.toLowerCase()).not.toMatch(/\b(insert|update|delete|drop|alter|truncate)\b/);
  });

  it('computes ±5-minute on-time rate and enforces >= 20 samples & >= 95% pass criteria', () => {
    const passing20 = Array.from({ length: 20 }, (_, i) => ({
      scheduled: '2026-12-05T04:30:00Z',
      // 19 within 5 min, 1 at 6 min => 95.0%
      received: i === 19 ? '2026-12-05T04:36:00Z' : '2026-12-05T04:32:00Z',
    }));
    const resPass = summarizeM7Samples(passing20);
    expect(resPass.onTime).toBe(19);
    expect(resPass.onTimePct).toBe(95);
    expect(resPass.passed).toBe(true);

    // Only 10 samples even at 100% does not meet minimum 20 sample requirement
    const tooFew = passing20.slice(0, 10);
    expect(summarizeM7Samples(tooFew).passed).toBe(false);
    expect(summarizeM7Samples(tooFew).meetsThreshold).toBe(true);
    expect(summarizeM7Samples(tooFew).enoughSamples).toBe(false);
  });

  it('runs cleanly via CLI', () => {
    const out = execFileSync(
      process.execPath,
      [path.resolve(process.cwd(), 'scripts/measure-delivery.mjs'), '--sql-only'],
      { encoding: 'utf8' },
    );
    expect(out).toContain('on_time_5m_pct');
  });
});
