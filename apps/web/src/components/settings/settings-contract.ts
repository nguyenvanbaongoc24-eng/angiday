import type { AvoidTag, Meal } from '../home/engine-contract';

/**
 * Typed persistence contract mirroring `user_settings` and `anchors`
 * from C0.2 / C2.2.
 *
 * TODO(C2.2): Swap `localSettingsRepository` with the C2.2 CRUD API client
 * once `GET/PUT /api/settings` and `/api/anchors` merge into `main`.
 */

export type LeadMinutes = 15 | 30 | 45;
export type AnchorKey = 'home' | 'work';

export interface UserSettingsRecord {
  avoid: AvoidTag[];
  mealTimes: Record<Meal, string>;
  leadMinutes: LeadMinutes;
  repeatWindowDays: 7 | 30;
  minRating: number;
  locationConsentGranted: boolean;
  locationConsentUpdatedAt: string | null;
  onboardingCompleted: boolean;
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
}

export interface SettingsRepository {
  load(): SettingsBundle;
  save(bundle: SettingsBundle): SettingsBundle;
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
};

/**
 * Placeholder consent copy per Nghị định 13/2023/NĐ-CP.
 * TODO(legal): Replace with final owner-approved legal wording before public launch.
 */
export const LOCATION_CONSENT_PLACEHOLDER =
  '[TODO(legal)] Tôi đồng ý cho Angiday lưu tọa độ điểm neo (đã làm tròn 3 chữ số thập phân) để gợi ý quán ăn gần Nhà hoặc Công ty và lấy thời tiết khu vực. Angiday không theo dõi GPS thời gian thực. Tôi có thể rút lại sự đồng ý bất cứ lúc nào trong trang Cài đặt theo Nghị định 13/2023/NĐ-CP.';
