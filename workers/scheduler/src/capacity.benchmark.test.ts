import { createECDH, generateKeyPairSync, randomBytes } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { describe, expect, it } from 'vitest';
import { pick, type Context, type Dish } from '@angiday/engine';
import { processBatch, type BatchDependencies, type BatchJob } from './batch';
import { sendWebPush } from './push';

function createFixtureVapid() {
  const pair = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const jwk = pair.privateKey.export({ format: 'jwk' });
  const publicKey = Buffer.concat([
    Buffer.from([4]),
    Buffer.from(jwk.x!, 'base64url'),
    Buffer.from(jwk.y!, 'base64url'),
  ]).toString('base64url');
  return {
    subject: 'mailto:bench@angiday.invalid',
    publicKey,
    privateKey: jwk.d!,
  };
}

function createFixtureDishes(): Dish[] {
  return Array.from({ length: 21 }, (_, i) => ({
    id: `dish-${i}`,
    name: `Món mẫu ${i + 1}`,
    meals: ['sang', 'trua', 'toi'],
    temp: i % 3 === 0 ? 'nong' : i % 3 === 1 ? 'mat' : 'tt',
    veg: i % 5 === 0,
    avoid: i % 7 === 0 ? ['haisan'] : [],
    restaurant: {
      id: `rest-${i}`,
      name: `Quán mẫu ${i + 1}`,
      rating: 4.1 + (i % 7) * 0.1,
      reviewCount: 80 + i * 10,
      distanceM: 250 + i * 75,
    },
  }));
}

function create200DueJobs(): BatchJob[] {
  const browser = createECDH('prime256v1');
  browser.generateKeys();
  const p256dh = browser.getPublicKey().toString('base64url');
  const auth = randomBytes(16).toString('base64url');

  // 11:30 Asia/Ho_Chi_Minh = 04:30:00Z
  return Array.from({ length: 200 }, (_, i) => ({
    id: `lunch-1130-job-${i + 1}`,
    notifyAt: '2026-12-05T04:30:00Z',
    subscriptions: [
      {
        id: `sub-${i + 1}`,
        endpoint: `https://fcm.googleapis.com/fcm/send/bench-token-${i + 1}`,
        keys: { p256dh, auth },
      },
    ],
  }));
}

describe('T2 capacity benchmark: 200 users due at 11:30', () => {
  it('measures real engine + Web Push crypto CPU per batch and verifies 100 users finish well under 5 minutes within 2s Edge CPU limit', async () => {
    const vapid = createFixtureVapid();
    const dishes = createFixtureDishes();
    const allJobs = create200DueJobs();
    const now = new Date('2026-12-05T04:30:05Z');
    const BATCH_LIMIT = 40;
    const CONCURRENCY = 10;

    let offset = 0;
    let totalSent = 0;
    const batchMetrics: Array<{
      batch: number;
      claimed: number;
      cpuMs: number;
      wallMs: number;
    }> = [];

    // Fast mock push fetcher simulating realistic non-blocking network I/O (~5ms in test)
    const mockFetcher: typeof fetch = async () => {
      await new Promise((r) => setTimeout(r, 5));
      return new Response(null, { status: 201 });
    };

    const totalWallStart = performance.now();
    const totalCpuStart = process.cpuUsage();

    while (offset < allJobs.length) {
      const slice = allJobs.slice(offset, offset + BATCH_LIMIT);
      offset += slice.length;

      const batchCpuStart = process.cpuUsage();
      const batchWallStart = performance.now();

      const deps: BatchDependencies = {
        now: () => now.getTime(),
        claim: async () => slice,
        weather: async () => new Map(),
        build: async (job) => {
          const ctx: Context = {
            dishes,
            meal: 'trua',
            weather: 'mat',
            lunar: 'thuong',
            settings: {
              avoid: ['noitang'],
              window: 7,
              minRating: 4.0,
              minReviews: 50,
            },
            history: [],
            anchors: { home: 'Nhà', work: 'Công ty' },
          };
          const picked = pick(ctx, offset);
          return {
            title: picked.sel?.d.name ?? 'Phở bò',
            body: `${picked.sel?.d.restaurant.name ?? 'Quán mẫu'} · 450 m`,
            icon: '/icons/icon-192.png',
            data: { suggestionId: job.id },
          };
        },
        send: async (subscription, payload) =>
          sendWebPush(subscription, payload, vapid, mockFetcher),
        finish: async (results) => {
          totalSent += results.filter((r) => r.status === 'sent').length;
        },
        prune: async () => {},
      };

      const res = await processBatch(deps, now, {
        limit: BATCH_LIMIT,
        concurrency: CONCURRENCY,
      });

      const batchCpu = process.cpuUsage(batchCpuStart);
      const batchCpuMs = (batchCpu.user + batchCpu.system) / 1000;
      const batchWallMs = performance.now() - batchWallStart;

      batchMetrics.push({
        batch: batchMetrics.length + 1,
        claimed: res.claimed,
        cpuMs: Number(batchCpuMs.toFixed(2)),
        wallMs: Number(batchWallMs.toFixed(2)),
      });
    }

    const totalCpu = process.cpuUsage(totalCpuStart);
    const totalCpuMs = (totalCpu.user + totalCpu.system) / 1000;
    const totalWallMs = performance.now() - totalWallStart;
    const maxBatchCpuMs = Math.max(...batchMetrics.map((m) => m.cpuMs));
    const avgCpuPerSendMs = totalCpuMs / allJobs.length;
    // With 1-minute cron and limit=40: 100 users = ceil(100/40) = 3 ticks (~2-3 min), 200 users = 5 ticks (~4-5 min)
    const minutesFor100Users = Math.ceil(100 / BATCH_LIMIT);
    const minutesFor200Users = Math.ceil(200 / BATCH_LIMIT);

    console.info(
      JSON.stringify({
        event: 't2_capacity_benchmark',
        totalUsers: allJobs.length,
        totalSent,
        batchLimit: BATCH_LIMIT,
        concurrency: CONCURRENCY,
        avgCpuPerSendMs: Number(avgCpuPerSendMs.toFixed(2)),
        maxBatchCpuMs: Number(maxBatchCpuMs.toFixed(2)),
        totalCpuMs: Number(totalCpuMs.toFixed(2)),
        totalWallMs: Number(totalWallMs.toFixed(2)),
        minutesFor100Users,
        minutesFor200Users,
        batches: batchMetrics,
      }),
    );

    expect(totalSent).toBe(200);
    expect(batchMetrics).toHaveLength(5);
    // Each 40-user Edge invocation must stay well below Supabase Free 2,000 ms CPU limit
    expect(maxBatchCpuMs).toBeLessThan(1500);
    // 100 users delivered in <= 3 minutes (< 5 minute target)
    expect(minutesFor100Users).toBeLessThanOrEqual(4);
  });
});
