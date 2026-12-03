import type { Meal } from '@angiday/engine';
import { SuggestionError } from './suggestion';

interface Service { get(userId: string, meal: Meal): Promise<unknown>; shuffle(userId: string, meal: Meal): Promise<unknown> }
export class InvalidDishError extends Error {}
interface Dependencies<S extends { id: string }> {
  authenticate(request: Request): Promise<S | null>;
  service(session: S): Service;
  recordHistory(session: S, dishId: string): Promise<void>;
}
function json(value: unknown, status = 200): Response { return Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } }); }
function mealValue(value: unknown): value is Meal { return value === 'sang' || value === 'trua' || value === 'toi'; }
function validateMutation(request: Request): Response | null {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return json({ error: 'Nguồn yêu cầu không hợp lệ.' }, 403);
  if (request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') return json({ error: 'Yêu cầu phải dùng JSON.' }, 415);
  return null;
}
async function body(request: Request): Promise<Record<string, unknown> | null> {
  try { const value: unknown = await request.json(); return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null; } catch { return null; }
}
export function createHandlers<S extends { id: string }>(deps: Dependencies<S>) {
  async function withSession(request: Request, run: (session: S) => Promise<Response>): Promise<Response> {
    try {
      const session = await deps.authenticate(request);
      if (!session) return json({ error: 'Vui lòng đăng nhập.' }, 401);
      return await run(session);
    } catch (error) {
      if (error instanceof InvalidDishError) return json({ error: 'Món ăn không hợp lệ.' }, 400);
      if (error instanceof SuggestionError && error.code === 'anchor_missing') return json({ error: 'Hãy chọn điểm neo cho bữa ăn.', code: error.code }, 409);
      return json({ error: 'Không thể xử lý yêu cầu. Hãy thử lại.' }, 503);
    }
  }
  return {
    get: (request: Request) => withSession(request, async session => {
      const meal = new URL(request.url).searchParams.get('meal');
      if (!mealValue(meal)) return json({ error: 'Bữa ăn không hợp lệ.' }, 400);
      return json(await deps.service(session).get(session.id, meal));
    }),
    shuffle: (request: Request) => withSession(request, async session => {
      const rejected = validateMutation(request); if (rejected) return rejected;
      const data = await body(request), meal = data?.meal;
      if (!mealValue(meal)) return json({ error: 'Bữa ăn không hợp lệ.' }, 400);
      return json(await deps.service(session).shuffle(session.id, meal));
    }),
    history: (request: Request) => withSession(request, async session => {
      const rejected = validateMutation(request); if (rejected) return rejected;
      const data = await body(request), dish = data?.dishId;
      if (typeof dish !== 'string' || !/^[a-z0-9_-]{1,100}$/.test(dish)) return json({ error: 'Món ăn không hợp lệ.' }, 400);
      await deps.recordHistory(session, dish);
      return json({ ok: true }, 201);
    }),
  };
}
