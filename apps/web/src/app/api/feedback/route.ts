import { feedbackRoute } from '../../../lib/server/feedback-runtime';

export const dynamic = 'force-dynamic';
export const GET = (request: Request) => feedbackRoute(request, 'get');
export const POST = (request: Request) => feedbackRoute(request, 'post');
