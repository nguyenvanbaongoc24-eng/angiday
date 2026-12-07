'use client';

import { AlertCircle, MapPin } from 'lucide-react';
import * as React from 'react';
import type { Meal } from '../home/engine-contract';
import type {
  AnchorKey,
  AnchorRecord,
  MealAnchorMappings,
} from './settings-contract';
import { getAnchorsWithCoords } from './settings-repository';

const MEAL_ROWS: { meal: Meal; label: string }[] = [
  { meal: 'sang', label: 'Bữa sáng' },
  { meal: 'trua', label: 'Bữa trưa' },
  { meal: 'toi', label: 'Bữa tối' },
];

export interface MealAnchorPickerProps {
  anchors: AnchorRecord[];
  mappings: MealAnchorMappings;
  consentGranted: boolean;
  onChange: (next: MealAnchorMappings) => void;
}

export function MealAnchorPicker({
  anchors,
  mappings,
  consentGranted,
  onChange,
}: MealAnchorPickerProps) {
  const home = anchors.find((a) => a.key === 'home');
  const work = anchors.find((a) => a.key === 'work');
  const coordKeys = new Set<AnchorKey>(
    getAnchorsWithCoords(anchors, consentGranted).map((a) => a.key),
  );

  const options: { key: AnchorKey; label: string; hasCoords: boolean }[] = [
    {
      key: 'home',
      label: home?.label.trim() || 'Nhà',
      hasCoords: coordKeys.has('home'),
    },
    {
      key: 'work',
      label: work?.label.trim() || 'Công ty',
      hasCoords: coordKeys.has('work'),
    },
  ];

  const missingCount = MEAL_ROWS.filter((row) => !mappings[row.meal]).length;
  const unreadyCount = MEAL_ROWS.filter((row) => {
    const key = mappings[row.meal];
    return !key || !coordKeys.has(key);
  }).length;

  return (
    <div
      className="space-y-3 rounded-2xl border border-line bg-surface-2/50 p-4"
      data-testid="meal-anchor-picker"
    >
      <div className="space-y-1">
        <h3 className="flex items-center gap-1.5 font-display text-sm font-semibold text-fg">
          <MapPin className="h-4 w-4 text-accent" aria-hidden="true" />
          Bạn hay ăn mỗi bữa ở đâu?
        </h3>
        <p className="text-xs text-muted">
          Cần chọn đủ 3 bữa để nhận gợi ý và thông báo đúng giờ. Khi bạn lưu địa
          chỉ đầu tiên, ứng dụng tự chọn sẵn điểm neo đó cho cả 3 bữa và bạn luôn
          có thể đổi lại.
        </p>
      </div>

      <div className="space-y-2.5">
        {MEAL_ROWS.map(({ meal, label }) => {
          const selected = mappings[meal];
          return (
            <div
              key={meal}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2.5"
            >
              <span className="text-xs font-semibold text-fg">{label}</span>
              <div
                className="flex flex-wrap items-center gap-2"
                role="group"
                aria-label={`Điểm neo cho ${label}`}
              >
                {options.map((opt) => {
                  const active = selected === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        onChange({
                          ...mappings,
                          [meal]: opt.key,
                        })
                      }
                      className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                        active
                          ? 'border-transparent bg-gradient-to-br from-accent to-accent-end text-accent-ink'
                          : 'border-line bg-surface-2 text-fg hover:border-accent/60'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {!opt.hasCoords ? (
                        <span
                          className={`text-[10px] font-normal ${
                            active ? 'text-accent-ink' : 'text-muted'
                          }`}
                        >
                          (chưa có tọa độ)
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {unreadyCount > 0 ? (
        <p className="flex items-start gap-1.5 text-xs text-warn">
          <AlertCircle
            className="mt-0.5 h-3.5 w-3.5 shrink-0"
            aria-hidden="true"
          />
          <span>
            {missingCount > 0
              ? `Còn ${missingCount} bữa chưa chọn điểm neo. Cần chọn đủ 3 bữa để nhận gợi ý và thông báo đúng giờ.`
              : `Còn ${unreadyCount} bữa đang trỏ tới điểm neo chưa có tọa độ. Cần chọn đủ 3 bữa để nhận gợi ý và thông báo đúng giờ.`}
          </span>
        </p>
      ) : null}
    </div>
  );
}
