import {
  DEFAULT_LOCKSCREEN_PREFS,
  type LockscreenPreferences,
} from '../../theme/lockscreen';
import {
  DEFAULT_SETTINGS_BUNDLE,
  SettingsApiError,
  roundCoord3,
  type AnchorKey,
  type AnchorRecord,
  type MealAnchorMappings,
  type SettingsBundle,
  type SettingsRepository,
  type SettingsStorageMode,
  type UserSettingsRecord,
} from './settings-contract';

export const SETTINGS_STORAGE_KEY = 'angiday.user_settings.v1';

/**
 * Remote C2.2 API mode is enabled by default now that C2.2 is merged on `main`.
 * Set `NEXT_PUBLIC_USE_REMOTE_SETTINGS=false` only if explicitly reverting to local stub.
 */
export function isRemoteSettingsEnabled(): boolean {
  return process.env.NEXT_PUBLIC_USE_REMOTE_SETTINGS !== 'false';
}

export function clearLegacyLocalSettings(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(SETTINGS_STORAGE_KEY);
  } catch {
    // Ignore storage errors in restricted/private mode.
  }
}

function sanitizeThemePrefs(
  prefs?: LockscreenPreferences,
): LockscreenPreferences {
  const base = prefs ?? DEFAULT_LOCKSCREEN_PREFS;
  return {
    themeId: base.themeId,
    layout: base.layout,
    blurPx: Math.min(40, Math.max(0, Math.round(base.blurPx))),
    radiusPx: Math.min(40, Math.max(0, Math.round(base.radiusPx))),
  };
}

function sanitizeMealAnchors(
  mappings?: MealAnchorMappings,
): MealAnchorMappings {
  const clean: MealAnchorMappings = {};
  if (!mappings) return clean;
  for (const meal of ['sang', 'trua', 'toi'] as const) {
    const key = mappings[meal];
    if (key === 'home' || key === 'work') {
      clean[meal] = key;
    }
  }
  return clean;
}

export function sanitizeBundle(bundle: SettingsBundle): SettingsBundle {
  const consent = Boolean(bundle.settings.locationConsentGranted);
  const sanitizedAnchors: AnchorRecord[] = bundle.anchors.map((anchor) => {
    const hasPairedCoords =
      consent &&
      typeof anchor.lat === 'number' &&
      Number.isFinite(anchor.lat) &&
      typeof anchor.lng === 'number' &&
      Number.isFinite(anchor.lng);
    return {
      ...anchor,
      label:
        anchor.label.trim() || (anchor.key === 'home' ? 'Nhà' : 'Công ty'),
      address: anchor.address.trim(),
      lat: hasPairedCoords ? roundCoord3(anchor.lat!) : null,
      lng: hasPairedCoords ? roundCoord3(anchor.lng!) : null,
    };
  });

  const clampedRating = Number(
    Math.min(
      4.8,
      Math.max(3.5, Math.round(bundle.settings.minRating * 10) / 10),
    ).toFixed(1),
  );

  const { quietMode, ...restSettings } = bundle.settings;

  return {
    settings: {
      ...restSettings,
      minRating: clampedRating,
      locationConsentGranted: consent,
      locationConsentUpdatedAt: bundle.settings.locationConsentUpdatedAt ?? null,
      ...(quietMode === undefined ? {} : { quietMode: Boolean(quietMode) }),
      themePrefs: sanitizeThemePrefs(bundle.settings.themePrefs),
    },
    anchors: sanitizedAnchors,
    mealAnchors: sanitizeMealAnchors(bundle.mealAnchors),
  };
}

function cloneDefaults(): SettingsBundle {
  return {
    settings: {
      ...DEFAULT_SETTINGS_BUNDLE.settings,
      avoid: [...DEFAULT_SETTINGS_BUNDLE.settings.avoid],
      mealTimes: { ...DEFAULT_SETTINGS_BUNDLE.settings.mealTimes },
      themePrefs: { ...DEFAULT_LOCKSCREEN_PREFS },
    },
    anchors: DEFAULT_SETTINGS_BUNDLE.anchors.map((a) => ({ ...a })),
    mealAnchors: {},
  };
}

function mergeAnchors(incoming?: AnchorRecord[]): AnchorRecord[] {
  const defaults = DEFAULT_SETTINGS_BUNDLE.anchors.map((a) => ({ ...a }));
  if (!Array.isArray(incoming) || incoming.length === 0) return defaults;
  return defaults.map((fallback) => {
    const match = incoming.find((a) => a.key === fallback.key);
    return match ? { ...fallback, ...match } : fallback;
  });
}

