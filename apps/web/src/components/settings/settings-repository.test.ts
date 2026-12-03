import { describe, expect, it } from 'vitest';
import { parseNominatimResults } from './nominatim';
import {
  DEFAULT_SETTINGS_BUNDLE,
  roundCoord3,
} from './settings-contract';
import { sanitizeBundle } from './settings-repository';

describe('settings privacy & Nominatim helpers (A2.1)', () => {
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
});
