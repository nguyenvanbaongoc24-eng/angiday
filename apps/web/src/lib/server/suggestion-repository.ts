import type { SupabaseClient } from '@supabase/supabase-js';
import type { AvoidTag, DishTemperature, Meal } from '@angiday/engine';
import type { SuggestionData, SuggestionRepository } from './suggestion';
import { fetchAllPages } from './pagination';
import { DEFAULT_MIN_REVIEWS } from '@angiday/engine';
import { computeBlockedRestaurantIds } from './feedback';
export interface Session { id: string; client: SupabaseClient }
interface SettingsRow { avoid_tags: AvoidTag[]; repeat_window: 7 | 30; min_rating: number; min_reviews: number; location_consent_granted: boolean; meal_times?: Record<string, string> | null }
interface AnchorRow { id: string; name: string; lat: number | null; lng: number | null }
interface DishRow { id: string; name: string; meals: Meal[]; temp: DishTemperature; is_veg: boolean; avoid_tags: AvoidTag[]; image_url?: string | null }
interface RestaurantRow { id: string; name: string; rating: number; review_count: number | null; lat: number | null; lng: number | null; verified_at: string | null; is_placeholder: boolean; is_hidden?: boolean }
interface LinkRow { dish_id: string; restaurant_id: string }
interface HistoryRow { dish_id: string; eaten_at: string }
interface SelectionRow { dish_id: string; restaurant_id: string; seed: number }
function agoDays(localDate: string, timestamp: string): number {
  const localEvent = new Date(new Date(timestamp).getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
  return Math.floor((Date.parse(`${localDate}T00:00:00Z`) - Date.parse(`${localEvent}T00:00:00Z`)) / 86_400_000);
}
export function suggestionRepository(session: Session, serviceClient: () => SupabaseClient): SuggestionRepository {
  const { client } = session;
  return {
    async load(userId, meal, day): Promise<SuggestionData> {
      if (userId !== session.id) throw new Error('Invalid user');
      const start = new Date(Date.parse(`${day}T00:00:00+07:00`) - 30 * 86_400_000).toISOString();
      const [settings, mappings, anchors, dishes, restaurants, links, history, selections, negativeFeedback] = await Promise.all([
        client.from('user_settings').select('avoid_tags,repeat_window,min_rating,min_reviews,location_consent_granted,meal_times').eq('user_id', userId).maybeSingle(),
        client.from('meal_anchors').select('anchor_id').eq('user_id', userId).eq('meal', meal).maybeSingle(),
        fetchAllPages((from, to) => client.from('anchors').select('id,name,lat,lng').eq('user_id', userId).order('id').range(from, to)),
        fetchAllPages((from, to) => client.from('dishes').select('*').order('id').range(from, to)),
        fetchAllPages((from, to) => client.from('restaurants').select('id,name,rating,review_count,lat,lng,verified_at,is_placeholder,is_hidden').eq('is_hidden', false).order('id').range(from, to)),
        fetchAllPages((from, to) => client.from('dish_restaurants').select('dish_id,restaurant_id').order('dish_id').order('restaurant_id').range(from, to)),
        fetchAllPages((from, to) => client.from('eat_history').select('dish_id,eaten_at').eq('user_id', userId).gte('eaten_at', start).order('eaten_at', { ascending: false }).order('id', { ascending: false }).range(from, to)),
        client.from('suggestions').select('dish_id,restaurant_id,seed').eq('user_id', userId).eq('meal', meal).eq('local_date', day).not('seed', 'is', null).order('created_at', { ascending: false }).order('id', { ascending: false }).limit(1).maybeSingle(),
        fetchAllPages((from, to) => client.from('feedback').select('restaurant_id').eq('user_id', userId).eq('positive', false).order('id').range(from, to)),
      ]);
      if ([settings, mappings, selections].some(result => result.error)) throw new Error('Unable to load data');
      const settingsRow = settings.data as SettingsRow | null, anchorRows = anchors as AnchorRow[];
      const anchor = anchorRows.find(a => a.id === mappings.data?.anchor_id);
      const selection = selections.data as SelectionRow | null;
      const blacklistRestaurantIds = computeBlockedRestaurantIds((negativeFeedback as Array<{ restaurant_id: string }>).map(row => row.restaurant_id));
      const rawMealTime = settingsRow?.meal_times && typeof settingsRow.meal_times === 'object' ? settingsRow.meal_times[meal] : null;
      return {
        anchor: settingsRow?.location_consent_granted && anchor && anchor.lat !== null && anchor.lng !== null ? { name: anchor.name, lat: Number(anchor.lat), lng: Number(anchor.lng) } : null,
        mealTime: typeof rawMealTime === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(rawMealTime) ? rawMealTime : null,
        settings: { avoid: settingsRow?.avoid_tags ?? [], window: settingsRow?.repeat_window ?? 7, minRating: Number(settingsRow?.min_rating ?? 4), minReviews: settingsRow?.min_reviews ?? DEFAULT_MIN_REVIEWS },
        blacklistRestaurantIds,
        dishes: (dishes as DishRow[]).map(d => ({ id: d.id, name: d.name, meals: d.meals, temp: d.temp, veg: d.is_veg, avoid: d.avoid_tags, imageUrl: typeof d.image_url === 'string' ? d.image_url : null })),
        restaurants: (restaurants as RestaurantRow[]).map(r => ({ id: r.id, name: r.name, rating: Number(r.rating), reviewCount: r.review_count, lat: r.lat === null ? null : Number(r.lat), lng: r.lng === null ? null : Number(r.lng), verified: !r.is_placeholder && !!r.verified_at, isPlaceholder: r.is_placeholder, isHidden: Boolean(r.is_hidden) })),
        links: (links as LinkRow[]).map(l => ({ dishId: l.dish_id, restaurantId: l.restaurant_id })),
        history: (history as HistoryRow[]).map(h => ({ id: h.dish_id, ago: agoDays(day, h.eaten_at) })).filter(h => h.ago >= 0),
        selection: selection ? { dishId: selection.dish_id, restaurantId: selection.restaurant_id, seed: selection.seed } : null,
      };
    },
    async save(userId, meal, day, selection) {
      if (userId !== session.id) throw new Error('Invalid user');
      const { error } = await serviceClient().from('suggestions').upsert({ user_id: session.id, meal, local_date: day, dish_id: selection.dishId, restaurant_id: selection.restaurantId, seed: selection.seed }, { onConflict: 'user_id,meal,local_date', defaultToNull: false });
      if (error) throw new Error('Unable to save suggestion');
    },
  };
}
