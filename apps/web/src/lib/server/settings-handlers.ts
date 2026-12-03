import type { SupabaseClient } from '@supabase/supabase-js';
import type { AvoidTag, Meal } from '@angiday/engine';
import { z } from 'zod';
import {
  DEFAULT_SETTINGS_BUNDLE,
  type AnchorKey,
  type AnchorRecord,
  type LeadMinutes,
  type UserSettingsRecord,
} from '../../components/settings/settings-contract';
import {
  DEFAULT_LOCKSCREEN_PREFS,
  type LockscreenPreferences,
} from '../../theme/lockscreen';
import { authenticate } from './supabase';

export const MAX_SETTINGS_BODY_BYTES = 16 * 1024; // 16 KiB

const AVOID_TAGS = [
  'thitcho',
  'vit',
  'haisan',
  'cay',
  'noitang',
  'thitbo',
] as const satisfies readonly AvoidTag[];

const THEME_IDS = ['aurora', 'violet', 'glass', 'sunset', 'mono'] as const;
const LAYOUTS = ['big', 'compact'] as const;
const ANCHOR_KEYS = ['home', 'work'] as const satisfies readonly AnchorKey[];
const MEALS = ['sang', 'trua', 'toi'] as const satisfies readonly Meal[];
const HHMM_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export const ThemePrefsSchema = z
  .object({
    themeId: z.enum(THEME_IDS),
    layout: z.enum(LAYOUTS),
    blurPx: z.number().finite().min(0).max(40),
    radiusPx: z.number().finite().min(0).max(40),
  })
  .strict();

export const SettingsRecordSchema = z
  .object({
    avoid: z.array(z.enum(AVOID_TAGS)).max(AVOID_TAGS.length),
    mealTimes: z
      .object({
        sang: z.string().regex(HHMM_RE),
        trua: z.string().regex(HHMM_RE),
        toi: z.string().regex(HHMM_RE),
      })
      .strict(),
    leadMinutes: z.union([z.literal(15), z.literal(30), z.literal(45)]),
    repeatWindowDays: z.union([z.literal(7), z.literal(30)]),
    minRating: z.number().finite().min(3.5).max(4.8),
    locationConsentGranted: z.boolean(),
    locationConsentUpdatedAt: z
      .string()
      .datetime({ offset: true })
      .nullable()
      .optional()
      .default(null),
    onboardingCompleted: z.boolean().optional().default(false),
    themePrefs: ThemePrefsSchema.optional(),
  })
  .strict();

export const SettingsPutSchema = z
  .object({
    settings: SettingsRecordSchema,
  })
  .strict();

export const AnchorInputSchema = z
  .object({
    key: z.enum(ANCHOR_KEYS),
    label: z.string().trim().min(1).max(80),
    address: z.string().trim().max(300).optional().default(''),
    lat: z.number().finite().min(-90).max(90).nullable(),
    lng: z.number().finite().min(-180).max(180).nullable(),
  })
  .strict()
  .refine((a) => (a.lat === null) === (a.lng === null), {
    message: 'Tọa độ phải có cả vĩ độ và kinh độ, hoặc cùng để trống.',
  });

export const MealAnchorsInputSchema = z
  .object({
    sang: z.enum(ANCHOR_KEYS).optional(),
    trua: z.enum(ANCHOR_KEYS).optional(),
    toi: z.enum(ANCHOR_KEYS).optional(),
  })
  .strict();

export const AnchorsPutSchema = z
  .object({
    anchors: z.array(AnchorInputSchema).max(2),
    mealAnchors: MealAnchorsInputSchema.optional(),
  })
  .strict()
  .refine(
    (payload) => {
      const keys = payload.anchors.map((a) => a.key);
      return new Set(keys).size === keys.length;
    },
    { message: 'Khóa điểm neo không được trùng lặp.' },
  )
  .refine(
    (payload) => {
      const labels = payload.anchors
        .filter((a) => a.lat !== null && a.lng !== null)
        .map((a) => a.label.trim().toLowerCase());
      return new Set(labels).size === labels.length;
    },
    { message: 'Tên các điểm neo không được trùng nhau.' },
  );

