import { createFeedbackHandlers, InvalidRestaurantError } from './feedback';
import { fetchAllPages } from './pagination';
import { createUserClient, getAppOrigin } from './server-client';

async function handlers() {
  const client = await createUserClient();
  return createFeedbackHandlers({
    origin: getAppOrigin(),
    async user() {
      const { data, error } = await client.auth.getUser();
      return error || !data.user ? null : data.user.id;
    },
    async loadNegativeRestaurantIds(userId) {
      const rows = await fetchAllPages((from, to) =>
        client
          .from('feedback')
          .select('restaurant_id')
          .eq('user_id', userId)
          .eq('positive', false)
          .order('id')
          .range(from, to),
      );
      return (rows as Array<{ restaurant_id: string }>).map(
        (r) => r.restaurant_id,
      );
    },
    async insertFeedback(userId, input) {
      const { error } = await client.from('feedback').insert({
        user_id: userId,
        restaurant_id: input.restaurantId,
        positive: input.positive,
        reason: input.reason ?? null,
      });
      if (error?.code === '23503') throw new InvalidRestaurantError();
      if (error) throw new Error('Feedback save failed');
    },
  });
}

export async function feedbackRoute(
  request: Request,
  method: 'get' | 'post',
): Promise<Response> {
  try {
    const h = await handlers();
    return method === 'get' ? h.get() : h.post(request);
  } catch {
    return Response.json(
      { error: 'Dịch vụ phản hồi chưa sẵn sàng.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
