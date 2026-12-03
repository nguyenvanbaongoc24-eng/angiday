import { describe, expect, it, vi } from 'vitest';
import { parseNominatimResults } from './nominatim';
import {
  DEFAULT_SETTINGS_BUNDLE,
  roundCoord3,
} from './settings-contract';
import {
  createSettingsRepository,
  sanitizeBundle,
} from './settings-repository';

describe('settings privacy, Nominatim & A4.2 remote switch', () => {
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
    });

    expect(clean.anchors[0]?.lat).toBe(10.774);
    expect(clean.anchors[0]?.lng).toBe(106.703);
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

  it('switches to remote C2.2 API mode cleanly via createSettingsRepository("remote")', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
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
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            anchors: [
              {
                key: 'home',
                label: 'Nhà Q3',
                address: 'Quận 3',
                lat: 10.781234,
                lng: 106.684999,
              },
            ],
          }),
          { status: 200 },
        ),
      );

    const repo = createSettingsRepository('remote', fetchMock);
    expect(repo.mode).toBe('remote');

    const loaded = await repo.loadAsync();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/settings',
      expect.objectContaining({ method: 'GET', credentials: 'same-origin' }),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/anchors',
      expect.objectContaining({ method: 'GET', credentials: 'same-origin' }),
    );
    expect(loaded.settings.avoid).toEqual(['vit']);
    expect(loaded.settings.themePrefs?.themeId).toBe('violet');
    expect(loaded.anchors[0]?.lat).toBe(10.781);
    expect(loaded.anchors[0]?.lng).toBe(106.685);

    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));

    const saved = await repo.saveAsync(loaded);
    expect(saved.anchors[0]?.lat).toBe(10.781);
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/settings',
      expect.objectContaining({ method: 'PUT', credentials: 'same-origin' }),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/anchors',
      expect.objectContaining({ method: 'PUT', credentials: 'same-origin' }),
    );
  });

  it('throws on non-OK responses in remote mode', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(new Response(null, { status: 200 }));

    const repo = createSettingsRepository('remote', fetchMock);
    await expect(repo.loadAsync()).rejects.toThrow('Settings API HTTP 503');
  });
});