export type MealAnchorMap = Record<Meal, AnchorKey | null>;

export interface AnchorsResponse {
  anchors: AnchorRecord[];
  mealAnchors: MealAnchorMap;
}

export interface SettingsStore {
  getSettings(): Promise<UserSettingsRecord>;
  saveSettings(settings: UserSettingsRecord): Promise<UserSettingsRecord>;
  getAnchors(): Promise<AnchorsResponse>;
  saveAnchors(
    anchors: AnchorRecord[],
    mealAnchors?: Partial<Record<Meal, AnchorKey>>,
  ): Promise<AnchorsResponse>;
}

export interface SettingsSession {
  id: string;
  client: SupabaseClient;
}

export function roundCoord3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function json(value: unknown, status = 200): Response {
  return Response.json(value, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

function defaultSettings(): UserSettingsRecord {
  return {
    ...DEFAULT_SETTINGS_BUNDLE.settings,
    avoid: [...DEFAULT_SETTINGS_BUNDLE.settings.avoid],
    mealTimes: { ...DEFAULT_SETTINGS_BUNDLE.settings.mealTimes },
    themePrefs: { ...DEFAULT_LOCKSCREEN_PREFS },
  };
}

function defaultAnchors(): AnchorRecord[] {
  return DEFAULT_SETTINGS_BUNDLE.anchors.map((a) => ({ ...a }));
}

function validateMutationHeaders(request: Request): Response | null {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) {
    return json({ error: 'Nguồn yêu cầu không hợp lệ.' }, 403);
  }
  const contentType = request.headers
    .get('content-type')
    ?.split(';', 1)[0]
    .trim()
    .toLowerCase();
  if (contentType !== 'application/json') {
    return json({ error: 'Yêu cầu phải dùng JSON.' }, 415);
  }
  const contentLength = request.headers.get('content-length');
  if (contentLength !== null) {
    const parsed = Number(contentLength);
    if (Number.isFinite(parsed) && parsed > MAX_SETTINGS_BODY_BYTES) {
      return json({ error: 'Nội dung yêu cầu quá lớn.' }, 413);
    }
  }
  return null;
}

async function readBoundedJson(
  request: Request,
): Promise<{ ok: true; data: unknown } | { ok: false; response: Response }> {
  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return { ok: false, response: json({ error: 'Dữ liệu JSON không hợp lệ.' }, 400) };
  }
  if (new TextEncoder().encode(raw).byteLength > MAX_SETTINGS_BODY_BYTES) {
    return {
      ok: false,
      response: json({ error: 'Nội dung yêu cầu quá lớn.' }, 413),
    };
  }
  try {
    return { ok: true, data: JSON.parse(raw) as unknown };
  } catch {
    return { ok: false, response: json({ error: 'Dữ liệu JSON không hợp lệ.' }, 400) };
  }
}

export function resolveMealAnchors(
  storedKeys: Set<AnchorKey>,
  requested?: Partial<Record<Meal, AnchorKey>>,
): MealAnchorMap {
  const fallback: AnchorKey | null = storedKeys.has('home')
    ? 'home'
    : storedKeys.has('work')
      ? 'work'
      : null;

  const preferred: Record<Meal, AnchorKey> = {
    sang: requested?.sang ?? 'home',
    trua: requested?.trua ?? 'work',
    toi: requested?.toi ?? 'home',
  };

  return {
    sang: storedKeys.has(preferred.sang) ? preferred.sang : fallback,
    trua: storedKeys.has(preferred.trua) ? preferred.trua : fallback,
    toi: storedKeys.has(preferred.toi) ? preferred.toi : fallback,
  };
}

interface UserSettingsDbRow {
  avoid_tags: AvoidTag[] | null;
  repeat_window: 7 | 30 | null;
  min_rating: number | string | null;
  meal_times: Record<Meal, string> | null;
  lead_minutes: LeadMinutes | null;
  theme: LockscreenPreferences['themeId'] | null;
  theme_prefs: Partial<LockscreenPreferences> | null;
  location_consent_granted: boolean | null;
  location_consent_updated_at: string | null;
  onboarding_completed: boolean | null;
}

