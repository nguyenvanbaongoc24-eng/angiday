import { pushRoute } from '../../../../lib/server/push-runtime';
export const runtime = 'nodejs';
export async function POST(request: Request) { return pushRoute(request, 'post'); }
export async function DELETE(request: Request) { return pushRoute(request, 'delete'); }
