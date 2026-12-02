import type {
  DishTemp,
  EngineContext,
  EvalResult,
  Meal,
  PickResult,
  ShuffleResult,
  SuggestionEngine,
  WeatherKind,
} from './engine-contract';
import { AVOID_LABELS } from './mock-dishes';

export const MEAL_META: Record<Meal, { label: string; anchor: 'home' | 'work' }> =
  {
    sang: { label: 'Bữa sáng', anchor: 'home' },
    trua: { label: 'Bữa trưa', anchor: 'work' },
    toi: { label: 'Bữa tối', anchor: 'home' },
  };

export const WEATHER_META: Record<WeatherKind, { tempC: number; label: string }> =
  {
    nong: { tempC: 35, label: 'Nắng 35°C' },
    mua: { tempC: 24, label: 'Mưa 24°C' },
    mat: { tempC: 28, label: 'Dịu mát 28°C' },
  };

export function formatDistance(meters: number): string {
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(1).replace('.', ',')} km`;
  }
  return `${meters} m`;
}

export function mulberry32(seed: number): () => number {
  let a = (seed * 9973 + 7) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getLastDaysAgo(
  history: EngineContext['history'],
  dishId: string,
): number | null {
  const matches = history
    .filter((entry) => entry.dishId === dishId)
    .map((entry) => entry.daysAgo);
  return matches.length > 0 ? Math.min(...matches) : null;
}

const WEATHER_BONUS_TABLE: Record<WeatherKind, Record<DishTemp, number>> = {
  mua: { nong: 4, tt: 1, mat: -1 },
  nong: { mat: 4, tt: 1, nong: -2 },
  mat: { nong: 2, tt: 2, mat: 1 },
};

/**
 * Local mock implementation of `SuggestionEngine` faithfully mirroring
 * `prototype/angiday-demo.html` and `docs/MASTER_PLAN.md` section 5.
 *
 * TODO(C1.1): Swap to `@angiday/engine` once C1.1 merges into `main`.
 */
export const mockSuggestionEngine: SuggestionEngine = {
  evaluate(ctx: EngineContext): EvalResult[] {
    const avoidSet = new Set(ctx.settings.avoid);
    const minReviews = ctx.settings.minReviews ?? 0;
    const results: EvalResult[] = [];

    for (const dish of ctx.dishes) {
      if (!dish.meals.includes(ctx.meal)) continue;

      let dropReason: string | null = null;
      const matchedAvoids = dish.avoidTags.filter((tag) => avoidSet.has(tag));
      const daysAgo = getLastDaysAgo(ctx.history, dish.id);

      // Hard filters in exact MASTER_PLAN.md section 5 order
      if (matchedAvoids.length > 0) {
        dropReason = `Kiêng: ${matchedAvoids.map((t) => AVOID_LABELS[t]).join(', ')}`;
      } else if (
        ctx.lunar === 'mung1' &&
        dish.avoidTags.some((t) => t === 'vit' || t === 'thitcho')
      ) {
        dropReason = 'Mùng 1 âm: tránh thịt vịt, thịt chó';
      } else if (daysAgo !== null && daysAgo < ctx.settings.repeatWindowDays) {
        dropReason =
          daysAgo === 0 ? 'Vừa chọn hôm nay' : `Mới ăn ${daysAgo} ngày trước`;
      } else if (
        dish.restaurant.rating < ctx.settings.minRating ||
        dish.restaurant.reviewCount < minReviews
      ) {
        dropReason = `Quán ${dish.restaurant.rating.toFixed(1)}★, dưới ngưỡng ${ctx.settings.minRating.toFixed(1)}★`;
      }

      const weatherBonus = WEATHER_BONUS_TABLE[ctx.weather][dish.temp];
      const lunarBonus = ctx.lunar !== 'thuong' && dish.isVeg ? 6 : 0;
      const ratingBonus = (dish.restaurant.rating - 4) * 4;
      const rawScore = 10 + weatherBonus + lunarBonus + ratingBonus;

      results.push({
        dish,
        score: Math.max(1, rawScore),
        dropReason,
        weatherBonus,
        lunarBonus,
      });
    }

    return results;
  },

  pick(ctx: EngineContext, seed: number): PickResult {
    const all = this.evaluate(ctx);
    const eligible = all.filter((item) => item.dropReason === null);
    if (eligible.length === 0) {
      return { all, selected: null };
    }

    const weights = eligible.map((item) => item.score * item.score);
    const totalWeight = weights.reduce((sum, w) => sum + w, 0);
    let cursor = mulberry32(seed)() * totalWeight;
    let selected = eligible[eligible.length - 1] ?? null;

    for (let i = 0; i < eligible.length; i += 1) {
      cursor -= weights[i] ?? 0;
      if (cursor <= 0) {
        selected = eligible[i] ?? null;
        break;
      }
    }

    return { all, selected };
  },

  reasonsFor(result: EvalResult, ctx: EngineContext): string[] {
    const { dish, weatherBonus } = result;
    const weatherInfo = WEATHER_META[ctx.weather];
    const reasons: string[] = [];

    if (weatherBonus > 0) {
      reasons.push(
        ctx.weather === 'mua'
          ? `Trời mưa ${weatherInfo.tempC}°C: ưu tiên món nóng, ấm bụng.`
          : ctx.weather === 'nong'
            ? `Trời nắng ${weatherInfo.tempC}°C: ưu tiên món mát, nhẹ bụng.`
            : `Trời dịu ${weatherInfo.tempC}°C: hợp với món này.`,
      );
    } else {
      reasons.push(
        `${weatherInfo.label}: món này vẫn phù hợp, không bị trừ điểm nặng.`,
      );
    }

    if (ctx.lunar === 'mung1') {
      reasons.push(
        dish.isVeg
          ? 'Mùng 1 âm: món chay được cộng điểm, đồng thời đã loại thịt vịt và thịt chó.'
          : 'Mùng 1 âm: đã loại thịt vịt và thịt chó khỏi danh sách.',
      );
    } else if (ctx.lunar === 'ram') {
      reasons.push(
        dish.isVeg
          ? 'Rằm: món chay được ưu tiên.'
          : 'Rằm: ưu tiên món chay nếu có, món này chưa phải chay nên điểm thấp hơn.',
      );
    } else {
      reasons.push('Ngày thường: không có kiêng kỵ theo ngày âm lịch.');
    }

    const daysAgo = getLastDaysAgo(ctx.history, dish.id);
    const windowDaysLabel =
      ctx.settings.repeatWindowDays === 7 ? '7 ngày' : '30 ngày';
    const windowCycleLabel =
      ctx.settings.repeatWindowDays === 7 ? 'tuần' : 'tháng';
    reasons.push(
      daysAgo === null
        ? `Chưa có trong lịch sử ${windowDaysLabel} gần đây, không bị lặp.`
        : `Lần gần nhất cách đây ${daysAgo} ngày, ngoài chu kỳ ${windowCycleLabel}.`,
    );

    reasons.push(
      `Quán ${dish.restaurant.rating.toFixed(1)}★ với ${dish.restaurant.reviewCount.toLocaleString('vi-VN')} đánh giá, đạt ngưỡng ${ctx.settings.minRating.toFixed(1)}★ bạn đặt.`,
    );

    reasons.push(
      ctx.settings.avoid.length > 0
        ? 'Không chứa món bạn đã kiêng.'
        : 'Bạn chưa đặt món nào cần kiêng.',
    );

    const anchorKey = MEAL_META[ctx.meal].anchor;
    const anchorName = ctx.anchors[anchorKey] || 'bạn';
    reasons.push(
      `Gần ${anchorName} nhất trong các quán đạt chuẩn: ${formatDistance(dish.restaurant.distanceMeters)}.`,
    );

    return reasons;
  },

  shortReasonFor(result: EvalResult, ctx: EngineContext): string {
    if (ctx.lunar !== 'thuong' && result.dish.isVeg) {
      return `${ctx.lunar === 'mung1' ? 'Mùng 1 âm' : 'Rằm'} · món chay thanh tịnh`;
    }
    if (result.weatherBonus > 0) {
      if (ctx.weather === 'mua') return 'Trời mưa 24°C · món nóng ấm bụng';
      if (ctx.weather === 'nong') return 'Nắng 35°C · món mát nhẹ bụng';
      return 'Trời dịu 28°C · hợp thời tiết';
    }
    return `Không lặp món ${ctx.settings.repeatWindowDays === 7 ? 'trong tuần' : 'trong tháng'}`;
  },

  shuffle(
    ctx: EngineContext,
    currentDishId: string | null,
    seed: number,
  ): ShuffleResult {
    const eligibleCount = this.evaluate(ctx).filter(
      (item) => item.dropReason === null,
    ).length;

    let nextSeed = seed;
    let result: PickResult = this.pick(ctx, nextSeed);

    for (let i = 0; i < 12; i += 1) {
      nextSeed += 1;
      result = this.pick(ctx, nextSeed);
      if (
        !result.selected ||
        result.selected.dish.id !== currentDishId ||
        eligibleCount < 2
      ) {
        break;
      }
    }

    return { ...result, seed: nextSeed };
  },
};