interface AnchorDbRow {
  id: string;
  anchor_key: AnchorKey | null;
  name: string;
  address: string | null;
  lat: number | string;
  lng: number | string;
}

interface MealAnchorDbRow {
  meal: Meal;
  anchor_id: string;
}

function rowToSettings(row: UserSettingsDbRow | null): UserSettingsRecord {
  const base = defaultSettings();
  if (!row) return base;
  const parsedThemePrefs = ThemePrefsSchema.safeParse({
    ...DEFAULT_LOCKSCREEN_PREFS,
    ...(row.theme ? { themeId: row.theme } : {}),
    ...(row.theme_prefs ?? {}),
  });
  return {
    avoid: Array.isArray(row.avoid_tags) ? row.avoid_tags : base.avoid,
    mealTimes:
      row.meal_times &&
      typeof row.meal_times.sang === 'string' &&
      typeof row.meal_times.trua === 'string' &&
      typeof row.meal_times.toi === 'string'
        ? {
            sang: row.meal_times.sang,
            trua: row.meal_times.trua,
            toi: row.meal_times.toi,
          }
        : base.mealTimes,
    leadMinutes: row.lead_minutes ?? base.leadMinutes,
    repeatWindowDays: row.repeat_window ?? base.repeatWindowDays,
    minRating:
      row.min_rating !== null && row.min_rating !== undefined
        ? Math.round(Number(row.min_rating) * 10) / 10
        : base.minRating,
    locationConsentGranted: Boolean(row.location_consent_granted),
    locationConsentUpdatedAt: row.location_consent_updated_at ?? null,
    onboardingCompleted: Boolean(row.onboarding_completed),
    themePrefs: parsedThemePrefs.success
      ? parsedThemePrefs.data
      : { ...DEFAULT_LOCKSCREEN_PREFS },
  };
}

function inferAnchorKey(row: AnchorDbRow): AnchorKey | null {
  if (row.anchor_key === 'home' || row.anchor_key === 'work') {
    return row.anchor_key;
  }
  const lower = row.name.trim().toLowerCase();
  if (lower.includes('công ty') || lower.includes('work')) return 'work';
  return 'home';
}

