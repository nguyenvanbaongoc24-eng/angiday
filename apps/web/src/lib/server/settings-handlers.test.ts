import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SETTINGS_BUNDLE,
  type AnchorRecord,
  type UserSettingsRecord,
} from '../../components/settings/settings-contract';
import {
  MAX_SETTINGS_BODY_BYTES,
  createSettingsHandlers,
  resolveMealAnchors,
  roundCoord3,
  type AnchorsResponse,
  type SettingsStore,
} from './settings-handlers';

function createMemoryStore(
  initialSettings: UserSettingsRecord = DEFAULT_SETTINGS_BUNDLE.settings,
  initialAnchors: AnchorsResponse = {
    anchors: DEFAULT_SETTINGS_BUNDLE.anchors,
    mealAnchors: { sang: null, trua: null, toi: null },
  },
) {
  let settings = initialSettings;
  let anchorsRes = initialAnchors;
  const saveSettings = vi.fn(async (next: UserSettingsRecord) => {
    settings = next;
    return settings;
  });
  const saveAnchors = vi.fn(
    async (
      anchors: AnchorRecord[],
      mealAnchors?: Partial<Record<'sang' | 'trua' | 'toi', 'home' | 'work'>>,
    ) => {
      const storedKeys = new Set(
        anchors
          .filter((a) => a.lat !== null && a.lng !== null)
          .map((a) => a.key),
      );
      anchorsRes = {
        anchors,
        mealAnchors: resolveMealAnchors(storedKeys, mealAnchors),
      };
      return anchorsRes;
    },
  );
  const store: SettingsStore = {
    getSettings: vi.fn(async () => settings),
    saveSettings,
    getAnchors: vi.fn(async () => anchorsRes),
    saveAnchors,
  };
  return { store, saveSettings, saveAnchors };
}

function makeRequest(
  path: string,
  init: RequestInit & { origin?: string } = {},
): Request {
  const headers = new Headers(init.headers);
  if (init.origin) headers.set('origin', init.origin);
  return new Request(`https://app.angiday.test${path}`, {
    ...init,
    headers,
  });
}

