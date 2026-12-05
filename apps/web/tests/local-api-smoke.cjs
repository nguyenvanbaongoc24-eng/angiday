/* global require, process, __dirname, fetch, URL, console */
/* eslint-disable @typescript-eslint/no-require-imports -- Standalone CommonJS smoke runner. */
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { setTimeout: pause } = require('node:timers/promises');
const { performance } = require('node:perf_hooks');
const { randomUUID } = require('node:crypto');
const { createClient } = require('@supabase/supabase-js');
const { createServerClient } = require('@supabase/ssr');
const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publicKey, SUPABASE_SERVICE_ROLE_KEY: serviceKey } = process.env;

// This creates and removes synthetic fixtures. Never run against a remote service.
if (!url || !publicKey || !serviceKey || !['localhost', '127.0.0.1'].includes(new URL(url).hostname) || process.env.ANGIDAY_LOCAL_SMOKE !== '1') {
  throw new Error('Explicit opt-in and a loopback Supabase URL are required');
}
const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const app = path.resolve(__dirname, '..');
let stage = 'prepare', child, userId;
let dishIds = [], restaurantIds = [];
const check = result => { if (result.error) throw new Error('fixture operation failed'); return result.data; };
const freePort = () => new Promise((resolve, reject) => {
  const server = net.createServer(); server.once('error', reject);
  server.listen(0, '127.0.0.1', () => { const port = server.address().port; server.close(() => resolve(port)); });
});
(async () => {
  const unique = randomUUID().replaceAll('-', '');
  const email = `test-${unique}@example.invalid`, password = `T-${unique}z9`;
  const user = check(await admin.auth.admin.createUser({ email, password, email_confirm: true })).user;
  userId = user.id;
  check(await admin.from('user_settings').insert({ user_id: userId, min_rating: 4.8, location_consent_granted: true }));
  const anchor = check(await admin.from('anchors').insert({ user_id: userId, name: 'test', lat: 0, lng: 0 }).select('id').single());
  check(await admin.from('meal_anchors').insert({ user_id: userId, meal: 'trua', anchor_id: anchor.id }));
  dishIds = [`testa${unique}`, `testb${unique}`];
  check(await admin.from('dishes').insert(dishIds.map(id => ({ id, name: 'fixture', meals: ['trua'], temp: 'tt', is_veg: false, avoid_tags: [], illustration: {} }))));
  const spots = check(await admin.from('restaurants').insert([{ name: 'fixture1', area: 'test', rating: 4.9, review_count: 100, lat: 0.001, lng: 0.001, is_placeholder: false, verified_at: new Date().toISOString() }, { name: 'fixture2', area: 'test', rating: 4.9, review_count: 100, lat: 0.002, lng: 0.002, is_placeholder: false, verified_at: new Date().toISOString() }]).select('id'));
  restaurantIds = spots.map(spot => spot.id);
  check(await admin.from('dish_restaurants').insert(dishIds.map((id, i) => ({ dish_id: id, restaurant_id: spots[i].id }))));
  const jar = new Map();
  const client = createServerClient(url, publicKey, { cookies: { getAll: () => Array.from(jar, ([name, value]) => ({ name, value })), setAll: entries => entries.forEach(({ name, value }) => jar.set(name, value)) } });
  check(await client.auth.signInWithPassword({ email, password }));
  const cookie = Array.from(jar, ([key, value]) => `${key}=${encodeURIComponent(value)}`).join('; ');
  const port = await freePort(), base = `http://127.0.0.1:${port}`;
  stage = 'start';
  const preload = path.join(__dirname, 'weather-preload.cjs').replaceAll('\\', '/');
  child = spawn(process.execPath, [require.resolve('next/dist/bin/next'), 'start', '-p', String(port)], { cwd: app, env: { ...process.env, NODE_OPTIONS: `--require "${preload}"` }, windowsHide: true, stdio: 'ignore' });
  let ready = false;
  for (let i = 0; i < 100; i++) { try { const res = await fetch(`${base}/api/suggestion?meal=trua`); if (res.status === 401) { ready = true; break; } } catch { /* Wait for the local server to start. */ } await pause(200); }
  if (!ready) throw new Error('server not ready');
  const get = () => fetch(`${base}/api/suggestion?meal=trua`, { headers: { cookie } });
  stage = 'initial'; let res = await get(); if (res.status !== 200) throw new Error('initial status'); const first = await res.json();
  if (!dishIds.includes(first.suggestion?.dish?.id) || first.weather.temperatureC !== 33) throw new Error('initial result');
  stage = 'shuffle'; res = await fetch(`${base}/api/suggestion/shuffle`, { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify({ meal: 'trua' }) });
  if (res.status !== 200) throw new Error('shuffle status'); let shuffled = await res.json();
  if (!shuffled.suggestion || shuffled.suggestion.dish.id === first.suggestion.dish.id) throw new Error('unchanged dish');
  const selectionRows = check(await admin.from('suggestions').select('id').eq('user_id', userId).eq('meal', 'trua'));
  if (selectionRows.length !== 1) throw new Error('selection uniqueness');
  check(await admin.from('suggestions').update({ sent_at: '2026-12-03T04:30:00Z', notify_at: '2026-12-03T04:30:00Z' }).eq('id', selectionRows[0].id));
  stage = 'reload'; res = await get(); if (res.status !== 200 || (await res.json()).suggestion?.dish.id !== shuffled.suggestion.dish.id) throw new Error('selection did not persist');
  res = await fetch(`${base}/api/suggestion/shuffle`, { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify({ meal: 'trua' }) });
  if (res.status !== 200) throw new Error('second shuffle status'); shuffled = await res.json();
  const afterSecondShuffle = check(await admin.from('suggestions').select('id,sent_at,notify_at').eq('user_id', userId).eq('meal', 'trua'));
  if (afterSecondShuffle.length !== 1 || !afterSecondShuffle[0].sent_at || !afterSecondShuffle[0].notify_at) throw new Error('duplicate selection or lost delivery state');
  stage = 'timing'; const samples = [];
  for (let i = 0; i < 10; i++) { const t = performance.now(); res = await get(); await res.arrayBuffer(); samples.push(performance.now() - t); if (res.status !== 200) throw new Error('timing status'); }
  stage = 'history'; res = await fetch(`${base}/api/history`, { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify({ dishId: shuffled.suggestion.dish.id }) });
  if (res.status !== 201) throw new Error('history status');
  res = await fetch(`${base}/api/history`, { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify({ dishId: `missing${unique}` }) });
  if (res.status !== 400) throw new Error('invalid dish status');
  res = await get(); if (res.status !== 200 || (await res.json()).suggestion?.dish.id === shuffled.suggestion.dish.id) throw new Error('history filter');
  stage = 'placeholder';
  check(await admin.from('restaurants').update({ is_placeholder: true, verified_at: null, lat: null, lng: null }).in('id', restaurantIds));
  res = await get(); if (res.status !== 200) throw new Error('placeholder status');
  const placeholder = (await res.json()).suggestion;
  if (!placeholder?.restaurant?.is_placeholder || placeholder.restaurant.distanceM !== null || placeholder.directions !== null || !placeholder.restaurant.name.startsWith('Quán minh họa:')) throw new Error('placeholder contract');
  stage = 'settings';
  if ((await fetch(`${base}/api/settings`)).status !== 401) throw new Error('settings authentication');
  const settings = { avoid: ['noitang'], mealTimes: { sang: '07:30', trua: '12:00', toi: '19:00' }, leadMinutes: 30, repeatWindowDays: 7, minRating: 4.8, locationConsentGranted: true, locationConsentUpdatedAt: null, onboardingCompleted: true, themePrefs: { themeId: 'aurora', layout: 'big', blurPx: 18, radiusPx: 22 } };
  const put = (resource, data) => fetch(`${base}/api/${resource}`, { method: 'PUT', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify(data) });
  if ((await put('settings', { settings })).status !== 200) throw new Error('settings save');
  if ((await put('settings', { settings: { ...settings, quietMode: true } })).status !== 200) throw new Error('quiet mode save');
  if ((await put('settings', { settings })).status !== 200) throw new Error('settings save without quiet mode');
  res = await fetch(`${base}/api/settings`, { headers: { cookie } });
  if ((await res.json()).settings?.quietMode !== true) throw new Error('quiet mode overwritten');
  if ((await put('anchors', { anchors: [{ key: 'home', label: 'fixture-home', address: '', lat: 10.12349, lng: 106.54351 }] })).status !== 200) throw new Error('anchors save');
  res = await fetch(`${base}/api/anchors`, { headers: { cookie } }); const loaded = await res.json();
  if (res.status !== 200 || loaded.anchors[0]?.lat !== 10.123 || loaded.anchors[0]?.lng !== 106.544) throw new Error('rounding');
  if ((await put('meal-anchors', { mappings: { sang: 'home', trua: 'home', toi: 'home' } })).status !== 200) throw new Error('meal mapping');
  if ((await put('settings', { settings: { ...settings, locationConsentGranted: false } })).status !== 200) throw new Error('consent revoke');
  res = await fetch(`${base}/api/anchors`, { headers: { cookie } }); const revoked = await res.json();
  if (revoked.anchors[0]?.lat !== null || revoked.anchors[0]?.lng !== null) throw new Error('coordinates not removed');
  if ((await put('anchors', { anchors: [{ key: 'home', label: 'fixture-home', address: '', lat: 10, lng: 106 }] })).status !== 409) throw new Error('consent bypass');
  const maxMs = Math.round(Math.max(...samples));
  if (samples.some(n => n >= 500)) throw new Error('warm-cache latency exceeded 500ms');
  console.log(JSON.stringify({ outcome: 'PASS', samples: samples.length, maxMs, history: 'PASS', persistence: 'PASS', placeholder: 'PASS', settings: 'PASS' }));
})().catch(() => { console.error(`FAIL at ${stage}`); process.exitCode = 1; }).finally(async () => {
  if (child) child.kill();
  try {
    if (userId) check(await admin.auth.admin.deleteUser(userId));
    if (dishIds.length) check(await admin.from('dishes').delete().in('id', dishIds));
    if (restaurantIds.length) check(await admin.from('restaurants').delete().in('id', restaurantIds));
  } catch { console.error('FAIL cleaning synthetic local fixtures'); process.exitCode = 1; }
});
