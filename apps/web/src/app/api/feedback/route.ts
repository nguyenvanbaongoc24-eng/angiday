import { feedbackRoute } from '../../../lib/server/feedback-runtime';
export async function POST(request: Request) { return feedbackRoute(request); }
