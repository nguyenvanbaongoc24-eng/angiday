/* global process, console, Buffer, URL */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.env.MOCK_SUPABASE_PORT || 54399);
const DEFAULT_USER_ID = '00000000-0000-4000-8000-000000000001';
const TOKEN_USERS = new Map([
  ['e2e-valid-token', { id: DEFAULT_USER_ID, email: 'ngoc@angiday.vn' }],
  [
    'e2e-home-api-token',
    { id: '00000000-0000-4000-8000-000000000002', email: 'home-api@angiday.vn' },
  ],
  [
    'e2e-settings-f4-token',
    {
      id: '00000000-0000-4000-8000-000000000003',
      email: 'settings-f4@angiday.vn',
    },
  ],
  [
    'e2e-mobile-f6-token',
    {
      id: '00000000-0000-4000-8000-000000000004',
      email: 'mobile-f6@angiday.vn',
    },
  ],
  [
    'e2e-push-g1-token',
    {
      id: '00000000-0000-4000-8000-000000000005',
      email: 'push-g1@angiday.vn',
    },
  ],
  [
    'e2e-onboarding-h1-token',
    {
      id: '00000000-0000-4000-8000-000000000006',
      email: 'onboarding-h1@angiday.vn',
    },
  ],
]);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SEED_PATH = path.resolve(__dirname, '../data/dishes.seed.json');
const SEED_DATA = JSON.parse(fs.readFileSync(SEED_PATH, 'utf8'));

const SEED_DISHES = SEED_DATA.dishes.map((d) => ({
  id: d.id,
  name: d.name,
  meals: d.meals,
  temp: d.temp,
  is_veg: Boolean(d.is_veg ?? d.veg),
  avoid_tags: Array.isArray(d.avoid_tags)
    ? d.avoid_tags
    : Array.isArray(d.avoid)
      ? d.avoid
      : [],
  illustration: d.illustration ?? null,
}));

