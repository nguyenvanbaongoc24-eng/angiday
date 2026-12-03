/* global self, fetch */
/* Minimal PWA shell service worker (A2.2).
 * C2.3 (Lane C) will add Web Push (`push` and `notificationclick`) handlers here.
 */

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  // Pass through to network; keep shell lightweight so auth and API routes stay fresh.
  event.respondWith(fetch(event.request));
});
