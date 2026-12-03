import { describe, expect, it, vi } from 'vitest';
import { createSettingsHandlers } from './settings';

const origin = 'https://angiday.example';
const settings = { avoid: ['noitang'], mealTimes: { sang: '07:30', trua: '12:00', toi: '19:00' }, leadMinutes: 30, repeatWindowDays: 7, minRating: 4, locationConsentGranted: true, locationConsentUpdatedAt: null, onboardingCompleted: true, themePrefs: { themeId: 'aurora', layout: 'big', blurPx: 18, radiusPx: 22 } };
const anchors = [{ key: 'home', label: 'Nhà', address: '', lat: 10.12349, lng: 106.54351 }];
function req(path: string, method: string, body?: unknown) { return new Request(`${origin}${path}`, { method, headers: { origin, 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }); }
function setup(user: string | null = 'verified') {
  const saveSettings = vi.fn(async () => {}), saveAnchors = vi.fn(async () => {}), saveMappings = vi.fn(async () => {}), deleteSettings = vi.fn(async () => {});
  const handlers = createSettingsHandlers({ origin, user: async () => user, loadSettings: async () => null, loadAnchors: async () => [], loadMappings: async () => ({}), saveSettings, saveAnchors, saveMappings, deleteSettings });
  return { handlers, saveSettings, saveAnchors, saveMappings, deleteSettings };
}
describe('settings and anchors API', () => {
  it('requires a verified session on all routes', async () => {
    const { handlers } = setup(null);
    for (const response of await Promise.all([handlers.getSettings(req('/api/settings', 'GET')), handlers.putSettings(req('/api/settings', 'PUT', { settings })), handlers.getAnchors(req('/api/anchors', 'GET')), handlers.putAnchors(req('/api/anchors', 'PUT', { anchors })), handlers.putMappings(req('/api/meal-anchors', 'PUT', { mappings: {} }))])) expect(response.status).toBe(401);
  });
  it('validates settings and rejects out of range or malformed values', async () => {
    const { handlers, saveSettings } = setup();
    expect((await handlers.putSettings(req('/api/settings', 'PUT', { settings: { ...settings, leadMinutes: 20 } }))).status).toBe(400);
    expect((await handlers.putSettings(req('/api/settings', 'PUT', { settings: { ...settings, mealTimes: { ...settings.mealTimes, trua: '25:00' } } }))).status).toBe(400);
    expect((await handlers.putSettings(req('/api/settings', 'PUT', { settings }))).status).toBe(200);
    expect(saveSettings).toHaveBeenCalledWith('verified', settings);
  });
  it('accepts a configurable quiet mode and rejects non-boolean values', async () => {
    const { handlers, saveSettings } = setup();
    expect((await handlers.putSettings(req('/api/settings', 'PUT', { settings: { ...settings, quietMode: true } }))).status).toBe(200);
    expect(saveSettings).toHaveBeenCalledWith('verified', { ...settings, quietMode: true });
    expect((await handlers.putSettings(req('/api/settings', 'PUT', { settings: { ...settings, quietMode: 'yes' } }))).status).toBe(400);
  });
  it('rounds both coordinates before persistence, rejects incomplete or invalid coordinates', async () => {
    const { handlers, saveAnchors } = setup();
    expect((await handlers.putAnchors(req('/api/anchors', 'PUT', { anchors }))).status).toBe(200);
    expect(saveAnchors).toHaveBeenCalledWith('verified', [{ ...anchors[0], lat: 10.123, lng: 106.544 }]);
    expect((await handlers.putAnchors(req('/api/anchors', 'PUT', { anchors: [{ ...anchors[0], lat: null }] }))).status).toBe(400);
    expect((await handlers.putAnchors(req('/api/anchors', 'PUT', { anchors: [{ ...anchors[0], lat: 91 }] }))).status).toBe(400);
  });
  it('validates meal mappings and uses the verified identity', async () => {
    const { handlers, saveMappings } = setup();
    expect((await handlers.putMappings(req('/api/meal-anchors', 'PUT', { mappings: { sang: 'home', trua: 'work', toi: 'home' }, userId: 'forged' }))).status).toBe(200);
    expect(saveMappings).toHaveBeenCalledWith('verified', { sang: 'home', trua: 'work', toi: 'home' });
    expect((await handlers.putMappings(req('/api/meal-anchors', 'PUT', { mappings: { sang: 'other' } }))).status).toBe(400);
  });
  it('deletes only the verified user settings and anchors', async () => {
    const { handlers, deleteSettings, saveAnchors } = setup();
    expect((await handlers.deleteSettings(req('/api/settings', 'DELETE'))).status).toBe(200);
    expect(deleteSettings).toHaveBeenCalledWith('verified');
    expect((await handlers.deleteAnchors(req('/api/anchors', 'DELETE'))).status).toBe(200);
    expect(saveAnchors).toHaveBeenCalledWith('verified', []);
  });
});
