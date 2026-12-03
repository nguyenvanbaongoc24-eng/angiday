import * as React from 'react';
import { cn } from '../ui/cn';
import type { EvalResult } from './engine-contract';

export interface CandidateRankingProps {
  mealLabel: string;
  candidates: EvalResult[];
  selectedDishId: string | null;
}

export function CandidateRanking({
  mealLabel,
  candidates,
  selectedDishId,
}: CandidateRankingProps) {
  const sorted = React.useMemo(
    () =>
      [...candidates].sort((a, b) => {
        const aDropped = a.dropReason !== null ? 1 : 0;
        const bDropped = b.dropReason !== null ? 1 : 0;
        if (aDropped !== bDropped) return aDropped - bDropped;
        return b.score - a.score;
      }),
    [candidates],
  );

  const maxScore = React.useMemo(
    () => Math.max(...candidates.map((c) => c.score), 1),
    [candidates],
  );

  const eligibleCount = candidates.filter((c) => c.dropReason === null).length;

  return (
    <section aria-labelledby="home-ranking-heading" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="home-ranking-heading"
          className="font-display text-sm font-semibold text-fg"
        >
          Ứng viên {mealLabel.toLowerCase()}
        </h2>
        <span className="text-xs text-muted">
          {eligibleCount}/{candidates.length} món đạt chuẩn
        </span>
      </div>
      <p className="text-xs text-muted">
        Điểm cao hơn thì dễ được chọn hơn. Món bị gạch là đã bị loại kèm lý do.
      </p>

      <ul
        className="divide-y divide-line/60"
        aria-label={`Danh sách ứng viên ${mealLabel.toLowerCase()}`}
      >
        {sorted.map((item) => {
          const isDropped = item.dropReason !== null;
          const isSelected = !isDropped && item.dish.id === selectedDishId;
          const pct = Math.max(8, Math.round((item.score / maxScore) * 100));

          return (
            <li
              key={item.dish.id}
              data-candidate-id={item.dish.id}
              data-candidate-status={
                isDropped ? 'dropped' : isSelected ? 'selected' : 'eligible'
              }
              className="grid grid-cols-1 gap-1.5 py-2.5 text-[13px] sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] sm:items-center sm:gap-3"
            >
              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                <span
                  className={cn(
                    'truncate',
                    isDropped && 'text-muted line-through',
                    isSelected && 'font-semibold text-accent',
                    !isDropped && !isSelected && 'text-fg',
                  )}
                >
                  {item.dish.name}
                </span>
                {isSelected ? (
                  <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-accent-ink">
                    Đang chọn
                  </span>
                ) : null}
              </div>

              {isDropped ? (
                <span className="text-xs font-medium text-bad sm:text-right">
                  {item.dropReason}
                </span>
              ) : (
                <div className="flex items-center gap-2.5">
                  <div
                    className="h-1.5 flex-1 overflow-hidden rounded-full bg-bg-2"
                    aria-hidden="true"
                  >
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-accent to-violet"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="w-11 shrink-0 text-right text-xs font-medium tabular-nums text-muted">
                    {item.score.toFixed(1)} đ
                  </span>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
