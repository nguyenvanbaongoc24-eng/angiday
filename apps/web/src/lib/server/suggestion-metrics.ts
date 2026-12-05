import { z } from 'zod';

const MAX_BODY_BYTES = 512;

export const suggestionMetricSchema = z
  .object({
    suggestionId: z.string().uuid(),
    event: z.enum(['opened', 'directions_clicked']),
  })
  .strict();

export type SuggestionMetricEvent = z.infer<typeof suggestionMetricSchema>['event'];
export type SuggestionMetricInput = z.infer<typeof suggestionMetricSchema>;

export interface SuggestionMetricsDependencies {
  origin: string;
  user(): Promise<string | null>;
  recordMetric(suggestionId: string, event: SuggestionMetricEvent): Promise<boolean>;
}

function json(body: unknown, status = 200): Response {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export function createSuggestionMetricsHandlers(deps: SuggestionMetricsDependencies) {
  return {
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

        const rawText = await request.text();
        if (Buffer.byteLength(rawText, 'utf8') > MAX_BODY_BYTES) {
          return json({ error: 'Dữ liệu yêu cầu quá lớn.' }, 413);
        }

        let raw: unknown;
        try {
          raw = JSON.parse(rawText);
        } catch {
          return json({ error: 'Dữ liệu không hợp lệ.' }, 400);
        }

        const parsed = suggestionMetricSchema.safeParse(raw);
        if (!parsed.success) {
          return json({ error: 'Dữ liệu không hợp lệ.' }, 400);
        }

        const recorded = await deps.recordMetric(
          parsed.data.suggestionId,
          parsed.data.event,
        );
        if (!recorded) {
          return json({ error: 'Không tìm thấy gợi ý.' }, 404);
        }

        return json({ ok: true }, 200);
      } catch {
        return json({ error: 'Không thể ghi nhận sự kiện lúc này.' }, 503);
      }
    },
  };
}
