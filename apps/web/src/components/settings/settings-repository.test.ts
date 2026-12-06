import { describe, expect, it, vi } from 'vitest';
import { parseNominatimResults } from './nominatim';
import {
  DEFAULT_SETTINGS_BUNDLE,
  SettingsApiError,
  roundCoord3,
} from './settings-contract';
import {
  createSettingsRepository,
  isRemoteSettingsEnabled,
  sanitizeBundle,
} from './settings-repository';

describe('settings privacy, Nominatim & A4.2 remote API integration', () => {
  it('enables remote mode by default', () => {
    expect(isRemoteSettingsEnabled()).toBe(true);
    const repo = createSettingsRepository(undefined, vi.fn());
    expect(repo.mode).toBe('remote');
  });

  it('rounds coordinates to 3 decimal places', () => {
    expect(roundCoord3(10.776889)).toBe(10.777);
    expect(roundCoord3(106.700806)).toBe(106.701);
  });

  it('strips anchor coordinates when location consent is not granted', () => {
    const clean = sanitizeBundle({
      settings: {
        ...DEFAULT_SETTINGS_BUNDLE.settings,
        locationConsentGranted: false,
      },
      anchors: [
        {
          key: 'home',
          label: 'Nhà',
          address: 'Quận 1, TP.HCM',
          lat: 10.776889,
          lng: 106.700806,
        },
      ],
      mealAnchors: {},
    });

    expect(clean.anchors[0]?.lat).toBeNull();
    expect(clean.anchors[0]?.lng).toBeNull();
  });

  it('preserves rounded 3-decimal coordinates when location consent is granted', () => {
    const clean = sanitizeBundle({
      settings: {
        ...DEFAULT_SETTINGS_BUNDLE.settings,
        locationConsentGranted: true,
      },
      anchors: [
        {
          key: 'work',
          label: 'Công ty',
          address: 'Nguyễn Huệ, Quận 1',
          lat: 10.774432,
          lng: 106.703489,
        },
      ],
      mealAnchors: { sang: 'home', trua: 'work', toi: 'home' },
    });

    expect(clean.anchors[0]?.lat).toBe(10.774);
    expect(clean.anchors[0]?.lng).toBe(106.703);
    expect(clean.mealAnchors).toEqual({
      sang: 'home',
      trua: 'work',
      toi: 'home',
    });
  });

  it('parses Nominatim payloads and rounds lat/lng to 3 decimals', () => {
    const places = parseNominatimResults([
      {
        place_id: 123,
        display_name: 'Chợ Bến Thành, Quận 1, TP.HCM',
        lat: '10.7725412',
        lon: '106.6980214',
      },
      { place_id: 999, display_name: 'Invalid', lat: 'abc', lon: '106' },
    ]);

    expect(places).toEqual([
      {
        placeId: '123',
        displayName: 'Chợ Bến Thành, Quận 1, TP.HCM',
        lat: 10.773,
        lng: 106.698,
      },
    ]);
  });

  it('loads settings, anchors, and meal-anchors then saves strictly sequentially (settings -> anchors -> meal-anchors)', async () => {
    const order: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      order.push(`${method} ${url}`);

      if (method === 'GET' && url === '/api/settings') {
        return new Response(
          JSON.stringify({
            settings: {
              avoid: ['vit'],
              minRating: 4.3,
              locationConsentGranted: true,
              themePrefs: {
                themeId: 'violet',
                layout: 'compact',
                blurPx: 12,
                radiusPx: 18,
              },
            },
          }),
          { status: 200 },
        );
      }
      if (method === 'GET' && url === '/api/anchors') {
        return new Response(
          JSON.stringify({
            anchors: [
              {
                key: 'home',
                label: 'Nhà Q3',
                address: 'Quận 3',
                lat: 10.781234,
                lng: 106.684999,
              },
              {
                key: 'work',
                label: 'Văn phòng Q1',
                address: 'Quận 1',
                lat: 10.776891,
                lng: 106.700912,
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (method === 'GET' && url === '/api/meal-anchors') {
        return new Response(
          JSON.stringify({
            mappings: { sang: 'home', trua: 'work', toi: 'home' },
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });

    const repo = createSettingsRepository('remote', fetchMock);
    const loaded = await repo.loadAsync();

    expect(loaded.settings.avoid).toEqual(['vit']);
    expect(loaded.settings.themePrefs?.themeId).toBe('violet');
    expect(loaded.anchors[0]?.lat).toBe(10.781);
    expect(loaded.mealAnchors).toEqual({
      sang: 'home',
      trua: 'work',
      toi: 'home',
    });

    order.length = 0;
    await repo.saveAsync(loaded);

    expect(order).toEqual([
      'PUT /api/settings',
      'PUT /api/anchors',
      'PUT /api/meal-anchors',
    ]);
  });

  it('skips PUT /api/meal-anchors when meal choices are incomplete (no assumed defaults)', async () => {
    const urls: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      urls.push(String(input));
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });

    const repo = createSettingsRepository('remote', fetchMock);
    await repo.saveAsync({
      ...DEFAULT_SETTINGS_BUNDLE,
      mealAnchors: { sang: 'home' },
    });

    expect(urls).toEqual(['/api/settings', '/api/anchors']);
  });

  it('surfaces 409 settings_conflict and anchor_missing as typed SettingsApiError', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            code: 'settings_conflict',
            error: 'Cần đồng ý vị trí và chọn điểm neo hợp lệ.',
          }),
          { status: 409 },
        ),
      );

    const repo = createSettingsRepository('remote', fetchMock);
    let caught: unknown;
    try {
      await repo.saveAsync(DEFAULT_SETTINGS_BUNDLE);
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(SettingsApiError);
    expect((caught as SettingsApiError).status).toBe(409);
    expect((caught as SettingsApiError).code).toBe('settings_conflict');
  });

  it('saveThemePrefsAsync writes only PUT /api/settings with integer blurPx and radiusPx', async () => {
    const calls: Array<{ url: string; body: string }> = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(input), body: String(init?.body ?? '') });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });

    const repo = createSettingsRepository('remote', fetchMock);
    await repo.saveThemePrefsAsync(
      { themeId: 'sunset', layout: 'compact', blurPx: 14.6, radiusPx: 21.2 },
      DEFAULT_SETTINGS_BUNDLE.settings,
    );

    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe('/api/settings');
    const parsed = JSON.parse(calls[0]!.body) as {
      settings: { themePrefs: { blurPx: number; radiusPx: number; themeId: string } };
    };
    expect(parsed.settings.themePrefs).toEqual({
      themeId: 'sunset',
      layout: 'compact',
      blurPx: 15,
      radiusPx: 21,
    });
  });

  it('loads and persists quietMode alongside themePrefs via GET/PUT /api/settings', async () => {
    const putBodies: Array<Record<string, unknown>> = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (method === 'GET' && url === '/api/settings') {
        return new Response(
          JSON.stringify({
            settings: {
              quietMode: true,
              themePrefs: {
                themeId: 'mono',
                layout: 'compact',
                blurPx: 8,
                radiusPx: 16,
              },
            },
          }),
          { status: 200 },
        );
      }
      if (method === 'GET' && url === '/api/anchors') {
        return new Response(JSON.stringify({ anchors: [] }), { status: 200 });
      }
      if (method === 'GET' && url === '/api/meal-anchors') {
        return new Response(JSON.stringify({ mappings: {} }), { status: 200 });
      }
      if (method === 'PUT' && url === '/api/settings') {
        putBodies.push(JSON.parse(String(init?.body ?? '{}')));
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });

    const repo = createSettingsRepository('remote', fetchMock);
    const loaded = await repo.loadAsync();
    expect(loaded.settings.quietMode).toBe(true);
    expect(loaded.settings.themePrefs?.themeId).toBe('mono');

    await repo.saveAsync({
      ...loaded,
      settings: {
        ...loaded.settings,
        quietMode: false,
        themePrefs: { themeId: 'violet', layout: 'big', blurPx: 20, radiusPx: 24 },
      },
    });

    expect(putBodies).toHaveLength(1);
    const savedSettings = putBodies[0]?.settings as Record<string, unknown>;
    expect(savedSettings.quietMode).toBe(false);
    expect(savedSettings.themePrefs).toEqual({
      themeId: 'violet',
      layout: 'big',
      blurPx: 20,
      radiusPx: 24,
    });

    const omitted = sanitizeBundle({
      ...DEFAULT_SETTINGS_BUNDLE,
      settings: { ...DEFAULT_SETTINGS_BUNDLE.settings, quietMode: undefined },
    });
    expect('quietMode' in omitted.settings).toBe(false);
  });
});
