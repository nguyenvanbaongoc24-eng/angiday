import { pushTestRoute } from '../../../../lib/server/push-runtime';
export const runtime = 'nodejs';
export async function POST(request: Request) { return pushTestRoute(request); }