export function createSupabaseSettingsStore(
  session: SettingsSession,
): SettingsStore {
  const { id: userId, client } = session;

  return {
    async getSettings(): Promise<UserSettingsRecord> {
      const { data, error } = await client
        .from('user_settings')
        .select(
          'avoid_tags,repeat_window,min_rating,meal_times,lead_minutes,theme,theme_prefs,location_consent_granted,location_consent_updated_at,onboarding_completed',
        )
        .eq('user_id', userId)
        .maybeSingle();
      if (error) throw new Error('Unable to load user settings');
      return rowToSettings(data as UserSettingsDbRow | null);
    },

    async saveSettings(
      input: UserSettingsRecord,
    ): Promise<UserSettingsRecord> {
      const themePrefs: LockscreenPreferences = input.themePrefs ?? {
        ...DEFAULT_LOCKSCREEN_PREFS,
      };
      const clampedRating = Math.min(
        4.8,
        Math.max(3.5, Math.round(input.minRating * 10) / 10),
      );
      const uniqueAvoid = Array.from(new Set(input.avoid));

      const { data, error } = await client
        .from('user_settings')
        .upsert(
          {
            user_id: userId,
            avoid_tags: uniqueAvoid,
            repeat_window: input.repeatWindowDays,
            min_rating: clampedRating,
            meal_times: input.mealTimes,
            lead_minutes: input.leadMinutes,
            theme: themePrefs.themeId,
            theme_prefs: themePrefs,
            location_consent_granted: input.locationConsentGranted,
            location_consent_updated_at: input.locationConsentUpdatedAt,
            onboarding_completed: input.onboardingCompleted,
          },
          { onConflict: 'user_id' },
        )
        .select(
          'avoid_tags,repeat_window,min_rating,meal_times,lead_minutes,theme,theme_prefs,location_consent_granted,location_consent_updated_at,onboarding_completed',
        )
        .single();

      if (error) throw new Error('Unable to save user settings');

      // If location consent is revoked, purge stored anchor coordinates (cascades meal_anchors).
      if (!input.locationConsentGranted) {
        const { error: delError } = await client
          .from('anchors')
          .delete()
          .eq('user_id', userId);
        if (delError) throw new Error('Unable to clear anchors');
      }

      return rowToSettings(data as UserSettingsDbRow);
    },

    async getAnchors(): Promise<AnchorsResponse> {
      const [anchorsRes, mappingsRes] = await Promise.all([
        client
          .from('anchors')
          .select('id,anchor_key,name,address,lat,lng')
          .eq('user_id', userId),
        client
          .from('meal_anchors')
          .select('meal,anchor_id')
          .eq('user_id', userId),
      ]);

      if (anchorsRes.error || mappingsRes.error) {
        throw new Error('Unable to load anchors');
      }

      const rows = (anchorsRes.data ?? []) as AnchorDbRow[];
      const byKey = new Map<AnchorKey, AnchorDbRow>();
      const keyById = new Map<string, AnchorKey>();

      for (const row of rows) {
        const key = inferAnchorKey(row);
        if (key && !byKey.has(key)) {
          byKey.set(key, row);
          keyById.set(row.id, key);
        }
      }

      const anchors: AnchorRecord[] = defaultAnchors().map((fallback) => {
        const match = byKey.get(fallback.key);
        if (!match) return fallback;
        return {
          key: fallback.key,
          label: match.name,
          address: match.address ?? '',
          lat: roundCoord3(Number(match.lat)),
          lng: roundCoord3(Number(match.lng)),
        };
      });

      const mealAnchors: MealAnchorMap = { sang: null, trua: null, toi: null };
      for (const mapping of (mappingsRes.data ?? []) as MealAnchorDbRow[]) {
        const key = keyById.get(mapping.anchor_id);
        if (key && MEALS.includes(mapping.meal)) {
          mealAnchors[mapping.meal] = key;
        }
      }

      return { anchors, mealAnchors };
    },

    async saveAnchors(
      anchorsInput: AnchorRecord[],
      requestedMealAnchors?: Partial<Record<Meal, AnchorKey>>,
    ): Promise<AnchorsResponse> {
      const { data: existingData, error: loadError } = await client
        .from('anchors')
        .select('id,anchor_key,name,address,lat,lng')
        .eq('user_id', userId);

      if (loadError) throw new Error('Unable to load existing anchors');
      const existingRows = (existingData ?? []) as AnchorDbRow[];
      const existingByKey = new Map<AnchorKey, AnchorDbRow>();
      for (const row of existingRows) {
        const key = inferAnchorKey(row);
        if (key && !existingByKey.has(key)) {
          existingByKey.set(key, row);
        }
      }

      const savedIdByKey = new Map<AnchorKey, string>();

      for (const anchor of anchorsInput) {
        const existing = existingByKey.get(anchor.key);
        if (anchor.lat === null || anchor.lng === null) {
          if (existing) {
            const { error: delError } = await client
              .from('anchors')
              .delete()
              .eq('user_id', userId)
              .eq('id', existing.id);
            if (delError) throw new Error('Unable to delete anchor');
          }
          continue;
        }

        const lat = roundCoord3(anchor.lat);
        const lng = roundCoord3(anchor.lng);
        const name = anchor.label.trim();
        const address = anchor.address.trim();

        if (existing) {
          const { error: updError } = await client
            .from('anchors')
            .update({ anchor_key: anchor.key, name, address, lat, lng })
            .eq('user_id', userId)
            .eq('id', existing.id);
          if (updError) throw new Error('Unable to update anchor');
          savedIdByKey.set(anchor.key, existing.id);
        } else {
          const { data: inserted, error: insError } = await client
            .from('anchors')
            .insert({
              user_id: userId,
              anchor_key: anchor.key,
              name,
              address,
              lat,
              lng,
            })
            .select('id')
            .single();
          if (insError || !inserted) throw new Error('Unable to insert anchor');
          savedIdByKey.set(anchor.key, (inserted as { id: string }).id);
        }
      }

      const storedKeys = new Set<AnchorKey>(savedIdByKey.keys());
      const resolvedMappings = resolveMealAnchors(
        storedKeys,
        requestedMealAnchors,
      );

      for (const meal of MEALS) {
        const targetKey = resolvedMappings[meal];
        const targetAnchorId = targetKey ? savedIdByKey.get(targetKey) : null;
        if (targetAnchorId) {
          const { error: mapError } = await client
            .from('meal_anchors')
            .upsert(
              { user_id: userId, meal, anchor_id: targetAnchorId },
              { onConflict: 'user_id,meal' },
            );
          if (mapError) throw new Error('Unable to save meal anchor mapping');
        } else {
          const { error: delMapError } = await client
            .from('meal_anchors')
            .delete()
            .eq('user_id', userId)
            .eq('meal', meal);
          if (delMapError) throw new Error('Unable to clear meal anchor mapping');
        }
      }

      return this.getAnchors();
    },
  };
}