const SEED_RESTAURANTS = SEED_DATA.dishes.map((d, index) => ({
  id: `20000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
  name: d.restaurant.name,
  area: d.restaurant.area ?? 'Quận 1',
  rating: Number(d.restaurant.rating),
  review_count: Number(d.restaurant.review_count ?? d.restaurant.reviewCount ?? 150),
  lat: null,
  lng: null,
  verified_at: null,
  is_placeholder: true,
  is_hidden: false,
}));

const SEED_LINKS = SEED_DATA.dishes.map((d, index) => ({
  dish_id: d.id,
  restaurant_id: SEED_RESTAURANTS[index].id,
}));

/**
 * Lightweight local mock Supabase Auth + PostgREST server for Playwright e2e verification.
 * State is isolated per authenticated user ID so parallel Playwright specs never collide.
 */
const userStores = new Map();
let seqId = 1;

function getStore(userId) {
  let store = userStores.get(userId);
  if (!store) {
    store = {
      settings: null,
      anchors: [],
      mappings: [],
      history: [],
      suggestions: [],
      feedback: [],
      pushSubscriptions: [],
    };
    userStores.set(userId, store);
  }
  return store;
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      if (!text) return resolve(null);
      try {
        resolve(JSON.parse(text));
      } catch {
        resolve(null);
      }
    });
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
}

function eqFilter(searchParams, key) {
  const raw = searchParams.get(key);
  if (!raw || !raw.startsWith('eq.')) return null;
  return raw.slice(3);
}

function resolveUser(authHeader) {
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice('Bearer '.length);
  return TOKEN_USERS.get(token) ?? null;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
  const pathname = url.pathname;
  const auth = req.headers.authorization || '';
  const user = resolveUser(auth);
  const isAuthed = Boolean(user);
  const isService = auth === 'Bearer e2e-service-role-key';
  const accept = req.headers.accept || '';
  const wantsObject = accept.includes('application/vnd.pgrst.object+json');

  if (pathname === '/auth/v1/user') {
    if (user) {
      return sendJson(res, 200, {
        id: user.id,
        aud: 'authenticated',
        role: 'authenticated',
        email: user.email,
      });
    }
    return sendJson(res, 401, { message: 'Invalid JWT' });
  }

  if (pathname === '/auth/v1/otp' && req.method === 'POST') {
    return sendJson(res, 200, {});
  }

  if (pathname === '/auth/v1/logout' && req.method === 'POST') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (pathname === '/rest/v1/rpc/reserve_weather_units' && req.method === 'POST') {
    if (!isService && !isAuthed) {
      return sendJson(res, 401, { message: 'Unauthorized' });
    }
    // Return false so weather falls back deterministically in 0ms without hitting Open-Meteo in CI.
    return sendJson(res, 200, false);
  }

  if (pathname === '/rest/v1/user_settings') {
    if (!user) return sendJson(res, 401, { message: 'Unauthorized' });
    const store = getStore(user.id);
    if (req.method === 'GET') {
      if (wantsObject) {
        return sendJson(res, 200, store.settings);
      }
      return sendJson(res, 200, store.settings ? [store.settings] : []);
    }
    if (req.method === 'POST' || req.method === 'PATCH') {
      const body = await readBody(req);
      const row = Array.isArray(body) ? body[0] : body;
      store.settings = {
        ...store.settings,
        ...row,
        user_id: user.id,
        location_consent_updated_at: row?.location_consent_granted
          ? new Date().toISOString()
          : store.settings?.location_consent_updated_at ?? null,
      };
      if (!store.settings.location_consent_granted) {
        store.anchors = store.anchors.map((a) => ({ ...a, lat: null, lng: null }));
      }
      return sendJson(res, 201, [store.settings]);
    }
    if (req.method === 'DELETE') {
      store.settings = null;
      store.anchors = store.anchors.map((a) => ({ ...a, lat: null, lng: null }));
      return sendJson(res, 200, []);
    }
  }

  if (pathname === '/rest/v1/anchors') {
    if (!user) return sendJson(res, 401, { message: 'Unauthorized' });
    const store = getStore(user.id);
    if (req.method === 'GET') {
      return sendJson(res, 200, store.anchors);
    }
  }

  if (pathname === '/rest/v1/rpc/replace_keyed_anchors' && req.method === 'POST') {
    if (!user) return sendJson(res, 401, { message: 'Unauthorized' });
    const store = getStore(user.id);
    const body = await readBody(req);
    const items = Array.isArray(body?.items) ? body.items : [];
    const hasCoords = items.some((i) => i.lat !== null || i.lng !== null);
    if (hasCoords && !store.settings?.location_consent_granted) {
      return sendJson(res, 400, {
        code: '23514',
        message: 'location consent required',
      });
    }
    const suffix = user.id.slice(-12);
    store.anchors = items.map((item) => ({
      id:
        item.key === 'home'
          ? `10000000-0000-4000-8001-${suffix}`
          : `10000000-0000-4000-8002-${suffix}`,
      user_id: user.id,
      anchor_key: item.key,
      name: item.label,
      address: item.address ?? '',
      lat: item.lat,
      lng: item.lng,
    }));
    const validIds = new Set(store.anchors.map((a) => a.id));
    store.mappings = store.mappings.filter((m) => validIds.has(m.anchor_id));
    return sendJson(res, 200, null);
  }

  if (pathname === '/rest/v1/meal_anchors') {
    if (!user) return sendJson(res, 401, { message: 'Unauthorized' });
    const store = getStore(user.id);
    if (req.method === 'GET') {
      const mealFilter = eqFilter(url.searchParams, 'meal');
      const filtered = mealFilter
        ? store.mappings.filter((m) => m.meal === mealFilter)
        : store.mappings;
      if (wantsObject) {
        return sendJson(res, 200, filtered[0] ?? null);
      }
      return sendJson(res, 200, filtered);
    }
    if (req.method === 'POST') {
      const body = await readBody(req);
      const rows = Array.isArray(body) ? body : [body];
      const byMeal = new Map(store.mappings.map((m) => [m.meal, m]));
      for (const r of rows) {
        if (r?.meal && r?.anchor_id) {
          byMeal.set(r.meal, {
            user_id: user.id,
            meal: r.meal,
            anchor_id: r.anchor_id,
          });
        }
      }
      store.mappings = Array.from(byMeal.values());
      return sendJson(res, 201, store.mappings);
    }
  }

  if (pathname === '/rest/v1/dishes') {
    if (!isAuthed && !isService) return sendJson(res, 401, { message: 'Unauthorized' });
    if (req.method === 'GET') {
      return sendJson(res, 200, SEED_DISHES);
    }
  }

  if (pathname === '/rest/v1/restaurants') {
    if (!isAuthed && !isService) return sendJson(res, 401, { message: 'Unauthorized' });
    if (req.method === 'GET') {
      return sendJson(res, 200, SEED_RESTAURANTS);
    }
  }

  if (pathname === '/rest/v1/dish_restaurants') {
    if (!isAuthed && !isService) return sendJson(res, 401, { message: 'Unauthorized' });
    if (req.method === 'GET') {
      return sendJson(res, 200, SEED_LINKS);
    }
  }

  if (pathname === '/rest/v1/eat_history') {
    if (!user) return sendJson(res, 401, { message: 'Unauthorized' });
    const store = getStore(user.id);
    if (req.method === 'GET') {
      return sendJson(res, 200, store.history);
    }
    if (req.method === 'POST') {
      const body = await readBody(req);
      const row = Array.isArray(body) ? body[0] : body;
      if (!SEED_DISHES.some((d) => d.id === row?.dish_id)) {
        return sendJson(res, 409, { code: '23503', message: 'invalid dish_id' });
      }
      const entry = {
        id: `30000000-0000-4000-8000-${String(seqId++).padStart(12, '0')}`,
        user_id: user.id,
        dish_id: row.dish_id,
        eaten_at: row.eaten_at || new Date().toISOString(),
      };
      store.history = [entry, ...store.history];
      return sendJson(res, 201, [entry]);
    }
  }

  if (pathname === '/rest/v1/suggestions') {
    if (!isAuthed && !isService) return sendJson(res, 401, { message: 'Unauthorized' });
    if (req.method === 'GET') {
      const userIdFilter = eqFilter(url.searchParams, 'user_id') ?? user?.id ?? DEFAULT_USER_ID;
      const store = getStore(userIdFilter);
      const idFilter = eqFilter(url.searchParams, 'id');
      const mealFilter = eqFilter(url.searchParams, 'meal');
      const dayFilter = eqFilter(url.searchParams, 'local_date');
      const filtered = store.suggestions
        .filter(
          (s) =>
            (!idFilter || s.id === idFilter) &&
            (!mealFilter || s.meal === mealFilter) &&
            (!dayFilter || s.local_date === dayFilter),
        )
        .map((s) => ({
          ...s,
          dishes: SEED_DISHES.find((d) => d.id === s.dish_id) ?? null,
          restaurants: SEED_RESTAURANTS.find((r) => r.id === s.restaurant_id) ?? null,
        }));
      if (wantsObject) {
        return sendJson(res, 200, filtered[0] ?? null);
      }
      return sendJson(res, 200, filtered);
    }
    if (req.method === 'POST') {
      const body = await readBody(req);
      const row = Array.isArray(body) ? body[0] : body;
      const targetUserId = row.user_id || user?.id || DEFAULT_USER_ID;
      const store = getStore(targetUserId);
      const entry = {
        id: row.id || `40000000-0000-4000-8000-${String(seqId++).padStart(12, '0')}`,
        user_id: targetUserId,
        meal: row.meal,
        local_date: row.local_date,
        dish_id: row.dish_id,
        restaurant_id: row.restaurant_id,
        seed: row.seed,
        opened_at: null,
        directions_clicked_at: null,
        created_at: new Date().toISOString(),
      };
      store.suggestions = [
        entry,
        ...store.suggestions.filter(
          (s) => !(s.meal === entry.meal && s.local_date === entry.local_date),
        ),
      ];
      return sendJson(res, 201, [entry]);
    }
  }

  if (pathname === '/rest/v1/rpc/record_suggestion_metric' && req.method === 'POST') {
    if (!user) return sendJson(res, 401, { message: 'Unauthorized' });
    const store = getStore(user.id);
    const body = await readBody(req);
    const target = store.suggestions.find((s) => s.id === body?.p_suggestion_id);
    if (target) {
      if (body?.p_event === 'opened' && !target.opened_at) {
        target.opened_at = new Date().toISOString();
      }
      if (body?.p_event === 'directions_clicked' && !target.directions_clicked_at) {
        target.directions_clicked_at = new Date().toISOString();
      }
    }
    return sendJson(res, 200, null);
  }

  if (pathname === '/rest/v1/feedback') {
    if (!user) return sendJson(res, 401, { message: 'Unauthorized' });
    const store = getStore(user.id);
    if (req.method === 'GET') {
      const positiveFilter = eqFilter(url.searchParams, 'positive');
      const filtered =
        positiveFilter === 'false'
          ? store.feedback.filter((f) => f.positive === false)
          : positiveFilter === 'true'
            ? store.feedback.filter((f) => f.positive === true)
            : store.feedback;
      return sendJson(res, 200, filtered);
    }
    if (req.method === 'POST') {
      const body = await readBody(req);
      const row = Array.isArray(body) ? body[0] : body;
      if (!SEED_RESTAURANTS.some((r) => r.id === row?.restaurant_id)) {
        return sendJson(res, 409, {
          code: '23503',
          message: 'invalid restaurant_id',
        });
      }
      const entry = {
        id: `50000000-0000-4000-8000-${String(seqId++).padStart(12, '0')}`,
        user_id: user.id,
        restaurant_id: row.restaurant_id,
        positive: Boolean(row.positive),
        reason: row.reason ?? null,
      };
      store.feedback = [entry, ...store.feedback];
      return sendJson(res, 201, [entry]);
    }
  }

  if (pathname === '/rest/v1/push_subscriptions') {
    if (!user) return sendJson(res, 401, { message: 'Unauthorized' });
    const store = getStore(user.id);
    if (req.method === 'HEAD') {
      const count = store.pushSubscriptions.length;
      res.writeHead(200, {
        'Content-Type': 'application/json',
        'Content-Range': count > 0 ? `0-${count - 1}/${count}` : '*/0',
      });
      res.end();
      return;
    }
    if (req.method === 'GET') {
      const count = store.pushSubscriptions.length;
      res.writeHead(200, {
        'Content-Type': 'application/json',
        'Content-Range': count > 0 ? `0-${count - 1}/${count}` : '*/0',
      });
      res.end(JSON.stringify(store.pushSubscriptions));
      return;
    }
    if (req.method === 'DELETE') {
      const ep = eqFilter(url.searchParams, 'endpoint');
      if (ep) {
        store.pushSubscriptions = store.pushSubscriptions.filter(
          (s) => s.endpoint !== ep,
        );
      }
      return sendJson(res, 200, []);
    }
  }

  if (pathname === '/rest/v1/rpc/upsert_push_subscription' && req.method === 'POST') {
    if (!user) return sendJson(res, 401, { message: 'Unauthorized' });
    const store = getStore(user.id);
    const body = await readBody(req);
    if (body?.p_endpoint && body?.p_p256dh && body?.p_auth) {
      store.pushSubscriptions = [
        ...store.pushSubscriptions.filter((s) => s.endpoint !== body.p_endpoint),
        {
          id: `60000000-0000-4000-8000-${String(seqId++).padStart(12, '0')}`,
          user_id: user.id,
          endpoint: body.p_endpoint,
          p256dh: body.p_p256dh,
          auth: body.p_auth,
        },
      ];
    }
    return sendJson(res, 200, null);
  }

  return sendJson(res, 200, { ok: true });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Mock Supabase Auth listening on http://127.0.0.1:${PORT}`);
});
