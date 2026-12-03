import { route } from '../../../../lib/server/auth-runtime';
export const dynamic = 'force-dynamic';
export function GET(request: Request) { return route(handlers => handlers.callback(request)); }
