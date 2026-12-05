import { z } from 'zod';
const feedbackSchema = z.object({ restaurantId: z.string().uuid(), positive: z.boolean(), reason: z.enum(['taste', 'price', 'distance', 'service', 'other']).nullable().optional() });
export type Feedback = z.infer<typeof feedbackSchema>;
interface Dependencies { origin: string; user(): Promise<string | null>; save(userId: string, feedback: Feedback): Promise<void> }
function json(body: unknown, status = 200) { return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } }); }
export function createFeedbackHandlers(deps: Dependencies) {
  return { async post(request: Request) {
    if (request.headers.get('origin') && request.headers.get('origin') !== deps.origin) return json({ error: 'Nguồn yêu cầu không hợp lệ.' }, 403);
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return json({ error: 'Yêu cầu phải dùng JSON.' }, 415);
    try {
      const userId = await deps.user(); if (!userId) return json({ error: 'Vui lòng đăng nhập.' }, 401);
      let value: unknown; try { value = await request.json(); } catch { return json({ error: 'Dữ liệu không hợp lệ.' }, 400); }
      const result = feedbackSchema.safeParse(value); if (!result.success) return json({ error: 'Đánh giá không hợp lệ.' }, 400);
      await deps.save(userId, result.data); return json({ ok: true }, 201);
    } catch { return json({ error: 'Không thể lưu đánh giá.' }, 503); }
  } };
}
