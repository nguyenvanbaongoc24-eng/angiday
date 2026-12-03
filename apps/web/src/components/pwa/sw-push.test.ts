import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

const SW_PATH = path.resolve(process.cwd(), 'apps/web/public/sw.js');

function loadServiceWorker() {
  const listeners = new Map<string, (event: unknown) => void>();
  const showNotification = vi.fn().mockResolvedValue(undefined);
  const openWindow = vi.fn().mockResolvedValue(undefined);
  const matchAll = vi.fn().mockResolvedValue([]);
  const skipWaiting = vi.fn().mockResolvedValue(undefined);
  const claim = vi.fn().mockResolvedValue(undefined);

  const selfMock = {
    location: { origin: 'https://angiday.test' },
    addEventListener: (type: string, fn: (event: unknown) => void) => {
      listeners.set(type, fn);
    },
    skipWaiting,
    registration: { showNotification },
    clients: { claim, matchAll, openWindow },
  };

  const code = fs.readFileSync(SW_PATH, 'utf8');
  vm.runInNewContext(code, {
    self: selfMock,
    fetch: vi.fn(),
    URL,
  });

  return { listeners, showNotification, openWindow, matchAll, skipWaiting, claim };
}

describe('service worker push & notificationclick handlers (Issue #19)', () => {
  it('preserves install and activate lifecycle handlers', async () => {
    const sw = loadServiceWorker();
    const waitInstall = vi.fn();
    sw.listeners.get('install')?.({ waitUntil: waitInstall });
    expect(sw.skipWaiting).toHaveBeenCalledTimes(1);

    const waitActivate = vi.fn();
    sw.listeners.get('activate')?.({ waitUntil: waitActivate });
    expect(sw.claim).toHaveBeenCalledTimes(1);
  });

  it('displays notification with sanitized icon and valid suggestionId on push', async () => {
    const sw = loadServiceWorker();
    let promise: Promise<unknown> | undefined;

    sw.listeners.get('push')?.({
      data: {
        json: () => ({
          title: 'Phở bò tái nạm',
          body: 'Phở Lệ · 280 m · Trời mưa ấm bụng',
          icon: '/icons/icon-192.png',
          data: { suggestionId: '550e8400-e29b-41d4-a716-446655440000' },
        }),
      },
      waitUntil: (p: Promise<unknown>) => {
        promise = p;
      },
    });
    await promise;

    expect(sw.showNotification).toHaveBeenCalledWith('Phở bò tái nạm', {
      body: 'Phở Lệ · 280 m · Trời mưa ấm bụng',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      data: { suggestionId: '550e8400-e29b-41d4-a716-446655440000' },
    });
  });

  it('rejects external icon URLs and invalid suggestionIds in push payload', async () => {
    const sw = loadServiceWorker();
    let promise: Promise<unknown> | undefined;

    sw.listeners.get('push')?.({
      data: {
        json: () => ({
          title: 'Bún riêu cua',
          body: 'Test',
          icon: 'https://evil.example/icon.png',
          data: { suggestionId: '../../evil' },
        }),
      },
      waitUntil: (p: Promise<unknown>) => {
        promise = p;
      },
    });
    await promise;

    expect(sw.showNotification).toHaveBeenCalledWith(
      'Bún riêu cua',
      expect.objectContaining({
        icon: '/icons/icon-192.png',
        data: { suggestionId: null },
      }),
    );

    // Tab/control-char icon bypass attempt falls back to default icon
    let pTab: Promise<unknown> | undefined;
    sw.listeners.get('push')?.({
      data: {
        json: () => ({
          title: 'Cơm tấm',
          body: 'Test',
          icon: '/\t/evil.example/icon.png',
        }),
      },
      waitUntil: (p: Promise<unknown>) => {
        pTab = p;
      },
    });
    await pTab;
    expect(sw.showNotification).toHaveBeenLastCalledWith(
      'Cơm tấm',
      expect.objectContaining({ icon: '/icons/icon-192.png' }),
    );
  });

  it('falls back to openWindow when client.navigate rejects on notificationclick', async () => {
    const sw = loadServiceWorker();
    sw.matchAll.mockResolvedValueOnce([
      {
        url: 'https://angiday.test/',
        navigate: vi.fn().mockRejectedValue(new Error('not navigable')),
        focus: vi.fn(),
      },
    ]);

    let p: Promise<unknown> | undefined;
    sw.listeners.get('notificationclick')?.({
      notification: {
        close: vi.fn(),
        data: { suggestionId: 'abc-123' },
      },
      waitUntil: (promise: Promise<unknown>) => {
        p = promise;
      },
    });
    await p;

    expect(sw.openWindow).toHaveBeenCalledWith('https://angiday.test/s/abc-123');
  });

  it('opens same-origin /s/{id} on notificationclick and falls back to / for invalid IDs', async () => {
    const sw = loadServiceWorker();
    const close = vi.fn();
    let p1: Promise<unknown> | undefined;

    sw.listeners.get('notificationclick')?.({
      notification: {
        close,
        data: { suggestionId: '550e8400-e29b-41d4-a716-446655440000' },
      },
      waitUntil: (p: Promise<unknown>) => {
        p1 = p;
      },
    });
    await p1;

    expect(close).toHaveBeenCalledTimes(1);
    expect(sw.openWindow).toHaveBeenCalledWith(
      'https://angiday.test/s/550e8400-e29b-41d4-a716-446655440000',
    );

    let p2: Promise<unknown> | undefined;
    sw.listeners.get('notificationclick')?.({
      notification: {
        close,
        data: { suggestionId: '//evil.example/phish' },
      },
      waitUntil: (p: Promise<unknown>) => {
        p2 = p;
      },
    });
    await p2;

    expect(sw.openWindow).toHaveBeenLastCalledWith('https://angiday.test/');
  });
});
