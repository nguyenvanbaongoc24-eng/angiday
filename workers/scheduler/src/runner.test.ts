import { describe, expect, it, vi } from 'vitest';
import { runScheduler, type SchedulerRepository } from './runner';

const dueTime = new Date('2026-12-03T04:32:00Z');
function setup(options: { quiet?: boolean; alreadyClaimed?: boolean; failure?: boolean } = {}) {
  let claimed = options.alreadyClaimed ?? false;
  const repo: SchedulerRepository = {
    keepAlive: vi.fn(async () => {}),
    users: vi.fn(async () => [{ id: 'fixture-user', mealTimes: { sang: '07:30', trua: '12:00', toi: '19:00' }, leadMinutes: 30, quietMode: options.quiet ?? false }]),
    prepare: vi.fn(async () => ({ id: 'fixture-suggestion', payload: { title: 'Món', body: 'Quán', icon: '/icons/icon-192.png', data: { suggestionId: 'fixture-suggestion' } } })),
    claim: vi.fn(async () => { if (claimed) return false; claimed = true; return true; }),
    subscriptions: vi.fn(async () => [{ id: 'fixture-subscription', endpoint: 'https://fcm.googleapis.com/fcm/send/test', keys: { p256dh: 'fixture', auth: 'fixture' } }]),
    send: vi.fn(async () => { if (options.failure) throw new Error('ambiguous'); return 201; }),
    prune: vi.fn(async () => {}), finish: vi.fn(async () => {}),
  };
  return repo;
}
describe('scheduler run', () => {
  it('sends a due meal once and suppresses retries', async () => {
    const repo = setup(); await runScheduler(repo, dueTime); await runScheduler(repo, dueTime);
    expect(repo.send).toHaveBeenCalledTimes(1); expect(repo.finish).toHaveBeenCalledWith('fixture-suggestion', 'sent');
  });
  it('does not send for not-due, quiet, or already claimed suggestions', async () => {
    const later = setup(); await runScheduler(later, new Date('2026-12-03T04:36:00Z')); expect(later.prepare).not.toHaveBeenCalled();
    const quiet = setup({ quiet: true }); await runScheduler(quiet, dueTime); expect(quiet.prepare).not.toHaveBeenCalled();
    const claimed = setup({ alreadyClaimed: true }); await runScheduler(claimed, dueTime); expect(claimed.send).not.toHaveBeenCalled();
  });
  it('does not retry when a push result is unknown', async () => {
    const repo = setup({ failure: true }); await runScheduler(repo, dueTime); await runScheduler(repo, dueTime);
    expect(repo.send).toHaveBeenCalledTimes(1); expect(repo.finish).toHaveBeenCalledWith('fixture-suggestion', 'unknown');
  });
  it.each([404, 410])('prunes an expired subscription on %i', async status => {
    const repo = setup(); vi.mocked(repo.send).mockResolvedValue(status); await runScheduler(repo, dueTime);
    expect(repo.prune).toHaveBeenCalledWith('fixture-subscription'); expect(repo.finish).toHaveBeenCalledWith('fixture-suggestion', 'failed');
  });
});