function mergeWithDefaults(
  partial: Partial<SettingsBundle>,
): SettingsBundle {
  const defaults = cloneDefaults();
  return sanitizeBundle({
    settings: {
      ...defaults.settings,
      ...(partial.settings ?? {}),
      mealTimes: {
        ...defaults.settings.mealTimes,
        ...(partial.settings?.mealTimes ?? {}),
      },
      quietMode: Boolean(
        partial.settings?.quietMode ?? defaults.settings.quietMode ?? false,
      ),
      themePrefs: sanitizeThemePrefs({
        ...DEFAULT_LOCKSCREEN_PREFS,
        ...(partial.settings?.themePrefs ?? {}),
      }),
    },
    anchors: mergeAnchors(partial.anchors),
    mealAnchors: sanitizeMealAnchors(partial.mealAnchors),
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

async function toSettingsApiError(
  res: Response,
  fallbackMessage: string,
): Promise<SettingsApiError> {
  try {
    const payload = (await res.json()) as {
      error?: string;
      code?: string;
    };
    return new SettingsApiError(
      res.status,
      payload.error || fallbackMessage,
      payload.code,
    );
  } catch {
    return new SettingsApiError(res.status, fallbackMessage);
  }
}

function isCompleteMealMappings(
  mappings: MealAnchorMappings,
): mappings is Record<'sang' | 'trua' | 'toi', AnchorKey> {
  return (
    (mappings.sang === 'home' || mappings.sang === 'work') &&
    (mappings.trua === 'home' || mappings.trua === 'work') &&
    (mappings.toi === 'home' || mappings.toi === 'work')
  );
}

export function getAnchorsWithCoords(
  anchors: readonly AnchorRecord[],
  consentGranted: boolean,
): AnchorRecord[] {
  if (!consentGranted) return [];
  return anchors.filter(
    (a) =>
      typeof a.lat === 'number' &&
      Number.isFinite(a.lat) &&
      typeof a.lng === 'number' &&
      Number.isFinite(a.lng),
  );
}

export function resolveDefaultMealAnchors(
  bundle: Pick<SettingsBundle, 'settings' | 'anchors' | 'mealAnchors'>,
): MealAnchorMappings {
  const clean = sanitizeMealAnchors(bundle.mealAnchors);
  const withCoords = getAnchorsWithCoords(
    bundle.anchors,
    bundle.settings.locationConsentGranted,
  );
  if (withCoords.length === 0) return clean;
  const coordKeys = new Set<AnchorKey>(withCoords.map((a) => a.key));
  const hasAnyValidMeal = (['sang', 'trua', 'toi'] as const).some((m) => {
    const k = clean[m];
    return Boolean(k && coordKeys.has(k));
  });
  if (hasAnyValidMeal) return clean;
  const preferred: AnchorKey =
    withCoords.length === 1
      ? withCoords[0]!.key
      : withCoords.some((a) => a.key === 'home')
        ? 'home'
        : withCoords[0]!.key;
  return { sang: preferred, trua: preferred, toi: preferred };
}

export function hasReadyMealAnchors(
  bundle: Pick<SettingsBundle, 'settings' | 'anchors' | 'mealAnchors'>,
): boolean {
  const withCoords = getAnchorsWithCoords(
    bundle.anchors,
    bundle.settings.locationConsentGranted,
  );
  if (withCoords.length === 0) return false;
  const coordKeys = new Set<AnchorKey>(withCoords.map((a) => a.key));
  const clean = sanitizeMealAnchors(bundle.mealAnchors);
  if (!isCompleteMealMappings(clean)) return false;
  return (
    coordKeys.has(clean.sang) &&
    coordKeys.has(clean.trua) &&
    coordKeys.has(clean.toi)
  );
}

export function formatAnchorCoordSummary(
  anchors: readonly AnchorRecord[],
  consentGranted: boolean,
): string {
  const home =
    anchors.find((a) => a.key === 'home') ?? DEFAULT_SETTINGS_BUNDLE.anchors[0]!;
  const work =
    anchors.find((a) => a.key === 'work') ?? DEFAULT_SETTINGS_BUNDLE.anchors[1]!;
  const homeHas = consentGranted && home.lat !== null && home.lng !== null;
  const workHas = consentGranted && work.lat !== null && work.lng !== null;
  const homeLabel = home.label.trim() || 'Nhà';
  const workLabel = work.label.trim() || 'Công ty';
  return `${homeLabel} ${homeHas ? 'đã lưu' : 'chưa chọn'}, ${workLabel} ${workHas ? 'đã lưu' : 'chưa chọn'}`;
}

/**
 * Factory switching between `'local'` (`localStorage` stub) and `'remote'` (C2.2 API).
 * In `'remote'` mode:
 * - Legacy `localStorage` data is automatically cleared on load and save.
 * - `saveAsync` writes strictly in order: `PUT /api/settings` -> `PUT /api/anchors` -> `PUT /api/meal-anchors`.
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
      async saveThemePrefsAsync(themePrefs: LockscreenPreferences) {
        const current = loadFromLocal();
        saveToLocal({
          ...current,
          settings: {
            ...current.settings,
            themePrefs: sanitizeThemePrefs(themePrefs),
          },
        });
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
      const [settingsRes, anchorsRes, mappingsRes] = await Promise.all([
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
        fetchImpl('/api/meal-anchors', {
          method: 'GET',
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
        }),
      ]);

      if (!settingsRes.ok) {
        throw await toSettingsApiError(
          settingsRes,
          'Không thể tải cài đặt cá nhân.',
        );
      }
      if (!anchorsRes.ok) {
        throw await toSettingsApiError(anchorsRes, 'Không thể tải điểm neo.');
      }
      if (!mappingsRes.ok) {
        throw await toSettingsApiError(
          mappingsRes,
          'Không thể tải cấu hình điểm neo theo bữa.',
        );
      }

      const settingsPayload = (await settingsRes.json()) as {
        settings?: Partial<UserSettingsRecord> | null;
      };
      const anchorsPayload = (await anchorsRes.json()) as {
        anchors?: AnchorRecord[];
      };
      const mappingsPayload = (await mappingsRes.json()) as {
        mappings?: MealAnchorMappings;
      };

      return mergeWithDefaults({
        settings: (settingsPayload.settings ?? undefined) as
          | UserSettingsRecord
          | undefined,
        anchors: anchorsPayload.anchors,
        mealAnchors: mappingsPayload.mappings,
      });
    },

    async saveAsync(bundle: SettingsBundle): Promise<SettingsBundle> {
      const sanitized = sanitizeBundle(bundle);
      const clean: SettingsBundle = {
        ...sanitized,
        mealAnchors: resolveDefaultMealAnchors(sanitized),
      };
      clearLegacyLocalSettings();

      const hasCoords =
        getAnchorsWithCoords(clean.anchors, clean.settings.locationConsentGranted)
          .length > 0;
      if (hasCoords && !hasReadyMealAnchors(clean)) {
        throw new SettingsApiError(
          409,
          'Cần chọn đủ 3 bữa với điểm neo đã có tọa độ để nhận gợi ý và thông báo đúng giờ.',
          'anchor_missing',
        );
      }

      // 1. Save settings first and await confirmation so location consent is stored
      //    before any anchor coordinates are submitted (C2.2 contract / Issue #31).
      const settingsRes = await fetchImpl('/api/settings', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ settings: clean.settings }),
      });
      if (!settingsRes.ok) {
        throw await toSettingsApiError(
          settingsRes,
          'Không thể lưu cài đặt cá nhân.',
        );
      }

      // 2. Save anchors after settings confirmation.
      const anchorsRes = await fetchImpl('/api/anchors', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ anchors: clean.anchors }),
      });
      if (!anchorsRes.ok) {
        throw await toSettingsApiError(anchorsRes, 'Không thể lưu điểm neo.');
      }

      // 3. Save meal-to-anchor mappings whenever all 3 meals are selected (auto-filled when >= 1 anchor has coords).
      if (isCompleteMealMappings(clean.mealAnchors)) {
        const mappingsRes = await fetchImpl('/api/meal-anchors', {
          method: 'PUT',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({ mappings: clean.mealAnchors }),
        });
        if (!mappingsRes.ok) {
          throw await toSettingsApiError(
            mappingsRes,
            'Không thể lưu điểm neo cho từng bữa ăn.',
          );
        }
      }

      return clean;
    },

    async saveThemePrefsAsync(
      themePrefs: LockscreenPreferences,
      currentSettings?: UserSettingsRecord,
    ): Promise<void> {
      clearLegacyLocalSettings();
      const base =
        currentSettings ?? (await this.loadAsync()).settings;
      const sanitized = sanitizeBundle({
        settings: { ...base, themePrefs },
        anchors: DEFAULT_SETTINGS_BUNDLE.anchors,
        mealAnchors: {},
      });
      const res = await fetchImpl('/api/settings', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ settings: sanitized.settings }),
      });
      if (!res.ok) {
        throw await toSettingsApiError(
          res,
          'Không thể lưu giao diện xem trước.',
        );
      }
    },

    clear: clearLegacyLocalSettings,
  };
}

export const settingsRepository: SettingsRepository =
  createSettingsRepository();

/** Backward-compatible alias pointing to the active settings repository. */
export const localSettingsRepository: SettingsRepository = settingsRepository;
