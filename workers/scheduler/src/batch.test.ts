import { describe, expect, it, vi } from 'vitest';
import { processBatch, type BatchDependencies, type BatchJob } from './batch';

const now = new Date('2026-12-03T04:32:00Z');
function job(n: number): BatchJob { return { id: `job-${n}`, notifyAt: '2026-12-03T04:30:00Z', subscriptions: [{ id: `sub-${n}`, endpoint: 'fixture', keys: { p256dh: 'fixture', auth: 'fixture' } }] }; }
function setup(jobs: BatchJob[]): BatchDependencies {
  return {
    claim: vi.fn(async () => jobs),
    weather: vi.fn(async () => new Map()),
    build: vi.fn(async j => ({ title: 'Món', body: 'Quán', icon: '/icons/icon-192.png', data: { suggestionId: j.id } })),
    send: vi.fn(async () => 201),
    finish: vi.fn(async () => {}),
    prune: vi.fn(async () => {}),
    now: () => now.getTime(),
    sleep: vi.fn(async () => {}),
  };
}
describe('provider-independent batch processing', () => {
  it('handles due, future and expired jobs without sending stale messages', async () => {
    const deps = setup([job(1), { ...job(2), notifyAt: '2026-12-03T04:33:00Z' }, { ...job(3), notifyAt: '2026-12-03T04:00:00Z' }]);
    await processBatch(deps, now); expect(deps.send).toHaveBeenCalledTimes(1);
    expect(deps.finish).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ id: 'job-3', status: 'missed' })]));
  });
  it('retries confirmed 5xx/429 and prunes 410', async () => {
    const deps = setup([job(1), job(2)]); vi.mocked(deps.send).mockResolvedValueOnce(503).mockResolvedValueOnce(429).mockResolvedValueOnce(201).mockResolvedValueOnce(410);
    await processBatch(deps, now, { concurrency: 1 }); expect(deps.send).toHaveBeenCalledTimes(4); expect(deps.prune).toHaveBeenCalledWith(['sub-2']);
  });
  it('allows at most three retries after an initial provider failure', async () => {
    const deps = setup([job(1)]); vi.mocked(deps.send).mockResolvedValue(503);
    await processBatch(deps, now); expect(deps.send).toHaveBeenCalledTimes(4);
  });
  it('does not retry a timeout or an unknown response', async () => {
    const deps = setup([job(1)]); vi.mocked(deps.send).mockRejectedValue(new Error('timeout'));
    await processBatch(deps, now); expect(deps.send).toHaveBeenCalledOnce();
    expect(deps.finish).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ id: 'job-1', status: 'unknown' })]));
  });
  it('stops before a retry once the notification is more than 20 minutes late', async () => {
    const deps = setup([job(1)]); let clock = Date.parse('2026-12-03T04:49:59Z'); deps.now = () => clock;
    vi.mocked(deps.send).mockImplementation(async () => { clock += 2000; return 503; });
    await processBatch(deps, now); expect(deps.send).toHaveBeenCalledOnce();
  });
  it('limits concurrency when 200 users become due', async () => {
    const deps = setup(Array.from({ length: 200 }, (_, i) => job(i))); let active = 0, peak = 0;
    vi.mocked(deps.send).mockImplementation(async () => { active++; peak = Math.max(peak, active); await Promise.resolve(); active--; return 201; });
    await processBatch(deps, now, { limit: 200, concurrency: 10 }); expect(deps.send).toHaveBeenCalledTimes(200); expect(peak).toBeLessThanOrEqual(10);
  });
  it('uses progressive backoff, respects Retry-After, and stays within the 20-minute window', async () => {
    const sleeps: number[] = [];
    const deps = setup([job(1)]);
    let clock = Date.parse('2026-12-03T04:32:00Z');
    deps.now = () => clock;
    deps.sleep = vi.fn(async (ms: number) => { sleeps.push(ms); clock += ms; });
    vi.mocked(deps.send)
      .mockResolvedValueOnce({ status: 429, retryAfterMs: 3000 })
      .mockResolvedValueOnce({ status: 503 })
      .mockResolvedValueOnce({ status: 201 });

    await processBatch(deps, now, { baseBackoffMs: 500, maxBackoffMs: 15_000 });
    expect(sleeps).toEqual([3000, 1000]);
    expect(deps.finish).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ id: 'job-1', status: 'sent', attempts: 3 })]));

    // Retry-After exceeding remaining 20-minute window stops immediately without sleeping
    const lateSleeps: number[] = [];
    const lateDeps = setup([job(2)]);
    lateDeps.now = () => Date.parse('2026-12-03T04:49:55Z'); // only 5s left in 20m window
    lateDeps.sleep = vi.fn(async (ms: number) => { lateSleeps.push(ms); });
    vi.mocked(lateDeps.send).mockResolvedValueOnce({ status: 429, retryAfterMs: 10_000 });
    await processBatch(lateDeps, now, { baseBackoffMs: 500, maxBackoffMs: 15_000 });
    expect(lateSleeps).toEqual([]);
    expect(lateDeps.finish).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ id: 'job-2', status: 'missed', lastError: 'expired' })]));
  });
  it('marks multi-device user as sent if at least one device succeeds even when another fails or times out', async () => {
    const multiJob: BatchJob = {
      id: 'job-multi',
      notifyAt: '2026-12-03T04:30:00Z',
      subscriptions: [
        { id: 'sub-ok', endpoint: 'fixture-1', keys: { p256dh: 'fixture', auth: 'fixture' } },
        { id: 'sub-timeout', endpoint: 'fixture-2', keys: { p256dh: 'fixture', auth: 'fixture' } },
        { id: 'sub-gone', endpoint: 'fixture-3', keys: { p256dh: 'fixture', auth: 'fixture' } },
      ],
    };
    const deps = setup([multiJob]);
    vi.mocked(deps.send)
      .mockResolvedValueOnce(201)
      .mockRejectedValueOnce(new Error('timeout'))
      .mockResolvedValueOnce(410);
    await processBatch(deps, now);
    expect(deps.finish).toHaveBeenCalledWith([
      expect.objectContaining({ id: 'job-multi', status: 'sent', lastError: null }),
    ]);
    expect(deps.prune).toHaveBeenCalledWith(['sub-gone']);
  });
});
