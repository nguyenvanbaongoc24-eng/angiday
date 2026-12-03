import type { SupabaseClient } from '@supabase/supabase-js';
import type { VapidKeys } from '@block65/webcrypto-web-push';
import { suggestionSeed } from '@angiday/engine';
import { createSuggestionService } from '../../../apps/web/src/lib/server/suggestion';
import { suggestionRepository } from '../../../apps/web/src/lib/server/suggestion-repository';
import { fetchAllPages } from '../../../apps/web/src/lib/server/pagination';
import { createWeatherService, type WeatherResult } from '../../../apps/web/src/lib/server/weather';
import { sendWebPush } from './push';
import type { SchedulerRepository, ScheduledUser } from './runner';

interface Options { fetcher?: typeof fetch; weather?: { get(lat: number, lng: number): Promise<WeatherResult> } }
export function createSchedulerRepository(client: SupabaseClient, vapid: VapidKeys, options: Options = {}): SchedulerRepository {
  const expected = new Map<string, { dishId: string; restaurantId: string }>();
  const weather = options.weather ?? createWeatherService();
  return {
    async keepAlive() { const { error } = await client.from('dishes').select('id').limit(1); if (error) throw new Error('Database unavailable'); },
    async users() {
      const rows = await fetchAllPages((from, to) => client.from('user_settings').select('user_id,meal_times,lead_minutes,quiet_mode').eq('location_consent_granted', true).order('user_id').range(from, to));
      return rows.map(row => ({ id: row.user_id, mealTimes: row.meal_times, leadMinutes: row.lead_minutes, quietMode: row.quiet_mode })) as ScheduledUser[];
    },
    async prepare(userId, due, now) {
      const service = createSuggestionService({ repository: suggestionRepository({ id: userId, client }, () => client), weather, now: () => now });
      let result = await service.getForDate(userId, due.meal, due.localDate);
      if (!result.suggestion) return null;
      const first = result.suggestion;
      const { error } = await client.from('suggestions').upsert({ user_id: userId, meal: due.meal, local_date: due.localDate, notify_at: due.notifyAt, dish_id: first.dish.id, restaurant_id: first.restaurant.id, seed: suggestionSeed(userId, due.localDate, due.meal) }, { onConflict: 'user_id,meal,local_date', ignoreDuplicates: true, defaultToNull: false });
      if (error) throw new Error('Selection unavailable');
      const selection = await client.from('suggestions').select('id,dish_id,restaurant_id,sent_at,delivery_claimed_at,notify_at').eq('user_id', userId).eq('meal', due.meal).eq('local_date', due.localDate).single();
      if (selection.error || !selection.data) throw new Error('Selection unavailable');
      const row = selection.data;
      if (row.sent_at || row.delivery_claimed_at) return null;
      if (row.dish_id !== first.dish.id || row.restaurant_id !== first.restaurant.id) result = await service.getForDate(userId, due.meal, due.localDate);
      const item = result.suggestion;
      if (!item || row.dish_id !== item.dish.id || row.restaurant_id !== item.restaurant.id) return null;
      if (!row.notify_at) { const update = await client.from('suggestions').update({ notify_at: due.notifyAt }).eq('id', row.id).is('notify_at', null); if (update.error) throw new Error('Selection unavailable'); }
      expected.set(row.id, { dishId: item.dish.id, restaurantId: item.restaurant.id });
      const distance = item.restaurant.distanceM === null ? 'chưa rõ khoảng cách' : `${item.restaurant.distanceM} m`;
      return { id: row.id, payload: { title: item.dish.name, body: `${item.restaurant.name} · ${distance} · ${item.reasons[0] ?? ''}`, icon: '/icons/icon-192.png', data: { suggestionId: row.id } } };
    },
    async claim(id, now) {
      const item = expected.get(id); if (!item) return false;
      const { data, error } = await client.from('suggestions').update({ delivery_claimed_at: now.toISOString() }).eq('id', id).eq('dish_id', item.dishId).eq('restaurant_id', item.restaurantId).is('delivery_claimed_at', null).is('sent_at', null).select('id').maybeSingle();
      if (error) throw new Error('Claim unavailable'); return !!data;
    },
    async subscriptions(userId) {
      const rows = await fetchAllPages((from, to) => client.from('push_subscriptions').select('id,endpoint,p256dh,auth').eq('user_id', userId).order('id').range(from, to));
      return rows.map(row => ({ id: row.id, endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } }));
    },
    async send(subscription, payload) { return sendWebPush(subscription, payload, vapid, options.fetcher); },
    async prune(id) { const { error } = await client.from('push_subscriptions').delete().eq('id', id); if (error) throw new Error('Cleanup unavailable'); },
    async finish(id, status) { const { error } = await client.from('suggestions').update({ delivery_status: status, ...(status === 'sent' ? { sent_at: new Date().toISOString() } : {}) }).eq('id', id); if (error) throw new Error('Status unavailable'); },
  };
}
