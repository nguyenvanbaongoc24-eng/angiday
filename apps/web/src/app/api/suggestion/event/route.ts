import { suggestionMetricRoute } from '../../../../lib/server/suggestion-metrics-runtime';

export const dynamic = 'force-dynamic';
export const POST = (request: Request) => suggestionMetricRoute(request);
