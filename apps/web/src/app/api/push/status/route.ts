import { pushStatusRoute } from '../../../../lib/server/push-runtime';
export const runtime = 'nodejs';
export async function GET() { return pushStatusRoute(); }