describe('C2.2 settings and anchors API handlers', () => {
  it('rejects unauthenticated requests with 401 and Cache-Control: no-store', async () => {
    const { store } = createMemoryStore();
    const handlers = createSettingsHandlers({
      authenticate: async () => null,
      store: () => store,
    });

    for (const [fn, path, method] of [
      [handlers.getSettings, '/api/settings', 'GET'],
      [handlers.putSettings, '/api/settings', 'PUT'],
      [handlers.getAnchors, '/api/anchors', 'GET'],
      [handlers.putAnchors, '/api/anchors', 'PUT'],
    ] as const) {
      const res = await fn(makeRequest(path, { method }));
      expect(res.status).toBe(401);
      expect(res.headers.get('cache-control')).toBe('no-store');
    }
  });

  it('rejects mismatched Origin (403), non-JSON Content-Type (415), and oversized body (413)', async () => {
    const { store } = createMemoryStore();
    const handlers = createSettingsHandlers({
      authenticate: async () => ({ id: 'user-1' }),
      store: () => store,
    });

    const badOrigin = await handlers.putSettings(
      makeRequest('/api/settings', {
        method: 'PUT',
        origin: 'https://evil.example',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      }),
    );
    expect(badOrigin.status).toBe(403);

    const badType = await handlers.putAnchors(
      makeRequest('/api/anchors', {
        method: 'PUT',
        headers: { 'Content-Type': 'text/plain' },
        body: '{}',
      }),
    );
    expect(badType.status).toBe(415);

    const hugePayload = JSON.stringify({
      settings: {
        ...DEFAULT_SETTINGS_BUNDLE.settings,
        padding: 'x'.repeat(MAX_SETTINGS_BODY_BYTES + 256),
      },
    });
    const tooLarge = await handlers.putSettings(
      makeRequest('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: hugePayload,
      }),
    );
    expect(tooLarge.status).toBe(413);
  });

  it('validates settings with Zod and rejects unknown fields such as userId', async () => {
    const { store } = createMemoryStore();
    const handlers = createSettingsHandlers({
      authenticate: async () => ({ id: 'user-1' }),
      store: () => store,
    });

    const withUserId = await handlers.putSettings(
      makeRequest('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: 'other-user',
          settings: DEFAULT_SETTINGS_BUNDLE.settings,
        }),
      }),
    );
    expect(withUserId.status).toBe(400);

    const badRating = await handlers.putSettings(
      makeRequest('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          settings: { ...DEFAULT_SETTINGS_BUNDLE.settings, minRating: 5.5 },
        }),
      }),
    );
    expect(badRating.status).toBe(400);

    const badTheme = await handlers.putSettings(
      makeRequest('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          settings: {
            ...DEFAULT_SETTINGS_BUNDLE.settings,
            themePrefs: {
              themeId: 'neon-unknown',
              layout: 'big',
              blurPx: 18,
              radiusPx: 22,
            },
          },
        }),
      }),
    );
    expect(badTheme.status).toBe(400);
  });

  it('GET and PUT /api/settings persist valid settings including themePrefs', async () => {
    const { store, saveSettings } = createMemoryStore();
    const handlers = createSettingsHandlers({
      authenticate: async () => ({ id: 'user-1' }),
      store: () => store,
    });

    const nextSettings: UserSettingsRecord = {
      ...DEFAULT_SETTINGS_BUNDLE.settings,
      avoid: ['haisan', 'cay'],
      leadMinutes: 15,
      repeatWindowDays: 30,
      minRating: 4.3,
      locationConsentGranted: true,
      locationConsentUpdatedAt: '2026-12-03T06:00:00.000Z',
      onboardingCompleted: true,
      themePrefs: {
        themeId: 'sunset',
        layout: 'compact',
        blurPx: 14,
        radiusPx: 18,
      },
    };

    const putRes = await handlers.putSettings(
      makeRequest('/api/settings', {
        method: 'PUT',
        origin: 'https://app.angiday.test',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ settings: nextSettings }),
      }),
    );
    expect(putRes.status).toBe(200);
    expect(putRes.headers.get('cache-control')).toBe('no-store');
    expect(saveSettings).toHaveBeenCalledTimes(1);

    const getRes = await handlers.getSettings(makeRequest('/api/settings'));
    expect(getRes.status).toBe(200);
    const body = (await getRes.json()) as { settings: UserSettingsRecord };
    expect(body.settings.themePrefs?.themeId).toBe('sunset');
    expect(body.settings.minRating).toBe(4.3);
  });

  it('PUT /api/anchors rounds coordinates to 3 decimals, maps meal_anchors, and rejects partial coords', async () => {
    const { store, saveAnchors } = createMemoryStore();
    const handlers = createSettingsHandlers({
      authenticate: async () => ({ id: 'user-1' }),
      store: () => store,
    });

    const partial = await handlers.putAnchors(
      makeRequest('/api/anchors', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          anchors: [
            { key: 'home', label: 'Nhà', address: 'Q1', lat: 10.77689, lng: null },
          ],
        }),
      }),
    );
    expect(partial.status).toBe(400);

    const putRes = await handlers.putAnchors(
      makeRequest('/api/anchors', {
        method: 'PUT',
        origin: 'https://app.angiday.test',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          anchors: [
            {
              key: 'home',
              label: 'Nhà',
              address: 'Quận 3',
              lat: 10.782456,
              lng: 106.688123,
            },
            {
              key: 'work',
              label: 'Công ty',
              address: 'Quận 1',
              lat: 10.776891,
              lng: 106.700912,
            },
          ],
        }),
      }),
    );

    expect(putRes.status).toBe(200);
    expect(saveAnchors).toHaveBeenCalledWith(
      [
        { key: 'home', label: 'Nhà', address: 'Quận 3', lat: 10.782, lng: 106.688 },
        {
          key: 'work',
          label: 'Công ty',
          address: 'Quận 1',
          lat: 10.777,
          lng: 106.701,
        },
      ],
      undefined,
    );

    const body = (await putRes.json()) as AnchorsResponse;
    expect(body.mealAnchors).toEqual({ sang: 'home', trua: 'work', toi: 'home' });
    expect(roundCoord3(10.776891)).toBe(10.777);
  });

  it('resolveMealAnchors falls back cleanly when only one anchor is configured', () => {
    expect(resolveMealAnchors(new Set(['home']))).toEqual({
      sang: 'home',
      trua: 'home',
      toi: 'home',
    });
    expect(resolveMealAnchors(new Set(['work']))).toEqual({
      sang: 'work',
      trua: 'work',
      toi: 'work',
    });
    expect(resolveMealAnchors(new Set())).toEqual({
      sang: null,
      trua: null,
      toi: null,
    });
    expect(
      resolveMealAnchors(new Set(['home', 'work']), { toi: 'work' }),
    ).toEqual({
      sang: 'home',
      trua: 'work',
      toi: 'work',
    });
  });
});
