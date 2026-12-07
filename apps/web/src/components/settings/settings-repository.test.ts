import { describe, expect, it, vi } from 'vitest';
import {
  HCMC_VIEWBOX,
  buildNominatimQuery,
  parseNominatimResults,
  searchNominatim,
} from './nominatim';
import {
  DEFAULT_SETTINGS_BUNDLE,
  SettingsApiError,
  roundCoord3,
} from './settings-contract';
import {
  createSettingsRepository,
  formatAnchorCoordSummary,
  hasReadyMealAnchors,
  isRemoteSettingsEnabled,
  resolveDefaultMealAnchors,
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

  it('scopes Nominatim queries to TP.HCM with viewbox, bounded=1, and referrerPolicy', async () => {
    expect(buildNominatimQuery('123 Nguyễn Huệ, Quận 1')).toBe(
      '123 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh',
    );
    expect(buildNominatimQuery('Chợ Bến Thành, TP.HCM')).toBe(
      'Chợ Bến Thành, TP.HCM',
    );
    expect(buildNominatimQuery('Quận 3, Hồ Chí Minh')).toBe(
      'Quận 3, Hồ Chí Minh',
    );

    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify([
          {
            place_id: 77,
            display_name: '123 Nguyễn Huệ, Quận 1, TP.HCM',
            lat: '10.7745',
            lon: '106.7034',
          },
        ]),
        { status: 200 },
      ),
    );
    const results = await searchNominatim('123 Nguyễn Huệ', fetchMock);
    expect(results).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [rawUrl, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    const parsedUrl = new URL(rawUrl);
    expect(parsedUrl.searchParams.get('q')).toBe(
      '123 Nguyễn Huệ, TP. Hồ Chí Minh',
    );
    expect(parsedUrl.searchParams.get('viewbox')).toBe(HCMC_VIEWBOX);
    expect(parsedUrl.searchParams.get('bounded')).toBe('1');
    expect(parsedUrl.searchParams.get('countrycodes')).toBe('vn');
    expect(init.referrerPolicy).toBe('strict-origin-when-cross-origin');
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

  it('I1: auto-assigns single anchor with coords (or home when both exist) to all 3 meals when mealAnchors is empty', async () => {
    const putCalls: Array<{ url: string; body: unknown }> = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      putCalls.push({
        url: String(input),
        body: init?.body ? JSON.parse(String(init.body)) : null,
      });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });

    const repo = createSettingsRepository('remote', fetchMock);

    // Only work has coords -> all 3 meals auto-assigned to work
    const onlyWorkSaved = await repo.saveAsync({
      settings: {
        ...DEFAULT_SETTINGS_BUNDLE.settings,
        locationConsentGranted: true,
        onboardingCompleted: true,
      },
      anchors: [
        { key: 'home', label: 'Nhà', address: '', lat: null, lng: null },
        { key: 'work', label: 'Công ty', address: 'Quận 1', lat: 10.776, lng: 106.7 },
      ],
      mealAnchors: {},
    });
    expect(onlyWorkSaved.mealAnchors).toEqual({
      sang: 'work',
      trua: 'work',
      toi: 'work',
    });
    expect(putCalls.map((c) => c.url)).toEqual([
      '/api/settings',
      '/api/anchors',
      '/api/meal-anchors',
    ]);
    expect(putCalls[2]?.body).toEqual({
      mappings: { sang: 'work', trua: 'work', toi: 'work' },
    });

    // Both home & work have coords -> prefers home
    expect(
      resolveDefaultMealAnchors({
        settings: {
          ...DEFAULT_SETTINGS_BUNDLE.settings,
          locationConsentGranted: true,
        },
        anchors: [
          { key: 'home', label: 'Nhà', address: 'Q3', lat: 10.78, lng: 106.68 },
          { key: 'work', label: 'Công ty', address: 'Q1', lat: 10.77, lng: 106.7 },
        ],
        mealAnchors: {},
      }),
    ).toEqual({ sang: 'home', trua: 'home', toi: 'home' });
  });

  it('I1: rejects partial meal mappings when coords exist instead of silently succeeding', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    const repo = createSettingsRepository('remote', fetchMock);
    // Partial mapping rejected
    await expect(
      repo.saveAsync({
        settings: {
          ...DEFAULT_SETTINGS_BUNDLE.settings,
          locationConsentGranted: true,
        },
        anchors: [
          { key: 'home', label: 'Nhà', address: 'Q1', lat: 10.776, lng: 106.7 },
          { key: 'work', label: 'Công ty', address: '', lat: null, lng: null },
        ],
        mealAnchors: { sang: 'home' },
      }),
    ).rejects.toMatchObject({
      status: 409,
      code: 'anchor_missing',
    });

    // Mapping a meal to a coord-less anchor is also rejected instead of silently succeeding
    await expect(
      repo.saveAsync({
        settings: {
          ...DEFAULT_SETTINGS_BUNDLE.settings,
          locationConsentGranted: true,
        },
        anchors: [
          { key: 'home', label: 'Nhà', address: 'Q1', lat: 10.776, lng: 106.7 },
          { key: 'work', label: 'Công ty', address: '', lat: null, lng: null },
        ],
        mealAnchors: { sang: 'home', trua: 'work', toi: 'home' },
      }),
    ).rejects.toMatchObject({
      status: 409,
      code: 'anchor_missing',
    });
    expect(fetchMock).not.toHaveBeenCalled();

    // Clearing home coords and picking work re-defaults stale home mappings to work
    expect(
      resolveDefaultMealAnchors({
        settings: {
          ...DEFAULT_SETTINGS_BUNDLE.settings,
          locationConsentGranted: true,
        },
        anchors: [
          { key: 'home', label: 'Nhà', address: '', lat: null, lng: null },
          { key: 'work', label: 'Công ty', address: 'Q1', lat: 10.776, lng: 106.7 },
        ],
        mealAnchors: { sang: 'home', trua: 'home', toi: 'home' },
      }),
    ).toEqual({ sang: 'work', trua: 'work', toi: 'work' });

    // Revoking location consent with prior mealAnchors still saves cleanly without 409
    await expect(
      repo.saveAsync({
        settings: {
          ...DEFAULT_SETTINGS_BUNDLE.settings,
          locationConsentGranted: false,
        },
        anchors: [
          { key: 'home', label: 'Nhà', address: '', lat: null, lng: null },
          { key: 'work', label: 'Công ty', address: '', lat: null, lng: null },
        ],
        mealAnchors: { sang: 'home', trua: 'home', toi: 'home' },
      }),
    ).resolves.toBeDefined();
  });

  it('I1: evaluates hasReadyMealAnchors and formats per-anchor Step 4 summary accurately', () => {
    const anchors = [
      { key: 'home' as const, label: 'Nhà', address: 'Q1', lat: 10.776, lng: 106.7 },
      { key: 'work' as const, label: 'Công ty', address: '', lat: null, lng: null },
    ];
    expect(formatAnchorCoordSummary(anchors, true)).toBe(
      'Nhà đã lưu, Công ty chưa chọn',
    );
    expect(formatAnchorCoordSummary(anchors, false)).toBe(
      'Nhà chưa chọn, Công ty chưa chọn',
    );
    expect(
      hasReadyMealAnchors({
        settings: {
          ...DEFAULT_SETTINGS_BUNDLE.settings,
          locationConsentGranted: true,
        },
        anchors,
        mealAnchors: {},
      }),
    ).toBe(false);
    expect(
      hasReadyMealAnchors({
        settings: {
          ...DEFAULT_SETTINGS_BUNDLE.settings,
          locationConsentGranted: true,
        },
        anchors,
        mealAnchors: { sang: 'home', trua: 'work', toi: 'home' },
      }),
    ).toBe(false);
    expect(
      hasReadyMealAnchors({
        settings: {
          ...DEFAULT_SETTINGS_BUNDLE.settings,
          locationConsentGranted: true,
        },
        anchors,
        mealAnchors: { sang: 'home', trua: 'home', toi: 'home' },
      }),
    ).toBe(true);
  });
});
