import {
  DEFAULT_SETTINGS_BUNDLE,
  roundCoord3,
  type AnchorRecord,
  type SettingsBundle,
  type SettingsRepository,
} from './settings-contract';

export const SETTINGS_STORAGE_KEY = 'angiday.user_settings.v1';

export function sanitizeBundle(bundle: SettingsBundle): SettingsBundle {
  const consent = Boolean(bundle.settings.locationConsentGranted);
  const sanitizedAnchors: AnchorRecord[] = bundle.anchors.map((anchor) => ({
    ...anchor,
    label: anchor.label.trim() || (anchor.key === 'home' ? 'Nhà' : 'Công ty'),
    address: anchor.address.trim(),
    lat: consent && typeof anchor.lat === 'number' ? roundCoord3(anchor.lat) : null,
    lng: consent && typeof anchor.lng === 'number' ? roundCoord3(anchor.lng) : null,
  }));

  const clampedRating = Math.min(
    4.8,
    Math.max(3.5, Math.round(bundle.settings.minRating * 10) / 10),
  );

  return {
    settings: {
      ...bundle.settings,
      minRating: clampedRating,
      locationConsentGranted: consent,
    },
    anchors: sanitizedAnchors,
  };
}

function cloneDefaults(): SettingsBundle {
  return {
    settings: {
      ...DEFAULT_SETTINGS_BUNDLE.settings,
      avoid: [...DEFAULT_SETTINGS_BUNDLE.settings.avoid],
      mealTimes: { ...DEFAULT_SETTINGS_BUNDLE.settings.mealTimes },
    },
    anchors: DEFAULT_SETTINGS_BUNDLE.anchors.map((a) => ({ ...a })),
  };
}

/**
 * LocalStorage stub implementing `SettingsRepository`.
 * TODO(C2.2): Replace with authenticated fetch calls to C2.2 CRUD endpoints.
 */
export const localSettingsRepository: SettingsRepository = {
  load(): SettingsBundle {
    if (typeof window === 'undefined') return cloneDefaults();
    try {
      const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (!raw) return cloneDefaults();
      const parsed = JSON.parse(raw) as Partial<SettingsBundle>;
      if (!parsed.settings || !Array.isArray(parsed.anchors)) {
        return cloneDefaults();
      }
      const defaults = cloneDefaults();
      return sanitizeBundle({
        settings: {
          ...defaults.settings,
          ...parsed.settings,
          mealTimes: {
            ...defaults.settings.mealTimes,
            ...(parsed.settings.mealTimes ?? {}),
          },
        },
        anchors:
          parsed.anchors.length > 0 ? parsed.anchors : defaults.anchors,
      });
    } catch {
      return cloneDefaults();
    }
  },

  save(bundle: SettingsBundle): SettingsBundle {
    const clean = sanitizeBundle(bundle);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(clean));
      } catch {
        // Ignore storage quota errors in restricted/private mode.
      }
    }
    return clean;
  },

  clear(): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.removeItem(SETTINGS_STORAGE_KEY);
    } catch {
      // Ignore storage errors.
    }
  },
};
