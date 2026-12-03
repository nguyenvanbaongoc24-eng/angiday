/* global self, fetch, URL */
/* Angiday PWA Service Worker (A2.2 shell + C2.3 push & notificationclick handlers). */

const DEFAULT_TITLE = 'Angiday – Gợi ý bữa ăn';
const DEFAULT_BODY = 'Mở Angiday để xem món gợi ý hôm nay.';
const DEFAULT_ICON = '/icons/icon-192.png';
const SUGGESTION_ID_RE = /^[a-z0-9_-]{1,100}$/i;

function sanitizeSuggestionId(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return SUGGESTION_ID_RE.test(trimmed) ? trimmed : null;
}

function sanitizeIconPath(raw) {
  if (typeof raw !== 'string') return DEFAULT_ICON;
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\') ||
    /[\r\n\t]/.test(trimmed)
  ) {
    return DEFAULT_ICON;
  }
  try {
    const parsed = new URL(trimmed, self.location.origin);
    if (parsed.origin !== self.location.origin) {
      return DEFAULT_ICON;
    }
    return parsed.pathname;
  } catch {
    return DEFAULT_ICON;
  }
}

function isSameOriginUrl(url) {
  if (typeof url !== 'string') return false;
  try {
    return new URL(url).origin === self.location.origin;
  } catch {
    return false;
  }
}

function buildTargetUrl(suggestionId) {
  const validId = sanitizeSuggestionId(suggestionId);
  const path = validId ? `/s/${encodeURIComponent(validId)}` : '/';
  return new URL(path, self.location.origin).href;
}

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

self.addEventListener('push', (event) => {
  let payload = {};
  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = parsed;
      }
    } catch {
      payload = {};
    }
  }

  const title =
    typeof payload.title === 'string' && payload.title.trim().length > 0
      ? payload.title.trim()
      : DEFAULT_TITLE;
  const body =
    typeof payload.body === 'string' && payload.body.trim().length > 0
      ? payload.body.trim()
      : DEFAULT_BODY;
  const icon = sanitizeIconPath(payload.icon);
  const suggestionId = sanitizeSuggestionId(
    payload.data && typeof payload.data === 'object'
      ? payload.data.suggestionId
      : null,
  );

  // Omit `actions` array for full iOS 16.4+ installed PWA compatibility.
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon,
      badge: DEFAULT_ICON,
      data: { suggestionId },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const suggestionId =
    event.notification.data && typeof event.notification.data === 'object'
      ? event.notification.data.suggestionId
      : null;
  const targetUrl = buildTargetUrl(suggestionId);

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if (isSameOriginUrl(client.url)) {
            if (typeof client.navigate === 'function') {
              return client
                .navigate(targetUrl)
                .then((navigated) =>
                  navigated ? navigated.focus() : self.clients.openWindow(targetUrl),
                )
                .catch(() => self.clients.openWindow(targetUrl));
            }
            return client.focus();
          }
        }
        return self.clients.openWindow(targetUrl);
      }),
  );
});
