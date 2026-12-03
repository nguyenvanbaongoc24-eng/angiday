/* global process, console, Buffer, URL */
import http from 'node:http';

const PORT = Number(process.env.MOCK_SUPABASE_PORT || 54399);
const MOCK_USER_ID = '00000000-0000-4000-8000-000000000001';

/**
 * Lightweight local mock Supabase Auth + PostgREST server for Playwright e2e verification.
 * Supports:
 * - C2.1 Auth middleware (`/auth/v1/user`, `/auth/v1/otp`, `/auth/v1/logout`)
 * - C2.2 Settings, Anchors & Meal-Anchors persistence (`/rest/v1/user_settings`,
 *   `/rest/v1/anchors`, `/rest/v1/meal_anchors`, `/rest/v1/rpc/replace_keyed_anchors`)
 */
let storedSettings = null;
let storedAnchors = [];
let storedMappings = [];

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

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
  const pathname = url.pathname;
  const auth = req.headers.authorization || '';
  const isAuthed = auth === 'Bearer e2e-valid-token';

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

  if (pathname === '/rest/v1/user_settings') {
    if (!isAuthed) return sendJson(res, 401, { message: 'Unauthorized' });
    if (req.method === 'GET') {
      const accept = req.headers.accept || '';
      if (accept.includes('application/vnd.pgrst.object+json')) {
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
      return sendJson(res, 200, storedMappings);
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

  return sendJson(res, 200, { ok: true });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Mock Supabase Auth listening on http://127.0.0.1:${PORT}`);
});
