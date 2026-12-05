import { createUserClient, getAppOrigin } from './server-client';
import { createFeedbackHandlers } from './feedback';
export async function feedbackRoute(request: Request) {
  try {
    const client = await createUserClient();
    return await createFeedbackHandlers({ origin: getAppOrigin(),
      async user() { const { data, error } = await client.auth.getUser(); return error || !data.user ? null : data.user.id; },
      async save(userId, feedback) { const { error } = await client.from('feedback').insert({ user_id: userId, restaurant_id: feedback.restaurantId, positive: feedback.positive, reason: feedback.reason ?? null }); if (error) throw new Error('Feedback unavailable'); },
    }).post(request);
  } catch { return Response.json({ error: 'Không thể lưu đánh giá.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } }); }
}
