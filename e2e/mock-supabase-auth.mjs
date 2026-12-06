/* global process, console, Buffer, URL */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.env.MOCK_SUPABASE_PORT || 54399);
const MOCK_USER_ID = '00000000-0000-4000-8000-000000000001';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SEED_PATH = path.resolve(__dirname, '../data/dishes.seed.json');
const SEED_DATA = JSON.parse(fs.readFileSync(SEED_PATH, 'utf8'));

const SEED_DISHES = SEED_DATA.dishes.map((d) => ({
  id: d.id,
  name: d.name,
  meals: d.meals,
  temp: d.temp,
  is_veg: Boolean(d.veg),
  avoid_tags: Array.isArray(d.avoid) ? d.avoid : [],
}));

const SEED_RESTAURANTS = SEED_DATA.dishes.map((d, index) => ({
  id: `20000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
  name: d.restaurant.name,
  rating: Number(d.restaurant.rating),
  review_count: Number(d.restaurant.reviewCount ?? 150),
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
 * Supports:
 * - C2.1 Auth middleware (`/auth/v1/user`, `/auth/v1/otp`, `/auth/v1/logout`)
 * - C2.2 Settings, Anchors & Meal-Anchors persistence (`/rest/v1/user_settings`,
 *   `/rest/v1/anchors`, `/rest/v1/meal_anchors`, `/rest/v1/rpc/replace_keyed_anchors`)
 * - C2.3/F2 Catalog, Suggestions, History & Feedback (`/rest/v1/dishes`,
 *   `/rest/v1/restaurants`, `/rest/v1/dish_restaurants`, `/rest/v1/eat_history`,
 *   `/rest/v1/suggestions`, `/rest/v1/feedback`, `/rest/v1/rpc/reserve_weather_units`)
 */
let storedSettings = null;
let storedAnchors = [];
let storedMappings = [];
let storedHistory = [];
let storedSuggestions = [];
let storedFeedback = [];
let seqId = 1;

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

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
  const pathname = url.pathname;
  const auth = req.headers.authorization || '';
  const isAuthed = auth === 'Bearer e2e-valid-token';
  const isService = auth === 'Bearer e2e-service-role-key';
  const accept = req.headers.accept || '';
  const wantsObject = accept.includes('application/vnd.pgrst.object+json');

  if (pathname === '/auth/v1/user') {
    if (isAuthed) {
      return sendJson(res, 200, {
        id: MOCK_USER_ID,
        aud: 'authenticated',
        role: 'authenticated',
        email: 'ngoc@angiday.vn',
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
    if (!isAuthed) return sendJson(res, 401, { message: 'Unauthorized' });
    if (req.method === 'GET') {
      if (wantsObject) {
        return sendJson(res, 200, storedSettings);
      }
      return sendJson(res, 200, storedSettings ? [storedSettings] : []);
    }
    if (req.method === 'POST' || req.method === 'PATCH') {
      const body = await readBody(req);
      const row = Array.isArray(body) ? body[0] : body;
      storedSettings = {
        ...storedSettings,
        ...row,
        user_id: MOCK_USER_ID,
        location_consent_updated_at: row?.location_consent_granted
          ? new Date().toISOString()
          : storedSettings?.location_consent_updated_at ?? null,
      };
      if (!storedSettings.location_consent_granted) {
        storedAnchors = storedAnchors.map((a) => ({ ...a, lat: null, lng: null }));
      }
      return sendJson(res, 201, [storedSettings]);
    }
    if (req.method === 'DELETE') {
      storedSettings = null;
      storedAnchors = storedAnchors.map((a) => ({ ...a, lat: null, lng: null }));
      return sendJson(res, 200, []);
    }
  }

  if (pathname === '/rest/v1/anchors') {
    if (!isAuthed) return sendJson(res, 401, { message: 'Unauthorized' });
    if (req.method === 'GET') {
      return sendJson(res, 200, storedAnchors);
    }
  }

  if (pathname === '/rest/v1/rpc/replace_keyed_anchors' && req.method === 'POST') {
    if (!isAuthed) return sendJson(res, 401, { message: 'Unauthorized' });
    const body = await readBody(req);
    const items = Array.isArray(body?.items) ? body.items : [];
    const hasCoords = items.some((i) => i.lat !== null || i.lng !== null);
    if (hasCoords && !storedSettings?.location_consent_granted) {
      return sendJson(res, 400, {
        code: '23514',
        message: 'location consent required',
      });
    }
    storedAnchors = items.map((item) => ({
      id:
        item.key === 'home'
          ? '10000000-0000-4000-8000-000000000001'
          : '10000000-0000-4000-8000-000000000002',
      user_id: MOCK_USER_ID,
      anchor_key: item.key,
      name: item.label,
      address: item.address ?? '',
      lat: item.lat,
      lng: item.lng,
    }));
    const validIds = new Set(storedAnchors.map((a) => a.id));
    storedMappings = storedMappings.filter((m) => validIds.has(m.anchor_id));
    return sendJson(res, 200, null);
  }

  if (pathname === '/rest/v1/meal_anchors') {
    if (!isAuthed) return sendJson(res, 401, { message: 'Unauthorized' });
    if (req.method === 'GET') {
      const mealFilter = eqFilter(url.searchParams, 'meal');
      const filtered = mealFilter
        ? storedMappings.filter((m) => m.meal === mealFilter)
        : storedMappings;
      if (wantsObject) {
        return sendJson(res, 200, filtered[0] ?? null);
      }
      return sendJson(res, 200, filtered);
    }
    if (req.method === 'POST') {
      const body = await readBody(req);
      const rows = Array.isArray(body) ? body : [body];
      const byMeal = new Map(storedMappings.map((m) => [m.meal, m]));
      for (const r of rows) {
        if (r?.meal && r?.anchor_id) {
          byMeal.set(r.meal, {
            user_id: MOCK_USER_ID,
            meal: r.meal,
            anchor_id: r.anchor_id,
          });
        }
      }
      storedMappings = Array.from(byMeal.values());
      return sendJson(res, 201, storedMappings);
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
    if (!isAuthed && !isService) return sendJson(res, 401, { message: 'Unauthorized' });
    if (req.method === 'GET') {
      return sendJson(res, 200, storedHistory);
    }
    if (req.method === 'POST') {
      const body = await readBody(req);
      const row = Array.isArray(body) ? body[0] : body;
      if (!SEED_DISHES.some((d) => d.id === row?.dish_id)) {
        return sendJson(res, 409, { code: '23503', message: 'invalid dish_id' });
      }
      const entry = {
        id: `30000000-0000-4000-8000-${String(seqId++).padStart(12, '0')}`,
        user_id: MOCK_USER_ID,
        dish_id: row.dish_id,
        eaten_at: row.eaten_at || new Date().toISOString(),
      };
      storedHistory = [entry, ...storedHistory];
      return sendJson(res, 201, [entry]);
    }
  }

  if (pathname === '/rest/v1/suggestions') {
    if (!isAuthed && !isService) return sendJson(res, 401, { message: 'Unauthorized' });
    if (req.method === 'GET') {
      const mealFilter = eqFilter(url.searchParams, 'meal');
      const dayFilter = eqFilter(url.searchParams, 'local_date');
      const filtered = storedSuggestions.filter(
        (s) =>
          (!mealFilter || s.meal === mealFilter) &&
          (!dayFilter || s.local_date === dayFilter),
      );
      if (wantsObject) {
        return sendJson(res, 200, filtered[0] ?? null);
      }
      return sendJson(res, 200, filtered);
    }
    if (req.method === 'POST') {
      const body = await readBody(req);
      const row = Array.isArray(body) ? body[0] : body;
      const entry = {
        id: `40000000-0000-4000-8000-${String(seqId++).padStart(12, '0')}`,
        user_id: row.user_id || MOCK_USER_ID,
        meal: row.meal,
        local_date: row.local_date,
        dish_id: row.dish_id,
        restaurant_id: row.restaurant_id,
        seed: row.seed,
        created_at: new Date().toISOString(),
      };
      storedSuggestions = [
        entry,
        ...storedSuggestions.filter(
          (s) => !(s.meal === entry.meal && s.local_date === entry.local_date),
        ),
      ];
      return sendJson(res, 201, [entry]);
    }
  }

  if (pathname === '/rest/v1/feedback') {
    if (!isAuthed && !isService) return sendJson(res, 401, { message: 'Unauthorized' });
    if (req.method === 'GET') {
      const positiveFilter = eqFilter(url.searchParams, 'positive');
      const filtered =
        positiveFilter === 'false'
          ? storedFeedback.filter((f) => f.positive === false)
          : positiveFilter === 'true'
            ? storedFeedback.filter((f) => f.positive === true)
            : storedFeedback;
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
        user_id: MOCK_USER_ID,
        restaurant_id: row.restaurant_id,
        positive: Boolean(row.positive),
        reason: row.reason ?? null,
      };
      storedFeedback = [entry, ...storedFeedback];
      return sendJson(res, 201, [entry]);
    }
  }

  return sendJson(res, 200, { ok: true });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Mock Supabase Auth listening on http://127.0.0.1:${PORT}`);
});
