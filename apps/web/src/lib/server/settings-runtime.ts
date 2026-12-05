import { createUserClient, getAppOrigin } from './server-client';
import { createSettingsHandlers, SettingsConflictError, type Anchor, type Mappings, type Settings } from './settings';

async function handlers() {
  const client = await createUserClient();
  return createSettingsHandlers({
    origin: getAppOrigin(),
    async user() { const { data, error } = await client.auth.getUser(); return error || !data.user ? null : data.user.id; },
    async loadSettings(userId) {
      const { data: row, error } = await client.from('user_settings').select('*').eq('user_id', userId).maybeSingle();
      if (error) throw new Error('Settings unavailable');
      if (!row) return null;
      return { avoid: row.avoid_tags, mealTimes: row.meal_times, leadMinutes: row.lead_minutes, repeatWindowDays: row.repeat_window, minRating: Number(row.min_rating), locationConsentGranted: row.location_consent_granted, locationConsentUpdatedAt: row.location_consent_updated_at, onboardingCompleted: row.onboarding_completed, quietMode: row.quiet_mode, themePrefs: { themeId: row.theme, layout: row.theme_layout, blurPx: row.theme_blur, radiusPx: row.theme_radius } } as Settings;
    },
    async saveSettings(userId, settings) {
      const prefs = settings.themePrefs;
      const row = { user_id: userId, avoid_tags: settings.avoid, meal_times: settings.mealTimes, lead_minutes: settings.leadMinutes, repeat_window: settings.repeatWindowDays, min_rating: settings.minRating, location_consent_granted: settings.locationConsentGranted, onboarding_completed: settings.onboardingCompleted, ...(settings.quietMode === undefined ? {} : { quiet_mode: settings.quietMode }), ...(prefs ? { theme: prefs.themeId, theme_layout: prefs.layout, theme_blur: prefs.blurPx, theme_radius: prefs.radiusPx } : {}) };
      const { error } = await client.from('user_settings').upsert(row, { onConflict: 'user_id' });
      if (error) throw new Error('Settings unavailable');
    },
    async deleteSettings(userId) { const { error } = await client.from('user_settings').delete().eq('user_id', userId); if (error) throw new Error('Settings unavailable'); },
    async loadAnchors(userId) {
      const { data, error } = await client.from('anchors').select('anchor_key,name,address,lat,lng').eq('user_id', userId).not('anchor_key', 'is', null).order('anchor_key');
      if (error) throw new Error('Anchors unavailable');
      return (data ?? []).map(row => ({ key: row.anchor_key, label: row.name, address: row.address, lat: row.lat === null ? null : Number(row.lat), lng: row.lng === null ? null : Number(row.lng) })) as Anchor[];
    },
    async saveAnchors(_userId, anchors) {
      const { error } = await client.rpc('replace_keyed_anchors', { items: anchors });
      if (error?.code === '23514' || error?.code === '23505') throw new SettingsConflictError();
      if (error) throw new Error('Anchors unavailable');
    },
    async loadMappings(userId) {
      const [mappings, anchors] = await Promise.all([client.from('meal_anchors').select('meal,anchor_id').eq('user_id', userId), client.from('anchors').select('id,anchor_key').eq('user_id', userId)]);
      if (mappings.error || anchors.error) throw new Error('Mappings unavailable');
      const result: Partial<Mappings> = {};
      for (const row of mappings.data ?? []) { const meal: unknown = row.meal, key = anchors.data?.find(anchor => anchor.id === row.anchor_id)?.anchor_key; if ((meal === 'sang' || meal === 'trua' || meal === 'toi') && (key === 'home' || key === 'work')) result[meal] = key; }
      return result;
    },
    async saveMappings(userId, mappings) {
      const { data, error } = await client.from('anchors').select('id,anchor_key').eq('user_id', userId).in('anchor_key', ['home', 'work']);
      if (error) throw new Error('Mappings unavailable');
      const rows = (Object.entries(mappings) as [keyof Mappings, Mappings[keyof Mappings]][]).map(([meal, key]) => ({ user_id: userId, meal, anchor_id: data?.find(anchor => anchor.anchor_key === key)?.id }));
      if (rows.some(row => !row.anchor_id)) throw new SettingsConflictError();
      const result = await client.from('meal_anchors').upsert(rows, { onConflict: 'user_id,meal' });
      if (result.error?.code === '23503') throw new SettingsConflictError();
      if (result.error) throw new Error('Mappings unavailable');
    },
  });
}
export async function settingsRoute(request: Request, method: keyof Awaited<ReturnType<typeof handlers>>) {
  try { return await (await handlers())[method](request); }
  catch { return Response.json({ error: 'Dịch vụ cài đặt chưa sẵn sàng.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } }); }
}
