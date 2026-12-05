import { z } from 'zod';

export const BLOCK_NEGATIVE_THRESHOLD = 2;

const feedbackBodySchema = z
  .object({
    restaurantId: z.string().uuid(),
    positive: z.boolean(),
    reason: z.string().trim().max(300).optional(),
  })
  .strict();

export type FeedbackInput = z.infer<typeof feedbackBodySchema>;

export function computeBlockedRestaurantIds(
  negativeRestaurantIds: readonly string[],
  threshold = BLOCK_NEGATIVE_THRESHOLD,
): string[] {
  const counts = new Map<string, number>();
  for (const id of negativeRestaurantIds) {
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const blocked: string[] = [];
  for (const [id, count] of counts) {
    if (count >= threshold) blocked.push(id);
  }
  return blocked.sort();
}

export class InvalidRestaurantError extends Error {}

interface FeedbackDependencies {
  origin: string;
  user(): Promise<string | null>;
  loadNegativeRestaurantIds(userId: string): Promise<string[]>;
  insertFeedback(userId: string, input: FeedbackInput): Promise<void>;
}

function json(body: unknown, status = 200): Response {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export function createFeedbackHandlers(deps: FeedbackDependencies) {
  return {
    get: async (): Promise<Response> => {
      try {
        const userId = await deps.user();
        if (!userId) return json({ error: 'Vui lòng đăng nhập.' }, 401);
        const negativeIds = await deps.loadNegativeRestaurantIds(userId);
        return json({
          blockedRestaurantIds: computeBlockedRestaurantIds(negativeIds),
        });
      } catch {
        return json({ error: 'Dịch vụ phản hồi chưa sẵn sàng.' }, 503);
      }
    },

    post: async (request: Request): Promise<Response> => {
      const origin = request.headers.get('origin');
      if (origin && origin !== deps.origin) {
        return json({ error: 'Nguồn yêu cầu không hợp lệ.' }, 403);
      }
      if (
        request.headers
          .get('content-type')
          ?.split(';')[0]
          .trim()
          .toLowerCase() !== 'application/json'
      ) {
        return json({ error: 'Yêu cầu phải dùng JSON.' }, 415);
      }

      try {
        const userId = await deps.user();
        if (!userId) return json({ error: 'Vui lòng đăng nhập.' }, 401);

        let raw: unknown;
        try {
          raw = await request.json();
        } catch {
          return json({ error: 'Dữ liệu phản hồi không hợp lệ.' }, 400);
        }

        const parsed = feedbackBodySchema.safeParse(raw);
        if (!parsed.success) {
          return json({ error: 'Dữ liệu phản hồi không hợp lệ.' }, 400);
        }

        await deps.insertFeedback(userId, parsed.data);
        const negativeIds = await deps.loadNegativeRestaurantIds(userId);
        const negativeCount = negativeIds.filter(
          (id) => id === parsed.data.restaurantId,
        ).length;

        return json(
          {
            ok: true,
            blocked: negativeCount >= BLOCK_NEGATIVE_THRESHOLD,
            negativeCount,
          },
          201,
        );
      } catch (error) {
        if (error instanceof InvalidRestaurantError) {
          return json({ error: 'Quán ăn không hợp lệ.' }, 400);
        }
        return json({ error: 'Dịch vụ phản hồi chưa sẵn sàng.' }, 503);
      }
    },
  };
}
