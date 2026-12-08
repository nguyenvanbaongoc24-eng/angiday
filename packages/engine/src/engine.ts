import type { AvoidTag, Context, EvalResult, PickResult, ShuffleResult } from './types';

export const DEFAULT_MIN_REVIEWS = 50;
const labels: Record<AvoidTag, string> = { thitcho: 'Thịt chó', vit: 'Thịt vịt', haisan: 'Hải sản & cá', cay: 'Đồ cay', noitang: 'Nội tạng', thitbo: 'Thịt bò' };
const weather = { nong: { t: 35, txt: 'Nắng 35°C' }, mua: { t: 24, txt: 'Mưa 24°C' }, mat: { t: 28, txt: 'Dịu mát 28°C' } };
const weatherScores = { mua: { nong: 4, tt: 1, mat: -1 }, nong: { nong: -2, tt: 1, mat: 4 }, mat: { nong: 2, tt: 2, mat: 1 } };

export function rng(seed: number): () => number {
  let a = (seed * 9973 + 7) >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function lastAgo(ctx: Context, id: string): number | null {
  const ages = ctx.history.filter(h => h.id === id).map(h => h.ago);
  return ages.length ? Math.min(...ages) : null;
}
export function evaluate(ctx: Context): EvalResult[] {
  const blocked = new Set(
    (ctx.settings.blockedRestaurants ?? []).map(entry => entry.trim().toLowerCase()).filter(Boolean),
  );
  return ctx.dishes.filter(d => d.meals.includes(ctx.meal)).map(d => {
    const bad = d.avoid.filter(a => ctx.settings.avoid.includes(a));
    const ago = lastAgo(ctx, d.id); const spot = d.restaurant;
    const isBlocked = blocked.size > 0 && (
      (spot.id ? blocked.has(spot.id.trim().toLowerCase()) : false) ||
      blocked.has(spot.name.trim().toLowerCase())
    );
    let drop: string | null = null;
    if (bad.length) drop = 'Kiêng: ' + bad.map(a => labels[a]).join(', ');
    else if (spot.isHidden) drop = 'Quán đã bị ẩn';
    else if (isBlocked) drop = 'Quán đã bị ẩn (2 lần không hài lòng)';
    else if (ctx.lunar === 'mung1' && d.avoid.some(a => a === 'vit' || a === 'thitcho')) drop = 'Mùng 1 âm: tránh thịt vịt, thịt chó';
    else if (ago !== null && ago < ctx.settings.window) drop = ago === 0 ? 'Vừa chọn hôm nay' : `Mới ăn ${ago} ngày trước`;
    else if (spot.rating < ctx.settings.minRating) drop = `Quán ${spot.rating.toFixed(1)}★, dưới ngưỡng ${ctx.settings.minRating.toFixed(1)}★`;
    else if (spot.reviewCount == null || spot.reviewCount < ctx.settings.minReviews) drop = 'Quán không đủ số đánh giá tối thiểu';
    const wb = ctx.weatherUnavailable ? 0 : weatherScores[ctx.weather][d.temp];
    const lb = ctx.lunar !== 'thuong' && d.veg ? 6 : 0;
    return { d, score: Math.max(1, 10 + wb + lb + (spot.rating - 4) * 4), drop, wb, lb };
  });
}
function weighted(candidates: EvalResult[], seed: number): EvalResult | null {
  if (!candidates.length) return null;
  const weights = candidates.map(x => x.score * x.score);
  let r = rng(seed)() * weights.reduce((a, b) => a + b, 0);
  let selected = candidates[candidates.length - 1];
  for (let i = 0; i < candidates.length; i++) { r -= weights[i]; if (r <= 0) { selected = candidates[i]; break; } }
  return selected;
}
export function pick(ctx: Context, seed: number): PickResult {
  const all = evaluate(ctx); return { all, sel: weighted(all.filter(x => !x.drop), seed) };
}
export function shuffle(ctx: Context, currentId: string | null, seed: number): ShuffleResult {
  const all = evaluate(ctx); const ok = all.filter(x => !x.drop);
  let sel: EvalResult | null = null;
  for (let i = 0; i < 12; i++) { seed++; sel = weighted(ok, seed); if (!sel || sel.d.id !== currentId || ok.length < 2) break; }
  if (sel?.d.id === currentId && ok.length >= 2) sel = weighted(ok.filter(x => x.d.id !== currentId), seed);
  return { all, sel, seed };
}
export function reasonsFor(x: EvalResult, ctx: Context): string[] {
  const d = x.d, w = weather[ctx.weather], R: string[] = [];
  if (!ctx.weatherUnavailable) {
    const temp = ctx.temperatureC === undefined ? w.t : ctx.temperatureC;
    const suffix = temp === null ? '' : ` ${temp}°C`;
    const customLabel = typeof ctx.weatherLabel === 'string' && ctx.weatherLabel.trim().length > 0 ? ctx.weatherLabel.trim() : null;
    const weatherText = customLabel
      ? `${customLabel}${suffix}`
      : ctx.temperatureC === undefined
        ? w.txt
        : (ctx.weather === 'mua' ? 'Mưa' : ctx.weather === 'nong' ? 'Nắng' : 'Dịu mát') + suffix;
    if (x.wb > 0) {
      if (customLabel) {
        R.push(
          ctx.weather === 'mua'
            ? `${customLabel}${suffix}: ưu tiên món nóng, ấm bụng.`
            : ctx.weather === 'nong'
              ? `${customLabel}${suffix}: ưu tiên món mát, nhẹ bụng.`
              : `${customLabel}${suffix}: hợp với món này.`,
        );
      } else {
        R.push(
          ctx.weather === 'mua'
            ? `Trời mưa${suffix}: ưu tiên món nóng, ấm bụng.`
            : ctx.weather === 'nong'
              ? `Trời nắng${suffix}: ưu tiên món mát, nhẹ bụng.`
              : `Trời dịu${suffix}: hợp với món này.`,
        );
      }
    } else {
      R.push(`${weatherText}: món này vẫn phù hợp, không bị trừ điểm nặng.`);
    }
  }
  if (ctx.lunar === 'mung1') R.push(d.veg ? 'Mùng 1 âm: món chay được cộng điểm, đồng thời đã loại thịt vịt và thịt chó.' : 'Mùng 1 âm: đã loại thịt vịt và thịt chó khỏi danh sách.');
  else if (ctx.lunar === 'ram') R.push(d.veg ? 'Rằm: món chay được ưu tiên.' : 'Rằm: ưu tiên món chay nếu có, món này chưa phải chay nên điểm thấp hơn.');
  else R.push('Ngày thường: không có kiêng kỵ theo ngày âm lịch.');
  const ago = lastAgo(ctx, d.id);
  R.push(ago === null ? `Chưa có trong lịch sử ${ctx.settings.window === 7 ? '7 ngày' : '30 ngày'} gần đây, không bị lặp.` : `Lần gần nhất cách đây ${ago} ngày, ngoài chu kỳ ${ctx.settings.window === 7 ? 'tuần' : 'tháng'}.`);
  R.push(`Quán ${d.restaurant.rating.toFixed(1)}★ với ${(d.restaurant.reviewCount ?? 0).toLocaleString('vi-VN')} đánh giá, đạt ngưỡng ${ctx.settings.minRating.toFixed(1)}★ bạn đặt.`);
  R.push(ctx.settings.avoid.length ? 'Không chứa món bạn đã kiêng.' : 'Bạn chưa đặt món nào cần kiêng.');
  const meters = d.restaurant.distanceM;
  if (meters === null) R.push('Chưa có dữ liệu khoảng cách tới quán.');
  else {
    const distance = meters >= 1000 ? (meters / 1000).toFixed(1).replace('.', ',') + ' km' : meters + ' m';
    R.push(`Gần ${(ctx.meal === 'trua' ? ctx.anchors.work : ctx.anchors.home) || 'bạn'} nhất trong các quán đạt chuẩn: ${distance}.`);
  }
  return R;
}
export function shortWhy(x: EvalResult, ctx: Context): string {
  if (ctx.lunar !== 'thuong' && x.d.veg) return (ctx.lunar === 'mung1' ? 'Mùng 1 âm' : 'Rằm') + ' · món chay thanh tịnh';
  if (!ctx.weatherUnavailable && x.wb > 0) {
    const temperature = ctx.temperatureC === undefined ? weather[ctx.weather].t : ctx.temperatureC;
    const suffix = temperature === null ? '' : ` ${temperature}°C`;
    const customLabel = typeof ctx.weatherLabel === 'string' && ctx.weatherLabel.trim().length > 0 ? ctx.weatherLabel.trim() : null;
    if (customLabel) {
      return ctx.weather === 'mua'
        ? `${customLabel}${suffix} · món nóng ấm bụng`
        : ctx.weather === 'nong'
          ? `${customLabel}${suffix} · món mát nhẹ bụng`
          : `${customLabel}${suffix} · hợp thời tiết`;
    }
    return ctx.weather === 'mua' ? `Trời mưa${suffix} · món nóng ấm bụng` : ctx.weather === 'nong' ? `Nắng${suffix} · món mát nhẹ bụng` : `Trời dịu${suffix} · hợp thời tiết`;
  }
  return 'Không lặp món ' + (ctx.settings.window === 7 ? 'trong tuần' : 'trong tháng');
}
