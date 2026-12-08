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

describe('service worker push & notificationclick handlers (Issue #19 + K1)', () => {
  it('preserves install and activate lifecycle handlers', async () => {
    const sw = loadServiceWorker();
    const waitInstall = vi.fn();
    sw.listeners.get('install')?.({ waitUntil: waitInstall });
    expect(sw.skipWaiting).toHaveBeenCalledTimes(1);

    const waitActivate = vi.fn();
    sw.listeners.get('activate')?.({ waitUntil: waitActivate });
    expect(sw.claim).toHaveBeenCalledTimes(1);
  });

  it('displays notification with sanitized icon, suggestionId, and same-origin url on push', async () => {
    const sw = loadServiceWorker();
    let promise: Promise<unknown> | undefined;

    sw.listeners.get('push')?.({
      data: {
        json: () => ({
          title: 'Phở bò tái nạm',
          body: 'Phở Lệ · 280 m · Trời mưa ấm bụng',
          icon: '/icons/icon-192.png',
          data: {
            suggestionId: '550e8400-e29b-41d4-a716-446655440000',
            url: '/s/550e8400-e29b-41d4-a716-446655440000',
          },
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
      data: {
        suggestionId: '550e8400-e29b-41d4-a716-446655440000',
        url: '/s/550e8400-e29b-41d4-a716-446655440000',
      },
    });
  });

  it('rejects external icon URLs, cross-origin url fields, and invalid suggestionIds in push payload', async () => {
    const sw = loadServiceWorker();
    let promise: Promise<unknown> | undefined;

    sw.listeners.get('push')?.({
      data: {
        json: () => ({
          title: 'Bún riêu cua',
          body: 'Test',
          icon: 'https://evil.example/icon.png',
          data: {
            suggestionId: '../../evil',
            url: 'https://evil.example/phish',
          },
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
        data: { suggestionId: null, url: '/' },
      }),
    );

    // Tab/control-char icon & protocol-relative URL bypass attempts fall back safely
    let pTab: Promise<unknown> | undefined;
    sw.listeners.get('push')?.({
      data: {
        json: () => ({
          title: 'Cơm tấm',
          body: 'Test',
          icon: '/\t/evil.example/icon.png',
          data: { url: '//evil.example/steal' },
        }),
      },
      waitUntil: (p: Promise<unknown>) => {
        pTab = p;
      },
    });
    await pTab;
    expect(sw.showNotification).toHaveBeenLastCalledWith(
      'Cơm tấm',
      expect.objectContaining({
        icon: '/icons/icon-192.png',
        data: { suggestionId: null, url: '/' },
      }),
    );
  });

  it('navigates and focuses existing same-origin client when app is open on another route', async () => {
    const sw = loadServiceWorker();
    const focusNavigated = vi.fn().mockResolvedValue(undefined);
    const navigate = vi.fn().mockResolvedValue({ focus: focusNavigated });
    sw.matchAll.mockResolvedValueOnce([
      {
        url: 'https://angiday.test/',
        navigate,
        focus: vi.fn(),
      },
    ]);

    let p: Promise<unknown> | undefined;
    sw.listeners.get('notificationclick')?.({
      notification: {
        close: vi.fn(),
        data: {
          suggestionId: 'abc-123',
          url: '/s/abc-123',
        },
      },
      waitUntil: (promise: Promise<unknown>) => {
        p = promise;
      },
    });
    await p;

    expect(navigate).toHaveBeenCalledWith('https://angiday.test/s/abc-123');
    expect(focusNavigated).toHaveBeenCalledTimes(1);
    expect(sw.openWindow).not.toHaveBeenCalled();
  });

  it('focuses existing client directly without reloading when already on target URL', async () => {
    const sw = loadServiceWorker();
    const focus = vi.fn().mockResolvedValue(undefined);
    const navigate = vi.fn();
    sw.matchAll.mockResolvedValueOnce([
      {
        url: 'https://angiday.test/s/abc-123',
        navigate,
        focus,
      },
    ]);

    let p: Promise<unknown> | undefined;
    sw.listeners.get('notificationclick')?.({
      notification: {
        close: vi.fn(),
        data: { url: '/s/abc-123' },
      },
      waitUntil: (promise: Promise<unknown>) => {
        p = promise;
      },
    });
    await p;

    expect(focus).toHaveBeenCalledTimes(1);
    expect(navigate).not.toHaveBeenCalled();
    expect(sw.openWindow).not.toHaveBeenCalled();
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
        data: { suggestionId: 'abc-123', url: '/s/abc-123' },
      },
      waitUntil: (promise: Promise<unknown>) => {
        p = promise;
      },
    });
    await p;

    expect(sw.openWindow).toHaveBeenCalledWith('https://angiday.test/s/abc-123');
  });

  it('opens same-origin url (/?s=... or /s/{id}) when app is closed and blocks external URLs', async () => {
    const sw = loadServiceWorker();
    const close = vi.fn();
    let p1: Promise<unknown> | undefined;

    sw.listeners.get('notificationclick')?.({
      notification: {
        close,
        data: {
          suggestionId: '550e8400-e29b-41d4-a716-446655440000',
          url: '/s/550e8400-e29b-41d4-a716-446655440000',
        },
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

    let pQuery: Promise<unknown> | undefined;
    sw.listeners.get('notificationclick')?.({
      notification: {
        close,
        data: { url: '/?s=550e8400-e29b-41d4-a716-446655440000' },
      },
      waitUntil: (p: Promise<unknown>) => {
        pQuery = p;
      },
    });
    await pQuery;
    expect(sw.openWindow).toHaveBeenLastCalledWith(
      'https://angiday.test/?s=550e8400-e29b-41d4-a716-446655440000',
    );

    let p2: Promise<unknown> | undefined;
    sw.listeners.get('notificationclick')?.({
      notification: {
        close,
        data: {
          url: 'https://evil.example/phish',
          suggestionId: '//evil.example/phish',
        },
      },
      waitUntil: (p: Promise<unknown>) => {
        p2 = p;
      },
    });
    await p2;

    expect(sw.openWindow).toHaveBeenLastCalledWith('https://angiday.test/');
  });
});
