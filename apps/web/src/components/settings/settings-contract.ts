import {
  DEFAULT_LOCKSCREEN_PREFS,
  type LockscreenPreferences,
} from '../../theme/lockscreen';
import type { AvoidTag, Meal } from '../home/engine-contract';

/**
 * Typed persistence contract mirroring `user_settings`, `anchors`,
 * and `meal_anchors` from C2.2 (`docs/API.md`).
 */

export type LeadMinutes = 15 | 30 | 45;
export type AnchorKey = 'home' | 'work';
export type SettingsStorageMode = 'local' | 'remote';
export type MealAnchorMappings = Partial<Record<Meal, AnchorKey>>;

export type SettingsErrorCode =
  | 'anchor_missing'
  | 'settings_conflict'
  | 'unauthorized'
  | 'validation_error'
  | 'server_error';

export class SettingsApiError extends Error {
  readonly status: number;
  readonly code?: SettingsErrorCode | string;

  constructor(
    status: number,
    message: string,
    code?: SettingsErrorCode | string,
  ) {
    super(message);
    this.name = 'SettingsApiError';
    this.status = status;
    this.code = code;
  }
}

export interface UserSettingsRecord {
  avoid: AvoidTag[];
  mealTimes: Record<Meal, string>;
  leadMinutes: LeadMinutes;
  repeatWindowDays: 7 | 30;
  minRating: number;
  locationConsentGranted: boolean;
  locationConsentUpdatedAt: string | null;
  onboardingCompleted: boolean;
  quietMode?: boolean;
  themePrefs?: LockscreenPreferences;
}

export interface AnchorRecord {
  key: AnchorKey;
  label: string;
  address: string;
  /** Rounded to 3 decimal places per privacy rule in AGENTS.md (~110m grid). */
  lat: number | null;
  lng: number | null;
}

export interface SettingsBundle {
  settings: UserSettingsRecord;
  anchors: AnchorRecord[];
  /** Explicit per-meal anchor choices; empty until user selects (no fixed defaults). */
  mealAnchors: MealAnchorMappings;
}

export interface SettingsRepository {
  readonly mode: SettingsStorageMode;
  load(): SettingsBundle;
  save(bundle: SettingsBundle): SettingsBundle;
  loadAsync(): Promise<SettingsBundle>;
  saveAsync(bundle: SettingsBundle): Promise<SettingsBundle>;
  saveThemePrefsAsync(
    themePrefs: LockscreenPreferences,
    currentSettings?: UserSettingsRecord,
  ): Promise<void>;
  clear(): void;
}

export function roundCoord3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export const DEFAULT_SETTINGS_BUNDLE: SettingsBundle = {
  settings: {
    avoid: ['noitang'],
    mealTimes: {
      sang: '07:30',
      trua: '12:00',
      toi: '19:00',
    },
    leadMinutes: 30,
    repeatWindowDays: 7,
    minRating: 4.0,
    locationConsentGranted: false,
    locationConsentUpdatedAt: null,
    onboardingCompleted: false,
    quietMode: false,
    themePrefs: { ...DEFAULT_LOCKSCREEN_PREFS },
  },
  anchors: [
    {
      key: 'home',
      label: 'Nhà',
      address: '',
      lat: null,
      lng: null,
    },
    {
      key: 'work',
      label: 'Công ty',
      address: '',
      lat: null,
      lng: null,
    },
  ],
  mealAnchors: {},
};

/**
 * Placeholder consent copy per Nghị định 13/2023/NĐ-CP.
 * TODO(legal): Replace with final owner-approved legal wording before public launch.
 */
export const LOCATION_CONSENT_PLACEHOLDER =
  '[TODO(legal)] Tôi đồng ý cho Angiday lưu tọa độ điểm neo (đã làm tròn 3 chữ số thập phân) để gợi ý quán ăn gần Nhà hoặc Công ty và lấy thời tiết khu vực. Angiday không theo dõi GPS thời gian thực. Tôi có thể rút lại sự đồng ý bất cứ lúc nào trong trang Cài đặt theo Nghị định 13/2023/NĐ-CP.';
