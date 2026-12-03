import {
  DEFAULT_SETTINGS_BUNDLE,
  roundCoord3,
  type AnchorRecord,
  type SettingsBundle,
  type SettingsRepository,
  type SettingsStorageMode,
} from './settings-contract';

export const SETTINGS_STORAGE_KEY = 'angiday.user_settings.v1';

export function isRemoteSettingsEnabled(): boolean {
  return process.env.NEXT_PUBLIC_USE_REMOTE_SETTINGS === 'true';
}

export function clearLegacyLocalSettings(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(SETTINGS_STORAGE_KEY);
  } catch {
    // Ignore storage errors in restricted/private mode.
  }
}

export function sanitizeBundle(bundle: SettingsBundle): SettingsBundle {
  const consent = Boolean(bundle.settings.locationConsentGranted);
  const sanitizedAnchors: AnchorRecord[] = bundle.anchors.map((anchor) => ({
    ...anchor,
    label: anchor.label.trim() || (anchor.key === 'home' ? 'Nhà' : 'Công ty'),
    address: anchor.address.trim(),
    lat:
      consent && typeof anchor.lat === 'number'
        ? roundCoord3(anchor.lat)
        : null,
    lng:
      consent && typeof anchor.lng === 'number'
        ? roundCoord3(anchor.lng)
        : null,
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
      themePrefs: bundle.settings.themePrefs
        ? { ...bundle.settings.themePrefs }
        : DEFAULT_SETTINGS_BUNDLE.settings.themePrefs
          ? { ...DEFAULT_SETTINGS_BUNDLE.settings.themePrefs }
          : undefined,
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
      themePrefs: DEFAULT_SETTINGS_BUNDLE.settings.themePrefs
        ? { ...DEFAULT_SETTINGS_BUNDLE.settings.themePrefs }
        : undefined,
    },
    anchors: DEFAULT_SETTINGS_BUNDLE.anchors.map((a) => ({ ...a })),
  };
}

function mergeWithDefaults(partial: Partial<SettingsBundle>): SettingsBundle {
  const defaults = cloneDefaults();
  return sanitizeBundle({
    settings: {
      ...defaults.settings,
      ...(partial.settings ?? {}),
      mealTimes: {
        ...defaults.settings.mealTimes,
        ...(partial.settings?.mealTimes ?? {}),
      },
      themePrefs: {
        ...(defaults.settings.themePrefs ?? {
          themeId: 'aurora',
          layout: 'big',
          blurPx: 18,
          radiusPx: 22,
        }),
        ...(partial.settings?.themePrefs ?? {}),
      },
    },
    anchors:
      Array.isArray(partial.anchors) && partial.anchors.length > 0
        ? partial.anchors
        : defaults.anchors,
  });
}

function loadFromLocal(): SettingsBundle {
  if (typeof window === 'undefined') return cloneDefaults();
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return cloneDefaults();
    const parsed = JSON.parse(raw) as Partial<SettingsBundle>;
    if (!parsed.settings || !Array.isArray(parsed.anchors)) {
      return cloneDefaults();
    }
    return mergeWithDefaults(parsed);
  } catch {
    return cloneDefaults();
  }
}

function saveToLocal(bundle: SettingsBundle): SettingsBundle {
  const clean = sanitizeBundle(bundle);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(clean));
    } catch {
      // Ignore storage quota errors in restricted/private mode.
    }
  }
  return clean;
}

/**
 * Factory switching between `'local'` (`localStorage` stub) and `'remote'` (C2.2 API)
 * behind a single mode flag. When `'remote'` is active, legacy `localStorage` data is
 * automatically cleared on load and save.
 */
export function createSettingsRepository(
  mode: SettingsStorageMode = isRemoteSettingsEnabled() ? 'remote' : 'local',
  fetchImpl: typeof fetch = fetch,
): SettingsRepository {
  if (mode === 'local') {
    return {
      mode: 'local',
      load: loadFromLocal,
      save: saveToLocal,
      async loadAsync() {
        return loadFromLocal();
      },
      async saveAsync(bundle: SettingsBundle) {
        return saveToLocal(bundle);
      },
      clear: clearLegacyLocalSettings,
    };
  }

  return {
    mode: 'remote',
    load: cloneDefaults,
    save: sanitizeBundle,
    async loadAsync(): Promise<SettingsBundle> {
      clearLegacyLocalSettings();
      const [settingsRes, anchorsRes] = await Promise.all([
        fetchImpl('/api/settings', {
          method: 'GET',
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
        }),
        fetchImpl('/api/anchors', {
          method: 'GET',
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
        }),
      ]);

      if (!settingsRes.ok) {
        throw new Error(`Settings API HTTP ${settingsRes.status}`);
      }
      if (!anchorsRes.ok) {
        throw new Error(`Anchors API HTTP ${anchorsRes.status}`);
      }

      const settingsPayload = (await settingsRes.json()) as {
        settings?: Partial<SettingsBundle['settings']>;
      };
      const anchorsPayload = (await anchorsRes.json()) as {
        anchors?: AnchorRecord[];
      };

      return mergeWithDefaults({
        settings: settingsPayload.settings as SettingsBundle['settings'],
        anchors: anchorsPayload.anchors,
      });
    },
    async saveAsync(bundle: SettingsBundle): Promise<SettingsBundle> {
      const clean = sanitizeBundle(bundle);
      clearLegacyLocalSettings();

      const [settingsRes, anchorsRes] = await Promise.all([
        fetchImpl('/api/settings', {
          method: 'PUT',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({ settings: clean.settings }),
        }),
        fetchImpl('/api/anchors', {
          method: 'PUT',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({ anchors: clean.anchors }),
        }),
      ]);

      if (!settingsRes.ok) {
        throw new Error(`Settings save HTTP ${settingsRes.status}`);
      }
      if (!anchorsRes.ok) {
        throw new Error(`Anchors save HTTP ${anchorsRes.status}`);
      }

      return clean;
    },
    clear: clearLegacyLocalSettings,
  };
}

export const settingsRepository: SettingsRepository =
  createSettingsRepository();

/** Backward-compatible alias until A4.2 flips the default flag after C2.2 merges. */
export const localSettingsRepository: SettingsRepository = settingsRepository;
