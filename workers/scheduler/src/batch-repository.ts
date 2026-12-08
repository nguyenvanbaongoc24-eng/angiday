import type { SupabaseClient } from '@supabase/supabase-js';
import { suggestionSeed, type AvoidTag, type DishTemperature, type Meal } from '@angiday/engine';
import { createSuggestionService, type SuggestionData } from '../../../apps/web/src/lib/server/suggestion';
import type { WeatherResult } from '../../../apps/web/src/lib/server/weather';
import { loadBatchWeather } from './batch-weather';
import { sendWebPush } from './push';
import type { VapidKeys } from '@block65/webcrypto-web-push';
import type { BatchDependencies, BatchJob, BatchResult } from './batch';

interface ClaimedJob extends BatchJob { claimToken: string; userId: string; meal: Meal; localDate: string; anchor: { name: string; lat: number; lng: number }; settings: SuggestionData['settings']; selection: SuggestionData['selection']; history: { id: string; eatenAt: string }[]; blacklistRestaurantIds?: string[] }
interface Catalog { dishes: { id: string; name: string; meals: Meal[]; temp: DishTemperature; is_veg: boolean; avoid_tags: AvoidTag[] }[]; restaurants: { id: string; name: string; rating: number; review_count: number | null; lat: number | null; lng: number | null; verified_at: string | null; is_placeholder: boolean; is_hidden?: boolean }[]; links: { dish_id: string; restaurant_id: string }[] }
export function createBatchDependencies(client: SupabaseClient, vapid: VapidKeys, options: { fetcher?: typeof fetch; now?: () => number } = {}): BatchDependencies {
  let catalog: Catalog = { dishes: [], restaurants: [], links: [] }; const tokens = new Map<string, string>();
  const rpc = async (name: string, args: Record<string, unknown>) => { const { data, error } = await client.rpc(name, args); return { data, error }; };
  return {
    now: options.now ?? Date.now,
    async claim(now, limit) {
      const { data, error } = await rpc('claim_scheduler_batch', { p_now: now.toISOString(), p_limit: limit });
      if (error || !data || typeof data !== 'object') throw new Error('Batch unavailable');
      const batch = data as { jobs: ClaimedJob[]; catalog: Catalog }; catalog = batch.catalog;
      for (const job of batch.jobs) tokens.set(job.id, job.claimToken);
      return batch.jobs;
    },
    async weather(jobs) { return loadBatchWeather(jobs, rpc, options.fetcher); },
    async build(raw, weather) {
      const job = raw as ClaimedJob;
      const history = job.history.map(h => ({ id: h.id, ago: Math.floor((Date.parse(`${job.localDate}T00:00:00Z`) - Date.parse(`${new Date(new Date(h.eatenAt).getTime() + 7 * 3_600_000).toISOString().slice(0, 10)}T00:00:00Z`)) / 86_400_000) })).filter(h => h.ago >= 0);
      const data: SuggestionData = {
        anchor: { name: job.anchor.name, lat: Number(job.anchor.lat), lng: Number(job.anchor.lng) }, settings: job.settings, history, selection: job.selection,
        blacklistRestaurantIds: Array.isArray(job.blacklistRestaurantIds) ? job.blacklistRestaurantIds : [],
        dishes: catalog.dishes.map(d => ({ id: d.id, name: d.name, meals: d.meals, temp: d.temp, veg: d.is_veg, avoid: d.avoid_tags })),
        restaurants: catalog.restaurants.map(r => ({ id: r.id, name: r.name, rating: Number(r.rating), reviewCount: r.review_count, lat: r.lat === null ? null : Number(r.lat), lng: r.lng === null ? null : Number(r.lng), verified: !r.is_placeholder && !!r.verified_at, isPlaceholder: r.is_placeholder, isHidden: Boolean(r.is_hidden) })),
        links: catalog.links.map(l => ({ dishId: l.dish_id, restaurantId: l.restaurant_id })),
      };
      const forecast = (weather.get(job.id) ?? { weather: 'mat', temperature: null, fallback: true }) as WeatherResult;
      const service = createSuggestionService({ repository: { load: async () => data, save: async () => {} }, weather: { get: async () => forecast } });
      const result = await service.getForDate(job.userId, job.meal, job.localDate), item = result.suggestion;
      if (!item) return null;
      const seed = job.selection?.dishId === item.dish.id && job.selection.restaurantId === item.restaurant.id ? job.selection.seed : suggestionSeed(job.userId, job.localDate, job.meal);
      const distance = item.restaurant.is_placeholder
        ? 'Quán mẫu, chưa có bản đồ'
        : item.restaurant.distanceM === null
          ? 'Quán chưa có tọa độ bản đồ'
          : item.restaurant.distanceM >= 1000
            ? `${(item.restaurant.distanceM / 1000).toFixed(1).replace('.', ',')} km`
            : `${item.restaurant.distanceM} m`;
      return { title: item.dish.name, body: `${item.restaurant.name} · ${distance} · ${item.reasons[0] ?? ''}`, icon: '/icons/icon-192.png', data: { suggestionId: job.id, url: `/s/${job.id}` }, selection: { dishId: item.dish.id, restaurantId: item.restaurant.id, seed } };
    },
    async send(subscription, payload) { return sendWebPush(subscription, payload, vapid, options.fetcher); },
    async prune(ids) { const { error } = await client.from('push_subscriptions').delete().in('id', ids); if (error) throw new Error('Cleanup unavailable'); },
    async finish(results: BatchResult[]) {
      const records = results.map(r => ({ id: r.id, claim_token: tokens.get(r.id), status: r.status, last_error: r.lastError, attempts: r.attempts, dish_id: r.selection?.dishId ?? null, restaurant_id: r.selection?.restaurantId ?? null, seed: r.selection?.seed ?? null }));
      if (!records.length) return;
      const { error } = await rpc('finish_scheduler_batch', { p_results: records }); if (error) throw new Error('Batch completion unavailable');
    },
  };
}
