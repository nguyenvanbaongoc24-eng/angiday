import { createUserClient, getAppOrigin } from './server-client';
import { createSuggestionMetricsHandlers } from './suggestion-metrics';

export async function suggestionMetricRoute(request: Request): Promise<Response> {
  try {
    const client = await createUserClient();
    const handlers = createSuggestionMetricsHandlers({
      origin: getAppOrigin(),
      async user() {
        const { data, error } = await client.auth.getUser();
        return error || !data.user ? null : data.user.id;
      },
      async recordMetric(suggestionId, event) {
        const { data, error } = await client.rpc('record_suggestion_metric', {
          p_suggestion_id: suggestionId,
          p_event: event,
        });
        if (error) throw new Error('Metric RPC failed');
        return data === true;
      },
    });
    return await handlers.post(request);
  } catch {
    return Response.json(
      { error: 'Không thể ghi nhận sự kiện lúc này.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
