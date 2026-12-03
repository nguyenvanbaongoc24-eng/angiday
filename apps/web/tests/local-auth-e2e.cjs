/* global require, process, __dirname, fetch, URL, console */
/* eslint-disable @typescript-eslint/no-require-imports -- Standalone CommonJS local test runner. */
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { setTimeout: pause } = require('node:timers/promises');
const { randomUUID } = require('node:crypto');
const { chromium } = require('@playwright/test');
const { createClient } = require('@supabase/supabase-js');
const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publicKey, SUPABASE_SERVICE_ROLE_KEY: serviceKey, NEXT_PUBLIC_APP_URL: appUrl } = process.env;
if (process.env.ANGIDAY_LOCAL_AUTH_E2E !== '1' || !url || !publicKey || !serviceKey || appUrl !== 'http://127.0.0.1:3000' || !['127.0.0.1', 'localhost'].includes(new URL(url).hostname)) throw new Error('Explicit opt-in and local-only services required');
const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
let child, browser, userId, fixtureEmail, stage = 'prepare';
const assert = value => { if (!value) throw new Error('check failed'); };
const checked = result => { if (result.error) throw new Error('fixture operation failed'); return result.data; };
const checkPort = () => new Promise((resolve, reject) => {
  const server = net.createServer(); server.once('error', reject); server.listen(3000, '127.0.0.1', () => server.close(resolve));
});
async function findLink(email, seen) {
  for (let i = 0; i < 100; i++) {
    const res = await fetch('http://127.0.0.1:54324/api/v1/messages?limit=100');
    if (!res.ok) throw new Error('mail service unavailable');
    const body = await res.json();
    const item = body.messages.find(message => !seen.has(message.ID) && message.To?.some(to => to.Address === email));
    if (item) {
      seen.add(item.ID);
      const full = await (await fetch(`http://127.0.0.1:54324/api/v1/message/${item.ID}`)).json();
      const match = (full.HTML || '').match(/https?:\/\/[^\s"'<>]+\/auth\/v1\/verify\?[^\s"'<>]+/);
      if (!match) throw new Error('mail has no auth link');
      const link = match[0].replaceAll('&amp;', '&');
      if (new URL(link).origin !== new URL(url).origin) throw new Error('unexpected auth origin');
      return link;
    }
    await pause(200);
  }
  throw new Error('mail not delivered');
}
(async () => {
  const email = `e2e-${randomUUID().replaceAll('-', '')}@example.invalid`, seen = new Set(); fixtureEmail = email;
  await checkPort();
  stage = 'start'; child = spawn(process.execPath, [require.resolve('next/dist/bin/next'), 'start', '-p', '3000'], { cwd: path.resolve(__dirname, '..'), env: process.env, windowsHide: true, stdio: 'ignore' });
  let ready = false;
  for (let i = 0; i < 100; i++) { try { const res = await fetch(`${appUrl}/`); if (res.ok) { ready = true; break; } } catch { /* Wait for local server. */ } await pause(200); }
  assert(ready);
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext(); const page = await context.newPage(); await page.goto(appUrl);
  async function signIn() {
    stage = 'magic-link request';
    const status = await page.evaluate(async value => (await fetch('/api/auth/magic-link', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: value }) })).status, email);
    if (status !== 200) { console.error(`Magic-link status: ${status}; page path: ${new URL(page.url()).pathname}`); throw new Error('unexpected status'); }
    stage = 'mail delivery';
    const link = await findLink(email, seen);
    stage = 'magic-link navigation';
    try { await page.goto(link); } catch { throw new Error('auth navigation failed'); }
    stage = 'callback redirect';
    assert(new URL(page.url()).pathname === '/');
    stage = 'authenticated protected route';
    await page.goto(`${appUrl}/app`); assert(new URL(page.url()).pathname === '/app');
  }
  stage = 'signup'; await signIn();
  const users = checked(await admin.auth.admin.listUsers()); const user = users.users.find(item => item.email === email); assert(user); userId = user.id;
  const profile = checked(await admin.from('profiles').select('user_id').eq('user_id', userId)); assert(profile.length === 1);
  stage = 'signout';
  assert(await page.evaluate(async () => (await fetch('/api/auth/signout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).status) === 200);
  await page.goto(`${appUrl}/app`); assert(new URL(page.url()).pathname === '/login');
  await pause(1500);
  stage = 'signin'; await signIn();
  stage = 'fixtures';
  checked(await admin.from('user_settings').insert({ user_id: userId, location_consent_granted: true }));
  checked(await admin.from('anchors').insert({ user_id: userId, name: 'fixture', lat: 0, lng: 0 }));
  checked(await admin.from('eat_history').insert({ user_id: userId, dish_id: 'phobo', eaten_at: new Date().toISOString() }));
  checked(await admin.from('suggestions').insert({ user_id: userId, dish_id: 'phobo', meal: 'trua' }));
  checked(await admin.from('push_subscriptions').insert({ user_id: userId, endpoint: `fixture-${randomUUID()}`, p256dh: 'fixture', auth: 'fixture' }));
  const restaurants = checked(await admin.from('restaurants').select('id').limit(1)); assert(restaurants.length === 1);
  checked(await admin.from('feedback').insert({ user_id: userId, restaurant_id: restaurants[0].id, positive: true }));
  stage = 'delete';
  const deleteStatus = await page.evaluate(async () => (await fetch('/api/account', { method: 'DELETE', credentials: 'same-origin', headers: { Accept: 'application/json' } })).status);
  if (deleteStatus !== 200) { console.error(`Delete status: ${deleteStatus}`); throw new Error('unexpected status'); }
  stage = 'verify removed rows';
  for (const table of ['profiles', 'user_settings', 'anchors', 'eat_history', 'suggestions', 'push_subscriptions', 'feedback']) {
    const rows = checked(await admin.from(table).select('user_id').eq('user_id', userId)); assert(rows.length === 0);
  }
  const deleted = await admin.auth.admin.getUserById(userId); assert(!deleted.data.user);
  stage = 'verify redirect after deletion';
  await page.goto(`${appUrl}/app`); assert(new URL(page.url()).pathname === '/login');
  userId = undefined;
  console.log('PASS signup, signout, sign-in, protected redirect and account deletion (local Supabase + Chromium)');
})().catch(() => { console.error(`FAIL at ${stage}`); process.exitCode = 1; }).finally(async () => {
  if (browser) await browser.close(); if (child) child.kill();
  try {
    if (!userId && fixtureEmail) { const users = checked(await admin.auth.admin.listUsers()); userId = users.users.find(item => item.email === fixtureEmail)?.id; }
    if (userId) checked(await admin.auth.admin.deleteUser(userId));
    if (fixtureEmail) {
      const response = await fetch('http://127.0.0.1:54324/api/v1/messages?limit=100');
      if (!response.ok) throw new Error('mail service unavailable');
      const messages = (await response.json()).messages.filter(message => message.To?.some(to => to.Address === fixtureEmail));
      const ids = messages.map(message => message.ID);
      if (ids.length && !(await fetch('http://127.0.0.1:54324/api/v1/messages', { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ IDs: ids }) })).ok) throw new Error('mail cleanup failed');
    }
  } catch { console.error('FAIL cleaning synthetic local fixtures'); process.exitCode = 1; }
});