interface SettingsHandlerDeps<S extends { id: string }> {
  authenticate(request: Request): Promise<S | null>;
  store(session: S): SettingsStore;
}

export function createSettingsHandlers<S extends { id: string }>(
  deps: SettingsHandlerDeps<S>,
) {
  async function withSession(
    request: Request,
    run: (session: S) => Promise<Response>,
  ): Promise<Response> {
    try {
      const session = await deps.authenticate(request);
      if (!session) return json({ error: 'Vui lòng đăng nhập.' }, 401);
      return await run(session);
    } catch {
      return json({ error: 'Không thể xử lý yêu cầu. Hãy thử lại.' }, 503);
    }
  }

  return {
    getSettings: (request: Request) =>
      withSession(request, async (session) => {
        const settings = await deps.store(session).getSettings();
        return json({ settings });
      }),

    putSettings: (request: Request) =>
      withSession(request, async (session) => {
        const headerRejection = validateMutationHeaders(request);
        if (headerRejection) return headerRejection;

        const parsedBody = await readBoundedJson(request);
        if (!parsedBody.ok) return parsedBody.response;

        const validated = SettingsPutSchema.safeParse(parsedBody.data);
        if (!validated.success) {
          return json({ error: 'Dữ liệu cài đặt không hợp lệ.' }, 400);
        }

        const saved = await deps
          .store(session)
          .saveSettings(validated.data.settings);
        return json({ settings: saved });
      }),

    getAnchors: (request: Request) =>
      withSession(request, async (session) => {
        const payload = await deps.store(session).getAnchors();
        return json(payload);
      }),

    putAnchors: (request: Request) =>
      withSession(request, async (session) => {
        const headerRejection = validateMutationHeaders(request);
        if (headerRejection) return headerRejection;

        const parsedBody = await readBoundedJson(request);
        if (!parsedBody.ok) return parsedBody.response;

        const validated = AnchorsPutSchema.safeParse(parsedBody.data);
        if (!validated.success) {
          return json({ error: 'Dữ liệu điểm neo không hợp lệ.' }, 400);
        }

        const roundedAnchors: AnchorRecord[] = validated.data.anchors.map(
          (a) => ({
            key: a.key,
            label: a.label,
            address: a.address,
            lat: a.lat !== null ? roundCoord3(a.lat) : null,
            lng: a.lng !== null ? roundCoord3(a.lng) : null,
          }),
        );

        const payload = await deps
          .store(session)
          .saveAnchors(roundedAnchors, validated.data.mealAnchors);
        return json(payload);
      }),
  };
}

export const settingsHandlers = createSettingsHandlers({
  authenticate: () => authenticate(),
  store: (session) => createSupabaseSettingsStore(session),
});
